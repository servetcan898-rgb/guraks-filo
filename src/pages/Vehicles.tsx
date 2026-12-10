import React, { useState, useEffect } from 'react';
import { Badge } from '../components/ui/Badge';
import { api } from '../services/api';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Car, Plus, Settings2, Download, UploadCloud, User, FileText, ChevronLeft, ChevronRight, FileSpreadsheet, Filter, Upload, Navigation, Power } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '../store/authStore';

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
  const [uploadedFilesMsg, setUploadedFilesMsg] = useState("");
  const [selectedOwnership, setSelectedOwnership] = useState<string>('Özmal (Güraks)');
  const [togglingOpetFuel, setTogglingOpetFuel] = useState(false);

  const [filterManager, setFilterManager] = useState('all');
  const [filterBrand, setFilterBrand] = useState('all');
  const [filterCity, setFilterCity] = useState('all');
  const [filterPlate, setFilterPlate] = useState('all');

  const uniqueManagers = Array.from(new Set(activeVehicles.map(v => v.manager).filter(Boolean)));
  const uniqueBrands = Array.from(new Set(activeVehicles.map(v => v.brand).filter(Boolean)));

  const filteredVehicles = activeVehicles.filter(v => {
    if (filterManager !== 'all' && v.manager !== filterManager) return false;
    if (filterBrand !== 'all' && v.brand !== filterBrand) return false;
    if (filterCity !== 'all' && v.city !== filterCity) return false;
    if (filterPlate !== 'all' && v.plate !== filterPlate) return false;
    return true;
  });

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        const response = await api.get('/vehicles');
        setActiveVehicles(response.data);
      } catch (error) {
        console.error('Error fetching vehicles:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchVehicles();
  }, []);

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
      'Sigorta Bitiş',
      'Muayene Bitiş',
    ];
    const data = filteredVehicles.map(v => [
      v.plate,
      v.brand || '-',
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
      v.inspectionDate ? new Date(v.inspectionDate).toLocaleDateString('tr-TR') : '-',
    ]);
    exportToExcel('Arac_Listesi', headers, data);
  };

  const handleAddVehicle = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    const vehicleData = {
      plate: (formData.get('plate') as string) || '-',
      brand: (formData.get('brand') as string) || '-',
      year: parseInt(formData.get('year') as string) || new Date().getFullYear(),
      chassis: (formData.get('chassis') as string) || '',
      engine: (formData.get('engine') as string) || '',
      color: (formData.get('color') as string) || '',
      city: (formData.get('city') as string) || '34',
      gear: (formData.get('gear') as string) || 'Otomatik',
      ownership: (formData.get('ownership') as string) || 'Özmal (Güraks)',
      rentalCompany: (formData.get('rentalCompany') as string) || null,
      insuranceDate: (formData.get('insuranceDate') as string) || null,
      inspectionDate: (formData.get('inspectionDate') as string) || null,
      currentKm: parseInt(formData.get('km') as string) || 0,
      fuelType: (formData.get('fuel') as string) || '',
      manager: (formData.get('manager') as string) || '',
      status: editingVehicleId ? (activeVehicles.find(v => v.id === editingVehicleId)?.status || 'Boşta') : 'Boşta',
    };

    try {
      if (editingVehicleId) {
        const response = await api.patch(`/vehicles/${editingVehicleId}`, vehicleData);
        setActiveVehicles(prev => prev.map(v => v.id === editingVehicleId ? response.data : v));
        setSelectedVehicle(response.data);
        setEditingVehicleId(null);
      } else {
        const response = await api.post('/vehicles', vehicleData);
        setActiveVehicles(prev => [response.data, ...prev]);
      }
      setAddModalOpen(false);
    } catch (error) {
      console.error('Error saving vehicle:', error);
      alert('Araç kaydedilirken bir hata oluştu.');
    }
  };

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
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
                onClick={() => {
                  setEditingVehicleId(null);
                  setSelectedOwnership('Özmal (Güraks)');
                  setAddModalOpen(true);
                }}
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
        <div className="bg-card p-3 sm:p-4 rounded-2xl border border-border shadow-sm print:hidden grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-4">
          <div className="col-span-2 sm:w-auto flex items-center gap-2 text-foreground/60 font-bold mr-2 text-sm sm:text-base">
            <Filter className="w-4 h-4 sm:w-5 sm:h-5" /> Filtreler:
          </div>
          <div className="sm:flex-1 sm:min-w-[160px]">
            <Select 
              options={[{label: 'Tüm Araçlar', value: 'all'}, ...activeVehicles.map(v => ({label: v.plate, value: v.plate}))]} 
              value={filterPlate} 
              onChange={(e) => setFilterPlate(e.target.value)} 
            />
          </div>
          <div className="sm:flex-1 sm:min-w-[160px]">
            <Select 
              options={[{label: 'Tüm Markalar', value: 'all'}, ...uniqueBrands.map(b => ({label: b as string, value: b as string}))]} 
              value={filterBrand} 
              onChange={(e) => setFilterBrand(e.target.value)} 
            />
          </div>
          <div className="sm:flex-1 sm:min-w-[160px]">
            <Select 
              options={[{label: 'Tüm Yöneticiler', value: 'all'}, ...uniqueManagers.map(m => ({label: m as string, value: m as string}))]} 
              value={filterManager} 
              onChange={(e) => setFilterManager(e.target.value)} 
            />
          </div>
          <div className="sm:flex-1 sm:min-w-[160px]">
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
              onClick={() => setAddModalOpen(true)}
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
          {filteredVehicles.map((vehicle, idx) => (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              key={idx}
              onClick={() => setSelectedVehicle(vehicle)}
              className="bg-card border border-border rounded-3xl print:rounded-xl overflow-hidden shadow-sm hover:shadow-xl hover:border-primary/50 cursor-pointer transition-all group flex flex-col h-full print-avoid-break"
            >
              {/* Photo Area - Empty Gray Placeholder (hidden in print for compact table-like cards) */}
              <div className="aspect-[4/3] print:aspect-auto print:py-2 print:px-4 print:bg-slate-50 print:border-b print:border-slate-200 bg-accent/50 flex flex-col items-center justify-center relative overflow-hidden">
                <Car className="w-16 h-16 text-foreground/20 group-hover:scale-110 transition-transform duration-500 print:hidden" />
                <span className="absolute bottom-3 right-3 bg-background/80 backdrop-blur-md px-3 py-1 rounded-xl text-xs font-bold shadow-sm text-foreground/50 print:hidden">Görsel Yüklenmedi</span>
                <div className="absolute top-3 left-3 print:static flex flex-wrap gap-1.5 print:w-full print:justify-between print:items-center">
                  <Badge variant={
                    vehicle.status === 'Zimmetli' ? 'success' : 
                    vehicle.status === 'Boşta' ? 'info' : 
                    vehicle.status === 'Serviste' ? 'warning' : 'default'
                  }>{vehicle.status}</Badge>
                </div>
              </div>
              
              <div className="p-5 flex flex-col flex-1">
                <h3 className="text-xl sm:text-2xl font-black tracking-tight mb-1">{vehicle.plate}</h3>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="text-foreground/60 font-medium text-sm">{vehicle.brand} • {vehicle.year}</p>
                  {vehicle.tireType && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-accent text-foreground/70 shrink-0">{vehicle.tireType}</span>
                  )}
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
          ))}
        </motion.div>
      )}

      {/* Add New Vehicle Modal Overlay */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-6 print:hidden">
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAddModalOpen(false)}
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
                <form id="add-vehicle-form" key={editingVehicleId || 'new'} onSubmit={handleAddVehicle} className="space-y-10">
                  {/* Araç Kimlik Bilgileri */}
                  <div>
                    <h3 className="text-lg font-bold mb-4 flex items-center gap-2 border-b border-border pb-2">
                      <Car className="w-5 h-5 text-primary" />
                      Araç Kimlik Bilgileri
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Plaka *</label>
                        <Input name="plate" defaultValue={editingVehicleId ? selectedVehicle?.plate : ''} placeholder="Örn: 34 ABC 123" required />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Marka / Model *</label>
                        <Input name="brand" defaultValue={editingVehicleId ? selectedVehicle?.brand : ''} placeholder="Örn: Renault Megane" required />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Model Yılı *</label>
                        <Input name="year" type="number" defaultValue={editingVehicleId ? selectedVehicle?.year : ''} placeholder="Örn: 2024" required />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Şasi Numarası</label>
                        <Input name="chassis" defaultValue={editingVehicleId ? selectedVehicle?.chassis : ''} placeholder="Araç şasi no" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Motor Numarası</label>
                        <Input name="engine" defaultValue={editingVehicleId ? selectedVehicle?.engine : ''} placeholder="Araç motor no" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Renk</label>
                        <Input name="color" defaultValue={editingVehicleId ? selectedVehicle?.color : ''} placeholder="Örn: Beyaz" />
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
                        <Input name="km" type="number" defaultValue={editingVehicleId ? (selectedVehicle?.currentKm ?? selectedVehicle?.km ?? 0) : ''} placeholder="Örn: 15000" required />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Kullanıldığı İl *</label>
                        <Select 
                          name="city"
                          defaultValue={editingVehicleId ? selectedVehicle?.city : '34'}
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
                          defaultValue={editingVehicleId ? (selectedVehicle?.fuelType ?? selectedVehicle?.fuel ?? 'Dizel') : 'Dizel'}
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
                          defaultValue={editingVehicleId ? selectedVehicle?.gear : 'Otomatik'}
                          options={[
                            { label: 'Otomatik', value: 'Otomatik' },
                            { label: 'Manuel', value: 'Manuel' }
                          ]} 
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Sigorta/Kasko Bitiş Tarihi</label>
                        <Input name="insuranceDate" type="date" defaultValue={editingVehicleId ? selectedVehicle?.insuranceDate : ''} />
                      </div>
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Muayene Geçerlilik Tarihi</label>
                        <Input name="inspectionDate" type="date" defaultValue={editingVehicleId ? selectedVehicle?.inspectionDate : ''} />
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
                        <label className="block text-sm font-extrabold mb-2 text-primary">Mülkiyet Durumu (Kiralık/Özmal) *</label>
                        <p className="text-xs text-foreground/60 mb-3">Aracın şirketin kendi malı mı yoksa kiralık mı olduğunu seçin.</p>
                        <Select 
                          name="ownership"
                          value={selectedOwnership}
                          onChange={(e) => setSelectedOwnership(e.target.value)}
                          options={[
                            { label: 'Özmal (Güraks)', value: 'Özmal (Güraks)' },
                            { label: 'Kiralık (Dış Firma)', value: 'Kiralık (Dış Firma)' }
                          ]} 
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-extrabold mb-2 text-primary">Sorumlu Yönetici (Araç Sorumlusu)</label>
                        <p className="text-xs text-foreground/60 mb-3">Bu aracı yöneten Araç Sorumlusu kullanıcısının Ad Soyad bilgisiyle eşleşir.</p>
                        <Input name="manager" list="manager-suggestions" defaultValue={editingVehicleId ? (selectedVehicle?.manager || '') : ''} placeholder="Örn: Servetcan Küçüksolak" />
                        <datalist id="manager-suggestions">
                          {uniqueManagers.map((m) => (
                            <option key={m} value={m} />
                          ))}
                        </datalist>
                      </div>
                      {selectedOwnership === 'Kiralık (Dış Firma)' && (
                        <div className="md:col-span-2 bg-blue-500/10 border border-blue-500/20 p-4 rounded-xl">
                          <label className="block text-sm font-extrabold mb-2 text-blue-600">Kiralama Firması Adı *</label>
                          <p className="text-xs text-blue-600/70 mb-2">Aracın kiralandığı firmanın tam unvanını girin (Örn: Avis, Garenta, Hedef Filo vb.)</p>
                          <Input name="rentalCompany" defaultValue={editingVehicleId ? selectedVehicle?.rentalCompany : ''} placeholder="Firma adı girin..." required />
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
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      
                      {/* Ruhsat Yükleme */}
                      <div className="border-2 border-dashed border-border rounded-2xl p-6 flex flex-col items-center justify-center text-center hover:bg-accent/50 hover:border-primary/50 transition-all cursor-pointer group">
                        <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                          <UploadCloud className="w-7 h-7 text-primary" />
                        </div>
                        <h4 className="font-bold mb-1">Ruhsat Fotoğrafı</h4>
                        <p className="text-xs text-foreground/50">Ön ve arka yüzü gösteren net bir fotoğraf (PNG, JPG, PDF)</p>
                        <button type="button" className="mt-4 px-4 py-2 text-xs font-bold bg-background border border-border rounded-lg group-hover:border-primary/30 transition-colors">Dosya Seç</button>
                      </div>

                      {/* Sigorta Poliçesi Yükleme */}
                      <div className="border-2 border-dashed border-border rounded-2xl p-6 flex flex-col items-center justify-center text-center hover:bg-accent/50 hover:border-primary/50 transition-all cursor-pointer group">
                        <div className="w-14 h-14 bg-blue-500/10 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                          <FileText className="w-7 h-7 text-blue-500" />
                        </div>
                        <h4 className="font-bold mb-1">Sigorta Poliçesi</h4>
                        <p className="text-xs text-foreground/50">Araca ait güncel trafik sigortası veya kasko poliçesi (PDF)</p>
                        <button type="button" className="mt-4 px-4 py-2 text-xs font-bold bg-background border border-border rounded-lg group-hover:border-primary/30 transition-colors">PDF Yükle</button>
                      </div>

                      {/* Araç Fotoğrafları Yükleme */}
                      <div 
                        onClick={() => {
                          const el = document.getElementById('file-upload-mock');
                          if(el) el.click();
                          setTimeout(() => setUploadedFilesMsg("3 Görsel Eklendi"), 500);
                        }}
                        className="border-2 border-dashed border-border rounded-2xl p-6 flex flex-col items-center justify-center text-center hover:bg-accent/50 hover:border-primary/50 transition-all cursor-pointer group"
                      >
                        <input type="file" id="file-upload-mock" multiple className="hidden" />
                        <div className="w-14 h-14 bg-orange-500/10 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                          <Car className="w-7 h-7 text-orange-500" />
                        </div>
                        <h4 className="font-bold mb-1">Araç Fotoğrafları</h4>
                        <p className="text-xs text-foreground/50">{uploadedFilesMsg || 'Aracın güncel durumunu gösteren fotoğraflar (Sınırsız)'}</p>
                        <button type="button" className="mt-4 px-4 py-2 text-xs font-bold bg-background border border-border rounded-lg group-hover:border-primary/30 transition-colors">Görsel Seç</button>
                      </div>

                    </div>
                  </div>

                </form>
              </div>

              <div className="p-6 border-t border-border bg-accent/30 flex items-center justify-end gap-3">
                <button 
                  onClick={() => setAddModalOpen(false)}
                  className="px-6 py-3 rounded-xl font-bold bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors"
                >
                  İptal Et
                </button>
                <button 
                  type="submit"
                  form="add-vehicle-form"
                  className="px-6 py-3 rounded-xl font-bold bg-primary text-primary-foreground shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95"
                >
                  {editingVehicleId ? 'Değişiklikleri Kaydet' : 'Aracı Kaydet'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Vehicle Detail Slide-over (Drawer) */}
      <AnimatePresence>
        {selectedVehicle && (
          <div className="fixed inset-0 z-[1300] flex justify-end print:hidden">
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
              className="bg-card w-full max-w-2xl h-full border-l border-border shadow-2xl relative z-10 flex flex-col"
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
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-foreground/80">Araç Fotoğrafları (0)</h3>
                    <button 
                      onClick={() => setFullscreenGalleryOpen(true)}
                      className="text-xs font-bold text-primary hover:underline px-2 py-1"
                    >
                      Tam Ekranda Gör
                    </button>
                  </div>
                  <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
                    {[1, 2, 3, 4, 5].map((item) => (
                      <div 
                        key={item} 
                        onClick={() => setFullscreenGalleryOpen(true)}
                        className="w-48 h-32 flex-shrink-0 bg-accent/50 rounded-2xl flex flex-col items-center justify-center border-2 border-dashed border-border/50 hover:border-primary/50 cursor-pointer transition-colors group"
                      >
                        <Car className="w-8 h-8 text-foreground/20 mb-2 group-hover:scale-110 transition-transform" />
                        <p className="text-[10px] font-bold text-foreground/40 uppercase">Görsel Yok</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Stats Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="bg-accent/30 p-4 rounded-2xl text-center">
                    <p className="text-xs text-foreground/50 font-bold mb-1">Durum</p>
                    <Badge variant={selectedVehicle.status === 'Zimmetli' ? 'success' : selectedVehicle.status === 'Boşta' ? 'info' : 'warning'}>{selectedVehicle.status}</Badge>
                  </div>
                  <div className="bg-accent/30 p-4 rounded-2xl text-center">
                    <p className="text-xs text-foreground/50 font-bold mb-1">KM</p>
                    <p className="font-black text-lg">{Number(selectedVehicle.currentKm || selectedVehicle.km || 0).toLocaleString('tr-TR')}</p>
                  </div>
                  <div className="bg-accent/30 p-4 rounded-2xl text-center">
                    <p className="text-xs text-foreground/50 font-bold mb-1">Yıl</p>
                    <p className="font-black text-lg">{selectedVehicle.year}</p>
                  </div>
                  <div className="bg-accent/30 p-4 rounded-2xl text-center">
                    <p className="text-xs text-foreground/50 font-bold mb-1">Marka</p>
                    <p className="font-black text-lg whitespace-nowrap overflow-hidden text-ellipsis px-1" title={selectedVehicle.brand}>{selectedVehicle.brand}</p>
                  </div>
                </div>

                {/* Details List */}
                <div>
                  <h3 className="text-lg font-bold mb-4 border-b border-border pb-2 flex items-center gap-2">
                    <Settings2 className="w-5 h-5 text-primary" /> Operasyonel Detaylar
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Sorumlu Yönetici</p>
                      <p className="font-semibold">{selectedVehicle.manager || 'Atanmamış'}</p>
                    </div>
                    {selectedVehicle.assignedPersonnel && (
                      <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                        <p className="text-xs text-blue-600 font-bold mb-1">Zimmetli Personel</p>
                        <p className="font-black text-blue-700">{selectedVehicle.assignedPersonnel}</p>
                      </div>
                    )}
                    <div className="p-4 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Kullanıldığı İl</p>
                      <p className="font-semibold">{selectedVehicle.city === '34' ? 'İstanbul' : selectedVehicle.city === '61' ? 'Trabzon' : selectedVehicle.city === '52' ? 'Ordu' : selectedVehicle.city === '08' ? 'Artvin' : selectedVehicle.city === '53' ? 'Rize' : selectedVehicle.city === '28' ? 'Giresun' : selectedVehicle.city || 'Diğer'}</p>
                    </div>
                    <div className="p-4 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Şasi Numarası</p>
                      <p className="font-semibold">{selectedVehicle.chassis || 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-4 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Motor Numarası</p>
                      <p className="font-semibold">{selectedVehicle.engine || 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-4 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Renk</p>
                      <p className="font-semibold">{selectedVehicle.color || 'Belirtilmemiş'}</p>
                    </div>
                    <div className="p-4 bg-background border border-border rounded-xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Yakıt & Vites Tipi</p>
                      <p className="font-semibold">{selectedVehicle.fuelType || selectedVehicle.fuel || 'Bilinmiyor'} • {selectedVehicle.gear || 'Bilinmiyor'}</p>
                    </div>
                    <div className="p-4 bg-background border border-border rounded-xl col-span-1 sm:col-span-2">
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
                    <div className="flex items-center justify-between p-4 bg-background border border-border rounded-xl">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-bold">Sigorta / Kasko</p>
                          <p className="text-xs text-foreground/60">Bitiş: {selectedVehicle.insuranceDate ? new Date(selectedVehicle.insuranceDate).toLocaleDateString('tr-TR') : 'Tarih Girilmemiş'}</p>
                        </div>
                      </div>
                      <button className="text-xs font-bold bg-accent hover:bg-accent/80 transition-colors px-3 py-1.5 rounded-lg border border-border shadow-sm">Görüntüle</button>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-background border border-border rounded-xl">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center">
                          <Settings2 className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-bold">Araç Muayenesi</p>
                          <p className="text-xs text-foreground/60">Bitiş: {selectedVehicle.inspectionDate ? new Date(selectedVehicle.inspectionDate).toLocaleDateString('tr-TR') : 'Tarih Girilmemiş'}</p>
                        </div>
                      </div>
                      <button className="text-xs font-bold bg-accent hover:bg-accent/80 transition-colors px-3 py-1.5 rounded-lg border border-border shadow-sm">Görüntüle</button>
                    </div>
                  </div>
                </div>

              </div>

              <div className="p-4 sm:p-6 border-t border-border bg-background flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button 
                  onClick={() => navigate(`/tracking?vehicleId=${selectedVehicle.id}`)}
                  className="w-full sm:w-auto sm:flex-1 py-3 px-4 rounded-xl font-bold bg-primary/10 text-primary border border-primary/25 hover:bg-primary hover:text-primary-foreground transition-colors flex items-center justify-center gap-2">
                  <Navigation className="w-4 h-4" />
                  Canlı Konum / Rota
                </button>
                {isAdmin && (
                  <>
                    <button 
                      onClick={() => {
                        setEditingVehicleId(selectedVehicle.id);
                        setSelectedOwnership(selectedVehicle.ownership || 'Özmal (Güraks)');
                        setAddModalOpen(true);
                      }}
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
        )}
      </AnimatePresence>

      {/* Fullscreen Slider Gallery Overlay */}
      <AnimatePresence>
        {isFullscreenGalleryOpen && (
          <div className="fixed inset-0 z-[1400] flex flex-col items-center justify-between bg-background/95 backdrop-blur-xl p-4 sm:p-10 print:hidden">
            <div className="w-full max-w-5xl flex items-center justify-between gap-3 shrink-0">
              <h2 className="text-base sm:text-2xl font-black text-foreground/80 truncate">
                {selectedVehicle?.plate} - Görsel {currentPhotoIndex + 1} / 5
              </h2>
              <button 
                onClick={() => setFullscreenGalleryOpen(false)}
                className="w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center rounded-2xl bg-card border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shadow-xl shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="w-full max-w-5xl flex items-center justify-center gap-4 flex-1 min-h-0 my-4 relative">
              <button 
                onClick={() => setCurrentPhotoIndex(prev => prev > 0 ? prev - 1 : 4)}
                className="hidden sm:flex w-12 h-12 lg:w-14 lg:h-14 items-center justify-center rounded-full bg-card border border-border hover:bg-accent hover:text-primary transition-colors font-bold shadow-xl shrink-0"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>

              <AnimatePresence mode="wait">
                <motion.div 
                  key={currentPhotoIndex}
                  initial={{ opacity: 0, x: 50 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -50 }}
                  transition={{ type: "tween", duration: 0.3 }}
                  className="w-full max-w-4xl min-h-[240px] sm:aspect-[16/9] bg-accent/30 rounded-2xl sm:rounded-3xl flex flex-col items-center justify-center border border-border/50 shadow-2xl p-6 text-center overflow-hidden"
                >
                  <Car className="w-16 h-16 sm:w-24 sm:h-24 text-foreground/15 mb-3 sm:mb-4" />
                  <p className="text-base sm:text-xl font-bold text-foreground/30 uppercase tracking-widest mb-2 sm:mb-3">Görsel Yüklenmedi</p>
                  <p className="text-xs sm:text-sm font-bold text-foreground/50 max-w-md">Sistem buluta bağlandığında gerçek yüksek çözünürlüklü fotoğraflar burada gösterilecektir.</p>
                </motion.div>
              </AnimatePresence>

              <button 
                onClick={() => setCurrentPhotoIndex(prev => prev < 4 ? prev + 1 : 0)}
                className="hidden sm:flex w-12 h-12 lg:w-14 lg:h-14 items-center justify-center rounded-full bg-card border border-border hover:bg-accent hover:text-primary transition-colors font-bold shadow-xl shrink-0"
              >
                <ChevronRight className="w-7 h-7" />
              </button>
            </div>
            
            <div className="flex items-center justify-center gap-4 shrink-0">
              <button 
                onClick={() => setCurrentPhotoIndex(prev => prev > 0 ? prev - 1 : 4)}
                className="sm:hidden w-10 h-10 flex items-center justify-center rounded-full bg-card border border-border hover:bg-accent hover:text-primary transition-colors shadow-md"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex gap-2">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className={`h-2 rounded-full transition-all duration-300 ${currentPhotoIndex === idx ? 'bg-primary w-8' : 'bg-foreground/20 w-2'}`} />
                ))}
              </div>
              <button 
                onClick={() => setCurrentPhotoIndex(prev => prev < 4 ? prev + 1 : 0)}
                className="sm:hidden w-10 h-10 flex items-center justify-center rounded-full bg-card border border-border hover:bg-accent hover:text-primary transition-colors shadow-md"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
