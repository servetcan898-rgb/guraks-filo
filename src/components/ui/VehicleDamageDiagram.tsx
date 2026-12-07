import React, { useRef, useState, useEffect } from 'react';
import { PenTool, Circle, X, Trash2, Undo2, Droplets } from 'lucide-react';
import { EXTERIOR_SVG, INTERIOR_SVG, EXTERIOR_HITBOXES, INTERIOR_HITBOXES } from '../../utils/VehicleTemplates';

interface Props {
  mode?: 'exterior' | 'interior';
  value?: string;
  onChange?: (dataUrl: string, logs: string[]) => void;
  readOnly?: boolean;
  initialLogs?: string[];
}

type ToolType = 'cizik' | 'gocuk' | 'kirik' | 'yirtik' | 'leke' | 'yanik';

interface Action {
  type: ToolType;
  path?: {x: number, y: number}[];
  x?: number;
  y?: number;
  logStr?: string;
}

export const VehicleDamageDiagram = ({ mode = 'exterior', value, onChange, readOnly = false, initialLogs = [] }: Props) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<ToolType>(mode === 'exterior' ? 'cizik' : 'yirtik');
  const [actions, setActions] = useState<Action[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<{x: number, y: number}[]>([]);

  const bgSvg = mode === 'exterior' ? EXTERIOR_SVG : INTERIOR_SVG;
  const hitboxes = mode === 'exterior' ? EXTERIOR_HITBOXES : INTERIOR_HITBOXES;

  useEffect(() => {
    if (readOnly) return;
    redrawCanvas();
  }, [actions, readOnly]);

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent | MouseEvent | TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }
    
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const getHitboxName = (x: number, y: number) => {
    for (const box of hitboxes) {
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        return box.name;
      }
    }
    return 'Belirsiz Bölge';
  };

  const getToolName = (t: ToolType) => {
    switch(t) {
      case 'cizik': return 'Çizik';
      case 'gocuk': return 'Göçük';
      case 'kirik': return 'Kırık/Çatlak';
      case 'yirtik': return 'Yırtık';
      case 'leke': return 'Leke';
      case 'yanik': return 'Yanık';
      default: return 'Hasar';
    }
  };

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const img = new Image();
    img.src = bgSvg;
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      
      actions.forEach(action => {
        if ((action.type === 'cizik' || action.type === 'yirtik') && action.path) {
          ctx.beginPath();
          ctx.strokeStyle = action.type === 'cizik' ? '#ef4444' : '#b91c1c'; 
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          action.path.forEach((point, i) => {
            if (i === 0) ctx.moveTo(point.x, point.y);
            else ctx.lineTo(point.x, point.y);
          });
          ctx.stroke();
        } else if ((action.type === 'gocuk' || action.type === 'leke') && action.x !== undefined && action.y !== undefined) {
          ctx.beginPath();
          ctx.arc(action.x, action.y, action.type === 'gocuk' ? 12 : 15, 0, 2 * Math.PI);
          ctx.fillStyle = action.type === 'gocuk' ? 'rgba(59, 130, 246, 0.5)' : 'rgba(139, 92, 70, 0.6)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = action.type === 'gocuk' ? '#2563eb' : '#78350f';
          ctx.stroke();
        } else if ((action.type === 'kirik' || action.type === 'yanik') && action.x !== undefined && action.y !== undefined) {
          ctx.beginPath();
          ctx.strokeStyle = action.type === 'kirik' ? '#eab308' : '#000000';
          ctx.lineWidth = action.type === 'kirik' ? 4 : 5;
          const s = action.type === 'kirik' ? 10 : 6;
          ctx.moveTo(action.x - s, action.y - s);
          ctx.lineTo(action.x + s, action.y + s);
          ctx.moveTo(action.x + s, action.y - s);
          ctx.lineTo(action.x - s, action.y + s);
          ctx.stroke();
        }
      });

      if (isDrawing && (tool === 'cizik' || tool === 'yirtik') && currentPath.length > 0) {
        ctx.beginPath();
        ctx.strokeStyle = tool === 'cizik' ? '#ef4444' : '#b91c1c';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        currentPath.forEach((point, i) => {
          if (i === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        });
        ctx.stroke();
      }

      if (onChange) {
        const logs = actions.map(a => a.logStr).filter(Boolean) as string[];
        onChange(canvas.toDataURL(), logs);
      }
    };
  };

  const handleStart = (e: React.MouseEvent | React.TouchEvent) => {
    if (readOnly) return;
    e.preventDefault();
    const coords = getCoordinates(e);
    
    if (tool === 'cizik' || tool === 'yirtik') {
      setIsDrawing(true);
      setCurrentPath([coords]);
    } else {
      const zone = getHitboxName(coords.x, coords.y);
      const logStr = `${zone}: ${getToolName(tool)}`;
      setActions(prev => [...prev, { type: tool, x: coords.x, y: coords.y, logStr }]);
    }
  };

  const handleMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (readOnly || !isDrawing || (tool !== 'cizik' && tool !== 'yirtik')) return;
    e.preventDefault();
    const coords = getCoordinates(e);
    setCurrentPath(prev => [...prev, coords]);
    redrawCanvas();
  };

  const handleEnd = () => {
    if (readOnly || !isDrawing || (tool !== 'cizik' && tool !== 'yirtik')) return;
    setIsDrawing(false);
    const startPoint = currentPath[0];
    const zone = startPoint ? getHitboxName(startPoint.x, startPoint.y) : 'Belirsiz Bölge';
    const logStr = `${zone}: ${getToolName(tool)}`;
    setActions(prev => [...prev, { type: tool, path: currentPath, logStr }]);
    setCurrentPath([]);
  };

  const handleUndo = () => {
    if (readOnly || actions.length === 0) return;
    setActions(prev => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (readOnly) return;
    setActions([]);
  };

  const displayLogs = readOnly ? initialLogs : actions.map(a => a.logStr).filter(Boolean);

  if (readOnly) {
    return (
      <div className="flex flex-col items-center justify-center p-4 bg-accent/30 rounded-2xl border border-border/50 relative w-full">
        <p className="text-xs font-bold text-foreground/50 mb-4">İşaretli Alanlar ({mode === 'exterior' ? 'Dış Gövde' : 'İç Donanım'})</p>
        {value ? (
          <img src={value} alt="Şema" className="w-full h-auto max-w-[400px] drop-shadow-xl border border-border/50 rounded-xl bg-white" />
        ) : (
          <img src={bgSvg} alt="Şema" className="w-full h-auto max-w-[400px] opacity-50 drop-shadow-xl" />
        )}
        {displayLogs && displayLogs.length > 0 && (
          <div className="mt-4 w-full bg-background p-3 rounded-xl border border-border shadow-sm">
            <p className="text-xs font-bold text-foreground/50 mb-2">Hasar Günlüğü:</p>
            <ul className="text-xs font-semibold text-foreground/80 space-y-1 list-disc pl-4">
              {displayLogs.map((log, idx) => (
                <li key={idx}>{log}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center p-4 bg-accent/30 rounded-2xl border border-border/50 relative w-full">
      <p className="text-xs font-bold text-foreground/50 mb-4">Hasarlı alanları çizerek işaretleyin.</p>
      
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-4 bg-background p-2 rounded-xl border border-border shadow-sm">
        {mode === 'exterior' ? (
          <>
            <button type="button" onClick={() => setTool('cizik')} className={`p-2 flex items-center justify-center rounded-lg transition-colors ${tool === 'cizik' ? 'bg-red-500/10 text-red-600 shadow-sm border border-red-500/20' : 'text-foreground/70 hover:bg-accent'}`} title="Çizik İşareti">
              <PenTool className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => setTool('gocuk')} className={`p-2 flex items-center justify-center rounded-lg transition-colors ${tool === 'gocuk' ? 'bg-blue-500/10 text-blue-600 shadow-sm border border-blue-500/20' : 'text-foreground/70 hover:bg-accent'}`} title="Göçük İşareti">
              <Circle className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => setTool('kirik')} className={`p-2 flex items-center justify-center rounded-lg transition-colors ${tool === 'kirik' ? 'bg-yellow-500/10 text-yellow-600 shadow-sm border border-yellow-500/20' : 'text-foreground/70 hover:bg-accent'}`} title="Kırık/Çatlak İşareti">
              <X className="w-5 h-5" />
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setTool('yirtik')} className={`p-2 flex items-center justify-center rounded-lg transition-colors ${tool === 'yirtik' ? 'bg-red-900/10 text-red-900 shadow-sm border border-red-900/20' : 'text-foreground/70 hover:bg-accent'}`} title="Yırtık/Sökük">
              <PenTool className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => setTool('leke')} className={`p-2 flex items-center justify-center rounded-lg transition-colors ${tool === 'leke' ? 'bg-amber-900/10 text-amber-900 shadow-sm border border-amber-900/20' : 'text-foreground/70 hover:bg-accent'}`} title="Leke/Kirlilik">
              <Droplets className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => setTool('yanik')} className={`p-2 flex items-center justify-center rounded-lg transition-colors ${tool === 'yanik' ? 'bg-black/10 text-black shadow-sm border border-black/20' : 'text-foreground/70 hover:bg-accent'}`} title="Yanık İzi">
              <X className="w-5 h-5" />
            </button>
          </>
        )}
        <div className="w-px h-6 bg-border mx-2" />
        <button type="button" onClick={handleUndo} disabled={actions.length === 0} className="p-2 flex items-center justify-center rounded-lg text-foreground/70 hover:bg-accent disabled:opacity-30 disabled:hover:bg-transparent" title="Geri Al">
          <Undo2 className="w-5 h-5" />
        </button>
        <button type="button" onClick={handleClear} disabled={actions.length === 0} className="p-2 flex items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10 disabled:opacity-30 disabled:hover:bg-transparent" title="Tümünü Temizle">
          <Trash2 className="w-5 h-5" />
        </button>
      </div>

      <div className="relative border-2 border-border/50 rounded-xl bg-white shadow-lg overflow-hidden">
        <canvas 
          ref={canvasRef}
          width={800}
          height={600}
          className="touch-none max-w-full h-auto"
          style={{ maxWidth: '400px' }}
          onMouseDown={handleStart}
          onMouseMove={handleMove}
          onMouseUp={handleEnd}
          onMouseLeave={handleEnd}
          onTouchStart={handleStart}
          onTouchMove={handleMove}
          onTouchEnd={handleEnd}
        />
      </div>

      {displayLogs && displayLogs.length > 0 && (
        <div className="mt-4 w-full bg-background p-3 rounded-xl border border-border shadow-sm text-left">
          <p className="text-xs font-bold text-foreground/50 mb-2">İşlem Günlüğü:</p>
          <ul className="text-xs font-semibold text-foreground/80 space-y-1 list-disc pl-4">
            {displayLogs.map((log, idx) => (
              <li key={idx}>{log}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
