const { toTrParts } = require('./fuelReport');
const { getSmtpConfig, sendFuelReportEmail, sendIgnitionReportEmail } = require('./mailer');
const { getOpetConfig, syncOpetSales } = require('./opetOtobil');
const { getTrioConfig, fetchLiveFromTrio } = require('./trioMobil');
const {
  DEFAULT_CUTOFF_TIME,
  DEFAULT_MORNING_START,
  DEFAULT_REPORT_TITLE,
  DEFAULT_TARGET_PLATES,
} = require('./ignitionReport');

const DEFAULT_RECIPIENTS = 'muhasebe@guraks.com.tr';
const DEFAULT_SEND_TIME = '23:59';
const DEFAULT_IGNITION_TIME = '10:00';
// A scheduled mail may still be sent up to this many minutes after its scheduled
// time (covers Render sleeping / restarting exactly at the scheduled minute).
const CATCHUP_WINDOW_MIN = 90;

const MAIL_SETTING_KEYS = [
  'MAIL_REPORT_ENABLED',
  'MAIL_REPORT_RECIPIENTS',
  'MAIL_REPORT_CC',
  'MAIL_REPORT_TIME',
  'MAIL_REPORT_LAST_SENT_DATE',
  'MAIL_REPORT_LAST_STATUS',
  'MAIL_IGNITION_ENABLED',
  'MAIL_IGNITION_RECIPIENTS',
  'MAIL_IGNITION_CC',
  'MAIL_IGNITION_TIME',
  'MAIL_IGNITION_CUTOFF',
  'MAIL_IGNITION_START_TIME',
  'MAIL_IGNITION_PLATES',
  'MAIL_IGNITION_TITLE',
  'MAIL_IGNITION_LAST_SENT_DATE',
  'MAIL_IGNITION_LAST_STATUS',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_FROM_NAME',
  'PUBLIC_APP_URL',
];

async function upsertSetting(prisma, key, value) {
  if (value === null || value === undefined) {
    await prisma.integrationSetting.deleteMany({ where: { key } });
    return;
  }
  await prisma.integrationSetting.upsert({
    where: { key },
    create: { key, value: String(value) },
    update: { value: String(value) },
  });
}

async function getMailReportConfig(prisma) {
  let dbMap = {};
  try {
    const rows = await prisma.integrationSetting.findMany({
      where: { key: { in: MAIL_SETTING_KEYS } },
    });
    for (const r of rows) dbMap[r.key] = r.value;
  } catch {
    // ignore
  }

  const smtp = await getSmtpConfig(prisma);
  const rawEnabled = dbMap.MAIL_REPORT_ENABLED ?? process.env.MAIL_REPORT_ENABLED ?? 'true';
  const enabled = String(rawEnabled).toLowerCase() !== 'false' && rawEnabled !== '0';

  const recipients = (
    dbMap.MAIL_REPORT_RECIPIENTS ||
    process.env.MAIL_REPORT_RECIPIENTS ||
    DEFAULT_RECIPIENTS
  ).trim();

  const cc = (dbMap.MAIL_REPORT_CC || process.env.MAIL_REPORT_CC || '').trim();

  const sendTimeRaw = (
    dbMap.MAIL_REPORT_TIME ||
    process.env.MAIL_REPORT_TIME ||
    DEFAULT_SEND_TIME
  ).trim();

  const sendTime = /^\d{2}:\d{2}$/.test(sendTimeRaw) ? sendTimeRaw : DEFAULT_SEND_TIME;
  const lastSentDate = (dbMap.MAIL_REPORT_LAST_SENT_DATE || '').trim();
  let lastStatus = null;
  if (dbMap.MAIL_REPORT_LAST_STATUS) {
    try {
      lastStatus = JSON.parse(dbMap.MAIL_REPORT_LAST_STATUS);
    } catch {
      lastStatus = null;
    }
  }

  return {
    enabled,
    recipients,
    cc,
    sendTime,
    smtpUser: smtp.user,
    hasSmtpPass: Boolean(smtp.pass || smtp.gmailScriptUrl || smtp.brevoApiKey),
    fromName: smtp.fromName,
    publicAppUrl: dbMap.PUBLIC_APP_URL || process.env.PUBLIC_APP_URL || '',
    lastSentDate,
    lastStatus,
  };
}

async function saveMailReportConfig(prisma, payload = {}) {
  const updates = [];
  if (payload.enabled !== undefined) {
    updates.push(upsertSetting(prisma, 'MAIL_REPORT_ENABLED', payload.enabled ? 'true' : 'false'));
  }
  if (payload.recipients !== undefined) {
    updates.push(upsertSetting(prisma, 'MAIL_REPORT_RECIPIENTS', String(payload.recipients).trim()));
  }
  if (payload.cc !== undefined) {
    updates.push(upsertSetting(prisma, 'MAIL_REPORT_CC', String(payload.cc).trim()));
  }
  if (payload.sendTime !== undefined) {
    const cleanTime = String(payload.sendTime).trim();
    if (!/^\d{2}:\d{2}$/.test(cleanTime)) {
      throw new Error('Gönderim saati HH:MM formatında olmalıdır (ör. 23:59).');
    }
    updates.push(upsertSetting(prisma, 'MAIL_REPORT_TIME', cleanTime));
  }
  if (payload.smtpUser !== undefined) {
    updates.push(upsertSetting(prisma, 'SMTP_USER', String(payload.smtpUser).trim()));
  }
  if (payload.smtpPass) {
    updates.push(upsertSetting(prisma, 'SMTP_PASS', String(payload.smtpPass).replace(/\s+/g, '').trim()));
  }
  if (payload.fromName !== undefined) {
    updates.push(upsertSetting(prisma, 'SMTP_FROM_NAME', String(payload.fromName).trim()));
  }
  if (payload.publicAppUrl !== undefined) {
    updates.push(upsertSetting(prisma, 'PUBLIC_APP_URL', String(payload.publicAppUrl).trim()));
  }
  await Promise.all(updates);
  return getMailReportConfig(prisma);
}

async function syncRecentOpetSalesQuietly(prisma) {
  try {
    const opetCfg = await getOpetConfig(prisma);
    if (!opetCfg?.username || !opetCfg?.password) {
      return { synced: false, reason: 'Opet kimlik bilgisi tanımlı değil' };
    }
    const nowTr = toTrParts(new Date());
    const monthStart = new Date(`${nowTr.year}-${nowTr.month}-01T00:00:00+03:00`);
    const existingMonthCount = await prisma.expense.count({
      where: {
        type: 'Yakıt',
        source: 'opet',
        date: { gte: monthStart },
      },
    });

    const end = new Date();
    // If DB is empty for this month (e.g., fresh Render restart), backfill full month + vehicles
    const needsFullMonth = existingMonthCount === 0;
    const start = needsFullMonth ? monthStart : new Date(end.getTime() - 2 * 86400 * 1000);
    const res = await syncOpetSales(prisma, {
      fromDate: start,
      toDate: end,
      syncVehiclesFirst: needsFullMonth,
      importMissingVehicles: needsFullMonth,
    });
    return {
      synced: true,
      fullMonthBackfill: needsFullMonth,
      imported: res?.imported ?? 0,
      updated: res?.updated ?? 0,
    };
  } catch (err) {
    return { synced: false, error: err?.message || String(err) };
  }
}

async function runDailyFuelReportJob(prisma, { to = '', cc = '', date = '', syncOpet = true, scheduled = false } = {}) {
  const cfg = await getMailReportConfig(prisma);
  const targetTo = String(to || cfg.recipients || '').trim();
  const targetCc = String(cc || cfg.cc || '').trim();
  if (!targetTo) {
    throw new Error('Alıcı e-posta adresi tanımlı değil.');
  }

  let opetSync = null;
  if (syncOpet) {
    opetSync = await syncRecentOpetSalesQuietly(prisma);
  }

  const result = await sendFuelReportEmail({
    prisma,
    to: targetTo,
    cc: targetCc,
    date,
  });

  const statusPayload = {
    ok: true,
    scheduled,
    sentAt: new Date().toISOString(),
    isoDate: result.isoDate,
    trDate: result.trDate,
    to: result.to,
    from: result.from,
    messageId: result.messageId,
    dayReceipts: result.dayReceipts,
    monthReceipts: result.monthReceipts,
    opetSync,
  };

  if (scheduled) {
    await upsertSetting(prisma, 'MAIL_REPORT_LAST_SENT_DATE', result.isoDate);
  }
  await upsertSetting(prisma, 'MAIL_REPORT_LAST_STATUS', JSON.stringify(statusPayload));

  return statusPayload;
}

function parseMinutes(hhmm, fallback = DEFAULT_SEND_TIME) {
  const [hStr, mStr] = String(hhmm || fallback).split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    const [fh, fm] = fallback.split(':').map(Number);
    return (fh || 0) * 60 + (fm || 0);
  }
  return h * 60 + m;
}

async function getIgnitionReportConfig(prisma) {
  let dbMap = {};
  try {
    const rows = await prisma.integrationSetting.findMany({
      where: { key: { in: MAIL_SETTING_KEYS } },
    });
    for (const r of rows) dbMap[r.key] = r.value;
  } catch {
    // ignore
  }

  const smtp = await getSmtpConfig(prisma);
  const rawEnabled = dbMap.MAIL_IGNITION_ENABLED ?? process.env.MAIL_IGNITION_ENABLED ?? 'false';
  const enabled = String(rawEnabled).toLowerCase() === 'true' || rawEnabled === '1';

  const recipients = (
    dbMap.MAIL_IGNITION_RECIPIENTS ||
    process.env.MAIL_IGNITION_RECIPIENTS ||
    ''
  ).trim();

  const cc = (dbMap.MAIL_IGNITION_CC || process.env.MAIL_IGNITION_CC || '').trim();

  const sendTimeRaw = (
    dbMap.MAIL_IGNITION_TIME ||
    process.env.MAIL_IGNITION_TIME ||
    DEFAULT_IGNITION_TIME
  ).trim();
  const sendTime = /^\d{2}:\d{2}$/.test(sendTimeRaw) ? sendTimeRaw : DEFAULT_IGNITION_TIME;

  const cutoffRaw = (
    dbMap.MAIL_IGNITION_CUTOFF ||
    process.env.MAIL_IGNITION_CUTOFF ||
    DEFAULT_CUTOFF_TIME
  ).trim();
  const cutoffTime = /^\d{2}:\d{2}:\d{2}$/.test(cutoffRaw) ? cutoffRaw : DEFAULT_CUTOFF_TIME;

  const startRaw = (
    dbMap.MAIL_IGNITION_START_TIME ||
    process.env.MAIL_IGNITION_START_TIME ||
    DEFAULT_MORNING_START
  ).trim();
  const morningStartTime = /^\d{2}:\d{2}:\d{2}$/.test(startRaw) ? startRaw : DEFAULT_MORNING_START;

  const plates = (
    dbMap.MAIL_IGNITION_PLATES ||
    process.env.MAIL_IGNITION_PLATES ||
    DEFAULT_TARGET_PLATES.join(',')
  ).trim();

  const reportTitle = (
    dbMap.MAIL_IGNITION_TITLE ||
    process.env.MAIL_IGNITION_TITLE ||
    DEFAULT_REPORT_TITLE
  ).trim();

  const lastSentDate = (dbMap.MAIL_IGNITION_LAST_SENT_DATE || '').trim();
  let lastStatus = null;
  if (dbMap.MAIL_IGNITION_LAST_STATUS) {
    try {
      lastStatus = JSON.parse(dbMap.MAIL_IGNITION_LAST_STATUS);
    } catch {
      lastStatus = null;
    }
  }

  return {
    enabled,
    recipients,
    cc,
    sendTime,
    cutoffTime,
    morningStartTime,
    plates,
    reportTitle,
    smtpUser: smtp.user,
    hasSmtpPass: Boolean(smtp.pass || smtp.gmailScriptUrl || smtp.brevoApiKey),
    lastSentDate,
    lastStatus,
  };
}

async function saveIgnitionReportConfig(prisma, payload = {}) {
  const updates = [];
  if (payload.enabled !== undefined) {
    updates.push(upsertSetting(prisma, 'MAIL_IGNITION_ENABLED', payload.enabled ? 'true' : 'false'));
  }
  if (payload.recipients !== undefined) {
    updates.push(upsertSetting(prisma, 'MAIL_IGNITION_RECIPIENTS', String(payload.recipients).trim()));
  }
  if (payload.cc !== undefined) {
    updates.push(upsertSetting(prisma, 'MAIL_IGNITION_CC', String(payload.cc).trim()));
  }
  if (payload.sendTime !== undefined) {
    const cleanTime = String(payload.sendTime).trim();
    if (!/^\d{2}:\d{2}$/.test(cleanTime)) {
      throw new Error('Gönderim saati HH:MM formatında olmalıdır (ör. 10:00).');
    }
    updates.push(upsertSetting(prisma, 'MAIL_IGNITION_TIME', cleanTime));
  }
  if (payload.cutoffTime !== undefined) {
    const cleanCut = String(payload.cutoffTime).trim();
    if (!/^\d{2}:\d{2}:\d{2}$/.test(cleanCut)) {
      throw new Error('Kriter saati HH:MM:SS formatında olmalıdır (ör. 09:00:00).');
    }
    updates.push(upsertSetting(prisma, 'MAIL_IGNITION_CUTOFF', cleanCut));
  }
  if (payload.plates !== undefined) {
    updates.push(upsertSetting(prisma, 'MAIL_IGNITION_PLATES', String(payload.plates).trim()));
  }
  if (payload.reportTitle !== undefined) {
    updates.push(upsertSetting(prisma, 'MAIL_IGNITION_TITLE', String(payload.reportTitle).trim()));
  }
  await Promise.all(updates);
  return getIgnitionReportConfig(prisma);
}

async function runDailyIgnitionReportJob(prisma, { to = '', cc = '', date = '', syncFromTrio = true, scheduled = false } = {}) {
  const cfg = await getIgnitionReportConfig(prisma);
  const targetTo = String(to || cfg.recipients || '').trim();
  const targetCc = String(cc || cfg.cc || '').trim();
  if (!targetTo) {
    throw new Error('Sabah kontak raporu için alıcı e-posta adresi tanımlı değil.');
  }

  const result = await sendIgnitionReportEmail({
    prisma,
    to: targetTo,
    cc: targetCc,
    date,
    cutoffTime: cfg.cutoffTime,
    morningStartTime: cfg.morningStartTime,
    plates: cfg.plates,
    reportTitle: cfg.reportTitle,
    syncFromTrio,
  });

  const statusPayload = {
    ok: true,
    scheduled,
    sentAt: new Date().toISOString(),
    isoDate: result.isoDate,
    trDate: result.trDate,
    to: result.to,
    cc: result.cc,
    from: result.from,
    messageId: result.messageId,
    totalVehicles: result.totalVehicles,
    lateCount: result.lateCount,
    unopenedCount: result.unopenedCount,
  };

  if (scheduled) {
    await upsertSetting(prisma, 'MAIL_IGNITION_LAST_SENT_DATE', result.isoDate);
  }
  await upsertSetting(prisma, 'MAIL_IGNITION_LAST_STATUS', JSON.stringify(statusPayload));

  return statusPayload;
}

function startMailScheduler(prisma) {
  const fuelState = { running: false, lastErrorAt: 0 };
  const ignState = { running: false, lastErrorAt: 0 };

  const runWindowed = async (state, label, statusKey, fallbackTime, loadCfg, execJob, options = {}) => {
    if (state.running) return;
    state.running = true;
    try {
      const cfg = await loadCfg();
      if (!cfg.enabled || !cfg.recipients || !cfg.hasSmtpPass) return;

      const nowMs = Date.now();
      const nowTr = toTrParts(new Date(nowMs));
      const targetMin = parseMinutes(cfg.sendTime, fallbackTime);
      const hh = String(Math.floor(targetMin / 60)).padStart(2, '0');
      const mm = String(targetMin % 60).padStart(2, '0');

      // Catch-up window: a job scheduled for day D at HH:MM may still fire up to
      // CATCHUP_WINDOW_MIN minutes later, even after midnight (so a 23:59 job that
      // was missed because the instance was asleep/restarting still goes out as
      // the report of day D, not of the new day).
      let dueIso = null;
      for (const daysBack of [0, 1]) {
        const dayIso = toTrParts(new Date(nowMs - daysBack * 86400 * 1000)).isoDate;
        const scheduledMs = new Date(`${dayIso}T${hh}:${mm}:00+03:00`).getTime();
        const windowEndMs = scheduledMs + CATCHUP_WINDOW_MIN * 60 * 1000;
        if (nowMs < scheduledMs || nowMs > windowEndMs) continue;
        if (options.skipSundays && new Date(`${dayIso}T12:00:00+03:00`).getUTCDay() === 0) continue;
        if (cfg.lastSentDate === dayIso) continue;
        dueIso = dayIso;
        break;
      }
      if (!dueIso) return;
      if (nowMs - state.lastErrorAt < 60 * 1000) return;

      const dueTr = toTrParts(new Date(`${dueIso}T12:00:00+03:00`));
      console.log(`[${label}] ${nowTr.trDate} ${nowTr.trTime} (TR) -> ${dueTr.trDate} raporu gönderiliyor: ${cfg.recipients}`);
      const res = await execJob({ ...nowTr, isoDate: dueIso, trDate: dueTr.trDate }, cfg);
      console.log(`[${label}] Başarılı (${res.trDate}): ${res.to} | MsgId: ${res.messageId}`);
    } catch (err) {
      state.lastErrorAt = Date.now();
      console.error(`[${label}] Gönderim hatası:`, err?.message || err);
      try {
        await upsertSetting(
          prisma,
          statusKey,
          JSON.stringify({ ok: false, at: new Date().toISOString(), error: err?.message || String(err) })
        );
      } catch {
        // ignore
      }
    } finally {
      state.running = false;
    }
  };

  const tick = async () => {
    await runWindowed(
      fuelState,
      'MailScheduler-Yakit',
      'MAIL_REPORT_LAST_STATUS',
      DEFAULT_SEND_TIME,
      () => getMailReportConfig(prisma),
      (nowTr, cfg) =>
        runDailyFuelReportJob(prisma, {
          date: nowTr.isoDate,
          to: cfg.recipients,
          cc: cfg.cc,
          syncOpet: true,
          scheduled: true,
        })
    );
    await runWindowed(
      ignState,
      'MailScheduler-Kontak',
      'MAIL_IGNITION_LAST_STATUS',
      DEFAULT_IGNITION_TIME,
      () => getIgnitionReportConfig(prisma),
      (nowTr, cfg) =>
        runDailyIgnitionReportJob(prisma, {
          date: nowTr.isoDate,
          to: cfg.recipients,
          cc: cfg.cc,
          syncFromTrio: true,
          scheduled: true,
        }),
      { skipSundays: true }
    );
  };

  // Periodic background data sync (Opet every 35m, Trio live every 15m)
  let opetSyncRunning = false;
  const runBackgroundOpetSync = async () => {
    if (opetSyncRunning) return;
    opetSyncRunning = true;
    try {
      const r = await syncRecentOpetSalesQuietly(prisma);
      if (r.synced) {
        console.log(`[AutoSync-Opet] Eşitlendi -> Eklenen: ${r.imported}, Güncellenen: ${r.updated}`);
      }
    } catch {
      // ignore transient errors
    } finally {
      opetSyncRunning = false;
    }
  };

  let trioSyncRunning = false;
  const runBackgroundTrioSync = async () => {
    if (trioSyncRunning) return;
    trioSyncRunning = true;
    try {
      const tCfg = await getTrioConfig(prisma);
      if (tCfg?.configured) {
        const res = await fetchLiveFromTrio(prisma, true);
        console.log(`[AutoSync-Trio] Canlı araçlar güncellendi (${res?.vehicles?.length || 0})`);
      }
    } catch {
      // ignore transient errors
    } finally {
      trioSyncRunning = false;
    }
  };

  Promise.all([getMailReportConfig(prisma), getIgnitionReportConfig(prisma)])
    .then(([fuelCfg, ignCfg]) => {
      console.log(
        `[MailScheduler] Yakıt -> ${fuelCfg.sendTime} (TR) | Alıcı: ${fuelCfg.recipients || '-'} | ${fuelCfg.enabled && fuelCfg.hasSmtpPass ? 'Aktif' : 'Pasif'}`
      );
      console.log(
        `[MailScheduler] Kontak -> ${ignCfg.sendTime} (TR) | To: ${ignCfg.recipients || '-'} | CC: ${ignCfg.cc ? `${ignCfg.cc.split(',').length} kişi` : '-'} | ${ignCfg.enabled && ignCfg.hasSmtpPass ? 'Aktif' : 'Pasif'}`
      );
    })
    .catch(() => {});

  const startupTimer = setTimeout(tick, 3000);
  const intervalTimer = setInterval(tick, 15000);
  const trioBootTimer = setTimeout(runBackgroundTrioSync, 10000);
  const trioIntervalTimer = setInterval(runBackgroundTrioSync, 15 * 60 * 1000);
  const opetBootTimer = setTimeout(runBackgroundOpetSync, 18000);
  const opetIntervalTimer = setInterval(runBackgroundOpetSync, 35 * 60 * 1000);

  for (const t of [startupTimer, intervalTimer, trioBootTimer, trioIntervalTimer, opetBootTimer, opetIntervalTimer]) {
    if (typeof t.unref === 'function') t.unref();
  }

  return () => {
    clearTimeout(startupTimer);
    clearInterval(intervalTimer);
    clearTimeout(trioBootTimer);
    clearInterval(trioIntervalTimer);
    clearTimeout(opetBootTimer);
    clearInterval(opetIntervalTimer);
  };
}

module.exports = {
  DEFAULT_RECIPIENTS,
  DEFAULT_SEND_TIME,
  DEFAULT_IGNITION_TIME,
  getMailReportConfig,
  saveMailReportConfig,
  runDailyFuelReportJob,
  getIgnitionReportConfig,
  saveIgnitionReportConfig,
  runDailyIgnitionReportJob,
  startMailScheduler,
};
