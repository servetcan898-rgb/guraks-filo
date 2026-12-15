const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const LICENSE_CLASSES = [
  'C1E', 'D1E', 'BE', 'CE', 'DE',
  'A1', 'A2', 'B1', 'C1', 'D1',
  'M', 'A', 'B', 'C', 'D', 'F', 'G'
];

function isValidTurkishTc(tc) {
  if (!/^[1-9][0-9]{10}$/.test(tc)) return false;
  const digits = tc.split('').map(Number);
  const oddSum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const evenSum = digits[1] + digits[3] + digits[5] + digits[7];
  const d10 = ((oddSum * 7) - evenSum) % 10;
  const normalizedD10 = d10 < 0 ? d10 + 10 : d10;
  if (digits[9] !== normalizedD10) return false;
  const sumFirst10 = digits.slice(0, 10).reduce((acc, d) => acc + d, 0);
  return digits[10] === (sumFirst10 % 10);
}

function normalizeDateToken(raw) {
  if (!raw) return null;
  const m = raw.match(/\b(0?[1-9]|[12][0-9]|3[01])[./,-](0?[1-9]|1[0-2])[./,-]((?:19|20)\d{2})\b/);
  if (!m) return null;
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  const yyyy = m[3];
  const iso = `${yyyy}-${mm}-${dd}`;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return {
    iso,
    formatted: `${dd}.${mm}.${yyyy}`,
    year: Number(yyyy),
    ts
  };
}

function parseTurkishDriverLicenseText(rawText) {
  const warnings = [];
  const text = String(rawText || '').replace(/\r/g, '\n');
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. T.C. Kimlik No (look near 4d. first, then checksum-valid 11-digit number)
  let tcNo = '';
  const allEleven = text.match(/\b[1-9][0-9]{10}\b/g) || [];
  const validTc = allEleven.find((num) => isValidTurkishTc(num));
  if (validTc) {
    tcNo = validTc;
  } else {
    const line4d = lines.find((l) => /(?:4d|TC|T\.C\.|KİMLİK|KIMLIK)/i.test(l));
    if (line4d) {
      const m = line4d.match(/\b([0-9]{11})\b/);
      if (m) tcNo = m[1];
    }
    if (!tcNo && allEleven.length > 0) tcNo = allEleven[0];
  }

  // 2. Dates (3. Birth, 4a. Issue, 4b. Expiry)
  let expiryDate = '';
  let expiryDateFormatted = '';
  let issueDate = '';
  let birthDate = '';

  const line4b = lines.find((l) => /(?:^|\s)4b[.\s:]/i.test(l));
  const line4a = lines.find((l) => /(?:^|\s)4a[.\s:]/i.test(l));
  const line3 = lines.find((l) => /(?:^|\s)3[.\s:]/i.test(l));

  if (line4b) {
    const parsed = normalizeDateToken(line4b);
    if (parsed) {
      expiryDate = parsed.iso;
      expiryDateFormatted = parsed.formatted;
    }
  }
  if (line4a) {
    const parsed = normalizeDateToken(line4a);
    if (parsed) issueDate = parsed.iso;
  }
  if (line3) {
    const parsed = normalizeDateToken(line3);
    if (parsed) birthDate = parsed.iso;
  }

  // Extract all dates across OCR text and infer birth < issue < expiry if explicit labels missed
  const allDates = [];
  const dateRegex = /\b(?:0?[1-9]|[12][0-9]|3[01])[./,-](?:0?[1-9]|1[0-2])[./,-](?:19|20)\d{2}\b/g;
  const dateMatches = text.match(dateRegex) || [];
  for (const dStr of dateMatches) {
    const parsed = normalizeDateToken(dStr);
    if (parsed && !allDates.some((x) => x.iso === parsed.iso)) {
      allDates.push(parsed);
    }
  }
  allDates.sort((a, b) => a.ts - b.ts);

  if (!expiryDate && allDates.length > 0) {
    const nowYear = new Date().getFullYear();
    const futureOrLatest = allDates.filter((d) => d.year >= nowYear - 1).pop() || allDates[allDates.length - 1];
    expiryDate = futureOrLatest.iso;
    expiryDateFormatted = futureOrLatest.formatted;
  }
  if (!birthDate && allDates.length >= 2) {
    const earliest = allDates[0];
    if (earliest.year <= new Date().getFullYear() - 16) birthDate = earliest.iso;
  }
  if (!issueDate && allDates.length >= 3) {
    const mid = allDates.find((d) => d.iso !== birthDate && d.iso !== expiryDate);
    if (mid) issueDate = mid.iso;
  }

  // 3. Name (1. Surname, 2. Name) — OCR may misread "1." as "ı.", "l.", or "I."
  let surname = '';
  let givenName = '';
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const m1 = l.match(/(?:^|\s)[1lIı][.\s:]+([A-ZÇĞİÖŞÜ\s]{2,})$/);
    if (m1 && !/(TÜRKİYE|SÜRÜCÜ|BELGESİ|DRIVING)/i.test(m1[1])) {
      surname = m1[1].trim();
    }
    const m2 = l.match(/(?:^|\s)2[.\s:]+([A-ZÇĞİÖŞÜ\s]{2,})$/);
    if (m2 && !/(TÜRKİYE|SÜRÜCÜ|BELGESİ|DRIVING)/i.test(m2[1])) {
      givenName = m2[1].trim();
    }
  }
  const fullName = [givenName, surname].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  // 4. License Class (9. Sınıf or trailing classes line)
  const foundClasses = new Set();
  const classCandidates = lines.filter((l) =>
    /(?:^|\s)(?:9|12)[.\s:]|SINIF|CLASS/i.test(l) ||
    /^(?:[A-Z][12E]?)(?:[\s,/]+(?:[A-Z][12E]?))*$/.test(l.trim())
  );
  for (const cl of classCandidates) {
    const cleaned = cl.replace(/^\s*(?:9|12)[.\s:]*/, ' ').toUpperCase();
    for (const code of LICENSE_CLASSES) {
      const re = new RegExp(`(?:^|[\\s,;/])${code}(?:$|[\\s,;/])`);
      if (re.test(cleaned)) foundClasses.add(code);
    }
  }
  // Common fallback: B often appears near the bottom or next to 9.
  if (foundClasses.size === 0) {
    const m9 = text.match(/(?:^|\n|\s)9[.\s:]+([A-Z0-9,\s/]{1,18})/i);
    if (m9) {
      for (const code of LICENSE_CLASSES) {
        if (new RegExp(`\\b${code}\\b`).test(m9[1].toUpperCase())) foundClasses.add(code);
      }
    }
  }
  const licenseClass = Array.from(foundClasses).join(', ');

  // 5. Document No (5.)
  let licenseNo = '';
  const line5 = lines.find((l) => /(?:^|\s)5[.\s:]+[A-Z0-9]{5,12}/i.test(l));
  if (line5) {
    const m5 = line5.match(/5[.\s:]+([A-Z0-9]{5,12})/i);
    if (m5) licenseNo = m5[1].toUpperCase();
  }

  if (!expiryDate) warnings.push('Ehliyet geçerlilik tarihi net okunamadı; lütfen kontrol edin.');
  if (!licenseClass) warnings.push('Ehliyet sınıfı net okunamadı; lütfen seçin.');

  return {
    fullName,
    tcNo,
    licenseClass,
    expiryDate,
    expiryDateFormatted,
    issueDate,
    birthDate,
    licenseNo,
    warnings
  };
}

function runWindowsOcr(absFilePath) {
  return new Promise((resolve, reject) => {
    const escaped = absFilePath.replace(/'/g, "''");
    const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($WinRtTask, $ResultType) {
  $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
  $netTask.GetAwaiter().GetResult()
}

$fs = [System.IO.File]::OpenRead('${escaped}')
try {
  $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($fs)
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

  $lang = [Windows.Globalization.Language]::new('tr')
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
  if (-not $engine) {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  }
  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  $result.Lines | ForEach-Object { $_.Text }
} finally {
  $fs.Close()
}
`;
    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { timeout: 15000, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(stderr || err.message));
        resolve(stdout || '');
      }
    );
  });
}

function runTesseractCli(absFilePath) {
  return new Promise((resolve, reject) => {
    execFile(
      'tesseract',
      [absFilePath, 'stdout', '-l', 'tur+eng', '--psm', '6'],
      { timeout: 15000, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(stderr || err.message));
        resolve(stdout || '');
      }
    );
  });
}

async function runGeminiVisionIfConfigured(absFilePath) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const buf = fs.readFileSync(absFilePath);
  const ext = path.extname(absFilePath).toLowerCase();
  const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt = [
    'Bu bir Türk Sürücü Belgesi (Ehliyet) fotoğrafıdır.',
    'Yalnızca fotoğrafta net okunan alanları JSON olarak döndür, tahminde bulunma.',
    'Alanlar: fullName (Ad Soyad), tcNo (11 haneli T.C.), licenseClass (ör. B, BE, C), expiryDate (YYYY-MM-DD, 4b geçerlilik tarihi), issueDate (YYYY-MM-DD, 4a), licenseNo (5. belge no).'
  ].join(' ');
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: buf.toString('base64') } }
        ]
      }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 }
    })
  });
  if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
  const data = await resp.json();
  const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(txt);
  const expiryFormatted = parsed.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.expiryDate)
    ? parsed.expiryDate.split('-').reverse().join('.')
    : '';
  return {
    engine: 'gemini-vision',
    rawText: txt,
    fields: {
      fullName: parsed.fullName || '',
      tcNo: parsed.tcNo || '',
      licenseClass: parsed.licenseClass || '',
      expiryDate: parsed.expiryDate || '',
      expiryDateFormatted: expiryFormatted,
      issueDate: parsed.issueDate || '',
      birthDate: '',
      licenseNo: parsed.licenseNo || '',
      warnings: []
    }
  };
}

async function extractDriverLicenseInfo(absFilePath) {
  if (!absFilePath || !fs.existsSync(absFilePath)) {
    throw new Error('Ehliyet görseli bulunamadı.');
  }

  // 1. Optional Gemini Vision (cross-platform if env key set)
  if (process.env.GEMINI_API_KEY) {
    try {
      const geminiRes = await runGeminiVisionIfConfigured(absFilePath);
      if (geminiRes) return geminiRes;
    } catch {
      // fall through to local OCR
    }
  }

  // 2. Native Windows OCR (fast, accurate TR support on Windows)
  if (process.platform === 'win32') {
    try {
      const rawText = await runWindowsOcr(absFilePath);
      return {
        engine: 'windows-ocr',
        rawText,
        fields: parseTurkishDriverLicenseText(rawText)
      };
    } catch {
      // fall through
    }
  }

  // 3. Tesseract CLI fallback (e.g. Linux / Docker)
  try {
    const rawText = await runTesseractCli(absFilePath);
    return {
      engine: 'tesseract-cli',
      rawText,
      fields: parseTurkishDriverLicenseText(rawText)
    };
  } catch {
    return {
      engine: 'none',
      rawText: '',
      fields: {
        fullName: '',
        tcNo: '',
        licenseClass: '',
        expiryDate: '',
        expiryDateFormatted: '',
        issueDate: '',
        birthDate: '',
        licenseNo: '',
        warnings: ['Sunucuda otomatik OCR motoru bulunamadı; ehliyet bilgileri görsele bakılarak elle doğrulanabilir.']
      }
    };
  }
}

module.exports = {
  extractDriverLicenseInfo,
  parseTurkishDriverLicenseText,
  isValidTurkishTc
};
