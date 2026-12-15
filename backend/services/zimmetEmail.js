function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDateTime(val) {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function safeJson(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function buildZimmetEmailText(assignment) {
  const plate = assignment.plate || assignment.vehicle?.plate || '-';
  const dateStr = fmtDateTime(assignment.startDate);
  const op = assignment.operationType || 'Teslim';
  const checklistNotes = safeJson(assignment.checklistNotes, {});
  const noteCount = Object.values(checklistNotes).filter((v) => String(v || '').trim()).length;
  const generalNotes = String(assignment.generalNotes || '').trim();

  const lines = [
    `GÜRAKS FİLO YÖNETİM SİSTEMİ - ARAÇ ZİMMET BİLDİRİMİ (${assignment.formNo || ''})`,
    '',
    `Sayın ${assignment.personnel || 'Personel'},`,
    '',
    `Tarafınıza ${dateStr} tarihinde ${plate} plakalı araç ${assignment.deliverer || 'Yetkili'} tarafından dijital zimmet tutanağı ile ${op.toLowerCase()} edilmiştir.`,
    'İmzalı Araç Zimmet ve Kontrol Tutanağı çıktısına ekteki PDF dosyasından ulaşabilirsiniz.',
    '',
    `Form No: ${assignment.formNo || '-'}`,
    `İşlem Türü: ${op}`,
    `Araç Plakası: ${plate}`,
    `Teslim Anı KM: ${Number(assignment.startKm || 0).toLocaleString('tr-TR')} km`,
    `Yakıt Seviyesi: ${assignment.fuelLevel || '-'}`,
    `Teslim Eden: ${assignment.deliverer || '-'}`,
    `Fotoğraf Sayısı: ${assignment.totalPhotoCount || 0} Kare`,
    ...(noteCount > 0 ? [`Kontrol Listesi Notu Sayısı: ${noteCount} adet`] : []),
    ...(generalNotes ? [`Genel Zimmet Notu: ${generalNotes}`] : []),
    '',
    'Bu e-posta Güraks Filo Yönetim Sistemi tarafından otomatik olarak gönderilmiştir.',
  ];
  return lines.join('\n');
}

function buildZimmetEmailHtml(assignment, options = {}) {
  const plate = assignment.plate || assignment.vehicle?.plate || '-';
  const brandStr = String(assignment.vehicle?.brand || '').trim();
  const modelStr = String(assignment.vehicle?.model || '').trim();
  const showModel = modelStr && !brandStr.toLowerCase().includes(modelStr.toLowerCase()) ? modelStr : '';
  const brandModelYear = [brandStr, showModel, assignment.vehicle?.year].filter(Boolean).join(' ') || '-';

  const dateStr = fmtDateTime(assignment.startDate);
  const op = assignment.operationType || 'Teslim';
  const formNo = assignment.formNo || '-';
  const kmStr = `${Number(assignment.startKm || 0).toLocaleString('tr-TR')} km`;
  const photoCount = Number(assignment.totalPhotoCount || 0);
  const checklistNotes = safeJson(assignment.checklistNotes, {});
  const noteEntries = Object.entries(checklistNotes).filter(([, v]) => String(v || '').trim().length > 0);
  const damageDetails = safeJson(assignment.damageDetails, []).filter((d) => String(d || '').trim().length > 0);
  const generalNotes = String(assignment.generalNotes || '').trim();

  const logoUrl = String(options.logoUrl || '').trim();
  const logoHtml = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="Güraks Filo" width="42" height="42" style="display:block;width:42px;height:42px;border-radius:10px;border:0;" />`
    : `<div style="width:42px;height:42px;line-height:42px;text-align:center;border-radius:10px;background-color:#f97316;color:#ffffff;font-weight:900;font-size:15px;">GF</div>`;

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Araç Zimmet Bilgilendirmesi - ${escapeHtml(plate)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;padding:20px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 6px 20px rgba(15,23,42,0.06);">
          <!-- Header -->
          <tr>
            <td style="background-color:#231810;padding:18px 22px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td width="52" valign="middle">${logoHtml}</td>
                  <td valign="middle" style="padding-left:6px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:0.6px;color:#fb923c;text-transform:uppercase;">
                      GÜRAKS FİLO YÖNETİM SİSTEMLERİ
                    </div>
                    <div style="font-size:18px;font-weight:800;color:#ffffff;margin-top:2px;">
                      Araç Zimmet ve Kontrol Tutanağı
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 10px;border-radius:999px;background-color:#16a34a;color:#ffffff;font-size:10px;font-weight:800;letter-spacing:0.4px;white-space:nowrap;">
                      ${escapeHtml(formNo)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Formal Intro Text -->
          <tr>
            <td style="padding:22px 22px 14px 22px;">
              <p style="margin:0 0 10px 0;font-size:15px;font-weight:700;color:#0f172a;">
                Sayın ${escapeHtml(assignment.personnel || 'Personel')},
              </p>
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#334155;">
                Tarafınıza <strong>${escapeHtml(dateStr)}</strong> tarihinde
                <span style="display:inline-block;background-color:#fff7ed;border:1px solid #fdba74;color:#c2410c;font-weight:800;padding:1px 7px;border-radius:6px;">${escapeHtml(plate)}</span>
                (${escapeHtml(brandModelYear)}) plakalı araç,
                <strong>${escapeHtml(assignment.deliverer || 'Yetkili')}</strong> tarafından dijital zimmet tutanağı ile
                <strong>${escapeHtml(op)}</strong> edilmiştir.
              </p>
              <p style="margin:0;font-size:13.5px;line-height:1.55;color:#475569;background-color:#f8fafc;border-left:4px solid #f97316;padding:10px 12px;border-radius:6px;">
                İmzalı ve damgalı <strong>Araç Zimmet ve Kontrol Tutanağı</strong> çıktısına <strong>ekteki PDF dosyasından</strong> ulaşabilirsiniz.
              </p>
            </td>
          </tr>

          <!-- Key Summary Grid -->
          <tr>
            <td style="padding:6px 22px 16px 22px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;border-collapse:separate;">
                <tr>
                  <td width="50%" style="padding:11px 14px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Form No &amp; İşlem</div>
                    <div style="font-size:14px;font-weight:800;color:#0f172a;margin-top:2px;">${escapeHtml(formNo)} • ${escapeHtml(op)}</div>
                  </td>
                  <td width="50%" style="padding:11px 14px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Teslim Tarihi / Saat</div>
                    <div style="font-size:14px;font-weight:800;color:#0f172a;margin-top:2px;">${escapeHtml(dateStr)}</div>
                  </td>
                </tr>
                <tr>
                  <td width="50%" style="padding:11px 14px;background-color:#ffffff;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Kilometre &amp; Yakıt</div>
                    <div style="font-size:14px;font-weight:800;color:#0f172a;margin-top:2px;">${escapeHtml(kmStr)} • ${escapeHtml(assignment.fuelLevel || '-')}</div>
                  </td>
                  <td width="50%" style="padding:11px 14px;background-color:#ffffff;border-bottom:1px solid #e2e8f0;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Fotoğraf Arşivi</div>
                    <div style="font-size:14px;font-weight:800;color:#ea580c;margin-top:2px;">${photoCount} Damgalı Kare</div>
                  </td>
                </tr>
                <tr>
                  <td width="50%" style="padding:11px 14px;background-color:#f8fafc;border-right:1px solid #e2e8f0;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Teslim Alan Personel</div>
                    <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:2px;">${escapeHtml(assignment.personnel || '-')}</div>
                  </td>
                  <td width="50%" style="padding:11px 14px;background-color:#f8fafc;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Teslim Eden Yetkili</div>
                    <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:2px;">${escapeHtml(assignment.deliverer || '-')}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          ${
            noteEntries.length > 0 || damageDetails.length > 0 || generalNotes
              ? `<tr>
                  <td style="padding:0 22px 18px 22px;">
                    <div style="background-color:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:12px 14px;">
                      <div style="font-size:11px;font-weight:800;color:#b91c1c;text-transform:uppercase;margin-bottom:6px;">
                        Tespit Edilen Notlar &amp; Hasar / Eksik Bildirimleri
                      </div>
                      ${
                        noteEntries.length > 0
                          ? `<div style="font-size:12px;color:#7f1d1d;margin-bottom:4px;"><strong>Kontrol Notları:</strong> ${noteEntries.map(([, v]) => escapeHtml(v)).join(' • ')}</div>`
                          : ''
                      }
                      ${
                        damageDetails.length > 0
                          ? `<div style="font-size:12px;color:#7f1d1d;margin-bottom:4px;"><strong>Hasar Detayı (${damageDetails.length}):</strong> ${damageDetails.slice(0, 5).map((d) => escapeHtml(d)).join(' • ')}${damageDetails.length > 5 ? ' ...' : ''}</div>`
                          : ''
                      }
                      ${
                        generalNotes
                          ? `<div style="font-size:12px;color:#334155;"><strong>Genel Not:</strong> ${escapeHtml(generalNotes)}</div>`
                          : ''
                      }
                    </div>
                  </td>
                </tr>`
              : ''
          }

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 22px;text-align:center;">
              <div style="font-size:11px;font-weight:600;color:#64748b;">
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
  buildZimmetEmailText,
  buildZimmetEmailHtml,
};
