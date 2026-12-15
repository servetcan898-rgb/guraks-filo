import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  CheckCircle,
  AlertTriangle,
  Car,
  Camera,
  Key,
  UserCheck,
  ChevronRight,
  ChevronLeft,
  Clock,
  ShieldCheck,
  FileBadge2,
  Trash2,
  Loader2,
  Upload,
  Check,
  FolderOpen,
  FileText,
  Sparkles,
  Search,
  Lock,
  Mail,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Select } from '../components/ui/Select';
import { Input } from '../components/ui/Input';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { VehicleDamageDiagram } from '../components/ui/VehicleDamageDiagram';
import { ReturnWizardModal } from '../components/ui/ReturnWizardModal';
import { ZimmetTutanagiPrintable } from '../components/ZimmetTutanagiPrintable';
import type { ZimmetPrintableAssignment } from '../components/ZimmetTutanagiPrintable';
import { api, resolveAssetUrl } from '../services/api';
import { comparePlates, isPassiveVehicle, matchesPlateSearch } from '../utils/vehicleStatus';
import { useAuthStore } from '../store/authStore';
import {
  CHECKLIST_SECTIONS,
  PHOTO_CHECKLIST_SECTIONS,
  ALL_PHOTO_SLOTS,
  TIRE_POSITIONS,
  TIRE_SEASONS,
  TIRE_STATES,
  RIM_STATES,
  OPERATION_TYPES,
  FUEL_LEVELS,
  GPS_STATUS_OPTIONS,
  TAAHHUT_TEXT,
  createDefaultChecklist,
  createDefaultTireDetails,
  stampPhotoWithTimestamp,
  formatTrDateTime,
  formatTrDateOnly,
} from '../utils/zimmetForm';
import type {
  ChecklistMap,
  ChecklistNotesMap,
  TireDetailsMap,
  PhotoChecklistMap,
  ExtraPhotoEntry,
} from '../utils/zimmetForm';

interface Assignment extends ZimmetPrintableAssignment {
  signatures: {
    deliverer: string | null;
    receiver: string | null;
  };
}

// Responsive Signature Pad Component
const SignaturePad = ({
  label,
  signerName,
  signerTitle,
  signedAtLabel,
  onSave,
}: {
  label: string;
  signerName?: string;
  signerTitle?: string;
  signedAtLabel?: string;
  onSave: (data: string) => void;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const getScaledPoint = (canvas: HTMLCanvasElement, e: any) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (e: any) => {
    setIsDrawing(true);
    setHasDrawn(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const { x, y } = getScaledPoint(canvas, e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: any) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getScaledPoint(canvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    if (hasDrawn && canvasRef.current) {
      onSave(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    onSave('');
  };

  return (
    <div className="flex flex-col gap-2 p-3.5 rounded-2xl border border-border bg-accent/25">
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold text-xs sm:text-sm text-foreground">{label}</span>
        <button
          type="button"
          onClick={clear}
          className="text-xs font-bold text-red-500 hover:text-red-600 px-2 py-0.5 rounded hover:bg-red-500/10"
        >
          Temizle
        </button>
      </div>
      <div className="text-[11px] text-foreground/70 space-y-0.5 bg-background/70 rounded-xl px-2.5 py-1.5 border border-border/60">
        <div>
          <span className="font-bold">Ad Soyad:</span> {signerName || '-'}
        </div>
        <div>
          <span className="font-bold">Unvan:</span> {signerTitle || '-'}
        </div>
        <div>
          <span className="font-bold">Tarih / Saat:</span> {signedAtLabel || '-'}
        </div>
      </div>
      <div className="relative border-2 border-dashed border-border rounded-xl bg-white overflow-hidden">
        <canvas
          ref={canvasRef}
          width={340}
          height={150}
          role="img"
          aria-label={label}
          className="touch-none cursor-crosshair w-full h-[135px] block"
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
        />
        <div
          className={`pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-400 transition-opacity ${
            hasDrawn ? 'opacity-0' : 'opacity-100'
          }`}
        >
          Parmağınızla veya fare ile buraya imzalayın
        </div>
      </div>
    </div>
  );
};

interface WizardFormState {
  formNo: string;
  operationType: 'Teslim' | 'Devir' | 'İade';
  plate: string;
  startDateTime: string;
  startKm: string;
  fuelLevel: string;
  ttsHasTag: boolean;
  ttsId: string;
  gpsStatus: 'Aktif' | 'Pasif / Arızalı';
  personnel: string;
  personnelTitle: string;
  personnelTcUnit: string;
  deliverer: string;
  delivererTitle: string;
  driverLicenseUrl: string;
  driverLicenseClass: string;
  driverLicenseExpiry: string;
  checklistData: ChecklistMap;
  checklistNotes: ChecklistNotesMap;
  tireSeason: 'Yaz' | 'Kış' | '4M';
  tireDetails: TireDetailsMap;
  damageImage: string;
  damageLogs: string[];
  damageDetails: string[];
  generalNotes: string;
  exteriorNotes: string;
  equipmentNotes: string;
  photoChecklistData: PhotoChecklistMap;
  extraPhotosData: ExtraPhotoEntry[];
  delivererSignature: string;
  receiverSignature: string;
  receiverEmail: string;
}

const WIZARD_STEPS = [
  { id: 1, shortLabel: '1.Araç', label: 'Araç & Ehliyet' },
  { id: 2, shortLabel: '2.Kontrol', label: '24 Kontrol' },
  { id: 3, shortLabel: '3.Hasar', label: 'Hasar & Lastik' },
  { id: 4, shortLabel: '4.Foto', label: '28 Fotoğraf' },
  { id: 5, shortLabel: '5.İmza', label: 'Taahhüt & İmza' },
];

export const Equipment = () => {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const canManageZimmet = user?.role === 'admin' || user?.role === 'manager';
  const [activeTab, setActiveTab] = useState<'aktif' | 'gecmis'>('aktif');
  const [isWizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [isReturnWizardOpen, setReturnWizardOpen] = useState(false);
  const [assignmentToReturn, setAssignmentToReturn] = useState<Assignment | null>(null);

  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingWizard, setIsSavingWizard] = useState(false);
  const [isParsingLicense, setIsParsingLicense] = useState(false);
  const [licenseStatusMsg, setLicenseStatusMsg] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const [uploadingSlotId, setUploadingSlotId] = useState<number | string | null>(null);
  const [photoFilter, setPhotoFilter] = useState<'all' | 'missing' | 'done'>('all');
  const [plateSearch, setPlateSearch] = useState('');
  const [extraAngleLabel, setExtraAngleLabel] = useState('');
  const [lastMailBanner, setLastMailBanner] = useState<{ sent: boolean; text: string } | null>(null);

  const createInitialWizardState = (): WizardFormState => {
    const now = new Date();
    const localIso = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    return {
      formNo: '',
      operationType: 'Teslim',
      plate: '',
      startDateTime: localIso,
      startKm: '',
      fuelLevel: 'Full',
      ttsHasTag: true,
      ttsId: '',
      gpsStatus: 'Aktif',
      personnel: '',
      personnelTitle: 'Saha Personeli',
      personnelTcUnit: '',
      deliverer: user?.name || 'Filo Yöneticisi',
      delivererTitle: 'Filo Sorumlusu',
      driverLicenseUrl: '',
      driverLicenseClass: '',
      driverLicenseExpiry: '',
      checklistData: createDefaultChecklist(),
      checklistNotes: {},
      tireSeason: 'Yaz',
      tireDetails: createDefaultTireDetails(),
      damageImage: '',
      damageLogs: [],
      damageDetails: Array(7).fill(''),
      generalNotes: '',
      exteriorNotes: '',
      equipmentNotes: '',
      photoChecklistData: {},
      extraPhotosData: [],
      delivererSignature: '',
      receiverSignature: '',
      receiverEmail: '',
    };
  };

  const [wizardForm, setWizardForm] = useState<WizardFormState>(createInitialWizardState);

  const mapAssignmentRow = (a: any): Assignment => ({
    ...a,
    plate: a.plate || a.vehicle?.plate || '-',
    vehicleBrand: a.vehicleBrand || a.vehicle?.brand || '',
    vehicleModel: a.vehicleModel || a.vehicle?.model || '',
    vehicleYear: a.vehicleYear || a.vehicle?.year || '',
    startKm: String(a.startKm ?? ''),
    endKm: a.endKm !== null && a.endKm !== undefined ? String(a.endKm) : null,
    signatures: {
      deliverer: a.delivererSignature || null,
      receiver: a.receiverSignature || null,
    },
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [vehRes, asgRes] = await Promise.all([api.get('/vehicles'), api.get('/assignments')]);
        setActiveVehicles([...(vehRes.data || [])].sort((a, b) => comparePlates(a.plate, b.plate)));
        setAssignments((asgRes.data || []).map(mapAssignmentRow));
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  const getArchiveFolder = (plate: string, formNo: string) => {
    const safePlate = (plate || 'GENEL').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeForm = (formNo || `ZMT-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    return `Araclar/${safePlate}/Zimmetler/${safeForm}`;
  };

  const uploadWizardFile = async (
    file: File,
    folderPath: string,
    plate?: string,
    docName?: string
  ): Promise<string | null> => {
    try {
      const formData = new FormData();
      formData.append('folderPath', folderPath);
      if (plate) formData.append('plate', plate);
      if (docName) formData.append('docName', docName);
      formData.append('file', file);

      const query = new URLSearchParams({
        folderPath,
        ...(plate ? { plate } : {}),
        ...(docName ? { docName } : {}),
      }).toString();
      const uploadRes = await api.post(`/upload?${query}`, formData, {
        headers: { 'Content-Type': undefined },
      });
      return uploadRes.data.url || null;
    } catch (e) {
      console.error('Upload error:', e);
      return null;
    }
  };

  const uploadBase64 = async (
    base64String: string,
    filename: string,
    folderPath: string,
    plate?: string,
    docName?: string
  ) => {
    if (!base64String || !base64String.startsWith('data:image')) return null;
    try {
      const res = await fetch(base64String);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: 'image/png' });
      return await uploadWizardFile(file, folderPath, plate, docName);
    } catch (e) {
      console.error('Upload base64 error:', e);
      return null;
    }
  };

  const openNewWizard = async () => {
    const initial = createInitialWizardState();
    setWizardForm(initial);
    setWizardStep(1);
    setLicenseStatusMsg(null);
    setPhotoFilter('all');
    setPlateSearch('');
    setExtraAngleLabel('');
    setWizardOpen(true);
    try {
      const res = await api.get('/assignments/next-form-no');
      if (res.data?.formNo) {
        setWizardForm((prev) => ({ ...prev, formNo: res.data.formNo }));
      }
    } catch {
      const fallbackNo = `ZMT-${new Date().getFullYear()}-${String(assignments.length + 1).padStart(4, '0')}`;
      setWizardForm((prev) => ({ ...prev, formNo: fallbackNo }));
    }
  };

  const handleSelectVehicle = (plate: string) => {
    const v = activeVehicles.find((item) => item.plate === plate);
    if (!v) {
      setWizardForm((prev) => ({ ...prev, plate }));
      return;
    }
    const inferredSeason: 'Yaz' | 'Kış' | '4M' =
      v.tireType?.includes('Kış') ? 'Kış' : v.tireType?.includes('4') ? '4M' : 'Yaz';
    setWizardForm((prev) => ({
      ...prev,
      plate,
      startKm: v.currentKm ? String(v.currentKm) : prev.startKm,
      ttsHasTag: Boolean(v.opetCardNo || true),
      ttsId: v.opetCardNo || prev.ttsId,
      gpsStatus: v.trioId ? 'Aktif' : prev.gpsStatus,
      tireSeason: inferredSeason,
      personnel: prev.operationType === 'Teslim' ? prev.personnel : v.assignedPersonnel || prev.personnel,
    }));
  };

  const handleLicenseUpload = async (file: File | undefined) => {
    if (!file) return;
    setIsParsingLicense(true);
    setLicenseStatusMsg(null);
    try {
      const folderPath = getArchiveFolder(wizardForm.plate || 'EHLİYET', wizardForm.formNo || 'TASLAK');
      const formData = new FormData();
      formData.append('folderPath', folderPath);
      if (wizardForm.plate) formData.append('plate', wizardForm.plate);
      formData.append('docName', 'Ehliyet');
      formData.append('file', file);

      const query = new URLSearchParams({
        folderPath,
        ...(wizardForm.plate ? { plate: wizardForm.plate } : {}),
        docName: 'Ehliyet',
      }).toString();

      const res = await api.post(`/assignments/parse-license?${query}`, formData, {
        headers: { 'Content-Type': undefined },
      });

      const uploadedUrl = res.data?.url || '';
      const fields = res.data?.ocr?.fields || {};
      const warnings: string[] = Array.isArray(fields.warnings) ? fields.warnings : [];

      setWizardForm((prev) => ({
        ...prev,
        driverLicenseUrl: uploadedUrl || prev.driverLicenseUrl,
        driverLicenseClass: fields.licenseClass || prev.driverLicenseClass,
        driverLicenseExpiry: fields.expiryDate || prev.driverLicenseExpiry,
        personnel: !prev.personnel && fields.fullName ? fields.fullName : prev.personnel,
        personnelTcUnit:
          !prev.personnelTcUnit && fields.tcNo
            ? fields.tcNo
            : fields.tcNo && !prev.personnelTcUnit.includes(fields.tcNo)
              ? `${fields.tcNo}${prev.personnelTcUnit ? ` / ${prev.personnelTcUnit}` : ''}`
              : prev.personnelTcUnit,
      }));

      const detectedParts = [
        fields.licenseClass ? `Sınıf: ${fields.licenseClass}` : '',
        fields.expiryDateFormatted ? `Geçerlilik: ${fields.expiryDateFormatted}` : '',
        fields.tcNo ? `T.C.: ${fields.tcNo}` : '',
      ].filter(Boolean);

      if (detectedParts.length > 0 && warnings.length === 0) {
        setLicenseStatusMsg({
          type: 'ok',
          text: `Ehliyet görseli yüklendi ve otomatik okundu (${detectedParts.join(' • ')}).`,
        });
      } else {
        setLicenseStatusMsg({
          type: 'warn',
          text:
            (detectedParts.length > 0 ? `Kısmi okundu (${detectedParts.join(' • ')}). ` : 'Ehliyet görseli yüklendi. ') +
            (warnings[0] || 'Eksik alanları kontrol edip tamamlayabilirsiniz.'),
        });
      }
    } catch (err) {
      console.error('License OCR error:', err);
      setLicenseStatusMsg({
        type: 'warn',
        text: 'Ehliyet okunurken hata oluştu. Görseli tekrar seçebilir veya bilgileri elle girebilirsiniz.',
      });
    } finally {
      setIsParsingLicense(false);
    }
  };

  const handleCaptureSlotPhotos = async (slotId: number, slotLabel: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingSlotId(slotId);
    const folderPath = getArchiveFolder(wizardForm.plate, wizardForm.formNo);
    const key = String(slotId);

    try {
      const addedEntries = [];
      for (const rawFile of Array.from(files)) {
        const { file: stampedFile, capturedAt } = await stampPhotoWithTimestamp(
          rawFile,
          wizardForm.plate || 'ARAC',
          slotId,
          slotLabel,
          wizardForm.startDateTime
        );
        const url = await uploadWizardFile(
          stampedFile,
          folderPath,
          wizardForm.plate || 'ARAC',
          `${String(slotId).padStart(2, '0')}_${slotLabel}`
        );
        if (url) {
          addedEntries.push({
            url,
            capturedAt,
            slotTitle: `#${slotId} ${slotLabel}`,
          });
        }
      }
      if (addedEntries.length > 0) {
        setWizardForm((prev) => ({
          ...prev,
          photoChecklistData: {
            ...prev.photoChecklistData,
            [key]: [...(prev.photoChecklistData[key] || []), ...addedEntries],
          },
        }));
      }
    } finally {
      setUploadingSlotId(null);
    }
  };

  const removeSlotPhoto = (slotId: number, idxToRemove: number) => {
    const key = String(slotId);
    setWizardForm((prev) => {
      const existing = prev.photoChecklistData[key] || [];
      const nextList = existing.filter((_, idx) => idx !== idxToRemove);
      const nextMap = { ...prev.photoChecklistData };
      if (nextList.length > 0) nextMap[key] = nextList;
      else delete nextMap[key];
      return { ...prev, photoChecklistData: nextMap };
    });
  };

  const handleCaptureExtraAnglePhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingSlotId('extra');
    const folderPath = getArchiveFolder(wizardForm.plate, wizardForm.formNo);
    const label = extraAngleLabel.trim() || 'Farklı Açı';
    try {
      const added: ExtraPhotoEntry[] = [];
      for (const rawFile of Array.from(files)) {
        const nextIdx = wizardForm.extraPhotosData.length + added.length + 1;
        const { file: stampedFile, capturedAt } = await stampPhotoWithTimestamp(
          rawFile,
          wizardForm.plate || 'ARAC',
          28 + nextIdx,
          label,
          wizardForm.startDateTime
        );
        const url = await uploadWizardFile(
          stampedFile,
          folderPath,
          wizardForm.plate || 'ARAC',
          `Ek_Aci_${nextIdx}_${label}`
        );
        if (url) {
          added.push({
            id: `${Date.now()}_${nextIdx}`,
            label,
            url,
            capturedAt,
          });
        }
      }
      if (added.length > 0) {
        setWizardForm((prev) => ({
          ...prev,
          extraPhotosData: [...prev.extraPhotosData, ...added],
        }));
        setExtraAngleLabel('');
      }
    } finally {
      setUploadingSlotId(null);
    }
  };

  const removeExtraPhoto = (idToRemove: string) => {
    setWizardForm((prev) => ({
      ...prev,
      extraPhotosData: prev.extraPhotosData.filter((p) => p.id !== idToRemove),
    }));
  };

  const syncDamageDiagram = (dataUrl: string, logs: string[]) => {
    setWizardForm((prev) => {
      const rowCount = Math.max(7, logs.length, prev.damageDetails.length);
      const nextDetails = Array.from({ length: rowCount }, (_, i) => {
        if (logs[i]) return logs[i];
        return prev.damageDetails[i] || '';
      });
      return {
        ...prev,
        damageImage: dataUrl,
        damageLogs: logs,
        damageDetails: nextDetails,
      };
    });
  };

  const totalCapturedPhotos =
    Object.values(wizardForm.photoChecklistData).reduce((sum, list) => sum + (list?.length || 0), 0) +
    wizardForm.extraPhotosData.length;
  const completedMandatorySlots = ALL_PHOTO_SLOTS.filter(
    (s) => !s.optionalIfUndamaged && (wizardForm.photoChecklistData[String(s.id)]?.length || 0) > 0
  ).length;
  const totalMandatorySlots = ALL_PHOTO_SLOTS.filter((s) => !s.optionalIfUndamaged).length;

  const totalChecklistIssues = CHECKLIST_SECTIONS.flatMap((s) => s.items).filter(
    (item) => (wizardForm.checklistData[item.id] || item.okOption) === item.issueOption
  ).length;

  const canProceedFromStep = (step: number): string | null => {
    if (step === 1) {
      if (!wizardForm.plate) return 'Lütfen araç plakasını seçin.';
      if (!wizardForm.startKm) return 'Lütfen teslim anı kilometresini girin.';
      if (!wizardForm.personnel.trim()) return 'Lütfen teslim alan personel adını girin.';
      if (!wizardForm.deliverer.trim()) return 'Lütfen teslim eden yetkili adını girin.';
    }
    return null;
  };

  const handleNextStep = () => {
    const err = canProceedFromStep(wizardStep);
    if (err) {
      alert(err);
      return;
    }
    if (wizardStep < 5) setWizardStep((prev) => prev + 1);
  };

  const handlePrevStep = () => {
    if (wizardStep > 1) setWizardStep((prev) => prev - 1);
  };

  const handleCompleteWizard = async () => {
    if (isSavingWizard) return;
    if (!wizardForm.delivererSignature || !wizardForm.receiverSignature) {
      alert('Teslim eden ve teslim alan tarafların dijital imzaları atılmadan tutanak oluşturulamaz.');
      return;
    }

    const vehicle = activeVehicles.find((v) => v.plate === wizardForm.plate);
    if (!vehicle) {
      alert('Seçilen araç sistemde bulunamadı.');
      return;
    }

    setIsSavingWizard(true);
    try {
      const plate = wizardForm.plate;
      const formNo = wizardForm.formNo || `ZMT-${new Date().getFullYear()}-${String(assignments.length + 1).padStart(4, '0')}`;
      const folderPath = getArchiveFolder(plate, formNo);

      // Upload damage schematic & both signatures physically
      const [damageUrl, delivererUrl, receiverUrl] = await Promise.all([
        wizardForm.damageImage
          ? uploadBase64(wizardForm.damageImage, 'hasar_semasi_5_aci.png', folderPath, plate, 'Hasar Şeması')
          : Promise.resolve(null),
        uploadBase64(wizardForm.delivererSignature, 'teslim_eden_imza.png', folderPath, plate, 'Teslim Eden İmza'),
        uploadBase64(wizardForm.receiverSignature, 'teslim_alan_imza.png', folderPath, plate, 'Teslim Alan İmza'),
      ]);

      // Sync all captured Zimmet photos (cover angles first, then remaining 1..28 slots) as vehicle's current photos
      const coverSlotIds = ['1', '2', '3', '5', '7', '16'];
      const galleryPhotos: string[] = [];
      const seenUrls = new Set<string>();
      for (const sid of coverSlotIds) {
        const list = wizardForm.photoChecklistData[sid] || [];
        for (const item of list) {
          if (item?.url && !seenUrls.has(item.url)) {
            seenUrls.add(item.url);
            galleryPhotos.push(item.url);
          }
        }
      }
      for (const slot of ALL_PHOTO_SLOTS) {
        const list = wizardForm.photoChecklistData[String(slot.id)] || [];
        for (const item of list) {
          if (item?.url && !seenUrls.has(item.url)) {
            seenUrls.add(item.url);
            galleryPhotos.push(item.url);
          }
        }
      }
      for (const extra of wizardForm.extraPhotosData) {
        if (extra?.url && !seenUrls.has(extra.url)) {
          seenUrls.add(extra.url);
          galleryPhotos.push(extra.url);
        }
      }

      const nowIso = new Date().toISOString();
      const startDateIso = wizardForm.startDateTime
        ? new Date(wizardForm.startDateTime).toISOString()
        : nowIso;

      const cleanedDetails = wizardForm.damageDetails.map((d) => d.trim()).filter(Boolean);
      const cleanedChecklistNotes: ChecklistNotesMap = {};
      Object.entries(wizardForm.checklistNotes).forEach(([k, v]) => {
        const trimmed = String(v || '').trim();
        if (trimmed) cleanedChecklistNotes[k] = trimmed;
      });

      const payload = {
        operationType: wizardForm.operationType,
        vehicleId: vehicle.id,
        personnel: wizardForm.personnel.trim(),
        personnelTitle: wizardForm.personnelTitle.trim() || null,
        personnelTcUnit: wizardForm.personnelTcUnit.trim() || null,
        deliverer: wizardForm.deliverer.trim(),
        delivererTitle: wizardForm.delivererTitle.trim() || null,
        startDate: startDateIso,
        startKm: parseInt(wizardForm.startKm || '0', 10),
        status: wizardForm.operationType === 'İade' ? 'İade Edildi' : 'Aktif',
        ...(wizardForm.operationType === 'İade' ? { endDate: startDateIso, endKm: parseInt(wizardForm.startKm || '0', 10) } : {}),
        fuelLevel: wizardForm.fuelLevel || 'Full',
        ttsHasTag: wizardForm.ttsHasTag,
        ttsId: wizardForm.ttsId.trim() || null,
        gpsStatus: wizardForm.gpsStatus,
        driverLicenseUrl: wizardForm.driverLicenseUrl || null,
        driverLicenseClass: wizardForm.driverLicenseClass.trim() || null,
        driverLicenseExpiry: wizardForm.driverLicenseExpiry || null,
        checklistData: JSON.stringify(wizardForm.checklistData),
        checklistNotes: JSON.stringify(cleanedChecklistNotes),
        tireSeason: wizardForm.tireSeason,
        tireDetails: JSON.stringify(wizardForm.tireDetails),
        damageDetails: JSON.stringify(cleanedDetails),
        generalNotes: wizardForm.generalNotes.trim() || null,
        photoArchiveFolder: `/${folderPath}`,
        photoChecklistData: JSON.stringify(wizardForm.photoChecklistData),
        extraPhotosData: JSON.stringify(wizardForm.extraPhotosData),
        totalPhotoCount: totalCapturedPhotos,
        exteriorNotes: cleanedDetails.join(' | ') || wizardForm.exteriorNotes || '',
        damageImage: damageUrl || wizardForm.damageImage || null,
        damageLogs: JSON.stringify(wizardForm.damageLogs),
        equipmentNotes: wizardForm.equipmentNotes.trim() || '',
        delivererSignature: delivererUrl || wizardForm.delivererSignature,
        delivererSignedAt: nowIso,
        receiverSignature: receiverUrl || wizardForm.receiverSignature,
        receiverSignedAt: nowIso,
        receiverEmail: wizardForm.receiverEmail.trim() || null,
        vehiclePhotoUrls: galleryPhotos,
      };

      const res = await api.post('/assignments', payload);
      const created = mapAssignmentRow(res.data);
      const mailStatus = res.data?.mailStatus;

      setAssignments((prev) => [created, ...prev]);
      setActiveVehicles((prev) =>
        prev.map((v) =>
          v.id === vehicle.id
            ? {
                ...v,
                status: wizardForm.operationType === 'İade' ? 'Boşta' : 'Zimmetli',
                assignedPersonnel: wizardForm.operationType === 'İade' ? null : created.personnel,
                currentKm: Number(created.startKm || v.currentKm),
                ...(galleryPhotos.length > 0 ? { photoUrls: JSON.stringify(galleryPhotos) } : {}),
              }
            : v
        )
      );

      setWizardOpen(false);
      setSelectedAssignment(created);
      if (mailStatus?.sent) {
        setLastMailBanner({
          sent: true,
          text: `Zimmet tutanağı PDF eki (${mailStatus.filename || 'Zimmet_Tutanagi.pdf'}) ile otomatik mail gönderildi. Alıcı: ${mailStatus.to}${mailStatus.cc ? ` • CC: ${mailStatus.cc}` : ''}`,
        });
      } else if (mailStatus && !mailStatus.sent) {
        setLastMailBanner({
          sent: false,
          text: `Zimmet tutanağı oluşturuldu ancak otomatik e-posta gönderilemedi: ${mailStatus.error || 'SMTP / Apps Script ayarı eksik'}`,
        });
      } else {
        setLastMailBanner(null);
      }
    } catch (error: any) {
      console.error('Zimmet kaydedilirken hata:', error);
      alert(error?.response?.data?.error || 'Zimmet kaydedilirken bir hata oluştu.');
    } finally {
      setIsSavingWizard(false);
    }
  };

  const handleReturnClick = (id: string) => {
    const asg = assignments.find((a) => a.id === id);
    if (asg) {
      setAssignmentToReturn(asg);
      setReturnWizardOpen(true);
    }
  };

  const handleCompleteReturn = async (returnData: any) => {
    if (!assignmentToReturn) return;
    try {
      const folderPath = getArchiveFolder(assignmentToReturn.plate, `${assignmentToReturn.formNo || assignmentToReturn.id}_IADE`);
      const [retDamageUrl, retDelivererSig, retReceiverSig] = await Promise.all([
        returnData.returnDamageImage
          ? uploadBase64(returnData.returnDamageImage, 'iade_hasar_semasi.png', folderPath, assignmentToReturn.plate, 'İade Hasar Şeması')
          : Promise.resolve(null),
        returnData.returnSignatures?.deliverer
          ? uploadBase64(returnData.returnSignatures.deliverer, 'iade_teslim_eden_imza.png', folderPath, assignmentToReturn.plate, 'İade Teslim Eden İmza')
          : Promise.resolve(null),
        returnData.returnSignatures?.receiver
          ? uploadBase64(returnData.returnSignatures.receiver, 'iade_teslim_alan_imza.png', folderPath, assignmentToReturn.plate, 'İade Teslim Alan İmza')
          : Promise.resolve(null),
      ]);

      const patchPayload = {
        status: 'İade Edildi',
        endDate: new Date(returnData.endDate || new Date().toISOString().split('T')[0]).toISOString(),
        endKm: parseInt(returnData.endKm || '0', 10),
        fuelLevel: returnData.returnFuelLevel || assignmentToReturn.fuelLevel,
        exteriorNotes: returnData.returnExteriorNotes || assignmentToReturn.exteriorNotes || '',
        interiorNotes: returnData.returnInteriorNotes || assignmentToReturn.interiorNotes || '',
        equipmentNotes: returnData.returnEquipmentNotes || assignmentToReturn.equipmentNotes || '',
        ...(retDamageUrl ? { damageImage: retDamageUrl } : {}),
        ...(retDelivererSig ? { delivererSignature: retDelivererSig } : {}),
        ...(retReceiverSig ? { receiverSignature: retReceiverSig } : {}),
      };

      const res = await api.patch(`/assignments/${assignmentToReturn.id}`, patchPayload);
      const updated = mapAssignmentRow(res.data);

      setAssignments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setActiveVehicles((prev) =>
        prev.map((v) =>
          v.plate === updated.plate
            ? { ...v, status: 'Boşta', assignedPersonnel: null, currentKm: Number(updated.endKm || v.currentKm) }
            : v
        )
      );
      setReturnWizardOpen(false);
      setAssignmentToReturn(null);
      setSelectedAssignment(updated);
    } catch (error) {
      console.error('İade kaydedilirken hata:', error);
      alert('İade işlemi kaydedilemedi.');
    }
  };

  const handleDeleteAssignment = async (asg: Assignment) => {
    if (!isAdmin) return;
    const label = asg.formNo || asg.plate;
    if (!window.confirm(`${label} zimmet kaydını silmek istediğinize emin misiniz?`)) return;
    try {
      await api.delete(`/assignments/${asg.id}`);
      const remaining = assignments.filter((item) => item.id !== asg.id);
      setAssignments(remaining);
      if (selectedAssignment?.id === asg.id) setSelectedAssignment(null);
      const hasOtherActive = remaining.some((item) => item.plate === asg.plate && item.status === 'Aktif');
      setActiveVehicles((prev) =>
        prev.map((v) => {
          if (v.plate !== asg.plate) return v;
          if (!hasOtherActive && !isPassiveVehicle(v)) {
            return { ...v, status: 'Boşta', assignedPersonnel: null };
          }
          return v;
        })
      );
    } catch (error: any) {
      console.error('Zimmet silinemedi:', error);
      alert(error?.response?.data?.error || 'Zimmet silinirken bir hata oluştu.');
    }
  };

  // Eligible vehicles for new Zimmet wizard (non-passive; allow Zimmetli when Devir/İade is picked)
  const eligibleVehicles = activeVehicles.filter((v) => {
    if (isPassiveVehicle(v)) return false;
    if (wizardForm.operationType === 'Teslim') {
      return v.status !== 'Zimmetli' && v.status !== 'Serviste';
    }
    return true;
  });

  const filteredEligibleVehicles = eligibleVehicles.filter((v) => {
    const q = plateSearch.trim();
    if (!q) return true;
    const ql = q.toLocaleLowerCase('tr-TR');
    return (
      matchesPlateSearch(v.plate, q) ||
      String(v.brand || '').toLocaleLowerCase('tr-TR').includes(ql) ||
      String(v.model || '').toLocaleLowerCase('tr-TR').includes(ql)
    );
  });

  const activeAssignments = assignments.filter((a) => a.status === 'Aktif');
  const historyAssignments = assignments.filter((a) => a.status === 'İade Edildi');
  const currentList = activeTab === 'aktif' ? activeAssignments : historyAssignments;

  const handleExportExcel = () => {
    const headers = [
      'Form No',
      'İşlem',
      'Plaka',
      'Teslim Alan Personel',
      'Teslim Eden Yetkili',
      'Ehliyet Sınıfı',
      'Ehliyet Geçerlilik',
      'Veriliş Tarihi',
      'Veriliş KM',
      'İade Tarihi',
      'İade KM',
      'Yakıt Seviyesi',
      'Fotoğraf Sayısı',
      'Durum',
    ];
    const data = currentList.map((a) => [
      a.formNo || '-',
      a.operationType || 'Teslim',
      a.plate,
      a.personnel || '-',
      a.deliverer || '-',
      a.driverLicenseClass || '-',
      formatTrDateOnly(a.driverLicenseExpiry),
      formatTrDateTime(a.startDate),
      a.startKm || '-',
      a.endDate ? formatTrDateTime(a.endDate) : '-',
      a.endKm || '-',
      a.fuelLevel || '-',
      a.totalPhotoCount || 0,
      a.status,
    ]);
    exportToExcel(activeTab === 'aktif' ? 'Aktif_Zimmetler' : 'Zimmet_Gecmisi', headers, data);
  };

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
      <div className={`flex flex-col gap-6 ${selectedAssignment ? 'print:hidden' : ''}`}>
        <div className="hidden print:block text-center mb-2 border-b-2 border-slate-300 pb-3">
          <h1 className="text-2xl font-black uppercase tracking-wider">
            Güraks Filo — {activeTab === 'aktif' ? 'Aktif Zimmetler Raporu' : 'Zimmet Geçmişi Raporu'}
          </h1>
          <p className="text-sm font-bold mt-1 text-slate-600">
            Toplam Kayıt: {currentList.length} • Yazdırma: {new Date().toLocaleDateString('tr-TR')}
          </p>
        </div>

        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 shrink-0 print:hidden">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
              <div className="p-2 sm:p-2.5 bg-blue-500/10 rounded-xl shrink-0">
                <Key className="w-6 h-6 sm:w-7 sm:h-7 text-blue-500" />
              </div>
              Zimmet Yönetimi
            </h1>
            <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">
              Araç başında 24 maddelik kontrol, ehliyet okuma, 28 damgalı fotoğraf ve çift dijital imza ile otomatik tutanak üretin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 print:hidden">
            <ExportDropdown onExportPDF={() => window.print()} onExportExcel={handleExportExcel} />
            {canManageZimmet && (
              <button
                onClick={openNewWizard}
                className="flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base rounded-xl bg-blue-500 text-white font-bold shadow-lg shadow-blue-500/20 hover:opacity-90 transition-all active:scale-95 whitespace-nowrap"
              >
                <Plus className="w-4 h-4 sm:w-5 sm:h-5" /> Yeni Zimmet Başlat
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 sm:gap-2 p-1.5 bg-accent/50 rounded-2xl w-full sm:w-max border border-border shadow-sm print:hidden overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('aktif')}
            className={`flex-1 sm:flex-initial justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'aktif' ? 'bg-background shadow-md text-foreground' : 'text-foreground/60 hover:text-foreground'
            }`}
          >
            <UserCheck className={`w-4 h-4 shrink-0 ${activeTab === 'aktif' ? 'text-blue-500' : ''}`} />
            Aktif Zimmetler ({activeAssignments.length})
          </button>
          <button
            onClick={() => setActiveTab('gecmis')}
            className={`flex-1 sm:flex-initial justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'gecmis' ? 'bg-background shadow-md text-foreground' : 'text-foreground/60 hover:text-foreground'
            }`}
          >
            <Clock className={`w-4 h-4 shrink-0 ${activeTab === 'gecmis' ? 'text-orange-500' : ''}`} />
            Zimmet Geçmişi ({historyAssignments.length})
          </button>
        </div>

        {/* Table Content */}
        <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden flex flex-col">
          {isLoading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-foreground/50 font-bold">
              <Loader2 className="w-5 h-5 animate-spin" /> Zimmet kayıtları yükleniyor...
            </div>
          ) : currentList.length === 0 ? (
            <div className="p-8 sm:p-10 text-center flex flex-col items-center justify-center text-foreground/40">
              <CheckCircle className="w-12 h-12 mb-3 text-blue-500/50" />
              <p className="font-bold">Bu kategoride kayıt bulunmuyor.</p>
            </div>
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="md:hidden divide-y divide-border print:hidden">
                {currentList.map((asg) => (
                  <div
                    key={asg.id}
                    onClick={() => setSelectedAssignment(asg)}
                    className="p-3.5 space-y-2.5 active:bg-accent/30 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-black bg-background border border-border px-2 py-0.5 rounded-md text-sm">
                            {asg.plate}
                          </span>
                          <span className="text-[11px] font-black text-orange-600">{asg.formNo || asg.id.slice(0, 8)}</span>
                        </div>
                        <p className="font-bold text-sm mt-1">{asg.personnel}</p>
                        {asg.personnelTitle && <p className="text-xs text-foreground/55">{asg.personnelTitle}</p>}
                      </div>
                      <div className="text-right shrink-0">
                        {asg.status === 'Aktif' ? (
                          <span className="px-2.5 py-1 bg-green-500/10 text-green-600 rounded-lg text-[11px] font-bold border border-green-500/20">
                            Zimmetli
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 bg-orange-500/10 text-orange-600 rounded-lg text-[11px] font-bold border border-orange-500/20">
                            İade Alındı
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground/70 font-semibold">
                      <span>{formatTrDateTime(asg.startDate)}</span>
                      <span>{Number(asg.startKm || 0).toLocaleString('tr-TR')} KM</span>
                      <span className="inline-flex items-center gap-1">
                        <Camera className="w-3.5 h-3.5 text-orange-500" /> {asg.totalPhotoCount || 0} Kare
                      </span>
                      {asg.driverLicenseClass && <span>Ehliyet: {asg.driverLicenseClass}</span>}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAssignment(asg);
                        }}
                        className="flex-1 text-xs font-bold py-2 bg-background border border-border rounded-xl hover:bg-accent transition-colors"
                      >
                        Tutanağı Aç
                      </button>
                      {asg.status === 'Aktif' && canManageZimmet && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleReturnClick(asg.id);
                          }}
                          className="flex-1 text-xs font-bold py-2 bg-orange-500/10 text-orange-600 border border-orange-500/20 rounded-xl hover:bg-orange-500 hover:text-white transition-colors"
                        >
                          İade Al
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAssignment(asg);
                          }}
                          className="px-3 py-2 text-xs font-bold bg-red-500/10 text-red-600 border border-red-500/20 rounded-xl hover:bg-red-500 hover:text-white transition-colors"
                          title="Zimmeti Sil"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse whitespace-nowrap">
                  <thead>
                    <tr className="bg-accent/30 border-b border-border text-xs xl:text-sm">
                      <th className="p-3 xl:p-4 font-bold">Form No</th>
                      <th className="p-3 xl:p-4 font-bold">Plaka</th>
                      <th className="p-3 xl:p-4 font-bold">Teslim Alan Personel</th>
                      <th className="p-3 xl:p-4 font-bold">Ehliyet</th>
                      <th className="p-3 xl:p-4 font-bold">Veriliş Tarihi / KM</th>
                      {activeTab === 'gecmis' && <th className="p-3 xl:p-4 font-bold">İade Tarihi / KM</th>}
                      <th className="p-3 xl:p-4 font-bold text-center">Fotoğraf</th>
                      <th className="p-3 xl:p-4 font-bold text-center">Durum</th>
                      <th className="p-3 xl:p-4 font-bold text-center print:hidden">İşlem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentList.map((asg) => (
                      <tr
                        key={asg.id}
                        className="border-b border-border hover:bg-accent/20 transition-colors cursor-pointer"
                        onClick={() => setSelectedAssignment(asg)}
                      >
                        <td className="p-3 xl:p-4">
                          <div className="text-xs font-black text-orange-600">{asg.formNo || asg.id.slice(0, 8)}</div>
                          <div className="text-[11px] font-bold text-foreground/50">{asg.operationType || 'Teslim'}</div>
                        </td>
                        <td className="p-3 xl:p-4">
                          <div className="flex items-center gap-2">
                            <Car className="w-4 h-4 text-foreground/50" />
                            <span className="font-bold bg-background border border-border px-2 py-1 rounded-md text-sm">
                              {asg.plate}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 xl:p-4">
                          <div className="font-bold text-sm">{asg.personnel}</div>
                          {asg.personnelTitle && <div className="text-xs text-foreground/50">{asg.personnelTitle}</div>}
                        </td>
                        <td className="p-3 xl:p-4 text-xs">
                          {asg.driverLicenseClass || asg.driverLicenseExpiry ? (
                            <div>
                              <span className="font-black">{asg.driverLicenseClass || '-'}</span>
                              <div className="text-foreground/50">{formatTrDateOnly(asg.driverLicenseExpiry)}</div>
                            </div>
                          ) : (
                            <span className="text-foreground/40">-</span>
                          )}
                        </td>
                        <td className="p-3 xl:p-4">
                          <div className="text-sm font-bold">{formatTrDateTime(asg.startDate)}</div>
                          <div className="text-xs text-foreground/50 font-bold mt-0.5">
                            {Number(asg.startKm || 0).toLocaleString('tr-TR')} KM
                          </div>
                        </td>
                        {activeTab === 'gecmis' && (
                          <td className="p-3 xl:p-4">
                            <div className="text-sm font-bold">{asg.endDate ? formatTrDateTime(asg.endDate) : '-'}</div>
                            <div className="text-xs text-foreground/50 font-bold mt-0.5">{asg.endKm || '-'} KM</div>
                          </td>
                        )}
                        <td className="p-3 xl:p-4 text-center">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent text-xs font-bold">
                            <Camera className="w-3.5 h-3.5 text-orange-500" />
                            {asg.totalPhotoCount || 0} Kare
                          </span>
                        </td>
                        <td className="p-3 xl:p-4 text-center">
                          {asg.status === 'Aktif' ? (
                            <span className="px-3 py-1 bg-green-500/10 text-green-600 rounded-lg text-xs font-bold border border-green-500/20">
                              Zimmetli
                            </span>
                          ) : (
                            <span className="px-3 py-1 bg-orange-500/10 text-orange-600 rounded-lg text-xs font-bold border border-orange-500/20">
                              İade Alındı
                            </span>
                          )}
                        </td>
                        <td className="p-3 xl:p-4 text-center print:hidden">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedAssignment(asg);
                              }}
                              className="text-xs font-bold px-3 py-1.5 bg-background border border-border rounded-lg hover:bg-accent transition-colors"
                            >
                              Tutanak
                            </button>
                            {asg.status === 'Aktif' && canManageZimmet && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleReturnClick(asg.id);
                                }}
                                className="text-xs font-bold px-3 py-1.5 bg-orange-500/10 text-orange-600 border border-orange-500/20 rounded-lg hover:bg-orange-500 hover:text-white transition-colors"
                              >
                                İade Al
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteAssignment(asg);
                                }}
                                className="text-xs font-bold px-2.5 py-1.5 bg-red-500/10 text-red-600 border border-red-500/20 rounded-lg hover:bg-red-500 hover:text-white transition-colors"
                                title="Zimmeti Sil"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ================= DIGITAL ZIMMET WIZARD MODAL ================= */}
      <AnimatePresence>
        {isWizardOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-0 sm:p-4 print:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isSavingWizard && setWizardOpen(false)}
              className="absolute inset-0 bg-background/90 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              className="bg-card w-full h-[100dvh] sm:h-[94dvh] sm:max-w-4xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col overflow-hidden"
            >
              {/* Header & Stepper */}
              <div className="p-4 sm:p-5 border-b border-border bg-accent/30 shrink-0 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-500 text-white flex items-center justify-center font-black text-sm shrink-0">
                      {wizardStep}/5
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold truncate">
                        Dijital Araç Zimmet ve Kontrol Tutanağı
                      </h2>
                      <p className="text-xs text-foreground/60 font-semibold truncate">
                        Form No: <span className="text-orange-500 font-black">{wizardForm.formNo || 'Üretiliyor...'}</span>
                        {wizardForm.plate ? ` • Plaka: ${wizardForm.plate}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isSavingWizard}
                    onClick={() => setWizardOpen(false)}
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-red-500/10 hover:text-red-500 transition-colors font-bold shrink-0"
                  >
                    ✕
                  </button>
                </div>

                {/* Clickable Step Indicators */}
                <div className="grid grid-cols-5 gap-1.5">
                  {WIZARD_STEPS.map((st) => {
                    const active = wizardStep === st.id;
                    const passed = wizardStep > st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          if (st.id < wizardStep || !canProceedFromStep(wizardStep)) {
                            setWizardStep(st.id);
                          }
                        }}
                        className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition-all text-center truncate border ${
                          active
                            ? 'bg-blue-500 text-white border-blue-500 shadow-sm'
                            : passed
                              ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                              : 'bg-background text-foreground/50 border-border'
                        }`}
                      >
                        <span className="sm:hidden">{st.shortLabel}</span>
                        <span className="hidden sm:inline">{st.id}. {st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Step Body */}
              <div className="p-3.5 sm:p-6 overflow-y-auto overscroll-contain flex-1 space-y-5">
                {/* ---------- STEP 1: VEHICLE, PARTIES & DRIVER LICENSE OCR ---------- */}
                {wizardStep === 1 && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold mb-1.5 text-foreground/70">İşlem Türü *</label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {OPERATION_TYPES.map((op) => (
                            <button
                              key={op}
                              type="button"
                              onClick={() => setWizardForm((prev) => ({ ...prev, operationType: op }))}
                              className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                                wizardForm.operationType === op
                                  ? 'bg-blue-500 text-white border-blue-500'
                                  : 'bg-background border-border text-foreground/70 hover:bg-accent'
                              }`}
                            >
                              {op}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1.5 text-foreground/70">
                          Otomatik Form No (Sabit / Değiştirilemez)
                        </label>
                        <div className="h-10 px-3 rounded-xl border border-border bg-accent/50 flex items-center justify-between gap-2 text-sm font-mono font-black text-foreground/80 select-none cursor-not-allowed">
                          <span>{wizardForm.formNo || 'Üretiliyor...'}</span>
                          <Lock className="w-3.5 h-3.5 text-foreground/45 shrink-0" />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1.5 text-foreground/70">İşlem Tarih / Saat (Otomatik) *</label>
                        <Input
                          type="datetime-local"
                          value={wizardForm.startDateTime}
                          onChange={(e) => setWizardForm((prev) => ({ ...prev, startDateTime: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                      <div className="space-y-2 p-3 rounded-2xl border border-border bg-accent/15">
                        <label className="block text-xs font-bold text-foreground/70">
                          Araç Seçimi & Plaka Filtreleme * ({filteredEligibleVehicles.length} uygun)
                        </label>
                        <div className="relative">
                          <Search className="w-4 h-4 text-foreground/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Input
                            value={plateSearch}
                            onChange={(e) => setPlateSearch(e.target.value)}
                            placeholder="Plaka veya marka yazarak ara (örn: 52 adf)..."
                            className="pl-9 pr-8 h-10 text-sm"
                          />
                          {plateSearch && (
                            <button
                              type="button"
                              onClick={() => setPlateSearch('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-foreground/50 hover:text-foreground"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                        <Select
                          value={wizardForm.plate}
                          onChange={(e) => handleSelectVehicle(e.target.value)}
                          options={[
                            {
                              value: '',
                              label:
                                filteredEligibleVehicles.length === 0
                                  ? 'Eşleşen uygun araç bulunamadı'
                                  : `Araç Seçin (${filteredEligibleVehicles.length})...`,
                            },
                            ...filteredEligibleVehicles.map((v) => ({
                              value: v.plate,
                              label: `${v.plate} — ${v.brand} (${v.year}) [${v.status}]`,
                            })),
                          ]}
                        />
                        {plateSearch.trim().length > 0 && filteredEligibleVehicles.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1 max-h-28 overflow-y-auto">
                            {filteredEligibleVehicles.slice(0, 8).map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => {
                                  handleSelectVehicle(v.plate);
                                  setPlateSearch('');
                                }}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                  wizardForm.plate === v.plate
                                    ? 'bg-blue-500 text-white border-blue-500'
                                    : 'bg-background border-border hover:bg-accent'
                                }`}
                              >
                                {v.plate}
                              </button>
                            ))}
                          </div>
                        )}
                        {wizardForm.operationType === 'Teslim' &&
                          activeVehicles.some((v) => !isPassiveVehicle(v) && (v.status === 'Zimmetli' || v.status === 'Serviste')) && (
                            <p className="text-[11px] text-foreground/60 font-medium pt-0.5">
                              Zimmetli aracı devretmek için{' '}
                              <button
                                type="button"
                                onClick={() => setWizardForm((prev) => ({ ...prev, operationType: 'Devir' }))}
                                className="font-extrabold text-blue-600 hover:underline"
                              >
                                İşlem Türünü &quot;Devir&quot; seçin
                              </button>
                              .
                            </p>
                          )}
                      </div>

                      <div className="p-3 rounded-2xl border border-border bg-accent/15">
                        <label className="block text-xs font-bold mb-1.5 text-foreground/70">Teslim Anı Kilometre (KM) *</label>
                        <Input
                          type="number"
                          value={wizardForm.startKm}
                          onChange={(e) => setWizardForm((prev) => ({ ...prev, startKm: e.target.value }))}
                          placeholder="Örn: 124500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 rounded-2xl border border-border bg-accent/20">
                      <div>
                        <label className="block text-xs font-bold mb-1.5 text-foreground/70">Yakıt Seviyesi *</label>
                        <div className="flex flex-wrap gap-1.5">
                          {FUEL_LEVELS.map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setWizardForm((prev) => ({ ...prev, fuelLevel: lvl }))}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                wizardForm.fuelLevel === lvl
                                  ? 'bg-orange-500 text-white border-orange-500'
                                  : 'bg-background border-border text-foreground/70'
                              }`}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1.5 text-foreground/70">Yakıt Tanıma (TTS/Otobil)</label>
                        <div className="flex items-center gap-1.5 mb-2">
                          <button
                            type="button"
                            onClick={() => setWizardForm((prev) => ({ ...prev, ttsHasTag: true }))}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-bold border ${
                              wizardForm.ttsHasTag ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-background border-border'
                            }`}
                          >
                            Var
                          </button>
                          <button
                            type="button"
                            onClick={() => setWizardForm((prev) => ({ ...prev, ttsHasTag: false, ttsId: '' }))}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-bold border ${
                              !wizardForm.ttsHasTag ? 'bg-red-500 text-white border-red-500' : 'bg-background border-border'
                            }`}
                          >
                            Yok
                          </button>
                        </div>
                        {wizardForm.ttsHasTag && (
                          <Input
                            value={wizardForm.ttsId}
                            onChange={(e) => setWizardForm((prev) => ({ ...prev, ttsId: e.target.value }))}
                            placeholder="TTS / Otobil ID (Varsa)"
                            className="h-9 text-xs"
                          />
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1.5 text-foreground/70">GPS / Telematik Durumu</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {GPS_STATUS_OPTIONS.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setWizardForm((prev) => ({ ...prev, gpsStatus: opt }))}
                              className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors ${
                                wizardForm.gpsStatus === opt
                                  ? opt === 'Aktif'
                                    ? 'bg-emerald-500 text-white border-emerald-500'
                                    : 'bg-red-500 text-white border-red-500'
                                  : 'bg-background border-border text-foreground/70'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Driver License Capture & Automatic OCR */}
                    <div className="p-4 rounded-2xl border-2 border-amber-500/30 bg-amber-500/5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-extrabold text-sm flex items-center gap-2 text-amber-700 dark:text-amber-400">
                            <FileBadge2 className="w-4 h-4" />
                            Sürücü Ehliyeti Fotoğrafı & Otomatik Bilgi Çekimi
                          </h4>
                          <p className="text-xs text-foreground/60">
                            Ehliyetin ön yüz fotoğrafını çekin; ehliyet sınıfı, geçerlilik tarihi, ad ve T.C. otomatik doldurulsun.
                          </p>
                        </div>

                        <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-sm transition-colors">
                          {isParsingLicense ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" /> Okunuyor...
                            </>
                          ) : (
                            <>
                              <Camera className="w-4 h-4" /> Ehliyet Çek / Yükle
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            disabled={isParsingLicense}
                            onChange={(e) => handleLicenseUpload(e.target.files?.[0])}
                          />
                        </label>
                      </div>

                      {licenseStatusMsg && (
                        <div
                          className={`text-xs font-bold px-3 py-2 rounded-xl border flex items-center gap-2 ${
                            licenseStatusMsg.type === 'ok'
                              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span>{licenseStatusMsg.text}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-bold mb-1 text-foreground/70">Ehliyet Sınıfı (Örn: B)</label>
                          <Input
                            value={wizardForm.driverLicenseClass}
                            onChange={(e) => setWizardForm((prev) => ({ ...prev, driverLicenseClass: e.target.value.toUpperCase() }))}
                            placeholder="Örn: B, BE"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1 text-foreground/70">Ehliyet Geçerlilik Tarihi</label>
                          <Input
                            type="date"
                            value={wizardForm.driverLicenseExpiry}
                            onChange={(e) => setWizardForm((prev) => ({ ...prev, driverLicenseExpiry: e.target.value }))}
                          />
                        </div>
                        {wizardForm.driverLicenseUrl && (
                          <div className="flex items-center gap-2 p-2 rounded-xl bg-background border border-border">
                            <img
                              src={resolveAssetUrl(wizardForm.driverLicenseUrl)}
                              alt="Ehliyet"
                              className="w-16 h-10 object-cover rounded border border-border"
                            />
                            <span className="text-[11px] font-bold text-emerald-600">Arşivlendi ✓</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Parties */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-3 p-3.5 rounded-2xl border border-border bg-accent/15">
                        <h4 className="font-extrabold text-xs uppercase text-foreground/60">Teslim Alan (Personel / Sürücü)</h4>
                        <div>
                          <label className="block text-xs font-bold mb-1">Ad Soyad *</label>
                          <Input
                            value={wizardForm.personnel}
                            onChange={(e) => setWizardForm((prev) => ({ ...prev, personnel: e.target.value }))}
                            placeholder="Örn: Ahmet Yılmaz"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-bold mb-1">Unvan</label>
                            <Input
                              value={wizardForm.personnelTitle}
                              onChange={(e) => setWizardForm((prev) => ({ ...prev, personnelTitle: e.target.value }))}
                              placeholder="Örn: Teknisyen"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold mb-1">T.C. / Birim</label>
                            <Input
                              value={wizardForm.personnelTcUnit}
                              onChange={(e) => setWizardForm((prev) => ({ ...prev, personnelTcUnit: e.target.value }))}
                              placeholder="T.C. / Trabzon DÇM"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 p-3.5 rounded-2xl border border-border bg-accent/15">
                        <h4 className="font-extrabold text-xs uppercase text-foreground/60">Teslim Eden (Yetkili / Filo)</h4>
                        <div>
                          <label className="block text-xs font-bold mb-1">Ad Soyad *</label>
                          <Input
                            value={wizardForm.deliverer}
                            onChange={(e) => setWizardForm((prev) => ({ ...prev, deliverer: e.target.value }))}
                            placeholder="Örn: Servetcan Küçüksolak"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">Unvan</label>
                          <Input
                            value={wizardForm.delivererTitle}
                            onChange={(e) => setWizardForm((prev) => ({ ...prev, delivererTitle: e.target.value }))}
                            placeholder="Filo Sorumlusu"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ---------- STEP 2: 24-ITEM DIGITAL CHECKLIST ---------- */}
                {wizardStep === 2 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-accent/30 p-3 rounded-2xl border border-border">
                      <div>
                        <h3 className="font-extrabold text-sm sm:text-base">
                          2. Evrak, Avadanlık ve Mekanik Kontrol Listesi (24 Madde)
                        </h3>
                        <p className="text-xs text-foreground/60">
                          Her satırı araç başında dokunarak işaretleyin — seçimler tutanağa otomatik işlenir.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setWizardForm((prev) => ({ ...prev, checklistData: createDefaultChecklist() }))}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-bold hover:bg-emerald-500/25"
                      >
                        Tümünü Eksiksiz / Sağlam İşaretle
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {CHECKLIST_SECTIONS.map((section) => (
                        <div key={section.code} className="rounded-2xl border border-border bg-background overflow-hidden">
                          <div className="px-3.5 py-2.5 bg-amber-500/10 border-b border-border font-extrabold text-xs sm:text-sm text-amber-800 dark:text-amber-300">
                            {section.title}
                          </div>
                          <div className="divide-y divide-border">
                            {section.items.map((item) => {
                              const currentVal = wizardForm.checklistData[item.id] || item.okOption;
                              const isIssueSelected = currentVal === item.issueOption;
                              const noteVal = wizardForm.checklistNotes[item.id] || '';
                              return (
                                <div key={item.id} className="p-3 space-y-2">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                                    <span className="text-xs sm:text-sm font-semibold leading-snug">{item.label}</span>
                                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setWizardForm((prev) => ({
                                            ...prev,
                                            checklistData: { ...prev.checklistData, [item.id]: item.okOption },
                                          }))
                                        }
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                          currentVal === item.okOption
                                            ? 'bg-emerald-500 text-white border-emerald-500'
                                            : 'bg-accent/40 border-border text-foreground/60'
                                        }`}
                                      >
                                        {item.okOption}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setWizardForm((prev) => ({
                                            ...prev,
                                            checklistData: { ...prev.checklistData, [item.id]: item.issueOption },
                                          }))
                                        }
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                          isIssueSelected
                                            ? 'bg-red-500 text-white border-red-500'
                                            : 'bg-accent/40 border-border text-foreground/60'
                                        }`}
                                      >
                                        {item.issueOption}
                                      </button>
                                    </div>
                                  </div>
                                  {isIssueSelected && (
                                    <Input
                                      value={noteVal}
                                      onChange={(e) =>
                                        setWizardForm((prev) => ({
                                          ...prev,
                                          checklistNotes: { ...prev.checklistNotes, [item.id]: e.target.value },
                                        }))
                                      }
                                      placeholder="Detay / Not düşebilirsiniz (örn: Sol ön sinyal lambası arızalı)..."
                                      className="h-9 text-xs border-red-500/35 bg-red-500/5"
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1.5 text-foreground/70">
                        Yedek Anahtar / Avadanlık Ek Notu (Merkezde ise veya eksik varsa)
                      </label>
                      <Input
                        value={wizardForm.equipmentNotes}
                        onChange={(e) => setWizardForm((prev) => ({ ...prev, equipmentNotes: e.target.value }))}
                        placeholder="Örn: Yedek anahtar merkez kasada muhafaza edilmektedir."
                      />
                    </div>
                  </div>
                )}

                {/* ---------- STEP 3: 5-ANGLE DAMAGE DIAGRAM + 7 LINES + 4 TIRE MATRIX ---------- */}
                {wizardStep === 3 && (
                  <div className="space-y-5">
                    <VehicleDamageDiagram
                      mode="exterior"
                      value={wizardForm.damageImage}
                      onChange={syncDamageDiagram}
                    />

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Dynamic Damage Details (unlimited rows) + General Note */}
                      <div className="p-4 rounded-2xl border border-border bg-accent/15 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-extrabold text-sm">
                            Tespit Edilen Hasar / Eksik Detayları ({wizardForm.damageDetails.filter((d) => d.trim()).length})
                          </h4>
                          <button
                            type="button"
                            onClick={() =>
                              setWizardForm((prev) => ({ ...prev, damageDetails: [...prev.damageDetails, ''] }))
                            }
                            className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 border border-blue-500/20 text-xs font-bold hover:bg-blue-500 hover:text-white transition-colors"
                          >
                            + Satır Ekle
                          </button>
                        </div>
                        <p className="text-xs text-foreground/60">
                          Şema üzerindeki tüm işaretlemeler otomatik satır olarak eklenir; sınırsız satır veya genel not ekleyebilirsiniz.
                        </p>
                        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                          {wizardForm.damageDetails.map((val, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <span className="text-xs font-black text-foreground/50 w-6 shrink-0">{idx + 1}.</span>
                              <Input
                                value={val}
                                onChange={(e) => {
                                  const next = [...wizardForm.damageDetails];
                                  next[idx] = e.target.value;
                                  setWizardForm((prev) => ({ ...prev, damageDetails: next }));
                                }}
                                placeholder={idx === 0 ? 'Örn: Sağ ön kapıda yüzeysel çizik (Ç)' : ''}
                                className="h-9 text-xs"
                              />
                            </div>
                          ))}
                        </div>

                        <div className="pt-2 border-t border-border/60">
                          <label className="block text-xs font-extrabold mb-1 text-foreground/80">
                            Genel Zimmet / Teslimat Notu (İsteğe Bağlı)
                          </label>
                          <textarea
                            rows={2}
                            value={wizardForm.generalNotes}
                            onChange={(e) => setWizardForm((prev) => ({ ...prev, generalNotes: e.target.value }))}
                            placeholder="Zimmet sırasında eklemek istediğiniz genel açıklama veya uyarıları buraya yazabilirsiniz..."
                            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                          />
                        </div>
                      </div>

                      {/* Tire & Rim Matrix */}
                      <div className="p-4 rounded-2xl border border-border bg-accent/15 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-extrabold text-sm">Lastik ve Jant Durumu</h4>
                          <div className="flex items-center gap-1">
                            {TIRE_SEASONS.map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setWizardForm((prev) => ({ ...prev, tireSeason: s }))}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                  wizardForm.tireSeason === s
                                    ? 'bg-blue-500 text-white border-blue-500'
                                    : 'bg-background border-border text-foreground/70'
                                }`}
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          {TIRE_POSITIONS.map((pos) => {
                            const state = wizardForm.tireDetails[pos.key];
                            return (
                              <div key={pos.key} className="p-2.5 rounded-xl bg-background border border-border space-y-2">
                                <div className="font-extrabold text-xs text-foreground">{pos.label}</div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-1">
                                    <span className="text-[11px] font-bold text-foreground/50 mr-1">Diş:</span>
                                    {TIRE_STATES.map((t) => (
                                      <button
                                        key={t}
                                        type="button"
                                        onClick={() =>
                                          setWizardForm((prev) => ({
                                            ...prev,
                                            tireDetails: {
                                              ...prev.tireDetails,
                                              [pos.key]: { ...prev.tireDetails[pos.key], tire: t },
                                            },
                                          }))
                                        }
                                        className={`px-2 py-1 rounded text-[11px] font-bold border ${
                                          state.tire === t
                                            ? t === 'Değişmeli'
                                              ? 'bg-red-500 text-white border-red-500'
                                              : 'bg-emerald-500 text-white border-emerald-500'
                                            : 'bg-accent/40 border-border text-foreground/70'
                                        }`}
                                      >
                                        {t}
                                      </button>
                                    ))}
                                  </div>

                                  <div className="flex items-center gap-1">
                                    <span className="text-[11px] font-bold text-foreground/50 mr-1">Jant:</span>
                                    {RIM_STATES.map((r) => (
                                      <button
                                        key={r}
                                        type="button"
                                        onClick={() =>
                                          setWizardForm((prev) => ({
                                            ...prev,
                                            tireDetails: {
                                              ...prev.tireDetails,
                                              [pos.key]: { ...prev.tireDetails[pos.key], rim: r },
                                            },
                                          }))
                                        }
                                        className={`px-2 py-1 rounded text-[11px] font-bold border ${
                                          state.rim === r
                                            ? r === 'Çizik'
                                              ? 'bg-orange-500 text-white border-orange-500'
                                              : 'bg-emerald-500 text-white border-emerald-500'
                                            : 'bg-accent/40 border-border text-foreground/70'
                                        }`}
                                      >
                                        {r}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ---------- STEP 4: 28-POSITION TIMESTAMPED VEHICLE PHOTOS ---------- */}
                {wizardStep === 4 && (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-2xl border border-border bg-accent/30 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-extrabold text-sm sm:text-base">
                          4. Araç Başı Fotoğraflama (Otomatik Tarih/Saat Damgalı — 28 Pozisyon)
                        </h3>
                        <p className="text-xs text-foreground/60">
                          Her çekilen fotoğrafa otomatik plaka, pozisyon ve saniye bazlı tarih damgası işlenip arşive kaydedilir.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1.5 rounded-xl bg-background border border-border text-xs font-extrabold">
                          {completedMandatorySlots} / {totalMandatorySlots} Pozisyon ({totalCapturedPhotos} Kare)
                        </span>
                        <div className="flex items-center rounded-xl border border-border bg-background p-0.5 text-xs font-bold">
                          {(['all', 'missing', 'done'] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setPhotoFilter(f)}
                              className={`px-2.5 py-1 rounded-lg ${
                                photoFilter === f ? 'bg-blue-500 text-white' : 'text-foreground/60'
                              }`}
                            >
                              {f === 'all' ? 'Tümü' : f === 'missing' ? 'Eksik' : 'Çekilen'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {PHOTO_CHECKLIST_SECTIONS.map((sec) => {
                      const visibleSlots = sec.slots.filter((slot) => {
                        const count = wizardForm.photoChecklistData[String(slot.id)]?.length || 0;
                        if (photoFilter === 'missing') return count === 0;
                        if (photoFilter === 'done') return count > 0;
                        return true;
                      });
                      if (visibleSlots.length === 0) return null;

                      return (
                        <div key={sec.code} className="space-y-2.5">
                          <h4 className="font-extrabold text-xs sm:text-sm px-3 py-2 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20">
                            {sec.title}
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {visibleSlots.map((slot) => {
                              const entries = wizardForm.photoChecklistData[String(slot.id)] || [];
                              const isUploadingThis = uploadingSlotId === slot.id;
                              return (
                                <div
                                  key={slot.id}
                                  className={`p-3 rounded-2xl border flex flex-col gap-2 justify-between transition-colors ${
                                    entries.length > 0
                                      ? 'border-emerald-500/40 bg-emerald-500/5'
                                      : slot.optionalIfUndamaged
                                        ? 'border-border bg-background'
                                        : 'border-amber-500/30 bg-background'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="text-xs font-extrabold leading-snug">
                                      <span className="text-orange-500 mr-1">#{slot.id}</span>
                                      {slot.label}
                                      {slot.optionalIfUndamaged && (
                                        <span className="block text-[10px] font-semibold text-foreground/50">
                                          (Hasar varsa zorunlu)
                                        </span>
                                      )}
                                    </div>
                                    {entries.length > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-black shrink-0">
                                        {entries.length} ✓
                                      </span>
                                    )}
                                  </div>

                                  {entries.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {entries.map((entry, idx) => (
                                        <div key={entry.url + idx} className="relative group w-16 h-12 rounded-lg overflow-hidden border border-border">
                                          <img
                                            src={resolveAssetUrl(entry.url)}
                                            alt={entry.slotTitle}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-full h-full object-cover"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => removeSlotPhoto(slot.id, idx)}
                                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center opacity-90 hover:opacity-100"
                                            title="Kaldır"
                                          >
                                            <Trash2 className="w-2.5 h-2.5" />
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <label
                                    className={`cursor-pointer w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors ${
                                      isUploadingThis
                                        ? 'bg-blue-500/15 text-blue-600 border-blue-500/30'
                                        : entries.length > 0
                                          ? 'bg-background border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10'
                                          : 'bg-accent/50 border-border hover:bg-accent'
                                    }`}
                                  >
                                    {isUploadingThis ? (
                                      <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Damgalanıyor...
                                      </>
                                    ) : (
                                      <>
                                        <Camera className="w-3.5 h-3.5" />
                                        {entries.length > 0 ? 'Farklı Açı Ekle' : 'Fotoğraf Çek / Yükle'}
                                      </>
                                    )}
                                    <input
                                      type="file"
                                      accept="image/*"
                                      capture="environment"
                                      multiple
                                      disabled={isUploadingThis}
                                      className="hidden"
                                      onChange={(e) => {
                                        handleCaptureSlotPhotos(slot.id, slot.label, e.target.files);
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    {/* Extra Custom Angle Photos Block */}
                    <div className="p-4 rounded-2xl border-2 border-dashed border-blue-500/35 bg-blue-500/5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-extrabold text-sm text-blue-700 dark:text-blue-300">
                            Farklı / Özel Açı Fotoğraf Ekle ({wizardForm.extraPhotosData.length})
                          </h4>
                          <p className="text-xs text-foreground/60">
                            28 standart pozisyon dışında eklemek istediğiniz farklı açıları başlık yazarak ekleyebilirsiniz.
                          </p>
                        </div>
                      </div>

                      {wizardForm.extraPhotosData.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {wizardForm.extraPhotosData.map((extra) => (
                            <div
                              key={extra.id}
                              className="relative w-24 rounded-xl overflow-hidden border border-border bg-background"
                            >
                              <img
                                src={resolveAssetUrl(extra.url)}
                                alt={extra.label}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-16 object-cover"
                              />
                              <div className="p-1 text-[10px] font-bold truncate text-center">{extra.label}</div>
                              <button
                                type="button"
                                onClick={() => removeExtraPhoto(extra.id)}
                                className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center"
                                title="Kaldır"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          value={extraAngleLabel}
                          onChange={(e) => setExtraAngleLabel(e.target.value)}
                          placeholder="Açı açıklaması (örn: Sağ Ön Çamurluk Altı, Tavan Arka Köşe)..."
                          className="h-10 text-xs sm:text-sm flex-1"
                        />
                        <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors">
                          {uploadingSlotId === 'extra' ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" /> Damgalanıyor...
                            </>
                          ) : (
                            <>
                              <Camera className="w-4 h-4" /> Farklı Açı Çek / Yükle
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            multiple
                            disabled={uploadingSlotId === 'extra'}
                            className="hidden"
                            onChange={(e) => {
                              handleCaptureExtraAnglePhotos(e.target.files);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* ---------- STEP 5: TAAHHÜT SUMMARY & DUAL SIGNATURES ---------- */}
                {wizardStep === 5 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-3 rounded-2xl border border-border bg-accent/20">
                        <div className="text-[11px] font-bold text-foreground/50">Plaka & KM</div>
                        <div className="font-black text-sm mt-0.5">{wizardForm.plate}</div>
                        <div className="text-xs font-semibold">{Number(wizardForm.startKm || 0).toLocaleString('tr-TR')} km • {wizardForm.fuelLevel}</div>
                      </div>
                      <div className="p-3 rounded-2xl border border-border bg-accent/20">
                        <div className="text-[11px] font-bold text-foreground/50">Kontrol Listesi</div>
                        <div className="font-black text-sm mt-0.5">24 / 24 İşaretli</div>
                        <div className={`text-xs font-bold ${totalChecklistIssues > 0 ? 'text-red-500' : 'text-emerald-600'}`}>
                          {totalChecklistIssues > 0 ? `${totalChecklistIssues} Eksik/Arıza` : 'Tamamı Sorunsuz'}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl border border-border bg-accent/20">
                        <div className="text-[11px] font-bold text-foreground/50">Hasar & Lastik</div>
                        <div className="font-black text-sm mt-0.5">{wizardForm.damageLogs.length} İşaret</div>
                        <div className="text-xs font-semibold">Mevsim: {wizardForm.tireSeason}</div>
                      </div>
                      <div className="p-3 rounded-2xl border border-border bg-accent/20">
                        <div className="text-[11px] font-bold text-foreground/50">Fotoğraf Arşivi</div>
                        <div className="font-black text-sm mt-0.5">{totalCapturedPhotos} Kare</div>
                        <div className={`text-xs font-bold ${completedMandatorySlots < totalMandatorySlots ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {completedMandatorySlots}/{totalMandatorySlots} Pozisyon
                        </div>
                      </div>
                    </div>

                    {completedMandatorySlots < totalMandatorySlots && (
                      <div className="p-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          27 zorunlu fotoğraf pozisyonundan {totalMandatorySlots - completedMandatorySlots} tanesi henüz çekilmedi. İsterseniz geri dönüp tamamlayabilirsiniz.
                        </span>
                        <button
                          type="button"
                          onClick={() => setWizardStep(4)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-xs font-bold shrink-0"
                        >
                          Fotoğraflara Dön
                        </button>
                      </div>
                    )}

                    <div className="p-3.5 rounded-2xl border border-border bg-amber-500/5 text-xs font-medium leading-relaxed text-foreground/85">
                      {TAAHHUT_TEXT}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <SignaturePad
                        label="TESLİM EDEN (Yetkili / Filo Sorumlusu)"
                        signerName={wizardForm.deliverer}
                        signerTitle={wizardForm.delivererTitle}
                        signedAtLabel={formatTrDateTime()}
                        onSave={(data) => setWizardForm((prev) => ({ ...prev, delivererSignature: data }))}
                      />
                      <SignaturePad
                        label="TESLİM ALAN (Personel / Sürücü)"
                        signerName={wizardForm.personnel}
                        signerTitle={wizardForm.personnelTitle}
                        signedAtLabel={formatTrDateTime()}
                        onSave={(data) => setWizardForm((prev) => ({ ...prev, receiverSignature: data }))}
                      />
                    </div>

                    {/* Optional Receiver Email for Automatic Zimmet Notification */}
                    <div className="p-3.5 rounded-2xl border border-blue-500/25 bg-blue-500/5 space-y-1.5">
                      <label className="block text-xs font-extrabold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5" />
                        Zimmetlenen Kişi E-Posta Adresi (İsteğe Bağlı)
                      </label>
                      <Input
                        type="email"
                        value={wizardForm.receiverEmail}
                        onChange={(e) => setWizardForm((prev) => ({ ...prev, receiverEmail: e.target.value }))}
                        placeholder="ornek@superonline.net (Girilirse zimmet tutanağı PDF'i otomatik gönderilir)"
                        className="h-10 text-xs sm:text-sm"
                      />
                      <p className="text-[11px] text-foreground/60">
                        Zimmet tamamlandığında tutanak PDF&apos;i kayıtlı araç sorumlunuza{wizardForm.receiverEmail.trim() ? `, ${wizardForm.receiverEmail.trim()} adresine` : ''} ve bilgi (CC) olarak <strong>aracbakim@guraks.com.tr</strong> adresine otomatik gönderilir.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Wizard Footer Navigation */}
              <div className="p-4 sm:p-5 border-t border-border bg-accent/20 flex items-center justify-between gap-3 shrink-0">
                {wizardStep > 1 ? (
                  <button
                    type="button"
                    disabled={isSavingWizard}
                    onClick={handlePrevStep}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-background border border-border font-bold text-xs sm:text-sm hover:bg-accent"
                  >
                    <ChevronLeft className="w-4 h-4" /> Önceki
                  </button>
                ) : (
                  <div className="text-xs text-foreground/50 font-semibold hidden sm:block">
                    Adım {wizardStep} / 5
                  </div>
                )}

                {wizardStep < 5 ? (
                  <button
                    type="button"
                    onClick={handleNextStep}
                    className="ml-auto flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-500 text-white font-bold text-xs sm:text-sm shadow-md shadow-blue-500/20 hover:opacity-90"
                  >
                    Sonraki Adım <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSavingWizard}
                    onClick={handleCompleteWizard}
                    className="ml-auto flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm shadow-lg shadow-emerald-600/20"
                  >
                    {isSavingWizard ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Tutanak Oluşturuluyor...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" /> Zimmeti Tamamla ve Tutanağı Oluştur
                      </>
                    )}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================= GENERATED 2-PAGE ZİMMET TUTANAĞI DRAWER ================= */}
      <AnimatePresence>
        {selectedAssignment && (
          <div className="fixed inset-0 z-[1350] print:static flex items-start justify-center overflow-y-auto print:overflow-visible p-2 sm:p-6 print:p-0 bg-background/85 print:bg-white backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              className="w-full max-w-5xl print:max-w-none my-2 print:my-0 space-y-3"
            >
              {lastMailBanner && (
                <div
                  className={`print:hidden max-w-[920px] mx-auto px-4 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${
                    lastMailBanner.sent
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Mail className="w-4 h-4 shrink-0" />
                    {lastMailBanner.text}
                  </span>
                  <button type="button" onClick={() => setLastMailBanner(null)} className="text-xs px-2 py-0.5 rounded hover:bg-black/10">
                    ✕
                  </button>
                </div>
              )}
              <ZimmetTutanagiPrintable
                assignment={selectedAssignment}
                onClose={() => {
                  setSelectedAssignment(null);
                  setLastMailBanner(null);
                }}
                onDelete={isAdmin ? () => handleDeleteAssignment(selectedAssignment) : undefined}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Return Wizard Modal */}
      {isReturnWizardOpen && assignmentToReturn && (
        <ReturnWizardModal
          assignment={assignmentToReturn}
          onComplete={handleCompleteReturn}
          onClose={() => {
            setReturnWizardOpen(false);
            setAssignmentToReturn(null);
          }}
        />
      )}
    </div>
  );
};
