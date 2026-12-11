function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function iconBox(bg, color, emoji) {
  return `<span style="display:inline-block;width:32px;height:32px;line-height:32px;text-align:center;border-radius:9px;background-color:${bg};color:${color};font-size:16px;vertical-align:middle;">${emoji}</span>`;
}

function buildIgnitionReportEmailText(data) {
  const { reportTitle, target, weekLabel, todaySummary, weekSummary, weeklyVehicles, weekDays, monthsData } = data;
  const title = reportTitle || 'Trabzon DÇM Kontak Açma Takip';
  const activeSheet = monthsData?.[0]?.sheetName || `${target.monthName} ${target.year}`;

  const lines = [
    `GÜRAKS FİLO YÖNETİM SİSTEMİ - ${title.toLocaleUpperCase('tr-TR')} (${target.trDate})`,
    `Haftalık Dönem: ${weekLabel} | 09:00 Sonrası Kırmızı Uyarılı`,
    '',
    `Bugün (${target.trDate}) Durum Özeti:`,
    `- Aktif Araç: ${todaySummary.total}`,
    `- Zamanında Açan (<=09:00): ${todaySummary.onTimeCount} (%${todaySummary.onTimeRate})`,
    `- Geç Açan (>09:00): ${todaySummary.lateCount}`,
    `- Henüz Açmayan: ${todaySummary.unopenedCount}`,
    '',
    `Bugün 09:00 Sonrası Açanlar (${todaySummary.lateCount}):`,
    ...(todaySummary.lateList.length
      ? todaySummary.lateList.map(
          (v) => `- ${v.plate} | ${v.driverName} | ${v.city} ${v.unit} | ${v.todayCell.timeStr} (+${v.todayCell.lateMinutes} dk)`
        )
      : ['- Bugün 09:00 sonrası kontak açan araç yok.']),
    '',
    `Henüz Kontak Açmayanlar (${todaySummary.unopenedCount}):`,
    ...(todaySummary.unopenedList.length
      ? todaySummary.unopenedList.map((v) => `- ${v.plate} | ${v.driverName} | ${v.city} ${v.unit}`)
      : ['- Tüm araçlar kontak açtı.']),
    '',
    `Bu Hafta (${weekLabel}) En Dakik İl: ${weekSummary.bestCity ? `${weekSummary.bestCity.city} (%${weekSummary.bestCity.onTimeRate})` : '-'}`,
    '',
    `Haftalık Özet (${weekDays.map((d) => d.shortLabel).join(', ')}):`,
    ...weeklyVehicles.map((v) => {
      const cols = weekDays.map((d) => `${d.shortLabel}:${v.cells[d.isoDate]?.timeStr || 'Açmadı'}`).join(' | ');
      return `${v.plate} (${v.city}/${v.unit} - ${v.driverName}) -> ${cols} [Geç: ${v.weekLateCount} (%${v.weekLateRate}) | En Geç: ${v.weekMaxTime || '-'}]`;
    }),
    '',
    `Tüm ayı (${activeSheet}) içeren detaylı Excel tablosu ektedir.`,
    'Bu e-posta Güraks Filo Yönetim Sistemi tarafından otomatik olarak gönderilmiştir.',
  ];
  return lines.join('\n');
}

function buildIgnitionReportEmailHtml(data, options = {}) {
  const { reportTitle, target, weekLabel, weekDays, todaySummary, weekSummary, weeklyVehicles, monthsData } = data;
  const title = reportTitle || 'Trabzon DÇM Kontak Açma Takip';
  const activeSheet = monthsData?.[0]?.sheetName || `${target.monthName} ${target.year}`;

  const logoUrl = String(options.logoUrl || '').trim();
  const logoHtml = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="Güraks Filo" width="40" height="40" style="display:block;width:40px;height:40px;border-radius:10px;border:0;" />`
    : `<div style="width:40px;height:40px;line-height:36px;text-align:center;border-radius:10px;background-color:#1e293b;border:2px solid #f97316;font-size:22px;">🚗</div>`;

  // Late vehicles today (mobile-friendly list)
  const lateItemsHtml = todaySummary.lateList.length
    ? todaySummary.lateList
        .map(
          (v, idx) => `
          <div style="padding:8px 0;${idx < todaySummary.lateList.length - 1 ? 'border-bottom:1px solid #fee2e2;' : ''}">
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:12px;">
              <tr>
                <td style="padding-right:8px;">
                  <div style="font-weight:800;color:#0f172a;">${escapeHtml(v.plate)} <span style="font-weight:600;color:#64748b;">• ${escapeHtml(v.driverName)}</span></div>
                  <div style="font-size:11px;color:#64748b;margin-top:1px;">${escapeHtml(v.city)} / ${escapeHtml(v.unit)} • Bu hafta ${v.weekLateCount} kez geç</div>
                </td>
                <td align="right" valign="middle" style="white-space:nowrap;">
                  <span style="display:inline-block;background-color:#dc2626;color:#ffffff;font-weight:800;font-size:11.5px;padding:3px 7px;border-radius:6px;">${escapeHtml(v.todayCell.timeStr)}</span>
                  <div style="font-size:10px;font-weight:700;color:#dc2626;margin-top:2px;">+${v.todayCell.lateMinutes} dk</div>
                </td>
              </tr>
            </table>
          </div>`
        )
        .join('')
    : '<div style="font-size:12px;color:#059669;font-weight:700;padding:6px 0;">Bugün 09:00 sonrasında kontak açan araç yok.</div>';

  // Unopened vehicles today
  const unopenedHtml = todaySummary.unopenedList.length
    ? `<div style="margin-top:10px;padding:9px 10px;background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;font-size:11.5px;color:#92400e;">
         <div style="font-weight:800;margin-bottom:4px;">⏳ Henüz Kontak Açmayanlar (${todaySummary.unopenedList.length} Araç):</div>
         <div>${todaySummary.unopenedList
           .map((v) => `<strong>${escapeHtml(v.plate)}</strong> (${escapeHtml(v.driverName !== '-' ? v.driverName : v.unit)})`)
           .join(' • ')}</div>
       </div>`
    : '';

  // City compliance bars (İl Bazlı Zamanında Başlama)
  const cityBarsHtml = weekSummary.cityStats?.length
    ? weekSummary.cityStats
        .slice(0, 8)
        .map((c) => {
          const barColor = c.onTimeRate >= 80 ? '#059669' : c.onTimeRate >= 55 ? '#d97706' : '#dc2626';
          return `
            <div style="padding:5px 0;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:11.5px;">
                <tr>
                  <td style="color:#0f172a;"><strong>${escapeHtml(c.city)}</strong> <span style="color:#64748b;">(${c.vehicles} araç)</span></td>
                  <td align="right" style="color:${barColor};font-weight:800;white-space:nowrap;">%${c.onTimeRate} <span style="font-weight:600;color:#64748b;">(${c.onTime}/${c.opened})</span></td>
                </tr>
              </table>
              <div style="height:5px;background-color:#e2e8f0;border-radius:4px;margin-top:3px;overflow:hidden;">
                <div style="width:${Math.max(4, c.onTimeRate)}%;height:5px;background-color:${barColor};border-radius:4px;"></div>
              </div>
            </div>`;
        })
        .join('')
    : '<div style="font-size:12px;color:#64748b;">İl verisi yok.</div>';

  // Weekly Matrix Table (scrolls smoothly on phone, full view on desktop)
  const dayHeaderCells = weekDays
    .map(
      (d) =>
        `<th align="center" style="padding:7px 6px;border-left:1px solid #334155;white-space:nowrap;">
          <div>${escapeHtml(d.shortLabel)}</div>
          <div style="font-size:9.5px;font-weight:600;color:#94a3b8;">${escapeHtml(d.weekdayShort)}</div>
        </th>`
    )
    .join('');

  const matrixRowsHtml = weeklyVehicles
    .map((v, rIdx) => {
      const zebra = rIdx % 2 === 1 ? 'background-color:#f8fafc;' : 'background-color:#ffffff;';
      const dayTds = weekDays
        .map((d) => {
          const c = v.cells[d.isoDate];
          if (c?.timeStr) {
            if (c.isLate) {
              return `<td align="center" style="padding:6px 5px;border-left:1px solid #e2e8f0;background-color:#dc2626;color:#ffffff;font-weight:800;white-space:nowrap;">${escapeHtml(c.timeStr)}</td>`;
            }
            return `<td align="center" style="padding:6px 5px;border-left:1px solid #e2e8f0;background-color:#f0fdf4;color:#166534;font-weight:700;white-space:nowrap;">${escapeHtml(c.timeStr)}</td>`;
          }
          if (d.isWeekend) {
            return `<td align="center" style="padding:6px 5px;border-left:1px solid #e2e8f0;color:#94a3b8;white-space:nowrap;">-</td>`;
          }
          return `<td align="center" style="padding:6px 5px;border-left:1px solid #e2e8f0;background-color:#fffbeb;color:#92400e;font-weight:600;font-size:10.5px;white-space:nowrap;">Açmadı</td>`;
        })
        .join('');

      const lateBadge =
        v.weekLateCount > 0
          ? `<span style="display:inline-block;background-color:#fee2e2;color:#dc2626;font-weight:800;padding:2px 6px;border-radius:6px;font-size:11px;">${v.weekLateCount}</span>`
          : `<span style="display:inline-block;background-color:#dcfce7;color:#166534;font-weight:800;padding:2px 6px;border-radius:6px;font-size:11px;">0</span>`;

      const lateRateBadge =
        v.weekLateRate > 0
          ? `<span style="display:inline-block;background-color:#fee2e2;color:#dc2626;font-weight:800;padding:2px 6px;border-radius:6px;font-size:11px;">%${v.weekLateRate}</span>`
          : `<span style="display:inline-block;background-color:#dcfce7;color:#166534;font-weight:800;padding:2px 6px;border-radius:6px;font-size:11px;">%0</span>`;

      const maxTimeCell = v.weekMaxTime
        ? v.weekMaxIsLate
          ? `<span style="color:#dc2626;font-weight:800;white-space:nowrap;">${escapeHtml(v.weekMaxTime)}</span>`
          : `<span style="color:#166534;font-weight:700;white-space:nowrap;">${escapeHtml(v.weekMaxTime)}</span>`
        : '<span style="color:#94a3b8;">-</span>';

      return `
        <tr style="${zebra}border-bottom:1px solid #e2e8f0;">
          <td style="padding:6px 6px;color:#334155;font-weight:600;white-space:nowrap;">${escapeHtml(v.city)}</td>
          <td style="padding:6px 6px;color:#475569;white-space:nowrap;">${escapeHtml(v.unit)}</td>
          <td style="padding:6px 6px;color:#0f172a;font-weight:800;white-space:nowrap;">${escapeHtml(v.plate)}</td>
          <td style="padding:6px 6px;color:#0f172a;white-space:nowrap;">${escapeHtml(v.driverName)}</td>
          ${dayTds}
          <td align="center" style="padding:6px 5px;border-left:1px solid #e2e8f0;">${lateBadge}</td>
          <td align="center" style="padding:6px 5px;border-left:1px solid #e2e8f0;">${lateRateBadge}</td>
          <td align="center" style="padding:6px 6px;border-left:1px solid #e2e8f0;">${maxTimeCell}</td>
        </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — ${escapeHtml(target.trDate)}</title>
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
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:760px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #cbd5e1;">

          <!-- BRAND HEADER -->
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
                    <span style="display:inline-block;background-color:#7c2d12;color:#fed7aa;border:1px solid #f97316;border-radius:8px;padding:4px 8px;font-size:10px;font-weight:800;white-space:nowrap;">
                      10:00 SABAH RAPORU
                    </span>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top:12px;">
                    <div class="banner-title" style="font-size:21px;font-weight:900;line-height:1.25;color:#ffffff;">
                      ${escapeHtml(title)}
                    </div>
                    <div style="font-size:12px;color:#cbd5e1;margin-top:4px;line-height:1.35;">
                      ${target.dayNum} ${escapeHtml(target.monthName)} ${target.year} ${escapeHtml(target.dayOfWeek)} • Haftalık (${escapeHtml(weekLabel)}) • 06:00 Sonrası / 09:00 Kriteri
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- BODY -->
          <tr>
            <td class="inner-pad" style="padding:16px;background-color:#f8fafc;">

              <!-- BUGÜN 09:00 SONRASI GEÇ AÇANLAR VE AÇMAYANLAR -->
              <div style="background-color:#ffffff;border:1px solid #fecaca;border-radius:14px;padding:14px;margin-bottom:12px;">
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                  <tr>
                    <td>
                      <table cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="padding-right:9px;">${iconBox('#fef2f2', '#dc2626', '🚨')}</td>
                          <td>
                            <div style="font-size:10px;font-weight:800;color:#dc2626;text-transform:uppercase;">BUGÜN GEÇ KALANLAR (&gt; 09:00)</div>
                            <div style="font-size:13px;font-weight:800;color:#0f172a;">09:00 Sonrası Kontak Açan Araçlar (${todaySummary.lateCount})</div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
                ${lateItemsHtml}
                ${unopenedHtml}
              </div>

              ${weekSummary.cityStats?.length ? `<!-- İL BAZLI ZAMANINDA BAŞLAMA -->
              <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:12px;">
                <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                  <tr>
                    <td style="padding-right:9px;">${iconBox('#ecfdf5', '#059669', '📍')}</td>
                    <td>
                      <div style="font-size:10px;font-weight:800;color:#059669;text-transform:uppercase;">İL PERFORMANSI</div>
                      <div style="font-size:13px;font-weight:800;color:#0f172a;">Bu Hafta İl Bazlı Zamanında Başlama</div>
                    </td>
                  </tr>
                </table>
                ${cityBarsHtml}
              </div>` : ''}

              <!-- HAFTALIK MATRİS TABLOSU -->
              <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:12px;">
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                  <tr>
                    <td>
                      <table cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="padding-right:9px;">${iconBox('#f1f5f9', '#0f172a', '📋')}</td>
                          <td>
                            <div style="font-size:10px;font-weight:800;color:#475569;text-transform:uppercase;">HAFTALIK TABLO (${escapeHtml(weekLabel.toUpperCase())})</div>
                            <div style="font-size:13px;font-weight:800;color:#0f172a;">Tüm Araçlar İlk Kontak Saatleri (${weeklyVehicles.length} Araç)</div>
                          </td>
                        </tr>
                      </table>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;background-color:#dc2626;color:#ffffff;font-size:10px;font-weight:800;padding:3px 7px;border-radius:6px;white-space:nowrap;">KIRMIZI: &gt;09:00</span>
                    </td>
                  </tr>
                </table>

                <div style="width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid #cbd5e1;border-radius:10px;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:11.5px;border-collapse:collapse;">
                    <thead>
                      <tr style="background-color:#0f172a;color:#ffffff;">
                        <th align="left" style="padding:8px 6px;white-space:nowrap;">İl</th>
                        <th align="left" style="padding:8px 6px;white-space:nowrap;">Birim</th>
                        <th align="left" style="padding:8px 6px;white-space:nowrap;">Araç Plaka</th>
                        <th align="left" style="padding:8px 6px;white-space:nowrap;">Araç Sürücü</th>
                        ${dayHeaderCells}
                        <th align="center" style="padding:8px 5px;border-left:1px solid #334155;white-space:nowrap;">Geç</th>
                        <th align="center" style="padding:8px 5px;border-left:1px solid #334155;white-space:nowrap;">Geç %</th>
                        <th align="center" style="padding:8px 6px;border-left:1px solid #334155;white-space:nowrap;">En Geç</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${matrixRowsHtml}
                    </tbody>
                  </table>
                </div>

                <div style="margin-top:8px;padding:8px 10px;background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;font-size:11px;color:#1e40af;">
                  📎 <strong>Excel Eki:</strong> Tüm ay (1 - ${target.dayNum} ${escapeHtml(target.monthName)}) ve kapanan geçmiş aylar ayrı sayfalar halinde (<strong>${escapeHtml(activeSheet)}</strong> vb.) ekteki Excel dosyasında yer almaktadır.
                </div>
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
  buildIgnitionReportEmailHtml,
  buildIgnitionReportEmailText,
};
