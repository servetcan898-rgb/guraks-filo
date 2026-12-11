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

const DEFAULT_SMTP_USER = 'bilgilendirme.guraks@gmail.com';
const DEFAULT_FROM_NAME = 'Güraks Filo Bilgilendirme';

async function getSmtpConfig(prisma) {
  let dbMap = {};
  if (prisma && prisma.integrationSetting) {
    try {
      const rows = await prisma.integrationSetting.findMany({
        where: { key: { in: ['SMTP_USER', 'SMTP_PASS', 'SMTP_FROM_NAME', 'PUBLIC_APP_URL'] } },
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

  return { user, pass, fromName, logoUrl };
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
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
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

module.exports = {
  DEFAULT_SMTP_USER,
  getSmtpConfig,
  createGmailTransporter,
  sendFuelReportEmail,
  sendIgnitionReportEmail,
};
