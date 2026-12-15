import React, { useState } from 'react';
import { Download, Printer, X, Camera, FolderOpen, FileBadge2, ExternalLink, Trash2 } from 'lucide-react';
import { resolveAssetUrl } from '../services/api';
import { EXTERIOR_SVG } from '../utils/VehicleTemplates';
import {
  CHECKLIST_SECTIONS,
  PHOTO_CHECKLIST_SECTIONS,
  TIRE_POSITIONS,
  TIRE_SEASONS,
  TIRE_STATES,
  RIM_STATES,
  FUEL_LEVELS,
  OPERATION_TYPES,
  GPS_STATUS_OPTIONS,
  TAAHHUT_TEXT,
  createDefaultChecklist,
  createDefaultTireDetails,
  formatTrDateTime,
  formatTrDateOnly,
  safeParseJson,
} from '../utils/zimmetForm';
import type {
  ChecklistMap,
  ChecklistNotesMap,
  TireDetailsMap,
  PhotoChecklistMap,
  CapturedPhotoEntry,
  ExtraPhotoEntry,
} from '../utils/zimmetForm';

export interface ZimmetPrintableAssignment {
  id: string;
  formNo?: string | null;
  operationType?: string | null;
  plate: string;
  vehicleBrand?: string | null;
  vehicleModel?: string | null;
  vehicleYear?: number | string | null;
  personnel: string;
  personnelTitle?: string | null;
  personnelTcUnit?: string | null;
  deliverer: string;
  delivererTitle?: string | null;
  startDate: string;
  startKm: string | number;
  endDate?: string | null;
  endKm?: string | number | null;
  status: string;
  fuelLevel: string;
  ttsHasTag?: boolean;
  ttsId?: string | null;
  gpsStatus?: string | null;
  driverLicenseUrl?: string | null;
  driverLicenseClass?: string | null;
  driverLicenseExpiry?: string | null;
  checklistData?: string | null;
  checklistNotes?: string | null;
  tireSeason?: string | null;
  tireDetails?: string | null;
  damageDetails?: string | null;
  generalNotes?: string | null;
  photoArchiveFolder?: string | null;
  photoChecklistData?: string | null;
  extraPhotosData?: string | null;
  totalPhotoCount?: number;
  exteriorNotes?: string | null;
  damageImage?: string | null;
  damageLogs?: string[] | string | null;
  interiorNotes?: string | null;
  equipmentNotes?: string | null;
  delivererSignature?: string | null;
  delivererSignedAt?: string | null;
  receiverSignature?: string | null;
  receiverSignedAt?: string | null;
}

interface Props {
  assignment: ZimmetPrintableAssignment;
  onClose?: () => void;
  onDelete?: () => void;
}

const CheckMark = ({ checked, danger }: { checked: boolean; danger?: boolean }) => (
  <span
    className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] border text-[10px] leading-none font-black mr-1 align-middle ${
      checked
        ? danger
          ? 'bg-red-600 border-red-600 text-white'
          : 'bg-slate-900 border-slate-900 text-white'
        : 'bg-white border-slate-400 text-transparent'
    }`}
  >
    ✓
  </span>
);

export const ZimmetTutanagiPrintable = ({ assignment, onClose, onDelete }: Props) => {
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxCaption, setLightboxCaption] = useState<string>('');

  const checklist: ChecklistMap = {
    ...createDefaultChecklist(),
    ...safeParseJson<ChecklistMap>(assignment.checklistData, {}),
  };
  const checklistNotes: ChecklistNotesMap = safeParseJson<ChecklistNotesMap>(assignment.checklistNotes, {});

  const tireDetails: TireDetailsMap = {
    ...createDefaultTireDetails(),
    ...safeParseJson<TireDetailsMap>(assignment.tireDetails, {} as TireDetailsMap),
  };

  const rawDamageLogs = Array.isArray(assignment.damageLogs)
    ? assignment.damageLogs
    : safeParseJson<string[]>(assignment.damageLogs as string, []);

  const parsedDamageDetails = safeParseJson<string[]>(assignment.damageDetails, []);
  const combinedDamageLines = (parsedDamageDetails.some((x) => String(x || '').trim().length > 0)
    ? parsedDamageDetails
    : rawDamageLogs
  ).filter((x) => String(x || '').trim().length > 0);

  const damageRowCount = Math.max(7, combinedDamageLines.length);
  const damageRows: string[] = Array.from({ length: damageRowCount }, (_, i) => {
    const val = combinedDamageLines[i] ? String(combinedDamageLines[i]).trim() : '';
    if (i === 0 && !val && assignment.exteriorNotes && !assignment.generalNotes) return assignment.exteriorNotes;
    return val;
  });

  const generalNotesText = String(assignment.generalNotes || '').trim();
  const equipmentNotesText = String(assignment.equipmentNotes || '').trim();

  const photoMap: PhotoChecklistMap = safeParseJson<PhotoChecklistMap>(assignment.photoChecklistData, {});
  const extraPhotos: ExtraPhotoEntry[] = safeParseJson<ExtraPhotoEntry[]>(assignment.extraPhotosData, []).filter(
    (p) => Boolean(p?.url)
  );
  const allCapturedPhotos: CapturedPhotoEntry[] = [
    ...Object.values(photoMap).flat().filter((p) => Boolean(p?.url)),
    ...extraPhotos.map((p, idx) => ({
      url: p.url,
      capturedAt: p.capturedAt,
      slotTitle: `Ek Açı #${idx + 1}: ${p.label || 'Farklı Açı'}`,
    })),
  ];
  const computedPhotoCount = assignment.totalPhotoCount || allCapturedPhotos.length;

  const opType = assignment.operationType || 'Teslim';
  const tireSeason = assignment.tireSeason || 'Yaz';
  const gpsStatus = assignment.gpsStatus || 'Aktif';
  const hasTts = assignment.ttsHasTag !== false;

  const handlePrint = () => {
    window.print();
  };

  const brandStr = String(assignment.vehicleBrand || '').trim();
  const modelStr = String(assignment.vehicleModel || '').trim();
  const showModel = modelStr && !brandStr.toLowerCase().includes(modelStr.toLowerCase()) ? modelStr : '';
  const brandModelYear = [brandStr, showModel, assignment.vehicleYear]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Top Action Bar (hidden when printing) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-card border border-border rounded-2xl p-3 sm:p-4 shadow-sm print:hidden sticky top-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-600 font-black text-xs shrink-0">
            {assignment.formNo || 'ZİMMET TUTANAĞI'}
          </div>
          <div className="truncate">
            <p className="font-bold text-sm truncate">
              {assignment.plate} — {assignment.personnel}
            </p>
            <p className="text-[11px] text-foreground/60">
              {formatTrDateTime(assignment.startDate)} • {computedPhotoCount} Damgalı Fotoğraf
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
          >
            <Printer className="w-4 h-4" /> PDF Kaydet / Yazdır
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 hover:bg-red-500 hover:text-white text-xs sm:text-sm font-bold transition-colors"
            >
              <Trash2 className="w-4 h-4" /> Sil
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-background border border-border hover:bg-accent text-xs sm:text-sm font-bold transition-colors"
            >
              <X className="w-4 h-4" /> Kapat
            </button>
          )}
        </div>
      </div>

      {/* Printable 2-Page Document Sheet */}
      <div
        id="zimmet-printable-sheet"
        className="text-slate-900 bg-white print:bg-white rounded-2xl print:rounded-none shadow-lg print:shadow-none border border-slate-300 print:border-none overflow-hidden max-w-[920px] mx-auto w-full text-[11px] leading-snug"
      >
        {/* ==================== PAGE 1 ==================== */}
        <div className="p-4 sm:p-6 print:p-3 print:break-after-page">
          {/* TABLE 1: HEADER */}
          <table className="w-full border-collapse border border-slate-800 mb-3 block md:table print:table">
            <tbody className="block md:table-row-group print:table-row-group">
              <tr className="block md:table-row print:table-row">
                <td className="block md:table-cell print:table-cell border border-slate-800 bg-[#231810] text-white px-3 py-2 w-full md:w-[22%] print:w-[22%] align-middle">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center font-black text-white text-xs shrink-0">
                      GF
                    </div>
                    <div className="leading-tight">
                      <div className="font-black text-sm tracking-tight">
                        Güraks <span className="text-orange-400">Filo</span>
                      </div>
                      <div className="text-[9px] text-orange-200/80 uppercase font-semibold">Kurumsal Yönetim</div>
                    </div>
                  </div>
                </td>
                <td className="block md:table-cell print:table-cell border border-slate-800 px-3 py-2 text-center align-middle bg-amber-50/40 w-full md:w-auto print:w-auto">
                  <div className="font-black text-sm sm:text-base tracking-tight text-slate-900">
                    ARAÇ ZİMMET VE KONTROL TUTANAĞI
                  </div>
                  <div className="text-[11px] font-bold text-slate-600 mt-0.5">
                    Kurumsal Filo Araç Teslim Alma ve İade Formu
                  </div>
                </td>
                <td className="block md:table-cell print:table-cell border border-slate-800 px-2.5 py-2 w-full md:w-[31%] print:w-[31%] align-middle text-[10px] space-y-1 bg-white">
                  <div>
                    <span className="font-bold text-slate-600">Form No:</span>{' '}
                    <span className="font-black text-slate-900">{assignment.formNo || assignment.id.slice(0, 8).toUpperCase()}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-600">Tarih / Saat:</span>{' '}
                    <span className="font-bold text-slate-900">{formatTrDateTime(assignment.startDate)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-bold text-slate-600">İşlem:</span>
                    {OPERATION_TYPES.map((t) => (
                      <span key={t} className="inline-flex items-center font-bold">
                        <CheckMark checked={opType === t} />
                        {t}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* TABLE 2: SECTION 1 */}
          <table className="w-full border-collapse border border-slate-800 mb-3 block md:table print:table">
            <thead className="block md:table-header-group print:table-header-group">
              <tr className="block md:table-row print:table-row">
                <th
                  colSpan={4}
                  className="block md:table-cell print:table-cell border border-slate-800 bg-[#231810] text-orange-300 text-left px-3 py-1.5 font-black text-xs tracking-wide uppercase"
                >
                  1. ARAÇ, KULLANIM VE TESLİM TARAFLARI BİLGİLERİ
                </th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group print:table-row-group">
              <tr className="grid grid-cols-2 md:table-row print:table-row">
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold md:w-[20%] print:w-[20%]">Araç Plakası:</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-black text-sm md:w-[30%] print:w-[30%]">{assignment.plate}</td>
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold md:w-[22%] print:w-[22%]">Teslim Anı Kilometre:</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-black md:w-[28%] print:w-[28%]">
                  {Number(assignment.startKm || 0).toLocaleString('tr-TR')} km
                </td>
              </tr>
              <tr className="grid grid-cols-2 md:table-row print:table-row">
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold">Marka / Model / Yıl:</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-bold">{brandModelYear || '-'}</td>
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold">Yakıt Seviyesi:</td>
                <td className="border border-slate-400 px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-bold">
                    {FUEL_LEVELS.map((lvl) => (
                      <span key={lvl} className="inline-flex items-center">
                        <CheckMark checked={assignment.fuelLevel === lvl} />
                        {lvl}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
              <tr className="grid grid-cols-2 md:table-row print:table-row">
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold">Yakıt Tanıma (TTS/Otobil):</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-bold">
                  <span className="inline-flex items-center mr-2">
                    <CheckMark checked={hasTts} />
                    Var {hasTts && assignment.ttsId ? `(ID: ${assignment.ttsId})` : ''}
                  </span>
                  <span className="inline-flex items-center">
                    <CheckMark checked={!hasTts} danger={!hasTts} />
                    Yok
                  </span>
                </td>
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold">GPS / Telematik Durumu:</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-bold">
                  {GPS_STATUS_OPTIONS.map((opt) => (
                    <span key={opt} className="inline-flex items-center mr-2.5">
                      <CheckMark checked={gpsStatus === opt} danger={gpsStatus === opt && opt !== 'Aktif'} />
                      {opt}
                    </span>
                  ))}
                </td>
              </tr>
              <tr className="grid grid-cols-2 md:table-row print:table-row">
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold">Teslim Alan Ad Soyad:</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-bold">
                  {assignment.personnel}
                  {assignment.personnelTitle ? ` — ${assignment.personnelTitle}` : ''}
                </td>
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold">Teslim Eden Ad Soyad:</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-bold">
                  {assignment.deliverer}
                  {assignment.delivererTitle ? ` — ${assignment.delivererTitle}` : ''}
                </td>
              </tr>
              <tr className="grid grid-cols-2 md:table-row print:table-row">
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold">Teslim Alan T.C. / Birim:</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-bold">{assignment.personnelTcUnit || '-'}</td>
                <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold">Ehliyet Sınıfı / Geçerlilik:</td>
                <td className="border border-slate-400 px-2.5 py-1.5 font-bold">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span>
                      Sınıf: <span className="font-black">{assignment.driverLicenseClass || '-'}</span> &nbsp;|&nbsp; Tarih:{' '}
                      <span className="font-black">{formatTrDateOnly(assignment.driverLicenseExpiry)}</span>
                    </span>
                    {assignment.driverLicenseUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLightboxUrl(resolveAssetUrl(assignment.driverLicenseUrl!));
                          setLightboxCaption(`Sürücü Ehliyeti — ${assignment.personnel}`);
                        }}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold hover:bg-amber-200 print:hidden"
                      >
                        <FileBadge2 className="w-3 h-3" /> Görsel
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* TABLE 3: MOBILE STACKED VIEW (clean single-column on <768px) */}
          <div className="md:hidden print:hidden border border-slate-800 mb-3">
            <div className="bg-[#231810] text-orange-300 px-3 py-1.5 font-black text-xs tracking-wide uppercase">
              2. EVRAK, AVADANLIK VE MEKANİK KONTROL LİSTESİ
            </div>
            {CHECKLIST_SECTIONS.map((sec) => (
              <div key={sec.code}>
                <div className="bg-amber-50 border-y border-slate-400 px-2.5 py-1 font-black text-slate-900 text-[11px]">
                  {sec.title}
                </div>
                <div className="divide-y divide-slate-300">
                  {sec.items.map((item) => {
                    const val = checklist[item.id] || item.okOption;
                    const note = checklistNotes[item.id]?.trim();
                    return (
                      <div key={item.id} className="px-2.5 py-1.5 space-y-0.5 text-[10.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-800">{item.label}</span>
                          <div className="flex items-center gap-2 shrink-0 font-bold">
                            <span className="inline-flex items-center">
                              <CheckMark checked={val === item.okOption} />
                              {item.okOption}
                            </span>
                            <span className={`inline-flex items-center ${val === item.issueOption ? 'text-red-600' : ''}`}>
                              <CheckMark checked={val === item.issueOption} danger={val === item.issueOption} />
                              {item.issueOption}
                            </span>
                          </div>
                        </div>
                        {note && (
                          <div className="text-[10px] font-bold text-red-600 italic pl-1">Not: {note}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* TABLE 3: DESKTOP & PRINT 2x2 MATRIX */}
          <table className="hidden md:table print:table w-full border-collapse border border-slate-800 text-[10.5px]">
            <thead>
              <tr>
                <th
                  colSpan={4}
                  className="border border-slate-800 bg-[#231810] text-orange-300 text-left px-3 py-1.5 font-black text-xs tracking-wide uppercase"
                >
                  2. EVRAK, AVADANLIK VE MEKANİK KONTROL LİSTESİ (Teslim Anında Dijital Kontrol Edilmiştir)
                </th>
              </tr>
            </thead>
            <tbody>
              {/* Row Group 1: B vs C */}
              <tr className="bg-amber-50 font-black text-slate-900">
                <td className="border border-slate-500 px-2 py-1 w-[33%]">{CHECKLIST_SECTIONS[0].title}</td>
                <td className="border border-slate-500 px-2 py-1 text-center w-[17%]">Durum</td>
                <td className="border border-slate-500 px-2 py-1 w-[33%]">{CHECKLIST_SECTIONS[1].title}</td>
                <td className="border border-slate-500 px-2 py-1 text-center w-[17%]">Durum</td>
              </tr>
              {CHECKLIST_SECTIONS[0].items.map((leftItem, idx) => {
                const rightItem = CHECKLIST_SECTIONS[1].items[idx];
                const leftVal = checklist[leftItem.id] || leftItem.okOption;
                const rightVal = rightItem ? checklist[rightItem.id] || rightItem.okOption : '';
                const leftNote = checklistNotes[leftItem.id]?.trim();
                const rightNote = rightItem ? checklistNotes[rightItem.id]?.trim() : '';
                return (
                  <tr key={leftItem.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                    <td className="border border-slate-400 px-2 py-1 font-medium">
                      <div>{leftItem.label}</div>
                      {leftNote && <div className="text-[9.5px] font-bold text-red-600 italic">Not: {leftNote}</div>}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center whitespace-nowrap font-bold">
                      <span className="inline-flex items-center mr-1.5">
                        <CheckMark checked={leftVal === leftItem.okOption} />
                        {leftItem.okOption}
                      </span>
                      <span className={`inline-flex items-center ${leftVal === leftItem.issueOption ? 'text-red-600' : ''}`}>
                        <CheckMark checked={leftVal === leftItem.issueOption} danger={leftVal === leftItem.issueOption} />
                        {leftItem.issueOption}
                      </span>
                    </td>
                    <td className="border border-slate-400 px-2 py-1 font-medium">
                      <div>{rightItem?.label || ''}</div>
                      {rightNote && <div className="text-[9.5px] font-bold text-red-600 italic">Not: {rightNote}</div>}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center whitespace-nowrap font-bold">
                      {rightItem && (
                        <>
                          <span className="inline-flex items-center mr-1.5">
                            <CheckMark checked={rightVal === rightItem.okOption} />
                            {rightItem.okOption}
                          </span>
                          <span className={`inline-flex items-center ${rightVal === rightItem.issueOption ? 'text-red-600' : ''}`}>
                            <CheckMark checked={rightVal === rightItem.issueOption} danger={rightVal === rightItem.issueOption} />
                            {rightItem.issueOption}
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}

              {/* Row Group 2: D vs E */}
              <tr className="bg-amber-50 font-black text-slate-900">
                <td className="border border-slate-500 px-2 py-1">{CHECKLIST_SECTIONS[2].title}</td>
                <td className="border border-slate-500 px-2 py-1 text-center">Durum</td>
                <td className="border border-slate-500 px-2 py-1">{CHECKLIST_SECTIONS[3].title}</td>
                <td className="border border-slate-500 px-2 py-1 text-center">Durum</td>
              </tr>
              {CHECKLIST_SECTIONS[2].items.map((leftItem, idx) => {
                const rightItem = CHECKLIST_SECTIONS[3].items[idx];
                const leftVal = checklist[leftItem.id] || leftItem.okOption;
                const rightVal = rightItem ? checklist[rightItem.id] || rightItem.okOption : '';
                const leftNote = checklistNotes[leftItem.id]?.trim();
                const rightNote = rightItem ? checklistNotes[rightItem.id]?.trim() : '';
                return (
                  <tr key={leftItem.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                    <td className="border border-slate-400 px-2 py-1 font-medium">
                      <div>{leftItem.label}</div>
                      {leftNote && <div className="text-[9.5px] font-bold text-red-600 italic">Not: {leftNote}</div>}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center whitespace-nowrap font-bold">
                      <span className="inline-flex items-center mr-1.5">
                        <CheckMark checked={leftVal === leftItem.okOption} />
                        {leftItem.okOption}
                      </span>
                      <span className={`inline-flex items-center ${leftVal === leftItem.issueOption ? 'text-red-600' : ''}`}>
                        <CheckMark checked={leftVal === leftItem.issueOption} danger={leftVal === leftItem.issueOption} />
                        {leftItem.issueOption}
                      </span>
                    </td>
                    <td className="border border-slate-400 px-2 py-1 font-medium">
                      <div>{rightItem?.label || ''}</div>
                      {rightNote && <div className="text-[9.5px] font-bold text-red-600 italic">Not: {rightNote}</div>}
                    </td>
                    <td className="border border-slate-400 px-1.5 py-1 text-center whitespace-nowrap font-bold">
                      {rightItem && (
                        <>
                          <span className="inline-flex items-center mr-1.5">
                            <CheckMark checked={rightVal === rightItem.okOption} />
                            {rightItem.okOption}
                          </span>
                          <span className={`inline-flex items-center ${rightVal === rightItem.issueOption ? 'text-red-600' : ''}`}>
                            <CheckMark checked={rightVal === rightItem.issueOption} danger={rightVal === rightItem.issueOption} />
                            {rightItem.issueOption}
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Visual Page Break on Screen */}
        <div className="h-3 bg-slate-100 border-y border-slate-300 print:hidden" />

        {/* ==================== PAGE 2 ==================== */}
        <div className="p-4 sm:p-6 print:p-3">
          {/* TABLE 4: SECTION 3 DAMAGE DIAGRAM + TIRES + TAAHHÜT */}
          <table className="w-full border-collapse border border-slate-800 mb-3 block md:table print:table">
            <thead className="block md:table-header-group print:table-header-group">
              <tr className="block md:table-row print:table-row">
                <th
                  colSpan={2}
                  className="block md:table-cell print:table-cell border border-slate-800 bg-[#231810] text-orange-300 text-left px-3 py-1.5 font-black text-xs tracking-wide uppercase"
                >
                  3. MEVCUT KAPORTA / CAM HASAR ŞEMASI (5 AÇI) VE AÇIKLAMALAR
                </th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group print:table-row-group">
              <tr className="block md:table-row print:table-row">
                <td className="block md:table-cell print:table-cell border border-slate-400 p-2 w-full md:w-[56%] print:w-[56%] align-middle bg-white">
                  <img
                    src={assignment.damageImage ? resolveAssetUrl(assignment.damageImage) : EXTERIOR_SVG}
                    alt="5 Açılı Araç Hasar Şeması"
                    className="w-full h-auto max-h-[340px] object-contain mx-auto block"
                  />
                </td>
                <td className="block md:table-cell print:table-cell border border-slate-400 p-2.5 w-full md:w-[44%] print:w-[44%] align-top bg-white">
                  <div className="font-black text-slate-900 border-b border-slate-300 pb-1 mb-1.5">
                    Tespit Edilen Hasar / Eksik Detayları:
                  </div>
                  <div className="space-y-1 text-[10.5px] mb-3">
                    {damageRows.map((line, i) => (
                      <div key={i} className="border-b border-dotted border-slate-400 pb-0.5 min-h-[16px]">
                        <span className="font-bold text-slate-600 mr-1">{i + 1}.</span>
                        <span className="font-semibold text-slate-900">
                          {line || (i === 0 && damageRows.every((x) => !x) ? 'Hasar veya eksik parça tespit edilmedi.' : '')}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="font-black text-slate-900 border-t border-slate-400 pt-1.5 mb-1 flex flex-wrap items-center justify-between gap-1">
                    <span>LASTİK VE JANT DURUMU</span>
                    <span className="font-bold text-[10px] inline-flex items-center gap-1.5">
                      (
                      {TIRE_SEASONS.map((s) => (
                        <span key={s} className="inline-flex items-center">
                          <CheckMark checked={tireSeason === s} />
                          {s}
                        </span>
                      ))}
                      )
                    </span>
                  </div>
                  <div className="space-y-1 text-[10px]">
                    {TIRE_POSITIONS.map((pos) => {
                      const st = tireDetails[pos.key];
                      return (
                        <div key={pos.key} className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-200 pb-0.5">
                          <span className="font-bold w-[58px]">• {pos.label}:</span>
                          <span className="inline-flex items-center gap-1.5">
                            {TIRE_STATES.map((t) => (
                              <span key={t} className="inline-flex items-center">
                                <CheckMark checked={st.tire === t} danger={st.tire === 'Değişmeli'} />
                                {t}
                              </span>
                            ))}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="font-bold text-slate-600">Jant:</span>
                            {RIM_STATES.map((r) => (
                              <span key={r} className="inline-flex items-center">
                                <CheckMark checked={st.rim === r} danger={st.rim === 'Çizik'} />
                                {r}
                              </span>
                            ))}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </td>
              </tr>
              {(generalNotesText || equipmentNotesText) && (
                <tr className="block md:table-row print:table-row">
                  <td colSpan={2} className="block md:table-cell print:table-cell border border-slate-400 bg-slate-50 px-3 py-1.5 text-[10px] text-slate-900">
                    {generalNotesText && (
                      <div>
                        <span className="font-black">Genel Zimmet / Teslimat Notu:</span> {generalNotesText}
                      </div>
                    )}
                    {equipmentNotesText && (
                      <div className="mt-0.5">
                        <span className="font-black">Avadanlık / Yedek Anahtar Notu:</span> {equipmentNotesText}
                      </div>
                    )}
                  </td>
                </tr>
              )}
              <tr className="block md:table-row print:table-row">
                <td colSpan={2} className="block md:table-cell print:table-cell border border-slate-400 bg-amber-50/50 px-3 py-2 text-[10px] font-medium text-slate-800 leading-relaxed">
                  {TAAHHUT_TEXT}
                </td>
              </tr>
            </tbody>
          </table>

          {/* TABLE 5: SECTION 4 (28-PHOTO CHECKLIST) */}
          <table className="w-full border-collapse border border-slate-800 mb-3 text-[10px] block md:table print:table">
            <thead className="block md:table-header-group print:table-header-group">
              <tr className="block md:table-row print:table-row">
                <th
                  colSpan={3}
                  className="block md:table-cell print:table-cell border border-slate-800 bg-[#231810] text-orange-300 text-left px-3 py-1.5 font-black text-xs tracking-wide uppercase"
                >
                  4. TESLİM ANI FOTOĞRAFLAMA KONTROL LİSTESİ (Tarih/Saat Damgalı Çekilip Arşivlenmiştir)
                </th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group print:table-row-group">
              <tr className="block md:table-row print:table-row">
                {PHOTO_CHECKLIST_SECTIONS.map((sec, idx) => (
                  <td key={sec.code} className="block md:table-cell print:table-cell border border-slate-400 p-2 align-top w-full md:w-1/3 print:w-1/3 bg-white">
                    <div className="font-black text-slate-900 bg-amber-50 border border-slate-300 px-1.5 py-0.5 mb-1.5">
                      {sec.title}
                    </div>
                    <div className="space-y-0.5">
                      {sec.slots.map((slot) => {
                        const entries = photoMap[String(slot.id)] || [];
                        const captured = entries.length > 0;
                        return (
                          <div key={slot.id} className="flex items-start justify-between gap-1 leading-tight">
                            <span className={`font-semibold ${captured ? 'text-slate-900' : 'text-slate-400'}`}>
                              <CheckMark checked={captured} />
                              {slot.id}. {slot.label}
                            </span>
                            {captured && (
                              <span className="text-[9px] font-bold text-emerald-700 shrink-0">
                                {entries.length > 1 ? `(${entries.length}x)` : '✓'}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {idx === 2 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-300 space-y-1 bg-slate-50 p-1.5 rounded">
                        {extraPhotos.length > 0 && (
                          <div className="pb-1 border-b border-slate-200">
                            <div className="font-bold text-slate-800 flex items-center justify-between">
                              <span>Farklı / Ek Açılar:</span>
                              <span className="text-emerald-700 font-black">({extraPhotos.length}x)</span>
                            </div>
                            <div className="text-[9px] text-slate-600 truncate">
                              {extraPhotos.map((p) => p.label).join(', ')}
                            </div>
                          </div>
                        )}
                        <div className="font-bold text-slate-700">Fotoğraf Arşiv Klasörü / Linki:</div>
                        <div className="font-mono text-[9.5px] font-bold text-slate-900 break-all">
                          {assignment.photoArchiveFolder || `Araclar/${assignment.plate}/Zimmetler/${assignment.formNo || '-'}`}
                        </div>
                        <div className="font-bold text-slate-800 pt-0.5">
                          Toplam Çekilen Kare:{' '}
                          <span className="font-black text-orange-600">{computedPhotoCount} Adet</span>
                        </div>
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>

          {/* TABLE 6: SIGNATURES */}
          <table className="w-full border-collapse border border-slate-800 text-[10.5px] block md:table print:table">
            <thead className="hidden md:table-header-group print:table-header-group">
              <tr className="bg-[#231810] text-orange-300 font-black text-xs uppercase">
                <th className="border border-slate-800 px-3 py-1.5 text-left w-1/2">
                  TESLİM EDEN (Yetkili / Filo Sorumlusu)
                </th>
                <th className="border border-slate-800 px-3 py-1.5 text-left w-1/2">
                  TESLİM ALAN (Personel / Sürücü)
                </th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group print:table-row-group">
              <tr className="block md:table-row print:table-row">
                <td className="block md:table-cell print:table-cell border border-slate-400 px-3 py-2 align-top w-full md:w-1/2 print:w-1/2">
                  <div className="md:hidden print:hidden font-black text-xs text-orange-700 bg-amber-50 px-2 py-1 mb-1.5 rounded border border-amber-200">
                    TESLİM EDEN (Yetkili / Filo Sorumlusu)
                  </div>
                  <div className="space-y-1">
                    <div>
                      <span className="font-bold text-slate-600 inline-block w-20">Ad Soyad :</span>
                      <span className="font-black text-slate-900">{assignment.deliverer}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-600 inline-block w-20">Unvan :</span>
                      <span className="font-bold text-slate-800">{assignment.delivererTitle || 'Filo Yetkilisi'}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-600 inline-block w-20">Tarih :</span>
                      <span className="font-bold text-slate-800">
                        {formatTrDateTime(assignment.delivererSignedAt || assignment.startDate)}
                      </span>
                    </div>
                    <div className="pt-1 flex items-center gap-3">
                      <span className="font-bold text-slate-600 inline-block w-20 shrink-0">İmza :</span>
                      {assignment.delivererSignature ? (
                        <img
                          src={resolveAssetUrl(assignment.delivererSignature)}
                          alt="Teslim Eden İmza"
                          className="h-14 w-44 object-contain border border-slate-200 rounded bg-slate-50/50 p-1"
                        />
                      ) : (
                        <span className="text-slate-400 italic">İmza Yok</span>
                      )}
                    </div>
                  </div>
                </td>

                <td className="block md:table-cell print:table-cell border border-slate-400 px-3 py-2 align-top w-full md:w-1/2 print:w-1/2">
                  <div className="md:hidden print:hidden font-black text-xs text-orange-700 bg-amber-50 px-2 py-1 mb-1.5 rounded border border-amber-200">
                    TESLİM ALAN (Personel / Sürücü)
                  </div>
                  <div className="space-y-1">
                    <div>
                      <span className="font-bold text-slate-600 inline-block w-20">Ad Soyad :</span>
                      <span className="font-black text-slate-900">{assignment.personnel}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-600 inline-block w-20">Unvan :</span>
                      <span className="font-bold text-slate-800">{assignment.personnelTitle || 'Araç Sürücüsü'}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-600 inline-block w-20">Tarih :</span>
                      <span className="font-bold text-slate-800">
                        {formatTrDateTime(assignment.receiverSignedAt || assignment.startDate)}
                      </span>
                    </div>
                    <div className="pt-1 flex items-center gap-3">
                      <span className="font-bold text-slate-600 inline-block w-20 shrink-0">İmza :</span>
                      {assignment.receiverSignature ? (
                        <img
                          src={resolveAssetUrl(assignment.receiverSignature)}
                          alt="Teslim Alan İmza"
                          className="h-14 w-44 object-contain border border-slate-200 rounded bg-slate-50/50 p-1"
                        />
                      ) : (
                        <span className="text-slate-400 italic">İmza Yok</span>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Screen-Only Captured Evidence Gallery (28-Slot Thumbnails & Ehliyet) */}
      {(allCapturedPhotos.length > 0 || assignment.driverLicenseUrl) && (
        <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 max-w-[920px] mx-auto w-full print:hidden shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-extrabold text-sm sm:text-base flex items-center gap-2">
              <Camera className="w-4 h-4 text-orange-500" />
              Arşivlenen Teslim Anı Kanıt Fotoğrafları ({allCapturedPhotos.length} Kare
              {assignment.driverLicenseUrl ? ' + Ehliyet' : ''})
            </h3>
            <span className="text-xs font-mono text-foreground/60 flex items-center gap-1">
              <FolderOpen className="w-3.5 h-3.5" />
              {assignment.photoArchiveFolder || '-'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {assignment.driverLicenseUrl && (
              <button
                type="button"
                onClick={() => {
                  setLightboxUrl(resolveAssetUrl(assignment.driverLicenseUrl!));
                  setLightboxCaption(`Sürücü Ehliyeti — ${assignment.personnel}`);
                }}
                className="group relative aspect-[4/3] rounded-xl overflow-hidden border-2 border-amber-500/40 bg-black/5 text-left"
              >
                <img
                  src={resolveAssetUrl(assignment.driverLicenseUrl)}
                  alt="Ehliyet"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2 text-white">
                  <div className="text-[11px] font-bold truncate">Ehliyet Fotoğrafı</div>
                  <div className="text-[9px] text-amber-300 font-semibold">
                    Sınıf: {assignment.driverLicenseClass || '-'} • {formatTrDateOnly(assignment.driverLicenseExpiry)}
                  </div>
                </div>
              </button>
            )}

            {allCapturedPhotos.map((entry, idx) => (
              <button
                key={`${entry.url}-${idx}`}
                type="button"
                onClick={() => {
                  setLightboxUrl(resolveAssetUrl(entry.url));
                  setLightboxCaption(`${entry.slotTitle} (${entry.capturedAt})`);
                }}
                className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-border bg-black/5 text-left"
              >
                <img
                  src={resolveAssetUrl(entry.url)}
                  alt={entry.slotTitle}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-2 text-white">
                  <div className="text-[11px] font-bold truncate">{entry.slotTitle}</div>
                  <div className="text-[9px] text-white/80 font-mono">{entry.capturedAt}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox for Photo Preview / Download */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[1500] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 print:hidden"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="flex items-center justify-between w-full max-w-4xl mb-3 text-white" onClick={(e) => e.stopPropagation()}>
            <span className="font-bold text-sm truncate pr-4">{lightboxCaption}</span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={lightboxUrl}
                download
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> İndir
              </a>
              <a
                href={lightboxUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Yeni Sekme
              </a>
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                className="px-3 py-1.5 rounded-lg bg-red-500/80 hover:bg-red-500 text-xs font-bold"
              >
                Kapat
              </button>
            </div>
          </div>
          <img
            src={lightboxUrl}
            alt={lightboxCaption}
            className="max-w-full max-h-[82vh] rounded-xl object-contain bg-black"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
