const { toTrParts } = require('./fuelReport');
const {
  getTrioConfig,
  trioFetch,
  trioFetchAllPages,
  extractLocationItem,
  normalizePlate,
  getGroupConfig,
  resolveGroup,
} = require('./trioMobil');
const { buildXlsxBuffer } = require('../utils/xlsxBuilder');

const TR_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

const TR_WEEKDAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cts'];
const TR_WEEKDAYS_FULL = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

const DEFAULT_CUTOFF_TIME = '09:00:00'; // > 09:00:00 is RED
const DEFAULT_MORNING_START = '06:00:00'; // Ignore 00:00-05:59 night driving
const DEFAULT_REPORT_TITLE = 'Trabzon DÇM Kontak Açma Takip';
const DEFAULT_TARGET_PLATES = ['52 ADF 687', '52 ADF 694', '52 ADF 695', '52 ADF 697'];

function parsePlateFilter(platesInput) {
  const raw = Array.isArray(platesInput)
    ? platesInput
    : String(platesInput ?? '').split(/[,;\n]+/);
  const normalized = raw.map((p) => normalizePlate(p)).filter(Boolean);
  return normalized.length > 0 ? new Set(normalized) : null;
}

const CITY_MAP = {
  TRABZON: 'Trabzon',
  ORDU: 'Ordu',
  GİRESUN: 'Giresun',
  GIRESUN: 'Giresun',
  RİZE: 'Rize',
  RIZE: 'Rize',
  SAMSUN: 'Samsun',
  ARTVİN: 'Artvin',
  ARTVIN: 'Artvin',
};

function toTitleTr(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const upper = w.toLocaleUpperCase('tr-TR');
      if (upper === '2A') return '2A';
      if (upper === 'SATIŞMD') return 'Satış Md';
      const first = upper.charAt(0);
      const rest = upper.slice(1).toLocaleLowerCase('tr-TR');
      return first + rest;
    })
    .join(' ');
}

function extractCityFromAddress(address) {
  const addr = String(address || '').trim();
  if (!addr) return '';
  // Prefer province immediately after "/" (e.g., "Çayeli/Rize, Türkiye")
  const slashMatch = addr.match(/\/\s*([A-Za-zÇĞIİÖŞÜçğıöşü]+)\s*(?:,|$)/);
  if (slashMatch) {
    const provUpper = slashMatch[1].toLocaleUpperCase('tr-TR');
    if (CITY_MAP[provUpper]) return CITY_MAP[provUpper];
  }
  const upper = addr.toLocaleUpperCase('tr-TR');
  for (const [k, label] of Object.entries(CITY_MAP)) {
    if (upper.includes(k)) return label;
  }
  return '';
}

function parseCityAndUnit(tag, vehicle, latestAddress = '') {
  const cleanTag = String(tag || '').trim();
  let tagCity = '';
  let unit = '';

  if (cleanTag) {
    const parts = cleanTag.split(/\s+/);
    const firstUpper = (parts[0] || '').toLocaleUpperCase('tr-TR');
    if (CITY_MAP[firstUpper]) {
      tagCity = CITY_MAP[firstUpper];
      unit = toTitleTr(parts.slice(1).join(' ')) || 'Merkez';
    } else {
      unit = toTitleTr(cleanTag);
    }
  }

  let explicitCity = '';
  if (vehicle?.city) {
    const cUpper = String(vehicle.city).trim().toLocaleUpperCase('tr-TR');
    explicitCity = CITY_MAP[cUpper] || toTitleTr(vehicle.city);
  }
  const addrCity = extractCityFromAddress(latestAddress || vehicle?.lastAddress);
  const city = explicitCity || addrCity || tagCity;

  return {
    city: city || '-',
    unit: unit || '-',
  };
}

function timeStrToSeconds(hms) {
  if (!hms) return null;
  const parts = String(hms).split(':').map(Number);
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return null;
  return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
}

function secondsToTimeStr(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '-';
  const s = Math.round(sec);
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function computeLateMinutes(timeStr, cutoffStr = DEFAULT_CUTOFF_TIME) {
  const tSec = timeStrToSeconds(timeStr);
  const cSec = timeStrToSeconds(cutoffStr);
  if (tSec === null || cSec === null || tSec <= cSec) return 0;
  return Math.max(1, Math.ceil((tSec - cSec) / 60));
}

function isSundayIso(isoDate) {
  const d = new Date(`${isoDate}T12:00:00+03:00`);
  return d.getUTCDay() === 0;
}

function getMonthSheetTitle(monthKey) {
  const [yStr, mStr] = String(monthKey).split('-');
  const mIdx = Number(mStr) - 1;
  return `${TR_MONTHS[mIdx] || mStr} ${yStr}`;
}

function formatDayColumnHeader(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const shortM = (TR_MONTHS[m - 1] || '').slice(0, 3);
  return `${d}.${shortM}`;
}

function listDateRangeIso(startIso, endIso) {
  const out = [];
  let cur = new Date(`${startIso}T12:00:00+03:00`).getTime();
  const end = new Date(`${endIso}T12:00:00+03:00`).getTime();
  while (cur <= end) {
    const iso = toTrParts(new Date(cur)).isoDate;
    if (!isSundayIso(iso)) out.push(iso);
    cur += 86400 * 1000;
  }
  return out;
}

function getCurrentWorkweekRange(targetIsoDate) {
  const d = new Date(`${targetIsoDate}T12:00:00+03:00`);
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMon = dow === 0 ? 6 : dow - 1;
  const monMs = d.getTime() - offsetToMon * 86400 * 1000;
  const monIso = toTrParts(new Date(monMs)).isoDate;
  return listDateRangeIso(monIso, targetIsoDate);
}

async function fetchRosterAndSyncDay(
  prisma,
  config,
  roster,
  isoDate,
  cutoffTime,
  morningStartTime = DEFAULT_MORNING_START
) {
  const since = new Date(`${isoDate}T${morningStartTime}+03:00`).toISOString();
  const dayEnd = new Date(`${isoDate}T23:59:59+03:00`);
  const now = new Date();
  const until = (dayEnd > now ? now : dayEnd).toISOString();
  if (new Date(until) <= new Date(since)) return;

  const ids = roster.map((r) => r.trioVehicleId).filter(Boolean);
  const allTravels = [];
  for (let i = 0; i < ids.length; i += 15) {
    const chunk = ids.slice(i, i + 15);
    const part = await trioFetchAllPages(
      config,
      '/reports/vehicle/driving/summary',
      {
        'ts.since': since,
        'ts.until': until,
        vehicleId: chunk,
        _groupBy: 'travel',
        _pull: ['mileage'],
        _perPage: 500,
      },
      {},
      15
    );
    allTravels.push(...part);
  }

  const byTrioId = new Map();
  for (const t of allTravels) {
    const tid = String(t.vehicle?._id || '');
    if (!tid || !t.ts?.since) continue;
    const parts = toTrParts(new Date(t.ts.since));
    if (parts.isoDate !== isoDate) continue;
    const tsDate = new Date(t.ts.since);
    const hms = `${String((tsDate.getUTCHours() + 3) % 24).padStart(2, '0')}:${String(tsDate.getUTCMinutes()).padStart(2, '0')}:${String(tsDate.getUTCSeconds()).padStart(2, '0')}`;
    if (hms < morningStartTime) continue;
    const prev = byTrioId.get(tid) || { firstAt: null, firstTimeStr: null, tripCount: 0, totalKm: 0 };
    prev.tripCount += 1;
    prev.totalKm += Math.round(Number(t.mileage?.delta || 0));
    if (!prev.firstTimeStr || hms < prev.firstTimeStr) {
      prev.firstTimeStr = hms;
      prev.firstAt = tsDate;
    }
    byTrioId.set(tid, prev);
  }

  const monthKey = isoDate.slice(0, 7);
  await prisma.$transaction(
    roster.map((r) => {
      const stat = byTrioId.get(r.trioVehicleId) || null;
      const firstTimeStr = stat ? stat.firstTimeStr : null;
      const isLate = Boolean(firstTimeStr && firstTimeStr > cutoffTime);
      const lateMinutes = isLate ? computeLateMinutes(firstTimeStr, cutoffTime) : 0;
      return prisma.dailyIgnitionLog.upsert({
        where: { isoDate_plate: { isoDate, plate: r.plate } },
        create: {
          isoDate,
          monthKey,
          plate: r.plate,
          trioVehicleId: r.trioVehicleId,
          city: r.city,
          unit: r.unit,
          driverName: r.driverName,
          firstIgnitionAt: stat ? stat.firstAt : null,
          firstTimeStr,
          isLate,
          lateMinutes,
          tripCount: stat ? stat.tripCount : 0,
          totalKm: stat ? stat.totalKm : 0,
        },
        update: {
          trioVehicleId: r.trioVehicleId,
          city: r.city,
          unit: r.unit,
          driverName: r.driverName,
          firstIgnitionAt: stat ? stat.firstAt : null,
          firstTimeStr,
          isLate,
          lateMinutes,
          tripCount: stat ? stat.tripCount : 0,
          totalKm: stat ? stat.totalKm : 0,
        },
      });
    })
  );
}

async function buildActiveRoster(prisma, config, plateSet = null) {
  const [localVehicles, groupCfg] = await Promise.all([
    prisma.vehicle.findMany({ orderBy: { plate: 'asc' } }),
    getGroupConfig(prisma),
  ]);
  const localByPlate = new Map(localVehicles.map((v) => [normalizePlate(v.plate), v]));

  let trioVehicles = [];
  if (config.configured) {
    try {
      trioVehicles = await trioFetchAllPages(config, '/vehicles', {
        _pull: ['tag', 'latestSignalAt', 'driver'],
      });
    } catch {
      trioVehicles = [];
    }
  }

  const cutoffActiveMs = Date.now() - 35 * 86400 * 1000;
  const roster = [];
  const seenPlates = new Set();

  for (const tv of trioVehicles) {
    const plate = String(tv.licensePlate || tv.plate || '').trim();
    if (!plate) continue;
    const norm = normalizePlate(plate);
    if (plateSet && !plateSet.has(norm)) continue;

    const lastSigMs = tv.latestSignalAt ? new Date(tv.latestSignalAt).getTime() : 0;
    if (!plateSet && lastSigMs < cutoffActiveMs) continue; // Ignore decommissioned devices unless explicitly listed

    seenPlates.add(norm);
    const local = localByPlate.get(norm);
    const trioId = String(tv._id || tv.id);
    let latestAddr = local?.lastAddress || '';
    const resolvedGroup = local ? resolveGroup(groupCfg, local.id, tv.tag) : tv.tag;
    let { city, unit } = parseCityAndUnit(resolvedGroup || tv.tag, local, latestAddr);
    const rawDriver = tv.driver?.name || local?.assignedPersonnel || local?.manager || '-';
    const driverName = String(rawDriver || '-').trim().toLocaleUpperCase('tr-TR');

    roster.push({
      plate,
      trioVehicleId: trioId,
      city,
      unit,
      tag: resolvedGroup || tv.tag || '',
      localVehicle: local || null,
      driverName: driverName || '-',
      vehicleStatus: local?.status || 'Aktif',
      lastAddress: latestAddr || null,
    });
  }

  // On fresh DB where local lastAddress is empty, fetch latest locations once for accurate province detection
  const missingAddrIds = roster
    .filter((r) => !r.lastAddress && !r.localVehicle?.city && r.trioVehicleId)
    .map((r) => r.trioVehicleId);
  if (config.configured && missingAddrIds.length > 0 && missingAddrIds.length <= 20) {
    try {
      const locResp = await trioFetch(config, '/reports/vehicle/locations/latest', {
        vehicleId: missingAddrIds,
        _pull: ['address'],
      });
      const locList = Array.isArray(locResp) ? locResp : locResp?.data || [];
      const addrByTrioId = new Map();
      for (const item of locList) {
        const ext = extractLocationItem(item);
        const tid = String(ext?.trioVehicleId || item?.vehicle?._id || '');
        if (tid && ext?.address) addrByTrioId.set(tid, ext.address);
      }
      for (const r of roster) {
        const addr = addrByTrioId.get(r.trioVehicleId);
        if (addr) {
          r.lastAddress = addr;
          r.city = parseCityAndUnit(r.tag, r.localVehicle, addr).city;
        }
      }
    } catch {
      // Optional enrichment
    }
  }

  // Fallback if Trio temporarily failed
  if (roster.length === 0) {
    for (const lv of localVehicles) {
      if (!lv.trioVehicleId) continue;
      const norm = normalizePlate(lv.plate);
      if (plateSet && !plateSet.has(norm)) continue;
      if (seenPlates.has(norm)) continue;
      const { city, unit } = parseCityAndUnit(resolveGroup(groupCfg, lv.id, null), lv);
      roster.push({
        plate: lv.plate,
        trioVehicleId: lv.trioVehicleId,
        city,
        unit,
        driverName: String(lv.assignedPersonnel || lv.manager || '-').toLocaleUpperCase('tr-TR'),
        vehicleStatus: lv.status || 'Aktif',
        lastAddress: lv.lastAddress || null,
      });
    }
  }

  roster.sort((a, b) => {
    const c = a.city.localeCompare(b.city, 'tr-TR');
    if (c !== 0) return c;
    const u = a.unit.localeCompare(b.unit, 'tr-TR');
    if (u !== 0) return u;
    return a.plate.localeCompare(b.plate, 'tr-TR');
  });

  return roster;
}

async function syncAndBuildIgnitionReportData(
  prisma,
  {
    date = '',
    cutoffTime = DEFAULT_CUTOFF_TIME,
    morningStartTime = DEFAULT_MORNING_START,
    syncFromTrio = true,
    forceResync = false,
    plates = DEFAULT_TARGET_PLATES,
    reportTitle = DEFAULT_REPORT_TITLE,
  } = {}
) {
  const target = date
    ? toTrParts(new Date(`${date}T12:00:00+03:00`))
    : toTrParts(new Date());

  const targetMonthKey = `${target.year}-${target.month}`;
  const monthStartIso = `${targetMonthKey}-01`;
  const monthDays = listDateRangeIso(monthStartIso, target.isoDate);
  const weekDays = getCurrentWorkweekRange(target.isoDate);
  const allNeededDays = Array.from(new Set([...monthDays, ...weekDays])).sort();

  const plateSet = parsePlateFilter(plates);
  const config = await getTrioConfig(prisma);
  const roster = await buildActiveRoster(prisma, config, plateSet);
  const rosterPlates = roster.map((r) => r.plate);

  if (syncFromTrio && config.configured && roster.length > 0) {
    const existingCounts = await prisma.dailyIgnitionLog.groupBy({
      by: ['isoDate'],
      where: {
        isoDate: { in: allNeededDays },
        ...(rosterPlates.length > 0 ? { plate: { in: rosterPlates } } : {}),
      },
      _count: { _all: true },
    });
    const countMap = new Map(existingCounts.map((x) => [x.isoDate, x._count._all]));

    // Refresh today + last 2 days, any missing day, OR any day whose cached firstTimeStr was < morningStartTime
    const staleNightRows = await prisma.dailyIgnitionLog.findMany({
      where: {
        isoDate: { in: allNeededDays },
        ...(rosterPlates.length > 0 ? { plate: { in: rosterPlates } } : {}),
        firstTimeStr: { lt: morningStartTime },
      },
      distinct: ['isoDate'],
      select: { isoDate: true },
    });
    const staleNightSet = new Set(staleNightRows.map((x) => x.isoDate));

    const recentSet = new Set(allNeededDays.slice(-3));
    const daysToFetch = allNeededDays.filter(
      (iso) =>
        forceResync ||
        recentSet.has(iso) ||
        staleNightSet.has(iso) ||
        (countMap.get(iso) || 0) < roster.length
    );

    for (const iso of daysToFetch) {
      await fetchRosterAndSyncDay(prisma, config, roster, iso, cutoffTime, morningStartTime);
    }
  }

  const weekRowsRaw = await prisma.dailyIgnitionLog.findMany({
    where: {
      isoDate: { in: weekDays },
      ...(rosterPlates.length > 0 ? { plate: { in: rosterPlates } } : {}),
    },
  });
  const weekCellMap = new Map();
  for (const r of weekRowsRaw) {
    weekCellMap.set(`${r.plate}|${r.isoDate}`, r);
  }

  // Build weekly matrix for email body
  const weeklyVehicles = roster.map((v) => {
    const cells = {};
    let lateCount = 0;
    let onTimeCount = 0;
    let unopenedCount = 0;
    let weekMaxTime = null;
    let cachedCity = v.city;
    let cachedUnit = v.unit;
    let cachedDriver = v.driverName;
    for (const iso of weekDays) {
      const rec = weekCellMap.get(`${v.plate}|${iso}`);
      if (rec) {
        if ((!cachedCity || cachedCity === '-') && rec.city && rec.city !== '-') cachedCity = rec.city;
        if ((!cachedUnit || cachedUnit === '-') && rec.unit && rec.unit !== '-') cachedUnit = rec.unit;
        if ((!cachedDriver || cachedDriver === '-') && rec.driverName && rec.driverName !== '-') cachedDriver = rec.driverName;
      }
      const firstTimeStr = rec?.firstTimeStr || null;
      const isLate = Boolean(firstTimeStr && firstTimeStr > cutoffTime);
      const lateMinutes = isLate ? computeLateMinutes(firstTimeStr, cutoffTime) : 0;
      const weekend = isSundayIso(iso);
      if (firstTimeStr) {
        if (isLate) lateCount += 1;
        else onTimeCount += 1;
        if (!weekMaxTime || firstTimeStr > weekMaxTime) weekMaxTime = firstTimeStr;
      } else if (!weekend) {
        unopenedCount += 1;
      }
      cells[iso] = {
        timeStr: firstTimeStr,
        isLate,
        lateMinutes,
        weekend,
        tripCount: rec?.tripCount || 0,
        totalKm: rec?.totalKm || 0,
      };
    }
    const openedCount = onTimeCount + lateCount;
    const weekLateRate = openedCount > 0 ? Math.round((lateCount / openedCount) * 100) : 0;
    const todayCell = cells[target.isoDate] || { timeStr: null, isLate: false, lateMinutes: 0 };
    return {
      ...v,
      city: cachedCity,
      unit: cachedUnit,
      driverName: cachedDriver,
      cells,
      todayCell,
      weekLateCount: lateCount,
      weekOnTimeCount: onTimeCount,
      weekUnopenedCount: unopenedCount,
      weekLateRate,
      weekMaxTime,
      weekMaxIsLate: Boolean(weekMaxTime && weekMaxTime > cutoffTime),
    };
  });

  // Today metrics
  const todayTotal = weeklyVehicles.length;
  const todayOnTime = weeklyVehicles.filter((v) => v.todayCell.timeStr && !v.todayCell.isLate);
  const todayLate = weeklyVehicles
    .filter((v) => v.todayCell.timeStr && v.todayCell.isLate)
    .sort((a, b) => (b.todayCell.lateMinutes || 0) - (a.todayCell.lateMinutes || 0));
  const todayUnopened = weeklyVehicles.filter((v) => !v.todayCell.timeStr);

  const todayOpenedCount = todayOnTime.length + todayLate.length;
  const todayOnTimeRate = todayOpenedCount > 0 ? Math.round((todayOnTime.length / todayOpenedCount) * 100) : 0;

  // Weekly City compliance (İl Bazlı Zamanında Başlama)
  const cityMap = new Map();
  for (const v of weeklyVehicles) {
    const cKey = v.city || '-';
    if (!cityMap.has(cKey)) {
      cityMap.set(cKey, { key: cKey, city: cKey, vehicles: 0, onTime: 0, late: 0, unopened: 0 });
    }
    const acc = cityMap.get(cKey);
    acc.vehicles += 1;
    acc.onTime += v.weekOnTimeCount;
    acc.late += v.weekLateCount;
    acc.unopened += v.weekUnopenedCount;
  }
  const cityStats = Array.from(cityMap.values())
    .map((c) => {
      const opened = c.onTime + c.late;
      return {
        ...c,
        opened,
        onTimeRate: opened > 0 ? Math.round((c.onTime / opened) * 100) : 0,
      };
    })
    .sort((a, b) => b.onTimeRate - a.onTimeRate || b.onTime - a.onTime);

  const weekTotalLate = weeklyVehicles.reduce((s, v) => s + v.weekLateCount, 0);
  const weekTotalOnTime = weeklyVehicles.reduce((s, v) => s + v.weekOnTimeCount, 0);
  const weekFrequentLate = weeklyVehicles
    .filter((v) => v.weekLateCount >= 2)
    .sort((a, b) => b.weekLateCount - a.weekLateCount);

  // Build all-months snapshot from DB for Excel workbook (active month + closed months!)
  const distinctMonthsRaw = await prisma.dailyIgnitionLog.findMany({
    distinct: ['monthKey'],
    select: { monthKey: true },
    orderBy: { monthKey: 'desc' },
  });
  const monthKeys = distinctMonthsRaw
    .map((x) => x.monthKey)
    .filter((mk) => mk && mk <= targetMonthKey);
  if (!monthKeys.includes(targetMonthKey)) monthKeys.unshift(targetMonthKey);

  const monthsData = [];
  for (const mk of monthKeys) {
    const rawLogs = await prisma.dailyIgnitionLog.findMany({
      where: { monthKey: mk },
      orderBy: [{ isoDate: 'asc' }, { plate: 'asc' }],
    });
    const logs = plateSet
      ? rawLogs.filter((l) => plateSet.has(normalizePlate(l.plate)))
      : rawLogs;
    const daysSet = new Set(
      logs.map((l) => l.isoDate).filter((iso) => iso <= target.isoDate && !isSundayIso(iso))
    );
    if (mk === targetMonthKey) {
      for (const iso of monthDays) daysSet.add(iso);
    }
    const sortedDays = Array.from(daysSet).sort();

    // Vehicle list for this month (active roster merged with any historical filtered plates in this month)
    const vehMap = new Map();
    for (const r of weeklyVehicles) {
      vehMap.set(r.plate, { plate: r.plate, city: r.city, unit: r.unit, driverName: r.driverName });
    }
    for (const l of logs) {
      const existing = vehMap.get(l.plate);
      if (!existing) {
        vehMap.set(l.plate, {
          plate: l.plate,
          city: l.city || '-',
          unit: l.unit || '-',
          driverName: l.driverName || '-',
        });
      } else {
        if ((!existing.city || existing.city === '-') && l.city && l.city !== '-') existing.city = l.city;
        if ((!existing.unit || existing.unit === '-') && l.unit && l.unit !== '-') existing.unit = l.unit;
        if ((!existing.driverName || existing.driverName === '-') && l.driverName && l.driverName !== '-') existing.driverName = l.driverName;
      }
    }
    const cellLookup = new Map(logs.map((l) => [`${l.plate}|${l.isoDate}`, l]));
    const monthVehicles = Array.from(vehMap.values()).sort((a, b) => {
      const c = a.city.localeCompare(b.city, 'tr-TR');
      if (c !== 0) return c;
      const u = a.unit.localeCompare(b.unit, 'tr-TR');
      if (u !== 0) return u;
      return a.plate.localeCompare(b.plate, 'tr-TR');
    });

    monthsData.push({
      monthKey: mk,
      sheetName: getMonthSheetTitle(mk),
      days: sortedDays,
      vehicles: monthVehicles,
      cellLookup,
    });
  }

  const targetDateObj = new Date(`${target.isoDate}T12:00:00+03:00`);
  return {
    reportTitle: String(reportTitle || DEFAULT_REPORT_TITLE).trim(),
    target: {
      ...target,
      dayOfWeek: TR_WEEKDAYS_FULL[targetDateObj.getUTCDay()] || '',
    },
    cutoffTime,
    morningStartTime,
    weekDays: weekDays.map((iso) => {
      const wdObj = new Date(`${iso}T12:00:00+03:00`);
      return {
        isoDate: iso,
        shortLabel: formatDayColumnHeader(iso),
        weekdayShort: TR_WEEKDAYS_SHORT[wdObj.getUTCDay()] || '',
        isWeekend: isSundayIso(iso),
      };
    }),
    weekLabel: `${formatDayColumnHeader(weekDays[0])} - ${formatDayColumnHeader(weekDays[weekDays.length - 1])}`,
    weeklyVehicles,
    todaySummary: {
      total: todayTotal,
      onTimeCount: todayOnTime.length,
      lateCount: todayLate.length,
      unopenedCount: todayUnopened.length,
      onTimeRate: todayOnTimeRate,
      lateList: todayLate,
      unopenedList: todayUnopened,
    },
    weekSummary: {
      totalLate: weekTotalLate,
      totalOnTime: weekTotalOnTime,
      frequentLate: weekFrequentLate,
      cityStats,
      bestCity: cityStats[0] || null,
    },
    monthsData,
  };
}

function buildIgnitionReportWorkbook(data) {
  const { monthsData, cutoffTime, target } = data;
  const sheets = [];

  for (const m of monthsData) {
    const columns = [
      { key: 'city', header: 'İl', type: 'text', minWidth: 11 },
      { key: 'unit', header: 'Birim', type: 'text', minWidth: 16 },
      { key: 'plate', header: 'Araç Plaka', type: 'centerBold', minWidth: 13 },
      { key: 'driverName', header: 'Araç Sürücü', type: 'text', minWidth: 22 },
      ...m.days.map((iso) => ({
        key: `d_${iso}`,
        header: formatDayColumnHeader(iso),
        type: 'centerText',
        minWidth: 11,
      })),
      { key: 'onTimeCount', header: 'Zamanında', type: 'int', minWidth: 11 },
      { key: 'lateCount', header: 'Geç (>09:00)', type: 'int', minWidth: 12 },
      { key: 'unopenedCount', header: 'Açılmayan', type: 'int', minWidth: 11 },
      { key: 'latePct', header: 'Geç Oranı (%)', type: 'pct', minWidth: 13 },
      { key: 'avgTime', header: 'Ort. Açılış', type: 'centerText', minWidth: 12 },
      { key: 'latestTime', header: 'En Geç Saat', type: 'centerText', minWidth: 12 },
    ];

    const dayLateTotals = {};
    for (const iso of m.days) dayLateTotals[iso] = 0;

    let sumOnTime = 0;
    let sumLate = 0;
    let sumUnopened = 0;

    const rows = m.vehicles.map((v) => {
      const row = {
        city: v.city,
        unit: v.unit,
        plate: v.plate,
        driverName: v.driverName,
      };
      let vOnTime = 0;
      let vLate = 0;
      let vUnopened = 0;
      let secSum = 0;
      let secCount = 0;
      let maxTime = null;

      for (const iso of m.days) {
        const rec = m.cellLookup.get(`${v.plate}|${iso}`);
        const t = rec?.firstTimeStr || null;
        const weekend = isSundayIso(iso);

        if (t) {
          const isLate = t > cutoffTime;
          if (isLate) {
            vLate += 1;
            dayLateTotals[iso] += 1;
            row[`d_${iso}`] = { v: t, s: 'redAlert' };
          } else {
            vOnTime += 1;
            row[`d_${iso}`] = { v: t, s: 'okTime' };
          }
          const sec = timeStrToSeconds(t);
          if (sec !== null) {
            secSum += sec;
            secCount += 1;
          }
          if (!maxTime || t > maxTime) maxTime = t;
        } else if (weekend) {
          row[`d_${iso}`] = { v: '-', s: 'mutedCenter' };
        } else {
          vUnopened += 1;
          row[`d_${iso}`] = { v: 'Açmadı', s: 'amberCenter' };
        }
      }

      const opened = vOnTime + vLate;
      const latePct = opened > 0 ? Number(((vLate / opened) * 100).toFixed(1)) : 0;
      const avgTime = secCount > 0 ? secondsToTimeStr(secSum / secCount) : '-';

      sumOnTime += vOnTime;
      sumLate += vLate;
      sumUnopened += vUnopened;

      row.onTimeCount = vOnTime;
      row.lateCount = vLate > 0 ? { v: vLate, s: 'redAlert' } : 0;
      row.unopenedCount = vUnopened;
      row.latePct = latePct;
      row.avgTime = avgTime;
      row.latestTime = maxTime && maxTime > cutoffTime ? { v: maxTime, s: 'redAlert' } : maxTime || '-';
      return row;
    });

    const totalOpened = sumOnTime + sumLate;
    const totalRow = {
      city: 'TOPLAM',
      unit: `${m.vehicles.length} Araç`,
      plate: m.sheetName,
      driverName: 'Günlük Geç (>09:00) Adedi →',
      onTimeCount: sumOnTime,
      lateCount: sumLate,
      unopenedCount: sumUnopened,
      latePct: totalOpened > 0 ? Number(((sumLate / totalOpened) * 100).toFixed(1)) : 0,
      avgTime: '-',
      latestTime: '-',
    };
    for (const iso of m.days) {
      const cnt = dayLateTotals[iso] || 0;
      totalRow[`d_${iso}`] = `${cnt} Geç`;
    }

    sheets.push({
      name: m.sheetName,
      freezeCols: 4,
      columns,
      rows,
      totalRow,
    });
  }

  // Final Sheet: Current Month Ranking & Unit Summary
  const currentMonth = monthsData[0];
  if (currentMonth) {
    const summaryRows = currentMonth.vehicles
      .map((v) => {
        let onTime = 0;
        let late = 0;
        let unopened = 0;
        let maxTime = null;
        let secSum = 0;
        let secCount = 0;
        for (const iso of currentMonth.days) {
          const rec = currentMonth.cellLookup.get(`${v.plate}|${iso}`);
          const t = rec?.firstTimeStr || null;
          if (t) {
            if (t > cutoffTime) late += 1;
            else onTime += 1;
            const sec = timeStrToSeconds(t);
            if (sec !== null) {
              secSum += sec;
              secCount += 1;
            }
            if (!maxTime || t > maxTime) maxTime = t;
          } else if (!isSundayIso(iso)) {
            unopened += 1;
          }
        }
        const opened = onTime + late;
        return {
          city: v.city,
          unit: v.unit,
          plate: v.plate,
          driverName: v.driverName,
          onTime,
          late,
          unopened,
          latePct: opened > 0 ? Number(((late / opened) * 100).toFixed(1)) : 0,
          avgTime: secCount > 0 ? secondsToTimeStr(secSum / secCount) : '-',
          latestTime: maxTime || '-',
        };
      })
      .sort((a, b) => b.late - a.late || b.latePct - a.latePct);

    sheets.push({
      name: 'Ihlal_Siralamasi',
      columns: [
        { key: 'rank', header: 'Sıra', type: 'int', minWidth: 8 },
        { key: 'city', header: 'İl', type: 'text', minWidth: 11 },
        { key: 'unit', header: 'Birim', type: 'text', minWidth: 16 },
        { key: 'plate', header: 'Araç Plaka', type: 'centerBold', minWidth: 13 },
        { key: 'driverName', header: 'Araç Sürücü', type: 'text', minWidth: 22 },
        { key: 'onTime', header: 'Zamanında', type: 'int', minWidth: 11 },
        { key: 'late', header: 'Geç (>09:00)', type: 'int', minWidth: 12 },
        { key: 'unopened', header: 'Açılmayan', type: 'int', minWidth: 11 },
        { key: 'latePct', header: 'Geç Oranı (%)', type: 'pct', minWidth: 13 },
        { key: 'avgTime', header: 'Ort. Saat', type: 'centerText', minWidth: 11 },
        { key: 'latestTime', header: 'En Geç Saat', type: 'centerText', minWidth: 12 },
      ],
      rows: summaryRows.map((r, idx) => ({
        rank: idx + 1,
        ...r,
        late: r.late > 0 ? { v: r.late, s: 'redAlert' } : 0,
        latestTime: r.latestTime !== '-' && r.latestTime > cutoffTime ? { v: r.latestTime, s: 'redAlert' } : r.latestTime,
      })),
    });
  }

  return buildXlsxBuffer(sheets);
}

module.exports = {
  DEFAULT_CUTOFF_TIME,
  DEFAULT_MORNING_START,
  DEFAULT_REPORT_TITLE,
  DEFAULT_TARGET_PLATES,
  syncAndBuildIgnitionReportData,
  buildIgnitionReportWorkbook,
  getMonthSheetTitle,
};
