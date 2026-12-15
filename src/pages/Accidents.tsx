import React, { useState, useEffect } from 'react';
import { ShieldAlert, Plus, CheckCircle, Clock, AlertTriangle, Car, FileText, Info, Camera, PenTool, PhoneCall, HelpCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Select } from '../components/ui/Select';
import { Input } from '../components/ui/Input';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { api } from '../services/api';
import { comparePlates } from '../utils/vehicleStatus';
import { useAuthStore } from '../store/authStore';

type AccidentStatus = 'Tutanak Bekleniyor' | 'Eksper Aşamasında' | 'Serviste Onarımda' | 'Tamamlandı' | 'Pert';
type FaultRate = '%100 Bizde' | '%100 Karşı Tarafta' | '%50 - %50' | 'Belirsiz / Bekliyor';

interface AccidentRecord {
  id: string;
  plate: string;
  date: string;
  driver: string;
  faultRate: FaultRate;
  status: AccidentStatus;
  amount: number;
  description: string;
}

export const Accidents = () => {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const [activeTab, setActiveTab] = useState<'dosyalar' | 'prosedur'>('dosyalar');
  const [isAddModalOpen, setAddModalOpen] = useState(false);
  const [selectedPlateForModal, setSelectedPlateForModal] = useState('');
  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [accidents, setAccidents] = useState<AccidentRecord[]>([]);

  useEffect(() => {
    const fetchAccidents = async () => {
      try {
        const [vehRes, accRes] = await Promise.all([
          api.get('/vehicles'),
          api.get('/accidents'),
        ]);
        setActiveVehicles([...(vehRes.data || [])].sort((a, b) => comparePlates(a.plate, b.plate)));
        setAccidents(accRes.data || []);
      } catch (err) {
        console.error('Kaza verileri yüklenemedi:', err);
      }
    };
    fetchAccidents();
  }, []);

  const handleAddAccident = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const payload = {
      plate: formData.get('plate') as string,
      date: formData.get('date') as string,
      driver: formData.get('driver') as string,
      faultRate: formData.get('faultRate') as FaultRate,
      status: formData.get('status') as AccidentStatus,
      amount: Number(formData.get('amount') || 0),
      description: formData.get('description') as string || '',
    };

    try {
      const res = await api.post('/accidents', payload);
      setAccidents(prev => [res.data, ...prev]);
      setAddModalOpen(false);
    } catch (err) {
      console.error('Kaza kaydı eklenemedi:', err);
      alert('Kaza kaydı eklenirken hata oluştu.');
    }
  };

  const handleStatusChange = async (id: string, newStatus: AccidentStatus) => {
    try {
      await api.patch(`/accidents/${id}`, { status: newStatus });
      setAccidents(prev => prev.map(acc => acc.id === id ? { ...acc, status: newStatus } : acc));
    } catch (err) {
      console.error('Kaza durumu güncellenemedi:', err);
    }
  };

  const handleExportExcel = () => {
    const headers = ['Tarih', 'Plaka', 'Sürücü', 'Kusur Oranı', 'Durum', 'Tahmini Hasar (TL)', 'Açıklama'];
    const data = accidents.map(a => [
      new Date(a.date).toLocaleDateString('tr-TR'),
      a.plate,
      a.driver,
      a.faultRate,
      a.status,
      Number(a.amount || 0),
      a.description || '-',
    ]);
    exportToExcel('Kaza_Hasar_Raporu', headers, data);
  };

  const getStatusBadge = (status: AccidentStatus) => {
    switch(status) {
      case 'Tutanak Bekleniyor':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-red-500/10 text-red-600 rounded-lg text-xs font-bold border border-red-500/20"><FileText className="w-3.5 h-3.5"/> Tutanak Bkl.</span>;
      case 'Eksper Aşamasında':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-orange-500/10 text-orange-600 rounded-lg text-xs font-bold border border-orange-500/20"><Clock className="w-3.5 h-3.5"/> Eksperde</span>;
      case 'Serviste Onarımda':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-blue-500/10 text-blue-600 rounded-lg text-xs font-bold border border-blue-500/20"><PenTool className="w-3.5 h-3.5"/> Onarımda</span>;
      case 'Tamamlandı':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-green-500/10 text-green-600 rounded-lg text-xs font-bold border border-green-500/20"><CheckCircle className="w-3.5 h-3.5"/> Tamamlandı</span>;
      case 'Pert':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-slate-500/10 text-slate-600 rounded-lg text-xs font-bold border border-slate-500/20"><AlertTriangle className="w-3.5 h-3.5"/> Pert</span>;
    }
  };

  const selectedVehicle = activeVehicles.find(v => v.plate === selectedPlateForModal) || activeVehicles[0];
  const hasInsurance = !!selectedVehicle?.insuranceDate;
  const hasInspection = !!selectedVehicle?.inspectionDate;

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
      <div className="hidden print:block text-center mb-4 border-b-2 border-slate-300 pb-3">
        <h1 className="text-2xl font-black uppercase tracking-wider">Güraks Filo — Kaza ve Hasar Raporu</h1>
        <p className="text-sm font-bold mt-1 text-slate-600">
          {activeTab === 'dosyalar' ? `Toplam Hasar Dosyası: ${accidents.length}` : 'Kaza Prosedürleri'} • Yazdırma: {new Date().toLocaleDateString('tr-TR')}
        </p>
      </div>

      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 shrink-0 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-orange-500/10 rounded-xl shrink-0">
              <ShieldAlert className="w-6 h-6 sm:w-7 sm:h-7 text-orange-500" />
            </div>
            Kaza ve Hasar Yönetimi
          </h1>
          <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">Araçların karıştığı kazaları, hasar dosyalarını ve onarım süreçlerini takip edin.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 print:hidden">
           <ExportDropdown onExportPDF={() => window.print()} onExportExcel={handleExportExcel} />
           <button 
             onClick={() => {
               if(activeVehicles.length > 0 && !selectedPlateForModal) {
                 setSelectedPlateForModal(activeVehicles[0].plate);
               }
               setAddModalOpen(true);
             }}
             className="flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base rounded-xl bg-orange-500 text-white font-bold shadow-lg shadow-orange-500/20 hover:opacity-90 transition-all active:scale-95 whitespace-nowrap"
           >
             <Plus className="w-4 h-4 sm:w-5 sm:h-5" /> Yeni Kaza Kaydı
           </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 sm:gap-2 p-1.5 bg-accent/50 rounded-2xl w-full sm:w-max border border-border shadow-sm print:hidden overflow-x-auto shrink-0">
        <button 
          onClick={() => setActiveTab('dosyalar')}
          className={`flex-1 sm:flex-initial justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${activeTab === 'dosyalar' ? 'bg-background shadow-md text-foreground scale-100' : 'text-foreground/60 hover:text-foreground scale-95'}`}
        >
          <Car className={`w-4 h-4 shrink-0 ${activeTab === 'dosyalar' ? 'text-orange-500' : ''}`} />
          Hasar Dosyaları
        </button>
        <button 
          onClick={() => setActiveTab('prosedur')}
          className={`flex-1 sm:flex-initial justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${activeTab === 'prosedur' ? 'bg-background shadow-md text-foreground scale-100' : 'text-foreground/60 hover:text-foreground scale-95'}`}
        >
          <Info className={`w-4 h-4 shrink-0 ${activeTab === 'prosedur' ? 'text-blue-500' : ''}`} />
          Kaza Prosedürleri
        </button>
      </div>

      {activeTab === 'dosyalar' && (
        <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden flex flex-col">
          {accidents.length === 0 ? (
            <div className="p-8 sm:p-10 text-center flex flex-col items-center justify-center text-foreground/40">
              <CheckCircle className="w-12 h-12 mb-3 text-green-500/50" />
              <p className="font-bold">Kayıtlı hasar dosyası bulunmuyor.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-accent/30 border-b border-border text-xs 2xl:text-sm">
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Kaza Tarihi</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Araç Plakası</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Sürücü</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Kusur Durumu</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold text-right">Hasar Tutarı</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold text-center">Durum</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold text-center print:hidden">Durum Güncelle</th>
                  </tr>
                </thead>
                <tbody>
                  {accidents.map((acc) => (
                    <tr key={acc.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                      <td className="px-2.5 py-3 2xl:p-4 font-semibold text-xs 2xl:text-sm">{new Date(acc.date).toLocaleDateString('tr-TR')}</td>
                      <td className="px-2.5 py-3 2xl:p-4">
                        <div className="flex items-center gap-1.5">
                          <Car className="w-3.5 h-3.5 text-foreground/50 shrink-0 hidden 2xl:block" />
                          <span className="font-bold bg-background border border-border px-2 py-0.5 rounded-md text-xs">{acc.plate}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-3 2xl:p-4 font-bold text-xs 2xl:text-sm">{acc.driver}</td>
                      <td className="px-2.5 py-3 2xl:p-4">
                         <span className={`text-xs font-bold px-2 py-1 rounded-md border ${acc.faultRate.includes('Bizde') ? 'bg-red-500/10 text-red-600 border-red-500/20' : acc.faultRate.includes('Karşı') ? 'bg-green-500/10 text-green-600 border-green-500/20' : 'bg-orange-500/10 text-orange-600 border-orange-500/20'}`}>
                           {acc.faultRate}
                         </span>
                      </td>
                      <td className="px-2.5 py-3 2xl:p-4 font-black text-right text-xs 2xl:text-sm">₺{acc.amount.toLocaleString('tr-TR')}</td>
                      <td className="px-2.5 py-3 2xl:p-4 text-center">
                        <div className="flex justify-center">
                          {getStatusBadge(acc.status)}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 2xl:p-4 text-center print:hidden">
                         {isAdmin ? (
                           <select 
                             className="text-xs font-bold bg-background border border-border rounded-lg px-2 py-1.5 max-w-[155px] focus:outline-none focus:ring-2 focus:ring-orange-500"
                             value={acc.status}
                             onChange={(e) => handleStatusChange(acc.id, e.target.value as AccidentStatus)}
                           >
                             <option value="Tutanak Bekleniyor">Tutanak Bekleniyor</option>
                             <option value="Eksper Aşamasında">Eksper Aşamasında</option>
                             <option value="Serviste Onarımda">Serviste Onarımda</option>
                             <option value="Tamamlandı">Tamamlandı</option>
                             <option value="Pert">Pert</option>
                           </select>
                         ) : (
                           <span className="text-[11px] font-bold text-foreground/45">Yönetici Yetkisinde</span>
                         )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'prosedur' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
           {/* Yasal Süreçler & Kurallar */}
           <div className="bg-card rounded-3xl border border-border shadow-sm p-6">
             <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border">
               <AlertTriangle className="w-6 h-6 text-red-500" />
               <h2 className="text-xl font-bold">Yasal Süreçler ve Kurallar</h2>
             </div>
             <ul className="space-y-4">
               <li className="flex gap-3">
                 <div className="mt-0.5 text-red-500"><HelpCircle className="w-5 h-5" /></div>
                 <div>
                   <p className="font-bold text-sm">Hangi Durumlarda Polis/Jandarma Çağrılmalı?</p>
                   <p className="text-sm text-foreground/70 mt-1">Kazada yaralanma veya ölüm varsa, karşı tarafın ehliyeti yoksa, alkol şüphesi varsa veya araçlardan biri kamuya aitse mutlaka kolluk kuvvetleri çağrılmalıdır.</p>
                 </div>
               </li>
               <li className="flex gap-3">
                 <div className="mt-0.5 text-blue-500"><PenTool className="w-5 h-5" /></div>
                 <div>
                   <p className="font-bold text-sm">Kaza Tespit Tutanağı</p>
                   <p className="text-sm text-foreground/70 mt-1">Maddi hasarlı trafik kazalarında her iki taraf anlaşıyorsa 'Kaza Tespit Tutanağı' doldurulmalı ve mutlaka ıslak imza ile imzalanmalıdır.</p>
                 </div>
               </li>
               <li className="flex gap-3">
                 <div className="mt-0.5 text-orange-500"><Camera className="w-5 h-5" /></div>
                 <div>
                   <p className="font-bold text-sm">Olay Yeri Fotoğrafları</p>
                   <p className="text-sm text-foreground/70 mt-1">Araçların kaza anındaki pozisyonları bozulmadan (geniş açılı, plakalar net görünecek şekilde) en az 4 farklı açıdan fotoğrafı çekilmelidir.</p>
                 </div>
               </li>
             </ul>
           </div>

           {/* İstenilecek Evraklar & Şirket İçi */}
           <div className="flex flex-col gap-6">
             <div className="bg-card rounded-3xl border border-border shadow-sm p-6">
               <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border">
                 <FileText className="w-6 h-6 text-blue-500" />
                 <h2 className="text-xl font-bold">Karşı Taraftan Talep Edilecek Evraklar</h2>
               </div>
               <ul className="space-y-3">
                 <li className="flex items-center gap-2 text-sm font-bold"><CheckCircle className="w-4 h-4 text-green-500" /> Sürücü Belgesi (Ehliyet) Fotokopisi/Fotoğrafı</li>
                 <li className="flex items-center gap-2 text-sm font-bold"><CheckCircle className="w-4 h-4 text-green-500" /> Araç Ruhsat Fotokopisi/Fotoğrafı</li>
                 <li className="flex items-center gap-2 text-sm font-bold"><CheckCircle className="w-4 h-4 text-green-500" /> Geçerli Trafik Sigortası Poliçe Örneği</li>
                 <li className="flex items-center gap-2 text-sm font-bold text-foreground/60">Tutanak tutulduysa, tutanağın her iki tarafça imzalı bir nüshası veya net fotoğrafı.</li>
               </ul>
             </div>
             
             <div className="bg-orange-500/5 rounded-3xl border border-orange-500/20 shadow-sm p-6">
               <div className="flex items-center gap-3 mb-6 pb-4 border-b border-orange-500/20">
                 <PhoneCall className="w-6 h-6 text-orange-500" />
                 <h2 className="text-xl font-bold text-orange-700">Şirket İçi Prosedürler</h2>
               </div>
               <p className="text-sm font-medium text-orange-800/80 mb-4">
                 Kaza anında tutanak işlemi bittikten hemen sonra Filo Yöneticisine haber verilmeli ve evraklar sisteme yüklenmek üzere merkeze iletilmelidir. Mümkünse hasarlı araç şirket anlaşmalı yetkili servise çekilmelidir.
               </p>
               <div className="px-4 py-2 bg-orange-500 text-white rounded-xl text-center font-bold">
                 Acil Destek / Filo Yöneticisi: 533 077 99 24
               </div>
             </div>
           </div>
        </div>
      )}

      {/* Add Accident Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-6 print:hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAddModalOpen(false)} className="absolute inset-0 bg-background/80 backdrop-blur-sm" />
            
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-card w-full max-w-2xl rounded-2xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col max-h-[92dvh] overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-border flex items-center justify-between bg-accent/30">
                <h2 className="text-lg sm:text-2xl font-bold flex items-center gap-2.5 sm:gap-3">
                  <span className="p-1.5 sm:p-2 bg-orange-500/10 text-orange-500 rounded-lg shrink-0">
                    <Plus className="w-5 h-5 sm:w-6 sm:h-6"/>
                  </span>
                  Yeni Hasar Dosyası / Kaza Kaydı
                </h2>
                <button onClick={() => setAddModalOpen(false)} className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shrink-0">✕</button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar">
                <form id="add-accident-form" onSubmit={handleAddAccident} className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">İlgili Araç *</label>
                      <Select 
                        name="plate"
                        value={selectedPlateForModal}
                        onChange={(e) => setSelectedPlateForModal(e.target.value)}
                        options={activeVehicles.map(v => ({ label: `${v.plate} (${v.brand})`, value: v.plate }))} 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Kaza Tarihi *</label>
                      <Input type="date" name="date" required />
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Sürücü (Olay Anında) *</label>
                      <Input name="driver" placeholder="Ad Soyad" required />
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Kusur Oranı *</label>
                      <Select 
                        name="faultRate"
                        options={[
                          {label: 'Belirsiz / Bekliyor', value: 'Belirsiz / Bekliyor'},
                          {label: '%100 Bizde (Tam Kusurlu)', value: '%100 Bizde'},
                          {label: '%100 Karşı Tarafta', value: '%100 Karşı Tarafta'},
                          {label: '%50 - %50', value: '%50 - %50'}
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Dosya Durumu *</label>
                      <Select 
                        name="status"
                        options={[
                          {label: 'Tutanak Bekleniyor', value: 'Tutanak Bekleniyor'},
                          {label: 'Eksper Aşamasında', value: 'Eksper Aşamasında'},
                          {label: 'Serviste Onarımda', value: 'Serviste Onarımda'},
                          {label: 'Tamamlandı', value: 'Tamamlandı'},
                          {label: 'Pert', value: 'Pert'}
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Tahmini Hasar (TL)</label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 z-10 pointer-events-none font-black text-foreground/65">₺</span>
                        <Input name="amount" type="number" step="0.01" placeholder="0" className="pl-10 text-xl font-bold" />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Kaza Özeti / Şikayet</label>
                      <Input name="description" placeholder="Kırmızı ışık ihlali sonucu arkadan çarpma vb." required />
                    </div>

                    <div className="sm:col-span-2 border-t border-border pt-6 mt-2">
                      <h3 className="text-lg font-bold flex items-center gap-2 mb-4 text-orange-600"><FileText className="w-5 h-5"/> Evrak Yüklemeleri</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        
                        <div className="bg-accent/30 p-4 rounded-2xl border border-border">
                          <p className="font-bold text-sm mb-3">Kendi Aracımız / Sürücümüz</p>
                          <div className="space-y-3">
                            <div>
                              <label className="block text-xs font-bold mb-1 text-foreground/70">Sürücü Ehliyeti (Ön/Arka) *</label>
                              <input type="file" multiple required className="block w-full text-xs font-bold file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-background file:text-foreground hover:file:bg-accent border border-border rounded-lg p-1.5" />
                            </div>
                            {!hasInspection && (
                              <div>
                                <label className="block text-xs font-bold mb-1 text-red-500">Araç Ruhsatı (Sistemde Eksik) *</label>
                                <input type="file" required className="block w-full text-xs font-bold file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-red-500/10 file:text-red-500 hover:file:bg-red-500/20 border border-red-500/20 rounded-lg p-1.5" />
                              </div>
                            )}
                            {!hasInsurance && (
                              <div>
                                <label className="block text-xs font-bold mb-1 text-red-500">Trafik Sigortası (Sistemde Eksik) *</label>
                                <input type="file" required className="block w-full text-xs font-bold file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-red-500/10 file:text-red-500 hover:file:bg-red-500/20 border border-red-500/20 rounded-lg p-1.5" />
                              </div>
                            )}
                            {hasInspection && hasInsurance && (
                               <p className="text-xs font-bold text-green-600 bg-green-500/10 p-2 rounded-lg border border-green-500/20 flex items-start gap-1.5">
                                 <CheckCircle className="w-4 h-4 shrink-0" />
                                 Ruhsat ve Sigorta belgeleri sistemde zaten kayıtlı. Tekrar yüklemenize gerek yok.
                               </p>
                            )}
                          </div>
                        </div>
                        
                        <div className="bg-blue-500/5 p-4 rounded-2xl border border-blue-500/20">
                          <p className="font-bold text-sm mb-3 text-blue-600">Karşı Taraf (Varsa)</p>
                          <div className="space-y-3">
                            <div>
                              <label className="block text-xs font-bold mb-1 text-blue-600/70">Karşı Sürücü Ehliyeti (Ön/Arka)</label>
                              <input type="file" multiple className="block w-full text-xs font-bold file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-blue-500/10 file:text-blue-600 hover:file:bg-blue-500/20 border border-blue-500/20 rounded-lg p-1.5" />
                            </div>
                            <div>
                              <label className="block text-xs font-bold mb-1 text-blue-600/70">Karşı Araç Ruhsatı</label>
                              <input type="file" className="block w-full text-xs font-bold file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-blue-500/10 file:text-blue-600 hover:file:bg-blue-500/20 border border-blue-500/20 rounded-lg p-1.5" />
                            </div>
                            <div>
                              <label className="block text-xs font-bold mb-1 text-blue-600/70">Karşı Trafik Sigortası</label>
                              <input type="file" className="block w-full text-xs font-bold file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-blue-500/10 file:text-blue-600 hover:file:bg-blue-500/20 border border-blue-500/20 rounded-lg p-1.5" />
                            </div>
                          </div>
                        </div>

                        <div className="sm:col-span-2 bg-orange-500/5 p-4 rounded-2xl border border-orange-500/20">
                          <label className="block text-xs font-bold mb-1 text-orange-600">Kaza Tespit Tutanağı / Olay Yeri Fotoğrafları *</label>
                          <input type="file" multiple required className="block w-full text-xs font-bold file:mr-2 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-orange-500/10 file:text-orange-600 hover:file:bg-orange-500/20 border border-orange-500/20 rounded-lg p-2" />
                        </div>

                      </div>
                    </div>
                  </div>
                </form>
              </div>

              <div className="p-4 sm:p-6 border-t border-border bg-accent/30 flex items-center justify-end gap-2.5 sm:gap-3">
                <button onClick={() => setAddModalOpen(false)} type="button" className="px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base rounded-xl font-bold bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors">İptal Et</button>
                <button type="submit" form="add-accident-form" className="px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base rounded-xl font-bold bg-orange-500 text-white shadow-lg shadow-orange-500/20 hover:opacity-90 transition-all active:scale-95">Dosyayı Aç</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
