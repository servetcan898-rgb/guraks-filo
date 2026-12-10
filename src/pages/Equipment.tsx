import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, Plus, CheckCircle, Search, AlertTriangle, Car, FileText, Info, Camera, PenTool, Key, UserCheck, ChevronRight, ChevronLeft, MapPin, Clock, Wrench, Gauge } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Select } from '../components/ui/Select';
import { Input } from '../components/ui/Input';
import { ExportDropdown } from '../components/ui/ExportDropdown';
import { exportToExcel } from '../utils/exportUtils';
import { VehicleDamageDiagram } from '../components/ui/VehicleDamageDiagram';
import { ReturnWizardModal } from '../components/ui/ReturnWizardModal';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';

interface Assignment {
  id: string;
  plate: string;
  personnel: string;
  deliverer: string;
  startDate: string;
  startKm: string;
  endDate: string | null;
  endKm: string | null;
  status: 'Aktif' | 'İade Edildi';
  // Wizard Data
  exteriorNotes: string;
  damageImage?: string;
  interiorNotes: string;
  equipmentNotes: string;
  fuelLevel: string;
  signatures: {
    deliverer: string | null; // dataURL
    receiver: string | null; // dataURL
  };
}

// Basic Signature Pad Component
const SignaturePad = ({ label, onSave }: { label: string, onSave: (data: string) => void }) => {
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
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    if(!ctx) return;
    const { x, y } = getScaledPoint(canvas, e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: any) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    if(!ctx) return;
    const { x, y } = getScaledPoint(canvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    if (hasDrawn && canvasRef.current) {
      onSave(canvasRef.current.toDataURL());
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    if(!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    onSave('');
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <label className="font-bold text-sm text-foreground/70">{label}</label>
      <div className="relative border-2 border-dashed border-border rounded-xl bg-accent/30 overflow-hidden max-w-full">
        <canvas 
          ref={canvasRef} 
          width={300} 
          height={150} 
          className="touch-none cursor-crosshair max-w-full h-auto"
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
        />
      </div>
      <button 
        type="button"
        onClick={clear} 
        className="text-xs font-bold text-red-500 hover:text-red-600"
      >
        Temizle
      </button>
    </div>
  );
};

export const Equipment = () => {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const [activeTab, setActiveTab] = useState<'aktif' | 'gecmis'>('aktif');
  const [isWizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [isReturnWizardOpen, setReturnWizardOpen] = useState(false);
  const [assignmentToReturn, setAssignmentToReturn] = useState<Assignment | null>(null);
  
  const [activeVehicles, setActiveVehicles] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [vehRes, asgRes] = await Promise.all([
          api.get('/vehicles'),
          api.get('/assignments')
        ]);
        setActiveVehicles(vehRes.data);
        // Backend returns signatures as string URLs, need to map them to the interface
        const mappedAsg = asgRes.data.map((a: any) => ({
          ...a,
          plate: a.plate || a.vehicle?.plate || '-',
          startKm: String(a.startKm ?? ''),
          endKm: a.endKm !== null && a.endKm !== undefined ? String(a.endKm) : null,
          signatures: {
            deliverer: a.delivererSignature,
            receiver: a.receiverSignature
          }
        }));
        setAssignments(mappedAsg);
      } catch (error) {
        console.error('Error fetching data:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  const uploadBase64 = async (base64String: string, filename: string, folderPath: string) => {
    if (!base64String || !base64String.startsWith('data:image')) return null;
    
    try {
      const res = await fetch(base64String);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: 'image/png' });
      
      const formData = new FormData();
      formData.append('folderPath', folderPath); // MUST append text fields BEFORE file for Multer to read it in destination function
      formData.append('file', file);
      
      const uploadRes = await api.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return uploadRes.data.url;
    } catch (e) {
      console.error('Upload error:', e);
      return null;
    }
  };

  // Any vehicle that is not already assigned (Zimmetli) or in service (Serviste) can be assigned.
  // This includes 'Boşta' and 'Aktif'.
  const availableVehicles = activeVehicles.filter(v => v.status !== 'Zimmetli' && v.status !== 'Serviste');
  const [wizardData, setWizardData] = useState<Partial<Assignment>>({});

  const handleNextStep = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (wizardStep < 6) setWizardStep(prev => prev + 1);
  };
  const handlePrevStep = () => {
    if (wizardStep > 1) setWizardStep(prev => prev - 1);
  };

  const handleCompleteWizard = async () => {
    try {
      const plate = wizardData.plate || '';
      const folderPath = `Zimmetler/${plate}-${wizardData.personnel?.replace(/\s+/g, '_') || 'Bilinmiyor'}`;
      
      // Upload images physically to server
      const damageUrl = wizardData.damageImage ? await uploadBase64(wizardData.damageImage, 'hasar_semasi.png', folderPath) : null;
      const delivererUrl = wizardData.signatures?.deliverer ? await uploadBase64(wizardData.signatures.deliverer, 'teslim_eden_imza.png', folderPath) : null;
      const receiverUrl = wizardData.signatures?.receiver ? await uploadBase64(wizardData.signatures.receiver, 'teslim_alan_imza.png', folderPath) : null;
      
      const vehicle = activeVehicles.find(v => v.plate === plate);
      if (!vehicle) throw new Error("Araç bulunamadı");

      const assignmentPayload = {
        vehicleId: vehicle.id,
        personnel: wizardData.personnel || '',
        deliverer: wizardData.deliverer || '',
        startDate: new Date(wizardData.startDate || new Date().toISOString().split('T')[0]).toISOString(),
        startKm: parseInt(wizardData.startKm || '0'),
        status: 'Aktif',
        fuelLevel: wizardData.fuelLevel || 'Bilinmiyor',
        exteriorNotes: wizardData.exteriorNotes || '',
        damageImage: damageUrl,
        interiorNotes: wizardData.interiorNotes || '',
        equipmentNotes: wizardData.equipmentNotes || '',
        delivererSignature: delivererUrl,
        receiverSignature: receiverUrl
      };

      const res = await api.post('/assignments', assignmentPayload);
      
      // Note: Ideally we should update the Vehicle status via API too, 
      // but for now we update local state or wait for a vehicle update endpoint.
      
      const newAssignment: Assignment = {
        id: res.data.id,
        plate: plate,
        personnel: res.data.personnel,
        deliverer: res.data.deliverer,
        startDate: res.data.startDate,
        startKm: String(res.data.startKm),
        endDate: null,
        endKm: null,
        status: 'Aktif',
        exteriorNotes: res.data.exteriorNotes || '',
        damageImage: res.data.damageImage || '',
        interiorNotes: res.data.interiorNotes || '',
        equipmentNotes: res.data.equipmentNotes || '',
        fuelLevel: res.data.fuelLevel || 'Bilinmiyor',
        signatures: {
          deliverer: res.data.delivererSignature || null,
          receiver: res.data.receiverSignature || null
        }
      };

      setAssignments(prev => [newAssignment, ...prev]);
      setActiveVehicles(prev => prev.map(v => v.plate === plate ? { ...v, status: 'Zimmetli', assignedPersonnel: res.data.personnel } : v));
      setWizardOpen(false);
      setWizardStep(1);
      setWizardData({});
    } catch (error) {
      console.error('Zimmet kaydedilirken hata:', error);
      alert('Zimmet kaydedilirken bir hata oluştu.');
    }
  };

  const handleReturnClick = (id: string) => {
    const asg = assignments.find(a => a.id === id);
    if(asg) {
       setAssignmentToReturn(asg);
       setReturnWizardOpen(true);
    }
  };

  const handleCompleteReturn = (returnData: any) => {
    if(!assignmentToReturn) return;
    
    setAssignments(prev => prev.map(a => {
      if(a.id === assignmentToReturn.id) {
        // Update vehicle status to Bosta and update KM
        const updatedVehicles = activeVehicles.map(v => 
          v.plate === a.plate ? { ...v, status: 'Boşta', assignedPersonnel: null, km: returnData.endKm } : v
        );
        setActiveVehicles(updatedVehicles);
        localStorage.setItem('filo_vehicles', JSON.stringify(updatedVehicles));
        
        return { 
           ...a, 
           status: 'İade Edildi', 
           endDate: returnData.endDate, 
           endKm: returnData.endKm,
           damageImage: returnData.returnDamageImage,
           exteriorNotes: returnData.returnExteriorNotes,
           interiorNotes: returnData.returnInteriorNotes,
           equipmentNotes: returnData.returnEquipmentNotes,
           fuelLevel: returnData.returnFuelLevel,
           signatures: returnData.returnSignatures
        };
      }
      return a;
    }));
    setReturnWizardOpen(false);
    setAssignmentToReturn(null);
  };

  const activeAssignments = assignments.filter(a => a.status === 'Aktif');
  const historyAssignments = assignments.filter(a => a.status === 'İade Edildi');

  const handleExportExcel = () => {
    const targetList = activeTab === 'aktif' ? activeAssignments : historyAssignments;
    const headers = [
      'Plaka',
      'Teslim Alan Personel',
      'Teslim Eden Personel',
      'Veriliş Tarihi',
      'Veriliş KM',
      'İade Tarihi',
      'İade KM',
      'Yakıt Seviyesi',
      'Durum',
    ];
    const data = targetList.map(a => [
      a.plate,
      a.personnel || '-',
      a.deliverer || '-',
      new Date(a.startDate).toLocaleDateString('tr-TR'),
      a.startKm || '-',
      a.endDate ? new Date(a.endDate).toLocaleDateString('tr-TR') : '-',
      a.endKm || '-',
      a.fuelLevel || '-',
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
            Toplam Kayıt: {(activeTab === 'aktif' ? activeAssignments : historyAssignments).length} • Yazdırma: {new Date().toLocaleDateString('tr-TR')}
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
            <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">Araçları personellere zimmetleyin, iade alın ve teslim tutanaklarını dijital yönetin.</p>
          </div>
          
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 print:hidden">
           <ExportDropdown onExportPDF={() => window.print()} onExportExcel={handleExportExcel} />
           {isAdmin && (
             <button 
               onClick={() => setWizardOpen(true)}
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
          className={`flex-1 sm:flex-initial justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${activeTab === 'aktif' ? 'bg-background shadow-md text-foreground scale-100' : 'text-foreground/60 hover:text-foreground scale-95'}`}
        >
          <UserCheck className={`w-4 h-4 shrink-0 ${activeTab === 'aktif' ? 'text-blue-500' : ''}`} />
          Aktif Zimmetler ({activeAssignments.length})
        </button>
        <button 
          onClick={() => setActiveTab('gecmis')}
          className={`flex-1 sm:flex-initial justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all duration-300 flex items-center gap-2 whitespace-nowrap ${activeTab === 'gecmis' ? 'bg-background shadow-md text-foreground scale-100' : 'text-foreground/60 hover:text-foreground scale-95'}`}
        >
          <Clock className={`w-4 h-4 shrink-0 ${activeTab === 'gecmis' ? 'text-orange-500' : ''}`} />
          Zimmet Geçmişi
        </button>
      </div>

      {/* Table Content */}
      <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden flex flex-col">
        {(activeTab === 'aktif' ? activeAssignments : historyAssignments).length === 0 ? (
          <div className="p-8 sm:p-10 text-center flex flex-col items-center justify-center text-foreground/40">
            <CheckCircle className="w-12 h-12 mb-3 text-blue-500/50" />
            <p className="font-bold">Bu kategoride kayıt bulunmuyor.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-accent/30 border-b border-border text-xs xl:text-sm">
                  <th className="p-3 xl:p-4 font-bold">Plaka</th>
                  <th className="p-3 xl:p-4 font-bold">Zimmetlenen Personel</th>
                  <th className="p-3 xl:p-4 font-bold">Veriliş Tarihi / KM</th>
                  {activeTab === 'gecmis' && <th className="p-3 xl:p-4 font-bold">İade Tarihi / KM</th>}
                  <th className="p-3 xl:p-4 font-bold text-center">Durum</th>
                  <th className="p-3 xl:p-4 font-bold text-center print:hidden">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {(activeTab === 'aktif' ? activeAssignments : historyAssignments).map((asg) => (
                  <tr key={asg.id} className="border-b border-border hover:bg-accent/20 transition-colors cursor-pointer" onClick={() => setSelectedAssignment(asg)}>
                    <td className="p-3 xl:p-4">
                      <div className="flex items-center gap-2">
                        <Car className="w-4 h-4 text-foreground/50" />
                        <span className="font-bold bg-background border border-border px-2 py-1 rounded-md text-sm">{asg.plate}</span>
                      </div>
                    </td>
                    <td className="p-3 xl:p-4 font-bold text-sm">{asg.personnel}</td>
                    <td className="p-3 xl:p-4">
                       <div className="text-sm font-bold">{new Date(asg.startDate).toLocaleDateString('tr-TR')}</div>
                       <div className="text-xs text-foreground/50 font-bold mt-0.5">{asg.startKm} KM</div>
                    </td>
                    {activeTab === 'gecmis' && (
                      <td className="p-3 xl:p-4">
                         <div className="text-sm font-bold">{asg.endDate ? new Date(asg.endDate).toLocaleDateString('tr-TR') : '-'}</div>
                         <div className="text-xs text-foreground/50 font-bold mt-0.5">{asg.endKm || '-'} KM</div>
                      </td>
                    )}
                    <td className="p-3 xl:p-4 text-center">
                      {asg.status === 'Aktif' ? (
                        <span className="px-3 py-1 bg-green-500/10 text-green-600 rounded-lg text-xs font-bold border border-green-500/20">Zimmetli</span>
                      ) : (
                        <span className="px-3 py-1 bg-orange-500/10 text-orange-600 rounded-lg text-xs font-bold border border-orange-500/20">İade Alındı</span>
                      )}
                    </td>
                    <td className="p-3 xl:p-4 text-center print:hidden">
                       {asg.status === 'Aktif' && isAdmin ? (
                         <button onClick={(e) => { e.stopPropagation(); handleReturnClick(asg.id); }} className="text-xs font-bold px-3 py-1.5 bg-background border border-border rounded-lg hover:bg-orange-500 hover:text-white transition-colors">
                           İade Al
                         </button>
                       ) : (
                         <button onClick={(e) => { e.stopPropagation(); setSelectedAssignment(asg); }} className="text-xs font-bold px-3 py-1.5 bg-background border border-border rounded-lg hover:bg-accent transition-colors">
                           Tutanak Görüntüle
                         </button>
                       )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </div>
      </div>

      {/* Mobile Wizard Modal */}
      <AnimatePresence>
        {isWizardOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-0 sm:p-6 print:hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setWizardOpen(false)} className="absolute inset-0 bg-background/90 backdrop-blur-sm" />
            
            <motion.div 
              initial={{ opacity: 0, y: '100%' }} 
              animate={{ opacity: 1, y: 0 }} 
              exit={{ opacity: 0, y: '100%' }} 
              className="bg-card w-full h-[100dvh] sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col overflow-hidden"
            >
              {/* Wizard Header */}
              <div className="p-4 sm:p-6 border-b border-border flex flex-col gap-4 bg-accent/30">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-blue-500 text-white flex items-center justify-center text-sm">{wizardStep}</div>
                    Zimmet Sihirbazı
                  </h2>
                  <button onClick={() => setWizardOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold">✕</button>
                </div>
                {/* Progress Bar */}
                <div className="w-full h-2 bg-background rounded-full overflow-hidden border border-border">
                  <div className="h-full bg-blue-500 transition-all duration-300" style={{ width: `${(wizardStep / 6) * 100}%` }} />
                </div>
              </div>

              {/* Wizard Content Area */}
              <div className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar">
                <form id="wizard-form" onSubmit={handleNextStep} className="h-full">
                  
                  {/* STEP 1: TEMEL BİLGİLER */}
                  {wizardStep === 1 && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                      <h3 className="text-lg font-black text-blue-600 flex items-center gap-2 mb-4">
                        <Info className="w-5 h-5" /> 1. Temel Bilgiler
                      </h3>
                      
                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Teslim Edilecek Araç (Boştaki Araçlar) *</label>
                        <Select 
                          name="plate"
                          required
                          value={wizardData.plate || ''}
                          onChange={(e) => {
                            const nextPlate = e.target.value;
                            const found = availableVehicles.find(v => v.plate === nextPlate);
                            setWizardData(prev => ({
                              ...prev,
                              plate: nextPlate,
                              ...(found && !prev.startKm ? { startKm: String(found.currentKm ?? found.km ?? '') } : {}),
                            }));
                          }}
                          options={[
                            { label: 'Araç Seçiniz', value: '' },
                            ...availableVehicles.map(v => ({ label: `${v.plate} (${v.brand})`, value: v.plate }))
                          ]} 
                        />
                        {availableVehicles.length === 0 && <p className="text-xs text-red-500 mt-1 font-bold">Boşta araç bulunmuyor!</p>}
                      </div>

                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Teslim Alan Personel (Ad Soyad / Unvan) *</label>
                        <Input 
                          required 
                          value={wizardData.personnel || ''}
                          onChange={(e) => setWizardData(prev => ({ ...prev, personnel: e.target.value }))}
                          placeholder="Örn: Ahmet Yılmaz / Bölge Müdürü"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Teslim Eden Personel (Ad Soyad / Unvan) *</label>
                        <Input 
                          required 
                          value={wizardData.deliverer || ''}
                          onChange={(e) => setWizardData(prev => ({ ...prev, deliverer: e.target.value }))}
                          placeholder="Örn: Mehmet Öz / Filo Sorumlusu"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-bold mb-2 text-foreground/80">Teslim Tarihi *</label>
                          <Input 
                            type="date"
                            required 
                            value={wizardData.startDate || new Date().toISOString().split('T')[0]}
                            onChange={(e) => setWizardData(prev => ({ ...prev, startDate: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-bold mb-2 text-foreground/80">Teslimat KM'si *</label>
                          <Input 
                            type="number"
                            required 
                            placeholder="Örn: 154000"
                            value={wizardData.startKm || ''}
                            onChange={(e) => setWizardData(prev => ({ ...prev, startKm: e.target.value }))}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* STEP 2: DIŞ GÖVDE KONTROLÜ */}
                  {wizardStep === 2 && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                      <h3 className="text-lg font-black text-blue-600 flex items-center gap-2 mb-4">
                        <Camera className="w-5 h-5" /> 2. Dış Gövde & Hasar Kontrolü
                      </h3>
                      <p className="text-sm font-medium text-foreground/60 bg-blue-500/10 p-3 rounded-xl border border-blue-500/20">
                        Lütfen aracın 4 köşesinden ve tavanından net fotoğraflar yükleyin. Varsa ezik, göçük ve çizikleri alttaki alana not düşün.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {['Ön Cephe', 'Arka Cephe', 'Sağ Yan', 'Sol Yan', 'Tavan'].map(part => (
                          <div key={part} className="bg-accent/30 p-3 rounded-xl border border-border/50">
                             <label className="block text-xs font-bold mb-2">{part} Fotoğrafı *</label>
                             <input type="file" accept="image/*" required capture="environment" className="block w-full text-xs font-bold file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-background file:text-foreground hover:file:bg-accent border border-border rounded-lg p-1" />
                          </div>
                        ))}
                      </div>

                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Araç Hasar Şeması (İşaretleyin)</label>
                        <VehicleDamageDiagram 
                           value={wizardData.damageImage}
                           onChange={(dataUrl) => setWizardData(prev => ({ ...prev, damageImage: dataUrl }))}
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Dış Gövde Hasar Notları (Çizik, Göçük vb.)</label>
                        <textarea 
                          rows={3}
                          className="w-full rounded-xl border-border bg-background px-4 py-3 text-sm font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                          placeholder="Örn: Sağ arka kapıda avuç içi kadar çizik mevcut, ön tampon altı sürtülmüş..."
                          value={wizardData.exteriorNotes || ''}
                          onChange={(e) => setWizardData(prev => ({ ...prev, exteriorNotes: e.target.value }))}
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 3: İÇ DONANIM KONTROLÜ */}
                  {wizardStep === 3 && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                      <h3 className="text-lg font-black text-blue-600 flex items-center gap-2 mb-4">
                        <Car className="w-5 h-5" /> 3. İç Donanım ve Temizlik
                      </h3>

                      <div className="space-y-4">
                         <label className="flex items-start gap-3 p-3 bg-accent/30 rounded-xl border border-border/50 cursor-pointer">
                           <input type="checkbox" className="mt-1 w-4 h-4 text-blue-600 rounded border-border focus:ring-blue-500" />
                           <div>
                             <p className="font-bold text-sm">Koltuk ve Döşeme Kontrolü</p>
                             <p className="text-xs text-foreground/60">Yanık, yırtık veya çıkmayan derin leke bulunmuyor.</p>
                           </div>
                         </label>

                         <label className="flex items-start gap-3 p-3 bg-accent/30 rounded-xl border border-border/50 cursor-pointer">
                           <input type="checkbox" className="mt-1 w-4 h-4 text-blue-600 rounded border-border focus:ring-blue-500" />
                           <div>
                             <p className="font-bold text-sm">Paspas ve Zemin Kontrolü</p>
                             <p className="text-xs text-foreground/60">Paspaslar eksiksiz ve aşırı yıpranma bulunmuyor.</p>
                           </div>
                         </label>

                         <label className="flex items-start gap-3 p-3 bg-accent/30 rounded-xl border border-border/50 cursor-pointer">
                           <input type="checkbox" className="mt-1 w-4 h-4 text-blue-600 rounded border-border focus:ring-blue-500" />
                           <div>
                             <p className="font-bold text-sm">Klima, Teyp ve Camlar</p>
                             <p className="text-xs text-foreground/60">Klima soğutuyor, radyo/ekran çalışıyor, cam otomatikleri sorunsuz.</p>
                           </div>
                         </label>
                      </div>

                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">İç Donanım Eksik/Hasar Notları</label>
                        <textarea 
                          rows={2}
                          className="w-full rounded-xl border-border bg-background px-4 py-3 text-sm font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                          placeholder="Örn: Sürücü koltuğunda ufak sigara yanığı var."
                          value={wizardData.interiorNotes || ''}
                          onChange={(e) => setWizardData(prev => ({ ...prev, interiorNotes: e.target.value }))}
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 4: EKİPMAN VE AVADANLIK */}
                  {wizardStep === 4 && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                      <h3 className="text-lg font-black text-blue-600 flex items-center gap-2 mb-4">
                        <Wrench className="w-5 h-5" /> 4. Ekipman ve Avadanlık
                      </h3>

                      <div className="space-y-4">
                         <label className="flex items-start gap-3 p-3 bg-accent/30 rounded-xl border border-border/50 cursor-pointer">
                           <input type="checkbox" className="mt-1 w-4 h-4 text-blue-600 rounded border-border focus:ring-blue-500" />
                           <div>
                             <p className="font-bold text-sm">Stepne (Yedek Lastik) & Kriko Seti</p>
                             <p className="text-xs text-foreground/60">Stepne havası tam, kriko ve bijon anahtarı bagajda mevcut.</p>
                           </div>
                         </label>

                         <label className="flex items-start gap-3 p-3 bg-accent/30 rounded-xl border border-border/50 cursor-pointer">
                           <input type="checkbox" className="mt-1 w-4 h-4 text-blue-600 rounded border-border focus:ring-blue-500" />
                           <div>
                             <p className="font-bold text-sm">Trafik Seti ve Yangın Tüpü</p>
                             <p className="text-xs text-foreground/60">İlk yardım çantası, reflektörler ve tarihi geçerli yangın tüpü mevcut.</p>
                           </div>
                         </label>
                      </div>

                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Ekipman Eksiklikleri</label>
                        <Input 
                          placeholder="Örn: Yangın tüpünün tarihi geçmiş, yenisi talep edildi."
                          value={wizardData.equipmentNotes || ''}
                          onChange={(e) => setWizardData(prev => ({ ...prev, equipmentNotes: e.target.value }))}
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 5: YAKIT VE KM KANITI */}
                  {wizardStep === 5 && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                      <h3 className="text-lg font-black text-blue-600 flex items-center gap-2 mb-4">
                        <Gauge className="w-5 h-5" /> 5. Yakıt Göstergesi
                      </h3>
                      
                      <div className="bg-accent/30 p-4 rounded-xl border border-border/50">
                         <label className="block text-sm font-bold mb-2">Gösterge Paneli Fotoğrafı *</label>
                         <p className="text-xs text-foreground/60 mb-3">Güncel kilometreyi ve yakıt ibresini net gösterecek şekilde çekiniz.</p>
                         <input type="file" accept="image/*" required capture="environment" className="block w-full text-sm font-bold file:mr-2 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-blue-500/10 file:text-blue-600 hover:file:bg-blue-500/20 border border-blue-500/20 rounded-lg p-2" />
                      </div>

                      <div>
                        <label className="block text-sm font-bold mb-2 text-foreground/80">Teslimat Yakıt Seviyesi *</label>
                        <Select 
                          required
                          value={wizardData.fuelLevel || ''}
                          onChange={(e) => setWizardData(prev => ({ ...prev, fuelLevel: e.target.value }))}
                          options={[
                            { label: 'Seviye Seçiniz', value: '' },
                            { label: 'Çeyrek Depo (1/4)', value: 'Çeyrek (1/4)' },
                            { label: 'Yarım Depo (1/2)', value: 'Yarım (1/2)' },
                            { label: '3/4 Depo', value: '3/4' },
                            { label: 'Full Depo', value: 'Full' }
                          ]}
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 6: DİJİTAL İMZA */}
                  {wizardStep === 6 && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                      <h3 className="text-lg font-black text-blue-600 flex items-center gap-2 mb-4">
                        <PenTool className="w-5 h-5" /> 6. Dijital İmza ve Onay
                      </h3>
                      <p className="text-sm font-medium text-foreground/60 bg-blue-500/10 p-3 rounded-xl border border-blue-500/20">
                        Tüm beyanların doğruluğunu onaylıyorum. Aracın sorumluluğunu yukarıda belirtilen şartlarla teslim alıyorum / teslim ediyorum.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-4">
                         <SignaturePad 
                           label="Teslim Eden İmza"
                           onSave={(data) => setWizardData(prev => ({ ...prev, signatures: { ...prev.signatures, deliverer: data as any } }))}
                         />
                         <SignaturePad 
                           label="Teslim Alan İmza"
                           onSave={(data) => setWizardData(prev => ({ ...prev, signatures: { ...prev.signatures, receiver: data as any } }))}
                         />
                      </div>
                    </div>
                  )}

                </form>
              </div>

              {/* Wizard Footer / Nav Buttons */}
              <div className="p-4 sm:p-6 border-t border-border bg-background flex items-center justify-between">
                 <button 
                   type="button" 
                   onClick={handlePrevStep}
                   className={`px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-colors ${wizardStep === 1 ? 'opacity-0 pointer-events-none' : 'bg-accent/50 hover:bg-accent text-foreground'}`}
                 >
                   <ChevronLeft className="w-4 h-4" /> Geri
                 </button>

                 {wizardStep < 6 ? (
                   <button 
                     type="submit" 
                     form="wizard-form"
                     className="px-5 py-2.5 rounded-xl font-bold bg-blue-500 text-white shadow-lg shadow-blue-500/20 hover:opacity-90 transition-all active:scale-95 flex items-center gap-2"
                   >
                     İleri <ChevronRight className="w-4 h-4" />
                   </button>
                 ) : (
                   <button 
                     type="button" 
                     onClick={handleCompleteWizard}
                     className="px-6 py-2.5 rounded-xl font-black bg-green-500 text-white shadow-lg shadow-green-500/20 hover:opacity-90 transition-all active:scale-95 flex items-center gap-2"
                   >
                     <CheckCircle className="w-5 h-5" /> Tutanağı Onayla ve Kaydet
                   </button>
                 )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Assignment Details Modal */}
      <AnimatePresence>
        {selectedAssignment && (
          <div className="fixed inset-0 z-[1300] flex justify-end print:static print:block print:w-full print:h-auto print:bg-white">
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedAssignment(null)}
              className="absolute inset-0 bg-background/80 backdrop-blur-sm print:hidden"
            />
            
            {/* Slide-over Panel */}
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-card w-full max-w-2xl h-full border-l border-border shadow-2xl relative z-10 flex flex-col print:w-full print:max-w-none print:h-auto print:border-0 print:shadow-none"
            >
              <div className="p-4 sm:p-6 border-b border-border flex items-center justify-between bg-accent/30 sticky top-0 z-20 gap-2 print:static print:bg-white print:border-b-2 print:border-slate-300">
                <h2 className="text-lg sm:text-2xl font-black flex items-center gap-2.5 sm:gap-3 min-w-0 truncate">
                  <span className="p-1.5 sm:p-2 bg-blue-500/10 text-blue-500 rounded-xl shrink-0 print:hidden"><FileText className="w-5 h-5 sm:w-6 sm:h-6"/></span>
                  <span className="truncate">Güraks Filo — Araç Zimmet Tutanağı ({selectedAssignment.plate})</span>
                </h2>
                <button 
                  onClick={() => setSelectedAssignment(null)}
                  className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold shrink-0 print:hidden"
                >
                  ✕
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar space-y-6 sm:space-y-8">
                {/* Basic Info */}
                <div className="grid grid-cols-2 gap-4">
                   <div className="bg-accent/30 p-4 rounded-2xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Plaka</p>
                      <p className="font-black text-lg">{selectedAssignment.plate}</p>
                   </div>
                   <div className="bg-accent/30 p-4 rounded-2xl">
                      <p className="text-xs text-foreground/50 font-bold mb-1">Durum</p>
                      <span className={`px-3 py-1 rounded-lg text-xs font-bold ${selectedAssignment.status === 'Aktif' ? 'bg-green-500/10 text-green-600' : 'bg-orange-500/10 text-orange-600'}`}>
                         {selectedAssignment.status}
                      </span>
                   </div>
                   <div className="bg-background border border-border p-4 rounded-2xl col-span-2">
                      <p className="text-xs text-blue-500 font-bold mb-1">Teslim Alan Personel</p>
                      <p className="font-bold">{selectedAssignment.personnel}</p>
                   </div>
                   <div className="bg-background border border-border p-4 rounded-2xl col-span-2">
                      <p className="text-xs text-blue-500 font-bold mb-1">Teslim Eden Personel</p>
                      <p className="font-bold">{selectedAssignment.deliverer}</p>
                   </div>
                </div>

                {/* Dates & KMs */}
                <div>
                  <h3 className="text-lg font-bold mb-3 border-b border-border pb-2 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-blue-500" /> Teslimat & İade Bilgileri
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                     <div className="p-4 bg-background border border-border rounded-xl">
                        <p className="text-xs text-foreground/50 font-bold mb-1">Veriliş Tarihi</p>
                        <p className="font-semibold">{new Date(selectedAssignment.startDate).toLocaleDateString('tr-TR')}</p>
                     </div>
                     <div className="p-4 bg-background border border-border rounded-xl">
                        <p className="text-xs text-foreground/50 font-bold mb-1">Veriliş KM</p>
                        <p className="font-semibold">{selectedAssignment.startKm} KM</p>
                     </div>
                     <div className="p-4 bg-background border border-border rounded-xl">
                        <p className="text-xs text-foreground/50 font-bold mb-1">Yakıt Seviyesi</p>
                        <p className="font-semibold">{selectedAssignment.fuelLevel}</p>
                     </div>
                     {selectedAssignment.status === 'İade Edildi' && (
                       <>
                         <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-xl">
                            <p className="text-xs text-orange-600 font-bold mb-1">İade Tarihi</p>
                            <p className="font-semibold text-orange-700">{selectedAssignment.endDate ? new Date(selectedAssignment.endDate).toLocaleDateString('tr-TR') : '-'}</p>
                         </div>
                         <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-xl">
                            <p className="text-xs text-orange-600 font-bold mb-1">İade KM</p>
                            <p className="font-semibold text-orange-700">{selectedAssignment.endKm} KM</p>
                         </div>
                       </>
                     )}
                  </div>
                </div>

                {/* Damage Diagram & Notes */}
                <div>
                  <h3 className="text-lg font-bold mb-3 border-b border-border pb-2 flex items-center gap-2">
                    <Camera className="w-5 h-5 text-blue-500" /> Hasar ve Kontrol Notları
                  </h3>
                  <div className="flex flex-col gap-4">
                    <div className="flex justify-center">
                       <VehicleDamageDiagram value={selectedAssignment.damageImage} readOnly />
                    </div>
                    <div className="p-4 bg-background border border-border rounded-xl">
                        <p className="text-xs text-foreground/50 font-bold mb-1">Dış Gövde Notları</p>
                        <p className="text-sm font-medium">{selectedAssignment.exteriorNotes || 'Not düşülmemiş.'}</p>
                    </div>
                    <div className="p-4 bg-background border border-border rounded-xl">
                        <p className="text-xs text-foreground/50 font-bold mb-1">İç Donanım Notları</p>
                        <p className="text-sm font-medium">{selectedAssignment.interiorNotes || 'Not düşülmemiş.'}</p>
                    </div>
                    <div className="p-4 bg-background border border-border rounded-xl">
                        <p className="text-xs text-foreground/50 font-bold mb-1">Ekipman Notları</p>
                        <p className="text-sm font-medium">{selectedAssignment.equipmentNotes || 'Not düşülmemiş.'}</p>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div>
                  <h3 className="text-lg font-bold mb-3 border-b border-border pb-2 flex items-center gap-2">
                    <PenTool className="w-5 h-5 text-blue-500" /> İmzalar
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-sm font-bold text-foreground/60">Teslim Eden</p>
                      <div className="w-full h-32 bg-accent/30 rounded-xl border border-border flex items-center justify-center p-2">
                        {selectedAssignment.signatures.deliverer ? (
                          <img src={selectedAssignment.signatures.deliverer} alt="Teslim Eden İmza" className="max-w-full max-h-full object-contain mix-blend-multiply dark:mix-blend-screen dark:invert print:mix-blend-normal print:invert-0" />
                        ) : (
                          <span className="text-xs font-bold text-foreground/30">İmza Yok</span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-sm font-bold text-foreground/60">Teslim Alan</p>
                      <div className="w-full h-32 bg-accent/30 rounded-xl border border-border flex items-center justify-center p-2">
                        {selectedAssignment.signatures.receiver ? (
                          <img src={selectedAssignment.signatures.receiver} alt="Teslim Alan İmza" className="max-w-full max-h-full object-contain mix-blend-multiply dark:mix-blend-screen dark:invert print:mix-blend-normal print:invert-0" />
                        ) : (
                          <span className="text-xs font-bold text-foreground/30">İmza Yok</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

              </div>
              
              <div className="p-4 sm:p-6 border-t border-border bg-accent/30 flex items-center justify-end print:hidden">
                 <button className="px-6 py-2.5 rounded-xl font-bold bg-background border border-border shadow-sm flex items-center gap-2 hover:bg-accent transition-colors" onClick={() => window.print()}>
                   <FileText className="w-4 h-4" /> Yazdır / PDF
                 </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isReturnWizardOpen && assignmentToReturn && (
          <ReturnWizardModal 
            assignment={assignmentToReturn} 
            onClose={() => setReturnWizardOpen(false)} 
            onComplete={handleCompleteReturn} 
          />
        )}
      </AnimatePresence>

    </div>
  );
};


