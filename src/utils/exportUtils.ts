const formatExcelCell = (cell: unknown): string => {
  if (cell === null || cell === undefined) return '';

  let raw = '';
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell)) return '';
    raw = Number.isInteger(cell)
      ? String(cell)
      : String(Number(cell.toFixed(4))).replace('.', ',');
  } else if (cell instanceof Date) {
    raw = Number.isNaN(cell.getTime()) ? '' : cell.toLocaleString('tr-TR');
  } else {
    raw = String(cell).replace(/\r\n|\r|\n/g, ' ').trim();
  }

  const escaped = raw.replace(/"/g, '""');
  if (escaped.includes(';') || escaped.includes('"')) {
    return `"${escaped}"`;
  }
  return escaped;
};

export const exportToExcel = (filename: string, headers: string[], data: any[][]) => {
  const BOM = '\uFEFF';
  const csvContent = [
    headers.map((h) => formatExcelCell(h)).join(';'),
    ...data.map((row) => row.map((cell) => formatExcelCell(cell)).join(';')),
  ].join('\r\n');

  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const exportArchiveZip = async (apiClient: { get: (url: string, config?: any) => Promise<any> }) => {
  const res = await apiClient.get('/export/archive', { responseType: 'blob' });
  const blob = new Blob([res.data], { type: 'application/zip' });
  const today = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Guraks_Filo_Arsiv_${today}.zip`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const TR_CHAR_MAP: Record<string, string> = {
  ğ: 'g', Ğ: 'G', ü: 'u', Ü: 'U', ş: 's', Ş: 'S',
  ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ç: 'c', Ç: 'C',
};

const sanitizeDownloadName = (name: string): string =>
  name
    .replace(/[ğĞüÜşŞıİöÖçÇ]/g, (ch) => TR_CHAR_MAP[ch] || ch)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Belge';

export const isPdfFileUrl = (url: string, fileName?: string): boolean => {
  const target = (fileName || url || '').split('?')[0].toLowerCase();
  return target.endsWith('.pdf');
};

export const isImageFileUrl = (url: string, fileName?: string): boolean => {
  const target = (fileName || url || '').split('?')[0].toLowerCase();
  return /\.(png|jpe?g|webp|gif|bmp|svg)$/.test(target);
};

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
};

const buildPdfFromImageUrl = async (imageUrl: string): Promise<Blob> => {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Görsel PDF dönüştürme için yüklenemedi.'));
    el.src = imageUrl;
  });

  const imgW = img.naturalWidth || img.width || 1;
  const imgH = img.naturalHeight || img.height || 1;
  const canvas = document.createElement('canvas');
  canvas.width = imgW;
  canvas.height = imgH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tarayıcı tuvali başlatılamadı.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, imgW, imgH);
  ctx.drawImage(img, 0, 0, imgW, imgH);

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('JPEG dönüştürme başarısız.'))),
      'image/jpeg',
      0.92
    );
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());

  // Fit inside portrait or landscape A4 with 24pt margin
  const isLandscape = imgW > imgH;
  const pageW = isLandscape ? 841.89 : 595.28;
  const pageH = isLandscape ? 595.28 : 841.89;
  const margin = 24;
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;
  const scale = Math.min(maxW / imgW, maxH / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const drawX = (pageW - drawW) / 2;
  const drawY = (pageH - drawH) / 2;

  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  let offset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    parts.push(bytes);
    offset += bytes.length;
  };
  const pushAscii = (str: string) => pushBytes(enc.encode(str));

  pushAscii('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const offsets: number[] = [];
  offsets.push(offset);
  pushAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(offset);
  pushAscii('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(offset);
  pushAscii(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets.push(offset);
  pushAscii(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushAscii('\nendstream\nendobj\n');

  const contentBytes = enc.encode(
    `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`
  );
  offsets.push(offset);
  pushAscii(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushAscii('\nendstream\nendobj\n');

  const xrefOffset = offset;
  pushAscii(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushAscii(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  pushAscii(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const pdfBytes = new Uint8Array(offset);
  let pos = 0;
  for (const chunk of parts) {
    pdfBytes.set(chunk, pos);
    pos += chunk.length;
  }
  return new Blob([pdfBytes], { type: 'application/pdf' });
};

const getTodayStamp = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());

const resolveStructuredBaseName = (fileUrl: string, fallbackBaseName: string): string => {
  if (fileUrl && !fileUrl.startsWith('blob:') && !fileUrl.startsWith('data:')) {
    const pathPart = decodeURIComponent(fileUrl.split('?')[0]);
    const lastSeg = pathPart.split('/').pop() || '';
    const dotIdx = lastSeg.lastIndexOf('.');
    const rawStem = dotIdx > 0 ? lastSeg.slice(0, dotIdx) : lastSeg;
    if (/^[a-zA-Z0-9_-]+_\d{4}-\d{2}-\d{2}(?:_\d+)?$/.test(rawStem)) {
      return sanitizeDownloadName(rawStem);
    }
  }
  const cleanFallback = sanitizeDownloadName(fallbackBaseName).replace(/\.pdf$/i, '');
  if (/_\d{4}-\d{2}-\d{2}(?:_\d+)?$/.test(cleanFallback)) {
    return cleanFallback;
  }
  return `${cleanFallback}_${getTodayStamp()}`;
};

export const rotateImageToBlob = async (
  imageUrl: string,
  rotationDeg: number,
  mimeHint?: string
): Promise<{ blob: Blob; mimeType: string }> => {
  const normalizedAngle = ((Math.round(rotationDeg / 90) * 90) % 360 + 360) % 360;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Görsel döndürme için yüklenemedi.'));
    el.src = imageUrl;
  });

  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const swapSides = normalizedAngle === 90 || normalizedAngle === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swapSides ? srcH : srcW;
  canvas.height = swapSides ? srcW : srcH;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tarayıcı tuvali başlatılamadı.');

  const isPng =
    (mimeHint || '').toLowerCase().includes('png') ||
    imageUrl.split('?')[0].toLowerCase().endsWith('.png');
  const outputMime = isPng ? 'image/png' : 'image/jpeg';

  if (!isPng) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normalizedAngle * Math.PI) / 180);
  ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Görsel dönüştürme başarısız.'))),
      outputMime,
      0.95
    );
  });

  return { blob, mimeType: outputMime };
};

export const downloadOriginalFile = async (
  fileUrl: string,
  fallbackBaseName: string,
  rotationDeg = 0
): Promise<void> => {
  const normalizedAngle = ((Math.round(rotationDeg / 90) * 90) % 360 + 360) % 360;
  if (normalizedAngle !== 0 && isImageFileUrl(fileUrl)) {
    const { blob, mimeType } = await rotateImageToBlob(fileUrl, normalizedAngle);
    const pathPart = fileUrl.split('?')[0];
    const extMatch = !fileUrl.startsWith('blob:') ? pathPart.match(/\.[a-zA-Z0-9]+$/) : null;
    const ext = extMatch ? extMatch[0].toLowerCase() : mimeType === 'image/png' ? '.png' : '.jpg';
    const safeBase = resolveStructuredBaseName(fileUrl, fallbackBaseName);
    triggerBlobDownload(blob, `${safeBase}${ext}`);
    return;
  }

  const response = await fetch(fileUrl);
  if (!response.ok) {
    throw new Error('Dosya indirilemedi.');
  }
  const blob = await response.blob();
  const pathPart = fileUrl.split('?')[0];
  const extMatch = !fileUrl.startsWith('blob:') ? pathPart.match(/\.[a-zA-Z0-9]+$/) : null;
  const mimeExt = blob.type?.split('/')[1]?.replace('jpeg', 'jpg')?.replace(/[^a-zA-Z0-9]/g, '');
  const ext = extMatch ? extMatch[0].toLowerCase() : mimeExt ? `.${mimeExt}` : '';
  const safeBase = resolveStructuredBaseName(fileUrl, fallbackBaseName);
  triggerBlobDownload(blob, `${safeBase}${ext}`);
};

export const downloadFileAsPdf = async (
  fileUrl: string,
  baseFileName: string,
  mimeHint?: string,
  rotationDeg = 0
): Promise<void> => {
  const safeBase = resolveStructuredBaseName(fileUrl, baseFileName).replace(/\.pdf$/i, '');
  const pdfFileName = `${safeBase}.pdf`;

  const response = await fetch(fileUrl);
  if (!response.ok) {
    throw new Error('Dosya indirilemedi.');
  }
  const blob = await response.blob();
  const contentType = (mimeHint || blob.type || '').toLowerCase();

  if (contentType.includes('pdf') || isPdfFileUrl(fileUrl)) {
    triggerBlobDownload(new Blob([blob], { type: 'application/pdf' }), pdfFileName);
    return;
  }

  if (contentType.startsWith('image/') || isImageFileUrl(fileUrl)) {
    let tempImgUrl = URL.createObjectURL(blob);
    try {
      const normalizedAngle = ((Math.round(rotationDeg / 90) * 90) % 360 + 360) % 360;
      if (normalizedAngle !== 0) {
        const rotated = await rotateImageToBlob(tempImgUrl, normalizedAngle, contentType);
        URL.revokeObjectURL(tempImgUrl);
        tempImgUrl = URL.createObjectURL(rotated.blob);
      }
      const pdfBlob = await buildPdfFromImageUrl(tempImgUrl);
      triggerBlobDownload(pdfBlob, pdfFileName);
    } finally {
      URL.revokeObjectURL(tempImgUrl);
    }
    return;
  }

  triggerBlobDownload(blob, safeBase);
};
