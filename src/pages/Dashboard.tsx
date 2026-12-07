import React, { useState, useEffect } from 'react';
import { Select } from '../components/ui/Select';
import { Car, FileText, Receipt, Fuel, Clock, Calendar, Download, Settings2, User, AlertTriangle, MapPin, Trophy, ShieldAlert, Disc, Wrench, Activity, Users, BarChart3, Gauge, Wallet, ShieldCheck, CheckCircle, XCircle } from 'lucide-react';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { motion } from 'framer-motion';
import { api } from '../services/api';
import { computeFleetAlarms } from '../utils/alerts';

export const Dashboard = () => {
  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [activeExpenses, setActiveExpenses] = useState<any[]>([]);
  const [activeKMs, setActiveKMs] = useState<any[]>([]);
  const [activeApprovals, setActiveApprovals] = useState<any[]>([]);
  const [activeAccidents, setActiveAccidents] = useState<any[]>([]);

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
    };
    fetchDashboardData();
  }, []);

  const activeFuel = activeExpenses
    .filter((e: any) => e.type === 'Yakıt')
    .map((e: any) => ({
      ...e,
      liter: Number(e.liters || 0),
    }));

  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedYear, setSelectedYear] = useState('2026');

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
    { label: '2026', value: '2026' },
    { label: '2025', value: '2025' },
    { label: '2024', value: '2024' },
  ];

  // Filtered Expenses
  const filteredExpenses = activeExpenses.filter(exp => {
    if (selectedYear !== 'all') {
      const expYear = new Date(exp.date).getFullYear().toString();
      if (expYear !== selectedYear) return false;
    }
    if (selectedMonth !== 'all') {
      const expMonth = (new Date(exp.date).getMonth() + 1).toString();
      if (expMonth !== selectedMonth) return false;
    }
    return true;
  });
  const totalExpenseAmount = filteredExpenses.reduce((acc, curr) => acc + curr.amount, 0);

  const expenseCounts = filteredExpenses.reduce((acc, exp) => {
    acc[exp.type] = (acc[exp.type] || 0) + exp.amount;
    return acc;
  }, {} as Record<string, number>);
  const sortedExpenses = Object.entries(expenseCounts).sort((a, b) => b[1] - a[1]);

  // Filtered Fuel & KM
  const filteredFuel = activeFuel.filter(f => {
    if (selectedYear !== 'all') {
      const fYear = new Date(f.date).getFullYear().toString();
      if (fYear !== selectedYear) return false;
    }
    if (selectedMonth !== 'all') {
      const fMonth = (new Date(f.date).getMonth() + 1).toString();
      if (fMonth !== selectedMonth) return false;
    }
    return true;
  });

  const filteredKMs = activeKMs.filter(km => {
    if (selectedYear !== 'all' && km.year !== selectedYear) return false;
    if (selectedMonth !== 'all' && km.month !== selectedMonth) return false;
    return true;
  });

  const dashTotalLiters = filteredFuel.reduce((sum, curr) => sum + curr.liter, 0);
  const dashTotalFuelCost = filteredFuel.reduce((sum, curr) => sum + curr.amount, 0);
  const dashTotalDistance = filteredKMs.reduce((sum, curr) => sum + curr.distance, 0);
  const dashAvgConsumption = dashTotalDistance > 0 ? (dashTotalLiters / (dashTotalDistance / 100)).toFixed(1) : '-';

  // Derived Stats
  const totalVehicles = activeVehicles.length;
  const zimmetli = activeVehicles.filter(v => v.status === 'Zimmetli').length;
  const bosta = activeVehicles.filter(v => v.status === 'Boşta').length;
  const serviste = activeVehicles.filter(v => v.status === 'Serviste').length;

  // City Distribution
  const cityMap: Record<string, string> = { '34': 'İstanbul', '61': 'Trabzon', '52': 'Ordu', '08': 'Artvin', '53': 'Rize', '28': 'Giresun' };
  const cityCounts = activeVehicles.reduce((acc, v) => {
    const city = cityMap[v.city] || 'Diğer';
    acc[city] = (acc[city] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedCities = Object.entries(cityCounts).sort((a, b) => b[1] - a[1]);

  // Manager Distribution
  const managerCounts = activeVehicles.reduce((acc, v) => {
    const manager = v.manager || 'Atanmamış';
    if(manager === 'Atanmamış') return acc;
    acc[manager] = (acc[manager] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedManagers = Object.entries(managerCounts).sort((a, b) => b[1] - a[1]).slice(0, 5); // top 5

  // Document & Upcoming Alarms
  const missingDocsCount = activeVehicles.filter(v => !v.insuranceDate || !v.inspectionDate).length;
  const completeDocsCount = totalVehicles - missingDocsCount;
  const upcomingAlarms = computeFleetAlarms(activeVehicles, activeApprovals);
  const winterTireCount = activeVehicles.filter(v => v.tireType === 'Kışlık').length;

  // Approval Stats
  const pendingApprovals = activeApprovals.filter(a => a.status === 'Onay Bekliyor').length;
  const approvedApprovals = activeApprovals.filter(a => a.status === 'Onaylandı' || a.status === 'Masrafa İşlendi').length;
  const rejectedApprovals = activeApprovals.filter(a => a.status === 'Reddedildi').length;

  // Accident Stats
  const activeDamageFiles = activeAccidents.filter(a => a.status !== 'Tamamlandı' && a.status !== 'Pert').length;

  // Advanced Demographics
  const validYears = activeVehicles.filter(v => v.year && !isNaN(Number(v.year)) && Number(v.year) > 1950 && Number(v.year) < 2100).map(v => Number(v.year));
  const avgAge = validYears.length > 0 ? (validYears.reduce((a, b) => a + (2026 - b), 0) / validYears.length).toFixed(1) : '0';

  const validKm = activeVehicles.filter(v => (v.currentKm ?? v.km) !== undefined && !isNaN(Number(v.currentKm ?? v.km))).map(v => Number(v.currentKm ?? v.km));
  const avgKm = validKm.length > 0 ? Math.round(validKm.reduce((a, b) => a + b, 0) / validKm.length) : 0;

  const activeDrivers = zimmetli; // Sürücü sayısı aktif zimmetlere eşittir

  const fuelCounts = activeVehicles.reduce((acc, v) => {
    const fuel = v.fuelType || v.fuel || 'Bilinmiyor';
    acc[fuel] = (acc[fuel] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedFuels = Object.entries(fuelCounts).sort((a, b) => b[1] - a[1]);

  const ownershipCounts = activeVehicles.reduce((acc, v) => {
    const owner = v.ownership || 'Özmal (Güraks)';
    acc[owner] = (acc[owner] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const sortedOwnership = Object.entries(ownershipCounts).sort((a, b) => b[1] - a[1]);

  const handleExportExcel = () => {
    const headers = ['Plaka', 'Marka', 'Durum', 'Mülkiyet', 'Yakıt', 'Şube/İl', 'Sorumlu'];
    const data = activeVehicles.map(v => [
      v.plate, v.brand, v.status, v.ownership || '-', v.fuel || '-', cityMap[v.city] || 'Diğer', v.manager || '-'
    ]);
    exportToExcel('Filo_Genel_Ozet', headers, data);
  };

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
      {/* Print Only Header */}
      <div className="hidden print:block text-center mb-8 border-b-2 border-foreground pb-4">
        <h1 className="text-4xl font-black uppercase tracking-widest">Filo İstatistik Raporu</h1>
        <p className="text-xl font-bold mt-2">
          Dönem: {selectedMonth === 'all' ? 'Tüm Yıl' : months.find(m => m.value === selectedMonth)?.label} {selectedYear}
        </p>
      </div>

      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-2 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-primary/10 rounded-xl shrink-0">
              <Activity className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
            </div>
            Genel Filo Merkezi
          </h1>
          <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">Filonuzun tüm modüllerine ait anlık veriler ve analizler.</p>
        </div>
        
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 bg-card p-2 sm:p-2.5 rounded-2xl border border-border shadow-sm w-full xl:w-auto">
           <Select options={months} value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} />
           <Select options={years} value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} />
           <div className="col-span-2 sm:col-span-1 sm:ml-2 flex justify-start sm:justify-end">
             <ExportDropdown onExportPDF={() => window.print()} onExportExcel={handleExportExcel} />
           </div>
        </div>
      </div>

      {/* BENTO BOX GRID */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 auto-rows-[minmax(180px,_auto)]">
        
        {/* 1. Araç Durum Özeti (Span 8) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="md:col-span-8 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center gap-3 mb-4 sm:mb-6">
            <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0"><Car className="w-5 h-5"/></div>
            <h3 className="text-lg sm:text-xl font-bold">Filonun Genel Durumu</h3>
          </div>
          
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
             <div className="bg-accent/30 p-3.5 sm:p-4 rounded-2xl border border-border/50">
               <p className="text-xs sm:text-sm font-bold text-foreground/50 mb-1">Toplam Araç</p>
               <p className="text-2xl sm:text-3xl font-black">{totalVehicles}</p>
             </div>
             <div className="bg-green-500/10 p-3.5 sm:p-4 rounded-2xl border border-green-500/20">
               <p className="text-xs sm:text-sm font-bold text-green-600/70 mb-1">Zimmetli</p>
               <p className="text-2xl sm:text-3xl font-black text-green-600">{zimmetli}</p>
             </div>
             <div className="bg-orange-500/10 p-3.5 sm:p-4 rounded-2xl border border-orange-500/20">
               <p className="text-xs sm:text-sm font-bold text-orange-600/70 mb-1">Özmal (Güraks)</p>
               <p className="text-2xl sm:text-3xl font-black text-orange-600">{activeVehicles.filter(v => v.ownership === 'Özmal (Güraks)' || !v.ownership).length}</p>
             </div>
             <div className="bg-blue-500/10 p-3.5 sm:p-4 rounded-2xl border border-blue-500/20">
               <p className="text-xs sm:text-sm font-bold text-blue-600/70 mb-1">Kiralık</p>
               <p className="text-2xl sm:text-3xl font-black text-blue-600">{activeVehicles.filter(v => v.ownership === 'Kiralık (Dış Firma)').length}</p>
             </div>
          </div>
        </motion.div>

        {/* 2. Demografik Analiz (Span 4) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="md:col-span-4 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-cyan-500/10 text-cyan-500 rounded-xl flex items-center justify-center"><BarChart3 className="w-5 h-5"/></div>
            <h3 className="text-lg font-bold">Demografik Özet</h3>
          </div>
          <div className="space-y-4">
             <div className="flex items-center justify-between border-b border-border/50 pb-3">
               <div className="flex items-center gap-2 text-foreground/70"><Users className="w-4 h-4"/> <span className="font-bold text-sm">Aktif Sürücü Sayısı</span></div>
               <span className="font-black">{activeDrivers} Kişi</span>
             </div>
             <div className="flex items-center justify-between border-b border-border/50 pb-3">
               <div className="flex items-center gap-2 text-foreground/70"><Clock className="w-4 h-4"/> <span className="font-bold text-sm">Filo Yaş Ortalaması</span></div>
               <span className="font-black">{avgAge} Yıl</span>
             </div>
             <div className="flex items-center justify-between pb-1">
               <div className="flex items-center gap-2 text-foreground/70"><Gauge className="w-4 h-4"/> <span className="font-bold text-sm">Ortalama Kilometre</span></div>
               <span className="font-black">{avgKm.toLocaleString('tr-TR')} km</span>
             </div>
          </div>
        </motion.div>

        {/* 3. İl Bazlı Araç Dağılımı (Span 4) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="md:col-span-4 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 flex flex-col">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0"><MapPin className="w-5 h-5"/></div>
            <h3 className="text-lg font-bold">Bölge Dağılımı</h3>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto custom-scrollbar pr-2">
            {sortedCities.length > 0 ? sortedCities.map(([city, count]) => (
              <div key={city} className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm sm:text-base text-foreground/70 truncate">{city}</span>
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <div className="w-20 sm:w-32 h-2 bg-accent rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full" style={{ width: `${(count / totalVehicles) * 100}%` }} />
                  </div>
                  <span className="font-black text-sm w-4 text-right">{count}</span>
                </div>
              </div>
            )) : (
              <p className="text-sm text-foreground/40 font-bold mt-4 text-center">Henüz araç eklenmedi</p>
            )}
          </div>
        </motion.div>

        {/* 4. Sorumlu Yönetici Dağılımı (Span 4) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="md:col-span-4 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-purple-500/10 text-purple-500 rounded-xl flex items-center justify-center"><User className="w-5 h-5"/></div>
            <h3 className="text-lg font-bold">Yönetici Araç Sorumluluğu</h3>
          </div>
          <div className="space-y-4 mt-4">
            {sortedManagers.length > 0 ? sortedManagers.map(([manager, count], idx) => (
              <div key={manager} className="flex items-center justify-between bg-accent/30 p-3 rounded-xl border border-border/50">
                <div className="flex items-center gap-3">
                  <div className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-600 flex items-center justify-center text-xs font-black">{idx + 1}</div>
                  <span className="font-bold text-sm">{manager}</span>
                </div>
                <span className="font-black text-primary px-3 py-1 bg-primary/10 rounded-lg text-sm">{count} Araç</span>
              </div>
            )) : (
              <p className="text-sm text-foreground/40 font-bold text-center">Yönetici verisi yok</p>
            )}
          </div>
        </motion.div>

        {/* 5. Yakıt Tipi Dağılımı (Span 4) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="md:col-span-4 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 flex flex-col">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-green-500/10 text-green-500 rounded-xl flex items-center justify-center shrink-0"><Fuel className="w-5 h-5"/></div>
            <h3 className="text-lg font-bold">Yakıt Tipi Dağılımı</h3>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto custom-scrollbar pr-2 mt-2">
            {sortedFuels.length > 0 ? sortedFuels.map(([fuel, count]) => (
              <div key={fuel} className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm sm:text-base text-foreground/70 truncate">{fuel}</span>
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <div className="w-20 sm:w-32 h-2 bg-accent rounded-full overflow-hidden">
                    <div className="h-full bg-green-500 rounded-full" style={{ width: `${(count / totalVehicles) * 100}%` }} />
                  </div>
                  <span className="font-black text-sm w-4 text-right">{count}</span>
                </div>
              </div>
            )) : (
              <p className="text-sm text-foreground/40 font-bold mt-4 text-center">Veri yok</p>
            )}
          </div>
        </motion.div>

        {/* 6. Mülkiyet Durumu (Span 4) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="md:col-span-4 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center"><Car className="w-5 h-5"/></div>
              <h3 className="text-lg font-bold">Mülkiyet Dağılımı</h3>
            </div>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto custom-scrollbar pr-2 mt-2">
            {sortedOwnership.length > 0 ? sortedOwnership.map(([owner, count]) => (
              <div key={owner} className="flex items-center justify-between bg-accent/30 p-3 rounded-xl border border-border/50">
                <span className="font-bold text-sm text-foreground/80">{owner}</span>
                <span className="font-black text-orange-600 px-3 py-1 bg-orange-500/10 rounded-lg text-sm">{count} Araç</span>
              </div>
            )) : (
              <p className="text-sm text-foreground/40 font-bold mt-4 text-center">Veri yok</p>
            )}
          </div>
        </motion.div>

        {/* 7. Belge ve Yaklaşan Alarmlar (Span 4) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="md:col-span-4 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0"><FileText className="w-5 h-5"/></div>
              <h3 className="text-lg font-bold">Belge & Yaklaşan Alarmlar</h3>
            </div>
            <span className="text-[10px] font-extrabold bg-orange-500/15 text-orange-500 px-2 py-1 rounded-md">{upcomingAlarms.length} Alarm</span>
          </div>
          
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-3 text-center">
               <p className="text-xs font-bold text-green-600 mb-1">Tam Belgeli</p>
               <p className="text-2xl font-black text-green-600">{completeDocsCount}</p>
            </div>
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-center">
               <p className="text-xs font-bold text-red-500 mb-1">Eksik Belgeli</p>
               <p className="text-2xl font-black text-red-500">{missingDocsCount}</p>
            </div>
          </div>

          <div className="flex-1 space-y-2 max-h-40 overflow-y-auto custom-scrollbar pr-1">
            {upcomingAlarms.length > 0 ? upcomingAlarms.slice(0, 6).map((alarm) => (
              <div key={alarm.id} className={`flex items-center justify-between gap-2 p-2 rounded-lg border ${
                alarm.severity === 'critical' ? 'bg-red-500/10 border-red-500/20' : 'bg-orange-500/5 border-orange-500/15'
              }`}>
                <div className="min-w-0">
                  <p className={`font-bold text-xs truncate ${alarm.severity === 'critical' ? 'text-red-500' : 'text-orange-600'}`}>{alarm.title}</p>
                  <p className="text-[10px] text-foreground/60 font-semibold truncate">{alarm.detail}</p>
                </div>
                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-background border border-border shrink-0">{alarm.category}</span>
              </div>
            )) : (
              <p className="text-xs font-bold text-green-600 text-center mt-2">Tüm araçların belgeleri güncel.</p>
            )}
          </div>
        </motion.div>

        {/* 8. Masraf ve Yakıt Özeti (Span 8) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="md:col-span-8 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4 sm:mb-6">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-green-500/10 text-green-500 rounded-xl flex items-center justify-center shrink-0"><Receipt className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold truncate">Aylık Maliyet ve Yakıt Analizi</h3>
            </div>
            <span className="text-[10px] font-bold bg-primary text-primary-foreground px-2 py-1 rounded-md shrink-0">AKTİF VERİ</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
             <div className="bg-accent/30 p-4 rounded-xl flex items-center gap-4 border border-border/50">
               <Fuel className="w-8 h-8 text-primary/70" />
               <div>
                 <p className="text-xs font-bold text-foreground/50">Toplam Yakıt</p>
                 <p className="text-xl font-black">{dashTotalLiters.toLocaleString('tr-TR')} LT</p>
               </div>
             </div>
             <div className="bg-accent/30 p-4 rounded-xl flex items-center gap-4 border border-border/50">
               <Activity className="w-8 h-8 text-primary/70" />
               <div>
                 <p className="text-xs font-bold text-foreground/50">Ort. Tüketim</p>
                 <p className="text-xl font-black">{dashAvgConsumption} <span className="text-sm">L/100km</span></p>
               </div>
             </div>
             <div className="bg-red-500/10 p-4 rounded-xl flex items-center gap-4 border border-red-500/20">
               <Receipt className="w-8 h-8 text-red-500/70" />
               <div>
                 <p className="text-xs font-bold text-red-500/70">Yakıt Gideri</p>
                 <p className="text-xl font-black text-red-500">₺{dashTotalFuelCost.toLocaleString('tr-TR')}</p>
               </div>
             </div>
             <div className="bg-primary/10 p-4 rounded-xl flex items-center gap-4 border border-primary/20">
               <Wrench className="w-8 h-8 text-primary" />
               <div>
                 <p className="text-xs font-bold text-primary/70">Diğer Masraf</p>
                 <p className="text-xl font-black text-primary">₺{totalExpenseAmount.toLocaleString('tr-TR')}</p>
               </div>
             </div>
          </div>
        </motion.div>

        {/* Yeni Eklenen: Masraf Dağılımı (Span 4) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }} className="md:col-span-4 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 flex flex-col">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center"><Wallet className="w-5 h-5"/></div>
            <h3 className="text-lg font-bold">Masraf Dağılımı</h3>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto custom-scrollbar pr-2 mt-2">
            {sortedExpenses.length > 0 ? sortedExpenses.map(([type, amount]) => (
              <div key={type} className="flex items-center justify-between">
                <span className="font-bold text-foreground/70 text-sm">{type}</span>
                <div className="flex items-center gap-3">
                  <div className="w-20 h-2 bg-accent rounded-full overflow-hidden hidden sm:block">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${(amount / totalExpenseAmount) * 100}%` }} />
                  </div>
                  <span className="font-black text-sm text-right">₺{amount.toLocaleString('tr-TR')}</span>
                </div>
              </div>
            )) : (
              <p className="text-sm text-foreground/40 font-bold mt-4 text-center">Masraf kaydı yok</p>
            )}
          </div>
        </motion.div>

        {/* 9. Kaza ve Lastik Durumu (Span 6) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="md:col-span-6 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden">
           <div className="flex items-center justify-between gap-2 mb-4 sm:mb-6 relative z-10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center shrink-0"><ShieldAlert className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold truncate">Hasar ve Envanter</h3>
            </div>
            <span className="text-[10px] font-bold bg-primary text-primary-foreground px-2 py-1 rounded-md shrink-0">AKTİF VERİ</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 relative z-10">
             <div className="bg-orange-500/5 border border-orange-500/20 p-4 rounded-xl flex items-center gap-4">
               <ShieldAlert className="w-8 h-8 text-orange-500" />
               <div>
                 <p className="text-xs font-bold text-orange-600/70">Aktif Hasar Dosyası</p>
                 <p className="text-xl font-black text-orange-600">{activeDamageFiles} Adet</p>
               </div>
             </div>
             <div className="bg-blue-500/5 border border-blue-500/20 p-4 rounded-xl flex items-center gap-4">
               <Disc className="w-8 h-8 text-blue-500 shrink-0" />
               <div>
                 <p className="text-xs font-bold text-blue-600/70">Kış Lastiği Takılı</p>
                 <p className="text-xl font-black text-blue-600">{winterTireCount} / {totalVehicles} Araç</p>
               </div>
             </div>
          </div>
        </motion.div>

        {/* 10. Proforma Onay Özeti (Span 6) */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 }} className="md:col-span-6 bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden">
           <div className="flex items-center justify-between mb-4 sm:mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold">Proforma Onay Merkezi</h3>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
             <div className="bg-orange-500/10 border border-orange-500/20 p-2.5 sm:p-4 rounded-xl flex flex-col items-center justify-center text-center">
               <Clock className="w-5 h-5 sm:w-6 sm:h-6 text-orange-500 mb-1.5 sm:mb-2" />
               <p className="text-xl sm:text-2xl font-black text-orange-600">{pendingApprovals}</p>
               <p className="text-[11px] sm:text-xs font-bold text-orange-600/70 mt-1">Onay Bekleyen</p>
             </div>
             <div className="bg-green-500/10 border border-green-500/20 p-2.5 sm:p-4 rounded-xl flex flex-col items-center justify-center text-center">
               <CheckCircle className="w-5 h-5 sm:w-6 sm:h-6 text-green-500 mb-1.5 sm:mb-2" />
               <p className="text-xl sm:text-2xl font-black text-green-600">{approvedApprovals}</p>
               <p className="text-[11px] sm:text-xs font-bold text-green-600/70 mt-1">Onaylanan</p>
             </div>
             <div className="bg-red-500/10 border border-red-500/20 p-2.5 sm:p-4 rounded-xl flex flex-col items-center justify-center text-center">
               <XCircle className="w-5 h-5 sm:w-6 sm:h-6 text-red-500 mb-1.5 sm:mb-2" />
               <p className="text-xl sm:text-2xl font-black text-red-500">{rejectedApprovals}</p>
               <p className="text-[11px] sm:text-xs font-bold text-red-500/70 mt-1">Reddedilen</p>
             </div>
          </div>
        </motion.div>

      </div>
    </div>
  );
};
