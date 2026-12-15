const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const CHECKLIST_SECTIONS = [
  {
    code: 'B',
    title: 'B. Resmi Evraklar & Anahtarlar',
    items: [
      { id: 'b1_ruhsat', label: 'Ruhsat (Trafik Tescil Belgesi - Aslı)', okOption: 'Var', issueOption: 'Yok' },
      { id: 'b2_trafik_sig', label: 'Zorunlu Trafik Sigortası Poliçesi (Güncel)', okOption: 'Var', issueOption: 'Yok' },
      { id: 'b3_kasko', label: 'Kasko Poliçesi / Filo Asistans Kartı', okOption: 'Var', issueOption: 'Yok' },
      { id: 'b4_muayene', label: 'TÜVTÜRK Muayene & Egzoz Emisyon Geçerliliği', okOption: 'Geçerli', issueOption: 'Bitik' },
      { id: 'b5_ana_anahtar', label: 'Ana Anahtar (Uzaktan Kumandalı)', okOption: 'Teslim', issueOption: 'Yok' },
      { id: 'b6_yedek_anahtar', label: 'Yedek Anahtar (Merkezde ise not düşünüz)', okOption: 'Araçta', issueOption: 'Merkez' },
      { id: 'b7_hgs', label: 'HGS / OGS Etiketi (Camda ve Hasarsız)', okOption: 'Var', issueOption: 'Yok' },
    ],
  },
  {
    code: 'C',
    title: 'C. Zorunlu Trafik Seti & Avadanlıklar',
    items: [
      { id: 'c1_stepne', label: 'Stepne (Yedek Lastik) / Tamir Kiti & Kompresör', okOption: 'Tam', issueOption: 'Eksik' },
      { id: 'c2_kriko', label: 'Kriko ve Bijon Anahtarı', okOption: 'Tam', issueOption: 'Eksik' },
      { id: 'c3_ceki_demiri', label: 'Çeki Demiri (Mapası)', okOption: 'Var', issueOption: 'Yok' },
      { id: 'c4_ilk_yardim', label: 'İlk Yardım Çantası (SKT Geçmemiş)', okOption: 'Tam', issueOption: 'Eksik' },
      { id: 'c5_yangin_tupu', label: 'Yangın Söndürme Tüpü (Basınç Yeşil / Güncel)', okOption: 'Tam', issueOption: 'Eksik' },
      { id: 'c6_reflektor', label: 'Reflektör (2 Adet) ve Fosforlu Yelek', okOption: 'Tam', issueOption: 'Eksik' },
      { id: 'c7_kar_zinciri', label: 'Kar Zinciri / Takoz (Mevsimsel)', okOption: 'Var', issueOption: 'Yok' },
    ],
  },
  {
    code: 'D',
    title: 'D. Mekanik, Sıvı ve Aydınlatma Kontrolleri',
    items: [
      { id: 'd1_gosterge', label: 'Gösterge Paneli (Arıza Lambası Yanmıyor)', okOption: 'Sorunsuz', issueOption: 'Arıza' },
      { id: 'd2_farlar', label: 'Farlar, Sinyaller, Fren ve Plaka Lambaları', okOption: 'Çalışıyor', issueOption: 'Arıza' },
      { id: 'd3_silecek', label: 'Ön / Arka Silecek Lastikleri ve Silecek Suyu', okOption: 'Tam', issueOption: 'Eksik' },
      { id: 'd4_klima', label: 'Klima (Soğutma) ve Kalorifer (Isıtma)', okOption: 'Çalışıyor', issueOption: 'Arıza' },
      { id: 'd5_sivilar', label: 'Motor Yağı, Antifriz ve Fren Hidroliği Seviyesi', okOption: 'Normal', issueOption: 'Eksik' },
    ],
  },
  {
    code: 'E',
    title: 'E. İç Kabin ve Donanım Kontrolleri',
    items: [
      { id: 'e1_camlar', label: 'Ön ve Arka Camlar (Çatlak / Taş İzi Yok)', okOption: 'Sağlam', issueOption: 'Hasarlı' },
      { id: 'e2_aynalar', label: 'Sağ ve Sol Yan Aynalar (Cam / Kapak / Sinyal)', okOption: 'Sağlam', issueOption: 'Hasarlı' },
      { id: 'e3_koltuklar', label: 'Koltuk Döşemeleri & Tavan (Yanık / Yırtık Yok)', okOption: 'Temiz', issueOption: 'Hasarlı' },
      { id: 'e4_paspas', label: 'Paspas Takımı ve Taban Halısı', okOption: 'Tam', issueOption: 'Eksik' },
      { id: 'e5_multimedya', label: 'Multimedya / Radyo / Çakmaklık / USB Portları', okOption: 'Çalışıyor', issueOption: 'Arıza' },
    ],
  },
];

const PHOTO_CHECKLIST_SECTIONS = [
  {
    code: 'A',
    title: 'A. Dış Gövde & Hassas Noktalar',
    slots: [
      { id: 1, label: 'Tam Ön Cephe' },
      { id: 2, label: 'Ön Sağ Çapraz (45°)' },
      { id: 3, label: 'Tam Sağ Yan Profil' },
      { id: 4, label: 'Arka Sağ Çapraz (45°)' },
      { id: 5, label: 'Tam Arka Cephe' },
      { id: 6, label: 'Arka Sol Çapraz (45°)' },
      { id: 7, label: 'Tam Sol Yan Profil' },
      { id: 8, label: 'Ön Sol Çapraz (45°)' },
      { id: 9, label: 'Tavan Sacı (Dolu/Sürtme)' },
      { id: 10, label: 'Ön Cam & HGS Etiketi' },
      { id: 11, label: 'Arka & Yan Camlar' },
      { id: 12, label: 'Sağ & Sol Yan Aynalar' },
    ],
  },
  {
    code: 'B',
    title: 'B. Alt Kısımlar, Lastik & İç Kabin',
    slots: [
      { id: 13, label: 'Ön Tampon Altı & Marşpiyeller' },
      { id: 14, label: '4 Lastik Diş & Jant (Ayrı Ayrı)' },
      { id: 15, label: 'Yakıt Depo Kapağı & İçi' },
      { id: 16, label: 'Gösterge Paneli (Motor Çalışırken)' },
      { id: 17, label: 'Orta Konsol, Multimedya & Vites' },
      { id: 18, label: 'Direksiyon Simidi & Tuşlar' },
      { id: 19, label: 'Ön Koltuklar (Sürücü & Yolcu)' },
      { id: 20, label: 'Arka Koltuklar & Kemerler' },
      { id: 21, label: 'Tavan Döşemesi & Güneşlikler' },
      { id: 22, label: '4 Kapı İç Döşemesi (Ayrı Ayrı)' },
      { id: 23, label: 'Taban Halısı & Paspaslar' },
    ],
  },
  {
    code: 'C',
    title: 'C. Bagaj, Motor, Evrak & Hasar',
    slots: [
      { id: 24, label: 'Bagaj / Yük Bölümü İçi' },
      { id: 25, label: 'Stepne Havuzu & Trafik Seti' },
      { id: 26, label: 'Motor Kaputu Altı (Genel)' },
      { id: 27, label: 'Ruhsat, Poliçe & Anahtarlar' },
      { id: 28, label: 'Mevcut Her Hasar (Uzak + Yakın)' },
    ],
  },
];

const TAAHHUT_TEXT =
  "TAAHHÜT: Teslim alan personel; aracı yukarıda belirtilen kilometre, yakıt seviyesi, evrak ve donanım durumuyla eksiksiz teslim aldığını, kullanım süresince Karayolları Trafik Kanunu'na uyacağını, kendi kusurundan kaynaklanan trafik cezaları ile tutanakta yer almayan sonradan oluşmuş hasarlardan sorumlu olacağını ve olası bir kaza anında olay yerini terk etmeden tutanak/polis raporu tutup şirket yetkilisine bilgi vereceğini kabul eder.";

function safeJson(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function fmtTrDateTime(val) {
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

function fmtTrDateOnly(val) {
  if (!val) return '-';
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${d}.${m}.${y}`;
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
}

function resolveImageBuffer(urlOrDataUri) {
  if (!urlOrDataUri) return null;
  const str = String(urlOrDataUri).trim();
  if (str.startsWith('data:image/')) {
    const idx = str.indexOf(',');
    if (idx !== -1) {
      try {
        return Buffer.from(str.slice(idx + 1), 'base64');
      } catch {
        return null;
      }
    }
  }
  if (str.startsWith('/uploads/')) {
    const uploadsRoot = path.resolve(__dirname, '..', 'uploads');
    const rel = decodeURIComponent(str.slice('/uploads/'.length)).replace(/\\/g, '/');
    const resolved = path.resolve(uploadsRoot, rel);
    if (resolved.startsWith(uploadsRoot + path.sep) && fs.existsSync(resolved)) {
      return fs.readFileSync(resolved);
    }
  }
  return null;
}

function drawVectorCheckbox(doc, x, y, size, checked, isDanger) {
  doc.save();
  doc.rect(x, y, size, size);
  if (checked) {
    doc.fillColor(isDanger ? '#dc2626' : '#0f172a').fill();
    doc
      .strokeColor('#ffffff')
      .lineWidth(1.1)
      .moveTo(x + size * 0.2, y + size * 0.52)
      .lineTo(x + size * 0.44, y + size * 0.76)
      .lineTo(x + size * 0.82, y + size * 0.26)
      .stroke();
  } else {
    doc.fillColor('#ffffff').fill().strokeColor('#94a3b8').lineWidth(0.6).stroke();
  }
  doc.restore();
}

function registerFonts(doc) {
  const regularPath = path.join(__dirname, '..', 'assets', 'fonts', 'arial.ttf');
  const boldPath = path.join(__dirname, '..', 'assets', 'fonts', 'arialbd.ttf');
  if (fs.existsSync(regularPath) && fs.existsSync(boldPath)) {
    doc.registerFont('TR-Regular', regularPath);
    doc.registerFont('TR-Bold', boldPath);
    return { regular: 'TR-Regular', bold: 'TR-Bold' };
  }
  return { regular: 'Helvetica', bold: 'Helvetica-Bold' };
}

function buildZimmetPdfBuffer(assignment) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 22 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const fonts = registerFonts(doc);
    const pageW = doc.page.width - 44; // 595.28 - 44 = 551.28
    const startX = 22;

    const plate = assignment.plate || assignment.vehicle?.plate || '-';
    const brandStr = String(assignment.vehicle?.brand || '').trim();
    const modelStr = String(assignment.vehicle?.model || '').trim();
    const showModel = modelStr && !brandStr.toLowerCase().includes(modelStr.toLowerCase()) ? modelStr : '';
    const brandModelYear = [brandStr, showModel, assignment.vehicle?.year].filter(Boolean).join(' ') || '-';

    const checklist = safeJson(assignment.checklistData, {});
    const checklistNotes = safeJson(assignment.checklistNotes, {});
    const tireDetails = safeJson(assignment.tireDetails, {
      sagOn: { tire: 'İyi', rim: 'Sağlam' },
      solOn: { tire: 'İyi', rim: 'Sağlam' },
      sagArka: { tire: 'İyi', rim: 'Sağlam' },
      solArka: { tire: 'İyi', rim: 'Sağlam' },
    });
    const damageDetails = safeJson(assignment.damageDetails, []).filter((d) => String(d || '').trim().length > 0);
    const photoMap = safeJson(assignment.photoChecklistData, {});
    const extraPhotos = safeJson(assignment.extraPhotosData, []).filter((p) => p?.url);

    // ================= PAGE 1 =================
    let y = 22;

    // Header Bar
    doc.rect(startX, y, pageW, 54).strokeColor('#1e293b').lineWidth(1).stroke();
    doc.rect(startX, y, 128, 54).fillColor('#231810').fill();
    const logoPath = path.join(__dirname, '..', 'assets', 'guraks-logo.png');
    if (fs.existsSync(logoPath)) {
      try {
        doc.image(logoPath, startX + 8, y + 11, { width: 32, height: 32 });
      } catch {
        // ignore logo issue
      }
    }
    doc.font(fonts.bold).fontSize(11).fillColor('#ffffff').text('Güraks', startX + 46, y + 14);
    doc.fillColor('#fb923c').text('Filo', startX + 86, y + 14);
    doc.font(fonts.regular).fontSize(7).fillColor('#fed7aa').text('Kurumsal Filo Yönetimi', startX + 46, y + 29);

    doc.rect(startX + 128, y, pageW - 298, 54).fillColor('#fffbeb').fill();
    doc.strokeColor('#1e293b').moveTo(startX + 128, y).lineTo(startX + 128, y + 54).stroke();
    doc.moveTo(startX + pageW - 170, y).lineTo(startX + pageW - 170, y + 54).stroke();

    doc.font(fonts.bold).fontSize(11).fillColor('#0f172a').text('ARAÇ ZİMMET VE KONTROL TUTANAĞI', startX + 132, y + 13, {
      width: pageW - 306,
      align: 'center',
    });
    doc.font(fonts.regular).fontSize(8).fillColor('#475569').text('Kurumsal Filo Araç Teslim Alma ve İade Formu', startX + 132, y + 30, {
      width: pageW - 306,
      align: 'center',
    });

    const rx = startX + pageW - 164;
    doc.font(fonts.bold).fontSize(7.5).fillColor('#0f172a').text(`Form No: ${assignment.formNo || '-'}`, rx, y + 8, { width: 160 });
    doc.text(`Tarih / Saat: ${fmtTrDateTime(assignment.startDate)}`, rx, y + 21, { width: 160 });
    doc.text(`İşlem: ${assignment.operationType || 'Teslim'}`, rx, y + 34, { width: 160 });

    y += 62;

    // Section 1 Banner
    doc.rect(startX, y, pageW, 18).fillColor('#231810').fill();
    doc.font(fonts.bold).fontSize(8.5).fillColor('#fdba74').text('1. ARAÇ, KULLANIM VE TESLİM TARAFLARI BİLGİLERİ', startX + 8, y + 5);
    y += 18;

    const s1Rows = [
      ['Araç Plakası:', plate, 'Teslim Anı KM:', `${Number(assignment.startKm || 0).toLocaleString('tr-TR')} km`],
      ['Marka / Model / Yıl:', brandModelYear, 'Yakıt Seviyesi:', assignment.fuelLevel || '-'],
      [
        'Yakıt Tanıma (TTS):',
        assignment.ttsHasTag !== false ? `Var${assignment.ttsId ? ` (ID: ${assignment.ttsId})` : ''}` : 'Yok',
        'GPS / Telematik:',
        assignment.gpsStatus || 'Aktif',
      ],
      [
        'Teslim Alan:',
        `${assignment.personnel || '-'}${assignment.personnelTitle ? ` (${assignment.personnelTitle})` : ''}`,
        'Teslim Eden:',
        `${assignment.deliverer || '-'}${assignment.delivererTitle ? ` (${assignment.delivererTitle})` : ''}`,
      ],
      [
        'Teslim Alan T.C. / Birim:',
        assignment.personnelTcUnit || '-',
        'Ehliyet Sınıf / Geçerlilik:',
        `${assignment.driverLicenseClass || '-'} | ${fmtTrDateOnly(assignment.driverLicenseExpiry)}`,
      ],
    ];

    const colW1 = [105, 170, 110, pageW - 385];
    for (let r = 0; r < s1Rows.length; r++) {
      const rowH = 19;
      let cx = startX;
      for (let c = 0; c < 4; c++) {
        const isLabel = c % 2 === 0;
        doc.rect(cx, y, colW1[c], rowH).fillColor(isLabel ? '#f1f5f9' : '#ffffff').fill().strokeColor('#94a3b8').lineWidth(0.5).stroke();
        doc.font(isLabel ? fonts.bold : fonts.regular).fontSize(7.5).fillColor('#0f172a').text(s1Rows[r][c], cx + 4, y + 5.5, {
          width: colW1[c] - 8,
          lineBreak: false,
          ellipsis: true,
        });
        cx += colW1[c];
      }
      y += rowH;
    }

    y += 8;

    // Section 2 Banner
    doc.rect(startX, y, pageW, 18).fillColor('#231810').fill();
    doc.font(fonts.bold).fontSize(8.5).fillColor('#fdba74').text('2. EVRAK, AVADANLIK VE MEKANİK KONTROL LİSTESİ', startX + 8, y + 5);
    y += 18;

    const halfW = pageW / 2;
    const renderPairGroup = (leftSec, rightSec) => {
      doc.rect(startX, y, halfW, 16).fillColor('#fef3c7').fill().strokeColor('#64748b').lineWidth(0.6).stroke();
      doc.rect(startX + halfW, y, halfW, 16).fillColor('#fef3c7').fill().strokeColor('#64748b').lineWidth(0.6).stroke();
      doc.font(fonts.bold).fontSize(7.5).fillColor('#0f172a').text(leftSec.title, startX + 5, y + 4.5, { width: halfW - 10 });
      doc.text(rightSec.title, startX + halfW + 5, y + 4.5, { width: halfW - 10 });
      y += 16;

      const maxRows = Math.max(leftSec.items.length, rightSec.items.length);
      for (let i = 0; i < maxRows; i++) {
        const li = leftSec.items[i];
        const ri = rightSec.items[i];
        const lNote = li && checklistNotes[li.id] ? String(checklistNotes[li.id]).trim() : '';
        const rNote = ri && checklistNotes[ri.id] ? String(checklistNotes[ri.id]).trim() : '';
        const rowH = lNote || rNote ? 24 : 16;

        const drawCell = (item, note, cellX) => {
          doc.rect(cellX, y, halfW, rowH).fillColor(i % 2 === 1 ? '#f8fafc' : '#ffffff').fill().strokeColor('#cbd5e1').lineWidth(0.5).stroke();
          if (!item) return;
          const val = checklist[item.id] || item.okOption;
          const isBad = val === item.issueOption;
          doc.font(fonts.regular).fontSize(6.9).fillColor('#0f172a').text(item.label, cellX + 5, y + 4.5, {
            width: halfW - 84,
            lineBreak: false,
            ellipsis: true,
          });
          drawVectorCheckbox(doc, cellX + halfW - 72, y + 4.5, 7.5, true, isBad);
          doc.font(fonts.bold).fontSize(6.9).fillColor(isBad ? '#dc2626' : '#047857').text(val, cellX + halfW - 61, y + 4.5, {
            width: 56,
            align: 'left',
            lineBreak: false,
          });
          if (note) {
            doc.font(fonts.bold).fontSize(6.4).fillColor('#dc2626').text(`Not: ${note}`, cellX + 5, y + 13.8, {
              width: halfW - 10,
              lineBreak: false,
              ellipsis: true,
            });
          }
        };

        drawCell(li, lNote, startX);
        drawCell(ri, rNote, startX + halfW);
        y += rowH;
      }
    };

    renderPairGroup(CHECKLIST_SECTIONS[0], CHECKLIST_SECTIONS[1]);
    renderPairGroup(CHECKLIST_SECTIONS[2], CHECKLIST_SECTIONS[3]);

    // ================= PAGE 2 =================
    doc.addPage();
    y = 22;

    // Section 3 Banner
    doc.rect(startX, y, pageW, 18).fillColor('#231810').fill();
    doc.font(fonts.bold).fontSize(8.5).fillColor('#fdba74').text('3. MEVCUT KAPORTA / CAM HASAR ŞEMASI (5 AÇI) VE AÇIKLAMALAR', startX + 8, y + 5);
    y += 18;

    const dmgLeftW = 290;
    const dmgRightW = pageW - dmgLeftW;
    const dmgTopY = y;
    const dmgImgBuf = resolveImageBuffer(assignment.damageImage);

    // Compute right content height dynamically
    const displayDamageLines = damageDetails.length > 0 ? damageDetails : ['Hasar veya eksik parça tespit edilmedi.'];
    const dmgBoxH = Math.max(215, 78 + displayDamageLines.length * 13 + 72);

    doc.rect(startX, dmgTopY, dmgLeftW, dmgBoxH).strokeColor('#94a3b8').lineWidth(0.6).stroke();
    doc.rect(startX + dmgLeftW, dmgTopY, dmgRightW, dmgBoxH).strokeColor('#94a3b8').lineWidth(0.6).stroke();

    if (dmgImgBuf) {
      try {
        doc.image(dmgImgBuf, startX + 6, dmgTopY + 8, { fit: [dmgLeftW - 12, dmgBoxH - 16], align: 'center', valign: 'center' });
      } catch {
        doc.font(fonts.regular).fontSize(8).fillColor('#64748b').text('5 Açılı Hasar Şeması Görseli Ekli', startX + 12, dmgTopY + 95);
      }
    } else {
      doc.font(fonts.regular).fontSize(8).fillColor('#64748b').text('Hasar işaretlemesi yapılmamıştır.', startX + 12, dmgTopY + 95, {
        width: dmgLeftW - 24,
        align: 'center',
      });
    }

    let ry = dmgTopY + 8;
    const rxCol = startX + dmgLeftW + 8;
    doc.font(fonts.bold).fontSize(8).fillColor('#0f172a').text('Tespit Edilen Hasar / Eksik Detayları:', rxCol, ry, { width: dmgRightW - 16 });
    ry += 14;
    for (let i = 0; i < displayDamageLines.length; i++) {
      doc.font(fonts.regular).fontSize(7.3).fillColor('#0f172a').text(`${i + 1}. ${displayDamageLines[i]}`, rxCol, ry, {
        width: dmgRightW - 16,
      });
      ry += 12.5;
    }

    ry = Math.max(ry + 6, dmgTopY + dmgBoxH - 76);
    doc.moveTo(startX + dmgLeftW, ry).lineTo(startX + pageW, ry).strokeColor('#cbd5e1').stroke();
    ry += 6;
    doc.font(fonts.bold).fontSize(8).fillColor('#0f172a').text(`LASTİK VE JANT DURUMU (${assignment.tireSeason || 'Yaz'})`, rxCol, ry);
    ry += 13;
    const tireLabels = [
      ['sagOn', 'Sağ Ön'],
      ['solOn', 'Sol Ön'],
      ['sagArka', 'Sağ Arka'],
      ['solArka', 'Sol Arka'],
    ];
    for (const [key, label] of tireLabels) {
      const td = tireDetails[key] || { tire: 'İyi', rim: 'Sağlam' };
      doc.font(fonts.regular).fontSize(7.2).fillColor('#0f172a').text(`• ${label}: Lastik ${td.tire} | Jant: ${td.rim}`, rxCol, ry, {
        width: dmgRightW - 16,
      });
      ry += 12;
    }

    y = dmgTopY + dmgBoxH;

    // General Notes + Equipment Notes
    const gNote = String(assignment.generalNotes || '').trim();
    const eNote = String(assignment.equipmentNotes || '').trim();
    if (gNote || eNote) {
      const noteText = [gNote ? `Genel Zimmet Notu: ${gNote}` : '', eNote ? `Avadanlık Notu: ${eNote}` : ''].filter(Boolean).join('\n');
      const noteH = doc.font(fonts.regular).fontSize(7.5).heightOfString(noteText, { width: pageW - 16 }) + 10;
      doc.rect(startX, y, pageW, noteH).fillColor('#f8fafc').fill().strokeColor('#94a3b8').lineWidth(0.5).stroke();
      doc.fillColor('#0f172a').text(noteText, startX + 8, y + 5, { width: pageW - 16 });
      y += noteH;
    }

    // Taahhüt
    const taahhutH = doc.font(fonts.regular).fontSize(7.3).heightOfString(TAAHHUT_TEXT, { width: pageW - 16 }) + 12;
    doc.rect(startX, y, pageW, taahhutH).fillColor('#fffbeb').fill().strokeColor('#94a3b8').lineWidth(0.6).stroke();
    doc.fillColor('#1e293b').text(TAAHHUT_TEXT, startX + 8, y + 6, { width: pageW - 16 });
    y += taahhutH + 8;

    // Section 4: 28 Photos
    doc.rect(startX, y, pageW, 18).fillColor('#231810').fill();
    doc.font(fonts.bold).fontSize(8.5).fillColor('#fdba74').text('4. TESLİM ANI FOTOĞRAFLAMA KONTROL LİSTESİ (Tarih/Saat Damgalı)', startX + 8, y + 5);
    y += 18;

    const pColW = pageW / 3;
    const pTopY = y;
    const pBoxH = 178;
    const totalFrames =
      Number(assignment.totalPhotoCount || 0) ||
      Object.values(photoMap).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0) + extraPhotos.length;

    for (let idx = 0; idx < PHOTO_CHECKLIST_SECTIONS.length; idx++) {
      const sec = PHOTO_CHECKLIST_SECTIONS[idx];
      const cx = startX + idx * pColW;
      doc.rect(cx, pTopY, pColW, pBoxH).fillColor('#ffffff').fill().strokeColor('#94a3b8').lineWidth(0.6).stroke();
      doc.rect(cx + 3, pTopY + 3, pColW - 6, 14).fillColor('#fef3c7').fill();
      doc.font(fonts.bold).fontSize(7).fillColor('#0f172a').text(sec.title, cx + 6, pTopY + 6, { width: pColW - 12 });

      let py = pTopY + 21;
      for (const slot of sec.slots) {
        const list = photoMap[String(slot.id)] || [];
        const has = Array.isArray(list) && list.length > 0;
        drawVectorCheckbox(doc, cx + 6, py + 0.5, 6.8, has, false);
        doc.font(has ? fonts.bold : fonts.regular).fontSize(6.6).fillColor(has ? '#0f172a' : '#64748b').text(
          `${slot.id}. ${slot.label}${has ? ` (${list.length}x)` : ''}`,
          cx + 16,
          py,
          { width: pColW - 21, lineBreak: false, ellipsis: true }
        );
        py += 11.2;
      }

      if (idx === 2) {
        py += 6;
        if (extraPhotos.length > 0) {
          doc.font(fonts.bold).fontSize(6.8).fillColor('#047857').text(`Farklı / Ek Açılar: ${extraPhotos.length} Kare`, cx + 5, py, { width: pColW - 10 });
          py += 11;
        }
        doc.font(fonts.bold).fontSize(6.8).fillColor('#334155').text('Arşiv Klasörü:', cx + 5, py, { width: pColW - 10 });
        py += 9;
        doc.font(fonts.regular).fontSize(6.3).fillColor('#0f172a').text(assignment.photoArchiveFolder || '-', cx + 5, py, { width: pColW - 10 });
        py += 18;
        doc.font(fonts.bold).fontSize(7.5).fillColor('#ea580c').text(`Toplam Çekilen Kare: ${totalFrames} Adet`, cx + 5, py, { width: pColW - 10 });
      }
    }
    y = pTopY + pBoxH + 8;

    // Signatures Table
    const sigColW = pageW / 2;
    doc.rect(startX, y, sigColW, 17).fillColor('#231810').fill();
    doc.rect(startX + sigColW, y, sigColW, 17).fillColor('#231810').fill();
    doc.font(fonts.bold).fontSize(8).fillColor('#fdba74').text('TESLİM EDEN (Yetkili / Filo Sorumlusu)', startX + 8, y + 4.5);
    doc.text('TESLİM ALAN (Personel / Sürücü)', startX + sigColW + 8, y + 4.5);
    y += 17;

    const sigH = 86;
    doc.rect(startX, y, sigColW, sigH).strokeColor('#94a3b8').lineWidth(0.6).stroke();
    doc.rect(startX + sigColW, y, sigColW, sigH).strokeColor('#94a3b8').lineWidth(0.6).stroke();

    const drawSigSide = (bx, name, title, signedAt, sigUrl) => {
      doc.font(fonts.bold).fontSize(7.5).fillColor('#0f172a').text(`Ad Soyad : ${name || '-'}`, bx + 8, y + 6, { width: sigColW - 16 });
      doc.font(fonts.regular).fontSize(7.3).text(`Unvan    : ${title || '-'}`, bx + 8, y + 17, { width: sigColW - 16 });
      doc.text(`Tarih    : ${fmtTrDateTime(signedAt)}`, bx + 8, y + 28, { width: sigColW - 16 });
      const sigBuf = resolveImageBuffer(sigUrl);
      if (sigBuf) {
        try {
          doc.image(sigBuf, bx + 55, y + 38, { fit: [140, 42] });
        } catch {
          // ignore
        }
      }
    };

    drawSigSide(
      startX,
      assignment.deliverer,
      assignment.delivererTitle || 'Filo Sorumlusu',
      assignment.delivererSignedAt || assignment.startDate,
      assignment.delivererSignature
    );
    drawSigSide(
      startX + sigColW,
      assignment.personnel,
      assignment.personnelTitle || 'Araç Sürücüsü',
      assignment.receiverSignedAt || assignment.startDate,
      assignment.receiverSignature
    );

    doc.end();
  });
}

module.exports = { buildZimmetPdfBuffer };
