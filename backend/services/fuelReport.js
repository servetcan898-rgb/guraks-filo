const { buildXlsxBuffer } = require('../utils/xlsxBuilder');

const TR_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

function toTrParts(dateInput = new Date()) {
  const d = new Date(dateInput);
  // Turkey is permanently UTC+3
  const tr = new Date(d.getTime() + 3 * 3600 * 1000);
  const year = tr.getUTCFullYear();
  const monthIdx = tr.getUTCMonth(); // 0..11
  const month = String(monthIdx + 1).padStart(2, '0');
  const dayNum = tr.getUTCDate();
  const day = String(dayNum).padStart(2, '0');
  const hh = String(tr.getUTCHours()).padStart(2, '0');
  const mm = String(tr.getUTCMinutes()).padStart(2, '0');
  return {
    year,
    monthIdx,
    monthName: TR_MONTHS[monthIdx],
    month,
    dayNum,
    day,
    isoDate: `${year}-${month}-${day}`,
    trDate: `${day}.${month}.${year}`,
    trTime: `${hh}:${mm}`,
  };
}

function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

function summarizeList(list) {
  let liters = 0;
  let gross = 0;
  let disc = 0;
  let net = 0;
  for (const e of list) {
    const g = Number(e.amount || 0);
    const d = Number(e.discountTl || 0);
    const n = e.netAmount !== null && e.netAmount !== undefined ? Number(e.netAmount) : Math.max(0, g - d);
    liters += Number(e.liters || 0);
    gross += g;
    disc += d;
    net += n;
  }
  const discRate = gross > 0 ? round2((disc / gross) * 100) : 0;
  return {
    count: list.length,
    liters: round2(liters),
    gross: round2(gross),
    disc: round2(disc),
    net: round2(net),
    discRate,
    avgPumpPrice: liters > 0 ? round2(gross / liters) : 0,
    avgNetPrice: liters > 0 ? round2(net / liters) : 0,
  };
}

function enrichReceipt(exp, vehicleMap) {
  const plateKey = String(exp.plate || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const veh = vehicleMap.get(plateKey);
  const tr = toTrParts(exp.date);
  const gross = round2(exp.amount);
  const disc = round2(exp.discountTl);
  const net = exp.netAmount !== null && exp.netAmount !== undefined ? round2(exp.netAmount) : round2(Math.max(0, gross - disc));
  const liters = round2(exp.liters);
  return {
    id: exp.id,
    date: exp.date,
    isoDate: tr.isoDate,
    trDate: tr.trDate,
    trTime: tr.trTime,
    plate: veh?.plate || exp.plate || '-',
    brand: veh?.brand || '-',
    manager: veh?.manager || veh?.assignedPersonnel || '-',
    station: exp.station || 'Opet İstasyon',
    city: exp.city || '-',
    product: exp.productName || 'Yakıt',
    utts: exp.isUtts ? 'UTTS' : '-',
    receiptNr: exp.receiptNr || '-',
    odometer: exp.odometer || '',
    unitPrice: exp.unitPrice ? round2(exp.unitPrice) : liters > 0 ? round2(gross / liters) : 0,
    liters,
    gross,
    disc,
    net,
    source: exp.source === 'opet' ? 'Opet Otobil' : 'Manuel',
  };
}

async function buildFuelReportData(prisma, dateStr = '') {
  const target = dateStr
    ? toTrParts(new Date(`${dateStr}T12:00:00+03:00`))
    : toTrParts(new Date());

  const monthStart = new Date(`${target.year}-${target.month}-01T00:00:00+03:00`);
  const dayStart = new Date(`${target.isoDate}T00:00:00+03:00`);
  const dayEnd = new Date(`${target.isoDate}T23:59:59+03:00`);

  const [rawExpenses, vehicles] = await Promise.all([
    prisma.expense.findMany({
      where: {
        type: 'Yakıt',
        date: { gte: monthStart, lte: dayEnd },
      },
      orderBy: { date: 'desc' },
    }),
    prisma.vehicle.findMany({
      select: { plate: true, brand: true, manager: true, assignedPersonnel: true },
    }),
  ]);

  const vehicleMap = new Map();
  for (const v of vehicles) {
    const k = String(v.plate || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (k) vehicleMap.set(k, v);
  }

  const monthReceipts = rawExpenses.map((e) => enrichReceipt(e, vehicleMap));
  const dayReceipts = monthReceipts.filter((r) => new Date(r.date) >= dayStart && new Date(r.date) <= dayEnd);

  const monthSummary = summarizeList(rawExpenses);
  const daySummary = summarizeList(rawExpenses.filter((e) => new Date(e.date) >= dayStart && new Date(e.date) <= dayEnd));

  // Group helper
  const groupReceipts = (list, keyFn, extraFn = () => ({})) => {
    const m = new Map();
    for (const r of list) {
      const k = keyFn(r);
      if (!m.has(k)) {
        m.set(k, {
          key: k,
          ...extraFn(r),
          count: 0,
          liters: 0,
          gross: 0,
          disc: 0,
          net: 0,
        });
      }
      const acc = m.get(k);
      acc.count += 1;
      acc.liters += r.liters;
      acc.gross += r.gross;
      acc.disc += r.disc;
      acc.net += r.net;
    }
    return Array.from(m.values()).map((x) => ({
      ...x,
      liters: round2(x.liters),
      gross: round2(x.gross),
      disc: round2(x.disc),
      net: round2(x.net),
      sharePct: monthSummary.net > 0 ? round2((x.net / monthSummary.net) * 100) : 0,
    }));
  };

  // Daily breakdown within current month (1..target.dayNum)
  const monthByDay = groupReceipts(monthReceipts, (r) => r.isoDate, (r) => ({ trDate: r.trDate }))
    .sort((a, b) => a.key.localeCompare(b.key));

  // All Cities (Month & Day)
  const monthCities = groupReceipts(monthReceipts, (r) => r.city || 'Bilinmiyor')
    .sort((a, b) => b.net - a.net)
    .map((x, idx) => ({ rank: idx + 1, city: x.key, ...x }));

  const dayCities = groupReceipts(dayReceipts, (r) => r.city || 'Bilinmiyor')
    .sort((a, b) => b.net - a.net)
    .map((x, idx) => ({
      rank: idx + 1,
      city: x.key,
      ...x,
      daySharePct: daySummary.net > 0 ? round2((x.net / daySummary.net) * 100) : 0,
    }));

  // All Stations (Month & Day)
  const monthStations = groupReceipts(monthReceipts, (r) => r.station, (r) => ({ city: r.city }))
    .sort((a, b) => b.net - a.net)
    .map((x, idx) => ({ rank: idx + 1, station: x.key, ...x }));

  const dayStations = groupReceipts(dayReceipts, (r) => r.station, (r) => ({ city: r.city }))
    .sort((a, b) => b.net - a.net)
    .map((x, idx) => ({ rank: idx + 1, station: x.key, ...x }));

  // All Vehicles in Month (sorted by liters desc)
  const monthVehicles = groupReceipts(monthReceipts, (r) => r.plate, (r) => ({
    brand: r.brand,
    manager: r.manager,
  }))
    .sort((a, b) => b.liters - a.liters)
    .map((x, idx) => ({ rank: idx + 1, plate: x.key, ...x }));

  const activeDaysInMonth = Math.max(1, monthByDay.length);
  const dailyAvg = {
    count: round2(monthSummary.count / activeDaysInMonth),
    liters: round2(monthSummary.liters / activeDaysInMonth),
    gross: round2(monthSummary.gross / activeDaysInMonth),
    disc: round2(monthSummary.disc / activeDaysInMonth),
    net: round2(monthSummary.net / activeDaysInMonth),
  };

  return {
    target,
    rangeLabel: `1 - ${target.dayNum} ${target.monthName} ${target.year}`,
    monthSummary,
    daySummary,
    dailyAvg,
    monthByDay,
    monthCities,
    dayCities,
    monthStations,
    dayStations,
    monthVehicles,
    dayReceipts,
    monthReceipts,
  };
}

function buildFuelReportWorkbook(data) {
  const {
    target,
    rangeLabel,
    monthSummary,
    daySummary,
    dailyAvg,
    monthByDay,
    monthCities,
    monthStations,
    monthVehicles,
    dayReceipts,
    monthReceipts,
  } = data;

  const sheets = [
    // Sheet 1: 01_Bu_Ay_Ozet (Gün gün 1..bugün tablo)
    {
      name: '01_Bu_Ay_Ozet',
      columns: [
        { key: 'trDate', header: `Tarih (${rangeLabel})`, type: 'text', minWidth: 16 },
        { key: 'count', header: 'Fiş Adedi', type: 'int', minWidth: 12 },
        { key: 'liters', header: 'Toplam Litre (LT)', type: 'dec', minWidth: 18 },
        { key: 'gross', header: 'Brüt Tutar (TL)', type: 'tl', minWidth: 18 },
        { key: 'disc', header: 'İskonto (TL)', type: 'tlGreen', minWidth: 18 },
        { key: 'net', header: 'Net Tutar (TL)', type: 'tlRed', minWidth: 18 },
      ],
      rows: monthByDay.map((d) => ({
        trDate: d.trDate,
        count: d.count,
        liters: d.liters,
        gross: d.gross,
        disc: d.disc,
        net: d.net,
      })),
      totalRow: {
        trDate: `TOPLAM (${rangeLabel})`,
        count: monthSummary.count,
        liters: monthSummary.liters,
        gross: monthSummary.gross,
        disc: monthSummary.disc,
        net: monthSummary.net,
      },
    },

    // Sheet 2: 02_Gunluk_Ozet (Bugün KPI + Saat/İl bazlı tablo)
    {
      name: '02_Gunluk_Ozet',
      columns: [
        { key: 'metric', header: `Günlük Metrik (${target.trDate})`, type: 'text', minWidth: 32 },
        { key: 'value', header: 'Değer', type: 'text', minWidth: 20 },
        { key: 'amountTl', header: 'Tutar / Birim (TL)', type: 'tl', minWidth: 20 },
      ],
      rows: [
        { metric: 'Rapor Tarihi', value: target.trDate, amountTl: '' },
        { metric: 'Bugün Alınan Fiş Sayısı', value: `${daySummary.count} Adet`, amountTl: '' },
        { metric: 'Bugün Alınan Yakıt Hacmi', value: `${daySummary.liters.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} LT`, amountTl: '' },
        { metric: 'Bugün Brüt Yakıt Maliyeti', value: '', amountTl: daySummary.gross },
        { metric: `Bugün İskonto Tutarı (%${daySummary.discRate})`, value: '', amountTl: daySummary.disc },
        { metric: 'Bugün Net Yakıt Maliyeti', value: '', amountTl: daySummary.net },
        { metric: 'Ortalama Pompa Birim Fiyatı (TL/LT)', value: '', amountTl: daySummary.avgPumpPrice },
        { metric: 'Ortalama İskontolu Birim Fiyat (TL/LT)', value: '', amountTl: daySummary.avgNetPrice },
      ],
    },

    // Sheet 3: 03_Alim_ve_Iskonto (Günlük vs Aylık vs Ortalama)
    {
      name: '03_Alim_ve_Iskonto',
      columns: [
        { key: 'period', header: 'Dönem', type: 'text', minWidth: 26 },
        { key: 'count', header: 'Fiş Adedi', type: 'dec', minWidth: 12 },
        { key: 'liters', header: 'Litre (LT)', type: 'dec', minWidth: 16 },
        { key: 'gross', header: 'Brüt Tutar (TL)', type: 'tl', minWidth: 18 },
        { key: 'discRate', header: 'İskonto Oranı (%)', type: 'pct', minWidth: 16 },
        { key: 'disc', header: 'İskonto Tutarı (TL)', type: 'tlGreen', minWidth: 18 },
        { key: 'net', header: 'Net Tutar (TL)', type: 'tlRed', minWidth: 18 },
      ],
      rows: [
        {
          period: `Bugün (${target.trDate})`,
          count: daySummary.count,
          liters: daySummary.liters,
          gross: daySummary.gross,
          discRate: daySummary.discRate,
          disc: daySummary.disc,
          net: daySummary.net,
        },
        {
          period: `Bu Ay (${rangeLabel})`,
          count: monthSummary.count,
          liters: monthSummary.liters,
          gross: monthSummary.gross,
          discRate: monthSummary.discRate,
          disc: monthSummary.disc,
          net: monthSummary.net,
        },
        {
          period: `Günlük Ortalama (${rangeLabel})`,
          count: dailyAvg.count,
          liters: dailyAvg.liters,
          gross: dailyAvg.gross,
          discRate: monthSummary.discRate,
          disc: dailyAvg.disc,
          net: dailyAvg.net,
        },
      ],
    },

    // Sheet 4: 04_Il_Dagilimi (Bu ay tüm iller)
    {
      name: '04_Il_Dagilimi',
      columns: [
        { key: 'rank', header: 'Sıra', type: 'int', minWidth: 8 },
        { key: 'city', header: 'İl', type: 'text', minWidth: 18 },
        { key: 'count', header: 'Alım Adedi', type: 'int', minWidth: 13 },
        { key: 'liters', header: 'Toplam Litre (LT)', type: 'dec', minWidth: 18 },
        { key: 'gross', header: 'Brüt Tutar (TL)', type: 'tl', minWidth: 18 },
        { key: 'disc', header: 'İskonto (TL)', type: 'tlGreen', minWidth: 18 },
        { key: 'net', header: 'Net Tutar (TL)', type: 'tlRed', minWidth: 18 },
        { key: 'sharePct', header: 'Ay Payı (%)', type: 'pct', minWidth: 13 },
      ],
      rows: monthCities,
      totalRow: {
        rank: '',
        city: `TOPLAM (${monthCities.length} İl)`,
        count: monthSummary.count,
        liters: monthSummary.liters,
        gross: monthSummary.gross,
        disc: monthSummary.disc,
        net: monthSummary.net,
        sharePct: 100,
      },
    },

    // Sheet 5: 05_Istasyonlar (Bu ay TÜM istasyonlar)
    {
      name: '05_Istasyonlar',
      columns: [
        { key: 'rank', header: 'Sıra', type: 'int', minWidth: 8 },
        { key: 'station', header: 'İstasyon Adı', type: 'text', minWidth: 42 },
        { key: 'city', header: 'İl', type: 'text', minWidth: 14 },
        { key: 'count', header: 'Alım Adedi', type: 'int', minWidth: 13 },
        { key: 'liters', header: 'Toplam Litre (LT)', type: 'dec', minWidth: 18 },
        { key: 'gross', header: 'Brüt Tutar (TL)', type: 'tl', minWidth: 18 },
        { key: 'disc', header: 'İskonto (TL)', type: 'tlGreen', minWidth: 18 },
        { key: 'net', header: 'Net Tutar (TL)', type: 'tlRed', minWidth: 18 },
        { key: 'sharePct', header: 'Ay Payı (%)', type: 'pct', minWidth: 13 },
      ],
      rows: monthStations,
      totalRow: {
        rank: '',
        station: `TOPLAM (${monthStations.length} İstasyon)`,
        city: '',
        count: monthSummary.count,
        liters: monthSummary.liters,
        gross: monthSummary.gross,
        disc: monthSummary.disc,
        net: monthSummary.net,
        sharePct: 100,
      },
    },

    // Sheet 6: 06_Arac_Tuketim (Bu ay TÜM araçlar)
    {
      name: '06_Arac_Tuketim',
      columns: [
        { key: 'rank', header: 'Sıra', type: 'int', minWidth: 8 },
        { key: 'plate', header: 'Plaka', type: 'text', minWidth: 14 },
        { key: 'brand', header: 'Marka / Model', type: 'text', minWidth: 20 },
        { key: 'manager', header: 'Sorumlu / Personel', type: 'text', minWidth: 22 },
        { key: 'count', header: 'Alım Adedi', type: 'int', minWidth: 13 },
        { key: 'liters', header: 'Toplam Litre (LT)', type: 'dec', minWidth: 18 },
        { key: 'gross', header: 'Brüt Tutar (TL)', type: 'tl', minWidth: 18 },
        { key: 'disc', header: 'İskonto (TL)', type: 'tlGreen', minWidth: 18 },
        { key: 'net', header: 'Net Tutar (TL)', type: 'tlRed', minWidth: 18 },
        { key: 'sharePct', header: 'Ay Payı (%)', type: 'pct', minWidth: 13 },
      ],
      rows: monthVehicles,
      totalRow: {
        rank: '',
        plate: `TOPLAM (${monthVehicles.length} Araç)`,
        brand: '',
        manager: '',
        count: monthSummary.count,
        liters: monthSummary.liters,
        gross: monthSummary.gross,
        disc: monthSummary.disc,
        net: monthSummary.net,
        sharePct: 100,
      },
    },

    // Sheet 7: 07_Gunluk_Fisler (Bugünün tüm yakıt fişleri)
    {
      name: '07_Gunluk_Fisler',
      columns: [
        { key: 'trDate', header: 'Tarih', type: 'text', minWidth: 13 },
        { key: 'trTime', header: 'Saat', type: 'text', minWidth: 9 },
        { key: 'plate', header: 'Plaka', type: 'text', minWidth: 14 },
        { key: 'manager', header: 'Sorumlu / Personel', type: 'text', minWidth: 20 },
        { key: 'station', header: 'İstasyon', type: 'text', minWidth: 38 },
        { key: 'city', header: 'İl', type: 'text', minWidth: 14 },
        { key: 'product', header: 'Ürün', type: 'text', minWidth: 16 },
        { key: 'utts', header: 'UTTS', type: 'text', minWidth: 8 },
        { key: 'receiptNr', header: 'Fiş No', type: 'text', minWidth: 12 },
        { key: 'liters', header: 'Litre (LT)', type: 'dec', minWidth: 14 },
        { key: 'unitPrice', header: 'Birim Fiyat (TL)', type: 'tl', minWidth: 16 },
        { key: 'gross', header: 'Brüt Tutar (TL)', type: 'tl', minWidth: 17 },
        { key: 'disc', header: 'İskonto (TL)', type: 'tlGreen', minWidth: 16 },
        { key: 'net', header: 'Net Tutar (TL)', type: 'tlRed', minWidth: 17 },
      ],
      rows: dayReceipts,
      totalRow: {
        trDate: `TOPLAM (${dayReceipts.length} Fiş)`,
        trTime: '',
        plate: '',
        manager: '',
        station: '',
        city: '',
        product: '',
        utts: '',
        receiptNr: '',
        liters: daySummary.liters,
        unitPrice: daySummary.avgPumpPrice,
        gross: daySummary.gross,
        disc: daySummary.disc,
        net: daySummary.net,
      },
    },

    // Sheet 8: 08_Bu_Ay_Tum_Fisler (Bu ay 1..bugün tüm fişler)
    {
      name: '08_Bu_Ay_Tum_Fisler',
      columns: [
        { key: 'trDate', header: 'Tarih', type: 'text', minWidth: 13 },
        { key: 'trTime', header: 'Saat', type: 'text', minWidth: 9 },
        { key: 'plate', header: 'Plaka', type: 'text', minWidth: 14 },
        { key: 'manager', header: 'Sorumlu / Personel', type: 'text', minWidth: 20 },
        { key: 'station', header: 'İstasyon', type: 'text', minWidth: 38 },
        { key: 'city', header: 'İl', type: 'text', minWidth: 14 },
        { key: 'product', header: 'Ürün', type: 'text', minWidth: 16 },
        { key: 'utts', header: 'UTTS', type: 'text', minWidth: 8 },
        { key: 'receiptNr', header: 'Fiş No', type: 'text', minWidth: 12 },
        { key: 'liters', header: 'Litre (LT)', type: 'dec', minWidth: 14 },
        { key: 'unitPrice', header: 'Birim Fiyat (TL)', type: 'tl', minWidth: 16 },
        { key: 'gross', header: 'Brüt Tutar (TL)', type: 'tl', minWidth: 17 },
        { key: 'disc', header: 'İskonto (TL)', type: 'tlGreen', minWidth: 16 },
        { key: 'net', header: 'Net Tutar (TL)', type: 'tlRed', minWidth: 17 },
      ],
      rows: monthReceipts,
      totalRow: {
        trDate: `TOPLAM (${monthReceipts.length} Fiş)`,
        trTime: '',
        plate: '',
        manager: '',
        station: '',
        city: '',
        product: '',
        utts: '',
        receiptNr: '',
        liters: monthSummary.liters,
        unitPrice: monthSummary.avgPumpPrice,
        gross: monthSummary.gross,
        disc: monthSummary.disc,
        net: monthSummary.net,
      },
    },
  ];

  return buildXlsxBuffer(sheets);
}

module.exports = {
  buildFuelReportData,
  buildFuelReportWorkbook,
  toTrParts,
};
