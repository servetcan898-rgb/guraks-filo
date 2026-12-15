import React, { useState, useEffect } from 'react';
import { FileText, Plus, CheckCircle, XCircle, Clock, AlertTriangle, FileUp, Receipt, ShieldCheck, Car } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Select } from '../components/ui/Select';
import { Input } from '../components/ui/Input';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { computeFleetAlarms } from '../utils/alerts';
import { comparePlates, isPassiveVehicle } from '../utils/vehicleStatus';
import { useAuthStore } from '../store/authStore';

type ApprovalStatus = 'Onay Bekliyor' | 'Onaylandı' | 'Reddedildi' | 'Masrafa İşlendi';

interface ApprovalRequest {
  id: string;
  plate: string;
  type: string;
  amount: number;
  date: string;
  description: string;
  proformaName: string;
  status: ApprovalStatus;
}

export const Documents = () => {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'genel' | 'onay'>('onay');
  const [isAddModalOpen, setAddModalOpen] = useState(false);
  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [vehRes, appRes] = await Promise.all([
          api.get('/vehicles'),
          api.get('/approvals'),
        ]);
        setActiveVehicles([...(vehRes.data || [])].sort((a, b) => comparePlates(a.plate, b.plate)));
        setApprovals(appRes.data || []);
      } catch (err) {
        console.error('Belge ve onay verileri alınamadı:', err);
      }
    };
    fetchData();
  }, []);

  const handleAddRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const file = formData.get('proforma') as File;
    const fileName = file && file.name ? file.name : 'Belge Eklenmedi';

    const payload = {
      plate: formData.get('plate') as string,
      type: formData.get('type') as string,
      amount: Number(formData.get('amount') || 0),
      date: new Date().toISOString().split('T')[0],
      description: formData.get('description') as string || '',
      proformaName: fileName,
      status: 'Onay Bekliyor'
    };

    try {
      const res = await api.post('/approvals', payload);
      setApprovals(prev => [res.data, ...prev]);
      setAddModalOpen(false);
    } catch (err) {
      console.error('Onay talebi oluşturulamadı:', err);
      alert('Onay talebi kaydedilirken bir hata oluştu.');
    }
  };

  const handleStatusChange = async (id: string, newStatus: ApprovalStatus) => {
    try {
      await api.patch(`/approvals/${id}`, { status: newStatus });
      setApprovals(prev => prev.map(req => req.id === id ? { ...req, status: newStatus } : req));
    } catch (err) {
      console.error('Durum güncellenemedi:', err);
    }
  };

  const handleConvertToExpense = async (req: ApprovalRequest) => {
    if(!window.confirm(`${req.plate} plakalı aracın ${req.amount} TL tutarındaki işlemini 'Ödeme Bekleyen Masraf' olarak kaydetmek istiyor musunuz?`)) return;

    const vehicle = activeVehicles.find(v => v.plate === req.plate);
    try {
      await api.post('/expenses', {
        vehicleId: vehicle ? vehicle.id : null,
        plate: req.plate,
        type: req.type,
        amount: req.amount,
        date: new Date(req.date).toISOString(),
        description: `[Proforma Onaylı] ${req.description}`,
        status: 'Ödenecek (Fatura Girildi)',
        liters: null,
        station: null,
      });

      await handleStatusChange(req.id, 'Masrafa İşlendi');
      alert('İşlem başarıyla Masraf Yönetimi sayfasına eklendi.');
    } catch (err) {
      console.error('Masrafa aktarılamadı:', err);
      alert('Masrafa aktarılırken bir hata oluştu.');
    }
  };

  const handleExportExcel = () => {
    if (activeTab === 'genel') {
      const headers = ['Plaka', 'Marka / Model', 'Durum', 'Trafik Sigortası Bitiş', 'Kasko Bitiş', 'Muayene Bitiş', 'Belge Durumu'];
      const data = activeVehicles.map(v => {
        if (isPassiveVehicle(v)) {
          return [
            v.plate,
            v.brand || '-',
            v.status || '-',
            v.insuranceDate ? new Date(v.insuranceDate).toLocaleDateString('tr-TR') : '-',
            v.kaskoDate ? new Date(v.kaskoDate).toLocaleDateString('tr-TR') : (v.kaskoDocUrl ? 'Yüklü' : '-'),
            v.inspectionDate ? new Date(v.inspectionDate).toLocaleDateString('tr-TR') : '-',
            `Pasif (${v.status})`,
          ];
        }
        const missingList: string[] = [];
        if (!v.insuranceDate && !v.insuranceDocUrl) missingList.push('Trafik Sigortası');
        if (!v.kaskoDocUrl && !v.kaskoDate) missingList.push('Kasko');
        if (!v.inspectionDate && !v.inspectionDocUrl) missingList.push('Muayene');
        const missing = missingList.length === 0 ? 'Tam' : `${missingList.join(', ')} Eksik`;
        return [
          v.plate,
          v.brand || '-',
          v.status || '-',
          v.insuranceDate ? new Date(v.insuranceDate).toLocaleDateString('tr-TR') : '-',
          v.kaskoDate ? new Date(v.kaskoDate).toLocaleDateString('tr-TR') : (v.kaskoDocUrl ? 'Yüklü' : 'Eksik'),
          v.inspectionDate ? new Date(v.inspectionDate).toLocaleDateString('tr-TR') : '-',
          missing,
        ];
      });
      exportToExcel('Arac_Belgeleri_Takip', headers, data);
      return;
    }
    const headers = ['Tarih', 'Plaka', 'İşlem Tipi', 'Tutar (TL)', 'Proforma', 'Durum', 'Açıklama'];
    const data = approvals.map(a => [
      new Date(a.date).toLocaleDateString('tr-TR'),
      a.plate,
      a.type,
      Number(a.amount || 0),
      a.proformaName || '-',
      a.status,
      a.description || '-',
    ]);
    exportToExcel('Proforma_Onay_Listesi', headers, data);
  };

  const getStatusBadge = (status: ApprovalStatus) => {
    switch(status) {
      case 'Onay Bekliyor':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-orange-500/10 text-orange-600 rounded-lg text-xs font-bold border border-orange-500/20"><Clock className="w-3.5 h-3.5"/> Bekliyor</span>;
      case 'Onaylandı':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-green-500/10 text-green-600 rounded-lg text-xs font-bold border border-green-500/20"><CheckCircle className="w-3.5 h-3.5"/> Onaylandı</span>;
      case 'Reddedildi':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-red-500/10 text-red-600 rounded-lg text-xs font-bold border border-red-500/20"><XCircle className="w-3.5 h-3.5"/> Reddedildi</span>;
      case 'Masrafa İşlendi':
        return <span className="flex items-center gap-1.5 px-3 py-1 bg-blue-500/10 text-blue-600 rounded-lg text-xs font-bold border border-blue-500/20"><Receipt className="w-3.5 h-3.5"/> Tamamlandı</span>;
    }
  };

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
      <div className="hidden print:block text-center mb-4 border-b-2 border-slate-300 pb-3">
        <h1 className="text-2xl font-black uppercase tracking-wider">
          Güraks Filo — {activeTab === 'onay' ? 'Proforma & Onay Talepleri Raporu' : 'Araç Belgeleri & Yaklaşan Alarmlar'}
        </h1>
        <p className="text-sm font-bold mt-1 text-slate-600">
          Yazdırma Tarihi: {new Date().toLocaleDateString('tr-TR')}
        </p>
      </div>

      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 shrink-0 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-primary/10 rounded-xl shrink-0">
              <FileText className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
            </div>
            Belge ve Onay Merkezi
          </h1>
          <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">Araç belgelerini ve servis proforma onay süreçlerini yönetin.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 print:hidden">
           <ExportDropdown onExportPDF={() => window.print()} onExportExcel={handleExportExcel} />
           <button 
             onClick={() => setAddModalOpen(true)}
             className="flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95 whitespace-nowrap"
           >
             <Plus className="w-4 h-4 sm:w-5 sm:h-5" /> Yeni Onay Talebi
           </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 sm:gap-2 p-1.5 bg-accent/50 rounded-2xl w-full sm:w-max border border-border shadow-sm print:hidden overflow-x-auto shrink-0">
        <button 
          onClick={() => setActiveTab('onay')}
          className={`flex-1 sm:flex-initial justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${activeTab === 'onay' ? 'bg-background shadow-md text-foreground scale-100' : 'text-foreground/60 hover:text-foreground scale-95'}`}
        >
          <ShieldCheck className={`w-4 h-4 shrink-0 ${activeTab === 'onay' ? 'text-primary' : ''}`} />
          Proforma & Onaylar
        </button>
        <button 
          onClick={() => setActiveTab('genel')}
          className={`flex-1 sm:flex-initial justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${activeTab === 'genel' ? 'bg-background shadow-md text-foreground scale-100' : 'text-foreground/60 hover:text-foreground scale-95'}`}
        >
          <FileText className={`w-4 h-4 shrink-0 ${activeTab === 'genel' ? 'text-primary' : ''}`} />
          Araç Belgeleri
        </button>
      </div>

      {activeTab === 'onay' && (
        <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden flex flex-col">
          {approvals.length === 0 ? (
            <div className="p-8 sm:p-10 text-center flex flex-col items-center justify-center text-foreground/40">
              <CheckCircle className="w-12 h-12 mb-3 text-green-500/50" />
              <p className="font-bold">Bekleyen onay talebi bulunmuyor.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-accent/30 border-b border-border text-xs 2xl:text-sm">
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Tarih</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Araç Plakası</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">İşlem Tipi</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Yüklenen Proforma</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold text-right">Tahmini Tutar</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold text-center">Durum</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold text-center print:hidden">Aksiyon</th>
                  </tr>
                </thead>
                <tbody>
                  {approvals.map((req) => (
                    <tr key={req.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                      <td className="px-2.5 py-3 2xl:p-4 font-semibold text-xs 2xl:text-sm">{new Date(req.date).toLocaleDateString('tr-TR')}</td>
                      <td className="px-2.5 py-3 2xl:p-4">
                        <div className="flex items-center gap-1.5">
                          <Car className="w-3.5 h-3.5 text-foreground/50 shrink-0 hidden 2xl:block" />
                          <span className="font-bold bg-background border border-border px-2 py-0.5 rounded-md text-xs">{req.plate}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-3 2xl:p-4 font-bold text-xs 2xl:text-sm max-w-[125px] 2xl:max-w-none truncate" title={req.type}>{req.type}</td>
                      <td className="px-2.5 py-3 2xl:p-4">
                         <div className="flex items-center gap-1.5 text-primary font-bold text-xs bg-primary/5 px-2 py-1 rounded-lg w-max max-w-[130px] 2xl:max-w-[180px] truncate" title={req.proformaName}>
                           <FileUp className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{req.proformaName}</span>
                         </div>
                      </td>
                      <td className="px-2.5 py-3 2xl:p-4 font-black text-right text-red-500 text-xs 2xl:text-sm">₺{req.amount.toLocaleString('tr-TR')}</td>
                      <td className="px-2.5 py-3 2xl:p-4 text-center">
                        <div className="flex justify-center">
                          {getStatusBadge(req.status)}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 2xl:p-4 text-center print:hidden">
                         {!isAdmin ? (
                           <span className="text-[11px] font-bold text-foreground/45">
                             {req.status === 'Onay Bekliyor' ? 'Yönetici Onayında' : 'İşlem Yetkisi Yok'}
                           </span>
                         ) : (
                           <>
                             {req.status === 'Onay Bekliyor' && (
                               <div className="flex items-center justify-center gap-1.5">
                                 <button onClick={() => handleStatusChange(req.id, 'Onaylandı')} className="px-2.5 py-1 bg-green-500 text-white font-bold rounded-lg text-xs hover:bg-green-600 transition-colors shadow-sm active:scale-95">Onayla</button>
                                 <button onClick={() => handleStatusChange(req.id, 'Reddedildi')} className="px-2.5 py-1 bg-red-500 text-white font-bold rounded-lg text-xs hover:bg-red-600 transition-colors shadow-sm active:scale-95">Reddet</button>
                               </div>
                             )}
                             {req.status === 'Onaylandı' && (
                               <button onClick={() => handleConvertToExpense(req)} className="flex items-center gap-1 px-2.5 py-1 bg-blue-500 text-white font-bold rounded-lg text-xs hover:bg-blue-600 transition-colors shadow-sm mx-auto active:scale-95">
                                 <Receipt className="w-3.5 h-3.5 shrink-0"/> Masrafa İşle
                               </button>
                             )}
                             {(req.status === 'Reddedildi' || req.status === 'Masrafa İşlendi') && (
                               <span className="text-xs font-bold text-foreground/40">İşlem Yok</span>
                             )}
                           </>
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

      {activeTab === 'genel' && (
        <div className="space-y-6">
          <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4 sm:mb-6">
              <div className="flex items-center gap-3">
                <Clock className="w-6 h-6 text-red-500 shrink-0" />
                <h2 className="text-lg sm:text-xl font-bold">Yaklaşan Muayene, Sigorta ve Bakım Alarmları</h2>
              </div>
            </div>
            <div className="space-y-3">
              {computeFleetAlarms(activeVehicles, approvals).filter(a => a.category !== 'Onay' && a.category !== 'Eksik Evrak').map(alarm => (
                <div key={alarm.id} className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border ${
                  alarm.severity === 'critical' ? 'bg-red-500/10 border-red-500/25' : 'bg-orange-500/5 border-orange-500/20'
                }`}>
                  <div className="flex items-center gap-3 sm:gap-4">
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-black shrink-0 ${
                      alarm.severity === 'critical' ? 'bg-red-500 text-white' : 'bg-orange-500 text-white'
                    }`}>
                      {alarm.category}
                    </span>
                    <div>
                      <p className="font-bold text-sm sm:text-base">{alarm.title}</p>
                      <p className="text-xs font-semibold text-foreground/60">{alarm.detail}</p>
                    </div>
                  </div>
                </div>
              ))}
              {computeFleetAlarms(activeVehicles, approvals).filter(a => a.category !== 'Onay' && a.category !== 'Eksik Evrak').length === 0 && (
                <p className="text-sm font-bold text-foreground/50">Yaklaşan muayene, sigorta veya bakım alarmı bulunmuyor.</p>
              )}
            </div>
          </div>

          <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6">
            <div className="flex items-center gap-3 mb-4 sm:mb-6">
              <AlertTriangle className="w-6 h-6 text-orange-500 shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold">Eksik Belge Uyarısı Olan Araçlar</h2>
            </div>
            <div className="space-y-3">
              {activeVehicles.filter(v => !isPassiveVehicle(v) && (!v.insuranceDate || (!v.kaskoDocUrl && !v.kaskoDate) || !v.inspectionDate)).map(v => {
                const missingParts: string[] = [];
                if (!v.insuranceDate && !v.insuranceDocUrl) missingParts.push('Trafik Sigortası');
                if (!v.kaskoDocUrl && !v.kaskoDate) missingParts.push('Kasko Poliçesi');
                if (!v.inspectionDate && !v.inspectionDocUrl) missingParts.push('Muayene');
                return (
                <div key={v.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-orange-500/5 border border-orange-500/20 rounded-2xl">
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="w-10 h-10 bg-background rounded-xl border border-border flex items-center justify-center font-bold text-sm shrink-0">
                      {v.plate.replace(/^0/, '').slice(0, 2)}
                    </div>
                    <div>
                      <p className="font-bold">{v.plate}</p>
                      <p className="text-xs font-bold text-orange-600/70">
                        {missingParts.length > 0 ? `${missingParts.join(', ')} eksik!` : 'Eksik belge var!'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/vehicles')}
                    className="w-full sm:w-auto px-4 py-2 bg-background border border-border rounded-xl font-bold text-sm hover:bg-accent transition-colors print:hidden"
                  >
                    Dosya Yükle
                  </button>
                </div>
                );
              })}
              {activeVehicles.filter(v => !isPassiveVehicle(v) && (!v.insuranceDate || (!v.kaskoDocUrl && !v.kaskoDate) || !v.inspectionDate)).length === 0 && (
                <p className="text-sm font-bold text-green-600">Tüm aktif araçların belge girişleri tamamlanmış.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Request Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-6 print:hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAddModalOpen(false)} className="absolute inset-0 bg-background/80 backdrop-blur-sm" />
            
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-card w-full max-w-2xl rounded-2xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col max-h-[92dvh] overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-border flex items-center justify-between bg-accent/30">
                <h2 className="text-lg sm:text-2xl font-bold flex items-center gap-2.5 sm:gap-3">
                  <span className="p-1.5 sm:p-2 bg-primary/10 text-primary rounded-lg shrink-0">
                    <Plus className="w-5 h-5 sm:w-6 sm:h-6"/>
                  </span>
                  Yeni Proforma Onay Talebi
                </h2>
                <button onClick={() => setAddModalOpen(false)} className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shrink-0">✕</button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar">
                <form id="add-approval-form" onSubmit={handleAddRequest} className="space-y-6">
                  <div className="bg-blue-500/10 p-4 rounded-xl border border-blue-500/20 text-blue-600/80 text-sm font-bold flex items-start gap-3 mb-6">
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                    <p>Bakım, onarım ve lastik değişim işlemleri patron onayı olmadan başlatılamaz. Lütfen servisten aldığınız proforma faturayı yükleyip tahmini tutarı giriniz.</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">İlgili Araç *</label>
                      <Select 
                        name="plate"
                        options={activeVehicles.filter(v => !isPassiveVehicle(v)).map(v => ({ label: `${v.plate} (${v.brand})`, value: v.plate }))} 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">İşlem Tipi *</label>
                      <Select 
                        name="type"
                        options={[
                          {label: 'Bakım', value: 'Bakım'},
                          {label: 'Onarım / Arıza', value: 'Onarım'},
                          {label: 'Lastik Değişim/Alım', value: 'Lastik'}
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Tahmini Tutar (TL) *</label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 z-10 pointer-events-none font-black text-foreground/65">₺</span>
                        <Input name="amount" type="number" step="0.01" placeholder="Örn: 12500" required className="pl-10 text-xl font-bold" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Proforma Dosyası *</label>
                      <input type="file" name="proforma" required className="block w-full text-sm font-bold file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 bg-background border border-border rounded-xl p-2" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Açıklama / Şikayet</label>
                      <Input name="description" placeholder="Örn: 90.000 KM periyodik bakımı ve balata değişimi" />
                    </div>
                  </div>
                </form>
              </div>

              <div className="p-4 sm:p-6 border-t border-border bg-accent/30 flex items-center justify-end gap-3">
                <button onClick={() => setAddModalOpen(false)} type="button" className="px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base rounded-xl font-bold bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors">İptal Et</button>
                <button type="submit" form="add-approval-form" className="px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base rounded-xl font-bold bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95">Onaya Gönder</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
