import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '../components/ui/Badge';
import { api } from '../services/api';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Car, Plus, Settings2, Download, UploadCloud, User, FileText, ChevronLeft, ChevronRight, FileSpreadsheet, Filter, Navigation, Power, ExternalLink, Trash2, CheckCircle2, ArrowLeft, RotateCcw, RotateCw, Save, Search, Key, Camera, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel, downloadFileAsPdf, downloadOriginalFile, isPdfFileUrl, isImageFileUrl, rotateImageToBlob } from '../utils/exportUtils';
import { ZimmetTutanagiPrintable } from '../components/ZimmetTutanagiPrintable';
import type { ZimmetPrintableAssignment } from '../components/ZimmetTutanagiPrintable';
import { formatTrDateOnly, formatTrDateTime } from '../utils/zimmetForm';
import {
  PASSIVE_VEHICLE_STATUSES,
  PRESET_VEHICLE_TYPES,
  VEHICLE_STATUS_OPTIONS,
  comparePlates,
  getVehicleStatusBadgeVariant,
  isPassiveVehicle,
  matchesPlateSearch,
} from '../utils/vehicleStatus';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '../store/authStore';

type VehicleDocField = 'registrationDocUrl' | 'insuranceDocUrl' | 'kaskoDocUrl' | 'inspectionDocUrl';

const DOC_UPLOAD_FIELDS: ReadonlyArray<{
  key: VehicleDocField;
  label: string;
  hint: string;
  accept: string;
  subfolder: string;
  colorClass: string;
}> = [
  {
    key: 'registrationDocUrl',
    label: 'Araç Ruhsatı',
    hint: 'Ön ve arka yüz (PDF, JPG, PNG)',
    accept: 'image/*,.pdf',
    subfolder: 'Ruhsat',
    colorClass: 'bg-primary/10 text-primary',
  },
  {
    key: 'insuranceDocUrl',
    label: 'Trafik Sigortası',
    hint: 'Zorunlu trafik sigortası poliçesi (PDF, Görsel)',
    accept: '.pdf,image/*',
    subfolder: 'TrafikSigortasi',
    colorClass: 'bg-blue-500/10 text-blue-500',
  },
  {
    key: 'kaskoDocUrl',
    label: 'Kasko Poliçesi',
    hint: 'Araca ait kasko poliçesi (PDF, Görsel)',
    accept: '.pdf,image/*',
    subfolder: 'Kasko',
    colorClass: 'bg-emerald-500/10 text-emerald-500',
  },
  {
    key: 'inspectionDocUrl',
    label: 'Muayene Belgesi',
    hint: 'TÜVTÜRK araç muayene raporu (PDF, Görsel)',
    accept: '.pdf,image/*',
    subfolder: 'Muayene',
    colorClass: 'bg-orange-500/10 text-orange-500',
  },
];

const EMPTY_DOC_URLS: Record<VehicleDocField, string | null> = {
  registrationDocUrl: null,
  insuranceDocUrl: null,
  kaskoDocUrl: null,
  inspectionDocUrl: null,
};

const PRESET_RENTAL_COMPANIES: ReadonlyArray<string> = [
  'Avis',
  'Budget',
  'Garenta',
  'Hedef Filo',
  'Intercity',
  'Ayvens (LeasePlan)',
  'DRD Filo',
  'Sixt',
  'Enterprise',
  'Otokoç',
  'Zeplin Filo',
  'ALD Automotive',
];

const INITIAL_VEHICLE_FORM = {
  plate: '',
  brand: '',
  vehicleType: '',
  year: '',
  chassis: '',
  engine: '',
  color: '',
  km: '',
  city: '34',
  fuel: 'Dizel',
  gear: 'Otomatik',
  status: 'Boşta',
  insuranceDate: '',
  kaskoDate: '',
  inspectionDate: '',
  manager: '',
  rentalCompany: '',
};

const parsePhotoUrls = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.filter((item): item is string => typeof item === 'string' && item.length > 0);
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string' && item.length > 0) : [];
  } catch {
    return [];
  }
};

const uploadVehicleFile = async (file: File, plate: string, subfolder: string, docName: string): Promise<string> => {
  const safePlate = (plate || 'ARAC').replace(/[^a-zA-Z0-9_-]/g, '_');
  const folderPath = `Araclar/${safePlate}/${subfolder}`;
  const fd = new FormData();
  fd.append('folderPath', folderPath);
  fd.append('plate', plate);
  fd.append('docName', docName);
  fd.append('file', file);
  const query = new URLSearchParams({ folderPath, plate, docName }).toString();
  const res = await api.post(`/upload?${query}`, fd, {
    headers: { 'Content-Type': undefined },
  });
  if (!res.data?.url) {
    throw new Error('Dosya yükleme yanıtı alınamadı.');
  }
  return res.data.url;
};

export const Vehicles = () => {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const navigate = useNavigate();
  const [isAddModalOpen, setAddModalOpen] = useState(false);
  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedVehicle, setSelectedVehicle] = useState<any | null>(null);
  const [isFullscreenGalleryOpen, setFullscreenGalleryOpen] = useState(false);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [isSavingVehicle, setIsSavingVehicle] = useState(false);
  const [docUrls, setDocUrls] = useState<Record<VehicleDocField, string | null>>({ ...EMPTY_DOC_URLS });
  const [pendingDocFiles, setPendingDocFiles] = useState<Partial<Record<VehicleDocField, File | null>>>({});
  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [pendingPhotoFiles, setPendingPhotoFiles] = useState<File[]>([]);
  const [selectedOwnership, setSelectedOwnership] = useState<string>('Özmal (Güraks)');
  const [formValues, setFormValues] = useState({ ...INITIAL_VEHICLE_FORM });
  const [isCustomRentalCompany, setIsCustomRentalCompany] = useState(false);
  const [togglingOpetFuel, setTogglingOpetFuel] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    url: string;
    title: string;
    fileName?: string;
    mimeType?: string;
    revokeOnClose?: boolean;
  } | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [previewRotation, setPreviewRotation] = useState(0);
  const [rotatedPreviewUrl, setRotatedPreviewUrl] = useState<string | null>(null);
  const [galleryRotation, setGalleryRotation] = useState(0);
  const [rotatedGalleryUrl, setRotatedGalleryUrl] = useState<string | null>(null);
  const [isSavingRotation, setIsSavingRotation] = useState(false);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [vehicleAssignments, setVehicleAssignments] = useState<ZimmetPrintableAssignment[]>([]);
  const [isLoadingVehicleAssignments, setIsLoadingVehicleAssignments] = useState(false);
  const [selectedZimmetForm, setSelectedZimmetForm] = useState<ZimmetPrintableAssignment | null>(null);
  const [managerUsers, setManagerUsers] = useState<{ id: string; name: string; username: string; email?: string; role: string }[]>([]);

  const withMediaVersion = (url?: string | null): string => {
    if (!url) return '';
    if (!mediaVersion || url.startsWith('blob:') || url.startsWith('data:')) return url;
    return url.includes('?') ? `${url}&v=${mediaVersion}` : `${url}?v=${mediaVersion}`;
  };

  const uniqueRentalCompanies = Array.from(
    new Set([
      ...PRESET_RENTAL_COMPANIES,
      ...activeVehicles.map((v) => String(v.rentalCompany || '').trim()).filter(Boolean),
    ])
  ).sort((a, b) => a.localeCompare(b, 'tr-TR'));

  const openVehicleForm = (vehicle?: any | null) => {
    if (vehicle) {
      setEditingVehicleId(vehicle.id);
      const ownershipVal = vehicle.ownership || 'Özmal (Güraks)';
      const rentalVal = vehicle.rentalCompany || '';
      setSelectedOwnership(ownershipVal);
      setIsCustomRentalCompany(Boolean(rentalVal) && !uniqueRentalCompanies.includes(rentalVal));
      setFormValues({
        plate: vehicle.plate || '',
        brand: vehicle.brand || '',
        vehicleType: vehicle.vehicleType || '',
        year: vehicle.year ? String(vehicle.year) : '',
        chassis: vehicle.chassis || '',
        engine: vehicle.engine || '',
        color: vehicle.color || '',
        km: String(vehicle.currentKm ?? vehicle.km ?? 0),
        city: vehicle.city || '34',
        fuel: vehicle.fuelType || vehicle.fuel || 'Dizel',
        gear: vehicle.gear || 'Otomatik',
        status: vehicle.status || 'Boşta',
        insuranceDate: vehicle.insuranceDate || '',
        kaskoDate: vehicle.kaskoDate || '',
        inspectionDate: vehicle.inspectionDate || '',
        manager: vehicle.manager || '',
        rentalCompany: rentalVal,
      });
      setDocUrls({
        registrationDocUrl: vehicle.registrationDocUrl || null,
        insuranceDocUrl: vehicle.insuranceDocUrl || null,
        kaskoDocUrl: vehicle.kaskoDocUrl || null,
        inspectionDocUrl: vehicle.inspectionDocUrl || null,
      });
      setExistingPhotos(parsePhotoUrls(vehicle.photoUrls));
    } else {
      setEditingVehicleId(null);
      setSelectedOwnership('Özmal (Güraks)');
      setIsCustomRentalCompany(false);
      setFormValues({ ...INITIAL_VEHICLE_FORM });
      setDocUrls({ ...EMPTY_DOC_URLS });
      setExistingPhotos([]);
    }
    setPendingDocFiles({});
    setPendingPhotoFiles([]);
    setAddModalOpen(true);
  };

  const closeDocumentPreview = () => {
    setPreviewRotation(0);
    setPreviewDoc((prev) => {
      if (prev?.revokeOnClose && prev.url) {
        URL.revokeObjectURL(prev.url);
      }
      return null;
    });
  };

  const openDocumentPreview = (url: string | null | undefined, title: string, pendingFile?: File | null) => {
    setPreviewRotation(0);
    if (pendingFile) {
      const objUrl = URL.createObjectURL(pendingFile);
      setPreviewDoc({
        url: objUrl,
        title,
        fileName: pendingFile.name,
        mimeType: pendingFile.type,
        revokeOnClose: true,
      });
      return;
    }
    if (!url) return;
    setPreviewDoc({ url, title, revokeOnClose: false });
  };

  useEffect(() => {
    let cancelled = false;
    let objUrl: string | null = null;
    const isImgPreview = Boolean(
      previewDoc &&
        (previewDoc.mimeType?.toLowerCase().startsWith('image/') ||
          isImageFileUrl(previewDoc.url, previewDoc.fileName))
    );
    const normalized = ((previewRotation % 360) + 360) % 360;
    if (!previewDoc || !isImgPreview || normalized === 0) {
      setRotatedPreviewUrl(null);
      return;
    }
    rotateImageToBlob(withMediaVersion(previewDoc.url), normalized, previewDoc.mimeType)
      .then(({ blob }) => {
        if (cancelled) return;
        objUrl = URL.createObjectURL(blob);
        setRotatedPreviewUrl(objUrl);
      })
      .catch((err) => {
        console.error('Önizleme döndürme hatası:', err);
        if (!cancelled) setRotatedPreviewUrl(null);
      });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [previewDoc, previewRotation, mediaVersion]);

  useEffect(() => {
    setGalleryRotation(0);
  }, [currentPhotoIndex, isFullscreenGalleryOpen]);

  useEffect(() => {
    let cancelled = false;
    let objUrl: string | null = null;
    const photos = parsePhotoUrls(selectedVehicle?.photoUrls);
    const total = photos.length;
    const safeIdx = total > 0 ? Math.min(currentPhotoIndex, total - 1) : 0;
    const targetUrl = total > 0 ? photos[safeIdx] : '';
    const normalized = ((galleryRotation % 360) + 360) % 360;
    if (!isFullscreenGalleryOpen || !targetUrl || normalized === 0) {
      setRotatedGalleryUrl(null);
      return;
    }
    rotateImageToBlob(withMediaVersion(targetUrl), normalized)
      .then(({ blob }) => {
        if (cancelled) return;
        objUrl = URL.createObjectURL(blob);
        setRotatedGalleryUrl(objUrl);
      })
      .catch((err) => {
        console.error('Galeri döndürme hatası:', err);
        if (!cancelled) setRotatedGalleryUrl(null);
      });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [isFullscreenGalleryOpen, currentPhotoIndex, galleryRotation, selectedVehicle, mediaVersion]);

  const handleSaveRotatedImage = async (
    targetUrl: string,
    rotationDeg: number,
    onDone: () => void,
    mimeHint?: string
  ) => {
    const normalized = ((rotationDeg % 360) + 360) % 360;
    if (normalized === 0 || isSavingRotation) return;
    const cleanTarget = targetUrl.split('?')[0];
    if (!cleanTarget.startsWith('/uploads/')) return;
    setIsSavingRotation(true);
    try {
      const { blob, mimeType } = await rotateImageToBlob(withMediaVersion(cleanTarget), normalized, mimeHint);
      const ext = mimeType === 'image/png' ? 'png' : 'jpg';
      const fd = new FormData();
      fd.append('targetUrl', cleanTarget);
      fd.append('file', blob, `rotated.${ext}`);
      await api.post(`/upload/replace?targetUrl=${encodeURIComponent(cleanTarget)}`, fd, {
        headers: { 'Content-Type': undefined },
      });
      setMediaVersion(Date.now());
      onDone();
    } catch (err) {
      console.error('Görsel yönü kaydedilemedi:', err);
      alert('Görsel yönü kaydedilirken bir hata oluştu.');
    } finally {
      setIsSavingRotation(false);
    }
  };

  const handleDownloadAsPdf = async (
    url: string | null | undefined,
    docLabel: string,
    plate?: string | null,
    pendingFile?: File | null,
    rotationDeg = 0
  ) => {
    if (isDownloadingPdf) return;
    const baseName = `${plate || selectedVehicle?.plate || 'Arac'}_${docLabel}`;
    setIsDownloadingPdf(true);
    let tempObjUrl: string | null = null;
    try {
      const targetUrl = pendingFile ? (tempObjUrl = URL.createObjectURL(pendingFile)) : url;
      if (!targetUrl) return;
      await downloadFileAsPdf(withMediaVersion(targetUrl), baseName, pendingFile?.type, rotationDeg);
    } catch (err) {
      console.error('PDF indirme hatası:', err);
      alert('Belge PDF olarak indirilirken bir hata oluştu.');
    } finally {
      if (tempObjUrl) URL.revokeObjectURL(tempObjUrl);
      setIsDownloadingPdf(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (previewDoc) {
        closeDocumentPreview();
      } else if (isFullscreenGalleryOpen) {
        setFullscreenGalleryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewDoc, isFullscreenGalleryOpen]);

  const [plateSearch, setPlateSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('active');
  const [filterManager, setFilterManager] = useState('all');
  const [filterBrand, setFilterBrand] = useState('all');
  const [filterCity, setFilterCity] = useState('all');

  const uniqueManagers = Array.from(new Set(activeVehicles.map(v => v.manager).filter(Boolean))).sort((a, b) =>
    String(a).localeCompare(String(b), 'tr-TR')
  );
  const uniqueBrands = Array.from(new Set(activeVehicles.map(v => v.brand).filter(Boolean))).sort((a, b) =>
    String(a).localeCompare(String(b), 'tr-TR')
  );
  const passiveVehiclesCount = activeVehicles.filter((v) => isPassiveVehicle(v)).length;

  const filteredVehicles = activeVehicles
    .filter(v => {
      if (!matchesPlateSearch(v.plate, plateSearch)) return false;
      if (filterStatus === 'active' && isPassiveVehicle(v)) return false;
      if (filterStatus === 'passive' && !isPassiveVehicle(v)) return false;
      if (filterStatus !== 'all' && filterStatus !== 'active' && filterStatus !== 'passive' && v.status !== filterStatus) {
        return false;
      }
      if (filterManager !== 'all' && v.manager !== filterManager) return false;
      if (filterBrand !== 'all' && v.brand !== filterBrand) return false;
      if (filterCity !== 'all' && v.city !== filterCity) return false;
      return true;
    })
    .sort((a, b) => comparePlates(a.plate, b.plate));

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        const [vehRes, mgrRes] = await Promise.all([
          api.get('/vehicles'),
          api.get('/users/managers').catch(() => ({ data: [] })),
        ]);
        const list = Array.isArray(vehRes.data) ? vehRes.data : [];
        setActiveVehicles([...list].sort((a, b) => comparePlates(a.plate, b.plate)));
        setManagerUsers(Array.isArray(mgrRes.data) ? mgrRes.data : []);
      } catch (error) {
        console.error('Error fetching vehicles:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchVehicles();
  }, []);

  useEffect(() => {
    const vehicleId = selectedVehicle?.id;
    if (!vehicleId) {
      setVehicleAssignments([]);
      return;
    }
    let active = true;
    setIsLoadingVehicleAssignments(true);
    api
      .get('/assignments', { params: { vehicleId } })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        const mapped: ZimmetPrintableAssignment[] = rows.map((a: any) => ({
          ...a,
          plate: a.plate || a.vehicle?.plate || selectedVehicle.plate || '-',
          vehicleBrand: a.vehicleBrand || a.vehicle?.brand || selectedVehicle.brand || '',
          vehicleModel: a.vehicleModel || a.vehicle?.model || selectedVehicle.model || '',
          vehicleYear: a.vehicleYear || a.vehicle?.year || selectedVehicle.year || '',
          startKm: String(a.startKm ?? ''),
          endKm: a.endKm !== null && a.endKm !== undefined ? String(a.endKm) : null,
        }));
        setVehicleAssignments(mapped);
      })
      .catch(() => {
        if (active) setVehicleAssignments([]);
      })
      .finally(() => {
        if (active) setIsLoadingVehicleAssignments(false);
      });
    return () => {
      active = false;
    };
  }, [selectedVehicle?.id]);

  const CITY_LABELS: Record<string, string> = {
    '34': 'İstanbul',
    '61': 'Trabzon',
    '52': 'Ordu',
    '08': 'Artvin',
    '53': 'Rize',
    '28': 'Giresun',
  };

  const handleExportExcel = () => {
    const headers = [
      'Plaka',
      'Marka / Model',
      'Araç Tipi',
      'Yıl',
      'Şasi No',
      'Motor No',
      'Renk',
      'Güncel KM',
      'İl',
      'Yakıt Tipi',
      'Vites',
      'Mülkiyet',
      'Sorumlu Yönetici',
      'Zimmetli Personel',
      'Durum',
      'Opet Yakıt',
      'Trafik Sigortası Bitiş',
      'Kasko Bitiş',
      'Muayene Bitiş',
    ];
    const data = filteredVehicles.map(v => [
      v.plate,
      v.brand || '-',
      v.vehicleType || '-',
      v.year || '-',
      v.chassis || '-',
      v.engine || '-',
      v.color || '-',
      Number(v.currentKm ?? v.km ?? 0),
      CITY_LABELS[v.city] || v.city || 'Diğer',
      v.fuelType || v.fuel || '-',
      v.gear || '-',
      v.ownership || 'Özmal (Güraks)',
      v.manager || '-',
      v.assignedPersonnel || '-',
      v.status || '-',
      v.opetCanRefuel === true ? 'Açık' : v.opetCanRefuel === false ? 'Kapalı' : '-',
      v.insuranceDate ? new Date(v.insuranceDate).toLocaleDateString('tr-TR') : '-',
      v.kaskoDate ? new Date(v.kaskoDate).toLocaleDateString('tr-TR') : (v.kaskoDocUrl ? 'Yüklü' : 'Eksik'),
      v.inspectionDate ? new Date(v.inspectionDate).toLocaleDateString('tr-TR') : '-',
    ]);
    exportToExcel('Arac_Listesi', headers, data);
  };

  const handleAddVehicle = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSavingVehicle) return;
    setIsSavingVehicle(true);
    const plate = formValues.plate.trim() || '-';

    try {
      const nextDocUrls: Record<VehicleDocField, string | null> = { ...docUrls };
      for (const field of DOC_UPLOAD_FIELDS) {
        const pendingFile = pendingDocFiles[field.key];
        if (pendingFile) {
          nextDocUrls[field.key] = await uploadVehicleFile(pendingFile, plate, field.subfolder, field.label);
        }
      }

      const uploadedPhotoUrls: string[] = [];
      for (const photoFile of pendingPhotoFiles) {
        const uploadedUrl = await uploadVehicleFile(photoFile, plate, 'Fotograflar', 'Arac Fotografi');
        uploadedPhotoUrls.push(uploadedUrl);
      }
      const finalPhotos = [...existingPhotos, ...uploadedPhotoUrls];

      const nextStatus = formValues.status || 'Boşta';
      const vehicleData = {
        plate,
        brand: formValues.brand.trim() || '-',
        vehicleType: formValues.vehicleType.trim() || null,
        year: parseInt(formValues.year, 10) || new Date().getFullYear(),
        chassis: formValues.chassis.trim(),
        engine: formValues.engine.trim(),
        color: formValues.color.trim(),
        city: formValues.city || '34',
        gear: formValues.gear || 'Otomatik',
        ownership: selectedOwnership || 'Özmal (Güraks)',
        rentalCompany: selectedOwnership === 'Kiralık (Dış Firma)' ? (formValues.rentalCompany.trim() || null) : null,
        insuranceDate: formValues.insuranceDate || null,
        kaskoDate: formValues.kaskoDate || null,
        inspectionDate: formValues.inspectionDate || null,
        currentKm: parseInt(formValues.km, 10) || 0,
        fuelType: formValues.fuel || '',
        manager: formValues.manager.trim(),
        status: nextStatus,
        ...(PASSIVE_VEHICLE_STATUSES.includes(nextStatus as (typeof PASSIVE_VEHICLE_STATUSES)[number])
          ? { assignedPersonnel: null }
          : {}),
        registrationDocUrl: nextDocUrls.registrationDocUrl,
        insuranceDocUrl: nextDocUrls.insuranceDocUrl,
        kaskoDocUrl: nextDocUrls.kaskoDocUrl,
        inspectionDocUrl: nextDocUrls.inspectionDocUrl,
        photoUrls: JSON.stringify(finalPhotos),
      };

      if (editingVehicleId) {
        const response = await api.patch(`/vehicles/${editingVehicleId}`, vehicleData);
        setActiveVehicles(prev =>
          prev.map(v => (v.id === editingVehicleId ? response.data : v)).sort((a, b) => comparePlates(a.plate, b.plate))
        );
        setSelectedVehicle(response.data);
        setEditingVehicleId(null);
      } else {
        const response = await api.post('/vehicles', vehicleData);
        setActiveVehicles(prev => [response.data, ...prev].sort((a, b) => comparePlates(a.plate, b.plate)));
      }
      setPendingDocFiles({});
      setPendingPhotoFiles([]);
      setAddModalOpen(false);
    } catch (error) {
      console.error('Error saving vehicle:', error);
      alert('Araç veya belgeler kaydedilirken bir hata oluştu.');
    } finally {
      setIsSavingVehicle(false);
    }
  };

  return (
    <div className={`flex flex-col gap-6 min-h-full pb-10 ${selectedZimmetForm ? 'print:hidden' : ''}`}>
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:border-b print:border-slate-300 print:pb-3">
        <div>
          <h1 className="text-2xl sm:text-3xl print:text-xl font-extrabold tracking-tight flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-primary/10 rounded-xl shrink-0 print:hidden">
              <Car className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
            </div>
            Araç Yönetimi
          </h1>
          <p className="text-sm sm:text-base print:hidden text-foreground/60 font-medium mt-2">Filodaki tüm araçları buradan listeleyebilir ve yeni araç ekleyebilirsiniz.</p>
          <p className="hidden print:block text-xs font-bold text-slate-600 mt-1">
            Toplam Listelenen Araç: {filteredVehicles.length} • Tarih: {new Date().toLocaleDateString('tr-TR')}
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 print:hidden">
          <ExportDropdown 
            onExportPDF={() => window.print()} 
            onExportExcel={handleExportExcel} 
          />
          {isAdmin && (
            <>
              <div className="relative">
                <input 
                  type="file" 
                  accept=".csv" 
                  id="km-upload" 
                  className="hidden" 
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;

                    const reader = new FileReader();
                    reader.onload = (event) => {
                      const csv = event.target?.result as string;
                      const lines = csv.split('\n');
                      const kmUpdates: Record<string, string> = {};
                      lines.forEach((line, index) => {
                        if (index === 0 && (line.toLowerCase().includes('plaka') || line.toLowerCase().includes('km'))) return;
                        const parts = line.split(/[,;]/);
                        if (parts.length >= 2) {
                          const plate = parts[0].trim();
                          const km = parts[1].trim();
                          if (plate && km && !isNaN(Number(km))) {
                            kmUpdates[plate] = km;
                          }
                        }
                      });
                      
                      if (Object.keys(kmUpdates).length > 0) {
                        setActiveVehicles(prev => prev.map(v => {
                          if (kmUpdates[v.plate]) {
                            return { ...v, km: kmUpdates[v.plate] };
                          }
                          return v;
                        }));
                        
                        const savedHistory = localStorage.getItem('filo_monthly_km');
                        const history = savedHistory ? JSON.parse(savedHistory) : [];
                        const dateStr = new Date().toISOString().split('T')[0];
                        
                        const newHistory = Object.entries(kmUpdates).map(([plate, km]) => ({
                            id: Date.now().toString() + Math.random().toString(),
                            plate,
                            km: Number(km),
                            date: dateStr,
                        }));
                        
                        localStorage.setItem('filo_monthly_km', JSON.stringify([...newHistory, ...history]));
                        
                        alert(`${Object.keys(kmUpdates).length} aracın kilometresi başarıyla güncellendi.`);
                      } else {
                        alert("Geçerli bir KM verisi bulunamadı. Lütfen CSV formatını (Plaka, KM) kontrol edin.");
                      }
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                />
                <label 
                  htmlFor="km-upload"
                  className="flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base rounded-xl bg-orange-500 text-white font-bold shadow-lg shadow-orange-500/20 hover:opacity-90 transition-all active:scale-95 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-4 h-4 sm:w-5 sm:h-5" />
                  KM İçe Aktar (CSV)
                </label>
              </div>
              <button 
                onClick={() => openVehicleForm(null)}
                className="flex items-center gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95 whitespace-nowrap"
              >
                <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                Yeni Araç Ekle
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      {activeVehicles.length > 0 && (
        <div className="bg-card p-3 sm:p-4 rounded-2xl border border-border shadow-sm print:hidden grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center justify-between gap-2 text-foreground/60 font-bold text-sm sm:text-base lg:mr-1">
            <span className="flex items-center gap-2">
              <Filter className="w-4 h-4 sm:w-5 sm:h-5" /> Filtreler:
            </span>
            {passiveVehiclesCount > 0 && (
              <button
                type="button"
                onClick={() => setFilterStatus((prev) => (prev === 'passive' ? 'active' : 'passive'))}
                className="text-xs font-bold px-2.5 py-1 rounded-lg bg-accent hover:bg-primary/10 text-foreground/70 hover:text-primary transition-colors lg:hidden"
              >
                {filterStatus === 'passive' ? 'Aktifleri Göster' : `Pasif/Arşiv (${passiveVehiclesCount})`}
              </button>
            )}
          </div>
          <div className="relative sm:flex-1 sm:min-w-[190px]">
            <Search className="w-4 h-4 text-foreground/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={plateSearch}
              onChange={(e) => setPlateSearch(e.target.value)}
              placeholder="Plaka ara (ör: 52 ADF)..."
              className="pl-9 pr-8"
            />
            {plateSearch && (
              <button
                type="button"
                onClick={() => setPlateSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-foreground/50 hover:text-foreground"
                title="Temizle"
              >
                ✕
              </button>
            )}
          </div>
          <div className="sm:flex-1 sm:min-w-[180px]">
            <Select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              options={[
                { label: 'Aktif Araçlar', value: 'active' },
                { label: 'Tüm Araçlar (Aktif + Pasif)', value: 'all' },
                { label: `Satıldı / İade / Pert (${passiveVehiclesCount})`, value: 'passive' },
                ...VEHICLE_STATUS_OPTIONS.map((s) => ({ label: s, value: s })),
              ]}
            />
          </div>
          <div className="sm:flex-1 sm:min-w-[155px]">
            <Select 
              options={[{label: 'Tüm Markalar', value: 'all'}, ...uniqueBrands.map(b => ({label: b as string, value: b as string}))]} 
              value={filterBrand} 
              onChange={(e) => setFilterBrand(e.target.value)} 
            />
          </div>
          <div className="sm:flex-1 sm:min-w-[155px]">
            <Select 
              options={[{label: 'Tüm Yöneticiler', value: 'all'}, ...uniqueManagers.map(m => ({label: m as string, value: m as string}))]} 
              value={filterManager} 
              onChange={(e) => setFilterManager(e.target.value)} 
            />
          </div>
          <div className="sm:flex-1 sm:min-w-[140px]">
            <Select 
              options={[
                { label: 'Tüm İller', value: 'all' },
                { label: 'İstanbul', value: '34' },
                { label: 'Trabzon', value: '61' },
                { label: 'Ordu', value: '52' },
                { label: 'Artvin', value: '08' },
                { label: 'Rize', value: '53' },
                { label: 'Giresun', value: '28' }
              ]} 
              value={filterCity} 
              onChange={(e) => setFilterCity(e.target.value)} 
            />
          </div>
        </div>
      )}

      {/* Cards Area */}
      {activeVehicles.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-border rounded-3xl bg-card/50 p-10 text-center">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6">
            <Car className="w-10 h-10 text-primary" />
          </div>
          <h2 className="text-2xl font-bold mb-2">
            {isAdmin ? 'Henüz Bir Araç Eklenmedi' : 'Size Atanmış Araç Bulunmuyor'}
          </h2>
          <p className="text-foreground/60 max-w-md mx-auto mb-8">
            {isAdmin
              ? 'Sağ üstteki "Yeni Araç Ekle" butonuna tıklayarak filonuza yeni bir araç kazandırabilirsiniz.'
              : 'Görebileceğiniz araçların tanımlanması için Tam Yetkili sistem yöneticinizle görüşebilirsiniz.'}
          </p>
          {isAdmin && (
            <button 
              onClick={() => openVehicleForm(null)}
              className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95 flex items-center gap-2"
            >
              <Plus className="w-5 h-5" />
              İlk Aracı Ekle
            </button>
          )}
        </div>
      ) : filteredVehicles.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-border rounded-3xl bg-card/50 p-10 text-center">
          <h2 className="text-2xl font-bold mb-2">Sonuç Bulunamadı</h2>
          <p className="text-foreground/60">Seçtiğiniz filtrelere uygun araç bulunmuyor.</p>
        </div>
      ) : (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 print:grid-cols-3 gap-6 print:gap-3"
        >
          {filteredVehicles.map((vehicle, idx) => {
            const cardPhotos = parsePhotoUrls(vehicle.photoUrls);
            const passive = isPassiveVehicle(vehicle);
            return (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.03, 0.3) }}
              key={vehicle.id || idx}
              onClick={() => setSelectedVehicle(vehicle)}
              className={`bg-card border border-border rounded-3xl print:rounded-xl overflow-hidden shadow-sm hover:shadow-xl hover:border-primary/50 cursor-pointer transition-all group flex flex-col h-full print-avoid-break ${passive ? 'opacity-80' : ''}`}
            >
              {/* Photo Area (shows first uploaded vehicle photo or placeholder; hidden in print) */}
              <div className="aspect-[4/3] print:aspect-auto print:py-2 print:px-4 print:bg-slate-50 print:border-b print:border-slate-200 bg-accent/50 flex flex-col items-center justify-center relative overflow-hidden">
                {cardPhotos.length > 0 ? (
                  <>
                    <img
                      src={withMediaVersion(cardPhotos[0])}
                      alt={`${vehicle.plate} araç görseli`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 print:hidden"
                    />
                    <span className="absolute bottom-3 right-3 bg-background/85 backdrop-blur-md px-2.5 py-1 rounded-xl text-xs font-bold shadow-sm text-foreground print:hidden">
                      {cardPhotos.length} Fotoğraf
                    </span>
                  </>
                ) : (
                  <>
                    <Car className="w-16 h-16 text-foreground/20 group-hover:scale-110 transition-transform duration-500 print:hidden" />
                    <span className="absolute bottom-3 right-3 bg-background/80 backdrop-blur-md px-3 py-1 rounded-xl text-xs font-bold shadow-sm text-foreground/50 print:hidden">Görsel Yüklenmedi</span>
                  </>
                )}
                <div className="absolute top-3 left-3 print:static flex flex-wrap gap-1.5 print:w-full print:justify-between print:items-center">
                  <Badge variant={getVehicleStatusBadgeVariant(vehicle.status)}>{vehicle.status}</Badge>
                </div>
              </div>
              
              <div className="p-5 flex flex-col flex-1">
                <h3 className="text-xl sm:text-2xl font-black tracking-tight mb-1">{vehicle.plate}</h3>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="text-foreground/60 font-medium text-sm">{vehicle.brand} • {vehicle.year}</p>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {vehicle.vehicleType && (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20">
                        {vehicle.vehicleType}
                      </span>
                    )}
                    {vehicle.tireType && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-accent text-foreground/70">{vehicle.tireType}</span>
                    )}
                  </div>
                </div>
                {vehicle.manager && (
                  <p className="text-xs font-bold text-primary/80 mb-3 truncate">Birim Amiri: {vehicle.manager}</p>
                )}
                
                <div className="mt-auto pt-4 border-t border-border grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-foreground/50 font-bold mb-1 uppercase tracking-wider">KM</p>
                    <p className="font-semibold text-sm">{Number(vehicle.currentKm || vehicle.km || 0).toLocaleString('tr-TR')} km</p>
                  </div>
                  <div>
                    <p className="text-xs text-foreground/50 font-bold mb-1 uppercase tracking-wider">Bölge</p>
                    <p className="font-semibold text-sm">{vehicle.city === '34' ? 'İstanbul' : vehicle.city === '61' ? 'Trabzon' : vehicle.city === '52' ? 'Ordu' : vehicle.city === '08' ? 'Artvin' : vehicle.city === '53' ? 'Rize' : vehicle.city === '28' ? 'Giresun' : vehicle.city || 'Diğer'}</p>
                  </div>
                </div>
              </div>
            </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* Add New Vehicle Modal Overlay (Portal on body above Karne drawer) */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isAddModalOpen && (
            <div className="fixed inset-0 z-[1450] flex items-center justify-center p-2 sm:p-6 print:hidden">
              {/* Backdrop */}
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !isSavingVehicle && setAddModalOpen(false)}
                className="absolute inset-0 bg-background/80 backdrop-blur-sm"
              />
            
            {/* Modal Content */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-card w-full max-w-3xl rounded-2xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col max-h-[92dvh] overflow-hidden"
            >
              <div className="p-4 sm:p-6 border-b border-border flex items-center justify-between bg-accent/30">
                <h2 className="text-lg sm:text-2xl font-bold flex items-center gap-2.5 sm:gap-3">
                  <span className="p-1.5 sm:p-2 bg-primary/10 text-primary rounded-lg"><Plus className="w-5 h-5 sm:w-6 sm:h-6"/></span>
                  {editingVehicleId ? `Araç Düzenle: ${selectedVehicle?.plate || ''}` : 'Yeni Araç Ekle'}
                </h2>
                <button 
                  onClick={() => setAddModalOpen(false)}
                  className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shrink-0"
                >
                  ✕
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar">
                <form id="add-vehicle-form" key={editingVehicleId || 'new'} onSubmit={handleAddVehicle} className="space-y-8 sm:space-y-10">
                  {/* Araç Kimlik Bilgileri */}
                  <div>
                    <h3 className="text-lg font-bold mb-4 flex items-center gap-2 border-b border-border pb-2">
                      <Car className="w-5 h-5 text-primary" />
                      Araç Kimlik Bilgileri
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Plaka *</label>
                        <Input name="plate" value={formValues.plate} onChange={(e) => setFormValues((p) => ({ ...p, plate: e.target.value }))} placeholder="Örn: 34 ABC 123" required />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Marka / Model *</label>
                        <Input name="brand" value={formValues.brand} onChange={(e) => setFormValues((p) => ({ ...p, brand: e.target.value }))} placeholder="Örn: Renault Megane" required />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Araç Tipi (Ruhsat)</label>
                        <Input
                          name="vehicleType"
                          list="vehicle-type-suggestions"
                          value={formValues.vehicleType}
                          onChange={(e) => setFormValues((p) => ({ ...p, vehicleType: e.target.value }))}
                          placeholder="Örn: Kamyonet, Otomobil"
                        />
                        <datalist id="vehicle-type-suggestions">
                          {PRESET_VEHICLE_TYPES.map((vt) => (
                            <option key={vt} value={vt} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Model Yılı *</label>
                        <Input name="year" type="number" value={formValues.year} onChange={(e) => setFormValues((p) => ({ ...p, year: e.target.value }))} placeholder="Örn: 2024" required />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Şasi Numarası</label>
                        <Input name="chassis" value={formValues.chassis} onChange={(e) => setFormValues((p) => ({ ...p, chassis: e.target.value }))} placeholder="Araç şasi no" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Motor Numarası</label>
                        <Input name="engine" value={formValues.engine} onChange={(e) => setFormValues((p) => ({ ...p, engine: e.target.value }))} placeholder="Araç motor no" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Renk</label>
                        <Input name="color" value={formValues.color} onChange={(e) => setFormValues((p) => ({ ...p, color: e.target.value }))} placeholder="Örn: Beyaz" />
                      </div>
                    </div>
                  </div>

                  {/* Operasyonel Bilgiler */}
                  <div>
                    <h3 className="text-lg font-bold mb-4 flex items-center gap-2 border-b border-border pb-2">
                      <Settings2 className="w-5 h-5 text-primary" />
                      Operasyonel Bilgiler
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Güncel Kilometre *</label>
                        <Input name="km" type="number" value={formValues.km} onChange={(e) => setFormValues((p) => ({ ...p, km: e.target.value }))} placeholder="Örn: 15000" required />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Kullanıldığı İl *</label>
                        <Select 
                          name="city"
                          value={formValues.city}
                          onChange={(e) => setFormValues((p) => ({ ...p, city: e.target.value }))}
                          options={[
                            { label: 'İstanbul', value: '34' },
                            { label: 'Trabzon', value: '61' },
                            { label: 'Ordu', value: '52' },
                            { label: 'Artvin', value: '08' },
                            { label: 'Rize', value: '53' },
                            { label: 'Giresun', value: '28' }
                          ]} 
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Yakıt Tipi</label>
                        <Select 
                          name="fuel"
                          value={formValues.fuel}
                          onChange={(e) => setFormValues((p) => ({ ...p, fuel: e.target.value }))}
                          options={[
                            { label: 'Dizel', value: 'Dizel' },
                            { label: 'Benzin', value: 'Benzin' },
                            { label: 'Hibrit', value: 'Hibrit' },
                            { label: 'Elektrik', value: 'Elektrik' }
                          ]} 
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Vites Tipi</label>
                        <Select 
                          name="gear"
                          value={formValues.gear}
                          onChange={(e) => setFormValues((p) => ({ ...p, gear: e.target.value }))}
                          options={[
                            { label: 'Otomatik', value: 'Otomatik' },
                            { label: 'Manuel', value: 'Manuel' }
                          ]} 
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Trafik Sigortası Bitiş Tarihi</label>
                        <Input name="insuranceDate" type="date" value={formValues.insuranceDate} onChange={(e) => setFormValues((p) => ({ ...p, insuranceDate: e.target.value }))} />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Kasko Bitiş Tarihi</label>
                        <Input name="kaskoDate" type="date" value={formValues.kaskoDate} onChange={(e) => setFormValues((p) => ({ ...p, kaskoDate: e.target.value }))} />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Muayene Geçerlilik Tarihi</label>
                        <Input name="inspectionDate" type="date" value={formValues.inspectionDate} onChange={(e) => setFormValues((p) => ({ ...p, inspectionDate: e.target.value }))} />
                      </div>
                    </div>
                  </div>

                  {/* Yetki ve Sorumluluk */}
                  <div>
                    <h3 className="text-lg font-bold mb-4 flex items-center gap-2 border-b border-border pb-2">
                      <User className="w-5 h-5 text-primary" />
                      Yetki ve Sorumluluk
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-accent/20 p-5 rounded-2xl border border-border">
                      <div>
                        <label className="block text-sm font-extrabold mb-2 text-primary">Araç Durumu *</label>
                        <p className="text-xs text-foreground/60 mb-3">Satılan, pert olan veya iade edilen araçların geçmiş kayıtları korunur; evrak alarmı üretmez ve yeni proforma/belge talebi açılmaz.</p>
                        <Select
                          name="status"
                          value={formValues.status}
                          onChange={(e) => setFormValues((p) => ({ ...p, status: e.target.value }))}
                          options={VEHICLE_STATUS_OPTIONS.map((s) => ({ label: s, value: s }))}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-extrabold mb-2 text-primary">Mülkiyet Durumu (Özmal / Kiralık) *</label>
                        <p className="text-xs text-foreground/60 mb-3">Aracın hangi şirkete ait olduğunu veya kiralık olduğunu seçin.</p>
                        <Select 
                          name="ownership"
                          value={selectedOwnership}
                          onChange={(e) => setSelectedOwnership(e.target.value)}
                          options={[
                            { label: 'Özmal (Güraks)', value: 'Özmal (Güraks)' },
                            { label: 'Özmal (İdanet)', value: 'Özmal (İdanet)' },
                            { label: 'Özmal (2A Otopark)', value: 'Özmal (2A Otopark)' },
                            { label: 'Kiralık (Dış Firma)', value: 'Kiralık (Dış Firma)' }
                          ]} 
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-extrabold mb-2 text-primary">Sorumlu Yönetici (Araç Sorumlusu)</label>
                        <p className="text-xs text-foreground/60 mb-3">
                          Sistemdeki Kullanıcı Yönetimi listesinde tanımlı araç sorumluları arasından seçin.
                        </p>
                        {(() => {
                          const hasCurrent =
                            !formValues.manager ||
                            managerUsers.some((u) => u.name.trim().toLocaleLowerCase('tr-TR') === formValues.manager.trim().toLocaleLowerCase('tr-TR'));
                          const selectOptions = [
                            { label: 'Atanmamış (Seçilmedi)', value: '' },
                            ...managerUsers.map((u) => ({
                              label: `${u.name} (${u.role === 'admin' ? 'Tam Yetkili' : 'Araç Sorumlusu'}${u.email ? ` • ${u.email}` : ''})`,
                              value: u.name,
                            })),
                            ...(!hasCurrent
                              ? [{ label: `${formValues.manager} (Mevcut Kayıt)`, value: formValues.manager }]
                              : []),
                          ];
                          return (
                            <Select
                              name="manager"
                              value={formValues.manager}
                              onChange={(e) => setFormValues((p) => ({ ...p, manager: e.target.value }))}
                              options={selectOptions}
                            />
                          );
                        })()}
                      </div>
                      {selectedOwnership === 'Kiralık (Dış Firma)' && (
                        <div className="md:col-span-2 bg-blue-500/10 border border-blue-500/20 p-4 rounded-xl space-y-3">
                          <div>
                            <label className="block text-sm font-extrabold mb-1 text-blue-600">Kiralama Firması *</label>
                            <p className="text-xs text-blue-600/75">Listeden firma seçin veya "Diğer / Yeni Firma Gir" ile farklı bir firma ekleyin.</p>
                          </div>
                          <Select
                            value={isCustomRentalCompany ? '__custom__' : (uniqueRentalCompanies.includes(formValues.rentalCompany) ? formValues.rentalCompany : '')}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__custom__') {
                                setIsCustomRentalCompany(true);
                                setFormValues((p) => ({ ...p, rentalCompany: '' }));
                              } else {
                                setIsCustomRentalCompany(false);
                                setFormValues((p) => ({ ...p, rentalCompany: val }));
                              }
                            }}
                            options={[
                              { label: 'Kiralama Firması Seçiniz...', value: '' },
                              ...uniqueRentalCompanies.map((firm) => ({ label: firm, value: firm })),
                              { label: 'Diğer / Yeni Firma Gir...', value: '__custom__' },
                            ]}
                            required={!isCustomRentalCompany}
                          />
                          {(isCustomRentalCompany || (formValues.rentalCompany && !uniqueRentalCompanies.includes(formValues.rentalCompany))) && (
                            <Input
                              name="rentalCompany"
                              value={formValues.rentalCompany}
                              onChange={(e) => setFormValues((p) => ({ ...p, rentalCompany: e.target.value }))}
                              placeholder="Yeni kiralama firması adını girin..."
                              required
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Görsel ve Belgeler */}
                  <div>
                    <h3 className="text-lg font-bold mb-4 flex items-center gap-2 border-b border-border pb-2">
                      <FileText className="w-5 h-5 text-primary" />
                      Görsel ve Belge Yükleme <span className="text-xs font-normal text-foreground/50 ml-2">(İsteğe Bağlı)</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {DOC_UPLOAD_FIELDS.map((field) => {
                        const pendingFile = pendingDocFiles[field.key];
                        const existingUrl = docUrls[field.key];
                        const hasFile = Boolean(pendingFile || existingUrl);
                        return (
                          <label
                            key={field.key}
                            htmlFor={`doc-upload-${field.key}`}
                            className={`border-2 border-dashed rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer group ${
                              hasFile
                                ? 'border-emerald-500/50 bg-emerald-500/5'
                                : 'border-border hover:bg-accent/50 hover:border-primary/50'
                            }`}
                          >
                            <input
                              id={`doc-upload-${field.key}`}
                              type="file"
                              accept={field.accept}
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0] || null;
                                if (file) {
                                  setPendingDocFiles((prev) => ({ ...prev, [field.key]: file }));
                                }
                                e.target.value = '';
                              }}
                            />
                            <div className="flex items-start gap-3">
                              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${field.colorClass}`}>
                                {hasFile ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <UploadCloud className="w-5 h-5" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h4 className="font-bold text-sm">{field.label}</h4>
                                <p className="text-xs text-foreground/60 truncate">
                                  {pendingFile
                                    ? `Yeni dosya: ${pendingFile.name}`
                                    : existingUrl
                                      ? 'Yüklü belge mevcut'
                                      : field.hint}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <span className="px-3 py-1.5 text-xs font-bold bg-background border border-border rounded-lg group-hover:border-primary/40 transition-colors">
                                {hasFile ? 'Değiştir' : 'Dosya Seç'}
                              </span>
                              {hasFile && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      openDocumentPreview(existingUrl, field.label, pendingFile);
                                    }}
                                    className="px-3 py-1.5 text-xs font-bold bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" /> Önizle
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDownloadingPdf}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleDownloadAsPdf(existingUrl, field.label, selectedVehicle?.plate, pendingFile);
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-bold bg-emerald-500/10 text-emerald-600 rounded-lg hover:bg-emerald-500/20 transition-colors flex items-center gap-1 disabled:opacity-50"
                                  >
                                    <Download className="w-3.5 h-3.5" /> PDF İndir
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setPendingDocFiles((prev) => ({ ...prev, [field.key]: null }));
                                      setDocUrls((prev) => ({ ...prev, [field.key]: null }));
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-bold text-red-500 bg-red-500/10 rounded-lg hover:bg-red-500/20 transition-colors flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> Kaldır
                                  </button>
                                </>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    {/* Araç Fotoğrafları Yükleme */}
                    <div className="mt-4">
                      <label
                        htmlFor="vehicle-photos-upload"
                        className="border-2 border-dashed border-border rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 hover:bg-accent/50 hover:border-primary/50 transition-all cursor-pointer group"
                      >
                        <input
                          type="file"
                          id="vehicle-photos-upload"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            if (files.length > 0) {
                              setPendingPhotoFiles((prev) => [...prev, ...files]);
                            }
                            e.target.value = '';
                          }}
                        />
                        <div className="flex items-center gap-3 text-center sm:text-left">
                          <div className="w-12 h-12 bg-orange-500/10 rounded-xl flex items-center justify-center shrink-0">
                            <Car className="w-6 h-6 text-orange-500" />
                          </div>
                          <div>
                            <h4 className="font-bold text-sm">Araç Fotoğrafları</h4>
                            <p className="text-xs text-foreground/60">
                              {existingPhotos.length + pendingPhotoFiles.length > 0
                                ? `${existingPhotos.length} kayıtlı, ${pendingPhotoFiles.length} yeni fotoğraf eklenecek`
                                : 'Aracın güncel durumunu gösteren fotoğraflar (JPG, PNG, WEBP)'}
                            </p>
                          </div>
                        </div>
                        <span className="px-4 py-2 text-xs font-bold bg-background border border-border rounded-lg group-hover:border-primary/30 transition-colors shrink-0">
                          Fotoğraf Ekle
                        </span>
                      </label>

                      {(existingPhotos.length > 0 || pendingPhotoFiles.length > 0) && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {existingPhotos.map((url, idx) => (
                            <div key={`ex-${idx}`} className="relative group w-20 h-16 rounded-xl overflow-hidden border border-border bg-accent/40">
                              <img src={url} alt={`Araç görseli ${idx + 1}`} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => setExistingPhotos((prev) => prev.filter((_, i) => i !== idx))}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shadow"
                                title="Fotoğrafı kaldır"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                          {pendingPhotoFiles.map((file, idx) => (
                            <div key={`new-${idx}`} className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-primary/40 bg-primary/10 text-xs font-semibold">
                              <span className="max-w-[120px] truncate">{file.name}</span>
                              <button
                                type="button"
                                onClick={() => setPendingPhotoFiles((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-red-500 font-bold hover:text-red-600"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                </form>
              </div>

              <div className="p-4 sm:p-6 border-t border-border bg-accent/30 flex items-center justify-end gap-3 shrink-0">
                <button 
                  type="button"
                  disabled={isSavingVehicle}
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl font-bold bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors text-sm sm:text-base"
                >
                  İptal Et
                </button>
                <button 
                  type="submit"
                  form="add-vehicle-form"
                  disabled={isSavingVehicle}
                  className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl font-bold bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95 disabled:opacity-60 text-sm sm:text-base"
                >
                  {isSavingVehicle ? 'Kaydediliyor...' : (editingVehicleId ? 'Değişiklikleri Kaydet' : 'Aracı Kaydet')}
                </button>
              </div>
            </motion.div>
          </div>
          )}
        </AnimatePresence>,
        document.body
      )}
      {/* Vehicle Detail Slide-over (Drawer) + Fullscreen Gallery (Portaled to body) */}
      {typeof document !== 'undefined' && createPortal(
        <>
          <AnimatePresence>
            {selectedVehicle && (() => {
              const selectedVehiclePhotos = parsePhotoUrls(selectedVehicle.photoUrls);
              const selectedVehiclePassive = isPassiveVehicle(selectedVehicle);
              const missingDocText = selectedVehiclePassive ? 'Belge yüklenmemiş' : 'Belge yüklenmemiş (Eksik)';
              const docRows: ReadonlyArray<{
                key: VehicleDocField;
                title: string;
                subtitle: string;
                url: string | null | undefined;
                iconBg: string;
              }> = [
                {
                  key: 'registrationDocUrl',
                  title: 'Araç Ruhsatı',
                  subtitle: selectedVehicle.registrationDocUrl ? 'Ruhsat belgesi yüklü' : missingDocText,
                  url: selectedVehicle.registrationDocUrl,
                  iconBg: 'bg-primary/10 text-primary',
                },
                {
                  key: 'insuranceDocUrl',
                  title: 'Trafik Sigortası',
                  subtitle: selectedVehicle.insuranceDocUrl
                    ? (selectedVehicle.insuranceDate
                        ? `Bitiş: ${new Date(selectedVehicle.insuranceDate).toLocaleDateString('tr-TR')}`
                        : 'Trafik poliçesi yüklü')
                    : (selectedVehicle.insuranceDate
                        ? `Bitiş: ${new Date(selectedVehicle.insuranceDate).toLocaleDateString('tr-TR')}${selectedVehiclePassive ? '' : ' (Belge Eksik)'}`
                        : missingDocText),
                  url: selectedVehicle.insuranceDocUrl,
                  iconBg: 'bg-blue-500/10 text-blue-500',
                },
                {
                  key: 'kaskoDocUrl',
                  title: 'Kasko Poliçesi',
                  subtitle: selectedVehicle.kaskoDocUrl
                    ? (selectedVehicle.kaskoDate
                        ? `Bitiş: ${new Date(selectedVehicle.kaskoDate).toLocaleDateString('tr-TR')}`
                        : 'Kasko poliçesi yüklü (Bitiş Tarihi Girilmemiş)')
                    : (selectedVehicle.kaskoDate
                        ? `Bitiş: ${new Date(selectedVehicle.kaskoDate).toLocaleDateString('tr-TR')}${selectedVehiclePassive ? '' : ' (Belge Eksik)'}`
                        : missingDocText),
                  url: selectedVehicle.kaskoDocUrl,
                  iconBg: 'bg-emerald-500/10 text-emerald-500',
                },
                {
                  key: 'inspectionDocUrl',
                  title: 'Araç Muayenesi',
                  subtitle: selectedVehicle.inspectionDocUrl
                    ? (selectedVehicle.inspectionDate
                        ? `Bitiş: ${new Date(selectedVehicle.inspectionDate).toLocaleDateString('tr-TR')}`
                        : 'Muayene belgesi yüklü')
                    : (selectedVehicle.inspectionDate
                        ? `Bitiş: ${new Date(selectedVehicle.inspectionDate).toLocaleDateString('tr-TR')}${selectedVehiclePassive ? '' : ' (Belge Eksik)'}`
                        : missingDocText),
                  url: selectedVehicle.inspectionDocUrl,
                  iconBg: 'bg-orange-500/10 text-orange-500',
                },
              ];
              return (
                <div className="fixed inset-0 z-[1350] flex justify-end print:hidden">
                  {/* Backdrop */}
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setSelectedVehicle(null)}
                    className="absolute inset-0 bg-background/80 backdrop-blur-sm"
                  />
            
            {/* Slide-over Panel */}
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-card w-full max-w-3xl h-full border-l border-border shadow-2xl relative z-10 flex flex-col"
            >
              <div className="p-4 sm:p-6 border-b border-border flex items-center justify-between bg-accent/30 sticky top-0 z-20 gap-2">
                <h2 className="text-lg sm:text-2xl font-black flex items-center gap-2.5 sm:gap-3 min-w-0 truncate">
                  <span className="p-1.5 sm:p-2 bg-primary/10 text-primary rounded-xl shrink-0"><Car className="w-5 h-5 sm:w-6 sm:h-6"/></span>
                  <span className="truncate">Araç Karnesi: {selectedVehicle.plate}</span>
                </h2>
                <button 
                  onClick={() => setSelectedVehicle(null)}
                  className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shrink-0"
                >
                  ✕
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar space-y-6 sm:space-y-8">
                
                {/* Image Gallery */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-foreground/80">Araç Fotoğrafları ({selectedVehiclePhotos.length})</h3>
                      {vehicleAssignments.length > 0 && selectedVehiclePhotos.length > 0 && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-600 border border-red-500/25">
                          {formatTrDateOnly(vehicleAssignments[0].startDate)} tarihli zimmette oluşturulan güncel resimlerdir
                        </span>
                      )}
                    </div>
                    {selectedVehiclePhotos.length > 0 && (
                      <button 
                        onClick={() => {
                          setCurrentPhotoIndex(0);
                          setFullscreenGalleryOpen(true);
                        }}
                        className="text-xs font-bold text-primary hover:underline px-2 py-1"
                      >
                        Tam Ekranda Gör
                      </button>
                    )}
                  </div>
                  {selectedVehiclePhotos.length > 0 ? (
                    <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-4 custom-scrollbar">
                      {selectedVehiclePhotos.map((photoUrl, idx) => (
                        <div 
                          key={`${photoUrl}-${idx}`} 
                          onClick={() => {
                            setCurrentPhotoIndex(idx);
                            setFullscreenGalleryOpen(true);
                          }}
                          className="w-44 sm:w-48 h-28 sm:h-32 flex-shrink-0 bg-accent/50 rounded-2xl overflow-hidden border border-border hover:border-primary/60 cursor-pointer transition-all group relative"
                        >
                          <img src={withMediaVersion(photoUrl)} alt={`${selectedVehicle.plate} görseli ${idx + 1}`} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
                      <div className="w-full h-28 bg-accent/30 rounded-2xl flex flex-col items-center justify-center border-2 border-dashed border-border/50 text-center px-4">
                        <Car className="w-7 h-7 text-foreground/25 mb-1.5" />
                        <p className="text-xs font-semibold text-foreground/50">Henüz araç fotoğrafı yüklenmedi</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Stats Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-accent/30 p-3.5 sm:p-4 rounded-2xl text-center">
                    <p className="text-xs text-foreground/50 font-bold mb-1">Durum</p>
                    <Badge variant={getVehicleStatusBadgeVariant(selectedVehicle.status)}>{selectedVehicle.status}</Badge>
                  </div>
                  <div className="bg-accent/30 p-3.5 sm:p-4 rounded-2xl text-center">
                    <p className="text-xs text-foreground/50 font-bold mb-1">Araç Tipi</p>
                    <p className="font-black text-base sm:text-lg truncate px-1">{selectedVehicle.vehicleType || '-'}</p>
                  </div>
                  <div className="bg-accent/30 p-3.5 sm:p-4 rounded-2xl text-center">
                    <p className="text-xs text-foreground/50 font-bold mb-1">Güncel KM</p>
                    <p className="font-black text-base sm:text-lg">{Number(selectedVehicle.currentKm || selectedVehicle.km || 0).toLocaleString('tr-TR')}</p>
                  </div>
                  <div className="bg-accent/30 p-3.5 sm:p-4 rounded-2xl text-center">
                    <p className="text-xs text-foreground/50 font-bold mb-1">Model Yılı</p>
                    <p className="font-black text-base sm:text-lg">{selectedVehicle.year || '-'}</p>
                  </div>
                </div>

                {/* Vehicle Identity */}
                <div>
                  <h3 className="text-lg font-bold mb-4 border-b border-border pb-2 flex items-center gap-2">
                    <Car className="w-5 h-5 text-primary" /> Araç Kimlik Bilgileri
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Plaka</p>
                      <p className="font-extrabold">{selectedVehicle.plate}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl sm:col-span-2">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Marka / Model</p>
                      <p className="font-semibold">{selectedVehicle.brand || '-'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Araç Tipi (Ruhsat)</p>
                      <p className="font-semibold">{selectedVehicle.vehicleType || 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Model Yılı</p>
                      <p className="font-semibold">{selectedVehicle.year || 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Renk</p>
                      <p className="font-semibold">{selectedVehicle.color || 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl sm:col-span-2">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Şasi Numarası</p>
                      <p className="font-semibold font-mono text-sm break-all">{selectedVehicle.chassis || 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Motor Numarası</p>
                      <p className="font-semibold font-mono text-sm break-all">{selectedVehicle.engine || 'Belirtilmemiş'}</p>
                    </div>
                  </div>
                </div>

                {/* Details List */}
                <div>
                  <h3 className="text-lg font-bold mb-4 border-b border-border pb-2 flex items-center gap-2">
                    <Settings2 className="w-5 h-5 text-primary" /> Operasyonel, Tarih ve Mülkiyet Bilgileri
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Sorumlu Yönetici</p>
                      <p className="font-semibold">{selectedVehicle.manager || 'Atanmamış'}</p>
                    </div>
                    {selectedVehicle.assignedPersonnel && (
                      <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                        <p className="text-xs text-blue-600 font-bold mb-1">Zimmetli Personel</p>
                        <p className="font-black text-blue-700">{selectedVehicle.assignedPersonnel}</p>
                      </div>
                    )}
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Kullanıldığı İl</p>
                      <p className="font-semibold">{selectedVehicle.city === '34' ? 'İstanbul' : selectedVehicle.city === '61' ? 'Trabzon' : selectedVehicle.city === '52' ? 'Ordu' : selectedVehicle.city === '08' ? 'Artvin' : selectedVehicle.city === '53' ? 'Rize' : selectedVehicle.city === '28' ? 'Giresun' : selectedVehicle.city || 'Diğer'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Güncel Kilometre</p>
                      <p className="font-semibold">{Number(selectedVehicle.currentKm || selectedVehicle.km || 0).toLocaleString('tr-TR')} KM</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Sonraki Bakım KM</p>
                      <p className="font-semibold">{selectedVehicle.nextMaintenanceKm ? `${Number(selectedVehicle.nextMaintenanceKm).toLocaleString('tr-TR')} KM` : 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Yakıt & Vites Tipi</p>
                      <p className="font-semibold">{selectedVehicle.fuelType || selectedVehicle.fuel || 'Bilinmiyor'} • {selectedVehicle.gear || 'Bilinmiyor'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Lastik Tipi</p>
                      <p className="font-semibold">{selectedVehicle.tireType || 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Trafik Sigortası Bitiş</p>
                      <p className="font-semibold">{selectedVehicle.insuranceDate ? new Date(selectedVehicle.insuranceDate).toLocaleDateString('tr-TR') : 'Girilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Kasko Bitiş</p>
                      <p className="font-semibold">{selectedVehicle.kaskoDate ? new Date(selectedVehicle.kaskoDate).toLocaleDateString('tr-TR') : 'Girilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Muayene Geçerlilik</p>
                      <p className="font-semibold">{selectedVehicle.inspectionDate ? new Date(selectedVehicle.inspectionDate).toLocaleDateString('tr-TR') : 'Girilmemiş'}</p>
                    </div>
                    <div className="p-3.5 bg-background border border-border rounded-xl sm:col-span-2 lg:col-span-3">
                      <p className="text-xs text-primary font-bold mb-1">Mülkiyet Durumu</p>
                      <p className="font-black text-primary">
                        {selectedVehicle.ownership || 'Özmal (Güraks)'}
                        {selectedVehicle.ownership === 'Kiralık (Dış Firma)' && selectedVehicle.rentalCompany && ` (${selectedVehicle.rentalCompany})`}
                      </p>
                    </div>
                    {(selectedVehicle.opetVehicleId || selectedVehicle.opetPlate) && (
                      <div className="p-4 bg-background border border-border rounded-xl col-span-1 sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs text-foreground/50 font-bold mb-1">Opet Otobil Yakıt Durumu</p>
                          <div className="flex items-center gap-2">
                            <Badge variant={selectedVehicle.opetCanRefuel ? 'success' : 'danger'}>
                              {selectedVehicle.opetCanRefuel ? 'Yakıt Alımına Açık' : 'Yakıt Alımına Kapalı'}
                            </Badge>
                            {selectedVehicle.opetPrimaryProduct && (
                              <span className="text-xs font-semibold text-foreground/60">{selectedVehicle.opetPrimaryProduct}</span>
                            )}
                          </div>
                        </div>
                        {isAdmin && (
                          <button
                            disabled={togglingOpetFuel}
                            onClick={async () => {
                              const nextState = !selectedVehicle.opetCanRefuel;
                              if (!window.confirm(`${selectedVehicle.plate} için Opet yakıt alımını ${nextState ? 'AÇMAK' : 'KAPATMAK'} istiyor musunuz?`)) return;
                              setTogglingOpetFuel(true);
                              try {
                                const res = await api.post(`/opet/vehicles/${selectedVehicle.id}/refuel`, {
                                  canRefuel: nextState,
                                  description: nextState ? 'Araç karnesinden açıldı' : 'Araç karnesinden kapatıldı',
                                });
                                if (res.data?.vehicle) {
                                  setSelectedVehicle(res.data.vehicle);
                                  setActiveVehicles((prev) => prev.map((v) => (v.id === res.data.vehicle.id ? res.data.vehicle : v)));
                                }
                              } catch (err: any) {
                                alert(err?.response?.data?.error || 'Opet yakıt durumu güncellenemedi.');
                              } finally {
                                setTogglingOpetFuel(false);
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all disabled:opacity-50 ${
                              selectedVehicle.opetCanRefuel
                                ? 'bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500 hover:text-white'
                                : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30 hover:bg-emerald-500 hover:text-white'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {togglingOpetFuel ? 'İşleniyor...' : selectedVehicle.opetCanRefuel ? 'Yakıtı Kapat' : 'Yakıtı Aç'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Documents Alert */}
                <div>
                  <h3 className="text-lg font-bold mb-4 border-b border-border pb-2 flex items-center gap-2">
                    <FileText className="w-5 h-5 text-primary" /> Belgeler ve Tarihler
                  </h3>
                  <div className="space-y-3">
                    {docRows.map((docRow) => (
                      <div key={docRow.key} className="flex items-center justify-between gap-3 p-4 bg-background border border-border rounded-xl">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${docRow.iconBg}`}>
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-sm">{docRow.title}</p>
                            <p className={`text-xs truncate ${docRow.url || selectedVehiclePassive ? 'text-foreground/60' : 'text-orange-500 font-semibold'}`}>{docRow.subtitle}</p>
                          </div>
                        </div>
                        {docRow.url ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openDocumentPreview(docRow.url, docRow.title)}
                              className="text-xs font-bold bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-colors px-3 py-1.5 rounded-lg border border-primary/25 flex items-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> Görüntüle
                            </button>
                            <button
                              type="button"
                              disabled={isDownloadingPdf}
                              onClick={() => handleDownloadAsPdf(docRow.url, docRow.title, selectedVehicle.plate)}
                              title="PDF olarak indir"
                              className="text-xs font-bold bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500 hover:text-white transition-colors px-2.5 py-1.5 rounded-lg border border-emerald-500/25 flex items-center gap-1 disabled:opacity-50"
                            >
                              <Download className="w-3.5 h-3.5" /> <span className="hidden sm:inline">PDF</span>
                            </button>
                          </div>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            onClick={() => openVehicleForm(selectedVehicle)}
                            className="text-xs font-bold bg-accent hover:bg-accent/80 transition-colors px-3 py-1.5 rounded-lg border border-border shrink-0"
                          >
                            Belge Yükle
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-foreground/40 px-2 shrink-0">Yüklenmemiş</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Zimmet Forms History inside Araç Karnesi */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-border pb-2">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      <Key className="w-5 h-5 text-primary" /> Zimmet Formları ve Tutanaklar ({vehicleAssignments.length})
                    </h3>
                    {!selectedVehiclePassive && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVehicle(null);
                          navigate('/equipment');
                        }}
                        className="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-500/10 text-blue-600 border border-blue-500/25 hover:bg-blue-500 hover:text-white transition-colors"
                      >
                        Zimmetler Sayfasına Git
                      </button>
                    )}
                  </div>

                  {isLoadingVehicleAssignments ? (
                    <div className="p-4 rounded-xl border border-border bg-background text-xs font-bold text-foreground/60 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" /> Zimmet kayıtları yükleniyor...
                    </div>
                  ) : vehicleAssignments.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-border bg-accent/20 text-xs font-semibold text-foreground/55">
                      Bu araç için henüz dijital zimmet tutanağı oluşturulmamış.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {vehicleAssignments.map((asg) => (
                        <div
                          key={asg.id}
                          className="p-3.5 bg-background border border-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-black text-orange-600">{asg.formNo || asg.id.slice(0, 8)}</span>
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-accent text-foreground/80">
                                {asg.operationType || 'Teslim'}
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                                  asg.status === 'Aktif'
                                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/25'
                                    : 'bg-orange-500/10 text-orange-600 border-orange-500/25'
                                }`}
                              >
                                {asg.status === 'Aktif' ? 'Aktif Zimmet' : 'İade Edildi'}
                              </span>
                            </div>
                            <p className="text-sm font-bold truncate">Teslim Alan: {asg.personnel}</p>
                            <p className="text-xs text-foreground/60 font-medium">
                              Tarih: {formatTrDateTime(asg.startDate)} • {Number(asg.startKm || 0).toLocaleString('tr-TR')} KM •{' '}
                              <span className="inline-flex items-center gap-1">
                                <Camera className="w-3 h-3 text-orange-500" /> {asg.totalPhotoCount || 0} Kare
                              </span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedZimmetForm(asg)}
                            className="w-full sm:w-auto shrink-0 px-3.5 py-2 rounded-xl bg-orange-500/10 text-orange-600 border border-orange-500/25 hover:bg-orange-500 hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" /> Zimmet Formunu Görüntüle
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>

              <div className="p-4 sm:p-6 border-t border-border bg-background flex flex-wrap items-center gap-2.5 sm:gap-3">
                {vehicleAssignments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedZimmetForm(vehicleAssignments[0])}
                    className="w-full sm:w-auto sm:flex-1 py-3 px-4 rounded-xl font-bold bg-orange-500/10 text-orange-600 border border-orange-500/25 hover:bg-orange-500 hover:text-white transition-colors flex items-center justify-center gap-2"
                  >
                    <FileText className="w-4 h-4" />
                    Son Zimmet Formu
                  </button>
                )}
                <button 
                  onClick={() => navigate(`/tracking?vehicleId=${selectedVehicle.id}`)}
                  className="w-full sm:w-auto sm:flex-1 py-3 px-4 rounded-xl font-bold bg-primary/10 text-primary border border-primary/25 hover:bg-primary hover:text-primary-foreground transition-colors flex items-center justify-center gap-2">
                  <Navigation className="w-4 h-4" />
                  Canlı Konum / Rota
                </button>
                {isAdmin && (
                  <>
                    <button 
                      onClick={() => openVehicleForm(selectedVehicle)}
                      className="flex-1 py-3 px-4 rounded-xl font-bold border-2 border-border hover:bg-accent transition-colors flex items-center justify-center gap-2">
                      <Settings2 className="w-5 h-5" />
                      Düzenle
                    </button>
                    <button 
                      onClick={async () => {
                        if (!window.confirm(`${selectedVehicle.plate} plakalı aracı silmek istediğinize emin misiniz?`)) return;
                        try {
                          await api.delete(`/vehicles/${selectedVehicle.id}`);
                          setActiveVehicles(prev => prev.filter(v => v.id !== selectedVehicle.id));
                          setSelectedVehicle(null);
                        } catch (err) {
                          console.error('Araç silinemedi:', err);
                          alert('Araç silinirken bir hata oluştu.');
                        }
                      }}
                      className="flex-1 py-3 px-4 rounded-xl font-bold bg-red-500 text-white shadow-lg shadow-red-500/20 hover:opacity-90 transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      Aracı Sil
                    </button>
                  </>
                )}
              </div>
                  </motion.div>
                </div>
              );
            })()}
          </AnimatePresence>

          {/* Fullscreen Slider Gallery Overlay */}
          <AnimatePresence>
            {isFullscreenGalleryOpen && (() => {
              const galleryPhotos = parsePhotoUrls(selectedVehicle?.photoUrls);
              const totalPhotos = galleryPhotos.length;
              const safeIndex = totalPhotos > 0 ? Math.min(currentPhotoIndex, totalPhotos - 1) : 0;
              return (
                <div className="fixed inset-0 z-[1550] flex flex-col items-center justify-between bg-background/95 backdrop-blur-xl p-4 sm:p-10 print:hidden">
                  <div className="w-full max-w-5xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <h2 className="text-base sm:text-2xl font-black text-foreground/80 truncate">
                        {selectedVehicle?.plate} - {totalPhotos > 0 ? `Görsel ${safeIndex + 1} / ${totalPhotos}` : 'Görsel Yok'}
                      </h2>
                      <button
                        onClick={() => setFullscreenGalleryOpen(false)}
                        className="sm:hidden h-9 px-3 flex items-center justify-center gap-1 rounded-xl bg-card border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shadow-xl shrink-0"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {totalPhotos > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setGalleryRotation((r) => (r + 270) % 360)}
                            title="90° Sola Döndür"
                            className="h-10 sm:h-12 px-2.5 sm:px-3 flex items-center justify-center gap-1 rounded-2xl bg-card border border-border hover:bg-accent transition-colors text-xs font-bold shadow-xl"
                          >
                            <RotateCcw className="w-4 h-4" />
                            <span className="hidden md:inline">Sola</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setGalleryRotation((r) => (r + 90) % 360)}
                            title="90° Sağa Döndür"
                            className="h-10 sm:h-12 px-2.5 sm:px-3 flex items-center justify-center gap-1 rounded-2xl bg-card border border-border hover:bg-accent transition-colors text-xs font-bold shadow-xl"
                          >
                            <RotateCw className="w-4 h-4" />
                            <span className="hidden md:inline">Sağa</span>
                          </button>
                          {isAdmin && galleryRotation % 360 !== 0 && galleryPhotos[safeIndex]?.startsWith('/uploads/') && (
                            <button
                              type="button"
                              disabled={isSavingRotation}
                              onClick={() =>
                                handleSaveRotatedImage(galleryPhotos[safeIndex], galleryRotation, () => setGalleryRotation(0))
                              }
                              className="h-10 sm:h-12 px-3 sm:px-4 flex items-center justify-center gap-1.5 rounded-2xl bg-primary text-primary-foreground hover:opacity-90 transition-colors text-xs sm:text-sm font-bold shadow-xl disabled:opacity-50"
                            >
                              <Save className="w-4 h-4" /> {isSavingRotation ? 'Kaydediliyor...' : 'Yönü Kaydet'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isDownloadingPdf}
                            onClick={() => handleDownloadAsPdf(galleryPhotos[safeIndex], `Fotograf_${safeIndex + 1}`, selectedVehicle?.plate, undefined, galleryRotation)}
                            className="h-10 sm:h-12 px-3 sm:px-4 flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 hover:bg-emerald-500 hover:text-white transition-colors text-xs sm:text-sm font-bold shadow-xl disabled:opacity-50"
                          >
                            <Download className="w-4 h-4" /> PDF İndir
                          </button>
                        </>
                      )}
                      <button 
                        onClick={() => setFullscreenGalleryOpen(false)}
                        className="hidden sm:flex h-10 sm:h-12 px-3 sm:px-4 items-center justify-center gap-1.5 rounded-2xl bg-card border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shadow-xl shrink-0"
                      >
                        ✕ <span className="text-xs">Kapat</span>
                      </button>
                    </div>
                  </div>

                  <div className="w-full max-w-5xl flex items-center justify-center gap-4 flex-1 min-h-0 my-4 relative">
                    {totalPhotos > 1 && (
                      <button 
                        onClick={() => setCurrentPhotoIndex(prev => prev > 0 ? prev - 1 : totalPhotos - 1)}
                        className="hidden sm:flex w-12 h-12 lg:w-14 lg:h-14 items-center justify-center rounded-full bg-card border border-border hover:bg-accent hover:text-primary transition-colors font-bold shadow-xl shrink-0"
                      >
                        <ChevronLeft className="w-7 h-7" />
                      </button>
                    )}

                    <AnimatePresence mode="wait">
                      <motion.div 
                        key={safeIndex}
                        initial={{ opacity: 0, x: 50 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -50 }}
                        transition={{ type: "tween", duration: 0.3 }}
                        className="w-full max-w-4xl min-h-[240px] sm:aspect-[16/9] bg-accent/30 rounded-2xl sm:rounded-3xl flex flex-col items-center justify-center border border-border/50 shadow-2xl overflow-hidden"
                      >
                        {totalPhotos > 0 ? (
                          <img src={rotatedGalleryUrl || withMediaVersion(galleryPhotos[safeIndex])} alt={`${selectedVehicle?.plate} görseli ${safeIndex + 1}`} className="w-full h-full object-contain max-h-[75dvh]" />
                        ) : (
                          <div className="p-6 text-center flex flex-col items-center">
                            <Car className="w-16 h-16 sm:w-24 sm:h-24 text-foreground/15 mb-3 sm:mb-4" />
                            <p className="text-base sm:text-xl font-bold text-foreground/30 uppercase tracking-widest mb-2">Görsel Yüklenmedi</p>
                            <p className="text-xs sm:text-sm font-bold text-foreground/50 max-w-md">Düzenle ekranından araca ait fotoğraflar ekleyebilirsiniz.</p>
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>

                    {totalPhotos > 1 && (
                      <button 
                        onClick={() => setCurrentPhotoIndex(prev => prev < totalPhotos - 1 ? prev + 1 : 0)}
                        className="hidden sm:flex w-12 h-12 lg:w-14 lg:h-14 items-center justify-center rounded-full bg-card border border-border hover:bg-accent hover:text-primary transition-colors font-bold shadow-xl shrink-0"
                      >
                        <ChevronRight className="w-7 h-7" />
                      </button>
                    )}
                  </div>
                  
                  {totalPhotos > 1 && (
                    <div className="flex items-center justify-center gap-4 shrink-0">
                      <button 
                        onClick={() => setCurrentPhotoIndex(prev => prev > 0 ? prev - 1 : totalPhotos - 1)}
                        className="sm:hidden w-10 h-10 flex items-center justify-center rounded-full bg-card border border-border hover:bg-accent hover:text-primary transition-colors shadow-md"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <div className="flex gap-2">
                        {galleryPhotos.map((_, idx) => (
                          <div key={idx} className={`h-2 rounded-full transition-all duration-300 ${safeIndex === idx ? 'bg-primary w-8' : 'bg-foreground/20 w-2'}`} />
                        ))}
                      </div>
                      <button 
                        onClick={() => setCurrentPhotoIndex(prev => prev < totalPhotos - 1 ? prev + 1 : 0)}
                        className="sm:hidden w-10 h-10 flex items-center justify-center rounded-full bg-card border border-border hover:bg-accent hover:text-primary transition-colors shadow-md"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </AnimatePresence>
          {/* Zimmet Form Overlay from Araç Karnesi */}
          <AnimatePresence>
            {selectedZimmetForm && (
              <div className="fixed inset-0 z-[1500] print:static flex items-start justify-center overflow-y-auto print:overflow-visible p-2 sm:p-6 print:p-0 bg-background/90 print:bg-white backdrop-blur-sm">
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  className="w-full max-w-5xl print:max-w-none my-2 print:my-0"
                >
                  <ZimmetTutanagiPrintable
                    assignment={selectedZimmetForm}
                    onClose={() => setSelectedZimmetForm(null)}
                    onDelete={
                      isAdmin
                        ? async () => {
                            const label = selectedZimmetForm.formNo || selectedZimmetForm.plate;
                            if (!window.confirm(`${label} zimmet kaydını silmek istediğinize emin misiniz?`)) return;
                            try {
                              await api.delete(`/assignments/${selectedZimmetForm.id}`);
                              setVehicleAssignments((prev) => prev.filter((a) => a.id !== selectedZimmetForm.id));
                              setSelectedZimmetForm(null);
                              const vehRes = await api.get('/vehicles');
                              const list = Array.isArray(vehRes.data) ? vehRes.data : [];
                              setActiveVehicles([...list].sort((a, b) => comparePlates(a.plate, b.plate)));
                              const updatedSelected = list.find((v: any) => v.id === selectedVehicle?.id);
                              if (updatedSelected) setSelectedVehicle(updatedSelected);
                            } catch (err: any) {
                              alert(err?.response?.data?.error || 'Zimmet silinirken bir hata oluştu.');
                            }
                          }
                        : undefined
                    }
                  />
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* Document Preview Modal Overlay (Closable + PDF Download) */}
          <AnimatePresence>
            {previewDoc && (() => {
              const isPdf = Boolean(
                previewDoc.mimeType?.toLowerCase().includes('pdf') ||
                isPdfFileUrl(previewDoc.url, previewDoc.fileName)
              );
              const isImg = Boolean(
                previewDoc.mimeType?.toLowerCase().startsWith('image/') ||
                isImageFileUrl(previewDoc.url, previewDoc.fileName)
              );
              return (
                <div className="fixed inset-0 z-[1600] flex items-center justify-center p-2 sm:p-6 print:hidden">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={closeDocumentPreview}
                    className="absolute inset-0 bg-background/85 backdrop-blur-md"
                  />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 12 }}
                    className="bg-card w-full max-w-5xl h-[92dvh] rounded-2xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col overflow-hidden"
                  >
                    <div className="p-3 sm:p-5 border-b border-border bg-accent/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={closeDocumentPreview}
                            className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-background border border-border hover:bg-accent transition-colors text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0"
                          >
                            <ArrowLeft className="w-4 h-4" /> Geri
                          </button>
                          <h3 className="text-sm sm:text-lg font-extrabold truncate">
                            {selectedVehicle?.plate ? `${selectedVehicle.plate} • ${previewDoc.title}` : previewDoc.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={closeDocumentPreview}
                          className="sm:hidden h-9 px-2.5 rounded-xl bg-background border border-border hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors text-xs font-bold flex items-center gap-1 shrink-0"
                          aria-label="Kapat"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0">
                        {isImg && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewRotation((r) => (r + 270) % 360)}
                              title="90° Sola Döndür"
                              className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-background border border-border hover:bg-accent transition-colors text-xs sm:text-sm font-bold flex items-center gap-1.5"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span className="hidden md:inline">Sola Döndür</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewRotation((r) => (r + 90) % 360)}
                              title="90° Sağa Döndür"
                              className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-background border border-border hover:bg-accent transition-colors text-xs sm:text-sm font-bold flex items-center gap-1.5"
                            >
                              <RotateCw className="w-4 h-4" />
                              <span className="hidden md:inline">Sağa Döndür</span>
                            </button>
                            {isAdmin && previewRotation % 360 !== 0 && !previewDoc.revokeOnClose && previewDoc.url.startsWith('/uploads/') && (
                              <button
                                type="button"
                                disabled={isSavingRotation}
                                onClick={() =>
                                  handleSaveRotatedImage(
                                    previewDoc.url,
                                    previewRotation,
                                    () => setPreviewRotation(0),
                                    previewDoc.mimeType
                                  )
                                }
                                className="h-9 sm:h-10 px-3 rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition-colors text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                              >
                                <Save className="w-4 h-4" />
                                <span>{isSavingRotation ? 'Kaydediliyor...' : 'Yönü Kaydet'}</span>
                              </button>
                            )}
                          </>
                        )}
                        {!isPdf && (
                          <button
                            type="button"
                            disabled={isDownloadingPdf}
                            onClick={() => {
                              if (isDownloadingPdf) return;
                              setIsDownloadingPdf(true);
                              const safeTitle = `${selectedVehicle?.plate || 'Arac'}_${previewDoc.title}`;
                              downloadOriginalFile(withMediaVersion(previewDoc.url), safeTitle, previewRotation)
                                .catch((err) => {
                                  console.error('Dosya indirme hatası:', err);
                                  alert('Dosya indirilirken bir hata oluştu.');
                                })
                                .finally(() => setIsDownloadingPdf(false));
                            }}
                            className="h-9 sm:h-10 px-3 rounded-xl bg-background border border-border hover:bg-accent transition-colors text-xs sm:text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Download className="w-4 h-4" />
                            <span className="hidden sm:inline">Dosya İndir</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isDownloadingPdf}
                          onClick={() => {
                            if (isDownloadingPdf) return;
                            setIsDownloadingPdf(true);
                            const safeTitle = `${selectedVehicle?.plate || 'Arac'}_${previewDoc.title}`;
                            downloadFileAsPdf(withMediaVersion(previewDoc.url), safeTitle, previewDoc.mimeType, previewRotation)
                              .catch((err) => {
                                console.error('PDF indirme hatası:', err);
                                alert('Belge PDF olarak indirilirken bir hata oluştu.');
                              })
                              .finally(() => setIsDownloadingPdf(false));
                          }}
                          className="h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 transition-colors text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                        >
                          <Download className="w-4 h-4" />
                          <span>{isDownloadingPdf ? 'Hazırlanıyor...' : 'PDF İndir'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={closeDocumentPreview}
                          className="hidden sm:flex h-9 sm:h-10 px-3 rounded-xl bg-background border border-border hover:bg-red-500 hover:text-white hover:border-red-500 transition-colors text-xs sm:text-sm font-bold items-center gap-1"
                        >
                          ✕ <span>Kapat</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 bg-accent/20 p-3 sm:p-5 flex flex-col items-center justify-center overflow-auto">
                      {isPdf ? (
                        <div className="w-full h-full flex flex-col gap-2">
                          <iframe
                            src={
                              previewDoc.url.startsWith('blob:') || previewDoc.url.startsWith('data:')
                                ? previewDoc.url
                                : `${previewDoc.url}#view=FitH&navpanes=0`
                            }
                            title={previewDoc.title}
                            className="w-full flex-1 min-h-[360px] rounded-xl border border-border bg-white"
                          />
                          <p className="text-[11px] sm:text-xs text-center text-foreground/60">
                            Mobil cihazda önizleme açılmazsa sağ üstteki <strong>PDF İndir</strong> butonuna dokunabilirsiniz.
                          </p>
                        </div>
                      ) : isImg ? (
                        <img
                          src={rotatedPreviewUrl || withMediaVersion(previewDoc.url)}
                          alt={previewDoc.title}
                          className="max-w-full max-h-full object-contain rounded-xl shadow-lg bg-white"
                        />
                      ) : (
                        <div className="text-center max-w-md p-6 rounded-2xl border border-border bg-card">
                          <FileText className="w-12 h-12 text-primary mx-auto mb-3" />
                          <p className="font-bold mb-1">Önizleme Desteklenmiyor</p>
                          <p className="text-xs text-foreground/60 mb-4">
                            Bu dosya türünü yukarıdaki PDF İndir butonuyla cihazınıza indirebilirsiniz.
                          </p>
                        </div>
                      )}
                    </div>
                  </motion.div>
                </div>
              );
            })()}
          </AnimatePresence>
        </>,
        document.body
      )}

    </div>
  );
};
