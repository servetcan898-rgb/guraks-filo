import React, { useState, useEffect, useCallback } from 'react';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import {
  Fuel as FuelIcon, Car, FileText, Settings2, Filter, Calculator, BarChart,
  RefreshCw, Power, CheckCircle2, AlertTriangle, Receipt, X, ShieldCheck, Info, Link2Off
} from 'lucide-react';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';

interface FuelEntry {
  id: string;
  plate: string;
  date: string;
  liter: number;
  amount: number;
  station: string;
  description: string;
  source?: string | null;
  unitPrice?: number | null;
  odometer?: number | null;
  receiptNr?: string | null;
  productName?: string | null;
  invoicePeriodNr?: string | null;
  isUtts?: boolean | null;
  discountPercent?: number | null;
  discountTl?: number | null;
  netAmount?: number | null;
}

interface MonthlyKM {
  id: string;
  plate: string;
  month: string;
  year: string;
  distance: number;
}

interface OpetConfigState {
  configured: boolean;
  apiUrl?: string;
  username?: string;
  hasPassword?: boolean;
  roleType?: 'fleet' | 'customer' | 'group';
  customerCode?: string;
  fleetCode?: string;
  groupId?: string;
  discountRate?: number;
  discoveredFleets?: { FleetCode: string; FleetName: string }[];
  discoveredGroups?: { RID: string; GroupName: string; GroupCode: string }[];
  tokenActive?: boolean;
  tokenExpiresAt?: number | null;
  lastSyncAt?: string | null;
}

interface OpetInvoiceRow {
  id: string;
  referansNo: string;
  faturaNo?: string | null;
  faturaTarihi: string;
  vadeTarihi?: string | null;
  tutar: number;
  fleetCode?: string | null;
  invoicePeriodNr?: string | null;
  reconciledStatus: string;
  reconciledNote?: string | null;
  matchedReceiptCount: number;
  receiptLitersTotal: number;
  receiptGrossTotal: number;
  receiptDiscountTotal: number;
  receiptNetTotal: number;
  difference: number;
  computedStatus: string;
  effectiveStatus: string;
  receipts: {
    id: string;
    plate: string;
    date: string;
    station: string;
    liters: number;
    amount: number;
    discountTl?: number | null;
    receiptNr?: string | null;
    isUtts?: boolean | null;
  }[];
}

const LIMIT_TYPE_LABELS: Record<number, string> = {
  0: 'Limitsiz',
  1: 'Aylık',
  2: 'Günlük',
  3: 'Esnek',
};

export const Fuel = () => {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';

  const [activeTab, setActiveTab] = useState<'yakit' | 'refuel' | 'invoices' | 'km'>('yakit');
  const [fuelEntries, setFuelEntries] = useState<FuelEntry[]>([]);
  const [monthlyKMs, setMonthlyKMs] = useState<MonthlyKM[]>([]);
  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [opetConfig, setOpetConfig] = useState<OpetConfigState>({ configured: false });
  const [invoices, setInvoices] = useState<OpetInvoiceRow[]>([]);

  // Filters
  const [filterDay, setFilterDay] = useState('all');
  const [filterMonth, setFilterMonth] = useState('all');
  const [filterYear, setFilterYear] = useState(new Date().getFullYear().toString());
  const [filterPlate, setFilterPlate] = useState('all');
  const [filterSource, setFilterSource] = useState<'all' | 'opet' | 'utts' | 'manual'>('all');

  // Refuel tab filters
  const [refuelSearch, setRefuelSearch] = useState('');
  const [refuelFilter, setRefuelFilter] = useState<'all' | 'open' | 'closed' | 'unmatched'>('all');
  const [togglingVehicleId, setTogglingVehicleId] = useState<string | null>(null);
  const [refuelModalVehicle, setRefuelModalVehicle] = useState<any | null>(null);
  const [refuelNote, setRefuelNote] = useState('');

  // Invoices tab states
  const [invoiceYear, setInvoiceYear] = useState(new Date().getFullYear().toString());
  const [invoiceMonth, setInvoiceMonth] = useState('all');
  const [invoiceDay, setInvoiceDay] = useState('all');
  const [isSyncingInvoices, setIsSyncingInvoices] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<OpetInvoiceRow | null>(null);
  const [invoiceNoteDraft, setInvoiceNoteDraft] = useState('');
  const [savingInvoice, setSavingInvoice] = useState(false);

  // Opet Settings & Sync modals
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const [isSyncModalOpen, setSyncModalOpen] = useState(false);
  const [syncDays, setSyncDays] = useState<'7' | '30' | '90'>('30');
  const [importMissingVehicles, setImportMissingVehicles] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSyncingVehicles, setIsSyncingVehicles] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Settings form state
  const [cfgUsername, setCfgUsername] = useState('');
  const [cfgPassword, setCfgPassword] = useState('');
  const [cfgRoleType, setCfgRoleType] = useState<'fleet' | 'customer' | 'group'>('fleet');
  const [cfgFleetCode, setCfgFleetCode] = useState('');
  const [cfgCustomerCode, setCfgCustomerCode] = useState('');
  const [cfgGroupId, setCfgGroupId] = useState('0');
  const [cfgDiscountRate, setCfgDiscountRate] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [showAdvancedCfg, setShowAdvancedCfg] = useState(false);
  const [isSavingCfg, setIsSavingCfg] = useState(false);
  const [cfgError, setCfgError] = useState('');

  const loadAllData = useCallback(async () => {
    try {
      const requests: Promise<any>[] = [
        api.get('/vehicles'),
        api.get('/expenses'),
        api.get('/monthly-km'),
        api.get('/opet/config'),
      ];
      if (isAdmin) {
        requests.push(api.get('/opet/invoices'));
      }
      const results = await Promise.all(requests);
      const [vehRes, expRes, kmRes, cfgRes, invRes] = results;

      setActiveVehicles(vehRes.data || []);
      setFuelEntries(
        (expRes.data || [])
          .filter((e: any) => e.type === 'Yakıt')
          .map((e: any) => ({
            id: e.id,
            plate: e.plate || '-',
            date: e.date,
            liter: Number(e.liters || 0),
            amount: Number(e.amount || 0),
            station: e.station || '',
            description: e.description || '',
            source: e.source || 'manual',
            unitPrice: e.unitPrice ?? null,
            odometer: e.odometer ?? null,
            receiptNr: e.receiptNr ?? null,
            productName: e.productName ?? null,
            invoicePeriodNr: e.invoicePeriodNr ?? null,
            isUtts: e.isUtts ?? null,
            discountPercent: e.discountPercent ?? null,
            discountTl: e.discountTl ?? null,
            netAmount: e.netAmount ?? null,
          }))
      );
      setMonthlyKMs(kmRes.data || []);
      const cfgData: OpetConfigState = cfgRes?.data || { configured: false };
      setOpetConfig(cfgData);
      setDiscountInput(cfgData.discountRate ? String(cfgData.discountRate) : '');
      if (isAdmin && invRes) {
        setInvoices(invRes.data || []);
      }
    } catch (err) {
      console.error('Yakıt verileri yüklenemedi:', err);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const openSettingsModal = () => {
    setCfgUsername(opetConfig.username || '');
    setCfgPassword(opetConfig.hasPassword ? '********' : '');
    setCfgRoleType(opetConfig.roleType || 'fleet');
    setCfgFleetCode(opetConfig.fleetCode || '');
    setCfgCustomerCode(opetConfig.customerCode || '');
    setCfgGroupId(opetConfig.groupId || '0');
    setCfgDiscountRate(opetConfig.discountRate ? String(opetConfig.discountRate) : '');
    setCfgError('');
    setSettingsOpen(true);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setCfgError('');
    setIsSavingCfg(true);
    try {
      const res = await api.post('/opet/config', {
        username: cfgUsername.trim(),
        password: cfgPassword,
        roleType: cfgRoleType,
        fleetCode: cfgFleetCode.trim(),
        customerCode: cfgCustomerCode.trim(),
        groupId: cfgGroupId.trim() || '0',
        discountRate: cfgDiscountRate.trim() ? Number(cfgDiscountRate.replace(',', '.')) || 0 : 0,
      });
      setSettingsOpen(false);
      setBanner({ type: 'success', text: res.data?.message || 'Opet Otobil bağlantısı kaydedildi.' });
      await loadAllData();
    } catch (err: any) {
      setCfgError(err?.response?.data?.error || 'Opet Otobil bağlantısı doğrulanamadı.');
    } finally {
      setIsSavingCfg(false);
    }
  };

  const handleDeleteConfig = async () => {
    if (!window.confirm('Opet Otobil bağlantı bilgilerini kaldırmak istediğinize emin misiniz?')) return;
    try {
      await api.delete('/opet/config');
      setSettingsOpen(false);
      setBanner({ type: 'info', text: 'Opet Otobil bağlantısı kaldırıldı.' });
      await loadAllData();
    } catch (err: any) {
      setCfgError(err?.response?.data?.error || 'Bağlantı kaldırılamadı.');
    }
  };

  const handleSyncFuel = async () => {
    setIsSyncing(true);
    setBanner(null);
    try {
      const toDate = new Date();
      const fromDate = new Date(toDate.getTime() - Number(syncDays) * 86400 * 1000);
      const res = await api.post('/opet/sync', {
        fromDate: fromDate.toISOString(),
        toDate: toDate.toISOString(),
        importMissingVehicles,
      });
      setSyncModalOpen(false);
      setBanner({ type: 'success', text: res.data?.message || 'Opet yakıt fişleri güncellendi.' });
      await loadAllData();
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.error || 'Opet yakıt verileri çekilemedi.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncVehiclesOnly = async () => {
    setIsSyncingVehicles(true);
    setBanner(null);
    try {
      const res = await api.post('/opet/vehicles/sync', { importMissing: false });
      setBanner({ type: 'success', text: res.data?.message || 'Opet araç listesi güncellendi.' });
      await loadAllData();
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.error || 'Opet araç listesi güncellenemedi.',
      });
    } finally {
      setIsSyncingVehicles(false);
    }
  };

  const handleToggleRefuel = async (vehicle: any, targetState: boolean, noteText = '') => {
    setTogglingVehicleId(vehicle.id);
    setBanner(null);
    try {
      const res = await api.post(`/opet/vehicles/${vehicle.id}/refuel`, {
        canRefuel: targetState,
        description: noteText,
      });
      setRefuelModalVehicle(null);
      setRefuelNote('');
      setBanner({ type: 'success', text: res.data?.message || 'Yakıt alım durumu güncellendi.' });
      await loadAllData();
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.error || 'Opet yakıt aç/kapa işlemi başarısız.',
      });
    } finally {
      setTogglingVehicleId(null);
    }
  };

  const handleSyncInvoices = async () => {
    setIsSyncingInvoices(true);
    setBanner(null);
    try {
      const targetYear = invoiceYear === 'all' ? new Date().getFullYear() : Number(invoiceYear) || new Date().getFullYear();
      const res = await api.post('/opet/invoices/sync', { year: targetYear });
      setInvoices(res.data?.invoices || []);
      setBanner({ type: 'success', text: res.data?.message || 'Opet faturaları güncellendi.' });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.error || 'Opet faturaları çekilemedi.',
      });
    } finally {
      setIsSyncingInvoices(false);
    }
  };

  const handleSaveInvoiceStatus = async (inv: OpetInvoiceRow, status: string) => {
    setSavingInvoice(true);
    try {
      const res = await api.patch(`/opet/invoices/${inv.id}`, {
        reconciledStatus: status,
        reconciledNote: invoiceNoteDraft,
      });
      const updatedList: OpetInvoiceRow[] = res.data || [];
      setInvoices(updatedList);
      const refreshed = updatedList.find((x) => x.id === inv.id) || null;
      setSelectedInvoice(refreshed);
      setBanner({ type: 'success', text: `Fatura (${inv.faturaNo || inv.referansNo}) mutabakat durumu kaydedildi.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.error || 'Fatura durumu güncellenemedi.' });
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleApplyDiscountRate = async () => {
    setSavingDiscount(true);
    setBanner(null);
    try {
      const rate = Number(String(discountInput || '0').replace(',', '.')) || 0;
      const res = await api.put('/opet/discount-rate', { discountRate: rate });
      setInvoices(res.data?.invoices || []);
      setBanner({ type: 'success', text: res.data?.message || 'İskonto oranı güncellendi.' });
      await loadAllData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.error || 'İskonto oranı güncellenemedi.' });
    } finally {
      setSavingDiscount(false);
    }
  };

  // Filter Logic
  const filteredFuel = fuelEntries.filter((exp) => {
    const expDate = new Date(exp.date);
    if (filterYear !== 'all' && expDate.getFullYear().toString() !== filterYear) {
      return false;
    }
    if (filterMonth !== 'all' && (expDate.getMonth() + 1).toString() !== filterMonth) {
      return false;
    }
    if (filterDay !== 'all' && expDate.getDate().toString() !== filterDay) {
      return false;
    }
    if (filterPlate !== 'all' && exp.plate !== filterPlate) return false;
    if (filterSource === 'opet' && exp.source !== 'opet') return false;
    if (filterSource === 'utts' && !exp.isUtts) return false;
    if (filterSource === 'manual' && exp.source === 'opet') return false;
    return true;
  });

  const filteredKM = monthlyKMs.filter((km) => {
    if (filterYear !== 'all' && km.year !== filterYear) return false;
    if (filterMonth !== 'all' && km.month !== filterMonth) return false;
    if (filterPlate !== 'all' && km.plate !== filterPlate) return false;
    return true;
  });

  const filteredRefuelVehicles = activeVehicles.filter((v) => {
    const q = refuelSearch.trim().toLowerCase();
    if (q) {
      const hay = `${v.plate} ${v.brand} ${v.manager || ''} ${v.assignedPersonnel || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const isMatched = Boolean(v.opetVehicleId || v.opetPlate);
    if (refuelFilter === 'open') return isMatched && v.opetCanRefuel === true;
    if (refuelFilter === 'closed') return isMatched && v.opetCanRefuel === false;
    if (refuelFilter === 'unmatched') return !isMatched;
    return true;
  });

  // Calculate Stats
  const totalLiters = filteredFuel.reduce((sum, curr) => sum + curr.liter, 0);
  const totalAmount = filteredFuel.reduce((sum, curr) => sum + curr.amount, 0);
  const totalDiscount = filteredFuel.reduce((sum, curr) => sum + Number(curr.discountTl || 0), 0);
  const totalNetAmount = Number((totalAmount - totalDiscount).toFixed(2));
  const totalDistance = filteredKM.reduce((sum, curr) => sum + curr.distance, 0);
  const avgConsumption = totalDistance > 0 ? (totalLiters / (totalDistance / 100)).toFixed(1) : '-';

  // Invoice KPIs
  const filteredInvoices = invoices.filter((inv) => {
    const dt = inv.faturaTarihi || '';
    const invYear = dt.slice(0, 4);
    const invMonth = dt.length >= 7 ? String(parseInt(dt.slice(5, 7), 10)) : '';
    const invDay = dt.length >= 10 ? String(parseInt(dt.slice(8, 10), 10)) : '';
    const matchYear = invoiceYear === 'all' || invYear === invoiceYear;
    const matchMonth = invoiceMonth === 'all' || invMonth === invoiceMonth;
    const matchDay = invoiceDay === 'all' || invDay === invoiceDay;
    return matchYear && matchMonth && matchDay;
  });
  const totalInvoiceAmount = filteredInvoices.reduce((s, i) => s + Number(i.tutar || 0), 0);
  const totalInvoiceReceipts = filteredInvoices.reduce((s, i) => s + Number(i.receiptGrossTotal || 0), 0);
  const totalInvoiceDiscount = filteredInvoices.reduce((s, i) => s + Number(i.receiptDiscountTotal || 0), 0);
  const totalInvoiceNet = filteredInvoices.reduce((s, i) => s + Number(i.receiptNetTotal || 0), 0);
  const matchedInvoicesCount = filteredInvoices.filter(
    (i) => i.effectiveStatus === 'Mutabık' || i.effectiveStatus === 'Onaylandı'
  ).length;
  const mismatchInvoicesCount = filteredInvoices.filter((i) => i.effectiveStatus === 'Fark Var').length;

  const handleExportExcelFuel = () => {
    const headers = ['Tarih', 'Saat', 'Plaka', 'Kaynak', 'UTTS', 'İstasyon', 'Fiş No', 'Litre (LT)', 'Pompa Tutarı (TL)', 'İskonto (TL)', 'Net Tutar (TL)', 'Açıklama'];
    const data = filteredFuel.map((f) => {
      const d = new Date(f.date);
      return [
        d.toLocaleDateString('tr-TR'),
        d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
        f.plate,
        f.source === 'opet' ? 'Opet Otobil' : 'Manuel',
        f.isUtts ? 'UTTS' : '-',
        f.station,
        f.receiptNr || '-',
        f.liter,
        f.amount,
        f.discountTl || 0,
        f.netAmount ?? Math.max(0, f.amount - Number(f.discountTl || 0)),
        f.description,
      ];
    });
    exportToExcel('Yakit_Fisleri', headers, data);
  };

  const handleExportExcelInvoices = () => {
    const headers = [
      'Fatura No',
      'Referans No',
      'Dönem Kodu',
      'Fatura Tarihi',
      'Vade Tarihi',
      'Fatura Tutarı (TL)',
      'Eşleşen Fiş Sayısı',
      'Toplam Litre (LT)',
      'Fiş Brüt (TL)',
      'İskonto (TL)',
      'İskontolu Net (TL)',
      'Fark (TL)',
      'Mutabakat Durumu',
      'Not',
    ];
    const data = filteredInvoices.map((inv) => [
      inv.faturaNo || inv.referansNo,
      inv.referansNo,
      inv.invoicePeriodNr || '-',
      inv.faturaTarihi || '-',
      inv.vadeTarihi || '-',
      Number(inv.tutar || 0),
      inv.matchedReceiptCount,
      Number(inv.receiptLitersTotal || 0),
      Number(inv.receiptGrossTotal || 0),
      Number(inv.receiptDiscountTotal || 0),
      Number(inv.receiptNetTotal || 0),
      Number(inv.difference || 0),
      inv.effectiveStatus,
      inv.reconciledNote || '',
    ]);
    const periodSuffix = [
      invoiceYear === 'all' ? 'Tum_Yillar' : invoiceYear,
      invoiceMonth !== 'all' ? invoiceMonth.padStart(2, '0') : null,
      invoiceDay !== 'all' ? invoiceDay.padStart(2, '0') : null,
    ]
      .filter(Boolean)
      .join('_');
    exportToExcel(`Opet_Fatura_Mutabakati_${periodSuffix}`, headers, data);
  };

  const handleExportExcelRefuel = () => {
    const headers = ['Plaka', 'Marka / Model', 'Birim Amiri', 'Opet Eşleşme', 'Yakıt Durumu', 'Ana Yakıt', 'Limit Tipi'];
    const data = filteredRefuelVehicles.map((v) => {
      const isMatched = Boolean(v.opetVehicleId || v.opetPlate);
      return [
        v.plate,
        v.brand || '-',
        v.manager || '-',
        isMatched ? 'Eşleşti' : 'Eşleşmedi',
        isMatched ? (v.opetCanRefuel ? 'Açık' : 'Kapalı') : '-',
        v.opetPrimaryProduct || v.fuelType || '-',
        v.opetLimitType !== null && v.opetLimitType !== undefined
          ? `${LIMIT_TYPE_LABELS[v.opetLimitType] || 'Limitli'} (${v.opetTotalOrVolume === '0' ? 'Litre' : 'TL'})`
          : '-',
      ];
    });
    exportToExcel('Opet_Yakit_Ac_Kapat_Durumu', headers, data);
  };

  const handleExportExcelKM = () => {
    const headers = ['Yıl', 'Ay', 'Plaka', 'Yapılan Mesafe (KM)'];
    const data = filteredKM.map((km) => [
      km.year,
      months.find((m) => m.value === String(km.month))?.label || km.month,
      km.plate,
      Number(km.distance || 0),
    ]);
    exportToExcel('Aylik_KM_Kayitlari', headers, data);
  };

  const handleActiveTabExcelExport = () => {
    if (activeTab === 'invoices') return handleExportExcelInvoices();
    if (activeTab === 'refuel') return handleExportExcelRefuel();
    if (activeTab === 'km') return handleExportExcelKM();
    return handleExportExcelFuel();
  };

  const days = [
    { label: 'Tüm Günler', value: 'all' },
    ...Array.from({ length: 31 }, (_, idx) => {
      const d = String(idx + 1);
      return { label: d.padStart(2, '0'), value: d };
    }),
  ];
  const months = [
    { label: 'Tüm Aylar', value: 'all' },
    { label: 'Ocak', value: '1' },
    { label: 'Şubat', value: '2' },
    { label: 'Mart', value: '3' },
    { label: 'Nisan', value: '4' },
    { label: 'Mayıs', value: '5' },
    { label: 'Haziran', value: '6' },
    { label: 'Temmuz', value: '7' },
    { label: 'Ağustos', value: '8' },
    { label: 'Eylül', value: '9' },
    { label: 'Ekim', value: '10' },
    { label: 'Kasım', value: '11' },
    { label: 'Aralık', value: '12' },
  ];
  const years = [
    { label: 'Tüm Yıllar', value: 'all' },
    { label: '2027', value: '2027' },
    { label: '2026', value: '2026' },
    { label: '2025', value: '2025' },
    { label: '2024', value: '2024' },
  ];

  const printTabTitles: Record<typeof activeTab, string> = {
    yakit: 'Yakıt Fişleri Raporu',
    refuel: 'Opet Yakıt Aç / Kapat Durum Raporu',
    invoices: 'Opet Fatura Mutabakatı Raporu',
    km: 'Aylık KM Dağılım Raporu',
  };

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
      {/* Print Only Header */}
      <div className="hidden print:block text-center mb-2 border-b-2 border-slate-300 pb-3">
        <h1 className="text-2xl font-black uppercase tracking-wider">Güraks Filo — {printTabTitles[activeTab]}</h1>
        <p className="text-sm font-bold mt-1 text-slate-600">
          {activeTab === 'invoices'
            ? `Dönem: ${invoiceDay !== 'all' ? `${invoiceDay.padStart(2, '0')} ` : ''}${invoiceMonth === 'all' ? 'Tüm Aylar' : months.find((m) => m.value === invoiceMonth)?.label} ${invoiceYear === 'all' ? 'Tüm Yıllar' : invoiceYear} • ${filteredInvoices.length} Fatura`
            : activeTab === 'refuel'
              ? `Listelenen Araç: ${filteredRefuelVehicles.length}`
              : `Dönem: ${filterDay !== 'all' ? `${filterDay.padStart(2, '0')} ` : ''}${filterMonth === 'all' ? 'Tüm Aylar' : months.find((m) => m.value === filterMonth)?.label} ${filterYear === 'all' ? 'Tüm Yıllar' : filterYear}`}{' '}
          • Yazdırma: {new Date().toLocaleDateString('tr-TR')}
        </p>
      </div>

      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-primary/10 rounded-xl shrink-0">
              <FuelIcon className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
            </div>
            Yakıt Yönetimi & Opet Otobil
          </h1>
          <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">
            Araçlarınızın yakıt alımlarını, UTTS fişlerini, Opet yakıt aç/kapat durumunu ve fatura mutabakatını takip edin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {isAdmin && (
            <>
              <button
                onClick={openSettingsModal}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-sm rounded-xl border font-bold transition-all ${
                  opetConfig.configured
                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/20'
                    : 'bg-card text-foreground border-border hover:border-primary'
                }`}
              >
                <Settings2 className="w-4 h-4" />
                {opetConfig.configured ? 'Opet Bağlı' : 'Opet Otobil Bağla'}
              </button>

              <button
                onClick={() => (opetConfig.configured ? setSyncModalOpen(true) : openSettingsModal())}
                disabled={isSyncing}
                className="flex items-center gap-2 px-4 py-2.5 text-sm rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                Opet&apos;ten Yakıt Çek
              </button>
            </>
          )}
          <ExportDropdown
            onExportPDF={() => window.print()}
            onExportExcel={handleActiveTabExcelExport}
          />
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-sm font-bold print:hidden ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
              : banner.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-500'
                : 'bg-blue-500/10 border-blue-500/30 text-blue-500'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : banner.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            ) : (
              <Info className="w-5 h-5 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Opet Status Strip for Admin */}
      {isAdmin && (
        <div className="bg-card px-4 py-3 rounded-2xl border border-border flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-extrabold ${
                opetConfig.configured ? 'bg-emerald-500/10 text-emerald-600' : 'bg-orange-500/10 text-orange-500'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${opetConfig.configured ? 'bg-emerald-500' : 'bg-orange-500'}`} />
              {opetConfig.configured ? 'Opet Otobil Aktif' : 'Opet Otobil Kurulmadı'}
            </span>
            {opetConfig.fleetCode && (
              <span className="text-foreground/70 font-semibold">
                Filo Kodu: <strong className="text-foreground">{opetConfig.fleetCode}</strong>
                {opetConfig.discoveredFleets?.[0]?.FleetName ? ` (${opetConfig.discoveredFleets[0].FleetName})` : ''}
              </span>
            )}
            {opetConfig.lastSyncAt && (
              <span className="text-foreground/50 font-medium">
                Son Eşitleme: {new Date(opetConfig.lastSyncAt).toLocaleString('tr-TR')}
              </span>
            )}
          </div>
          {!opetConfig.configured && (
            <button onClick={openSettingsModal} className="text-primary font-bold hover:underline">
              Kullanıcı adı & şifre ile bağlan →
            </button>
          )}
        </div>
      )}

      {/* Filter Bar (for yakit & km tabs) */}
      {(activeTab === 'yakit' || activeTab === 'km') && (
        <div className="bg-card p-3 sm:p-4 rounded-2xl border border-border shadow-sm print:hidden flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2 text-foreground/60 font-bold w-full sm:w-auto mr-2 text-sm sm:text-base">
            <Filter className="w-4 h-4 sm:w-5 sm:h-5" /> Filtreler:
          </div>
          <div className="w-full sm:w-auto sm:flex-1 sm:min-w-[180px]">
            <Select
              options={[{ label: 'Tüm Araçlar', value: 'all' }, ...activeVehicles.map((v) => ({ label: v.plate, value: v.plate }))]}
              value={filterPlate}
              onChange={(e) => setFilterPlate(e.target.value)}
            />
          </div>
          {activeTab === 'yakit' && (
            <div className="w-full sm:w-44">
              <Select
                options={[
                  { label: 'Tüm Kaynaklar', value: 'all' },
                  { label: 'Sadece Opet Otobil', value: 'opet' },
                  { label: 'Sadece UTTS', value: 'utts' },
                  { label: 'Manuel Kayıtlar', value: 'manual' },
                ]}
                value={filterSource}
                onChange={(e) => setFilterSource(e.target.value as any)}
              />
            </div>
          )}
          {activeTab === 'yakit' && (
            <div className="w-[calc(50%-0.375rem)] sm:w-32">
              <Select options={days} value={filterDay} onChange={(e) => setFilterDay(e.target.value)} />
            </div>
          )}
          <div className="w-[calc(50%-0.375rem)] sm:w-40">
            <Select options={months} value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} />
          </div>
          <div className={`${activeTab === 'yakit' ? 'w-full' : 'w-[calc(50%-0.375rem)]'} sm:w-32`}>
            <Select options={years} value={filterYear} onChange={(e) => setFilterYear(e.target.value)} />
          </div>
        </div>
      )}

      {/* Overview Cards */}
      {(activeTab === 'yakit' || activeTab === 'km') && (
        <div className="grid grid-cols-1 md:grid-cols-3 print:grid-cols-3 gap-4 sm:gap-6 print:gap-3">
          <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
            <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0">
                  <Calculator className="w-5 h-5" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-foreground/80">Toplam Yakıt Hacmi</h3>
              </div>
            </div>
            <p className="text-3xl sm:text-4xl font-black relative z-10">
              {totalLiters.toLocaleString('tr-TR')} <span className="text-lg sm:text-xl font-bold text-foreground/50">LT</span>
            </p>
          </div>

          <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
            <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center shrink-0">
                  <BarChart className="w-5 h-5" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-foreground/80">Toplam Yakıt Gideri</h3>
              </div>
            </div>
            <p className="text-3xl sm:text-4xl font-black text-red-500 relative z-10">
              ₺{(totalDiscount > 0 ? totalNetAmount : totalAmount).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
            </p>
            {totalDiscount > 0 && (
              <p className="text-xs text-emerald-600 font-bold mt-2">
                Pompa: ₺{totalAmount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} • İskonto: -₺{totalDiscount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
              </p>
            )}
          </div>

          <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
            <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center shrink-0">
                  <Car className="w-5 h-5" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-foreground/80">Ortalama Tüketim</h3>
              </div>
            </div>
            <p className="text-3xl sm:text-4xl font-black relative z-10">
              {avgConsumption} <span className="text-lg sm:text-xl font-bold text-foreground/50">L/100km</span>
            </p>
            <p className="text-xs text-foreground/50 mt-2">Ay içindeki toplam mesafe: {totalDistance.toLocaleString('tr-TR')} KM</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-5 border-b border-border pb-3 sm:pb-0 print:hidden">
        <button
          onClick={() => setActiveTab('yakit')}
          className={`py-2 px-3 sm:px-2 sm:pt-0 sm:pb-3 rounded-xl sm:rounded-none font-bold text-xs sm:text-base transition-colors text-center ${
            activeTab === 'yakit'
              ? 'bg-primary/10 text-primary border border-primary/25 sm:bg-transparent sm:border-0 sm:border-b-2 sm:border-primary'
              : 'bg-accent/40 sm:bg-transparent text-foreground/65 sm:text-foreground/50 hover:text-foreground'
          }`}
        >
          Yakıt Fişleri ({filteredFuel.length})
        </button>

        {isAdmin && (
          <>
            <button
              onClick={() => setActiveTab('refuel')}
              className={`py-2 px-3 sm:px-2 sm:pt-0 sm:pb-3 rounded-xl sm:rounded-none font-bold text-xs sm:text-base transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'refuel'
                  ? 'bg-primary/10 text-primary border border-primary/25 sm:bg-transparent sm:border-0 sm:border-b-2 sm:border-primary'
                  : 'bg-accent/40 sm:bg-transparent text-foreground/65 sm:text-foreground/50 hover:text-foreground'
              }`}
            >
              <Power className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Yakıt Aç / Kapat</span>
            </button>
            <button
              onClick={() => setActiveTab('invoices')}
              className={`py-2 px-3 sm:px-2 sm:pt-0 sm:pb-3 rounded-xl sm:rounded-none font-bold text-xs sm:text-base transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'invoices'
                  ? 'bg-primary/10 text-primary border border-primary/25 sm:bg-transparent sm:border-0 sm:border-b-2 sm:border-primary'
                  : 'bg-accent/40 sm:bg-transparent text-foreground/65 sm:text-foreground/50 hover:text-foreground'
              }`}
            >
              <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Fatura Mutabakatı ({filteredInvoices.length})</span>
            </button>
          </>
        )}

        <button
          onClick={() => setActiveTab('km')}
          className={`py-2 px-3 sm:px-2 sm:pt-0 sm:pb-3 rounded-xl sm:rounded-none font-bold text-xs sm:text-base transition-colors text-center ${
            activeTab === 'km'
              ? 'bg-primary/10 text-primary border border-primary/25 sm:bg-transparent sm:border-0 sm:border-b-2 sm:border-primary'
              : 'bg-accent/40 sm:bg-transparent text-foreground/65 sm:text-foreground/50 hover:text-foreground'
          }`}
        >
          Aylık KM Kayıtları
        </button>
      </div>

      {/* TAB 1: Yakıt Fişleri */}
      {activeTab === 'yakit' && (
        <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
          {filteredFuel.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6">
                <FuelIcon className="w-10 h-10 text-primary" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Yakıt Fişi Bulunamadı</h2>
              <p className="text-foreground/60 max-w-md mx-auto mb-6">
                Seçili filtrelere uygun yakıt alım kaydı bulunmuyor. Opet Otobil bağlıysa yukarıdan verileri çekebilirsiniz.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-accent/30 text-foreground/60 text-xs sm:text-sm border-b border-border">
                    <th className="p-4 font-bold">Tarih / Saat</th>
                    <th className="p-4 font-bold">Araç Plakası</th>
                    <th className="p-4 font-bold">Kaynak / UTTS</th>
                    <th className="p-4 font-bold">İstasyon</th>
                    <th className="p-4 font-bold">Ürün / Fiş</th>
                    <th className="p-4 font-bold text-right">Hacim (LT)</th>
                    <th className="p-4 font-bold text-right">Pompa (TL)</th>
                    <th className="p-4 font-bold text-right">İskonto</th>
                    <th className="p-4 font-bold text-right">Net Tutar (TL)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFuel.map((exp) => {
                    const discVal = Number(exp.discountTl || 0);
                    const netVal = exp.netAmount ?? Math.max(0, exp.amount - discVal);
                    return (
                    <tr key={exp.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                      <td className="p-4 font-semibold text-sm">
                        <div>{new Date(exp.date).toLocaleDateString('tr-TR')}</div>
                        <div className="text-xs text-foreground/50 font-medium">
                          {new Date(exp.date).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <Car className="w-4 h-4 text-foreground/50" />
                          <span className="font-bold bg-background border border-border px-2 py-1 rounded-md text-xs">
                            {exp.plate}
                          </span>
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={exp.source === 'opet' ? 'info' : 'default'}>
                            {exp.source === 'opet' ? 'Otobil' : 'Manuel'}
                          </Badge>
                          {exp.isUtts && <Badge variant="success">UTTS</Badge>}
                        </div>
                      </td>
                      <td className="p-4 font-semibold text-sm max-w-[240px] truncate" title={exp.station}>
                        {exp.station || '-'}
                      </td>
                      <td className="p-4 text-xs text-foreground/70 font-semibold">
                        <div>{exp.productName || 'Yakıt'}</div>
                        <div className="text-[11px] text-foreground/50">
                          {exp.receiptNr ? `Fiş #${exp.receiptNr}` : ''}
                          {exp.odometer ? ` • ${exp.odometer.toLocaleString('tr-TR')} KM` : ''}
                        </div>
                      </td>
                      <td className="p-4 font-black text-right">{exp.liter.toLocaleString('tr-TR')} LT</td>
                      <td className="p-4 font-semibold text-right text-foreground/70 text-sm">
                        ₺{exp.amount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="p-4 font-bold text-right text-emerald-600 text-xs sm:text-sm">
                        {discVal > 0 ? (
                          <div>
                            <div>-₺{discVal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</div>
                            {exp.discountPercent ? <div className="text-[10px] opacity-80">%{exp.discountPercent}</div> : null}
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="p-4 font-black text-right text-red-500">
                        ₺{netVal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Panelden Yakıt Aç / Kapat (Admin) */}
      {isAdmin && activeTab === 'refuel' && (
        <div className="flex flex-col gap-4">
          <div className="bg-card p-4 rounded-2xl border border-border shadow-sm flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
              <div className="w-full sm:w-64">
                <Input
                  icon
                  placeholder="Plaka, marka veya sorumlu ara..."
                  value={refuelSearch}
                  onChange={(e) => setRefuelSearch(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-48">
                <Select
                  options={[
                    { label: 'Tüm Araçlar', value: 'all' },
                    { label: 'Yakıt Alımına Açık', value: 'open' },
                    { label: 'Yakıt Alımına Kapalı', value: 'closed' },
                    { label: 'Opet Eşleşmemiş', value: 'unmatched' },
                  ]}
                  value={refuelFilter}
                  onChange={(e) => setRefuelFilter(e.target.value as any)}
                />
              </div>
            </div>
            <button
              onClick={handleSyncVehiclesOnly}
              disabled={isSyncingVehicles || !opetConfig.configured}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent border border-border font-bold text-sm hover:border-primary transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingVehicles ? 'animate-spin' : ''}`} />
              Opet Araç Listesini Güncelle
            </button>
          </div>

          <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
            {filteredRefuelVehicles.length === 0 ? (
              <div className="p-10 text-center text-foreground/60 font-semibold">
                Seçili kritere uygun araç bulunamadı.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse whitespace-nowrap">
                  <thead>
                    <tr className="bg-accent/30 text-foreground/60 text-xs sm:text-sm border-b border-border">
                      <th className="p-4 font-bold">Plaka / Araç</th>
                      <th className="p-4 font-bold">Birim Amiri</th>
                      <th className="p-4 font-bold">Opet Ürün & Limit</th>
                      <th className="p-4 font-bold">Ünite / Grup</th>
                      <th className="p-4 font-bold">Yakıt Durumu</th>
                      <th className="p-4 font-bold text-right print:hidden">Panel İşlemi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRefuelVehicles.map((v) => {
                      const isMatched = Boolean(v.opetVehicleId || v.opetPlate);
                      const canRefuel = v.opetCanRefuel === true;
                      return (
                        <tr key={v.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                          <td className="p-4">
                            <div className="font-black text-sm">{v.plate}</div>
                            <div className="text-xs text-foreground/60">{v.brand}</div>
                          </td>
                          <td className="p-4 text-sm font-semibold">{v.manager || '-'}</td>
                          <td className="p-4 text-xs font-semibold">
                            <div>{v.opetPrimaryProduct || v.fuelType || '-'}</div>
                            <div className="text-foreground/50">
                              {v.opetLimitType !== null && v.opetLimitType !== undefined
                                ? `${LIMIT_TYPE_LABELS[v.opetLimitType] || 'Limitli'} (${v.opetTotalOrVolume === '0' ? 'Litre' : 'TL'})`
                                : 'Opet eşleşmesi yok'}
                            </div>
                          </td>
                          <td className="p-4 text-xs text-foreground/60 font-mono">
                            {isMatched ? (
                              <>
                                <div>Ünite: {v.opetUnitId || '-'}</div>
                                <div>Grup: {v.opetGroupCode || v.opetGroupId || '-'}</div>
                              </>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="p-4">
                            {!isMatched ? (
                              <Badge variant="default">Opet Eşleşmedi</Badge>
                            ) : canRefuel ? (
                              <Badge variant="success">Yakıt Alabilir</Badge>
                            ) : (
                              <Badge variant="danger">Yakıt Kapalı</Badge>
                            )}
                          </td>
                          <td className="p-4 text-right print:hidden">
                            {isMatched ? (
                              <button
                                onClick={() => {
                                  setRefuelModalVehicle(v);
                                  setRefuelNote('');
                                }}
                                disabled={togglingVehicleId === v.id || !opetConfig.configured}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all disabled:opacity-50 ${
                                  canRefuel
                                    ? 'bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500 hover:text-white'
                                    : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30 hover:bg-emerald-500 hover:text-white'
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                                {togglingVehicleId === v.id
                                  ? 'İşleniyor...'
                                  : canRefuel
                                    ? 'Yakıtı Kapat'
                                    : 'Yakıtı Aç'}
                              </button>
                            ) : (
                              <span className="text-xs text-foreground/40 font-semibold">Önce araçları eşitleyin</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Fatura Mutabakatı (Admin) */}
      {isAdmin && activeTab === 'invoices' && (
        <div className="flex flex-col gap-6">
          <div className="bg-card p-4 rounded-2xl border border-border shadow-sm flex flex-col gap-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground/70">Fatura Yılı:</span>
                  <div className="w-36">
                    <Select
                      options={years}
                      value={invoiceYear}
                      onChange={(e) => setInvoiceYear(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground/70">Ay:</span>
                  <div className="w-36">
                    <Select
                      options={months}
                      value={invoiceMonth}
                      onChange={(e) => setInvoiceMonth(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground/70">Gün:</span>
                  <div className="w-36">
                    <Select
                      options={days}
                      value={invoiceDay}
                      onChange={(e) => setInvoiceDay(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 bg-accent/30 px-3 py-1.5 rounded-xl border border-border">
                  <span className="text-xs font-bold text-foreground/70 whitespace-nowrap">İskonto (%):</span>
                  <input
                    type="text"
                    placeholder="7.5"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-16 bg-background border border-border rounded-lg px-2 py-1 text-xs font-black text-center outline-none focus:border-primary"
                  />
                  <button
                    onClick={handleApplyDiscountRate}
                    disabled={savingDiscount}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingDiscount ? '...' : 'Uygula'}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <ExportDropdown onExportPDF={() => window.print()} onExportExcel={handleExportExcelInvoices} />
                <button
                  onClick={handleSyncInvoices}
                  disabled={isSyncingInvoices || !opetConfig.configured}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-lg shadow-primary/20 hover:opacity-90 transition-all disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingInvoices ? 'animate-spin' : ''}`} />
                  {isSyncingInvoices ? 'Faturalar Çekiliyor...' : 'Opet Faturalarını Çek'}
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-foreground/60 font-medium pt-2 border-t border-border/60">
              <Info className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>
                Fatura Mutabakatı son 90 günlük dönemle (01.09.2026) başlar; gelecek gün ve aylar üzerine eklenir. Opet&apos;ten çekilen tüm yakıt fişleri 90 günü geçse dahi sistemde kalıcı olarak saklanır.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-4 print:gap-3">
            <div className="bg-card p-5 rounded-3xl border border-border">
              <p className="text-xs font-bold text-foreground/60 mb-1">Opet Fatura Toplamı</p>
              <p className="text-2xl font-black text-foreground">
                ₺{totalInvoiceAmount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="bg-card p-5 rounded-3xl border border-border">
              <p className="text-xs font-bold text-foreground/60 mb-1">
                {totalInvoiceDiscount > 0 ? 'İskontolu Fiş Toplamı' : 'Eşleşen Yakıt Fişi Toplamı'}
              </p>
              <p className="text-2xl font-black text-blue-500">
                ₺{(totalInvoiceDiscount > 0 ? totalInvoiceNet : totalInvoiceReceipts).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
              </p>
              {totalInvoiceDiscount > 0 && (
                <p className="text-xs font-bold text-emerald-600 mt-1">
                  Brüt: ₺{totalInvoiceReceipts.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} • İskonto: -₺{totalInvoiceDiscount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                </p>
              )}
            </div>
            <div className="bg-card p-5 rounded-3xl border border-border">
              <p className="text-xs font-bold text-foreground/60 mb-1">Mutabık Fatura</p>
              <p className="text-2xl font-black text-emerald-600">{matchedInvoicesCount}</p>
            </div>
            <div className="bg-card p-5 rounded-3xl border border-border">
              <p className="text-xs font-bold text-foreground/60 mb-1">Fark Tespit Edilen</p>
              <p className="text-2xl font-black text-red-500">{mismatchInvoicesCount}</p>
            </div>
          </div>

          <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
            {filteredInvoices.length === 0 ? (
              <div className="p-10 text-center flex flex-col items-center">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
                  <Receipt className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-xl font-bold mb-1">
                  {invoices.length === 0 ? 'Seçili Dönem İçin Henüz Kesilmiş Fatura Yok' : 'Filtreye Uygun Fatura Bulunamadı'}
                </h2>
                <p className="text-sm text-foreground/60 max-w-md">
                  {invoices.length === 0
                    ? '01.09.2026 ve sonrası (son 90 günlük) Opet dönem faturalarını çekmek için "Opet Faturalarını Çek" butonunu kullanabilirsiniz.'
                    : 'Seçili yıl veya ay filtresine ait fatura bulunamadı. Filtreleri değiştirerek diğer dönemleri görüntüleyebilirsiniz.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse whitespace-nowrap">
                  <thead>
                    <tr className="bg-accent/30 text-foreground/60 text-xs sm:text-sm border-b border-border">
                      <th className="p-4 font-bold">Fatura / Referans</th>
                      <th className="p-4 font-bold">Dönem</th>
                      <th className="p-4 font-bold">Fatura / Vade Tarihi</th>
                      <th className="p-4 font-bold text-right">Fatura Tutarı</th>
                      <th className="p-4 font-bold text-right">Fiş Brüt</th>
                      <th className="p-4 font-bold text-right">İskonto</th>
                      <th className="p-4 font-bold text-right">İskontolu Net</th>
                      <th className="p-4 font-bold text-right">Fark</th>
                      <th className="p-4 font-bold">Mutabakat</th>
                      <th className="p-4 font-bold text-right print:hidden">Detay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                        <td className="p-4">
                          <div className="font-black text-sm">{inv.faturaNo || inv.referansNo}</div>
                          <div className="text-xs text-foreground/50">Ref: {inv.referansNo}</div>
                        </td>
                        <td className="p-4 font-mono text-xs font-bold">{inv.invoicePeriodNr || '-'}</td>
                        <td className="p-4 text-xs font-semibold">
                          <div>{inv.faturaTarihi ? new Date(inv.faturaTarihi).toLocaleDateString('tr-TR') : '-'}</div>
                          {inv.vadeTarihi && (
                            <div className="text-foreground/50">Vade: {new Date(inv.vadeTarihi).toLocaleDateString('tr-TR')}</div>
                          )}
                        </td>
                        <td className="p-4 font-black text-right">
                          ₺{inv.tutar.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-4 text-right text-sm font-bold">
                          <div>₺{inv.receiptGrossTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</div>
                          <div className="text-[11px] text-foreground/50">
                            {inv.matchedReceiptCount} fiş • {inv.receiptLitersTotal.toLocaleString('tr-TR')} LT
                          </div>
                        </td>
                        <td className="p-4 text-right text-xs font-bold text-emerald-600">
                          {inv.receiptDiscountTotal > 0 ? `-₺${inv.receiptDiscountTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}` : '-'}
                        </td>
                        <td className="p-4 text-right font-black text-sm text-blue-500">
                          ₺{inv.receiptNetTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                        </td>
                        <td
                          className={`p-4 text-right font-black text-sm ${
                            Math.abs(inv.difference) <= 2 ? 'text-emerald-600' : 'text-red-500'
                          }`}
                        >
                          ₺{inv.difference.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-4">
                          <Badge
                            variant={
                              inv.effectiveStatus === 'Mutabık'
                                ? 'success'
                                : inv.effectiveStatus === 'Onaylandı'
                                  ? 'info'
                                  : inv.effectiveStatus === 'Fark Var'
                                    ? 'danger'
                                    : 'warning'
                            }
                          >
                            {inv.effectiveStatus}
                          </Badge>
                        </td>
                        <td className="p-4 text-right print:hidden">
                          <button
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setInvoiceNoteDraft(inv.reconciledNote || '');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-accent border border-border hover:border-primary transition-colors"
                          >
                            Fişleri İncele
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Aylık KM */}
      {activeTab === 'km' && (
        <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between bg-accent/20">
            <h3 className="font-bold flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" /> Ay İçinde Yapılan KM Dağılımı
            </h3>
          </div>
          {filteredKM.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6">
                <BarChart className="w-10 h-10 text-primary" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Aylık KM Verisi Yok</h2>
              <p className="text-foreground/60 max-w-md mx-auto mb-8">
                Araçların o ay ne kadar yol yaptığını sisteme girerek yakıt tüketimi hesaplamalarını başlatabilirsiniz.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-accent/30 text-foreground/60 text-sm border-b border-border">
                    <th className="p-4 font-bold">Dönem</th>
                    <th className="p-4 font-bold">Araç Plakası</th>
                    <th className="p-4 font-bold text-right">Yapılan Mesafe (KM)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredKM.map((km) => (
                    <tr key={km.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                      <td className="p-4 font-semibold text-sm">
                        {km.month} / {km.year}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <Car className="w-4 h-4 text-foreground/50" />
                          <span className="font-bold bg-background border border-border px-2 py-1 rounded-md text-xs">
                            {km.plate}
                          </span>
                        </div>
                      </td>
                      <td className="p-4 font-black text-right">{km.distance.toLocaleString('tr-TR')} KM</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: Opet Otobil Ayarları */}
      <AnimatePresence>
        {isSettingsOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-4 bg-background/80 backdrop-blur-sm print:hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-card w-full max-w-lg rounded-2xl sm:rounded-3xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
            >
              <div className="p-5 border-b border-border flex items-center justify-between bg-accent/20">
                <h3 className="text-lg font-black flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-primary" />
                  Opet Otobil Web Servisi Ayarları
                </h3>
                <button onClick={() => setSettingsOpen(false)} className="p-1.5 rounded-lg hover:bg-accent">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveConfig} className="p-5 space-y-4 overflow-y-auto">
                <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-600 space-y-1.5 leading-relaxed">
                  <div className="font-extrabold">Bilgileri Nereden Bulabilirim?</div>
                  <p>
                    Opet Otobil kurumsal portalına (<strong>otobil.com / rapor.otobil.com</strong>) giriş yaparken kullandığınız{' '}
                    <strong>kullanıcı adı ve şifrenizi</strong> girin. Bağlantı kurulduğunda <strong>Filo Kodunuz otomatik bulunur</strong>.
                  </p>
                  <p className="opacity-80">
                    Bağlantı doğrudan Opet&apos;in canlı sunucusuna (rapor.otobil.com) yapılır, ekstra IP tanımlaması gerekmez.
                  </p>
                </div>

                {cfgError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-bold">
                    {cfgError}
                  </div>
                )}

                <div>
                  <label className="text-xs font-bold text-foreground/70 block mb-1.5">Opet Kullanıcı Adı</label>
                  <Input
                    required
                    placeholder="Otobil portal kullanıcı adınız"
                    value={cfgUsername}
                    onChange={(e) => setCfgUsername(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-foreground/70 block mb-1.5">Opet Şifresi</label>
                  <Input
                    type="password"
                    required={!opetConfig.hasPassword}
                    placeholder="Otobil portal şifreniz"
                    value={cfgPassword}
                    onChange={(e) => setCfgPassword(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-foreground/70 block mb-1.5">Anlaşmalı Filo İskonto Oranı (%)</label>
                  <Input
                    placeholder="Örn: 6.5 (Opsiyonel)"
                    value={cfgDiscountRate}
                    onChange={(e) => setCfgDiscountRate(e.target.value)}
                  />
                </div>

                {opetConfig.discoveredFleets && opetConfig.discoveredFleets.length > 0 && (
                  <div>
                    <label className="text-xs font-bold text-foreground/70 block mb-1.5">Bulunan Opet Filosu</label>
                    <Select
                      options={opetConfig.discoveredFleets.map((f) => ({
                        label: `${f.FleetName} (${f.FleetCode})`,
                        value: f.FleetCode,
                      }))}
                      value={cfgFleetCode}
                      onChange={(e) => setCfgFleetCode(e.target.value)}
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowAdvancedCfg(!showAdvancedCfg)}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  {showAdvancedCfg ? 'Gelişmiş Rol / Kod Ayarlarını Gizle ▲' : 'Gelişmiş Rol / Müşteri / Filo Kodu Ayarları ▼'}
                </button>

                {showAdvancedCfg && (
                  <div className="p-3.5 rounded-2xl bg-accent/30 border border-border space-y-3">
                    <div>
                      <label className="text-xs font-bold text-foreground/70 block mb-1">Opet Hesap Rolü</label>
                      <Select
                        options={[
                          { label: 'Filo Yöneticisi (Varsayılan)', value: 'fleet' },
                          { label: 'Müşteri Yöneticisi', value: 'customer' },
                          { label: 'Grup Yöneticisi', value: 'group' },
                        ]}
                        value={cfgRoleType}
                        onChange={(e) => setCfgRoleType(e.target.value as any)}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-foreground/70 block mb-1">Filo Kodu (Opsiyonel — otomatik alınır)</label>
                      <Input
                        placeholder="Örn: 108269"
                        value={cfgFleetCode}
                        onChange={(e) => setCfgFleetCode(e.target.value)}
                      />
                    </div>
                    {cfgRoleType === 'customer' && (
                      <div>
                        <label className="text-xs font-bold text-foreground/70 block mb-1">Müşteri / ERP Kodu</label>
                        <Input
                          placeholder="Müşteri kodu"
                          value={cfgCustomerCode}
                          onChange={(e) => setCfgCustomerCode(e.target.value)}
                        />
                      </div>
                    )}
                    {cfgRoleType === 'group' && (
                      <div>
                        <label className="text-xs font-bold text-foreground/70 block mb-1">Grup RID</label>
                        <Input
                          placeholder="Grup ID"
                          value={cfgGroupId}
                          onChange={(e) => setCfgGroupId(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  {opetConfig.configured ? (
                    <button
                      type="button"
                      onClick={handleDeleteConfig}
                      className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-red-500 bg-red-500/10 hover:bg-red-500/20"
                    >
                      <Link2Off className="w-4 h-4" /> Bağlantıyı Kaldır
                    </button>
                  ) : (
                    <div />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(false)}
                      className="px-4 py-2.5 rounded-xl text-sm font-bold bg-accent border border-border"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingCfg}
                      className="px-5 py-2.5 rounded-xl text-sm font-bold bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:opacity-90 disabled:opacity-50"
                    >
                      {isSavingCfg ? 'Doğrulanıyor...' : 'Test Et ve Kaydet'}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: Opet Yakıt Çekme Seçenekleri */}
      <AnimatePresence>
        {isSyncModalOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-4 bg-background/80 backdrop-blur-sm print:hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-card w-full max-w-md rounded-2xl sm:rounded-3xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
            >
              <div className="p-5 border-b border-border flex items-center justify-between bg-accent/20">
                <h3 className="text-lg font-black flex items-center gap-2">
                  <RefreshCw className="w-5 h-5 text-primary" />
                  Opet&apos;ten Yakıt Fişlerini Çek
                </h3>
                <button onClick={() => setSyncModalOpen(false)} className="p-1.5 rounded-lg hover:bg-accent">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                <div>
                  <label className="text-xs font-bold text-foreground/70 block mb-1.5">Sorgulanacak Tarih Aralığı</label>
                  <Select
                    options={[
                      { label: 'Son 7 Gün', value: '7' },
                      { label: 'Son 30 Gün (Önerilen)', value: '30' },
                      { label: 'Son 90 Gün (Maksimum 3 Ay)', value: '90' },
                    ]}
                    value={syncDays}
                    onChange={(e) => setSyncDays(e.target.value as any)}
                  />
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-accent/30 border border-border cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importMissingVehicles}
                    onChange={(e) => setImportMissingVehicles(e.target.checked)}
                    className="mt-1"
                  />
                  <span className="text-xs font-semibold text-foreground/80">
                    Trio/Sistemde kayıtlı olmayan aktif Opet plakalarını da Araç Yönetimi&apos;ne otomatik ekle
                  </span>
                </label>

                <p className="text-xs text-foreground/60">
                  Mevcut Opet fişleri benzersiz satış kodu (RID) ile eşleştirilir; aynı yakıt fişi kesinlikle ikinci kez eklenmez.
                </p>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    onClick={() => setSyncModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-sm font-bold bg-accent border border-border"
                  >
                    İptal
                  </button>
                  <button
                    onClick={handleSyncFuel}
                    disabled={isSyncing}
                    className="px-5 py-2.5 rounded-xl text-sm font-bold bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    {isSyncing ? 'Çekiliyor...' : 'Şimdi Eşitle'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 3: Yakıt Aç / Kapat Onayı */}
      <AnimatePresence>
        {refuelModalVehicle && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-4 bg-background/80 backdrop-blur-sm print:hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-card w-full max-w-md rounded-2xl sm:rounded-3xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
            >
              <div className="p-5 border-b border-border flex items-center justify-between bg-accent/20">
                <h3 className="text-lg font-black flex items-center gap-2">
                  <Power className="w-5 h-5 text-primary" />
                  {refuelModalVehicle.plate} — Yakıt Durumu Değiştir
                </h3>
                <button onClick={() => setRefuelModalVehicle(null)} className="p-1.5 rounded-lg hover:bg-accent">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                <p className="text-sm font-semibold">
                  Bu aracı Opet istasyonlarında{' '}
                  <strong className={refuelModalVehicle.opetCanRefuel ? 'text-red-500' : 'text-emerald-600'}>
                    {refuelModalVehicle.opetCanRefuel ? 'YAKIT ALIMINA KAPATMAK' : 'YAKIT ALIMINA AÇMAK'}
                  </strong>{' '}
                  istediğinize emin misiniz?
                </p>
                <div>
                  <label className="text-xs font-bold text-foreground/70 block mb-1.5">İşlem Açıklaması (Opet&apos;e iletilir)</label>
                  <Input
                    placeholder={refuelModalVehicle.opetCanRefuel ? 'Örn: Araç bakıma alındı / Zimmet iade' : 'Örn: Araç kullanıma açıldı'}
                    value={refuelNote}
                    onChange={(e) => setRefuelNote(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setRefuelModalVehicle(null)}
                    className="px-4 py-2.5 rounded-xl text-sm font-bold bg-accent border border-border"
                  >
                    Vazgeç
                  </button>
                  <button
                    onClick={() => handleToggleRefuel(refuelModalVehicle, !refuelModalVehicle.opetCanRefuel, refuelNote)}
                    disabled={togglingVehicleId === refuelModalVehicle.id}
                    className={`px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-lg disabled:opacity-50 ${
                      refuelModalVehicle.opetCanRefuel ? 'bg-red-500 hover:bg-red-600' : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {togglingVehicleId === refuelModalVehicle.id
                      ? 'Gönderiliyor...'
                      : refuelModalVehicle.opetCanRefuel
                        ? 'Evet, Yakıtı Kapat'
                        : 'Evet, Yakıtı Aç'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 4: Fatura Mutabakatı Fiş Detayları */}
      <AnimatePresence>
        {selectedInvoice && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-4 bg-background/80 backdrop-blur-sm print:hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-card w-full max-w-3xl rounded-2xl sm:rounded-3xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
            >
              <div className="p-5 border-b border-border flex items-center justify-between bg-accent/20">
                <div>
                  <h3 className="text-lg font-black">
                    Fatura Mutabakatı: {selectedInvoice.faturaNo || selectedInvoice.referansNo}
                  </h3>
                  <p className="text-xs text-foreground/60 font-semibold">
                    Dönem: {selectedInvoice.invoicePeriodNr || '-'} • Fatura Tarihi: {selectedInvoice.faturaTarihi}
                  </p>
                </div>
                <button onClick={() => setSelectedInvoice(null)} className="p-1.5 rounded-lg hover:bg-accent">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-2xl bg-accent/30">
                    <div className="text-xs text-foreground/60 font-bold">Fatura Tutarı</div>
                    <div className="text-lg font-black">₺{selectedInvoice.tutar.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-accent/30">
                    <div className="text-xs text-foreground/60 font-bold">Fiş Toplamı</div>
                    <div className="text-lg font-black text-blue-500">
                      ₺{selectedInvoice.receiptGrossTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-accent/30">
                    <div className="text-xs text-foreground/60 font-bold">İskonto</div>
                    <div className="text-lg font-black text-emerald-600">
                      ₺{selectedInvoice.receiptDiscountTotal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-accent/30">
                    <div className="text-xs text-foreground/60 font-bold">Fark</div>
                    <div className={`text-lg font-black ${Math.abs(selectedInvoice.difference) <= 2 ? 'text-emerald-600' : 'text-red-500'}`}>
                      ₺{selectedInvoice.difference.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-sm mb-2">Dönemdeki Eşleşen Yakıt Fişleri ({selectedInvoice.receipts.length})</h4>
                  {selectedInvoice.receipts.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-dashed border-border text-center text-xs font-semibold text-foreground/60">
                      Bu fatura dönemine ait yakıt fişi henüz çekilmemiş. &quot;Opet&apos;ten Yakıt Çek&quot; ile ilgili dönemin satışlarını çekebilirsiniz.
                    </div>
                  ) : (
                    <div className="border border-border rounded-2xl overflow-x-auto max-h-60 overflow-y-auto">
                      <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
                        <thead>
                          <tr className="bg-accent/40 text-foreground/60 border-b border-border">
                            <th className="p-2.5 font-bold">Tarih / Saat</th>
                            <th className="p-2.5 font-bold">Plaka</th>
                            <th className="p-2.5 font-bold">İstasyon</th>
                            <th className="p-2.5 font-bold text-right">Litre</th>
                            <th className="p-2.5 font-bold text-right">Tutar</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedInvoice.receipts.map((r) => (
                            <tr key={r.id} className="border-b border-border/60">
                              <td className="p-2.5 font-semibold">
                                {new Date(r.date).toLocaleDateString('tr-TR')}{' '}
                                <span className="text-foreground/50">
                                  {new Date(r.date).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </td>
                              <td className="p-2.5 font-bold">{r.plate}</td>
                              <td className="p-2.5 max-w-[200px] truncate">{r.station}</td>
                              <td className="p-2.5 text-right font-bold">{r.liters.toLocaleString('tr-TR')} LT</td>
                              <td className="p-2.5 text-right font-black">₺{r.amount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-accent/20 border border-border space-y-3">
                  <label className="text-xs font-bold text-foreground/70 block">Mutabakat Notu</label>
                  <Input
                    placeholder="Örn: Muhasebe ile kontrol edildi, fatura onaylandı"
                    value={invoiceNoteDraft}
                    onChange={(e) => setInvoiceNoteDraft(e.target.value)}
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    {selectedInvoice.reconciledStatus === 'Onaylandı' && (
                      <button
                        onClick={() => handleSaveInvoiceStatus(selectedInvoice, 'Bekliyor')}
                        disabled={savingInvoice}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-accent border border-border"
                      >
                        Onayı Geri Al
                      </button>
                    )}
                    <button
                      onClick={() => handleSaveInvoiceStatus(selectedInvoice, 'Onaylandı')}
                      disabled={savingInvoice}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {savingInvoice ? 'Kaydediliyor...' : 'Mutabakatı Onayla & Notu Kaydet'}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
