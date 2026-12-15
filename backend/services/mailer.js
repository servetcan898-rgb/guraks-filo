const nodemailer = require('nodemailer');
const { buildFuelReportData, buildFuelReportWorkbook } = require('./fuelReport');
const { buildFuelReportEmailHtml, buildFuelReportEmailText } = require('./fuelReportEmail');
const {
  DEFAULT_CUTOFF_TIME,
  DEFAULT_MORNING_START,
  syncAndBuildIgnitionReportData,
  buildIgnitionReportWorkbook,
} = require('./ignitionReport');
const { buildIgnitionReportEmailHtml, buildIgnitionReportEmailText } = require('./ignitionReportEmail');
const { buildZimmetEmailHtml, buildZimmetEmailText } = require('./zimmetEmail');
const { buildZimmetPdfBuffer } = require('./zimmetPdf');

const DEFAULT_SMTP_USER = 'bilgilendirme.guraks@gmail.com';
const DEFAULT_FROM_NAME = 'Güraks Filo Bilgilendirme';

async function getSmtpConfig(prisma) {
  let dbMap = {};
  if (prisma && prisma.integrationSetting) {
    try {
      const rows = await prisma.integrationSetting.findMany({
        where: {
          key: {
            in: [
              'SMTP_USER',
              'SMTP_PASS',
              'SMTP_FROM_NAME',
              'PUBLIC_APP_URL',
              'GMAIL_SCRIPT_URL',
              'GMAIL_SCRIPT_SECRET',
              'BREVO_API_KEY',
            ],
          },
        },
      });
      for (const r of rows) dbMap[r.key] = r.value;
    } catch {
      // ignore if setting table unavailable
    }
  }

  const user = (process.env.SMTP_USER || dbMap.SMTP_USER || DEFAULT_SMTP_USER).trim();
  const rawPass = process.env.SMTP_PASS || dbMap.SMTP_PASS || '';
  const pass = String(rawPass).replace(/\s+/g, '').trim();
  const fromName = (process.env.SMTP_FROM_NAME || dbMap.SMTP_FROM_NAME || DEFAULT_FROM_NAME).trim();
  const publicUrl = (process.env.MAIL_LOGO_URL || process.env.PUBLIC_APP_URL || dbMap.PUBLIC_APP_URL || '').trim();
  const logoUrl = publicUrl
    ? (/\.(png|jpg|jpeg|webp)$/i.test(publicUrl) ? publicUrl : `${publicUrl.replace(/\/+$/, '')}/guraks-logo.png`)
    : '';
  const gmailScriptUrl = (process.env.GMAIL_SCRIPT_URL || dbMap.GMAIL_SCRIPT_URL || '').trim();
  const gmailScriptSecret = (process.env.GMAIL_SCRIPT_SECRET || dbMap.GMAIL_SCRIPT_SECRET || '').trim();
  const brevoApiKey = (process.env.BREVO_API_KEY || dbMap.BREVO_API_KEY || '').trim();

  return { user, pass, fromName, logoUrl, gmailScriptUrl, gmailScriptSecret, brevoApiKey };
}

function createGmailTransporter({ user, pass }) {
  if (!user || !pass) {
    throw new Error('SMTP_USER veya SMTP_PASS tanımlı değil.');
  }
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
  });
}

async function sendReportWorkbookMail({
  prisma,
  to,
  cc = '',
  subject,
  text,
  html,
  filename,
  xlsxBuffer,
  attachmentMimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  senderUser,
  senderPass,
}) {
  const recipients = Array.isArray(to) ? to.join(', ') : String(to || '').trim();
  const ccList = Array.isArray(cc) ? cc.join(', ') : String(cc || '').trim();
  if (!recipients) {
    throw new Error('Alıcı e-posta adresi belirtilmedi.');
  }

  const cfg = await getSmtpConfig(prisma);
  const user = (senderUser || cfg.user || DEFAULT_SMTP_USER).trim();
  const pass = String(senderPass || cfg.pass || '').replace(/\s+/g, '').trim();
  const fromName = cfg.fromName || DEFAULT_FROM_NAME;

  // 1. HTTPS Gmail Apps Script Web App relay (bypasses Render free-tier SMTP port blocks)
  if (cfg.gmailScriptUrl) {
    const res = await fetch(cfg.gmailScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify({
        secret: cfg.gmailScriptSecret || undefined,
        to: recipients,
        cc: ccList || undefined,
        fromName,
        replyTo: user,
        subject,
        text,
        html,
        attachment: {
          filename,
          contentBase64: xlsxBuffer.toString('base64'),
          mimeType: attachmentMimeType,
        },
      }),
    });
    const rawText = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
    if (!res.ok || (parsed && parsed.ok === false)) {
      throw new Error(parsed?.error || `Gmail Script HTTP ${res.status}: ${rawText.slice(0, 200)}`);
    }
    return {
      info: {
        messageId: parsed?.messageId || `apps-script-${Date.now()}@gmail.com`,
        accepted: recipients.split(',').map((s) => s.trim()).filter(Boolean),
        rejected: [],
      },
      recipients,
      ccList,
      user,
      cfg,
    };
  }

  // 2. HTTPS Brevo API relay fallback
  if (cfg.brevoApiKey) {
    const parseAddrs = (str) =>
      str
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((email) => ({ email }));
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': cfg.brevoApiKey,
      },
      body: JSON.stringify({
        sender: { name: fromName, email: user },
        replyTo: { email: user },
        to: parseAddrs(recipients),
        ...(ccList ? { cc: parseAddrs(ccList) } : {}),
        subject,
        textContent: text,
        htmlContent: html,
        attachment: [{ name: filename, content: xlsxBuffer.toString('base64') }],
      }),
    });
    const rawText = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      throw new Error(parsed?.message || `Brevo API HTTP ${res.status}: ${rawText.slice(0, 200)}`);
    }
    return {
      info: {
        messageId: parsed?.messageId || `brevo-${Date.now()}`,
        accepted: recipients.split(',').map((s) => s.trim()).filter(Boolean),
        rejected: [],
      },
      recipients,
      ccList,
      user,
      cfg,
    };
  }

  // 3. Direct SMTP (local server / paid host with open port 465)
  const transporter = createGmailTransporter({ user, pass });
  const info = await transporter.sendMail({
    from: `"${fromName}" <${user}>`,
    replyTo: user,
    to: recipients,
    ...(ccList ? { cc: ccList } : {}),
    subject,
    text,
    html,
    attachments: [
      {
        filename,
        content: xlsxBuffer,
        contentType: attachmentMimeType,
      },
    ],
  });

  return { info, recipients, ccList, user, cfg };
}

async function sendFuelReportEmail({ prisma, to, cc = '', date = '', senderUser, senderPass }) {
  const cfg = await getSmtpConfig(prisma);
  const data = await buildFuelReportData(prisma, date);
  const html = buildFuelReportEmailHtml(data, { logoUrl: cfg.logoUrl });
  const text = buildFuelReportEmailText(data);
  const xlsxBuffer = buildFuelReportWorkbook(data);
  const filename = `Guraks_Yakit_Raporu_${data.target.isoDate}.xlsx`;

  const { info, recipients, ccList, user } = await sendReportWorkbookMail({
    prisma,
    to,
    cc,
    subject: `Güraks Filo - Gün Sonu Yakıt Raporu (${data.target.trDate})`,
    text,
    html,
    filename,
    xlsxBuffer,
    senderUser,
    senderPass,
  });

  return {
    messageId: info.messageId,
    accepted: info.accepted,
    rejected: info.rejected,
    to: recipients,
    cc: ccList,
    from: user,
    isoDate: data.target.isoDate,
    trDate: data.target.trDate,
    rangeLabel: data.rangeLabel,
    dayReceipts: data.daySummary.count,
    monthReceipts: data.monthSummary.count,
    filename,
    xlsxBytes: xlsxBuffer.length,
  };
}

async function sendIgnitionReportEmail({
  prisma,
  to,
  cc = '',
  date = '',
  cutoffTime = DEFAULT_CUTOFF_TIME,
  morningStartTime = DEFAULT_MORNING_START,
  plates,
  reportTitle,
  syncFromTrio = true,
  senderUser,
  senderPass,
}) {
  const cfg = await getSmtpConfig(prisma);
  const data = await syncAndBuildIgnitionReportData(prisma, {
    date,
    cutoffTime,
    morningStartTime,
    syncFromTrio,
    plates,
    reportTitle,
  });
  const html = buildIgnitionReportEmailHtml(data, { logoUrl: cfg.logoUrl });
  const text = buildIgnitionReportEmailText(data);
  const xlsxBuffer = buildIgnitionReportWorkbook(data);
  const filename = `Trabzon_DCM_Kontak_Takip_${data.target.isoDate}.xlsx`;

  const { info, recipients, ccList, user } = await sendReportWorkbookMail({
    prisma,
    to,
    cc,
    subject: `${data.reportTitle} (${data.target.trDate})`,
    text,
    html,
    filename,
    xlsxBuffer,
    senderUser,
    senderPass,
  });

  return {
    messageId: info.messageId,
    accepted: info.accepted,
    rejected: info.rejected,
    to: recipients,
    cc: ccList,
    from: user,
    isoDate: data.target.isoDate,
    trDate: data.target.trDate,
    weekLabel: data.weekLabel,
    totalVehicles: data.todaySummary.total,
    lateCount: data.todaySummary.lateCount,
    unopenedCount: data.todaySummary.unopenedCount,
    filename,
    xlsxBytes: xlsxBuffer.length,
  };
}

async function sendZimmetNotificationEmail({ prisma, to, cc = 'aracbakim@guraks.com.tr', assignment }) {
  const cfg = await getSmtpConfig(prisma);
  const html = buildZimmetEmailHtml(assignment, { logoUrl: cfg.logoUrl });
  const text = buildZimmetEmailText(assignment);
  const pdfBuffer = await buildZimmetPdfBuffer(assignment);
  const safePlate = String(assignment.plate || assignment.vehicle?.plate || 'ARAC').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeForm = String(assignment.formNo || 'ZIMMET').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeForm}_${safePlate}_Zimmet_Tutanagi.pdf`;
  const subject = `Güraks Filo - Araç Zimmet Tutanağı (${assignment.vehicle?.plate || assignment.plate || '-'} • ${assignment.formNo || ''})`;

  const { info, recipients, ccList, user } = await sendReportWorkbookMail({
    prisma,
    to,
    cc,
    subject,
    text,
    html,
    filename,
    xlsxBuffer: pdfBuffer,
    attachmentMimeType: 'application/pdf',
  });

  return {
    messageId: info.messageId,
    accepted: info.accepted,
    rejected: info.rejected,
    to: recipients,
    cc: ccList,
    from: user,
    filename,
    pdfBytes: pdfBuffer.length,
  };
}

module.exports = {
  DEFAULT_SMTP_USER,
  getSmtpConfig,
  createGmailTransporter,
  sendFuelReportEmail,
  sendIgnitionReportEmail,
  sendZimmetNotificationEmail,
};
