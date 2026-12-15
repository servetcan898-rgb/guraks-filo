import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Clock, Car, Tag, User, MapPin, Copy, Check, X, Pencil, Route,
  ChevronLeft, ChevronRight, Play, Gauge, ShieldCheck, Wrench, Plus,
} from 'lucide-react';
import { api } from '../services/api';

export interface InfoCardVehicle {
  vehicleId: string;
  plate: string;
  brand: string;
  tag?: string;
  driverName?: string | null;
  assignedPersonnel?: string;
  currentKm: number;
  lat: number | null;
  lon: number | null;
  speed: number;
  motionState: string;
  address: string;
  signalAt?: string;
}

interface DaySummary {
  vehicle: {
    brand: string;
    model?: string;
    year?: number;
    color?: string | null;
    fuelType?: string | null;
    manager?: string | null;
    assignedPersonnel?: string | null;
    currentKm: number;
    nextMaintenanceKm?: number | null;
    inspectionDate?: string | null;
    insuranceDate?: string | null;
    kaskoDate?: string | null;
    driverName?: string | null;
    group?: string;
  };
  stats: {
    totalKm: number;
    ignitionOnMinutes: number;
    idleRatio: number;
    tripCount: number;
    firstIgnitionAt: string | null;
    alarmCount: number;
    maxSpeed: number;
  };
  lastIgnitionChange: { state: 'on' | 'off'; at: string } | null;
  source: 'trio' | 'local';
}

interface Props {
  vehicle: InfoCardVehicle;
  groups: string[];
  canEditGroup?: boolean;
  onClose: () => void;
  onAnimate: (vehicleId: string, dateIso: string) => void;
  onGroupChange: (vehicleId: string, group: string) => Promise<void>;
}

function relativeTime(iso?: string | null) {
  if (!iso) return '';
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'az önce';
  if (diffMin < 60) return `${diffMin} dakika önce`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h < 24) return m > 0 ? `${h} saat ${m} dakika önce` : `${h} saat önce`;
  const d = Math.floor(h / 24);
  return `${d} gün önce`;
}

function formatMinutes(min: number) {
  if (!min) return '0 dk';
  if (min < 60) return `${min} dk`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h} sa ${m} dk` : `${h} sa`;
}

function dayKey(offset: number) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return { key: `${y}-${mo}-${da}`, date: d };
}

function dayLabel(offset: number) {
  if (offset === 0) return 'Bugün';
  if (offset === -1) return 'Dün';
  return dayKey(offset).date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' });
}

const stateDot = (s: string) =>
  s === 'Hareket Halinde' ? 'bg-green-500' : s === 'Rölantide' ? 'bg-orange-500' : s === 'Park Halinde' ? 'bg-red-500' : 'bg-slate-400';

export const VehicleInfoCard = ({ vehicle, groups, canEditGroup = true, onClose, onAnimate, onGroupChange }: Props) => {
  const [dayOffset, setDayOffset] = useState(0);
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editingGroup, setEditingGroup] = useState(false);
  const [groupDraft, setGroupDraft] = useState('');
  const [newGroupMode, setNewGroupMode] = useState(false);
  const [savingGroup, setSavingGroup] = useState(false);

  const miniMapRef = useRef<HTMLDivElement>(null);
  const miniMapInst = useRef<L.Map | null>(null);
  const miniMarker = useRef<L.Marker | null>(null);

  useEffect(() => {
    setDayOffset(0);
    setEditingGroup(false);
    setNewGroupMode(false);
  }, [vehicle.vehicleId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .get(`/tracking/vehicle/${vehicle.vehicleId}/summary`, { params: { date: dayKey(dayOffset).key } })
      .then((res) => {
        if (!cancelled) setSummary(res.data);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [vehicle.vehicleId, dayOffset]);

  // Mini satellite map
  useEffect(() => {
    if (!miniMapRef.current || vehicle.lat === null || vehicle.lon === null) return;
    if (!miniMapInst.current) {
      const m = L.map(miniMapRef.current, {
        center: [vehicle.lat, vehicle.lon],
        zoom: 17,
        zoomControl: true,
        attributionControl: false,
      });
      L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&hl=tr&x={x}&y={y}&z={z}', {
        subdomains: ['0', '1', '2', '3'],
        maxZoom: 20,
        maxNativeZoom: 19,
      }).addTo(m);
      miniMapInst.current = m;
    }
    const m = miniMapInst.current;
    m.setView([vehicle.lat, vehicle.lon], m.getZoom() || 17);
    const icon = L.divIcon({
      className: '',
      html: `<div style="transform:translate(-50%,-100%);"><svg width="30" height="40" viewBox="0 0 24 32"><path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20C24 5.4 18.6 0 12 0z" fill="#3b82f6" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="5" fill="#fff"/></svg></div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });
    if (miniMarker.current) miniMarker.current.setLatLng([vehicle.lat, vehicle.lon]);
    else miniMarker.current = L.marker([vehicle.lat, vehicle.lon], { icon }).addTo(m);
    setTimeout(() => m.invalidateSize(), 120);
  }, [vehicle.lat, vehicle.lon]);

  useEffect(() => {
    return () => {
      miniMapInst.current?.remove();
      miniMapInst.current = null;
      miniMarker.current = null;
    };
  }, []);

  const v = summary?.vehicle;
  const brandLine = [v?.brand || vehicle.brand, v?.color].filter(Boolean).join(' / ');
  const driver = v?.driverName || vehicle.driverName || v?.assignedPersonnel || vehicle.assignedPersonnel || '';
  const group = v?.group || vehicle.tag || 'Genel Grup';
  const st = summary?.stats;
  const ign = summary?.lastIgnitionChange;

  const copyPlate = async () => {
    try {
      await navigator.clipboard.writeText(vehicle.plate);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  };

  const saveGroup = async () => {
    const g = groupDraft.trim();
    if (!g) return;
    setSavingGroup(true);
    try {
      await onGroupChange(vehicle.vehicleId, g);
      setEditingGroup(false);
      setNewGroupMode(false);
      setSummary((prev) => (prev ? { ...prev, vehicle: { ...prev.vehicle, group: g } } : prev));
    } finally {
      setSavingGroup(false);
    }
  };

  const streetViewUrl =
    vehicle.lat !== null && vehicle.lon !== null
      ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${vehicle.lat},${vehicle.lon}`
      : '';

  const statBox = (label: string, value: string, color: string) => (
    <div className="bg-background rounded-xl border border-border/60 px-2 py-2 text-center">
      <p className="text-[10.5px] font-semibold text-foreground/55 leading-tight">{label}</p>
      <p className={`text-lg font-bold mt-0.5 leading-tight ${color}`}>{loading ? '…' : value}</p>
    </div>
  );

  return (
    <div className="bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden h-full max-h-full">
      {/* Header */}
      <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-base font-black tracking-tight truncate">{vehicle.plate}</span>
          <button onClick={copyPlate} className="p-1 rounded-md hover:bg-accent text-foreground/60" title="Plakayı kopyala">
            {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => onAnimate(vehicle.vehicleId, dayKey(dayOffset).date.toISOString())}
            className="p-1.5 rounded-lg hover:bg-accent text-foreground/70"
            title="Rota / Animasyon"
          >
            <Route className="w-4 h-4" />
          </button>
          {canEditGroup && (
            <button
              onClick={() => {
                setEditingGroup((p) => !p);
                setGroupDraft(group);
                setNewGroupMode(false);
              }}
              className={`p-1.5 rounded-lg hover:bg-accent ${editingGroup ? 'text-primary bg-primary/10' : 'text-foreground/70'}`}
              title="Grubu Düzenle"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-accent text-foreground/70" title="Kapat">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {/* Detail rows */}
        <div className="px-3.5 pb-3 space-y-1.5 text-[12.5px] text-foreground/85">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-foreground/60 shrink-0" />
            <span className="font-medium">
              {vehicle.signalAt ? new Date(vehicle.signalAt).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-'}
            </span>
            <span className={`w-2 h-2 rounded-full shrink-0 ${stateDot(vehicle.motionState)}`} />
            <span className="text-foreground/60 truncate">{relativeTime(vehicle.signalAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Car className={`w-3.5 h-3.5 shrink-0 ${vehicle.motionState === 'Hareket Halinde' ? 'text-green-500' : vehicle.motionState === 'Rölantide' ? 'text-orange-500' : 'text-red-500'}`} />
            <span className="truncate">
              {vehicle.motionState === 'Hareket Halinde'
                ? `Hareket halinde • ${vehicle.speed} km/s`
                : vehicle.motionState === 'Sinyal Yok'
                ? 'Cihazdan sinyal alınamıyor'
                : ign
                ? `${relativeTime(ign.at)} kontak ${ign.state === 'on' ? 'açıldı' : 'kapatıldı'}`
                : vehicle.motionState}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Car className="w-3.5 h-3.5 text-foreground/60 shrink-0" />
            <span className="truncate">{brandLine || '-'}{v?.year ? ` • ${v.year}` : ''}</span>
          </div>

          {/* Group row / editor */}
          {!editingGroup ? (
            <div className="flex items-center gap-2">
              <Tag className="w-3.5 h-3.5 text-foreground/60 shrink-0" />
              <span className="truncate font-semibold">{group}</span>
            </div>
          ) : (
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-2 space-y-1.5">
              <p className="text-[11px] font-bold text-primary">Aracın grubunu değiştir</p>
              {!newGroupMode ? (
                <select
                  value={groupDraft}
                  onChange={(e) => {
                    if (e.target.value === '__new__') {
                      setNewGroupMode(true);
                      setGroupDraft('');
                    } else setGroupDraft(e.target.value);
                  }}
                  className="w-full text-xs font-semibold bg-background border border-border rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {groups.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                  <option value="__new__">+ Yeni grup oluştur…</option>
                </select>
              ) : (
                <input
                  autoFocus
                  value={groupDraft}
                  onChange={(e) => setGroupDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveGroup()}
                  placeholder="Yeni grup adı"
                  className="w-full text-xs font-semibold bg-background border border-border rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              )}
              <div className="flex items-center justify-end gap-1.5">
                {newGroupMode && (
                  <button onClick={() => { setNewGroupMode(false); setGroupDraft(group); }} className="text-[11px] font-bold px-2 py-1 rounded-lg hover:bg-accent">
                    Listeden seç
                  </button>
                )}
                <button onClick={() => setEditingGroup(false)} className="text-[11px] font-bold px-2 py-1 rounded-lg hover:bg-accent">
                  Vazgeç
                </button>
                <button
                  onClick={saveGroup}
                  disabled={savingGroup || !groupDraft.trim()}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-primary text-primary-foreground disabled:opacity-50 flex items-center gap-1"
                >
                  {newGroupMode ? <Plus className="w-3 h-3" /> : <Check className="w-3 h-3" />}
                  Kaydet
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <User className="w-3.5 h-3.5 text-foreground/60 shrink-0" />
            <span className="truncate uppercase">{driver || 'Sürücü atanmamış'}</span>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="w-3.5 h-3.5 text-foreground/60 shrink-0 mt-0.5" />
            <span className="leading-snug">{vehicle.address || '-'}</span>
          </div>
          <div className="flex items-center gap-2">
            <Gauge className="w-3.5 h-3.5 text-foreground/60 shrink-0" />
            <span>{Number(v?.currentKm ?? vehicle.currentKm ?? 0).toLocaleString('tr-TR')} KM</span>
            {v?.nextMaintenanceKm ? (
              <span className="text-foreground/55 flex items-center gap-1 truncate">
                <Wrench className="w-3 h-3" /> Bakım: {Number(v.nextMaintenanceKm).toLocaleString('tr-TR')} KM
              </span>
            ) : null}
          </div>
          {(v?.inspectionDate || v?.insuranceDate || v?.kaskoDate) && (
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-foreground/60 shrink-0" />
              <span className="truncate text-foreground/70">
                {[
                  v?.inspectionDate ? `Muayene: ${new Date(v.inspectionDate).toLocaleDateString('tr-TR')}` : '',
                  v?.insuranceDate ? `Sigorta: ${new Date(v.insuranceDate).toLocaleDateString('tr-TR')}` : '',
                  v?.kaskoDate ? `Kasko: ${new Date(v.kaskoDate).toLocaleDateString('tr-TR')}` : '',
                ].filter(Boolean).join(' • ')}
              </span>
            </div>
          )}
        </div>

        {/* Daily stats */}
        <div className="bg-accent/40 border-y border-border/60 px-3 py-2.5">
          <div className="flex items-center justify-center gap-3 mb-2">
            <button onClick={() => setDayOffset((d) => d - 1)} className="p-1 rounded-md hover:bg-background text-foreground/70" title="Önceki gün">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold min-w-[110px] text-center">{dayLabel(dayOffset)}</span>
            <button
              onClick={() => setDayOffset((d) => Math.min(0, d + 1))}
              disabled={dayOffset >= 0}
              className="p-1 rounded-md hover:bg-background text-foreground/70 disabled:opacity-30"
              title="Sonraki gün"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {statBox('Toplam mesafe', `${st?.totalKm ?? 0} km`, 'text-blue-500')}
            {statBox('Kontak açık süre', formatMinutes(st?.ignitionOnMinutes ?? 0), 'text-green-600')}
            {statBox('Rölanti oranı', `%${st?.idleRatio ?? 0}`, 'text-orange-500')}
            {statBox('Seyahat sayısı', String(st?.tripCount ?? 0), 'text-foreground/80')}
            {statBox(
              'Kontak açma saati',
              st?.firstIgnitionAt ? new Date(st.firstIgnitionAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '-',
              'text-foreground/80'
            )}
            {statBox('Alarm sayısı', st?.alarmCount ? String(st.alarmCount) : '-', 'text-red-500')}
          </div>
          {summary?.source === 'local' && !loading && (
            <p className="text-[10px] text-foreground/50 text-center mt-1.5">Bu araç Trio cihazıyla eşleşmediği için günlük özet yok.</p>
          )}
        </div>

        {/* Mini map */}
        <div className="p-3 space-y-2">
          {vehicle.lat !== null && vehicle.lon !== null ? (
            <div className="relative rounded-xl overflow-hidden border border-border h-36">
              <div ref={miniMapRef} className="w-full h-full z-0" />
              <button
                onClick={() => onAnimate(vehicle.vehicleId, dayKey(dayOffset).date.toISOString())}
                className="absolute top-2 right-2 z-[400] px-2.5 py-1 rounded-lg bg-blue-500 text-white text-xs font-bold flex items-center gap-1 shadow-md hover:bg-blue-600"
              >
                <Play className="w-3 h-3 fill-current" /> Animasyon
              </button>
            </div>
          ) : (
            <p className="text-xs text-foreground/50 text-center py-4">Konum bilgisi yok</p>
          )}
          {streetViewUrl && (
            <a
              href={streetViewUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 text-xs font-semibold text-foreground/70 hover:text-foreground"
            >
              <span className="w-8 h-4 rounded-full bg-foreground/20 p-0.5 flex items-center">
                <span className="w-3 h-3 rounded-full bg-white shadow-sm block" />
              </span>
              Sokak görünümü (Google)
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
