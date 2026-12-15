export interface ChecklistItemDef {
  id: string;
  label: string;
  okOption: string;
  issueOption: string;
}

export interface ChecklistSectionDef {
  code: 'B' | 'C' | 'D' | 'E';
  title: string;
  items: ChecklistItemDef[];
}

export const CHECKLIST_SECTIONS: ChecklistSectionDef[] = [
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

export interface PhotoSlotDef {
  id: number;
  label: string;
  multi?: boolean;
  optionalIfUndamaged?: boolean;
  vehicleGalleryCover?: boolean;
}

export interface PhotoSectionDef {
  code: 'A' | 'B' | 'C';
  title: string;
  slots: PhotoSlotDef[];
}

export const PHOTO_CHECKLIST_SECTIONS: PhotoSectionDef[] = [
  {
    code: 'A',
    title: 'A. Dış Gövde & Hassas Noktalar',
    slots: [
      { id: 1, label: 'Tam Ön Cephe', multi: true, vehicleGalleryCover: true },
      { id: 2, label: 'Ön Sağ Çapraz (45°)', multi: true, vehicleGalleryCover: true },
      { id: 3, label: 'Tam Sağ Yan Profil', multi: true, vehicleGalleryCover: true },
      { id: 4, label: 'Arka Sağ Çapraz (45°)', multi: true },
      { id: 5, label: 'Tam Arka Cephe', multi: true, vehicleGalleryCover: true },
      { id: 6, label: 'Arka Sol Çapraz (45°)', multi: true },
      { id: 7, label: 'Tam Sol Yan Profil', multi: true, vehicleGalleryCover: true },
      { id: 8, label: 'Ön Sol Çapraz (45°)', multi: true },
      { id: 9, label: 'Tavan Sacı (Dolu/Sürtme)', multi: true },
      { id: 10, label: 'Ön Cam & HGS Etiketi', multi: true },
      { id: 11, label: 'Arka & Yan Camlar', multi: true },
      { id: 12, label: 'Sağ & Sol Yan Aynalar', multi: true },
    ],
  },
  {
    code: 'B',
    title: 'B. Alt Kısımlar, Lastik & İç Kabin',
    slots: [
      { id: 13, label: 'Ön Tampon Altı & Marşpiyeller', multi: true },
      { id: 14, label: '4 Lastik Diş & Jant (Ayrı Ayrı)', multi: true },
      { id: 15, label: 'Yakıt Depo Kapağı & İçi', multi: true },
      { id: 16, label: 'Gösterge Paneli (Motor Çalışırken)', multi: true, vehicleGalleryCover: true },
      { id: 17, label: 'Orta Konsol, Multimedya & Vites', multi: true },
      { id: 18, label: 'Direksiyon Simidi & Tuşlar', multi: true },
      { id: 19, label: 'Ön Koltuklar (Sürücü & Yolcu)', multi: true },
      { id: 20, label: 'Arka Koltuklar & Kemerler', multi: true },
      { id: 21, label: 'Tavan Döşemesi & Güneşlikler', multi: true },
      { id: 22, label: '4 Kapı İç Döşemesi (Ayrı Ayrı)', multi: true },
      { id: 23, label: 'Taban Halısı & Paspaslar', multi: true },
    ],
  },
  {
    code: 'C',
    title: 'C. Bagaj, Motor, Evrak & Hasar',
    slots: [
      { id: 24, label: 'Bagaj / Yük Bölümü İçi', multi: true },
      { id: 25, label: 'Stepne Havuzu & Trafik Seti', multi: true },
      { id: 26, label: 'Motor Kaputu Altı (Genel)', multi: true },
      { id: 27, label: 'Ruhsat, Poliçe & Anahtarlar', multi: true },
      { id: 28, label: 'Mevcut Her Hasar (Uzak + Yakın)', multi: true, optionalIfUndamaged: true },
    ],
  },
];

export const ALL_PHOTO_SLOTS: PhotoSlotDef[] = PHOTO_CHECKLIST_SECTIONS.flatMap((s) => s.slots);

export const TIRE_POSITIONS = [
  { key: 'sagOn', label: 'Sağ Ön' },
  { key: 'solOn', label: 'Sol Ön' },
  { key: 'sagArka', label: 'Sağ Arka' },
  { key: 'solArka', label: 'Sol Arka' },
] as const;

export const TIRE_SEASONS = ['Yaz', 'Kış', '4M'] as const;
export const TIRE_STATES = ['İyi', 'Orta', 'Değişmeli'] as const;
export const RIM_STATES = ['Sağlam', 'Çizik'] as const;

export const OPERATION_TYPES = ['Teslim', 'Devir', 'İade'] as const;
export const FUEL_LEVELS = ['Boş', '1/4', '1/2', '3/4', 'Full'] as const;
export const GPS_STATUS_OPTIONS = ['Aktif', 'Pasif / Arızalı'] as const;

export const TAAHHUT_TEXT =
  "TAAHHÜT: Teslim alan personel; aracı yukarıda belirtilen kilometre, yakıt seviyesi, evrak ve donanım durumuyla eksiksiz teslim aldığını, kullanım süresince Karayolları Trafik Kanunu'na uyacağını, kendi kusurundan kaynaklanan trafik cezaları ile tutanakta yer almayan sonradan oluşmuş hasarlardan sorumlu olacağını ve olası bir kaza anında olay yerini terk etmeden tutanak/polis raporu tutup şirket yetkilisine bilgi vereceğini kabul eder.";

export type ChecklistMap = Record<string, string>;
export type ChecklistNotesMap = Record<string, string>;

export type TireDetailsMap = Record<
  'sagOn' | 'solOn' | 'sagArka' | 'solArka',
  { tire: 'İyi' | 'Orta' | 'Değişmeli'; rim: 'Sağlam' | 'Çizik' }
>;

export interface CapturedPhotoEntry {
  url: string;
  capturedAt: string;
  slotTitle: string;
}

export interface ExtraPhotoEntry {
  id: string;
  label: string;
  url: string;
  capturedAt: string;
}

export type PhotoChecklistMap = Record<string, CapturedPhotoEntry[]>;

export function createDefaultChecklist(): ChecklistMap {
  const map: ChecklistMap = {};
  for (const sec of CHECKLIST_SECTIONS) {
    for (const item of sec.items) {
      map[item.id] = item.okOption;
    }
  }
  return map;
}

export function createDefaultTireDetails(): TireDetailsMap {
  return {
    sagOn: { tire: 'İyi', rim: 'Sağlam' },
    solOn: { tire: 'İyi', rim: 'Sağlam' },
    sagArka: { tire: 'İyi', rim: 'Sağlam' },
    solArka: { tire: 'İyi', rim: 'Sağlam' },
  };
}

export function formatTrDateTime(dateInput: Date | string | number = new Date()): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatTrDateOnly(dateInput: Date | string | number | null | undefined): string {
  if (!dateInput) return '-';
  const str = String(dateInput).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-');
    return `${d}.${m}.${y}`;
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/**
 * Stamps date/time + plate + photo slot + red Zimmet date notice onto a captured vehicle
 * photo client-side using HTML5 Canvas + object URLs to avoid mobile memory spikes.
 */
export async function stampPhotoWithTimestamp(
  file: File,
  plate: string,
  slotId: number,
  slotLabel: string,
  assignmentDateInput?: string | Date
): Promise<{ file: File; capturedAt: string }> {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const capturedAt = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const parsedZimmetDate = assignmentDateInput ? new Date(assignmentDateInput) : now;
  const effectiveDate = Number.isNaN(parsedZimmetDate.getTime()) ? now : parsedZimmetDate;
  const zimmetDateOnly = `${pad(effectiveDate.getDate())}.${pad(effectiveDate.getMonth() + 1)}.${effectiveDate.getFullYear()}`;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ file, capturedAt });
    };
    img.onload = () => {
      try {
        const maxWidth = 1400;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ file, capturedAt });
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(objectUrl);

        const fontSize = Math.max(15, Math.round(width * 0.02));
        const subFontSize = Math.max(14, Math.round(fontSize * 0.92));
        const paddingX = Math.round(fontSize * 0.85);
        const paddingY = Math.round(fontSize * 0.55);
        const line1 = `GÜRAKS FİLO • ${(plate || 'ARAÇ').toUpperCase()} • #${slotId} ${slotLabel}`;
        const line2 = `TARİH / SAAT: ${capturedAt}`;
        const line3 = `${zimmetDateOnly} tarihli zimmette oluşturulan resimlerdir.`;

        ctx.font = `bold ${fontSize}px Arial, sans-serif`;
        const w1 = ctx.measureText(line1).width;
        const w2 = ctx.measureText(line2).width;
        ctx.font = `bold ${subFontSize}px Arial, sans-serif`;
        const w3 = ctx.measureText(line3).width;

        const maxTextW = Math.max(w1, w2, w3);
        const boxW = Math.min(width - 16, maxTextW + paddingX * 2);
        const lineStep = fontSize * 1.28;
        const boxH = lineStep * 2 + subFontSize * 1.2 + paddingY * 2;
        const boxX = width - boxW - 10;
        const boxY = height - boxH - 10;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = Math.max(2, Math.round(width * 0.002));
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';

        ctx.font = `bold ${fontSize}px Arial, sans-serif`;
        ctx.fillStyle = '#fb923c';
        ctx.fillText(line1, boxX + boxW - paddingX, boxY + paddingY, boxW - paddingX * 2);

        ctx.fillStyle = '#ffffff';
        ctx.fillText(line2, boxX + boxW - paddingX, boxY + paddingY + lineStep, boxW - paddingX * 2);

        ctx.font = `bold ${subFontSize}px Arial, sans-serif`;
        ctx.fillStyle = '#ff3b30';
        ctx.fillText(line3, boxX + boxW - paddingX, boxY + paddingY + lineStep * 2, boxW - paddingX * 2);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve({ file, capturedAt });
              return;
            }
            const cleanBase = (file.name || `foto_${slotId}`).replace(/\.[^.]+$/, '');
            const stampedFile = new File([blob], `${cleanBase}.jpg`, { type: 'image/jpeg' });
            resolve({ file: stampedFile, capturedAt });
          },
          'image/jpeg',
          0.86
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ file, capturedAt });
      }
    };
    img.src = objectUrl;
  });
}

export function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
