import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Plus, CheckCircle, Search, AlertTriangle, Car, FileText, Info, Camera, PenTool, Key, UserCheck, ChevronRight, ChevronLeft, MapPin, Clock, Wrench, Gauge, ListChecks } from 'lucide-react';
import { Input } from './Input';
import { Select } from './Select';
import { VehicleDamageDiagram } from './VehicleDamageDiagram';

// Basic Signature Pad Component (replicated for simplicity or we could export it)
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

interface Props {
  assignment: any;
  onComplete: (returnData: any) => void;
  onClose: () => void;
}

export const ReturnWizardModal = ({ assignment, onComplete, onClose }: Props) => {
  const [step, setStep] = useState(1);
  const [returnData, setReturnData] = useState<any>({
    endDate: new Date().toISOString().split('T')[0],
    endKm: '',
    returnExteriorNotes: '',
    returnDamageImage: '',
    returnDamageLogs: [],
    returnInteriorNotes: '',
    returnInteriorDamageImage: '',
    returnInteriorDamageLogs: [],
    returnEquipmentNotes: '',
    returnFuelLevel: '',
    returnSignatures: { deliverer: null, receiver: null },
    // Checkboxes states for comparison
    seatOk: true, matOk: true, acOk: true,
    spareOk: true, firstAidOk: true
  });

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 6) setStep(prev => prev + 1);
    else onComplete(returnData);
  };

  return (
    <div className="fixed inset-0 z-[1300] flex items-center justify-center p-0 sm:p-6 print:hidden">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-background/90 backdrop-blur-sm" />
      
      <motion.div 
        initial={{ opacity: 0, y: '100%' }} 
        animate={{ opacity: 1, y: 0 }} 
        exit={{ opacity: 0, y: '100%' }} 
        className="bg-card w-full h-[100dvh] sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col overflow-hidden"
      >
        <div className="p-4 sm:p-6 border-b border-border flex flex-col gap-4 bg-orange-500/10">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold flex items-center gap-2 text-orange-600">
              <div className="w-8 h-8 rounded-full bg-orange-500 text-white flex items-center justify-center text-sm">{step}</div>
              Zimmet İade Sihirbazı
            </h2>
            <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl bg-background border border-border hover:bg-accent hover:text-red-500 transition-colors font-bold">✕</button>
          </div>
          <div className="w-full h-2 bg-background rounded-full overflow-hidden border border-orange-500/20">
            <div className="h-full bg-orange-500 transition-all duration-300" style={{ width: `${(step / 6) * 100}%` }} />
          </div>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar">
          <form id="return-wizard-form" onSubmit={handleNext} className="h-full">
            
            {/* STEP 1: KM ve Tarih */}
            {step === 1 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                <h3 className="text-lg font-black text-orange-600 flex items-center gap-2 mb-4">
                  <Info className="w-5 h-5" /> 1. İade Bilgileri
                </h3>
                <div className="bg-accent/30 p-4 rounded-xl border border-border/50 mb-6">
                   <p className="text-xs text-foreground/50 font-bold mb-1">İade Alınan Araç</p>
                   <p className="font-black text-lg">{assignment.plate}</p>
                   <p className="text-sm font-medium text-foreground/70">Personel: {assignment.personnel}</p>
                   <p className="text-sm font-medium text-foreground/70">Veriliş KM: {assignment.startKm}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold mb-2 text-foreground/80">İade Tarihi *</label>
                    <Input type="date" required value={returnData.endDate} onChange={e => setReturnData({...returnData, endDate: e.target.value})} />
                  </div>
                  <div>
                    <label className="block text-sm font-bold mb-2 text-foreground/80">İade KM'si *</label>
                    <Input type="number" required value={returnData.endKm} onChange={e => setReturnData({...returnData, endKm: e.target.value})} placeholder={`Örn: ${Number(assignment.startKm) + 500}`} />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Dış Gövde */}
            {step === 2 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                <h3 className="text-lg font-black text-orange-600 flex items-center gap-2 mb-4">
                  <Camera className="w-5 h-5" /> 2. İade Hasar Kontrolü
                </h3>
                <div className="flex flex-col sm:flex-row gap-6">
                   <div className="flex-1 bg-accent/30 p-4 rounded-xl border border-border/50 flex flex-col">
                      <p className="text-sm font-bold text-foreground/60 mb-2 text-center">Eski Dış Gövde Hasar Şeması</p>
                      <div className="flex-1 flex justify-center opacity-70">
                         <VehicleDamageDiagram mode="exterior" value={assignment.damageImage} initialLogs={assignment.damageLogs} readOnly />
                      </div>
                   </div>
                   <div className="flex-1">
                      <VehicleDamageDiagram 
                         mode="exterior"
                         value={returnData.returnDamageImage}
                         onChange={(dataUrl, logs) => setReturnData((prev: any) => ({ ...prev, returnDamageImage: dataUrl, returnDamageLogs: logs }))}
                      />
                   </div>
                </div>
                <div>
                   <label className="block text-sm font-bold mb-2 text-foreground/80">Ek Dış Gövde Notları</label>
                  <p className="text-xs text-foreground/50 font-bold mb-2">Önceki Not: {assignment.exteriorNotes || 'Yok'}</p>
                  <textarea rows={2} required className="w-full rounded-xl border-border bg-background px-4 py-3 text-sm font-medium focus:border-orange-500" value={returnData.returnExteriorNotes} onChange={e => setReturnData({...returnData, returnExteriorNotes: e.target.value})} placeholder="Yeni bir hasar varsa belirtiniz, yoksa 'Hasarsız teslim alındı' yazabilirsiniz." />
                </div>
              </div>
            )}

            {/* STEP 3: İç Donanım */}
            {step === 3 && (
              <div className="space-y-6">
                <h3 className="text-xl font-bold border-b border-border pb-2 flex items-center gap-2">
                  <ListChecks className="w-5 h-5" /> 3. İç Donanım Kontrolü
                </h3>
                <div className="flex flex-col sm:flex-row gap-6">
                   <div className="flex-1 bg-accent/30 p-4 rounded-xl border border-border/50 flex flex-col">
                      <p className="text-sm font-bold text-foreground/60 mb-2 text-center">Eski İç Donanım Şeması</p>
                      <div className="flex-1 flex justify-center opacity-70">
                         <VehicleDamageDiagram mode="interior" value={assignment.interiorDamageImage} initialLogs={assignment.interiorDamageLogs} readOnly />
                      </div>
                   </div>
                   <div className="flex-1">
                      <VehicleDamageDiagram 
                         mode="interior"
                         value={returnData.returnInteriorDamageImage}
                         onChange={(dataUrl, logs) => setReturnData((prev: any) => ({ ...prev, returnInteriorDamageImage: dataUrl, returnInteriorDamageLogs: logs }))}
                      />
                   </div>
                </div>
                <div>
                   <label className="block text-sm font-bold mb-2 text-foreground/80">Ek İç Donanım Notları</label>
                  <p className="text-xs text-foreground/50 font-bold mb-2">Önceki Not: {assignment.interiorNotes || 'Yok'}</p>
                  <textarea rows={2} required className="w-full rounded-xl border-border bg-background px-4 py-3 text-sm font-medium focus:border-orange-500" value={returnData.returnInteriorNotes} onChange={e => setReturnData({...returnData, returnInteriorNotes: e.target.value})} placeholder="İç donanımda tespit edilen yeni bir hasar var mı? (Yoksa 'Sorunsuz' yazabilirsiniz)" />
                </div>
              </div>
            )}

            {/* STEP 4: Ekipmanlar (Stepne, Kriko vs) */}
            {step === 4 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                <h3 className="text-lg font-black text-orange-600 flex items-center gap-2 mb-4">
                  <Wrench className="w-5 h-5" /> 4. Ekipman Kontrolü
                </h3>
                <div className="space-y-4">
                   <label className="flex items-start gap-3 p-3 bg-accent/30 rounded-xl border border-border/50 cursor-pointer">
                     <input type="checkbox" className="mt-1 w-4 h-4 text-orange-600 rounded border-border focus:ring-orange-500" checked={returnData.spareOk} onChange={e => setReturnData({...returnData, spareOk: e.target.checked})} />
                     <div><p className="font-bold text-sm">Stepne & Kriko Mevcut</p></div>
                   </label>
                   {(!returnData.spareOk) && (
                      <p className="text-xs font-bold text-red-500 ml-8 animate-in fade-in">Uyarı: Stepne veya kriko eksik olarak işaretlendi!</p>
                   )}
                   <label className="flex items-start gap-3 p-3 bg-accent/30 rounded-xl border border-border/50 cursor-pointer">
                     <input type="checkbox" className="mt-1 w-4 h-4 text-orange-600 rounded border-border focus:ring-orange-500" checked={returnData.firstAidOk} onChange={e => setReturnData({...returnData, firstAidOk: e.target.checked})} />
                     <div><p className="font-bold text-sm">Trafik Seti & Yangın Tüpü Mevcut</p></div>
                   </label>
                   {(!returnData.firstAidOk) && (
                      <p className="text-xs font-bold text-red-500 ml-8 animate-in fade-in">Uyarı: İlk yardım veya yangın tüpü eksik olarak işaretlendi!</p>
                   )}
                </div>
                <div>
                  <label className="block text-sm font-bold mb-2 text-foreground/80">Ekipman İade Notları</label>
                  <p className="text-xs text-foreground/50 font-bold mb-2">Önceki Not: {assignment.equipmentNotes || 'Yok'}</p>
                  <textarea rows={2} required className="w-full rounded-xl border-border bg-background px-4 py-3 text-sm font-medium focus:border-orange-500" value={returnData.returnEquipmentNotes} onChange={e => setReturnData({...returnData, returnEquipmentNotes: e.target.value})} placeholder="Eksik ekipmanlar varsa buraya not düşünüz." />
                </div>
              </div>
            )}

            {/* STEP 5: Yakıt */}
            {step === 5 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                <h3 className="text-lg font-black text-orange-600 flex items-center gap-2 mb-4">
                  <Gauge className="w-5 h-5" /> 5. Yakıt Seviyesi
                </h3>
                <div className="bg-accent/30 p-4 rounded-xl border border-border/50 mb-4">
                  <p className="text-xs font-bold text-foreground/50 mb-1">Teslimatta Verilen Yakıt</p>
                  <p className="font-black text-lg">{assignment.fuelLevel}</p>
                </div>
                <div>
                  <label className="block text-sm font-bold mb-2 text-foreground/80">İade Yakıt Seviyesi *</label>
                  <Select required value={returnData.returnFuelLevel} onChange={e => setReturnData({...returnData, returnFuelLevel: e.target.value})} options={[{ label: 'Seviye Seçiniz', value: '' }, { label: 'Çeyrek Depo (1/4)', value: 'Çeyrek (1/4)' }, { label: 'Yarım Depo (1/2)', value: 'Yarım (1/2)' }, { label: '3/4 Depo', value: '3/4' }, { label: 'Full Depo', value: 'Full' }]} />
                </div>
              </div>
            )}

            {/* STEP 6: İmza */}
            {step === 6 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                <h3 className="text-lg font-black text-orange-600 flex items-center gap-2 mb-4">
                  <PenTool className="w-5 h-5" /> 6. İade İmzası
                </h3>
                <p className="text-sm font-medium text-foreground/60 bg-orange-500/10 p-3 rounded-xl border border-orange-500/20">
                  Yukarıdaki beyanların doğruluğunu onaylıyorum. Aracı iade ettim / iade aldım.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-4">
                   <SignaturePad label="Teslim Eden (Sürücü)" onSave={(data) => setReturnData((prev: any) => ({ ...prev, returnSignatures: { ...prev.returnSignatures, deliverer: data } }))} />
                   <SignaturePad label="Teslim Alan (Filo)" onSave={(data) => setReturnData((prev: any) => ({ ...prev, returnSignatures: { ...prev.returnSignatures, receiver: data } }))} />
                </div>
              </div>
            )}

          </form>
        </div>

        <div className="p-4 sm:p-6 border-t border-border bg-background flex items-center justify-between">
           <button type="button" onClick={() => step > 1 && setStep(step - 1)} className={`px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-colors ${step === 1 ? 'opacity-0 pointer-events-none' : 'bg-accent/50 hover:bg-accent text-foreground'}`}>
             <ChevronLeft className="w-4 h-4" /> Geri
           </button>
           {step < 6 ? (
             <button type="submit" form="return-wizard-form" className="px-5 py-2.5 rounded-xl font-bold bg-orange-500 text-white shadow-lg shadow-orange-500/20 hover:opacity-90 transition-all active:scale-95 flex items-center gap-2">
               İleri <ChevronRight className="w-4 h-4" />
             </button>
           ) : (
             <button type="submit" form="return-wizard-form" className="px-6 py-2.5 rounded-xl font-black bg-green-500 text-white shadow-lg shadow-green-500/20 hover:opacity-90 transition-all active:scale-95 flex items-center gap-2">
               <CheckCircle className="w-5 h-5" /> İadeyi Tamamla
             </button>
           )}
        </div>
      </motion.div>
    </div>
  );
};
