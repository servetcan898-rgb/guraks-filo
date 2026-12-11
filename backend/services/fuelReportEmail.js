const TR_DAYS = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(val, decimals = 2) {
  const n = Number(val || 0);
  return n.toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtTl(val, decimals = 2) {
  return `₺${fmtNum(val, decimals)}`;
}

function iconBox(bg, color, emoji) {
  return `<span style="display:inline-block;width:32px;height:32px;line-height:32px;text-align:center;border-radius:9px;background-color:${bg};color:${color};font-size:16px;vertical-align:middle;">${emoji}</span>`;
}

function buildFuelReportEmailText(data) {
  const { target, rangeLabel, monthSummary, daySummary, dailyAvg, monthCities, monthVehicles, dayReceipts } = data;
  const lines = [
    `GÜRAKS FİLO YÖNETİM SİSTEMİ - GÜN SONU YAKIT RAPORU (${target.trDate})`,
    '',
    `Bu Ay (${rangeLabel}):`,
    `- Brüt Tutar: ${fmtTl(monthSummary.gross)}`,
    `- İskonto (%${fmtNum(monthSummary.discRate, 1)}): -${fmtTl(monthSummary.disc)}`,
    `- Net Tutar: ${fmtTl(monthSummary.net)} (${monthSummary.count} fiş, ${fmtNum(monthSummary.liters)} LT)`,
    '',
    `Günlük (${target.trDate}):`,
    `- Brüt Tutar: ${fmtTl(daySummary.gross)}`,
    `- İskonto: -${fmtTl(daySummary.disc)}`,
    `- Günlük Net: ${fmtTl(daySummary.net)} (${daySummary.count} fiş, ${fmtNum(daySummary.liters)} LT)`,
    `- Günlük Ay Ortalaması Net: ${fmtTl(dailyAvg.net)}`,
    '',
    `İl Dağılımı (${rangeLabel}):`,
    ...monthCities.slice(0, 5).map((c) => `- ${c.city}: ${c.count} alım, ${fmtTl(c.net, 0)}`),
    '',
    `Bu Ay En Çok Tüketen 5 Araç:`,
    ...monthVehicles.slice(0, 5).map((v) => `${v.rank}. ${v.plate}: ${fmtNum(v.liters)} LT (${fmtTl(v.net)})`),
    '',
    `Bugün Yakıt Alan Araçlar (${dayReceipts.length} Fiş):`,
    ...dayReceipts.map((r) => `- ${r.trTime} | ${r.plate} | ${r.station} | ${fmtNum(r.liters)} LT | Net: ${fmtTl(r.net)}`),
    '',
    'Detaylı 8 sayfalık tablo verileri ekteki Excel dosyasında yer almaktadır.',
    'Bu e-posta Güraks Filo Yönetim Sistemi tarafından otomatik olarak gönderilmiştir.',
  ];
  return lines.join('\n');
}

function buildFuelReportEmailHtml(data, options = {}) {
  const {
    target,
    rangeLabel,
    monthSummary,
    daySummary,
    dailyAvg,
    monthCities,
    dayCities,
    monthStations,
    dayStations,
    monthVehicles,
    dayReceipts,
  } = data;

  const logoUrl = String(options.logoUrl || '').trim();
  const logoHtml = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="Güraks Filo" width="40" height="40" style="display:block;width:40px;height:40px;border-radius:10px;border:0;" />`
    : `<div style="width:40px;height:40px;line-height:36px;text-align:center;border-radius:10px;background-color:#1e293b;border:2px solid #f97316;font-size:22px;">🚗</div>`;

  const targetDateObj = new Date(`${target.isoDate}T12:00:00+03:00`);
  const dayOfWeek = TR_DAYS[targetDateObj.getUTCDay()] || '';
  const shortMonth = target.monthName.slice(0, 3);
  const shortRange = `1 - ${target.dayNum} ${shortMonth}`;

  // Card 4: Cities
  const dayCityLine = dayCities.length
    ? `Bugün: ${dayCities
        .slice(0, 4)
        .map((c) => `${escapeHtml(c.city)} (${c.count} • ${fmtTl(c.net, 0)})`)
        .join(' • ')}`
    : 'Bugün il bazlı yakıt alımı bulunmuyor.';

  const maxCityNet = monthCities.length > 0 ? Math.max(...monthCities.map((c) => c.net), 1) : 1;
  const topCities = monthCities.slice(0, 3);
  const otherCities = monthCities.slice(3);

  const cityBarsHtml = topCities.length
    ? topCities
        .map((c) => {
          const widthPct = Math.max(4, Math.min(100, Math.round((c.net / maxCityNet) * 100)));
          return `
            <div style="padding:5px 0;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;">
                <tr>
                  <td style="color:#0f172a;"><strong>${escapeHtml(c.city)}</strong> (${c.count} alım)</td>
                  <td align="right" style="color:#0f172a;font-weight:700;">${fmtTl(c.net, 0)}</td>
                </tr>
              </table>
              <div style="height:5px;background-color:#e2e8f0;border-radius:4px;margin-top:4px;overflow:hidden;">
                <div style="width:${widthPct}%;height:5px;background-color:#7c3aed;border-radius:4px;"></div>
              </div>
            </div>`;
        })
        .join('')
    : '<div style="font-size:12px;color:#64748b;padding:4px 0;">Bu ay henüz yakıt kaydı yok.</div>';

  const otherCitiesLine = otherCities.length
    ? `<div style="padding-top:6px;font-size:11px;color:#64748b;">Diğer: ${otherCities
        .map((c) => `${escapeHtml(c.city)} (${c.count})`)
        .join(' • ')}</div>`
    : '';

  // Card 5: Stations
  const stationsToShow = (dayStations.length ? dayStations : monthStations).slice(0, 4);
  const stationTitle = dayStations.length ? 'Bugünkü İstasyon Dağılımı' : `${target.monthName} İstasyon Dağılımı`;
  const stationsHtml = stationsToShow.length
    ? stationsToShow
        .map(
          (s, idx) => `
          <div style="padding:7px 0;${idx < stationsToShow.length - 1 ? 'border-bottom:1px solid #f1f5f9;' : ''}">
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;">
              <tr>
                <td style="padding-right:8px;">
                  <div style="font-weight:700;color:#0f172a;">${escapeHtml(s.station)}${s.city && s.city !== '-' ? ` (${escapeHtml(s.city)})` : ''}</div>
                  <div style="font-size:11px;color:#64748b;margin-top:1px;">${s.count} alım • ${fmtNum(s.liters)} LT</div>
                </td>
                <td align="right" valign="top" style="font-weight:800;color:#0f172a;white-space:nowrap;">${fmtTl(s.net, 0)}</td>
              </tr>
            </table>
          </div>`
        )
        .join('')
    : '<div style="font-size:12px;color:#64748b;padding:6px 0;">Kayıt bulunamadı.</div>';

  // Card 6: Top 5 vehicles (single responsive 3-column table, zero hidden divs)
  const top5Vehicles = monthVehicles.slice(0, 5);
  const top5Rows = top5Vehicles.length
    ? top5Vehicles
        .map(
          (v, idx) => `
          <tr style="${idx < top5Vehicles.length - 1 ? 'border-bottom:1px solid #f1f5f9;' : ''}">
            <td style="padding:8px 4px;vertical-align:top;">
              <div style="font-weight:800;color:#0f172a;font-size:12px;"><span style="color:#dc2626;">${v.rank}.</span> ${escapeHtml(v.plate)}</div>
              <div style="font-size:11px;color:#64748b;margin-top:1px;">${v.count} alım</div>
            </td>
            <td align="right" style="padding:8px 4px;vertical-align:top;font-weight:700;color:#0f172a;font-size:12px;white-space:nowrap;">
              ${fmtNum(v.liters)} LT
            </td>
            <td align="right" style="padding:8px 4px;vertical-align:top;white-space:nowrap;">
              <div style="font-weight:800;color:#dc2626;font-size:12px;">${fmtTl(v.net)}</div>
              <div style="font-size:10.5px;color:#64748b;margin-top:1px;">Brüt ${fmtTl(v.gross, 0)}</div>
            </td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="3" style="padding:10px;text-align:center;color:#64748b;font-size:12px;">Bu ay yakıt kaydı bulunamadı.</td></tr>';

  // Card 7: All receipts of today (single responsive 3-column table, zero hidden divs)
  const dayReceiptRows = dayReceipts.length
    ? dayReceipts
        .map(
          (r, idx) => `
          <tr style="${idx < dayReceipts.length - 1 ? 'border-bottom:1px solid #f1f5f9;' : ''}">
            <td style="padding:8px 4px;vertical-align:top;">
              <div style="font-weight:800;color:#0f172a;font-size:12px;">${escapeHtml(r.plate)} <span style="font-weight:600;color:#64748b;font-size:11px;">• ${escapeHtml(r.trTime)}</span></div>
              <div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(r.station)}${r.city && r.city !== '-' ? ` (${escapeHtml(r.city)})` : ''}</div>
            </td>
            <td align="right" style="padding:8px 4px;vertical-align:top;font-weight:700;color:#334155;font-size:11.5px;white-space:nowrap;">
              ${fmtNum(r.liters)} LT
            </td>
            <td align="right" style="padding:8px 4px;vertical-align:top;white-space:nowrap;">
              <div style="font-weight:800;color:#0f172a;font-size:12px;">${fmtTl(r.net)}</div>
              <div style="font-size:10.5px;color:#64748b;margin-top:1px;">Brüt ${fmtTl(r.gross, 0)}</div>
            </td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="3" style="padding:12px;text-align:center;color:#64748b;font-size:12px;">Bugün için yakıt fişi kaydı bulunmuyor.</td></tr>';

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gün Sonu Yakıt Raporu — ${escapeHtml(target.trDate)}</title>
  <style type="text/css">
    body { margin: 0; padding: 0; background-color: #e2e8f0; -webkit-text-size-adjust: 100%; }
    @media only screen and (max-width: 600px) {
      .outer-pad { padding: 6px !important; }
      .inner-pad { padding: 12px !important; }
      .banner-pad { padding: 16px !important; }
      .banner-title { font-size: 19px !important; }
      .stack-col { display: block !important; width: 100% !important; padding-left: 0 !important; padding-right: 0 !important; }
      .stack-gap { padding-bottom: 12px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#e2e8f0;">
    <tr>
      <td class="outer-pad" align="center" style="padding:16px 10px;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:680px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #cbd5e1;">

          <!-- BRAND HEADER (2 clean rows so title never wraps/clips on mobile) -->
          <tr>
            <td class="banner-pad" style="background-color:#0f172a;background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:18px 20px;color:#ffffff;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle">
                    <table cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td valign="middle" style="padding-right:10px;">
                          ${logoHtml}
                        </td>
                        <td valign="middle">
                          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.8px;color:#fb923c;font-weight:800;line-height:1.2;">
                            GÜRAKS FİLO YÖNETİM
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;background-color:#064e3b;color:#6ee7b7;border:1px solid #10b981;border-radius:8px;padding:4px 8px;font-size:10px;font-weight:800;white-space:nowrap;">
                      OTOMATİK RAPOR
                    </span>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top:12px;">
                    <div class="banner-title" style="font-size:21px;font-weight:900;line-height:1.25;color:#ffffff;">
                      Gün Sonu Yakıt Raporu
                    </div>
                    <div style="font-size:12px;color:#cbd5e1;margin-top:4px;line-height:1.35;">
                      ${target.dayNum} ${escapeHtml(target.monthName)} ${target.year} ${escapeHtml(dayOfWeek)} • Opet Otobil Özeti
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- DASHBOARD CARDS BODY -->
          <tr>
            <td class="inner-pad" style="padding:16px;background-color:#f8fafc;">

              <!-- ROW 1: BU AY & GÜNLÜK -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:12px;">
                <tr>
                  <td class="stack-col stack-gap" width="50%" valign="top" style="padding-right:6px;">
                    <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;">
                      <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                        <tr>
                          <td style="padding-right:9px;">${iconBox('#eff6ff', '#2563eb', '📅')}</td>
                          <td>
                            <div style="font-size:10px;font-weight:800;color:#2563eb;text-transform:uppercase;">BU AY (${escapeHtml(shortRange.toUpperCase())})</div>
                            <div style="font-size:13px;font-weight:800;color:#0f172a;">${escapeHtml(rangeLabel)} Özeti</div>
                          </td>
                        </tr>
                      </table>
                      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;">
                        <tr>
                          <td style="padding:5px 0;border-bottom:1px dashed #e2e8f0;color:#64748b;font-weight:600;">Brüt Tutar</td>
                          <td align="right" style="padding:5px 0;border-bottom:1px dashed #e2e8f0;font-weight:700;color:#0f172a;">${fmtTl(monthSummary.gross)}</td>
                        </tr>
                        <tr>
                          <td style="padding:5px 0;border-bottom:1px dashed #e2e8f0;color:#059669;font-weight:700;">İskonto (%${fmtNum(monthSummary.discRate, 1)})</td>
                          <td align="right" style="padding:5px 0;border-bottom:1px dashed #e2e8f0;color:#059669;font-weight:700;">-${fmtTl(monthSummary.disc)}</td>
                        </tr>
                        <tr>
                          <td style="padding-top:8px;font-size:12px;font-weight:800;color:#0f172a;">Net Tutar</td>
                          <td align="right" style="padding-top:8px;color:#dc2626;font-size:17px;font-weight:800;">${fmtTl(monthSummary.net)}</td>
                        </tr>
                      </table>
                    </div>
                  </td>

                  <td class="stack-col" width="50%" valign="top" style="padding-left:6px;">
                    <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;">
                      <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                        <tr>
                          <td style="padding-right:9px;">${iconBox('#fff7ed', '#ea580c', '⛽')}</td>
                          <td>
                            <div style="font-size:10px;font-weight:800;color:#ea580c;text-transform:uppercase;">GÜNLÜK</div>
                            <div style="font-size:13px;font-weight:800;color:#0f172a;">${target.dayNum} ${escapeHtml(target.monthName)} ${target.year}</div>
                          </td>
                        </tr>
                      </table>
                      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;">
                        <tr>
                          <td style="padding:5px 0;border-bottom:1px dashed #e2e8f0;color:#64748b;font-weight:600;">Brüt Tutar</td>
                          <td align="right" style="padding:5px 0;border-bottom:1px dashed #e2e8f0;font-weight:700;color:#0f172a;">${fmtTl(daySummary.gross)}</td>
                        </tr>
                        <tr>
                          <td style="padding:5px 0;border-bottom:1px dashed #e2e8f0;color:#059669;font-weight:700;">İskonto</td>
                          <td align="right" style="padding:5px 0;border-bottom:1px dashed #e2e8f0;color:#059669;font-weight:700;">-${fmtTl(daySummary.disc)}</td>
                        </tr>
                        <tr>
                          <td style="padding-top:8px;font-size:12px;font-weight:800;color:#0f172a;">Günlük Net</td>
                          <td align="right" style="padding-top:8px;color:#dc2626;font-size:17px;font-weight:800;">${fmtTl(daySummary.net)}</td>
                        </tr>
                      </table>
                    </div>
                  </td>
                </tr>
              </table>

              <!-- AYLIK VE GÜNLÜK ALIM & İSKONTO (3-col universal mobile-safe table) -->
              <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:12px;">
                <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                  <tr>
                    <td style="padding-right:9px;">${iconBox('#ecfdf5', '#059669', '💸')}</td>
                    <td>
                      <div style="font-size:10px;font-weight:800;color:#059669;text-transform:uppercase;">ALIM &amp; İSKONTO</div>
                      <div style="font-size:13px;font-weight:800;color:#0f172a;">Aylık ve Günlük Alım Hacmi</div>
                    </td>
                  </tr>
                </table>

                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;border-collapse:collapse;">
                  <thead>
                    <tr style="background-color:#f1f5f9;color:#475569;">
                      <th align="left" style="padding:7px 6px;">Dönem</th>
                      <th align="right" style="padding:7px 6px;">Brüt / İskonto</th>
                      <th align="right" style="padding:7px 6px;">Net Tutar</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style="border-bottom:1px solid #e2e8f0;">
                      <td style="padding:8px 6px;vertical-align:top;">
                        <div style="font-weight:800;color:#ea580c;">Bugün (${target.dayNum} ${escapeHtml(shortMonth)})</div>
                        <div style="font-size:11px;color:#64748b;margin-top:1px;">${daySummary.count} Fiş • ${fmtNum(daySummary.liters)} LT</div>
                      </td>
                      <td align="right" style="padding:8px 6px;vertical-align:top;white-space:nowrap;">
                        <div style="color:#0f172a;">${fmtTl(daySummary.gross)}</div>
                        <div style="font-size:11px;color:#059669;font-weight:700;margin-top:1px;">-${fmtTl(daySummary.disc)}</div>
                      </td>
                      <td align="right" style="padding:8px 6px;vertical-align:middle;font-weight:800;color:#0f172a;white-space:nowrap;">
                        ${fmtTl(daySummary.net)}
                      </td>
                    </tr>
                    <tr style="border-bottom:1px solid #e2e8f0;">
                      <td style="padding:8px 6px;vertical-align:top;">
                        <div style="font-weight:800;color:#0f172a;">Bu Ay (${escapeHtml(shortRange)})</div>
                        <div style="font-size:11px;color:#64748b;margin-top:1px;">${monthSummary.count} Fiş • ${fmtNum(monthSummary.liters)} LT</div>
                      </td>
                      <td align="right" style="padding:8px 6px;vertical-align:top;white-space:nowrap;">
                        <div style="color:#0f172a;">${fmtTl(monthSummary.gross)}</div>
                        <div style="font-size:11px;color:#059669;font-weight:700;margin-top:1px;">-${fmtTl(monthSummary.disc)}</div>
                      </td>
                      <td align="right" style="padding:8px 6px;vertical-align:middle;font-weight:800;color:#0f172a;white-space:nowrap;">
                        ${fmtTl(monthSummary.net)}
                      </td>
                    </tr>
                    <tr style="background-color:#f8fafc;">
                      <td style="padding:8px 6px;vertical-align:top;">
                        <div style="font-weight:700;color:#475569;">Günlük Ortalama</div>
                        <div style="font-size:11px;color:#64748b;margin-top:1px;">${fmtNum(dailyAvg.count, 1)} Fiş • ${fmtNum(dailyAvg.liters)} LT</div>
                      </td>
                      <td align="right" style="padding:8px 6px;vertical-align:top;white-space:nowrap;">
                        <div style="color:#475569;">${fmtTl(dailyAvg.gross)}</div>
                        <div style="font-size:11px;color:#059669;margin-top:1px;">-${fmtTl(dailyAvg.disc)}</div>
                      </td>
                      <td align="right" style="padding:8px 6px;vertical-align:middle;font-weight:800;color:#334155;white-space:nowrap;">
                        ${fmtTl(dailyAvg.net)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- ROW 2: İL & İSTASYON DAĞILIMI -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:12px;">
                <tr>
                  <td class="stack-col stack-gap" width="50%" valign="top" style="padding-right:6px;">
                    <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;">
                      <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                        <tr>
                          <td style="padding-right:9px;">${iconBox('#f5f3ff', '#7c3aed', '📍')}</td>
                          <td>
                            <div style="font-size:10px;font-weight:800;color:#7c3aed;text-transform:uppercase;">İL DAĞILIMI</div>
                            <div style="font-size:13px;font-weight:800;color:#0f172a;">İl Bazlı Harcama (${escapeHtml(shortRange)})</div>
                          </td>
                        </tr>
                      </table>
                      <div style="background-color:#f5f3ff;border-radius:8px;padding:7px 9px;font-size:11px;font-weight:700;color:#6d28d9;margin-bottom:8px;">
                        ${dayCityLine}
                      </div>
                      ${cityBarsHtml}
                      ${otherCitiesLine}
                    </div>
                  </td>

                  <td class="stack-col" width="50%" valign="top" style="padding-left:6px;">
                    <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;">
                      <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                        <tr>
                          <td style="padding-right:9px;">${iconBox('#e0f2fe', '#0284c7', '🏪')}</td>
                          <td>
                            <div style="font-size:10px;font-weight:800;color:#0284c7;text-transform:uppercase;">İSTASYONLAR</div>
                            <div style="font-size:13px;font-weight:800;color:#0f172a;">${escapeHtml(stationTitle)}</div>
                          </td>
                        </tr>
                      </table>
                      ${stationsHtml}
                      <div style="padding-top:7px;font-size:11px;color:#64748b;">
                        ${escapeHtml(shortRange)} arasında toplam <strong>${monthStations.length}</strong> farklı istasyondan alım yapıldı (tamamı ekteki <strong>05_Istasyonlar</strong> sayfasında).
                      </div>
                    </div>
                  </td>
                </tr>
              </table>

              <!-- BU AY EN ÇOK YAKIT TÜKETEN 5 ARAÇ -->
              <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:12px;">
                <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                  <tr>
                    <td style="padding-right:9px;">${iconBox('#fef2f2', '#dc2626', '🏆')}</td>
                    <td>
                      <div style="font-size:10px;font-weight:800;color:#dc2626;text-transform:uppercase;">BU AY LİDERLER (${escapeHtml(shortRange.toUpperCase())})</div>
                      <div style="font-size:13px;font-weight:800;color:#0f172a;">En Çok Yakıt Tüketen 5 Araç</div>
                    </td>
                  </tr>
                </table>

                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;border-collapse:collapse;">
                  <thead>
                    <tr style="background-color:#fef2f2;color:#991b1b;">
                      <th align="left" style="padding:6px 4px;">Araç</th>
                      <th align="right" style="padding:6px 4px;">Litre</th>
                      <th align="right" style="padding:6px 4px;">Net / Brüt</th>
                    </tr>
                  </thead>
                  <tbody>${top5Rows}</tbody>
                </table>
              </div>

              <!-- BUGÜN YAKIT ALAN TÜM ARAÇLAR -->
              <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:12px;">
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                  <tr>
                    <td>
                      <table cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="padding-right:9px;">${iconBox('#fefce8', '#ca8a04', '🚗')}</td>
                          <td>
                            <div style="font-size:10px;font-weight:800;color:#ca8a04;text-transform:uppercase;">GÜNLÜK DÖKÜM</div>
                            <div style="font-size:13px;font-weight:800;color:#0f172a;">Bugün Yakıt Alan Araçlar (${dayReceipts.length} Fiş)</div>
                          </td>
                        </tr>
                      </table>
                    </td>
                    <td align="right" valign="middle" style="padding-left:6px;">
                      <span style="display:inline-block;font-size:11px;font-weight:800;color:#475569;background-color:#f1f5f9;padding:4px 8px;border-radius:6px;white-space:nowrap;">${fmtNum(daySummary.liters)} LT</span>
                    </td>
                  </tr>
                </table>

                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;border-collapse:collapse;">
                  <thead>
                    <tr style="background-color:#f8fafc;color:#475569;border-bottom:1px solid #e2e8f0;">
                      <th align="left" style="padding:6px 4px;">Plaka / İstasyon</th>
                      <th align="right" style="padding:6px 4px;">Litre</th>
                      <th align="right" style="padding:6px 4px;">Net / Brüt</th>
                    </tr>
                  </thead>
                  <tbody>${dayReceiptRows}</tbody>
                </table>
              </div>

              <div style="text-align:center;font-size:11px;color:#64748b;padding:6px 0;">
                Bu e-posta Güraks Filo Yönetim Sistemi tarafından otomatik olarak gönderilmiştir.
              </div>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

module.exports = {
  buildFuelReportEmailHtml,
  buildFuelReportEmailText,
};
