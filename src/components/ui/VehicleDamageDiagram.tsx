import React, { useRef, useState, useEffect } from 'react';
import { PenTool, Circle, X, Trash2, Undo2, Droplets, Paintbrush, AlertOctagon, Ban } from 'lucide-react';
import { EXTERIOR_SVG, INTERIOR_SVG, EXTERIOR_HITBOXES, INTERIOR_HITBOXES } from '../../utils/VehicleTemplates';

interface Props {
  mode?: 'exterior' | 'interior';
  value?: string;
  onChange?: (dataUrl: string, logs: string[]) => void;
  readOnly?: boolean;
  initialLogs?: string[];
}

export type ToolType =
  | 'cizik'
  | 'gocuk'
  | 'surtme'
  | 'kirik'
  | 'boya'
  | 'eksik'
  | 'yirtik'
  | 'leke'
  | 'yanik';

interface Action {
  type: ToolType;
  path?: { x: number; y: number }[];
  x?: number;
  y?: number;
  logStr?: string;
}

const EXTERIOR_TOOLS: {
  id: ToolType;
  code: string;
  label: string;
  color: string;
  activeCls: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'cizik', code: 'Ç', label: 'Çizik (Ç)', color: '#ef4444', activeCls: 'bg-red-500/15 text-red-600 border-red-500/30', icon: PenTool },
  { id: 'gocuk', code: 'G', label: 'Göçük (G)', color: '#2563eb', activeCls: 'bg-blue-500/15 text-blue-600 border-blue-500/30', icon: Circle },
  { id: 'surtme', code: 'S', label: 'Sürtme (S)', color: '#ea580c', activeCls: 'bg-orange-500/15 text-orange-600 border-orange-500/30', icon: Paintbrush },
  { id: 'kirik', code: 'K', label: 'Kırık/Çatlak (K)', color: '#ca8a04', activeCls: 'bg-amber-500/15 text-amber-700 border-amber-500/30', icon: X },
  { id: 'boya', code: 'B', label: 'Boya Kalkması (B)', color: '#9333ea', activeCls: 'bg-purple-500/15 text-purple-600 border-purple-500/30', icon: AlertOctagon },
  { id: 'eksik', code: 'E', label: 'Eksik Parça (E)', color: '#be123c', activeCls: 'bg-rose-500/15 text-rose-700 border-rose-500/30', icon: Ban }
];

export const VehicleDamageDiagram = ({ mode = 'exterior', value, onChange, readOnly = false, initialLogs = [] }: Props) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const currentPathRef = useRef<{ x: number; y: number }[]>([]);
  const [tool, setTool] = useState<ToolType>(mode === 'exterior' ? 'cizik' : 'yirtik');
  const [actions, setActions] = useState<Action[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [bgLoaded, setBgLoaded] = useState(false);

  const bgSvg = mode === 'exterior' ? EXTERIOR_SVG : INTERIOR_SVG;
  const hitboxes = mode === 'exterior' ? EXTERIOR_HITBOXES : INTERIOR_HITBOXES;

  // Cache background SVG once so touch drawing never re-decodes images on every frame
  useEffect(() => {
    if (readOnly) return;
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      bgImgRef.current = img;
      setBgLoaded(true);
    };
    img.src = bgSvg;
    return () => {
      active = false;
    };
  }, [bgSvg, readOnly]);

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent | MouseEvent | TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    let clientX = 0;
    let clientY = 0;
    if ('touches' in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if ('clientX' in e) {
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
    return 'Genel Gövde';
  };

  const getToolMeta = (t: ToolType) => {
    const found = EXTERIOR_TOOLS.find((item) => item.id === t);
    if (found) return found;
    switch (t) {
      case 'yirtik':
        return { id: t, code: 'Y', label: 'Yırtık/Sökük', color: '#b91c1c' };
      case 'leke':
        return { id: t, code: 'L', label: 'Leke', color: '#78350f' };
      case 'yanik':
        return { id: t, code: 'YN', label: 'Yanık', color: '#111827' };
      default:
        return { id: t, code: 'H', label: 'Hasar', color: '#ef4444' };
    }
  };

  const drawCodeBadge = (ctx: CanvasRenderingContext2D, x: number, y: number, code: string, color: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, x, y + 0.5);
    ctx.restore();
  };

  const drawFrame = (emitChange: boolean) => {
    const canvas = canvasRef.current;
    const bgImg = bgImgRef.current;
    if (!canvas || !bgImg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);

    actions.forEach((action) => {
      const meta = getToolMeta(action.type);
      if ((action.type === 'cizik' || action.type === 'surtme' || action.type === 'yirtik') && action.path && action.path.length > 0) {
        ctx.beginPath();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = action.type === 'surtme' ? 8 : 4;
        if (action.type === 'surtme') ctx.globalAlpha = 0.55;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        action.path.forEach((point, i) => {
          if (i === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
        const mid = action.path[Math.floor(action.path.length / 2)];
        drawCodeBadge(ctx, mid.x, mid.y - 12, meta.code, meta.color);
      } else if (action.x !== undefined && action.y !== undefined) {
        drawCodeBadge(ctx, action.x, action.y, meta.code, meta.color);
      }
    });

    const activeStroke = currentPathRef.current;
    if (isDrawing && (tool === 'cizik' || tool === 'surtme' || tool === 'yirtik') && activeStroke.length > 0) {
      const meta = getToolMeta(tool);
      ctx.beginPath();
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = tool === 'surtme' ? 8 : 4;
      if (tool === 'surtme') ctx.globalAlpha = 0.55;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      activeStroke.forEach((point, i) => {
        if (i === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (emitChange && onChange) {
      const logs = actions.map((a) => a.logStr).filter(Boolean) as string[];
      onChange(canvas.toDataURL('image/png'), logs);
    }
  };

  useEffect(() => {
    if (readOnly || !bgLoaded) return;
    drawFrame(true);
  }, [actions, bgLoaded, readOnly]);

  const isFreehandTool = (t: ToolType) => t === 'cizik' || t === 'surtme' || t === 'yirtik';

  const handleStart = (e: React.MouseEvent | React.TouchEvent) => {
    if (readOnly) return;
    if ('cancelable' in e && e.cancelable) e.preventDefault();
    const coords = getCoordinates(e);

    if (isFreehandTool(tool)) {
      currentPathRef.current = [coords];
      setIsDrawing(true);
      requestAnimationFrame(() => drawFrame(false));
    } else {
      const zone = getHitboxName(coords.x, coords.y);
      const meta = getToolMeta(tool);
      const logStr = `${zone}: (${meta.code}) ${meta.label.replace(/\s*\([A-ZÇ]+\)$/, '')}`;
      setActions((prev) => [...prev, { type: tool, x: coords.x, y: coords.y, logStr }]);
    }
  };

  const handleMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (readOnly || !isDrawing || !isFreehandTool(tool)) return;
    if ('cancelable' in e && e.cancelable) e.preventDefault();
    const coords = getCoordinates(e);
    currentPathRef.current.push(coords);
    requestAnimationFrame(() => drawFrame(false));
  };

  const handleEnd = () => {
    if (readOnly || !isDrawing || !isFreehandTool(tool)) return;
    setIsDrawing(false);
    const finishedPath = [...currentPathRef.current];
    currentPathRef.current = [];
    const startPoint = finishedPath[0];
    const zone = startPoint ? getHitboxName(startPoint.x, startPoint.y) : 'Genel Gövde';
    const meta = getToolMeta(tool);
    const logStr = `${zone}: (${meta.code}) ${meta.label.replace(/\s*\([A-ZÇ]+\)$/, '')}`;
    setActions((prev) => [...prev, { type: tool, path: finishedPath, logStr }]);
  };

  const handleUndo = () => {
    if (readOnly || actions.length === 0) return;
    setActions((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (readOnly) return;
    setActions([]);
  };

  const displayLogs = readOnly ? initialLogs : (actions.map((a) => a.logStr).filter(Boolean) as string[]);

  if (readOnly) {
    return (
      <div className="flex flex-col items-center justify-center p-3 sm:p-4 bg-accent/30 rounded-2xl border border-border/50 relative w-full">
        <p className="text-xs font-bold text-foreground/60 mb-3">
          İşaretli 5 Açı Hasar Şeması ({mode === 'exterior' ? 'Dış Gövde & Cam' : 'İç Donanım'})
        </p>
        {value ? (
          <img src={value} alt="Hasar Şeması" className="w-full h-auto max-w-[540px] border border-border/50 rounded-xl bg-white shadow-sm" />
        ) : (
          <img src={bgSvg} alt="Hasar Şeması" className="w-full h-auto max-w-[540px] opacity-80 border border-border/50 rounded-xl bg-white" />
        )}
        {displayLogs && displayLogs.length > 0 && (
          <div className="mt-3 w-full bg-background p-3 rounded-xl border border-border shadow-sm text-left">
            <p className="text-xs font-bold text-foreground/50 mb-1.5">İşaretlenen Hasar Kayıtları:</p>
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
    <div className="flex flex-col items-center justify-center p-3 sm:p-4 bg-accent/30 rounded-2xl border border-border/50 relative w-full">
      <p className="text-xs font-bold text-foreground/60 mb-3 text-center">
        Hasar kodu seçip şema üzerinde ilgili açıya dokunun veya çizin.
      </p>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 mb-3 bg-background p-2 rounded-xl border border-border shadow-sm w-full">
        {mode === 'exterior' ? (
          EXTERIOR_TOOLS.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                className={`px-2.5 py-1.5 flex items-center gap-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  active ? item.activeCls : 'border-transparent text-foreground/70 hover:bg-accent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })
        ) : (
          <>
            <button type="button" onClick={() => setTool('yirtik')} className={`px-2.5 py-1.5 flex items-center gap-1.5 rounded-lg text-xs font-bold border transition-colors ${tool === 'yirtik' ? 'bg-red-900/10 text-red-900 border-red-900/20' : 'border-transparent text-foreground/70 hover:bg-accent'}`}>
              <PenTool className="w-3.5 h-3.5" /> Yırtık
            </button>
            <button type="button" onClick={() => setTool('leke')} className={`px-2.5 py-1.5 flex items-center gap-1.5 rounded-lg text-xs font-bold border transition-colors ${tool === 'leke' ? 'bg-amber-900/10 text-amber-900 border-amber-900/20' : 'border-transparent text-foreground/70 hover:bg-accent'}`}>
              <Droplets className="w-3.5 h-3.5" /> Leke
            </button>
            <button type="button" onClick={() => setTool('yanik')} className={`px-2.5 py-1.5 flex items-center gap-1.5 rounded-lg text-xs font-bold border transition-colors ${tool === 'yanik' ? 'bg-black/10 text-foreground border-black/20' : 'border-transparent text-foreground/70 hover:bg-accent'}`}>
              <X className="w-3.5 h-3.5" /> Yanık
            </button>
          </>
        )}
        <div className="w-px h-5 bg-border mx-1 hidden sm:block" />
        <button
          type="button"
          onClick={handleUndo}
          disabled={actions.length === 0}
          className="px-2 py-1.5 flex items-center gap-1 rounded-lg text-xs font-bold text-foreground/70 hover:bg-accent disabled:opacity-30"
          title="Geri Al"
        >
          <Undo2 className="w-4 h-4" /> Geri Al
        </button>
        <button
          type="button"
          onClick={handleClear}
          disabled={actions.length === 0}
          className="px-2 py-1.5 flex items-center gap-1 rounded-lg text-xs font-bold text-red-500 hover:bg-red-500/10 disabled:opacity-30"
          title="Tümünü Temizle"
        >
          <Trash2 className="w-4 h-4" /> Temizle
        </button>
      </div>

      <div className="relative w-full max-w-[600px] mx-auto border border-border rounded-xl bg-white shadow-sm overflow-hidden">
        <canvas
          ref={canvasRef}
          width={800}
          height={600}
          role="img"
          aria-label="5 Açılı Araç Hasar Şeması"
          className="touch-none block w-full h-auto cursor-crosshair"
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
        <div className="mt-3 w-full bg-background p-3 rounded-xl border border-border shadow-sm text-left">
          <p className="text-xs font-bold text-foreground/50 mb-1.5">İşaretlenen Hasarlar ({displayLogs.length}):</p>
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
