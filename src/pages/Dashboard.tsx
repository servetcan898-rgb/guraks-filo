import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Select } from '../components/ui/Select';
import {
  Car,
  Fuel,
  Clock,
  UserCheck,
  MapPin,
  ShieldAlert,
  Disc,
  Wrench,
  Activity,
  Users,
  Gauge,
  PieChart,
  CircleDollarSign,
  CalendarClock,
  ClipboardCheck,
  Building2,
  Droplets,
  Satellite,
  BadgePercent,
  Receipt,
  CheckCircle,
  XCircle,
  TrendingUp,
  ArrowUpRight,
  Filter,
} from 'lucide-react';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { CardExportButton } from '../components/ui/CardExportButton';
import { exportToExcel, exportArchiveZip } from '../utils/exportUtils';
import { motion } from 'framer-motion';
import { api } from '../services/api';
import { computeFleetAlarms } from '../utils/alerts';
import { isPassiveVehicle } from '../utils/vehicleStatus';
import { useAuthStore } from '../store/authStore';

const CITY_MAP: Record<string, string> = {
  '34': 'İstanbul',
  '61': 'Trabzon',
  '52': 'Ordu',
  '08': 'Artvin',
  '53': 'Rize',
  '28': 'Giresun',
};

const MONTHS = [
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

const YEARS = [
  { label: 'Tüm Yıllar', value: 'all' },
  { label: '2027', value: '2027' },
  { label: '2026', value: '2026' },
  { label: '2025', value: '2025' },
  { label: '2024', value: '2024' },
];

const DAYS = [
  { label: 'Tüm Günler', value: 'all' },
  ...Array.from({ length: 31 }, (_, i) => {
    const val = String(i + 1);
    return { label: val.padStart(2, '0'), value: val };
  }),
];

function matchesPeriod(
  rawDate: string | Date | null | undefined,
  quickPreset: string,
  selectedDay: string,
  selectedMonth: string,
  selectedYear: string
) {
  if (!rawDate) return false;
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return false;

  if (quickPreset === '90d') {
    return d.getTime() >= Date.now() - 90 * 86400 * 1000;
  }
  if (selectedYear !== 'all' && d.getFullYear().toString() !== selectedYear) return false;
  if (selectedMonth !== 'all' && (d.getMonth() + 1).toString() !== selectedMonth) return false;
  if (selectedDay !== 'all' && d.getDate().toString() !== selectedDay) return false;
  return true;
}

export const Dashboard = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';

  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [activeExpenses, setActiveExpenses] = useState<any[]>([]);
  const [activeKMs, setActiveKMs] = useState<any[]>([]);
  const [activeApprovals, setActiveApprovals] = useState<any[]>([]);
  const [activeAccidents, setActiveAccidents] = useState<any[]>([]);
  const [liveVehicles, setLiveVehicles] = useState<any[]>([]);
  const [liveConfigured, setLiveConfigured] = useState<boolean>(false);
  const [opetConfigured, setOpetConfigured] = useState<boolean>(false);
  const [opetInvoices, setOpetInvoices] = useState<any[]>([]);

  const [selectedDay, setSelectedDay] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [quickPreset, setQuickPreset] = useState<'none' | 'today' | 'month' | '90d' | 'all'>('none');

  const [isArchiving, setIsArchiving] = useState(false);
  const [printingCardId, setPrintingCardId] = useState<string | null>(null);

  useEffect(() => {
    const onAfterPrint = () => setPrintingCardId(null);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [vehRes, expRes, kmRes, appRes, accRes] = await Promise.all([
          api.get('/vehicles'),
          api.get('/expenses'),
          api.get('/monthly-km'),
          api.get('/approvals'),
          api.get('/accidents'),
        ]);
        setActiveVehicles(vehRes.data || []);
        setActiveExpenses(expRes.data || []);
        setActiveKMs(kmRes.data || []);
        setActiveApprovals(appRes.data || []);
        setActiveAccidents(accRes.data || []);
      } catch (error) {
        console.error('Genel filo verileri yüklenemedi:', error);
      }

      try {
        const liveRes = await api.get('/tracking/live');
        setLiveVehicles(liveRes.data?.vehicles || []);
        setLiveConfigured(Boolean(liveRes.data?.configured));
      } catch {
        setLiveVehicles([]);
      }

      if (isAdmin) {
        try {
          const [opetCfgRes, invRes] = await Promise.all([
            api.get('/opet/config'),
            api.get('/opet/invoices'),
          ]);
          setOpetConfigured(Boolean(opetCfgRes.data?.configured));
          setOpetInvoices(invRes.data || []);
        } catch {
          setOpetInvoices([]);
        }
      }
    };
    fetchDashboardData();
  }, [isAdmin]);

  const applyQuickPreset = (preset: 'today' | 'month' | '90d' | 'all') => {
    const now = new Date();
    setQuickPreset(preset);
    if (preset === 'today') {
      setSelectedDay(String(now.getDate()));
      setSelectedMonth(String(now.getMonth() + 1));
      setSelectedYear(String(now.getFullYear()));
    } else if (preset === 'month') {
      setSelectedDay('all');
      setSelectedMonth(String(now.getMonth() + 1));
      setSelectedYear(String(now.getFullYear()));
    } else {
      setSelectedDay('all');
      setSelectedMonth('all');
      setSelectedYear('all');
    }
  };

  const periodLabel = useMemo(() => {
    if (quickPreset === '90d') return 'Son 90 Gün';
    if (quickPreset === 'all' || (selectedYear === 'all' && selectedMonth === 'all' && selectedDay === 'all')) {
      return 'Tüm Zamanlar';
    }
    const dPart = selectedDay !== 'all' ? `${selectedDay.padStart(2, '0')} ` : '';
    const mPart = selectedMonth === 'all' ? 'Tüm Aylar' : MONTHS.find((m) => m.value === selectedMonth)?.label || '';
    const yPart = selectedYear === 'all' ? 'Tüm Yıllar' : selectedYear;
    return `${dPart}${mPart} ${yPart}`.trim();
  }, [quickPreset, selectedDay, selectedMonth, selectedYear]);

  const filteredExpenses = useMemo(
    () => activeExpenses.filter((exp) => matchesPeriod(exp.date, quickPreset, selectedDay, selectedMonth, selectedYear)),
    [activeExpenses, quickPreset, selectedDay, selectedMonth, selectedYear]
  );

  const filteredFuel = useMemo(
    () =>
      filteredExpenses
        .filter((e: any) => e.type === 'Yakıt')
        .map((e: any) => {
          const gross = Number(e.amount || 0);
          const discount = Number(e.discountTl || 0);
          const net = Number(e.netAmount ?? Math.max(0, gross - discount));
          return {
            ...e,
            liter: Number(e.liters || 0),
            gross,
            discount,
            net,
          };
        }),
    [filteredExpenses]
  );

  const filteredOtherExpenses = useMemo(
    () => filteredExpenses.filter((e: any) => e.type !== 'Yakıt'),
    [filteredExpenses]
  );
  const otherExpenseAmount = useMemo(
    () => Number(filteredOtherExpenses.reduce((acc, curr) => acc + Number(curr.amount || 0), 0).toFixed(2)),
    [filteredOtherExpenses]
  );

  const sortedExpenses = useMemo(() => {
    const counts = filteredExpenses.reduce((acc, exp) => {
      const val =
        exp.type === 'Yakıt'
          ? Number(exp.netAmount ?? Math.max(0, Number(exp.amount || 0) - Number(exp.discountTl || 0)))
          : Number(exp.amount || 0);
      acc[exp.type] = (acc[exp.type] || 0) + val;
      return acc;
    }, {} as Record<string, number>);
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [filteredExpenses]);
  const totalNetAllExpenses = useMemo(
    () => sortedExpenses.reduce((s, [, v]) => s + v, 0),
    [sortedExpenses]
  );

  const filteredKMs = useMemo(() => {
    if (quickPreset === '90d') {
      const cutoffYear = new Date(Date.now() - 90 * 86400 * 1000).getFullYear();
      return activeKMs.filter((km) => Number(km.year) >= cutoffYear);
    }
    return activeKMs.filter((km) => {
      if (selectedYear !== 'all' && String(km.year) !== selectedYear) return false;
      if (selectedMonth !== 'all' && String(km.month) !== selectedMonth) return false;
      return true;
    });
  }, [activeKMs, quickPreset, selectedMonth, selectedYear]);

  const dashTotalLiters = filteredFuel.reduce((sum, curr) => sum + curr.liter, 0);
  const dashTotalFuelGross = filteredFuel.reduce((sum, curr) => sum + curr.gross, 0);
  const dashTotalFuelDiscount = filteredFuel.reduce((sum, curr) => sum + curr.discount, 0);
  const dashTotalFuelNet = Number((dashTotalFuelGross - dashTotalFuelDiscount).toFixed(2));
  const dashTotalDistance = filteredKMs.reduce((sum, curr) => sum + Number(curr.distance || 0), 0);
  const dashAvgConsumption = dashTotalDistance > 0 ? (dashTotalLiters / (dashTotalDistance / 100)).toFixed(1) : '-';

  const topCostVehicles = useMemo(() => {
    const map = new Map<string, { plate: string; liters: number; fuelNet: number; other: number; total: number }>();
    filteredExpenses.forEach((exp) => {
      const plate = exp.plate || 'Bilinmiyor';
      const cur = map.get(plate) || { plate, liters: 0, fuelNet: 0, other: 0, total: 0 };
      if (exp.type === 'Yakıt') {
        const net = Number(exp.netAmount ?? Math.max(0, Number(exp.amount || 0) - Number(exp.discountTl || 0)));
        cur.liters += Number(exp.liters || 0);
        cur.fuelNet += net;
        cur.total += net;
      } else {
        const amt = Number(exp.amount || 0);
        cur.other += amt;
        cur.total += amt;
      }
      map.set(plate, cur);
    });
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [filteredExpenses]);

  const operationalVehicles = useMemo(
    () => activeVehicles.filter((v) => !isPassiveVehicle(v)),
    [activeVehicles]
  );
  const totalVehicles = operationalVehicles.length;
  const zimmetli = operationalVehicles.filter((v) => v.status === 'Zimmetli').length;
  const ozmalCount = operationalVehicles.filter((v) => !(v.ownership || '').startsWith('Kiralık')).length;
  const kiralikCount = operationalVehicles.filter((v) => (v.ownership || '').startsWith('Kiralık')).length;

  const sortedCities = useMemo(() => {
    const counts = operationalVehicles.reduce((acc, v) => {
      const city = CITY_MAP[v.city] || v.city || 'Diğer';
      acc[city] = (acc[city] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [operationalVehicles]);

  const sortedManagers = useMemo(() => {
    const counts = operationalVehicles.reduce((acc, v) => {
      const manager = (v.manager || '').trim();
      if (!manager) return acc;
      acc[manager] = (acc[manager] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [operationalVehicles]);

  const missingDocsCount = operationalVehicles.filter((v) => !v.insuranceDate || (!v.kaskoDocUrl && !v.kaskoDate) || !v.inspectionDate).length;
  const completeDocsCount = totalVehicles - missingDocsCount;
  const upcomingAlarms = useMemo(
    () => computeFleetAlarms(activeVehicles, activeApprovals),
    [activeVehicles, activeApprovals]
  );
  const winterTireCount = operationalVehicles.filter((v) => v.tireType === 'Kışlık').length;

  const filteredApprovals = useMemo(
    () => activeApprovals.filter((a) => matchesPeriod(a.date, quickPreset, selectedDay, selectedMonth, selectedYear)),
    [activeApprovals, quickPreset, selectedDay, selectedMonth, selectedYear]
  );
  const pendingApprovals = filteredApprovals.filter((a) => a.status === 'Onay Bekliyor').length;
  const approvedApprovals = filteredApprovals.filter(
    (a) => a.status === 'Onaylandı' || a.status === 'Masrafa İşlendi'
  ).length;
  const rejectedApprovals = filteredApprovals.filter((a) => a.status === 'Reddedildi').length;

  const filteredAccidents = useMemo(
    () => activeAccidents.filter((a) => matchesPeriod(a.date, quickPreset, selectedDay, selectedMonth, selectedYear)),
    [activeAccidents, quickPreset, selectedDay, selectedMonth, selectedYear]
  );
  const activeDamageFiles = activeAccidents.filter((a) => a.status !== 'Tamamlandı' && a.status !== 'Pert').length;
  const periodAccidentCost = filteredAccidents.reduce((s, a) => s + Number(a.amount || 0), 0);

  const currentYearNum = new Date().getFullYear();
  const validYears = activeVehicles
    .filter((v) => v.year && !isNaN(Number(v.year)) && Number(v.year) > 1950 && Number(v.year) <= currentYearNum + 1)
    .map((v) => Number(v.year));
  const avgAge =
    validYears.length > 0
      ? (validYears.reduce((a, b) => a + (currentYearNum - b), 0) / validYears.length).toFixed(1)
      : '0';

  const validKm = activeVehicles
    .filter((v) => (v.currentKm ?? v.km) !== undefined && !isNaN(Number(v.currentKm ?? v.km)))
    .map((v) => Number(v.currentKm ?? v.km));
  const avgKm = validKm.length > 0 ? Math.round(validKm.reduce((a, b) => a + b, 0) / validKm.length) : 0;

  const sortedFuels = useMemo(() => {
    const counts = activeVehicles.reduce((acc, v) => {
      const fuel = v.fuelType || v.fuel || 'Bilinmiyor';
      acc[fuel] = (acc[fuel] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [activeVehicles]);

  const sortedOwnership = useMemo(() => {
    const counts = activeVehicles.reduce((acc, v) => {
      const owner = v.ownership || 'Özmal (Güraks)';
      acc[owner] = (acc[owner] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [activeVehicles]);

  const liveStats = useMemo(() => {
    const moving = liveVehicles.filter((v) => v.motionState === 'Hareket Halinde').length;
    const idle = liveVehicles.filter((v) => v.motionState === 'Rölantide').length;
    const parked = liveVehicles.filter((v) => v.motionState === 'Park Halinde').length;
    const offline = liveVehicles.filter((v) => v.motionState === 'Sinyal Yok').length;
    return { moving, idle, parked, offline };
  }, [liveVehicles]);

  const opetStats = useMemo(() => {
    const matched = activeVehicles.filter((v) => v.opetVehicleId || v.opetPlate);
    const open = matched.filter((v) => v.opetCanRefuel === true).length;
    const closed = matched.filter((v) => v.opetCanRefuel === false).length;
    const mismatchInvoices = opetInvoices.filter((i) => i.effectiveStatus === 'Fark Var').length;
    const matchedInvoices = opetInvoices.filter(
      (i) => i.effectiveStatus === 'Mutabık' || i.effectiveStatus === 'Onaylandı'
    ).length;
    return {
      matchedCount: matched.length,
      open,
      closed,
      mismatchInvoices,
      matchedInvoices,
    };
  }, [activeVehicles, opetInvoices]);

  const triggerCardPdf = (cardId: string | null) => {
    setPrintingCardId(cardId);
    setTimeout(() => window.print(), 80);
  };

  const cardPrintClass = (cardId: string) =>
    printingCardId && printingCardId !== cardId ? 'print:hidden' : '';

  const sectionHideInSinglePrint = printingCardId ? 'print:hidden' : '';

  const handleExportExcel = () => {
    const headers = [
      'Plaka',
      'Marka / Model',
      'Yıl',
      'Güncel KM',
      'Durum',
      'Mülkiyet',
      'Yakıt Tipi',
      'Şube / İl',
      'Sorumlu Yönetici',
      'Zimmetli Personel',
      'Opet Yakıt',
    ];
    const data = activeVehicles.map((v) => [
      v.plate,
      v.brand || '-',
      v.year || '-',
      Number(v.currentKm ?? v.km ?? 0),
      v.status || '-',
      v.ownership || 'Özmal (Güraks)',
      v.fuelType || v.fuel || '-',
      CITY_MAP[v.city] || v.city || 'Diğer',
      v.manager || '-',
      v.assignedPersonnel || '-',
      v.opetCanRefuel === true ? 'Açık' : v.opetCanRefuel === false ? 'Kapalı' : '-',
    ]);
    exportToExcel('Filo_Genel_Ozet', headers, data);
  };

  const handleExportArchive = async () => {
    setIsArchiving(true);
    try {
      await exportArchiveZip(api);
    } catch (err) {
      console.error('Arşiv indirilemedi:', err);
      alert('Arşiv ZIP dosyası oluşturulurken hata oluştu.');
    } finally {
      setIsArchiving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
      {/* Print Only Header */}
      <div className="hidden print:block text-center mb-2 border-b-2 border-slate-300 pb-3">
        <h1 className="text-2xl font-black uppercase tracking-wider">Güraks Filo — Genel Filo Raporu</h1>
        <p className="text-sm font-bold mt-1 text-slate-600">
          Dönem: {periodLabel} • Yazdırma: {new Date().toLocaleDateString('tr-TR')}
        </p>
      </div>

      {/* Header + Unified Filter Bar */}
      <div className="flex flex-col gap-3 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
              <div className="p-2 sm:p-2.5 bg-primary/10 rounded-xl shrink-0">
                <Activity className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
              </div>
              <span className="truncate">Genel Filo Merkezi</span>
            </h1>
            <p className="text-sm text-foreground/60 font-medium mt-1.5">
              Filonuzun tüm modüllerine ait canlı veriler, maliyet analizleri ve arşiv dışa aktarma.
            </p>
          </div>

          <div className="shrink-0 self-start sm:self-auto">
            <ExportDropdown
              onExportPDF={() => triggerCardPdf(null)}
              onExportExcel={handleExportExcel}
              onExportArchive={handleExportArchive}
              isArchiving={isArchiving}
            />
          </div>
        </div>

        {/* Period Filters with Clean Spacing */}
        <div className="bg-card p-3 sm:p-4 rounded-2xl border border-border shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="text-xs font-bold text-foreground/60 flex items-center gap-1.5 mr-1">
              <Filter className="w-3.5 h-3.5" />
              Hızlı Dönem:
            </span>
            {[
              { id: 'today' as const, label: 'Bugün' },
              { id: 'month' as const, label: 'Bu Ay' },
              { id: '90d' as const, label: 'Son 90 Gün' },
              { id: 'all' as const, label: 'Tüm Zamanlar' },
            ].map((chip) => {
              const active = quickPreset === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => applyQuickPreset(chip.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                    active
                      ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                      : 'bg-background border-border text-foreground/75 hover:text-foreground hover:border-primary/40'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 xl:flex xl:items-center gap-2.5 sm:gap-3">
            <div className="xl:w-36">
              <Select
                options={DAYS}
                value={selectedDay}
                onChange={(e) => {
                  setQuickPreset('none');
                  setSelectedDay(e.target.value);
                }}
              />
            </div>
            <div className="xl:w-40">
              <Select
                options={MONTHS}
                value={selectedMonth}
                onChange={(e) => {
                  setQuickPreset('none');
                  setSelectedMonth(e.target.value);
                }}
              />
            </div>
            <div className="xl:w-36">
              <Select
                options={YEARS}
                value={selectedYear}
                onChange={(e) => {
                  setQuickPreset('none');
                  setSelectedYear(e.target.value);
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* BÖLÜM 1: FİLO & ARAÇ ENVANTERİ (Durum, Canlı GPS, Profil & Dağılım)   */}
      {/* ===================================================================== */}
      <section className="flex flex-col gap-4">
        <div className={`flex items-center gap-2 text-xs font-black uppercase tracking-wider text-foreground/55 border-b border-border/60 pb-2 ${sectionHideInSinglePrint}`}>
          <Car className="w-4 h-4 text-primary" />
          <span>1. Filo &amp; Araç Yapısı</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 print:grid-cols-12 gap-4 sm:gap-5 print:gap-3">
          {/* Filonun Genel Durumu */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 }}
            className={`md:col-span-2 xl:col-span-7 print:col-span-7 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col justify-between ${cardPrintClass(
              'card-status'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={() => navigate('/vehicles')}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0">
                  <Car className="w-5 h-5" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold group-hover:text-primary transition-colors flex items-center gap-1.5 min-w-0">
                  <span className="truncate">Filonun Genel Durumu</span>
                  <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0 print:hidden" />
                </h3>
              </button>
              <CardExportButton
                title="Filonun Genel Durumu"
                onExportPDF={() => triggerCardPdf('card-status')}
                onExportExcel={() =>
                  exportToExcel(
                    'Filo_Genel_Durum',
                    ['Metrik', 'Adet'],
                    [
                      ['Toplam Araç', totalVehicles],
                      ['Zimmetli', zimmetli],
                      ['Özmal (Güraks / İdanet)', ozmalCount],
                      ['Kiralık', kiralikCount],
                    ]
                  )
                }
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-accent/30 p-3.5 rounded-2xl border border-border/50">
                <p className="text-xs font-bold text-foreground/55 mb-1">Toplam Araç</p>
                <p className="text-2xl sm:text-3xl font-black tabular-nums">{totalVehicles}</p>
              </div>
              <div className="bg-green-500/10 p-3.5 rounded-2xl border border-green-500/20">
                <p className="text-xs font-bold text-green-600/80 mb-1">Zimmetli</p>
                <p className="text-2xl sm:text-3xl font-black text-green-600 tabular-nums">{zimmetli}</p>
              </div>
              <div className="bg-orange-500/10 p-3.5 rounded-2xl border border-orange-500/20">
                <p className="text-xs font-bold text-orange-600/80 mb-1">Özmal</p>
                <p className="text-2xl sm:text-3xl font-black text-orange-600 tabular-nums">{ozmalCount}</p>
              </div>
              <div className="bg-blue-500/10 p-3.5 rounded-2xl border border-blue-500/20">
                <p className="text-xs font-bold text-blue-600/80 mb-1">Kiralık</p>
                <p className="text-2xl sm:text-3xl font-black text-blue-600 tabular-nums">{kiralikCount}</p>
              </div>
            </div>
          </motion.div>

          {/* Canlı GPS Filo Durumu (Trio) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className={`md:col-span-2 xl:col-span-5 print:col-span-5 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col justify-between ${cardPrintClass(
              'card-live-trio'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={() => navigate('/tracking')}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <div className="w-10 h-10 bg-emerald-500/10 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
                  <Satellite className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold group-hover:text-primary transition-colors flex items-center gap-1.5">
                    <span className="truncate">Canlı GPS Takip (Trio)</span>
                    <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0 print:hidden" />
                  </h3>
                  <p className="text-[11px] text-foreground/55 font-semibold truncate">
                    {liveConfigured ? `${liveVehicles.length} cihaz izleniyor` : 'Trio API bağlantısı bekleniyor'}
                  </p>
                </div>
              </button>
              <CardExportButton
                title="Canlı GPS Durumu"
                onExportPDF={() => triggerCardPdf('card-live-trio')}
                onExportExcel={() =>
                  exportToExcel(
                    'Canli_GPS_Durumu',
                    ['Plaka', 'Durum', 'Hız (km/s)', 'Adres', 'Son Sinyal'],
                    liveVehicles.map((v) => [
                      v.plate,
                      v.motionState || '-',
                      Number(v.speed || 0),
                      v.address || '-',
                      v.signalAt ? new Date(v.signalAt).toLocaleString('tr-TR') : '-',
                    ])
                  )
                }
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-green-600/85">Hareketli</span>
                <span className="text-lg font-black text-green-600 tabular-nums">{liveStats.moving}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-orange-600/85">Rölantide</span>
                <span className="text-lg font-black text-orange-500 tabular-nums">{liveStats.idle}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-red-500/85">Parkta</span>
                <span className="text-lg font-black text-red-500 tabular-nums">{liveStats.parked}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-accent/60 border border-border flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-foreground/65">Sinyal Yok</span>
                <span className="text-lg font-black text-foreground/75 tabular-nums">{liveStats.offline}</span>
              </div>
            </div>
          </motion.div>

          {/* Demografik Özet */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className={`xl:col-span-4 print:col-span-4 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col justify-between ${cardPrintClass(
              'card-demo'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-cyan-500/10 text-cyan-500 rounded-xl flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold truncate">Demografik Özet</h3>
              </div>
              <CardExportButton
                title="Demografik Özet"
                onExportPDF={() => triggerCardPdf('card-demo')}
                onExportExcel={() =>
                  exportToExcel(
                    'Demografik_Ozet',
                    ['Metrik', 'Değer'],
                    [
                      ['Aktif Sürücü Sayısı', zimmetli],
                      ['Filo Yaş Ortalaması (Yıl)', Number(avgAge)],
                      ['Ortalama Kilometre (KM)', avgKm],
                    ]
                  )
                }
              />
            </div>
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3">
                <div className="flex items-center gap-2 text-foreground/70 min-w-0">
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="font-bold text-sm truncate">Aktif Sürücü</span>
                </div>
                <span className="font-black text-sm sm:text-base tabular-nums shrink-0">{zimmetli} Kişi</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-3">
                <div className="flex items-center gap-2 text-foreground/70 min-w-0">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span className="font-bold text-sm truncate">Filo Yaş Ortalaması</span>
                </div>
                <span className="font-black text-sm sm:text-base tabular-nums shrink-0">{avgAge} Yıl</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-foreground/70 min-w-0">
                  <Gauge className="w-4 h-4 shrink-0" />
                  <span className="font-bold text-sm truncate">Ortalama KM</span>
                </div>
                <span className="font-black text-sm sm:text-base tabular-nums shrink-0">
                  {avgKm.toLocaleString('tr-TR')} km
                </span>
              </div>
            </div>
          </motion.div>

          {/* Mülkiyet Dağılımı */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16 }}
            className={`xl:col-span-4 print:col-span-4 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col ${cardPrintClass(
              'card-ownership'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold truncate">Mülkiyet Dağılımı</h3>
              </div>
              <CardExportButton
                title="Mülkiyet Dağılımı"
                onExportPDF={() => triggerCardPdf('card-ownership')}
                onExportExcel={() =>
                  exportToExcel(
                    'Mulkiyet_Dagilimi',
                    ['Mülkiyet', 'Araç Sayısı'],
                    sortedOwnership.map(([owner, count]) => [owner, count])
                  )
                }
              />
            </div>
            <div className="flex-1 space-y-2.5 max-h-52 overflow-y-auto custom-scrollbar pr-1">
              {sortedOwnership.length > 0 ? (
                sortedOwnership.map(([owner, count]) => (
                  <div
                    key={owner}
                    className="flex items-center justify-between bg-accent/30 p-3 rounded-xl border border-border/50 gap-2"
                  >
                    <span className="font-bold text-sm text-foreground/80 truncate">{owner}</span>
                    <span className="font-black text-orange-600 px-2.5 py-1 bg-orange-500/10 rounded-lg text-xs sm:text-sm shrink-0 tabular-nums">
                      {count} Araç
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-foreground/40 font-bold mt-4 text-center">Veri yok</p>
              )}
            </div>
          </motion.div>

          {/* Yakıt Tipi Dağılımı */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className={`md:col-span-2 xl:col-span-4 print:col-span-4 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col ${cardPrintClass(
              'card-fuels'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-green-500/10 text-green-500 rounded-xl flex items-center justify-center shrink-0">
                  <Droplets className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold truncate">Yakıt Tipi Dağılımı</h3>
              </div>
              <CardExportButton
                title="Yakıt Tipi Dağılımı"
                onExportPDF={() => triggerCardPdf('card-fuels')}
                onExportExcel={() =>
                  exportToExcel(
                    'Yakit_Tipi_Dagilimi',
                    ['Yakıt Tipi', 'Araç Sayısı'],
                    sortedFuels.map(([fuel, count]) => [fuel, count])
                  )
                }
              />
            </div>
            <div className="flex-1 space-y-3 max-h-52 overflow-y-auto custom-scrollbar pr-1">
              {sortedFuels.length > 0 ? (
                sortedFuels.map(([fuel, count]) => (
                  <div key={fuel} className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-foreground/75 truncate min-w-0 flex-1">{fuel}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-16 sm:w-20 h-2 bg-accent rounded-full overflow-hidden">
                        <div
                          className="h-full bg-green-500 rounded-full"
                          style={{ width: `${totalVehicles > 0 ? (count / totalVehicles) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="font-black text-sm w-7 text-right tabular-nums">{count}</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-foreground/40 font-bold mt-4 text-center">Veri yok</p>
              )}
            </div>
          </motion.div>

          {/* Bölge Dağılımı */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.24 }}
            className={`xl:col-span-6 print:col-span-6 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col ${cardPrintClass(
              'card-cities'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold truncate">Bölge Dağılımı</h3>
              </div>
              <CardExportButton
                title="Bölge Dağılımı"
                onExportPDF={() => triggerCardPdf('card-cities')}
                onExportExcel={() =>
                  exportToExcel(
                    'Bolge_Dagilimi',
                    ['Bölge / İl', 'Araç Sayısı'],
                    sortedCities.map(([city, count]) => [city, count])
                  )
                }
              />
            </div>
            <div className="flex-1 space-y-3 max-h-52 overflow-y-auto custom-scrollbar pr-1">
              {sortedCities.length > 0 ? (
                sortedCities.map(([city, count]) => (
                  <div key={city} className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-foreground/75 truncate min-w-0 flex-1">{city}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-20 sm:w-28 h-2 bg-accent rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-500 rounded-full"
                          style={{ width: `${totalVehicles > 0 ? (count / totalVehicles) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="font-black text-sm w-7 text-right tabular-nums">{count}</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-foreground/40 font-bold mt-4 text-center">Henüz araç eklenmedi</p>
              )}
            </div>
          </motion.div>

          {/* Yönetici Sorumluluğu */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28 }}
            className={`xl:col-span-6 print:col-span-6 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col ${cardPrintClass(
              'card-managers'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-purple-500/10 text-purple-500 rounded-xl flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold truncate">Yönetici Sorumluluğu</h3>
              </div>
              <CardExportButton
                title="Yönetici Sorumluluğu"
                onExportPDF={() => triggerCardPdf('card-managers')}
                onExportExcel={() =>
                  exportToExcel(
                    'Yonetici_Arac_Sorumlulugu',
                    ['Yönetici', 'Araç Sayısı'],
                    sortedManagers.map(([manager, count]) => [manager, count])
                  )
                }
              />
            </div>
            <div className="space-y-2.5 max-h-52 overflow-y-auto custom-scrollbar pr-1">
              {sortedManagers.length > 0 ? (
                sortedManagers.map(([manager, count], idx) => (
                  <div
                    key={manager}
                    className="flex items-center justify-between bg-accent/30 p-2.5 rounded-xl border border-border/50 gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-600 flex items-center justify-center text-xs font-black shrink-0">
                        {idx + 1}
                      </div>
                      <span className="font-bold text-sm truncate">{manager}</span>
                    </div>
                    <span className="font-black text-primary px-2.5 py-1 bg-primary/10 rounded-lg text-xs shrink-0 tabular-nums">
                      {count} Araç
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-foreground/40 font-bold text-center">Yönetici verisi yok</p>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* BÖLÜM 2: YAKIT, OPET & MALİYET ANALİZİ                                */}
      {/* ===================================================================== */}
      <section className="flex flex-col gap-4">
        <div className={`flex items-center gap-2 text-xs font-black uppercase tracking-wider text-foreground/55 border-b border-border/60 pb-2 ${sectionHideInSinglePrint}`}>
          <CircleDollarSign className="w-4 h-4 text-emerald-600" />
          <span>2. Yakıt, Opet Otobil &amp; Maliyet Analizi</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 print:grid-cols-12 gap-4 sm:gap-5 print:gap-3">
          {/* Maliyet ve Yakıt Analizi */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.32 }}
            className={`md:col-span-2 xl:col-span-7 print:col-span-7 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col justify-between ${cardPrintClass(
              'card-costs'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={() => navigate('/fuel')}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <div className="w-10 h-10 bg-emerald-500/10 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
                  <CircleDollarSign className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold truncate group-hover:text-primary transition-colors flex items-center gap-1.5">
                    <span className="truncate">Maliyet ve Yakıt Analizi</span>
                    <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0 print:hidden" />
                  </h3>
                  <p className="text-[11px] text-foreground/55 font-semibold truncate">{periodLabel}</p>
                </div>
              </button>
              <CardExportButton
                title="Maliyet ve Yakıt Analizi"
                onExportPDF={() => triggerCardPdf('card-costs')}
                onExportExcel={() =>
                  exportToExcel(
                    'Maliyet_ve_Yakit_Analizi',
                    ['Metrik', 'Dönem', 'Değer'],
                    [
                      ['Toplam Yakıt Hacmi (LT)', periodLabel, dashTotalLiters],
                      ['Ortalama Tüketim (L/100km)', periodLabel, dashAvgConsumption],
                      ['Yakıt Pompa Tutarı (TL)', periodLabel, dashTotalFuelGross],
                      ['Yakıt İskontosu (TL)', periodLabel, dashTotalFuelDiscount],
                      ['Net Yakıt Gideri (TL)', periodLabel, dashTotalFuelNet],
                      ['Yakıt Dışı Masraflar (TL)', periodLabel, otherExpenseAmount],
                      ['Toplam Net Maliyet (TL)', periodLabel, Number((dashTotalFuelNet + otherExpenseAmount).toFixed(2))],
                    ]
                  )
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-accent/30 p-3.5 sm:p-4 rounded-2xl border border-border/50">
                <div className="flex items-center gap-2 text-foreground/60 mb-1.5">
                  <Fuel className="w-4 h-4 text-primary shrink-0" />
                  <span className="text-xs font-bold">Toplam Yakıt</span>
                </div>
                <p className="text-xl sm:text-2xl font-black tabular-nums">
                  {dashTotalLiters.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}{' '}
                  <span className="text-sm font-bold text-foreground/55">LT</span>
                </p>
              </div>

              <div className="bg-accent/30 p-3.5 sm:p-4 rounded-2xl border border-border/50">
                <div className="flex items-center gap-2 text-foreground/60 mb-1.5">
                  <Gauge className="w-4 h-4 text-primary shrink-0" />
                  <span className="text-xs font-bold">Ortalama Tüketim</span>
                </div>
                <p className="text-xl sm:text-2xl font-black tabular-nums">
                  {dashAvgConsumption} <span className="text-sm font-bold text-foreground/55">L/100km</span>
                </p>
              </div>

              <div className="bg-red-500/10 p-3.5 sm:p-4 rounded-2xl border border-red-500/20">
                <div className="flex items-center justify-between gap-2 text-red-500/80 mb-1.5">
                  <span className="flex items-center gap-2 text-xs font-bold">
                    <Receipt className="w-4 h-4 shrink-0" />
                    Net Yakıt Gideri
                  </span>
                  {dashTotalFuelDiscount > 0 && (
                    <span className="text-[10px] font-extrabold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                      -₺{dashTotalFuelDiscount.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </span>
                  )}
                </div>
                <p className="text-xl sm:text-2xl font-black text-red-500 tabular-nums">
                  ₺{dashTotalFuelNet.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                </p>
              </div>

              <div className="bg-primary/10 p-3.5 sm:p-4 rounded-2xl border border-primary/20">
                <div className="flex items-center justify-between gap-2 text-primary/80 mb-1.5">
                  <span className="flex items-center gap-2 text-xs font-bold">
                    <Wrench className="w-4 h-4 shrink-0" />
                    Yakıt Dışı Masraf
                  </span>
                  <span className="text-[10px] font-bold text-foreground/55">{filteredOtherExpenses.length} kayıt</span>
                </div>
                <p className="text-xl sm:text-2xl font-black text-primary tabular-nums">
                  ₺{otherExpenseAmount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Opet Otobil & İskonto Özeti */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.36 }}
            className={`md:col-span-2 xl:col-span-5 print:col-span-5 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col justify-between ${cardPrintClass(
              'card-opet-summary'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={() => navigate('/fuel')}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0">
                  <BadgePercent className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold group-hover:text-primary transition-colors flex items-center gap-1.5">
                    <span className="truncate">Opet Otobil &amp; İskonto</span>
                    <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0 print:hidden" />
                  </h3>
                  <p className="text-[11px] text-foreground/55 font-semibold truncate">
                    {opetConfigured || opetStats.matchedCount > 0
                      ? `${opetStats.matchedCount} eşleşmiş araç • ${filteredFuel.length} fiş`
                      : 'Opet verisi senkronize edilmedi'}
                  </p>
                </div>
              </button>
              <CardExportButton
                title="Opet Otobil Özeti"
                onExportPDF={() => triggerCardPdf('card-opet-summary')}
                onExportExcel={() =>
                  exportToExcel(
                    'Opet_Durum_Ozeti',
                    ['Metrik', 'Değer'],
                    [
                      ['Eşleşen Araç', opetStats.matchedCount],
                      ['Yakıt Alımına Açık Araç', opetStats.open],
                      ['Yakıt Alımına Kapalı Araç', opetStats.closed],
                      ['Dönem Brüt Yakıt (TL)', dashTotalFuelGross],
                      ['Dönem İskonto Kazancı (TL)', dashTotalFuelDiscount],
                      ['Dönem Net Yakıt (TL)', dashTotalFuelNet],
                      ...(isAdmin
                        ? [
                            ['Mutabık Fatura Sayısı', opetStats.matchedInvoices],
                            ['Farklı Fatura Sayısı', opetStats.mismatchInvoices],
                          ]
                        : []),
                    ]
                  )
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                <p className="text-xs font-bold text-emerald-600/80 mb-1">Yakıta Açık</p>
                <p className="text-xl font-black text-emerald-600 tabular-nums">{opetStats.open} Araç</p>
              </div>
              <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/20">
                <p className="text-xs font-bold text-red-500/80 mb-1">Yakıta Kapalı</p>
                <p className="text-xl font-black text-red-500 tabular-nums">{opetStats.closed} Araç</p>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                <p className="text-xs font-bold text-emerald-600/80 mb-1">Dönem İskonto</p>
                <p className="text-lg font-black text-emerald-600 tabular-nums">
                  ₺{dashTotalFuelDiscount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20">
                <p className="text-xs font-bold text-blue-600/80 mb-1">
                  {isAdmin ? 'Mutabık Fatura' : 'Dönem Fiş'}
                </p>
                <p className="text-lg font-black text-blue-600 tabular-nums">
                  {isAdmin
                    ? `${opetStats.matchedInvoices} / ${opetStats.matchedInvoices + opetStats.mismatchInvoices}`
                    : `${filteredFuel.length} Adet`}
                </p>
              </div>
            </div>
          </motion.div>

          {/* En Yüksek Maliyetli İlk 5 Araç */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className={`md:col-span-2 xl:col-span-7 print:col-span-7 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col ${cardPrintClass(
              'card-top-vehicles'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold truncate">En Yüksek Maliyetli İlk 5 Araç</h3>
                  <p className="text-[11px] text-foreground/55 font-semibold truncate">{periodLabel} • Yakıt (Net) + Diğer</p>
                </div>
              </div>
              <CardExportButton
                title="En Yüksek Maliyetli Araçlar"
                onExportPDF={() => triggerCardPdf('card-top-vehicles')}
                onExportExcel={() =>
                  exportToExcel(
                    'En_Yuksek_Maliyetli_Araclar',
                    ['Sıra', 'Plaka', 'Yakıt (LT)', 'Net Yakıt (TL)', 'Diğer Masraf (TL)', 'Toplam Maliyet (TL)'],
                    topCostVehicles.map((item, idx) => [
                      idx + 1,
                      item.plate,
                      Number(item.liters.toFixed(2)),
                      Number(item.fuelNet.toFixed(2)),
                      Number(item.other.toFixed(2)),
                      Number(item.total.toFixed(2)),
                    ])
                  )
                }
              />
            </div>

            {topCostVehicles.length === 0 ? (
              <p className="text-sm text-foreground/45 font-bold text-center py-4">
                Seçili dönemde araç bazlı maliyet kaydı bulunmuyor.
              </p>
            ) : (
              <div className="space-y-2.5">
                {topCostVehicles.map((item, idx) => (
                  <div
                    key={item.plate}
                    className="p-3 rounded-2xl bg-accent/25 border border-border/70 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="w-6 h-6 rounded-full bg-red-500/15 text-red-500 text-xs font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-black text-sm truncate">{item.plate}</p>
                        <p className="text-[11px] font-semibold text-foreground/60 tabular-nums truncate">
                          {item.liters.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} LT • Yakıt: ₺
                          {item.fuelNet.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} • Diğer: ₺
                          {item.other.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                        </p>
                      </div>
                    </div>
                    <span className="font-black text-sm sm:text-base text-red-500 tabular-nums shrink-0 text-right">
                      ₺{item.total.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>

          {/* Masraf Dağılımı */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.44 }}
            className={`md:col-span-2 xl:col-span-5 print:col-span-5 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col ${cardPrintClass(
              'card-expense-dist'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={() => navigate('/expenses')}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0">
                  <PieChart className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold group-hover:text-primary transition-colors flex items-center gap-1.5 min-w-0">
                  <span className="truncate">Masraf Dağılımı</span>
                  <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0 print:hidden" />
                </h3>
              </button>
              <CardExportButton
                title="Masraf Dağılımı"
                onExportPDF={() => triggerCardPdf('card-expense-dist')}
                onExportExcel={() =>
                  exportToExcel(
                    'Masraf_Dagilimi',
                    ['Masraf Tipi', 'Net Tutar (TL)', 'Oran (%)'],
                    sortedExpenses.map(([type, amount]) => [
                      type,
                      Number(amount.toFixed(2)),
                      totalNetAllExpenses > 0 ? Number(((amount / totalNetAllExpenses) * 100).toFixed(1)) : 0,
                    ])
                  )
                }
              />
            </div>
            <div className="flex-1 space-y-3 max-h-64 overflow-y-auto custom-scrollbar pr-1">
              {sortedExpenses.length > 0 ? (
                sortedExpenses.map(([type, amount]) => (
                  <div key={type} className="flex items-center justify-between gap-2">
                    <span className="font-bold text-foreground/75 text-sm truncate min-w-0 flex-1">{type}</span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="w-14 h-2 bg-accent rounded-full overflow-hidden hidden sm:block">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${totalNetAllExpenses > 0 ? (amount / totalNetAllExpenses) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="font-black text-sm text-right tabular-nums">
                        ₺{amount.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-foreground/40 font-bold mt-4 text-center">Masraf kaydı yok</p>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* BÖLÜM 3: EVRAK, ONAY & HASAR TAKİBİ                                   */}
      {/* ===================================================================== */}
      <section className="flex flex-col gap-4">
        <div className={`flex items-center gap-2 text-xs font-black uppercase tracking-wider text-foreground/55 border-b border-border/60 pb-2 ${sectionHideInSinglePrint}`}>
          <CalendarClock className="w-4 h-4 text-orange-500" />
          <span>3. Belgeler, Onaylar &amp; Hasar Takibi</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 print:grid-cols-12 gap-4 sm:gap-5 print:gap-3">
          {/* Proforma Onay Merkezi */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.48 }}
            className={`xl:col-span-6 print:col-span-6 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 relative ${cardPrintClass(
              'card-approvals'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={() => navigate('/documents')}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold truncate group-hover:text-primary transition-colors flex items-center gap-1.5">
                    <span className="truncate">Proforma Onay Merkezi</span>
                    <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0 print:hidden" />
                  </h3>
                  <p className="text-[11px] text-foreground/55 font-semibold truncate">
                    {periodLabel} • {filteredApprovals.length} talep
                  </p>
                </div>
              </button>
              <CardExportButton
                title="Proforma Onay Merkezi"
                onExportPDF={() => triggerCardPdf('card-approvals')}
                onExportExcel={() =>
                  exportToExcel(
                    'Proforma_Onay_Ozeti',
                    ['Tarih', 'Plaka', 'İşlem Tipi', 'Tutar (TL)', 'Durum', 'Açıklama'],
                    filteredApprovals.map((a) => [
                      new Date(a.date).toLocaleDateString('tr-TR'),
                      a.plate,
                      a.type,
                      Number(a.amount || 0),
                      a.status,
                      a.description || '-',
                    ])
                  )
                }
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <div className="bg-orange-500/10 border border-orange-500/20 p-3 rounded-xl flex flex-col items-center justify-center text-center">
                <Clock className="w-5 h-5 text-orange-500 mb-1" />
                <p className="text-xl sm:text-2xl font-black text-orange-600 tabular-nums">{pendingApprovals}</p>
                <p className="text-[11px] font-bold text-orange-600/75 mt-0.5 leading-tight">Bekleyen</p>
              </div>
              <div className="bg-green-500/10 border border-green-500/20 p-3 rounded-xl flex flex-col items-center justify-center text-center">
                <CheckCircle className="w-5 h-5 text-green-500 mb-1" />
                <p className="text-xl sm:text-2xl font-black text-green-600 tabular-nums">{approvedApprovals}</p>
                <p className="text-[11px] font-bold text-green-600/75 mt-0.5 leading-tight">Onaylanan</p>
              </div>
              <div className="bg-red-500/10 border border-red-500/20 p-3 rounded-xl flex flex-col items-center justify-center text-center">
                <XCircle className="w-5 h-5 text-red-500 mb-1" />
                <p className="text-xl sm:text-2xl font-black text-red-500 tabular-nums">{rejectedApprovals}</p>
                <p className="text-[11px] font-bold text-red-500/75 mt-0.5 leading-tight">Reddedilen</p>
              </div>
            </div>
          </motion.div>

          {/* Hasar ve Envanter */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.52 }}
            className={`xl:col-span-6 print:col-span-6 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 relative ${cardPrintClass(
              'card-damage'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <button
                type="button"
                onClick={() => navigate('/accidents')}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold truncate group-hover:text-primary transition-colors flex items-center gap-1.5">
                    <span className="truncate">Hasar ve Lastik Envanteri</span>
                    <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0 print:hidden" />
                  </h3>
                  <p className="text-[11px] text-foreground/55 font-semibold truncate">
                    Dönemde {filteredAccidents.length} kaza (₺{periodAccidentCost.toLocaleString('tr-TR')})
                  </p>
                </div>
              </button>
              <CardExportButton
                title="Hasar ve Envanter"
                onExportPDF={() => triggerCardPdf('card-damage')}
                onExportExcel={() =>
                  exportToExcel(
                    'Hasar_ve_Envanter',
                    ['Metrik', 'Değer'],
                    [
                      ['Açık / Devam Eden Hasar Dosyası', activeDamageFiles],
                      ['Dönem İçi Kaza Kaydı', filteredAccidents.length],
                      ['Dönem İçi Tahmini Hasar (TL)', periodAccidentCost],
                      ['Kış Lastiği Takılı Araç', `${winterTireCount} / ${totalVehicles}`],
                    ]
                  )
                }
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-orange-500/5 border border-orange-500/20 p-4 rounded-xl flex items-center gap-3.5">
                <ShieldAlert className="w-7 h-7 text-orange-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-orange-600/75">Aktif Hasar Dosyası</p>
                  <p className="text-xl font-black text-orange-600 tabular-nums">{activeDamageFiles} Adet</p>
                </div>
              </div>
              <div className="bg-blue-500/5 border border-blue-500/20 p-4 rounded-xl flex items-center gap-3.5">
                <Disc className="w-7 h-7 text-blue-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-blue-600/75">Kış Lastiği Takılı</p>
                  <p className="text-xl font-black text-blue-600 tabular-nums">
                    {winterTireCount} / {totalVehicles} Araç
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Belge & Yaklaşan Alarmlar */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.56 }}
            className={`md:col-span-2 xl:col-span-12 print:col-span-12 print-avoid-break bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 print:p-4 flex flex-col ${cardPrintClass(
              'card-alarms'
            )}`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
              <button
                type="button"
                onClick={() => navigate('/documents')}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <div className="w-10 h-10 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center shrink-0">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <h3 className="text-base sm:text-lg font-bold group-hover:text-primary transition-colors flex items-center gap-1.5 min-w-0">
                  <span>Belge &amp; Yaklaşan Alarmlar</span>
                  <ArrowUpRight className="w-4 h-4 opacity-50 shrink-0 print:hidden" />
                </h3>
              </button>
              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                <span className="text-[10px] font-extrabold bg-orange-500/15 text-orange-500 px-2 py-1 rounded-md whitespace-nowrap">
                  {upcomingAlarms.length} Alarm
                </span>
                <CardExportButton
                  title="Belge ve Yaklaşan Alarmlar"
                  onExportPDF={() => triggerCardPdf('card-alarms')}
                  onExportExcel={() =>
                    exportToExcel(
                      'Belge_ve_Yaklasan_Alarmlar',
                      ['Kategori', 'Önem', 'Başlık', 'Detay'],
                      upcomingAlarms.map((a) => [a.category, a.severity, a.title, a.detail])
                    )
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-3 text-center">
                <p className="text-xs font-bold text-green-600 mb-1">Tam Belgeli</p>
                <p className="text-2xl font-black text-green-600 tabular-nums">{completeDocsCount}</p>
              </div>
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-center">
                <p className="text-xs font-bold text-red-500 mb-1">Eksik Belgeli</p>
                <p className="text-2xl font-black text-red-500 tabular-nums">{missingDocsCount}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
              {upcomingAlarms.length > 0 ? (
                upcomingAlarms.map((alarm) => (
                  <div
                    key={alarm.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border ${
                      alarm.severity === 'critical'
                        ? 'bg-red-500/10 border-red-500/20'
                        : 'bg-orange-500/5 border-orange-500/15'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`font-bold text-xs truncate ${
                          alarm.severity === 'critical' ? 'text-red-500' : 'text-orange-600'
                        }`}
                      >
                        {alarm.title}
                      </p>
                      <p className="text-[11px] text-foreground/60 font-semibold truncate">{alarm.detail}</p>
                    </div>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded bg-background border border-border shrink-0">
                      {alarm.category}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs font-bold text-green-600 text-center mt-2 md:col-span-2">
                  Tüm araçların belgeleri güncel.
                </p>
              )}
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
};
