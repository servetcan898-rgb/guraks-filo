const DEFAULT_OPET_URL = 'https://rapor.otobil.com/OtobilWebService/Reports.asmx';
const DEFAULT_INVOICE_MIN_DATE = '2026-09-01';
const LOGIN_COOLDOWN_MS = 30 * 60 * 1000;
const TOKEN_TTL_MS = 28 * 60 * 1000; // Refresh slightly before 30-min default expiry

const SETTING_KEYS = [
  'OPET_API_URL',
  'OPET_USERNAME',
  'OPET_PASSWORD',
  'OPET_ROLE_TYPE',
  'OPET_CUSTOMER_CODE',
  'OPET_FLEET_CODE',
  'OPET_GROUP_ID',
  'OPET_DISCOUNT_RATE',
  'OPET_INVOICE_MIN_DATE',
  'OPET_TOKEN_KEY',
  'OPET_TOKEN_EXPIRES_AT',
  'OPET_LAST_LOGIN_AT',
  'OPET_LAST_LOGIN_USERNAME',
  'OPET_LAST_SYNC_AT',
  'OPET_DISCOVERED_FLEETS',
  'OPET_DISCOVERED_GROUPS',
];

function escapeXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXml(val) {
  if (val === null || val === undefined) return '';
  let str = String(val).replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1');
  str = str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
  return str.trim();
}

function parseFlatXmlFields(fragment) {
  const obj = {};
  if (!fragment) return obj;
  // Match leaf tags: <Tag attrs/> or <Tag attrs>value</Tag> (including CDATA)
  const leafRe = /<([A-Za-z0-9_:-]+)(\s[^>]*)?(?:\/>|>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))<\/\1>)/g;
  let m;
  while ((m = leafRe.exec(fragment)) !== null) {
    const rawName = m[1];
    const name = rawName.includes(':') ? rawName.split(':').pop() : rawName;
    const attrs = m[2] || '';
    if (/xsi:nil=["']true["']/i.test(attrs)) {
      obj[name] = null;
    } else if (m[3] !== undefined) {
      obj[name] = m[3].trim();
    } else if (m[4] !== undefined) {
      obj[name] = decodeXml(m[4]);
    } else {
      obj[name] = '';
    }
  }
  return obj;
}

function extractRepeatedChildren(containerXml) {
  const rows = [];
  if (!containerXml) return rows;
  const itemRe = /<([A-Za-z0-9_:-]+)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = itemRe.exec(containerXml)) !== null) {
    rows.push(parseFlatXmlFields(m[2]));
  }
  return rows;
}

function extractTagContent(xml, tagName) {
  const re = new RegExp(`<(?:[A-Za-z0-9_-]+:)?${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_-]+:)?${tagName}>`, 'i');
  const m = re.exec(xml);
  return m ? m[1] : null;
}

function parseSoapResponse(xmlText, methodName) {
  const body = String(xmlText || '');

  // 1. Check SOAP Fault
  const faultText = extractTagContent(body, 'faultstring') || extractTagContent(body, 'Text');
  if (faultText && /<(?:\w+:)?Fault\b/i.test(body)) {
    const err = new Error(`Opet SOAP Hatası: ${decodeXml(faultText)}`);
    err.status = 502;
    throw err;
  }

  // 2. Check DataSet Error block (<ErrorName>, <ErrorDescription>)
  const errorNameRaw = extractTagContent(body, 'ErrorName');
  const errorDescRaw = extractTagContent(body, 'ErrorDescription');
  if (errorNameRaw !== null || errorDescRaw !== null) {
    const errorName = decodeXml(errorNameRaw || 'OpetError');
    const errorDesc = decodeXml(errorDescRaw || errorName);
    const err = new Error(errorDesc || errorName);
    err.opetErrorName = errorName;
    err.isInvalidToken = errorName.toLowerCase() === 'invalidtoken' || /tokenkey/i.test(errorDesc);
    err.status = err.isInvalidToken ? 502 : 400;
    throw err;
  }

  const resultBlock =
    extractTagContent(body, `${methodName}Result`) ||
    (/<Success>/i.test(body) || /<Result[\s>/]/i.test(body) ? body : null);

  // 3. ServiceResult pattern (<Success>, <Message>, <Result>) or direct <Result> wrapper
  if (resultBlock && (/<Success>/i.test(resultBlock) || /<Result[\s>/]/i.test(resultBlock))) {
    const hasSuccess = /<Success>/i.test(resultBlock);
    if (hasSuccess) {
      const successStr = decodeXml(extractTagContent(resultBlock, 'Success') || '').toLowerCase();
      const msgStr = decodeXml(extractTagContent(resultBlock, 'Message') || '');
      if (successStr !== 'true') {
        const err = new Error(msgStr || `Opet ${methodName} servisi başarısız yanıt döndü.`);
        err.isInvalidToken = /tokenkey|geçersiz|süresi/i.test(msgStr);
        err.status = err.isInvalidToken ? 502 : 400;
        throw err;
      }
    }
    const innerResult = extractTagContent(resultBlock, 'Result');
    return { kind: 'list', rows: extractRepeatedChildren(innerResult) };
  }

  // 4. .NET diffgram DataSet pattern (including empty self-closing <diffgr:diffgram .../>)
  if (/<(?:[A-Za-z0-9_-]+:)?diffgram\b[^>]*\/>/i.test(body)) {
    return { kind: 'list', rows: [] };
  }
  const diffgram = extractTagContent(body, 'diffgram');
  if (diffgram !== null) {
    const datasetInner =
      extractTagContent(diffgram, 'NewDataSet') ||
      extractTagContent(diffgram, 'InvoiceReport') ||
      extractTagContent(diffgram, 'Plate') ||
      diffgram;
    return { kind: 'list', rows: extractRepeatedChildren(datasetInner) };
  }

  // 5. Scalar result (<LoginResult>, <CheckStateResult>, etc.)
  if (resultBlock !== null) {
    const scalar = decodeXml(resultBlock);
    return { kind: 'scalar', value: scalar };
  }

  return { kind: 'empty', rows: [] };
}

function parseOpetDecimal(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  let s = String(val).trim();
  if (!s) return 0;
  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  if (hasDot && hasComma) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function parseOpetDate(val) {
  if (!val) return new Date();
  const s = String(val).trim();
  // DD.MM.YYYY or DD.MM.YYYY HH:mm:ss
  const trMatch = /^(\d{2})\.(\d{2})\.(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (trMatch) {
    const [, dd, mm, yyyy, hh = '12', mi = '00', ss = '00'] = trMatch;
    return new Date(`${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+03:00`);
  }
  // ISO without timezone (e.g. 2017-06-30T17:13:56) -> treat as Turkey time (+03:00)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(s)) {
    return new Date(`${s}+03:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return new Date(`${s}T12:00:00+03:00`);
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date() : d;
}

function toIsoDateOnly(d) {
  const date = d instanceof Date ? d : new Date(d);
  return date.toISOString().slice(0, 10);
}

function toSoapDateTime(d, endOfDay = false) {
  const date = d instanceof Date ? d : new Date(d);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${endOfDay ? '23:59:59' : '00:00:00'}`;
}

function compactPlate(plate) {
  return String(plate || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function formatPlateForOpet(plate) {
  const c = compactPlate(plate);
  if (!c) return '';
  // Opet doc: 8 chars required, if 7 chars prepend '0'
  return c.length === 7 ? `0${c}` : c;
}

function findMatchingVehicle(opetPlate, localVehicles) {
  const raw = compactPlate(opetPlate);
  if (!raw) return null;

  const exactMap = new Map();
  const paddedMap = new Map();
  for (const v of localVehicles) {
    const c = compactPlate(v.plate);
    if (!c) continue;
    exactMap.set(c, v);
    if (c.length === 7) paddedMap.set(`0${c}`, v);
    if (v.opetPlate) exactMap.set(compactPlate(v.opetPlate), v);
  }

  if (exactMap.has(raw)) return exactMap.get(raw);
  if (raw.length === 8 && raw.startsWith('0') && exactMap.has(raw.slice(1))) {
    return exactMap.get(raw.slice(1));
  }
  if (paddedMap.has(raw)) return paddedMap.get(raw);
  if (raw.length === 7 && exactMap.has(`0${raw}`)) return exactMap.get(`0${raw}`);
  return null;
}

function deriveInvoicePeriodFromDate(faturaTarihi) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(faturaTarihi || ''));
  if (!m) return '';
  const [, yyyy, mm, dd] = m;
  return Number(dd) <= 15 ? `${yyyy}${mm}01` : `${yyyy}${mm}02`;
}

function invoicePeriodToDateRange(periodNr) {
  const m = /^(\d{4})(\d{2})(01|02)$/.exec(String(periodNr || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]); // 1..12
  const half = m[3];
  const mm = String(month).padStart(2, '0');
  if (half === '01') {
    return {
      start: new Date(`${year}-${mm}-01T00:00:00+03:00`),
      end: new Date(`${year}-${mm}-15T23:59:59+03:00`),
    };
  }
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: new Date(`${year}-${mm}-16T00:00:00+03:00`),
    end: new Date(`${year}-${mm}-${String(lastDay).padStart(2, '0')}T23:59:59+03:00`),
  };
}

async function saveSettings(prisma, entries) {
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined) continue;
    if (value === null) {
      await prisma.integrationSetting.deleteMany({ where: { key } });
    } else {
      await prisma.integrationSetting.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) },
      });
    }
  }
}

async function getOpetConfig(prisma) {
  const map = {};
  try {
    const rows = await prisma.integrationSetting.findMany({
      where: { key: { in: SETTING_KEYS } },
    });
    for (const r of rows) map[r.key] = r.value;
  } catch {
    // Ignore on first-time init
  }

  const apiUrl = (map.OPET_API_URL || process.env.OPET_API_URL || DEFAULT_OPET_URL).trim();
  const username = (map.OPET_USERNAME || process.env.OPET_USERNAME || '').trim();
  const password = map.OPET_PASSWORD || process.env.OPET_PASSWORD || '';
  const roleType = (map.OPET_ROLE_TYPE || process.env.OPET_ROLE_TYPE || 'fleet').trim();
  const customerCode = (map.OPET_CUSTOMER_CODE || process.env.OPET_CUSTOMER_CODE || '').trim();
  const fleetCode = (map.OPET_FLEET_CODE || process.env.OPET_FLEET_CODE || '').trim();
  const groupId = (map.OPET_GROUP_ID || process.env.OPET_GROUP_ID || '0').trim() || '0';
  const discountRate = Math.max(
    0,
    Math.min(100, Number(map.OPET_DISCOUNT_RATE ?? process.env.OPET_DISCOUNT_RATE ?? 0) || 0)
  );
  const invoiceMinDate = (map.OPET_INVOICE_MIN_DATE || DEFAULT_INVOICE_MIN_DATE).trim() || DEFAULT_INVOICE_MIN_DATE;
  const tokenKey = (map.OPET_TOKEN_KEY || '').trim();
  const tokenExpiresAt = Number(map.OPET_TOKEN_EXPIRES_AT || 0);
  const lastLoginAt = Number(map.OPET_LAST_LOGIN_AT || 0);
  const lastLoginUsername = (map.OPET_LAST_LOGIN_USERNAME || '').trim();
  const lastSyncAt = map.OPET_LAST_SYNC_AT || null;

  let discoveredFleets = [];
  let discoveredGroups = [];
  try {
    discoveredFleets = JSON.parse(map.OPET_DISCOVERED_FLEETS || '[]');
  } catch { /* ignore */ }
  try {
    discoveredGroups = JSON.parse(map.OPET_DISCOVERED_GROUPS || '[]');
  } catch { /* ignore */ }

  return {
    apiUrl,
    username,
    password,
    roleType,
    customerCode,
    fleetCode,
    groupId,
    discountRate,
    invoiceMinDate,
    tokenKey,
    tokenExpiresAt,
    lastLoginAt,
    lastLoginUsername,
    lastSyncAt,
    discoveredFleets,
    discoveredGroups,
    configured: Boolean(username && password),
  };
}

async function soapCall(apiUrl, methodName, paramsObj = {}, rootNsPrefix = '') {
  const bodyXml = Object.entries(paramsObj)
    .map(([k, v]) => {
      const tag = rootNsPrefix ? `${rootNsPrefix}:${k}` : k;
      return `<${tag}>${escapeXml(v ?? '')}</${tag}>`;
    })
    .join('');

  const methodOpen = rootNsPrefix
    ? `<${rootNsPrefix}:${methodName} xmlns:${rootNsPrefix}="http://tempuri.org/">`
    : `<${methodName} xmlns="http://tempuri.org/">`;
  const methodClose = rootNsPrefix ? `</${rootNsPrefix}:${methodName}>` : `</${methodName}>`;

  const envelope =
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">` +
    `<soap:Body>${methodOpen}${bodyXml}${methodClose}</soap:Body>` +
    `</soap:Envelope>`;

  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      SOAPAction: `"http://tempuri.org/${methodName}"`,
      Connection: 'close',
    },
    body: envelope,
    signal: AbortSignal.timeout(25000),
  });

  const text = await res.text();
  if (!res.ok && !text.includes('Envelope')) {
    const err = new Error(`Opet Web Servis HTTP ${res.status}: ${res.statusText}`);
    err.status = res.status;
    throw err;
  }

  return parseSoapResponse(text, methodName);
}

async function checkOpetCredentials(apiUrl, username, password) {
  const result = await soapCall(apiUrl, 'CheckState', { username, password });
  const val = String(result.value || '').trim().toLowerCase();
  if (val !== 'başarılı' && val !== 'basarili' && val !== 'true') {
    const err = new Error(result.value || 'Opet kullanıcı adı veya şifre doğrulanamadı.');
    err.status = 400;
    throw err;
  }
  return true;
}

async function loginOpet(prisma, cfg) {
  const result = await soapCall(cfg.apiUrl, 'Login', {
    userName: cfg.username,
    password: cfg.password,
  });
  const token = String(result.value || '').trim();
  if (!token || /^hata\s*:/i.test(token)) {
    const msg = token || 'Opet Login token üretemedi.';
    const isCooldown = /en az\s+\d+\s+dakika/i.test(msg);
    const err = new Error(msg);
    err.status = isCooldown ? 429 : 400;
    throw err;
  }

  const now = Date.now();
  await saveSettings(prisma, {
    OPET_TOKEN_KEY: token,
    OPET_TOKEN_EXPIRES_AT: now + TOKEN_TTL_MS,
    OPET_LAST_LOGIN_AT: now,
    OPET_LAST_LOGIN_USERNAME: cfg.username,
  });
  cfg.tokenKey = token;
  cfg.tokenExpiresAt = now + TOKEN_TTL_MS;
  cfg.lastLoginAt = now;
  cfg.lastLoginUsername = cfg.username;
  return token;
}

async function getValidToken(prisma, cfg, forceRefresh = false) {
  if (!cfg.configured) {
    const err = new Error('Opet Otobil kullanıcı adı ve şifresi henüz tanımlanmadı.');
    err.status = 400;
    throw err;
  }

  const sameUser = cfg.lastLoginUsername === cfg.username;
  const notExpired = cfg.tokenKey && sameUser && Date.now() < cfg.tokenExpiresAt;
  if (!forceRefresh && notExpired) {
    return cfg.tokenKey;
  }

  if (sameUser && cfg.lastLoginAt && Date.now() - cfg.lastLoginAt < LOGIN_COOLDOWN_MS && forceRefresh) {
    const minsLeft = Math.max(1, Math.ceil((LOGIN_COOLDOWN_MS - (Date.now() - cfg.lastLoginAt)) / 60000));
    const err = new Error(
      `Opet güvenlik kuralı gereği Login servisi 30 dakikada bir çağrılabilir (yaklaşık ${minsLeft} dakika sonra tekrar deneyin).`
    );
    err.status = 429;
    throw err;
  }

  return loginOpet(prisma, cfg);
}

async function withOpetToken(prisma, fn) {
  const cfg = await getOpetConfig(prisma);
  let token = await getValidToken(prisma, cfg, false);
  try {
    return await fn(token, cfg);
  } catch (err) {
    if (err.isInvalidToken) {
      token = await getValidToken(prisma, cfg, true);
      return await fn(token, cfg);
    }
    throw err;
  }
}

function resolveRoleParams(cfg) {
  const roleType = cfg.roleType || 'fleet';
  if (roleType === 'customer') {
    return {
      customerCode: cfg.customerCode || '',
      fleetCode: cfg.fleetCode || '',
      groupID: '0',
    };
  }
  if (roleType === 'group') {
    return {
      customerCode: '',
      fleetCode: '',
      groupID: cfg.groupId || '0',
    };
  }
  // Default: Filo Yöneticisi
  return {
    customerCode: '',
    fleetCode: cfg.fleetCode || '',
    groupID: '0',
  };
}

async function discoverFleetsAndGroups(prisma, tokenKey, cfg) {
  let fleets = [];
  try {
    const res = await soapCall(cfg.apiUrl, 'GetFleetList', { tokenKey });
    fleets = res.rows || [];
  } catch {
    const res = await soapCall(cfg.apiUrl, 'Fleets', { tokenKey });
    fleets = res.rows || [];
  }

  let activeFleetCode = cfg.fleetCode;
  if (!activeFleetCode && fleets.length > 0 && fleets[0].FleetCode) {
    activeFleetCode = String(fleets[0].FleetCode).trim();
    cfg.fleetCode = activeFleetCode;
  }

  let groups = [];
  if (activeFleetCode) {
    try {
      const gRes = await soapCall(cfg.apiUrl, 'GetGroupList', { tokenKey, fleetCode: activeFleetCode });
      groups = gRes.rows || [];
    } catch {
      try {
        const gRes = await soapCall(cfg.apiUrl, 'Groups', { tokenKey, fleetCode: activeFleetCode });
        groups = gRes.rows || [];
      } catch { /* group manager may not call Groups */ }
    }
  }

  await saveSettings(prisma, {
    OPET_FLEET_CODE: activeFleetCode || undefined,
    OPET_DISCOVERED_FLEETS: JSON.stringify(fleets),
    OPET_DISCOVERED_GROUPS: JSON.stringify(groups),
  });

  return { fleets, groups, activeFleetCode };
}

async function syncOpetVehicles(prisma, { importMissing = false } = {}) {
  return withOpetToken(prisma, async (tokenKey, cfg) => {
    const { fleets, groups, activeFleetCode } = await discoverFleetsAndGroups(prisma, tokenKey, cfg);
    const fleetToQuery = activeFleetCode || cfg.fleetCode;
    if (!fleetToQuery && cfg.roleType !== 'customer') {
      const err = new Error('Opet Filo Kodu bulunamadı. Lütfen Opet ayarlarından Filo Kodunu kontrol edin.');
      err.status = 400;
      throw err;
    }

    const fleetsToSync = fleetToQuery ? [fleetToQuery] : fleets.map((f) => f.FleetCode).filter(Boolean);
    const allOpetVehicles = [];
    for (const fc of fleetsToSync) {
      let rows = [];
      try {
        const resp = await soapCall(cfg.apiUrl, 'GetAllVehicleList', {
          tokenKey,
          fleetCode: fc,
          groupID: cfg.roleType === 'group' ? cfg.groupId || 0 : 0,
          vehicleID: 0,
        });
        rows = resp.rows || [];
      } catch {
        const resp = await soapCall(cfg.apiUrl, 'Vehicles', {
          tokenKey,
          fleetCode: fc,
          groupID: cfg.roleType === 'group' ? cfg.groupId || 0 : 0,
          vehicleID: 0,
        });
        rows = resp.rows || [];
      }
      for (const r of rows) {
        allOpetVehicles.push({ ...r, _fleetCode: fc });
      }
    }

    const localVehicles = await prisma.vehicle.findMany();
    const matchedIds = new Set();
    let importedCount = 0;
    const unmatchedPlates = [];

    // Process active Opet vehicles first so inactive historical records never overwrite active units
    allOpetVehicles.sort((a, b) => {
      const aAct = a.IsActiveForVehicle === '1' || String(a.IsActiveForVehicle).toLowerCase() === 'true' ? 1 : 0;
      const bAct = b.IsActiveForVehicle === '1' || String(b.IsActiveForVehicle).toLowerCase() === 'true' ? 1 : 0;
      return bAct - aAct;
    });

    for (const ov of allOpetVehicles) {
      const rawPlate = String(ov.LicensePlateNr || '').trim();
      if (!rawPlate) continue;

      const canRefuel = ov.CanRefuel === '1' || String(ov.CanRefuel).toLowerCase() === 'true';
      const isActive =
        ov.IsActiveForVehicle === undefined ||
        ov.IsActiveForVehicle === '1' ||
        String(ov.IsActiveForVehicle).toLowerCase() === 'true';

      const opetFields = {
        opetVehicleId: ov.RID ? String(ov.RID) : null,
        opetPlate: rawPlate,
        opetUnitId: ov.UnitId ? String(ov.UnitId) : null,
        opetGroupId: ov.GroupID ? String(ov.GroupID) : null,
        opetGroupCode: ov.GroupCode ? String(ov.GroupCode) : null,
        opetFleetCode: String(ov._fleetCode || ''),
        opetCanRefuel: canRefuel,
        opetLimitType: ov.LimitType !== undefined && ov.LimitType !== null ? Number(ov.LimitType) : null,
        opetTotalOrVolume: ov.TotalOrVolume !== undefined && ov.TotalOrVolume !== null ? String(ov.TotalOrVolume) : null,
        opetPrimaryProduct: ov.PrimaryProductName || null,
        opetIsActive: isActive,
        opetSyncedAt: new Date(),
      };

      const matched = findMatchingVehicle(rawPlate, localVehicles);
      if (matched) {
        if (matchedIds.has(matched.id) && !isActive) continue;
        await prisma.vehicle.update({
          where: { id: matched.id },
          data: opetFields,
        });
        matchedIds.add(matched.id);
      } else if (importMissing && isActive) {
        const created = await prisma.vehicle.create({
          data: {
            plate: rawPlate,
            brand: 'Opet Otobil',
            model: '-',
            year: new Date().getFullYear(),
            fuelType: ov.PrimaryProductName || 'Motorin',
            status: 'Boşta',
            isDemo: false,
            ...opetFields,
          },
        });
        localVehicles.push(created);
        importedCount++;
      } else {
        unmatchedPlates.push({
          plate: rawPlate,
          rid: ov.RID,
          canRefuel,
          isActive,
          product: ov.PrimaryProductName || '',
        });
      }
    }

    return {
      totalOpetVehicles: allOpetVehicles.length,
      matchedCount: matchedIds.size,
      importedCount,
      unmatchedCount: unmatchedPlates.length,
      unmatchedPlates: unmatchedPlates.slice(0, 50),
      fleets,
      groups,
    };
  });
}

async function fetchSalesByDateChunks(cfg, tokenKey, fromDate, toDate) {
  const roleParams = resolveRoleParams(cfg);
  const fleetCode = roleParams.fleetCode || cfg.fleetCode || '';
  const allRows = [];
  let curStart = new Date(fromDate);
  const finalEnd = new Date(toDate);

  // Split into 25-day windows to respect Opet max date-range constraint
  while (curStart <= finalEnd) {
    const curEnd = new Date(curStart.getTime() + 24 * 86400 * 1000);
    const boundedEnd = curEnd > finalEnd ? finalEnd : curEnd;
    const fromIso = toSoapDateTime(curStart, false);
    const toIso = toSoapDateTime(boundedEnd, true);

    let rows = [];
    try {
      // SalesDetailsWithUTTS works across all roles with fleetCode + date range and returns RID, ISUTTS, CustomerCode & InvoicePeriodNr
      const resp = await soapCall(cfg.apiUrl, 'SalesDetailsWithUTTS', {
        tokenKey,
        fromDate: fromIso,
        toDate: toIso,
        fleetCode,
      });
      rows = resp.rows || [];
    } catch (primaryErr) {
      if (primaryErr.isInvalidToken) throw primaryErr;
      try {
        const resp = await soapCall(cfg.apiUrl, 'GetSalesBySaleEndListWithUTTS', {
          tokenKey,
          customerCode: roleParams.customerCode,
          fleetCode,
          groupID: roleParams.groupID,
          licensePlateNr: '',
          fromDate: fromIso,
          toDate: toIso,
          invociePeriodNr: '',
        });
        rows = resp.rows || [];
      } catch (fallbackErr) {
        if (fallbackErr.isInvalidToken) throw fallbackErr;
        const resp = await soapCall(cfg.apiUrl, 'SalesWithUTTS', {
          tokenKey,
          fromDate: fromIso,
          toDate: toIso,
          fleetCode,
        });
        rows = resp.rows || [];
      }
    }

    if (Array.isArray(rows)) {
      allRows.push(...rows);
    }
    curStart = new Date(boundedEnd.getTime() + 86400 * 1000);
  }
  return allRows;
}

async function fetchPeriodDiscountsMap(cfg, tokenKey, periodNrs) {
  const roleParams = resolveRoleParams(cfg);
  const byRid = new Map();
  for (const periodNr of periodNrs) {
    if (!periodNr) continue;
    try {
      const resp = await soapCall(
        cfg.apiUrl,
        'SalesByInvoicePeriodNrWithDiscount',
        {
          tokenKey,
          customerErpCode: roleParams.customerCode,
          fleetCode: roleParams.fleetCode,
          groupID: roleParams.groupID,
          licensePlateNr: '',
          invoicePeriodNr: periodNr,
        }
      );
      for (const row of resp.rows || []) {
        if (row.RID) byRid.set(String(row.RID), row);
      }
    } catch (err) {
      // Stop retrying remaining periods if account doesn't have access to discount method
      if (/yetkiniz|notauthorized/i.test(err?.message || '')) break;
    }
  }
  return byRid;
}

async function syncOpetSales(prisma, { fromDate, toDate, syncVehiclesFirst = true, importMissingVehicles = false } = {}) {
  let vehicleSyncResult = null;
  if (syncVehiclesFirst) {
    vehicleSyncResult = await syncOpetVehicles(prisma, { importMissing: importMissingVehicles });
  }

  return withOpetToken(prisma, async (tokenKey, cfg) => {
    const endDt = toDate ? new Date(toDate) : new Date();
    const startDt = fromDate ? new Date(fromDate) : new Date(endDt.getTime() - 30 * 86400 * 1000);

    const salesRows = await fetchSalesByDateChunks(cfg, tokenKey, startDt, endDt);

    // Fetch open + closed periods and discount details for matched periods
    let periods = [];
    try {
      const pRes = await soapCall(cfg.apiUrl, 'GetInvoicePeriodsIncludeOpen', { tokenKey });
      periods = pRes.rows || [];
    } catch { /* optional */ }

    // Backfill boundary/closed periods (e.g. 1-10 Sep when 90-day date range cuts off mid-period)
    const periodBackfillRows = [];
    const seenFingerprints = new Set();
    const makeFingerprint = (plate, dt, receiptNr, amt) =>
      `${compactPlate(plate)}|${Math.floor(dt.getTime() / 1000)}|${receiptNr || ''}|${Number(amt || 0).toFixed(2)}`;

    for (const r of salesRows) {
      const dt = parseOpetDate(r.SaleEnd || r.ProcessTime);
      seenFingerprints.add(makeFingerprint(r.LicensePlateNr, dt, r.ECRReceiptNr, parseOpetDecimal(r.Total)));
    }

    const fleetCode = resolveRoleParams(cfg).fleetCode || cfg.fleetCode || '';
    if (fleetCode && periods.length > 0 && (!toDate || (endDt.getTime() - startDt.getTime()) >= 55 * 86400 * 1000)) {
      for (const p of periods) {
        const pRange = invoicePeriodToDateRange(p.InvoicePeriodNr);
        if (!pRange) continue;
        // Fetch full period if it starts before our date-range startDt (e.g. 20260901)
        if (pRange.start < startDt && pRange.end >= new Date(startDt.getTime() - 10 * 86400 * 1000)) {
          try {
            const pSales = await soapCall(cfg.apiUrl, 'SalesByInvoicePeriodWithUTTS', {
              tokenKey,
              fleetCode,
              invoicePeriod: p.InvoicePeriodNr,
            });
            for (const pr of pSales.rows || []) {
              const dt = parseOpetDate(pr.SaleEnd || pr.ProcessTime);
              const amt = parseOpetDecimal(pr.Total);
              const fp = makeFingerprint(pr.LicensePlateNr, dt, pr.ECRReceiptNr, amt);
              if (!seenFingerprints.has(fp)) {
                seenFingerprints.add(fp);
                periodBackfillRows.push({ ...pr, _fromPeriod: p.InvoicePeriodNr });
              }
            }
          } catch {
            // Ignore if period is older than Opet's 3-month limit
          }
        }
      }
    }

    const allSalesRows = [...salesRows, ...periodBackfillRows];

    const periodSet = new Set(allSalesRows.map((s) => s.InvoicePeriodNr).filter(Boolean));
    for (const p of periods.slice(0, 3)) {
      if (p.InvoicePeriodNr) periodSet.add(p.InvoicePeriodNr);
    }
    const discountMap = await fetchPeriodDiscountsMap(cfg, tokenKey, Array.from(periodSet));

    const localVehicles = await prisma.vehicle.findMany();
    let importedCount = 0;
    let updatedCount = 0;
    let totalLiters = 0;
    let totalAmount = 0;

    for (const row of allSalesRows) {
      const rid = row.RID ? String(row.RID).trim() : '';
      const rawPlate = String(row.LicensePlateNr || '').trim();
      const saleEndDate = parseOpetDate(row.SaleEnd || row.ProcessTime);
      const amount = parseOpetDecimal(row.Total);
      const externalId = rid
        ? `opet_sale_${rid}`
        : `opet_period_${row._fromPeriod || row.InvoicePeriodNr || 'p'}_${compactPlate(rawPlate)}_${saleEndDate.getTime()}_${row.ECRReceiptNr || ''}_${Math.round(amount * 100)}`;

      const disc = rid ? discountMap.get(rid) : null;
      const liters = parseOpetDecimal(row.Volume);
      const unitPrice = parseOpetDecimal(row.UnitPrice);
      const odometer = Number.parseInt(row.Odometer || '0', 10) || null;
      const receiptNr = row.ECRReceiptNr ? String(row.ECRReceiptNr) : null;
      const productName = row.ProductName || 'Yakıt';
      const isUtts = row.ISUTTS === '1' || String(row.ISUTTS).toLowerCase() === 'true';

      let discountPercent = disc ? parseOpetDecimal(disc.DiscountAsPercentage) : null;
      let discountTl = disc ? parseOpetDecimal(disc.DiscountAsTL) : null;
      if ((discountTl === null || discountTl === 0) && cfg.discountRate > 0) {
        discountPercent = cfg.discountRate;
        discountTl = Number(((amount * cfg.discountRate) / 100).toFixed(2));
      }
      const netAmount = disc && disc.TotalCostWithoutVat !== undefined
        ? parseOpetDecimal(disc.TotalCostWithoutVat)
        : discountTl
          ? Number(Math.max(0, amount - discountTl).toFixed(2))
          : null;

      totalLiters += liters;
      totalAmount += amount;

      const matchedVehicle = findMatchingVehicle(rawPlate, localVehicles);
      const stationName = row.StationName || 'Opet İstasyon';
      const city = row.CityName || null;
      const descParts = [
        `Otobil${isUtts ? ' • UTTS' : ''}`,
        productName,
        receiptNr ? `Fiş #${receiptNr}` : null,
        odometer ? `${odometer.toLocaleString('tr-TR')} KM` : null,
        discountTl ? `İskonto: ₺${discountTl.toLocaleString('tr-TR')}` : null,
      ].filter(Boolean);

      const dataPayload = {
        vehicleId: matchedVehicle ? matchedVehicle.id : null,
        plate: matchedVehicle ? matchedVehicle.plate : rawPlate,
        type: 'Yakıt',
        amount,
        date: saleEndDate,
        status: 'Ödendi',
        description: descParts.join(' • '),
        liters,
        station: city ? `${stationName} (${city})` : stationName,
        source: 'opet',
        unitPrice: unitPrice || null,
        odometer,
        receiptNr,
        productName,
        invoicePeriodNr: row.InvoicePeriodNr || null,
        isUtts,
        discountPercent,
        discountTl,
        netAmount,
        city,
        isDemo: false,
      };

      const existing = await prisma.expense.findUnique({ where: { externalId } });
      if (existing) {
        await prisma.expense.update({ where: { id: existing.id }, data: dataPayload });
        updatedCount++;
      } else {
        await prisma.expense.create({ data: { ...dataPayload, externalId } });
        importedCount++;
      }

      if (matchedVehicle && odometer && !matchedVehicle.trioVehicleId && odometer > (matchedVehicle.currentKm || 0)) {
        await prisma.vehicle.update({
          where: { id: matchedVehicle.id },
          data: { currentKm: odometer },
        });
        matchedVehicle.currentKm = odometer;
      }
    }

    await saveSettings(prisma, { OPET_LAST_SYNC_AT: new Date().toISOString() });

    return {
      totalFetched: allSalesRows.length,
      importedCount,
      updatedCount,
      totalLiters: Number(totalLiters.toFixed(2)),
      totalAmount: Number(totalAmount.toFixed(2)),
      periods,
      vehicleSync: vehicleSyncResult,
    };
  });
}

async function updateVehicleRefuelStatus(prisma, vehicleId, canRefuel, description = '') {
  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle) {
    const err = new Error('Araç bulunamadı.');
    err.status = 404;
    throw err;
  }

  return withOpetToken(prisma, async (tokenKey, cfg) => {
    const fleetCode = vehicle.opetFleetCode || cfg.fleetCode;
    const plateToSend = vehicle.opetPlate || formatPlateForOpet(vehicle.plate);
    if (!fleetCode || !plateToSend) {
      const err = new Error('Araç Opet filo kodu veya plaka bilgisi eksik. Önce Opet araç eşitleme yapın.');
      err.status = 400;
      throw err;
    }

    let rows = [];
    try {
      const resp = await soapCall(cfg.apiUrl, 'UpdateAndGetRefuelStatus', {
        tokenKey,
        fleetCode,
        licensePlateNumber: plateToSend,
        groupId: vehicle.opetGroupId || '0',
        canRefuel: canRefuel ? 'true' : 'false',
        groupCode: vehicle.opetGroupCode || '',
        unitId: vehicle.opetUnitId || '',
        description: description || (canRefuel ? 'Panelden yakıt alımına açıldı' : 'Panelden yakıt alımına kapatıldı'),
      });
      rows = resp.rows || [];
    } catch (err) {
      if (err.isInvalidToken) throw err;
      // Fallback to UpdateRefuelStatus if UpdateAndGetRefuelStatus fails by parameter signature
      const resp = await soapCall(cfg.apiUrl, 'UpdateRefuelStatus', {
        tokenKey,
        fleetCode,
        licensePlateNumber: plateToSend,
        groupId: vehicle.opetGroupId || '0',
        canRefuel: canRefuel ? 'true' : 'false',
        groupCode: vehicle.opetGroupCode || '',
        unitId: vehicle.opetUnitId || '',
        description: description || (canRefuel ? 'Panelden yakıt alımına açıldı' : 'Panelden yakıt alımına kapatıldı'),
      });
      rows = resp.rows || [];
    }

    const r0 = rows[0] || {};
    const actualCanRefuel =
      r0.CanRefuel !== undefined
        ? r0.CanRefuel === '1' || String(r0.CanRefuel).toLowerCase() === 'true'
        : Boolean(canRefuel);

    const updated = await prisma.vehicle.update({
      where: { id: vehicle.id },
      data: {
        opetCanRefuel: actualCanRefuel,
        opetUnitId: r0.IDUnitCode ? String(r0.IDUnitCode) : vehicle.opetUnitId,
        opetGroupId: r0.GroupID ? String(r0.GroupID) : vehicle.opetGroupId,
        opetGroupCode: r0.GroupCode ? String(r0.GroupCode) : vehicle.opetGroupCode,
        opetSyncedAt: new Date(),
      },
    });

    return {
      vehicle: updated,
      opetResponse: r0,
      message: `${vehicle.plate} için Opet yakıt alımı ${actualCanRefuel ? 'AÇILDI' : 'KAPATILDI'}.`,
    };
  });
}

async function syncOpetInvoices(prisma, { year } = {}) {
  const targetYear = Number(year) || new Date().getFullYear();

  return withOpetToken(prisma, async (tokenKey, cfg) => {
    const fleetCode = cfg.fleetCode || (cfg.discoveredFleets[0]?.FleetCode ?? '');
    if (!fleetCode) {
      const err = new Error('Fatura sorgulamak için Opet Filo Kodu bulunamadı.');
      err.status = 400;
      throw err;
    }

    const minDate = cfg.invoiceMinDate || DEFAULT_INVOICE_MIN_DATE;
    const minYear = Number(minDate.slice(0, 4)) || targetYear;
    if (targetYear < minYear) {
      return {
        year: targetYear,
        minDate,
        totalFetched: 0,
        importedCount: 0,
        updatedCount: 0,
        skippedBeforeMinDate: 0,
        periods: [],
      };
    }

    const beginDate =
      targetYear === minYear && minDate > `${targetYear}-01-01`
        ? minDate
        : `${targetYear}-01-01`;
    const endDate = `${targetYear}-12-31`;

    let rows = [];
    try {
      const resp = await soapCall(cfg.apiUrl, 'GetInvoiceReportList', {
        tokenKey,
        fleetCode,
        FaturaTipi: 'M',
        BeginDate: beginDate,
        EndDate: endDate,
      });
      rows = resp.rows || [];
    } catch (err) {
      if (err.isInvalidToken) throw err;
      const resp = await soapCall(cfg.apiUrl, 'GetInvoiceReport', {
        tokenKey,
        fleetCode,
        FaturaTipi: 'M',
        BeginDate: beginDate,
        EndDate: endDate,
      });
      rows = resp.rows || [];
    }

    let importedCount = 0;
    let updatedCount = 0;
    let skippedBeforeMinDate = 0;
    for (const r of rows) {
      const referansNo = String(r.ReferansNo || r.FaturaNo || '').trim();
      if (!referansNo) continue;

      const faturaTarihi = String(r.FaturaTarihi || '').slice(0, 10);
      if (!faturaTarihi || faturaTarihi < minDate) {
        skippedBeforeMinDate++;
        continue;
      }
      const vadeTarihi = r.VadeTarihi ? String(r.VadeTarihi).slice(0, 10) : null;
      const tutar = parseOpetDecimal(r.Tutar);
      const periodNr = deriveInvoicePeriodFromDate(faturaTarihi);

      const existing = await prisma.opetInvoice.findUnique({ where: { referansNo } });
      if (existing) {
        await prisma.opetInvoice.update({
          where: { id: existing.id },
          data: {
            faturaNo: r.FaturaNo || existing.faturaNo,
            faturaTarihi: faturaTarihi || existing.faturaTarihi,
            vadeTarihi: vadeTarihi || existing.vadeTarihi,
            tutar,
            fleetCode,
            invoicePeriodNr: existing.invoicePeriodNr || periodNr || null,
            syncedAt: new Date(),
          },
        });
        updatedCount++;
      } else {
        await prisma.opetInvoice.create({
          data: {
            referansNo,
            faturaNo: r.FaturaNo || null,
            faturaTarihi,
            vadeTarihi,
            tutar,
            faturaTipi: 'M',
            fleetCode,
            invoicePeriodNr: periodNr || null,
            reconciledStatus: 'Bekliyor',
          },
        });
        importedCount++;
      }
    }

    let periods = [];
    try {
      const pRes = await soapCall(cfg.apiUrl, 'GetInvoicePeriodsIncludeOpen', { tokenKey });
      periods = pRes.rows || [];
    } catch { /* ignore */ }

    return {
      year: targetYear,
      minDate,
      totalFetched: rows.length,
      importedCount,
      updatedCount,
      skippedBeforeMinDate,
      periods,
    };
  });
}

async function applyContractDiscountToOpetExpenses(prisma, discountRate) {
  const rate = Math.max(0, Math.min(100, Number(discountRate) || 0));
  const expenses = await prisma.expense.findMany({
    where: { type: 'Yakıt', source: 'opet' },
    select: { id: true, amount: true },
  });
  let updated = 0;
  for (const exp of expenses) {
    const discountPercent = rate > 0 ? rate : null;
    const discountTl = rate > 0 ? Number(((Number(exp.amount || 0) * rate) / 100).toFixed(2)) : null;
    const netAmount = rate > 0 ? Number((Number(exp.amount || 0) - discountTl).toFixed(2)) : null;
    await prisma.expense.update({
      where: { id: exp.id },
      data: { discountPercent, discountTl, netAmount },
    });
    updated++;
  }
  return { discountRate: rate, updatedCount: updated };
}

async function getInvoiceReconciliation(prisma) {
  const [invoices, opetExpenses, cfg] = await Promise.all([
    prisma.opetInvoice.findMany({ orderBy: { faturaTarihi: 'desc' } }),
    prisma.expense.findMany({
      where: { type: 'Yakıt', source: 'opet' },
      orderBy: { date: 'desc' },
    }),
    getOpetConfig(prisma),
  ]);

  const enriched = invoices.map((inv) => {
    const period = inv.invoicePeriodNr || deriveInvoicePeriodFromDate(inv.faturaTarihi);
    const range = invoicePeriodToDateRange(period);

    const matched = opetExpenses.filter((exp) => {
      if (period && exp.invoicePeriodNr) {
        return exp.invoicePeriodNr === period;
      }
      if (range) {
        const d = new Date(exp.date);
        return d >= range.start && d <= range.end;
      }
      return false;
    });

    const receiptGrossTotal = Number(matched.reduce((s, e) => s + Number(e.amount || 0), 0).toFixed(2));
    const storedDiscountTotal = Number(matched.reduce((s, e) => s + Number(e.discountTl || 0), 0).toFixed(2));
    const effectiveDiscountTotal =
      storedDiscountTotal > 0
        ? storedDiscountTotal
        : cfg.discountRate > 0
          ? Number(((receiptGrossTotal * cfg.discountRate) / 100).toFixed(2))
          : 0;
    const receiptNetTotal = Number(Math.max(0, receiptGrossTotal - effectiveDiscountTotal).toFixed(2));
    const receiptLitersTotal = Number(matched.reduce((s, e) => s + Number(e.liters || 0), 0).toFixed(2));

    const grossDiff = Number((inv.tutar - receiptGrossTotal).toFixed(2));
    const afterDiscountDiff = Number((inv.tutar - receiptNetTotal).toFixed(2));
    const closestDiff =
      effectiveDiscountTotal > 0 || Math.abs(afterDiscountDiff) < Math.abs(grossDiff)
        ? afterDiscountDiff
        : grossDiff;

    let computedStatus = 'Bekliyor';
    if (matched.length === 0) {
      computedStatus = 'Fiş Eksik';
    } else if (Math.abs(closestDiff) <= 2.0) {
      computedStatus = 'Mutabık';
    } else {
      computedStatus = 'Fark Var';
    }

    const effectiveStatus = inv.reconciledStatus === 'Onaylandı' ? 'Onaylandı' : computedStatus;

    return {
      ...inv,
      invoicePeriodNr: period || inv.invoicePeriodNr,
      matchedReceiptCount: matched.length,
      receiptLitersTotal,
      receiptGrossTotal,
      receiptDiscountTotal: effectiveDiscountTotal,
      receiptNetTotal,
      difference: closestDiff,
      computedStatus,
      effectiveStatus,
      receipts: matched.map((m) => ({
        id: m.id,
        plate: m.plate,
        date: m.date,
        station: m.station,
        liters: m.liters,
        amount: m.amount,
        discountTl: m.discountTl,
        receiptNr: m.receiptNr,
        isUtts: m.isUtts,
      })),
    };
  });

  return enriched;
}

module.exports = {
  DEFAULT_OPET_URL,
  SETTING_KEYS,
  parseSoapResponse,
  parseOpetDecimal,
  parseOpetDate,
  compactPlate,
  formatPlateForOpet,
  findMatchingVehicle,
  saveSettings,
  getOpetConfig,
  soapCall,
  checkOpetCredentials,
  loginOpet,
  getValidToken,
  withOpetToken,
  discoverFleetsAndGroups,
  syncOpetVehicles,
  syncOpetSales,
  updateVehicleRefuelStatus,
  syncOpetInvoices,
  applyContractDiscountToOpetExpenses,
  getInvoiceReconciliation,
};
