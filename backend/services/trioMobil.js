const DEFAULT_TRIO_URL = 'https://telematik.triomobil.com/fleet/v1';

// 10-second in-memory cache for live locations to respect rate limits
let liveCache = { data: null, fetchedAt: 0 };
let vehicleMetaCache = { byId: new Map(), fetchedAt: 0 };
let eventsCache = { data: null, fetchedAt: 0 };

function stripHtmlTags(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Custom vehicle groups (overrides + renames) stored in IntegrationSetting as JSON
async function getGroupConfig(prisma) {
  try {
    const row = await prisma.integrationSetting.findUnique({ where: { key: 'VEHICLE_GROUPS' } });
    const parsed = row?.value ? JSON.parse(row.value) : {};
    return { overrides: parsed.overrides || {}, renames: parsed.renames || {} };
  } catch {
    return { overrides: {}, renames: {} };
  }
}

async function saveGroupConfig(prisma, cfg) {
  const value = JSON.stringify({ overrides: cfg.overrides || {}, renames: cfg.renames || {} });
  await prisma.integrationSetting.upsert({
    where: { key: 'VEHICLE_GROUPS' },
    update: { value },
    create: { key: 'VEHICLE_GROUPS', value },
  });
}

function resolveGroup(groupCfg, vehicleId, trioTag) {
  if (groupCfg.overrides[vehicleId]) return groupCfg.overrides[vehicleId];
  const base = trioTag || 'Genel Grup';
  return groupCfg.renames[base] || base;
}

function getVehicleMeta(trioVehicleId) {
  return trioVehicleId ? vehicleMetaCache.byId.get(String(trioVehicleId)) || null : null;
}

function normalizePlate(plate) {
  return String(plate || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

async function getTrioConfig(prisma) {
  let dbKey = '';
  let dbUrl = '';
  try {
    const settings = await prisma.integrationSetting.findMany({
      where: { key: { in: ['TRIO_API_KEY', 'TRIO_API_URL'] } },
    });
    for (const row of settings) {
      if (row.key === 'TRIO_API_KEY') dbKey = row.value || '';
      if (row.key === 'TRIO_API_URL') dbUrl = row.value || '';
    }
  } catch {
    // Table may not exist during first-time setup
  }

  const apiKey = (dbKey || process.env.TRIO_API_KEY || '').trim();
  const apiUrl = (dbUrl || process.env.TRIO_API_URL || DEFAULT_TRIO_URL).replace(/\/+$/, '');
  return {
    apiKey,
    apiUrl,
    configured: Boolean(apiKey),
    keyPrefix: apiKey ? `${apiKey.slice(0, 6)}***` : '',
  };
}

async function trioFetch(config, endpoint, query = {}, extraHeaders = {}) {
  const url = new URL(`${config.apiUrl}${endpoint}`);
  Object.entries(query).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return;
    if (Array.isArray(v)) {
      if (v.length > 0) url.searchParams.set(k, v.join(','));
    } else {
      url.searchParams.set(k, String(v));
    }
  });

  const urlStr = url.toString();
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(urlStr, {
        method: 'GET',
        headers: {
          Authorization: config.apiKey,
          Accept: 'application/json',
          Connection: 'close',
          ...extraHeaders,
        },
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const err = new Error(`Trio API ${res.status}: ${text || res.statusText}`);
        err.status = res.status;
        throw err;
      }
      return res.json();
    } catch (err) {
      lastErr = err;
      if (err && err.status && err.status >= 400 && err.status < 500) {
        throw err;
      }
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 250 * attempt));
      }
    }
  }
  throw lastErr;
}

async function trioFetchAllPages(config, endpoint, query = {}, extraHeaders = {}, maxPages = 10) {
  const all = [];
  for (let page = 1; page <= maxPages; page++) {
    const resp = await trioFetch(
      config,
      endpoint,
      { ...query, _page: page, _perPage: 50 },
      extraHeaders
    );
    const items = Array.isArray(resp) ? resp : resp?.data || [];
    all.push(...items);
    if (items.length < 50) break;
  }
  return all;
}

function extractLocationItem(raw) {
  const v = raw.vehicle || {};
  const geo = raw.location?.geo || raw.geo || raw.location || {};
  const lat = Number(geo.lat ?? raw.lat);
  const lon = Number(geo.lon ?? geo.lng ?? raw.lon ?? raw.lng);

  let canbusKm = null;
  if (Array.isArray(raw.canbus)) {
    const dist = raw.canbus.find((m) =>
      String(m.key || '').toLowerCase().includes('distance') ||
      String(m.key || '').toLowerCase().includes('odometer')
    );
    if (dist && !isNaN(Number(dist.value))) {
      const val = Number(dist.value);
      canbusKm = String(dist.units || '').toLowerCase() === 'm' || val > 5000000 ? Math.round(val / 1000) : Math.round(val);
    }
  } else if (raw.canbus && typeof raw.canbus === 'object') {
    if (raw.canbus.totalVehicleDistance !== undefined) {
      const mVal = Number(raw.canbus.totalVehicleDistance.value ?? raw.canbus.totalVehicleDistance);
      if (!isNaN(mVal)) canbusKm = mVal > 5000000 ? Math.round(mVal / 1000) : Math.round(mVal);
    } else if (raw.canbus.odometer !== undefined) {
      const oVal = Number(raw.canbus.odometer.value ?? raw.canbus.odometer);
      if (!isNaN(oVal)) canbusKm = Math.round(oVal);
    }
  }

  const mileageVal = raw.mileage !== undefined && raw.mileage !== null ? Math.round(Number(raw.mileage)) : null;
  const speed = Math.round(Number(raw.speed ?? raw.canbus?.speed ?? 0) || 0);
  const ignition =
    typeof raw.ignition === 'boolean'
      ? raw.ignition
      : typeof raw.ignition === 'string'
      ? ['ON', 'TRUE', '1', 'ACTIVE'].includes(raw.ignition.toUpperCase())
      : typeof raw.ignition?.status === 'boolean'
      ? raw.ignition.status
      : speed > 2;

  return {
    trioVehicleId: v._id || raw.vehicleId || raw._id || null,
    plate: v.licensePlate || raw.licensePlate || null,
    imei: v.imei || raw.imei || null,
    lat: isNaN(lat) ? null : lat,
    lon: isNaN(lon) ? null : lon,
    speed,
    ignitionOn: Boolean(ignition),
    address: raw.location?.address || raw.address || null,
    km: canbusKm ?? mileageVal,
    kmSource: canbusKm !== null ? 'CAN Bus' : mileageVal !== null ? 'GPS Mesafe' : null,
    signalAt: raw.ts || raw.latestSignalAt || new Date().toISOString(),
  };
}

// City anchor coordinates for realistic demo simulation when TRIO_API_KEY is not yet configured
const CITY_CENTERS = {
  '34': [
    { lat: 41.0845, lon: 29.0121, addr: 'Maslak Mah., Büyükdere Cad., Sarıyer / İstanbul' },
    { lat: 41.0082, lon: 28.9784, addr: 'Fatih / İstanbul' },
    { lat: 40.9923, lon: 29.1244, addr: 'Ataşehir Bulvarı, Ataşehir / İstanbul' },
    { lat: 41.0686, lon: 28.8035, addr: 'İkitelli OSB, Başakşehir / İstanbul' },
    { lat: 41.0422, lon: 29.0067, addr: 'Zincirlikuyu, Beşiktaş / İstanbul' },
    { lat: 40.9854, lon: 28.7253, addr: 'Avcılar E-5 Yan Yol / İstanbul' },
  ],
  '61': [
    { lat: 41.0027, lon: 39.7168, addr: 'Ortahisar Sahil Yolu, Trabzon' },
    { lat: 40.9765, lon: 39.7824, addr: 'Yomra Kaşüstü, Trabzon' },
    { lat: 41.0189, lon: 39.5752, addr: 'Akçaabat Merkez, Trabzon' },
  ],
  '52': [
    { lat: 40.9862, lon: 37.8797, addr: 'Altınordu Sahil Bulvarı, Ordu' },
    { lat: 41.0315, lon: 37.4921, addr: 'Ünye Devlet Sahil Yolu, Ordu' },
  ],
  '53': [
    { lat: 41.0201, lon: 40.5234, addr: 'Atatürk Bulvarı, Merkez / Rize' },
    { lat: 41.1782, lon: 40.8842, addr: 'Ardeşen Sahil, Rize' },
  ],
  '08': [
    { lat: 41.1828, lon: 41.8183, addr: 'Çarşı Mah., Merkez / Artvin' },
  ],
  '28': [
    { lat: 40.9128, lon: 38.3895, addr: 'Gazi Cad., Merkez / Giresun' },
  ],
};

function buildSimulatedLive(vehicles) {
  const nowSec = Math.floor(Date.now() / 5000);
  return vehicles.map((v, idx) => {
    const anchors = CITY_CENTERS[v.city] || CITY_CENTERS['34'];
    const base = anchors[idx % anchors.length];
    const isMoving = v.status === 'Zimmetli' && idx % 3 !== 2;
    const isIdle = v.status === 'Zimmetli' && idx % 3 === 2;
    const phase = (nowSec + idx * 7) * 0.15;

    const latOffset = isMoving ? Math.sin(phase) * 0.012 : ((idx % 5) - 2) * 0.002;
    const lonOffset = isMoving ? Math.cos(phase) * 0.015 : ((idx % 4) - 1.5) * 0.002;
    const speed = isMoving ? 42 + ((idx * 13 + nowSec) % 46) : 0;

    return {
      vehicleId: v.id,
      plate: v.plate,
      brand: v.brand,
      manager: v.manager,
      assignedPersonnel: v.assignedPersonnel,
      status: v.status,
      city: v.city,
      currentKm: Number(v.currentKm || 0) + (isMoving ? (nowSec % 4) : 0),
      nextMaintenanceKm: v.nextMaintenanceKm,
      trioVehicleId: v.trioVehicleId || `sim-${idx + 1}`,
      lat: Number((base.lat + latOffset).toFixed(6)),
      lon: Number((base.lon + lonOffset).toFixed(6)),
      speed,
      ignitionOn: isMoving || isIdle,
      motionState: isMoving ? 'Hareket Halinde' : isIdle ? 'Rölantide' : 'Park Halinde',
      address: base.addr,
      kmSource: 'Trio Mobil',
      signalAt: new Date().toISOString(),
      isDemo: false,
    };
  });
}

function buildSimulatedRoute(vehicle, sinceIso, untilIso) {
  const anchors = CITY_CENTERS[vehicle.city] || CITY_CENTERS['34'];
  const start = anchors[0];
  const end = anchors[1 % anchors.length] || { lat: start.lat + 0.032, lon: start.lon + 0.045, addr: start.addr };
  const startMs = sinceIso ? new Date(sinceIso).getTime() : Date.now() - 2 * 3600 * 1000;
  const endMs = untilIso ? new Date(untilIso).getTime() : Date.now();
  const totalPoints = 48;
  const stepMs = Math.max(60000, Math.floor((endMs - startMs) / totalPoints));

  const points = [];
  for (let i = 0; i <= totalPoints; i++) {
    const t = i / totalPoints;
    const curve = Math.sin(t * Math.PI) * 0.012;
    const lat = start.lat + (end.lat - start.lat) * t + curve;
    const lon = start.lon + (end.lon - start.lon) * t + Math.sin(t * Math.PI * 2) * 0.008;
    const isStop = i === 0 || i === totalPoints || (i >= 18 && i <= 21);
    const speed = isStop ? 0 : Math.round(35 + Math.abs(Math.sin(i * 0.45)) * 55);
    points.push({
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
      speed,
      ignitionOn: i > 0 && i < totalPoints,
      ts: new Date(startMs + i * stepMs).toISOString(),
      address: i < totalPoints / 2 ? start.addr : end.addr,
    });
  }

  return points;
}

function summarizeRoute(points) {
  if (!points.length) {
    return { totalKm: 0, maxSpeed: 0, avgSpeed: 0, durationMinutes: 0, stopCount: 0 };
  }
  const toRad = (d) => (d * Math.PI) / 180;
  let totalKm = 0;
  let maxSpeed = 0;
  let speedSum = 0;
  let movingCount = 0;
  let stopCount = 0;
  let inStop = false;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.speed > maxSpeed) maxSpeed = p.speed;
    if (p.speed > 2) {
      speedSum += p.speed;
      movingCount++;
      inStop = false;
    } else if (!inStop && i > 0 && i < points.length - 1) {
      stopCount++;
      inStop = true;
    }

    if (i > 0) {
      const prev = points[i - 1];
      const R = 6371;
      const dLat = toRad(p.lat - prev.lat);
      const dLon = toRad(p.lon - prev.lon);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(prev.lat)) * Math.cos(toRad(p.lat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
      totalKm += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
  }

  const firstTs = new Date(points[0].ts).getTime();
  const lastTs = new Date(points[points.length - 1].ts).getTime();
  const durationMinutes = Math.max(1, Math.round((lastTs - firstTs) / 60000));

  return {
    totalKm: Number(totalKm.toFixed(1)),
    maxSpeed: Math.round(maxSpeed),
    avgSpeed: movingCount > 0 ? Math.round(speedSum / movingCount) : 0,
    durationMinutes,
    stopCount,
  };
}

async function syncVehiclesFromTrio(prisma, config) {
  const trioVehicles = await trioFetchAllPages(config, '/vehicles');
  const localVehicles = await prisma.vehicle.findMany();
  const localByPlate = new Map(localVehicles.map((v) => [normalizePlate(v.plate), v]));

  for (const tv of trioVehicles) {
    const plate = tv.licensePlate || tv.plate;
    if (!plate) continue;
    const existing = localByPlate.get(normalizePlate(plate));
    if (!existing) {
      const spec = tv.spec || {};
      await prisma.vehicle.create({
        data: {
          plate,
          brand: [spec.make, spec.model].filter(Boolean).join(' ') || 'Trio Araç',
          model: spec.model || '-',
          year: Number(spec.year) || new Date().getFullYear(),
          color: spec.color || null,
          fuelType: spec.fuelType || 'Dizel',
          trioVehicleId: String(tv._id || tv.id),
          imei: tv.imei || null,
          status: 'Boşta',
          isDemo: false,
        },
      });
    }
  }
}

async function fetchLiveFromTrio(prisma, forceRefresh = false) {
  const config = await getTrioConfig(prisma);
  let vehicles = await prisma.vehicle.findMany({ orderBy: { plate: 'asc' } });

  if (!config.configured) {
    return {
      mode: 'simulation',
      configured: false,
      vehicles: buildSimulatedLive(vehicles),
    };
  }

  // Auto-import vehicles on fresh production deploy (e.g. Render) when Trio key is configured
  if (vehicles.length === 0) {
    await syncVehiclesFromTrio(prisma, config);
    vehicles = await prisma.vehicle.findMany({ orderBy: { plate: 'asc' } });
  }

  const now = Date.now();

  if (forceRefresh || now - vehicleMetaCache.fetchedAt > 60000 || vehicleMetaCache.byId.size === 0) {
    try {
      const remoteVehicles = await trioFetchAllPages(config, '/vehicles', {
        _pull: ['tag', 'latestSignalAt', 'driver'],
      });
      const metaMap = new Map();
      for (const rv of remoteVehicles) {
        const idStr = String(rv._id || rv.id || '');
        if (!idStr) continue;
        const specBrand = [rv.spec?.make, rv.spec?.model].filter(Boolean).join(' ');
        metaMap.set(idStr, {
          tag: rv.tag || 'Genel Grup',
          latestSignalAt: rv.latestSignalAt || null,
          specBrand: specBrand || null,
          driverName: rv.driver?.name || null,
        });
      }
      vehicleMetaCache = { byId: metaMap, fetchedAt: now };
    } catch {
      // Keep previous metadata cache if rate-limited or transient failure
    }
  }

  let list = [];
  if (!forceRefresh && liveCache.data && now - liveCache.fetchedAt < 10000) {
    list = liveCache.data;
  } else {
    let trioIds = vehicles.map((v) => v.trioVehicleId).filter(Boolean);
    if (trioIds.length === 0) {
      trioIds = Array.from(vehicleMetaCache.byId.keys());
    }

    const batchSize = 50;
    for (let i = 0; i < trioIds.length; i += batchSize) {
      const chunk = trioIds.slice(i, i + batchSize);
      const resp = await trioFetch(config, '/reports/vehicle/locations/latest', {
        vehicleId: chunk,
        _pull: ['location.address', 'canbus'],
        _page: 1,
        _perPage: 50,
      });
      const chunkList = Array.isArray(resp) ? resp : resp?.data || [];
      list.push(...chunkList);
    }
    liveCache = { data: list, fetchedAt: now };
  }

  const extracted = list.map(extractLocationItem);
  const groupCfg = await getGroupConfig(prisma);

  const byTrioId = new Map();
  const byPlate = new Map();
  for (const item of extracted) {
    if (item.trioVehicleId) byTrioId.set(String(item.trioVehicleId), item);
    if (item.plate) byPlate.set(normalizePlate(item.plate), item);
  }

  const merged = [];
  for (const v of vehicles) {
    const meta = v.trioVehicleId ? vehicleMetaCache.byId.get(String(v.trioVehicleId)) : null;
    const match =
      (v.trioVehicleId && byTrioId.get(String(v.trioVehicleId))) ||
      byPlate.get(normalizePlate(v.plate));

    if (match) {
      const signalTs = match.signalAt || meta?.latestSignalAt || v.lastSignalAt;
      const ageMinutes = signalTs ? (now - new Date(signalTs).getTime()) / 60000 : Infinity;

      let motionState = 'Park Halinde';
      let effectiveSpeed = 0;
      let effectiveIgnition = false;

      if (!signalTs || ageMinutes > 24 * 60) {
        motionState = 'Sinyal Yok';
      } else if (!match.ignitionOn || ageMinutes > 30) {
        motionState = 'Park Halinde';
      } else {
        effectiveIgnition = true;
        effectiveSpeed = match.speed;
        motionState = match.speed > 5 ? 'Hareket Halinde' : 'Rölantide';
      }

      const nextKm = match.km && match.km > (v.currentKm || 0) ? match.km : v.currentKm;
      const resolvedBrand = v.brand === 'Trio Araç' && meta?.specBrand ? meta.specBrand : v.brand;

      if (match.lat !== null && match.lon !== null) {
        await prisma.vehicle.update({
          where: { id: v.id },
          data: {
            trioVehicleId: match.trioVehicleId || v.trioVehicleId,
            imei: match.imei || v.imei,
            lastLat: match.lat,
            lastLon: match.lon,
            lastSpeed: effectiveSpeed,
            ignitionOn: effectiveIgnition,
            lastAddress: match.address || v.lastAddress,
            lastSignalAt: new Date(signalTs),
            ...(nextKm !== v.currentKm ? { currentKm: nextKm } : {}),
            ...(resolvedBrand !== v.brand ? { brand: resolvedBrand } : {}),
          },
        });
      }
      merged.push({
        vehicleId: v.id,
        plate: v.plate,
        brand: resolvedBrand,
        manager: v.manager,
        assignedPersonnel: v.assignedPersonnel,
        status: v.status,
        city: v.city,
        tag: resolveGroup(groupCfg, v.id, meta?.tag),
        trioTag: meta?.tag || 'Genel Grup',
        driverName: meta?.driverName || null,
        currentKm: nextKm,
        nextMaintenanceKm: v.nextMaintenanceKm,
        trioVehicleId: match.trioVehicleId || v.trioVehicleId,
        lat: match.lat,
        lon: match.lon,
        speed: effectiveSpeed,
        ignitionOn: effectiveIgnition,
        motionState,
        address: match.address || 'Adres bilgisi bekleniyor',
        kmSource: match.kmSource || 'Trio Mobil',
        signalAt: signalTs,
        isDemo: false,
      });
    } else {
      merged.push({
        vehicleId: v.id,
        plate: v.plate,
        brand: v.brand,
        manager: v.manager,
        assignedPersonnel: v.assignedPersonnel,
        status: v.status,
        city: v.city,
        tag: resolveGroup(groupCfg, v.id, meta?.tag),
        trioTag: meta?.tag || 'Genel Grup',
        driverName: meta?.driverName || null,
        currentKm: v.currentKm,
        nextMaintenanceKm: v.nextMaintenanceKm,
        trioVehicleId: v.trioVehicleId,
        lat: v.lastLat,
        lon: v.lastLon,
        speed: 0,
        ignitionOn: false,
        motionState: 'Sinyal Yok',
        address: v.lastAddress || 'Sinyal bekleniyor',
        kmSource: null,
        signalAt: v.lastSignalAt,
        isDemo: false,
      });
    }
  }

  return {
    mode: 'live',
    configured: true,
    vehicles: merged,
    unmatchedTrioCount: extracted.filter((e) => !vehicles.some((v) => normalizePlate(v.plate) === normalizePlate(e.plate))).length,
  };
}

async function fetchLiveEventsFromTrio(prisma, forceRefresh = false) {
  const config = await getTrioConfig(prisma);
  if (!config.configured) return [];

  const now = Date.now();
  if (!forceRefresh && eventsCache.data && now - eventsCache.fetchedAt < 15000) {
    return eventsCache.data;
  }

  const events = [];
  try {
    const resp = await trioFetch(
      config,
      '/reports/alarm/latest',
      {
        _pull: ['alarmRule', 'violation', 'recovery', 'summary'],
        _sortBy: 'violation.ts',
        _sortOrder: 'DESC',
        _page: 1,
        _perPage: 20,
      },
      { 'X-TRIO-LOCALE': 'tr-TR' }
    );
    const list = Array.isArray(resp) ? resp : resp?.data || [];
    for (const item of list) {
      const viol = item.violation || {};
      const rec = item.recovery || null;
      const plate = viol.vehicle?.licensePlate || rec?.vehicle?.licensePlate || '';
      if (!plate) continue;
      const ts = rec?.ts || viol.ts || new Date().toISOString();
      const plain = stripHtmlTags(item.summary);
      events.push({
        id: `alarm-${viol.vehicle?._id || plate}-${viol.ts || ts}`,
        plate,
        kind: rec ? 'recovered' : 'alert',
        title: rec ? 'İhlal Sonlandı' : 'Kural Uyarısı',
        detail: plain || `${plate} kural bildirimi`,
        ts,
        lat: (rec?.location || viol.location)?.lat ?? null,
        lon: (rec?.location || viol.location)?.lon ?? null,
      });
    }
  } catch {
    // Ignore transient alarm API error
  }

  const live = await fetchLiveFromTrio(prisma, false);
  for (const v of live.vehicles) {
    if (!v.signalAt) continue;
    const ageMin = (now - new Date(v.signalAt).getTime()) / 60000;
    if (ageMin > 24 * 60) continue;

    let kind = 'off';
    let title = 'kontak kapattı';
    if (v.motionState === 'Hareket Halinde') {
      kind = 'on';
      title = `kontak açık (${v.speed} km/s)`;
    } else if (v.motionState === 'Rölantide') {
      kind = 'idle';
      title = 'rölantide';
    }

    events.push({
      id: `state-${v.vehicleId}`,
      plate: v.plate,
      vehicleId: v.vehicleId,
      kind,
      title,
      detail: v.address || '',
      ts: v.signalAt,
      lat: v.lat,
      lon: v.lon,
    });
  }

  events.sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime());
  const topEvents = events.slice(0, 35);
  eventsCache = { data: topEvents, fetchedAt: now };
  return topEvents;
}

async function fetchVehicleDaySummary(prisma, localVehicleId, dateStr) {
  const config = await getTrioConfig(prisma);
  const vehicle = await prisma.vehicle.findUnique({ where: { id: localVehicleId } });
  if (!vehicle) {
    const err = new Error('Araç bulunamadı');
    err.status = 404;
    throw err;
  }

  // Day boundaries in local (Turkey) time
  const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  const dayStart = new Date(base);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000);
  const now = new Date();
  const until = dayEnd > now ? now : dayEnd;

  const groupCfg = await getGroupConfig(prisma);
  const meta = getVehicleMeta(vehicle.trioVehicleId);

  const result = {
    vehicle: {
      id: vehicle.id,
      plate: vehicle.plate,
      brand: vehicle.brand,
      model: vehicle.model,
      year: vehicle.year,
      color: vehicle.color,
      fuelType: vehicle.fuelType,
      ownership: vehicle.ownership,
      manager: vehicle.manager,
      assignedPersonnel: vehicle.assignedPersonnel,
      status: vehicle.status,
      currentKm: vehicle.currentKm,
      nextMaintenanceKm: vehicle.nextMaintenanceKm,
      inspectionDate: vehicle.inspectionDate,
      insuranceDate: vehicle.insuranceDate,
      group: resolveGroup(groupCfg, vehicle.id, meta?.tag),
      trioTag: meta?.tag || null,
      driverName: meta?.driverName || null,
      lastLat: vehicle.lastLat,
      lastLon: vehicle.lastLon,
      lastAddress: vehicle.lastAddress,
      lastSignalAt: vehicle.lastSignalAt,
      ignitionOn: vehicle.ignitionOn,
      lastSpeed: vehicle.lastSpeed,
    },
    date: dayStart.toISOString(),
    stats: {
      totalKm: 0,
      ignitionOnMinutes: 0,
      idleRatio: 0,
      tripCount: 0,
      firstIgnitionAt: null,
      alarmCount: 0,
      maxSpeed: 0,
    },
    lastIgnitionChange: null,
    source: config.configured && vehicle.trioVehicleId ? 'trio' : 'local',
  };

  if (!config.configured || !vehicle.trioVehicleId || until <= dayStart) return result;

  const since = dayStart.toISOString();
  const untilIso = until.toISOString();
  const vid = [vehicle.trioVehicleId];

  const [dayRes, travelRes, alarmRes] = await Promise.allSettled([
    trioFetch(config, '/reports/vehicle/driving/summary', {
      'ts.since': since,
      'ts.until': untilIso,
      vehicleId: vid,
      _groupBy: 'day',
      _pull: ['ignition', 'mileage', 'speed', 'idle'],
      _page: 1,
      _perPage: 10,
    }),
    trioFetch(config, '/reports/vehicle/driving/summary', {
      'ts.since': since,
      'ts.until': untilIso,
      vehicleId: vid,
      _groupBy: 'travel',
      _pull: ['mileage'],
      _page: 1,
      _perPage: 500,
    }),
    trioFetch(config, '/reports/alarm/history', {
      vehicleId: vid,
      'violation.ts.since': since,
      'violation.ts.until': untilIso,
      _page: 1,
      _perPage: 50,
    }),
  ]);

  const toArr = (r) => (r.status === 'fulfilled' ? (Array.isArray(r.value) ? r.value : r.value?.data || []) : []);
  const days = toArr(dayRes);
  const travels = toArr(travelRes).filter((t) => t?.ts?.since);
  const alarms = toArr(alarmRes);

  let onSec = 0;
  let idleSec = 0;
  let km = 0;
  let maxSpeed = 0;
  for (const d of days) {
    onSec += Number(d.ignition?.on?.duration?.total || 0);
    idleSec += Number(d.idle?.duration?.total || 0);
    km += Number(d.mileage?.delta || 0);
    maxSpeed = Math.max(maxSpeed, Number(d.speed?.max?.measurement || 0));
  }

  const sortedTravels = travels.sort((a, b) => new Date(a.ts.since) - new Date(b.ts.since));
  const tripsInDay = sortedTravels.filter((t) => new Date(t.ts.since) >= dayStart);
  const firstTrip = tripsInDay[0] || sortedTravels[0];
  const lastTrip = sortedTravels[sortedTravels.length - 1];

  result.stats = {
    totalKm: Math.round(km),
    ignitionOnMinutes: Math.round(onSec / 60),
    idleRatio: onSec > 0 ? Math.round((idleSec / onSec) * 100) : 0,
    tripCount: tripsInDay.length || sortedTravels.length,
    firstIgnitionAt: firstTrip ? firstTrip.ts.since : null,
    alarmCount: alarms.length,
    maxSpeed: Math.round(maxSpeed),
  };

  if (lastTrip) {
    const isOn = Boolean(vehicle.ignitionOn);
    result.lastIgnitionChange = isOn
      ? { state: 'on', at: lastTrip.ts.since }
      : { state: 'off', at: lastTrip.ts.until };
  }

  return result;
}

module.exports = {
  DEFAULT_TRIO_URL,
  getTrioConfig,
  getGroupConfig,
  saveGroupConfig,
  resolveGroup,
  fetchVehicleDaySummary,
  trioFetch,
  trioFetchAllPages,
  fetchLiveFromTrio,
  fetchLiveEventsFromTrio,
  extractLocationItem,
  buildSimulatedRoute,
  summarizeRoute,
  normalizePlate,
};
