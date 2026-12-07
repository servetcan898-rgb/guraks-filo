import React, { useState, useEffect } from 'react';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Fuel as FuelIcon, Plus, Download, UploadCloud, Search, Car, FileText, Settings2, Filter, Calculator, BarChart, ArrowDownToLine, Trash2 } from 'lucide-react';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../services/api';

interface FuelEntry {
  id: string;
  plate: string;
  date: string;
  liter: number;
  amount: number;
  station: string;
  description: string;
}

interface MonthlyKM {
  id: string;
  plate: string;
  month: string;
  year: string;
  distance: number;
}

export const Fuel = () => {
  const [activeTab, setActiveTab] = useState<'yakit' | 'km'>('yakit');
  const [fuelEntries, setFuelEntries] = useState<FuelEntry[]>([]);
  const [monthlyKMs, setMonthlyKMs] = useState<MonthlyKM[]>([]);
  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);

  useEffect(() => {
    const fetchFuelData = async () => {
      try {
        const [vehRes, expRes, kmRes] = await Promise.all([
          api.get('/vehicles'),
          api.get('/expenses'),
          api.get('/monthly-km'),
        ]);
        setActiveVehicles(vehRes.data || []);
        setFuelEntries(
          (expRes.data || [])
            .filter((e: any) => e.type === 'Yakıt')
            .map((e: any) => ({
              id: e.id,
              plate: e.plate,
              date: e.date,
              liter: Number(e.liters || 0),
              amount: Number(e.amount || 0),
              station: e.station || '',
              description: e.description || '',
              isDemo: e.isDemo,
            }))
        );
        setMonthlyKMs(kmRes.data || []);
      } catch (err) {
        console.error('Yakıt verileri yüklenemedi:', err);
      }
    };
    fetchFuelData();
  }, []);
  
  const [filterMonth, setFilterMonth] = useState('all');
  const [filterYear, setFilterYear] = useState(new Date().getFullYear().toString());
  const [filterPlate, setFilterPlate] = useState('all');

  // Filter Logic
  const filteredFuel = fuelEntries.filter(exp => {
    if (filterYear !== 'all') {
      const expYear = new Date(exp.date).getFullYear().toString();
      if (expYear !== filterYear) return false;
    }
    if (filterMonth !== 'all') {
      const expMonth = (new Date(exp.date).getMonth() + 1).toString();
      if (expMonth !== filterMonth) return false;
    }
    if (filterPlate !== 'all' && exp.plate !== filterPlate) return false;
    return true;
  });

  const filteredKM = monthlyKMs.filter(km => {
    if (filterYear !== 'all' && km.year !== filterYear) return false;
    if (filterMonth !== 'all' && km.month !== filterMonth) return false;
    if (filterPlate !== 'all' && km.plate !== filterPlate) return false;
    return true;
  });

  // Calculate Stats
  const totalLiters = filteredFuel.reduce((sum, curr) => sum + curr.liter, 0);
  const totalAmount = filteredFuel.reduce((sum, curr) => sum + curr.amount, 0);
  const totalDistance = filteredKM.reduce((sum, curr) => sum + curr.distance, 0);
  const avgConsumption = totalDistance > 0 ? (totalLiters / (totalDistance / 100)).toFixed(1) : '-';



  const handleExportExcelFuel = () => {
    const headers = ['Tarih', 'Plaka', 'İstasyon', 'Litre (LT)', 'Tutar (TL)', 'Açıklama'];
    const data = filteredFuel.map(f => [
      new Date(f.date).toLocaleDateString('tr-TR'),
      f.plate,
      f.station,
      f.liter,
      f.amount,
      f.description
    ]);
    exportToExcel('Yakit_Fisleri', headers, data);
  };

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
    { label: '2026', value: '2026' },
    { label: '2025', value: '2025' },
    { label: '2024', value: '2024' },
  ];

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-primary/10 rounded-xl shrink-0">
              <FuelIcon className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
            </div>
            Yakıt Yönetimi
          </h1>
          <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">Araçlarınızın yakıt alımlarını ve aylık kilometrelerini buradan takip edin.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
           <ExportDropdown 
             onExportPDF={() => window.print()} 
             onExportExcel={handleExportExcelFuel} 
           />

        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-card p-3 sm:p-4 rounded-2xl border border-border shadow-sm print:hidden flex flex-wrap items-center gap-3 sm:gap-4">
         <div className="flex items-center gap-2 text-foreground/60 font-bold w-full sm:w-auto mr-2 text-sm sm:text-base">
            <Filter className="w-4 h-4 sm:w-5 sm:h-5" /> Filtreler:
         </div>
         <div className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
            <Select 
              options={[{label: 'Tüm Araçlar', value: 'all'}, ...activeVehicles.map(v => ({label: v.plate, value: v.plate}))]} 
              value={filterPlate} 
              onChange={(e) => setFilterPlate(e.target.value)} 
            />
         </div>
         <div className="w-[calc(50%-0.375rem)] sm:w-40">
            <Select options={months} value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} />
         </div>
         <div className="w-[calc(50%-0.375rem)] sm:w-32">
            <Select options={years} value={filterYear} onChange={(e) => setFilterYear(e.target.value)} />
         </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0"><Calculator className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold text-foreground/80">Toplam Yakıt Hacmi</h3>
            </div>
          </div>
          <p className="text-3xl sm:text-4xl font-black relative z-10">{totalLiters.toLocaleString('tr-TR')} <span className="text-lg sm:text-xl font-bold text-foreground/50">LT</span></p>
        </div>
        
        <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center shrink-0"><BarChart className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold text-foreground/80">Toplam Yakıt Gideri</h3>
            </div>
          </div>
          <p className="text-3xl sm:text-4xl font-black text-red-500 relative z-10">₺{totalAmount.toLocaleString('tr-TR')}</p>
        </div>

        <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center shrink-0"><Car className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold text-foreground/80">Ortalama Tüketim</h3>
            </div>
          </div>
          <p className="text-3xl sm:text-4xl font-black relative z-10">{avgConsumption} <span className="text-lg sm:text-xl font-bold text-foreground/50">L/100km</span></p>
          <p className="text-xs text-foreground/50 mt-2">Ay içindeki toplam mesafe: {totalDistance} KM</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 border-b border-border overflow-x-auto">
        <button
          onClick={() => setActiveTab('yakit')}
          className={`pb-3 font-bold text-base sm:text-lg px-2 transition-colors whitespace-nowrap ${activeTab === 'yakit' ? 'border-b-2 border-primary text-primary' : 'text-foreground/50 hover:text-foreground'}`}
        >
          Yakıt Fişleri
        </button>
        <button
          onClick={() => setActiveTab('km')}
          className={`pb-3 font-bold text-base sm:text-lg px-2 transition-colors whitespace-nowrap ${activeTab === 'km' ? 'border-b-2 border-primary text-primary' : 'text-foreground/50 hover:text-foreground'}`}
        >
          Aylık KM Kayıtları
        </button>
      </div>

      {/* Tab Content: Yakıt Fişleri */}
      {activeTab === 'yakit' && (
        <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
          {filteredFuel.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6">
                <FuelIcon className="w-10 h-10 text-primary" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Yakıt Fişi Bulunamadı</h2>
              <p className="text-foreground/60 max-w-md mx-auto mb-8">Seçili filtrelere uygun herhangi bir yakıt alım kaydı sistemde bulunmuyor.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-accent/30 text-foreground/60 text-sm border-b border-border">
                    <th className="p-4 font-bold">Tarih</th>
                    <th className="p-4 font-bold">Araç Plakası</th>
                    <th className="p-4 font-bold">İstasyon</th>
                    <th className="p-4 font-bold text-right">Alınan Hacim (LT)</th>
                    <th className="p-4 font-bold text-right">Ödenen Tutar (TL)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFuel.map((exp) => (
                    <tr key={exp.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                      <td className="p-4 font-semibold text-sm">{new Date(exp.date).toLocaleDateString('tr-TR')}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <Car className="w-4 h-4 text-foreground/50" />
                          <span className="font-bold bg-background border border-border px-2 py-1 rounded-md text-xs">{exp.plate}</span>
                        </div>
                      </td>
                      <td className="p-4 font-semibold text-sm">{exp.station || '-'}</td>
                      <td className="p-4 font-black text-right">{exp.liter.toLocaleString('tr-TR')} LT</td>
                      <td className="p-4 font-black text-right text-red-500">₺{exp.amount.toLocaleString('tr-TR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Aylık KM */}
      {activeTab === 'km' && (
        <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between bg-accent/20">
            <h3 className="font-bold flex items-center gap-2"><FileText className="w-5 h-5 text-primary"/> Ay İçinde Yapılan KM Dağılımı</h3>
          </div>
          {filteredKM.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6">
                <BarChart className="w-10 h-10 text-primary" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Aylık KM Verisi Yok</h2>
              <p className="text-foreground/60 max-w-md mx-auto mb-8">Araçların o ay ne kadar yol yaptığını sisteme girerek yakıt tüketimi hesaplamalarını başlatabilirsiniz.</p>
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
                      <td className="p-4 font-semibold text-sm">{km.month} / {km.year}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <Car className="w-4 h-4 text-foreground/50" />
                          <span className="font-bold bg-background border border-border px-2 py-1 rounded-md text-xs">{km.plate}</span>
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

    </div>
  );
};
