import React, { useState, useEffect } from 'react';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Receipt, Plus, Download, UploadCloud, Search, FileText, Car, CreditCard, Wallet, Settings2, Filter } from 'lucide-react';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../services/api';
import { comparePlates } from '../utils/vehicleStatus';
import { useAuthStore } from '../store/authStore';

export const Expenses = () => {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const [isAddModalOpen, setAddModalOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<any | null>(null);
  const [selectedExpenseType, setSelectedExpenseType] = useState<string>('Bakım/Onarım');
  const [activeExpenses, setActiveExpenses] = useState<any[]>([]);
  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [filterMonth, setFilterMonth] = useState('all');
  const [filterYear, setFilterYear] = useState(new Date().getFullYear().toString());
  const [filterPlate, setFilterPlate] = useState('all');
  const [filterType, setFilterType] = useState('all');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [vehRes, expRes] = await Promise.all([
          api.get('/vehicles'),
          api.get('/expenses')
        ]);
        setActiveVehicles([...(vehRes.data || [])].sort((a, b) => comparePlates(a.plate, b.plate)));
        setActiveExpenses(expRes.data);
      } catch (error) {
        console.error('Veriler çekilirken hata:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleAddExpense = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const plate = formData.get('plate') as string || '';
    const vehicle = activeVehicles.find(v => v.plate === plate);
    
    if (!vehicle && !editingExpenseId) {
      alert('Lütfen geçerli bir araç seçin.');
      return;
    }

    const expenseData = {
      vehicleId: vehicle ? vehicle.id : (selectedExpense?.vehicleId || ''),
      plate: plate,
      type: formData.get('type') as string || '',
      amount: Number(formData.get('amount') || 0),
      date: new Date(formData.get('date') as string || new Date()).toISOString(),
      status: formData.get('status') as string || 'Ödendi',
      description: formData.get('description') as string || '',
      liters: formData.get('type') === 'Yakıt' ? Number(formData.get('liters') || 0) : null,
      station: formData.get('type') === 'Yakıt' ? (formData.get('station') as string) : null,
    };

    try {
      if (editingExpenseId) {
        // Fallback for no PUT api yet
        alert('Düzenleme backend tarafında henüz desteklenmiyor. Lütfen yeni kayıt oluşturun.');
      } else {
        const response = await api.post('/expenses', expenseData);
        setActiveExpenses(prev => [response.data, ...prev]);
        setAddModalOpen(false);
      }
    } catch (error) {
      console.error('Masraf kaydedilemedi:', error);
      alert('Masraf kaydedilirken hata oluştu.');
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await api.delete(`/expenses/${id}`);
      setActiveExpenses(prev => prev.filter(e => e.id !== id));
    } catch (err) {
      console.error('Masraf silinemedi:', err);
    }
  };

  // Filter logic
  const filteredExpenses = activeExpenses.filter(exp => {
    if (filterYear !== 'all') {
      const expYear = new Date(exp.date).getFullYear().toString();
      if (expYear !== filterYear) return false;
    }
    if (filterMonth !== 'all') {
      const expMonth = (new Date(exp.date).getMonth() + 1).toString();
      if (expMonth !== filterMonth) return false;
    }
    if (filterPlate !== 'all' && exp.plate !== filterPlate) return false;
    if (filterType !== 'all' && exp.type !== filterType) return false;
    return true;
  });

  const handleExportExcel = () => {
    const headers = ['Tarih', 'Plaka', 'Masraf Tipi', 'Litre', 'İstasyon', 'Açıklama', 'Durum', 'Tutar (TL)'];
    const data = filteredExpenses.map(exp => [
      new Date(exp.date).toLocaleDateString('tr-TR'),
      exp.plate,
      exp.type,
      exp.liters !== null && exp.liters !== undefined ? Number(exp.liters) : '-',
      exp.station || '-',
      exp.description || '-',
      exp.status,
      Number(exp.amount || 0),
    ]);
    exportToExcel('Masraf_Raporu', headers, data);
  };

  const totalAmount = filteredExpenses.reduce((acc, curr) => acc + curr.amount, 0);
  const unpaidAmount = filteredExpenses.filter(e => e.status.includes('Ödenecek')).reduce((acc, curr) => acc + curr.amount, 0);
  const pendingApprovals = filteredExpenses.filter(e => e.status.includes('Onay Bekliyor')).length;
  
  // Group by type for some quick stats
  const typeCounts = filteredExpenses.reduce((acc, curr) => {
    acc[curr.type] = (acc[curr.type] || 0) + curr.amount;
    return acc;
  }, {} as Record<string, number>);
  const sortedTypes = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);
  const highestExpenseType = sortedTypes.length > 0 ? sortedTypes[0][0] : '-';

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
      {/* Print Only Header */}
      <div className="hidden print:block text-center mb-4 border-b-2 border-slate-300 pb-3">
        <h1 className="text-2xl font-black uppercase tracking-wider">Güraks Filo — Masraf Raporu</h1>
        <p className="text-sm font-bold mt-1 text-slate-600">
          Dönem: {filterMonth === 'all' ? 'Tüm Aylar' : months.find(m => m.value === filterMonth)?.label} {filterYear === 'all' ? 'Tüm Yıllar' : filterYear} • Yazdırma: {new Date().toLocaleDateString('tr-TR')}
        </p>
      </div>

      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-primary/10 rounded-xl shrink-0">
              <Receipt className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
            </div>
            Masraf Yönetimi
          </h1>
          <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">Filonuzun yakıt harici tüm operasyonel giderlerini buradan takip edebilirsiniz.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
           <ExportDropdown 
             onExportPDF={() => window.print()} 
             onExportExcel={handleExportExcel} 
           />
           <button 
             onClick={() => {
               setEditingExpenseId(null);
               setSelectedExpense(null);
               setSelectedExpenseType('Bakım/Onarım');
               setAddModalOpen(true);
             }}
             className="flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95 whitespace-nowrap"
           >
             <Plus className="w-4 h-4 sm:w-5 sm:h-5" /> {isAdmin ? 'Fiş Ekle' : 'Bakım / Masraf Talebi Gir'}
           </button>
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
         <div className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
            <Select 
              options={[
                {label: 'Tüm Tipler', value: 'all'},
                {label: 'Yakıt', value: 'Yakıt'},
                {label: 'Bakım/Onarım', value: 'Bakım/Onarım'},
                {label: 'Trafik Cezası', value: 'Trafik Cezası'},
                {label: 'OGS/HGS', value: 'OGS/HGS'},
                {label: 'Temizlik/Yıkama', value: 'Temizlik/Yıkama'},
                {label: 'Lastik Değişimi', value: 'Lastik Değişimi'},
                {label: 'Sigorta/Kasko', value: 'Sigorta/Kasko'},
                {label: 'Diğer', value: 'Diğer'}
              ]} 
              value={filterType} 
              onChange={(e) => setFilterType(e.target.value)} 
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
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4 gap-4 sm:gap-6 print:gap-3">
        
        <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center shrink-0"><FileText className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold text-foreground/80">Onay Bekleyen</h3>
            </div>
          </div>
          <p className="text-3xl sm:text-4xl font-black text-orange-500 relative z-10">{pendingApprovals} <span className="text-base sm:text-lg font-bold text-foreground/50">İşlem</span></p>
        </div>

        <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0"><Wallet className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold text-foreground/80">Toplam Gider</h3>
            </div>
          </div>
          <p className="text-3xl sm:text-4xl font-black relative z-10">₺{totalAmount.toLocaleString('tr-TR')}</p>
        </div>
        
        <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center shrink-0"><CreditCard className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold text-foreground/80">Ödenecek Tutar</h3>
            </div>
          </div>
          <p className="text-3xl sm:text-4xl font-black text-red-500 relative z-10">₺{unpaidAmount.toLocaleString('tr-TR')}</p>
        </div>

        <div className="bg-card rounded-3xl border border-border shadow-sm p-4 sm:p-6 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3 sm:mb-4 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center shrink-0"><Search className="w-5 h-5"/></div>
              <h3 className="text-base sm:text-lg font-bold text-foreground/80">En Çok Harcama</h3>
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-black relative z-10 mt-2">{highestExpenseType}</p>
        </div>
      </div>

      {/* Expense List */}
      <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-border bg-accent/10 flex items-center justify-between">
           <h3 className="text-lg sm:text-xl font-bold flex items-center gap-2"><FileText className="w-5 h-5 text-primary" /> Fiş ve Fatura Dökümü</h3>
        </div>
        <div className="p-0">
          {filteredExpenses.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6">
                <Receipt className="w-10 h-10 text-primary" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Bu Dönemde Masraf Kaydı Yok</h2>
              <p className="text-foreground/60 max-w-md mx-auto mb-8">Seçilen ay ve yıla ait herhangi bir fiş, fatura veya bakım onarım gideri bulunmuyor.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-accent/30 text-foreground/60 text-xs 2xl:text-sm border-b border-border">
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Tarih</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Araç</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Masraf Tipi</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Açıklama</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold">Durum</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold text-right">Tutar</th>
                    <th className="px-2.5 py-3 2xl:p-4 font-bold text-center print:hidden">İşlem</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                      <td className="px-2.5 py-3 2xl:p-4 font-semibold text-xs 2xl:text-sm">{new Date(exp.date).toLocaleDateString('tr-TR')}</td>
                      <td className="px-2.5 py-3 2xl:p-4">
                        <div className="flex items-center gap-1.5">
                          <Car className="w-3.5 h-3.5 text-foreground/50 shrink-0 hidden 2xl:block" />
                          <span className="font-bold bg-background border border-border px-2 py-0.5 rounded-md text-xs">{exp.plate}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-3 2xl:p-4 font-semibold text-xs 2xl:text-sm max-w-[120px] 2xl:max-w-none truncate" title={exp.type}>{exp.type}</td>
                      <td className="px-2.5 py-3 2xl:p-4 text-xs 2xl:text-sm text-foreground/70 max-w-[120px] 2xl:max-w-[180px] truncate" title={exp.description}>{exp.description || '-'}</td>
                      <td className="px-2.5 py-3 2xl:p-4">
                        <Badge variant={
                          exp.status.includes('Ödendi') ? 'success' : 
                          exp.status.includes('Onay Bekliyor') ? 'warning' : 
                          exp.status.includes('Fatura Bekleniyor') ? 'info' : 'destructive'
                        }>{exp.status}</Badge>
                      </td>
                      <td className="px-2.5 py-3 2xl:p-4 font-black text-right text-xs 2xl:text-sm">₺{exp.amount.toLocaleString('tr-TR')}</td>
                      <td className="px-2.5 py-3 2xl:p-4 text-center print:hidden">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {isAdmin ? (
                          <>
                            {exp.status.includes('Onay Bekliyor') && (
                              <button onClick={async () => {
                                try {
                                  await api.patch(`/expenses/${exp.id}`, { status: 'Fatura Bekleniyor (Onaylandı)' });
                                  setActiveExpenses(prev => prev.map(e => e.id === exp.id ? { ...e, status: 'Fatura Bekleniyor (Onaylandı)' } : e));
                                } catch (err) { console.error(err); }
                              }} className="text-xs font-bold px-2 py-1 bg-green-500/10 text-green-600 border border-green-500/20 rounded-md hover:bg-green-500 hover:text-white transition-colors">
                                Onayla
                              </button>
                            )}
                            {exp.status.includes('Fatura Bekleniyor') && (
                              <button onClick={() => {
                                setEditingExpenseId(exp.id);
                                setSelectedExpense(exp);
                                setSelectedExpenseType(exp.type);
                                setAddModalOpen(true);
                              }} className="text-xs font-bold px-2 py-1 bg-blue-500/10 text-blue-600 border border-blue-500/20 rounded-md hover:bg-blue-500 hover:text-white transition-colors">
                                Fatura Gir
                              </button>
                            )}
                            {exp.status.includes('Ödenecek') && (
                              <button onClick={async () => {
                                try {
                                  await api.patch(`/expenses/${exp.id}`, { status: 'Ödendi' });
                                  setActiveExpenses(prev => prev.map(e => e.id === exp.id ? { ...e, status: 'Ödendi' } : e));
                                } catch (err) { console.error(err); }
                              }} className="text-xs font-bold px-2 py-1 bg-green-500/10 text-green-600 border border-green-500/20 rounded-md hover:bg-green-500 hover:text-white transition-colors">
                                Ödendi İşaretle
                              </button>
                            )}
                            <button 
                              onClick={() => {
                                setEditingExpenseId(exp.id);
                                setSelectedExpense(exp);
                                setSelectedExpenseType(exp.type);
                                setAddModalOpen(true);
                              }}
                              className="text-xs font-bold px-2 py-1 bg-accent border border-border rounded-md hover:text-primary transition-colors"
                            >
                              Düzenle
                            </button>
                            <button 
                              onClick={() => handleDeleteExpense(exp.id)}
                              className="text-xs font-bold px-2 py-1 bg-red-500/10 text-red-500 border border-red-500/20 rounded-md hover:bg-red-500 hover:text-white transition-colors"
                            >
                              Sil
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] font-bold text-foreground/45">Onay Yetkisi Yok</span>
                        )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-6 print:hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAddModalOpen(false)} className="absolute inset-0 bg-background/80 backdrop-blur-sm" />
            
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-card w-full max-w-2xl rounded-2xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col max-h-[92dvh] overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-border flex items-center justify-between bg-accent/30">
                <h2 className="text-lg sm:text-2xl font-bold flex items-center gap-2.5 sm:gap-3">
                  <span className="p-1.5 sm:p-2 bg-primary/10 text-primary rounded-lg">
                    {editingExpenseId ? <Settings2 className="w-5 h-5 sm:w-6 sm:h-6"/> : <Plus className="w-5 h-5 sm:w-6 sm:h-6"/>}
                  </span>
                  {editingExpenseId ? 'Masrafı Düzenle' : 'Yeni Masraf Ekle'}
                </h2>
                <button onClick={() => setAddModalOpen(false)} className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shrink-0">✕</button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar">
                <form id="add-expense-form" key={editingExpenseId || 'new'} onSubmit={handleAddExpense} className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">İlgili Araç *</label>
                      <Select 
                        name="plate"
                        defaultValue={editingExpenseId ? selectedExpense?.plate : ''}
                        options={activeVehicles.map(v => ({ label: `${v.plate} (${v.brand})`, value: v.plate }))} 
                      />
                      {activeVehicles.length === 0 && <p className="text-xs text-red-500 mt-1">Sistemde hiç araç yok!</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Masraf Tipi *</label>
                      <Select 
                        value={selectedExpenseType}
                        onChange={(e) => setSelectedExpenseType(e.target.value)}
                        name="type"
                        options={[
                          { label: 'Yakıt', value: 'Yakıt' },
                          { label: 'Bakım/Onarım', value: 'Bakım/Onarım' },
                          { label: 'Trafik Cezası', value: 'Trafik Cezası' },
                          { label: 'OGS/HGS', value: 'OGS/HGS' },
                          { label: 'Temizlik/Yıkama', value: 'Temizlik/Yıkama' },
                          { label: 'Lastik Değişimi', value: 'Lastik Değişimi' },
                          { label: 'Sigorta/Kasko', value: 'Sigorta/Kasko' },
                          { label: 'Diğer', value: 'Diğer' }
                        ]} 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Tarih *</label>
                      <Input name="date" type="date" defaultValue={editingExpenseId ? selectedExpense?.date : new Date().toISOString().split('T')[0]} required />
                    </div>
                    {selectedExpenseType === 'Yakıt' && (
                      <>
                        <div>
                          <label className="block text-sm font-bold mb-2 text-foreground/80">Litre *</label>
                          <Input name="liters" type="number" step="0.01" defaultValue={editingExpenseId ? selectedExpense?.liters : ''} placeholder="Örn: 45.5" required />
                        </div>
                        <div>
                          <label className="block text-sm font-bold mb-2 text-foreground/80">İstasyon *</label>
                          <Input name="station" defaultValue={editingExpenseId ? selectedExpense?.station : ''} placeholder="Örn: Shell" required />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Durum (İşlem Aşaması) *</label>
                      <Select 
                        defaultValue={isAdmin ? (editingExpenseId ? selectedExpense?.status : 'Ödendi') : 'Onay Bekliyor'}
                        name="status"
                        options={isAdmin ? [
                          { label: 'Onay Bekliyor (Proforma)', value: 'Onay Bekliyor (Proforma)' },
                          { label: 'Fatura Bekleniyor (Onaylandı)', value: 'Fatura Bekleniyor (Onaylandı)' },
                          { label: 'Ödenecek (Fatura Girildi)', value: 'Ödenecek (Fatura Girildi)' },
                          { label: 'Ödendi', value: 'Ödendi' }
                        ] : [
                          { label: 'Onay Bekliyor (Yönetici Onayı)', value: 'Onay Bekliyor' }
                        ]} 
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Tutar (TL) *</label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 z-10 pointer-events-none font-black text-foreground/65">₺</span>
                        <Input name="amount" type="number" defaultValue={editingExpenseId ? selectedExpense?.amount : ''} placeholder="Örn: 2500" required className="pl-10 text-xl font-bold" />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-bold mb-2 text-foreground/80">Açıklama / Detay</label>
                      <Input name="description" defaultValue={editingExpenseId ? selectedExpense?.description : ''} placeholder="Fatura veya işlem detayını buraya yazabilirsiniz..." />
                    </div>
                    <div className="sm:col-span-2">
                       <div className="border-2 border-dashed border-border rounded-2xl p-6 flex flex-col items-center justify-center text-center hover:bg-accent/50 hover:border-primary/50 transition-all cursor-pointer group">
                          <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                            <UploadCloud className="w-7 h-7 text-primary" />
                          </div>
                          <h4 className="font-bold mb-1">Fiş / Fatura Görseli Yükle</h4>
                          <p className="text-xs text-foreground/50">Gider pusulası veya faturanın fotoğrafı (İsteğe bağlı)</p>
                       </div>
                    </div>
                  </div>
                </form>
              </div>

              <div className="p-4 sm:p-6 border-t border-border bg-accent/30 flex items-center justify-end gap-3">
                <button onClick={() => setAddModalOpen(false)} type="button" className="px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base rounded-xl font-bold bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors">İptal Et</button>
                <button type="submit" form="add-expense-form" className="px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base rounded-xl font-bold bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95">Masrafı Kaydet</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
