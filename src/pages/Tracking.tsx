import React, { useState, useEffect, useRef, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin, Play, Pause, RotateCcw, RefreshCw, Car, Gauge, Clock,
  Layers, Globe, Activity, X, Search, Plus, Minus, Maximize2, Minimize2,
  LocateFixed, ChevronLeft, ChevronRight, ChevronDown, Bell, Check, WifiOff,
  Pencil, Tag
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { Select } from '../components/ui/Select';
import { Input } from '../components/ui/Input';
import { VehicleInfoCard } from '../components/VehicleInfoCard';
import { useAuthStore } from '../store/authStore';

interface LiveVehicle {
  vehicleId: string;
  plate: string;
  brand: string;
  manager?: string;
  driverName?: string | null;
  assignedPersonnel?: string;
  status: string;
  city?: string;
  tag?: string;
  trioTag?: string;
  currentKm: number;
  lat: number | null;
  lon: number | null;
  speed: number;
  ignitionOn: boolean;
  motionState: string;
  address: string;
  kmSource?: string | null;
  signalAt?: string;
}

interface LiveEvent {
  id: string;
  plate: string;
  vehicleId?: string;
  kind: 'on' | 'idle' | 'off' | 'alert' | 'recovered';
  title: string;
  detail: string;
  ts: string;
  lat: number | null;
  lon: number | null;
}

interface RoutePoint {
  lat: number;
  lon: number;
  speed: number;
  ignitionOn: boolean;
  ts: string;
  address: string;
}

interface RouteSummary {
  totalKm: number;
  maxSpeed: number;
  avgSpeed: number;
  durationMinutes: number;
  stopCount: number;
}

function getStateColor(motionState: string) {
  if (motionState === 'Hareket Halinde') return '#16a34a';
  if (motionState === 'Rölantide') return '#f59e0b';
  if (motionState === 'Park Halinde') return '#dc2626';
  return '#64748b';
}

function createVehicleMarkerIcon(plate: string, motionState: string, speed: number, isSelected = false) {
  const bg = getStateColor(motionState);
  const ring = isSelected
    ? 'box-shadow: 0 0 0 4px rgba(249,115,22,0.55), 0 8px 18px rgba(0,0,0,0.45);'
    : 'box-shadow: 0 4px 12px rgba(0,0,0,0.32);';
  const label = motionState === 'Hareket Halinde' ? `${plate} • ${speed} km/s` : plate;

  return L.divIcon({
    className: 'trio-vehicle-marker',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="background:${bg};color:#fff;padding:3px 8px;border-radius:8px;font-size:11px;font-weight:800;white-space:nowrap;border:2px solid #fff;${ring}">${label}</div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${bg};margin-top:-1px;"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createClusterMarkerIcon(vehicles: LiveVehicle[]) {
  const count = vehicles.length;
  const activeCount = vehicles.filter((v) => v.motionState === 'Hareket Halinde' || v.motionState === 'Rölantide').length;
  const ringColor = activeCount > 0 ? '#16a34a' : '#f97316';

  return L.divIcon({
    className: 'trio-cluster-marker',
    html: `<div style="transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;cursor:pointer;">
      <div style="min-width:38px;height:38px;padding:0 9px;border-radius:9999px;background:#0f172a;color:#fff;border:3px solid ${ringColor};box-shadow:0 4px 14px rgba(0,0,0,0.35), 0 0 0 2px rgba(255,255,255,0.85);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;">
        ${count}
      </div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function applyTileLayer(map: L.Map, layerGroupRef: React.MutableRefObject<L.LayerGroup | null>, mapType: 'standard' | 'satellite') {
  if (layerGroupRef.current) {
    layerGroupRef.current.clearLayers();
  } else {
    layerGroupRef.current = L.layerGroup().addTo(map);
  }

  if (mapType === 'satellite') {
    L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&hl=tr&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      attribution: '&copy; Google Uydu',
      maxZoom: 20,
      maxNativeZoom: 19,
    }).addTo(layerGroupRef.current);
  } else {
    L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&hl=tr&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      attribution: '&copy; Google Haritalar',
      maxZoom: 20,
      maxNativeZoom: 20,
    }).addTo(layerGroupRef.current);
  }
}

function formatEventTime(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export const Tracking = () => {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const [searchParams] = useSearchParams();
  const initialVehicleId = searchParams.get('vehicleId') || '';
  const initialTab = searchParams.get('tab') === 'animation' ? 'animation' : 'live';

  const [activeTab, setActiveTab] = useState<'live' | 'animation'>(initialTab);
  const [mapType, setMapType] = useState<'standard' | 'satellite'>('standard');
  const [clusterEnabled, setClusterEnabled] = useState(true);
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [mapZoom, setMapZoom] = useState(6);

  // Panels & Group Editing
  const [isLeftOpen, setIsLeftOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true));
  const [isRightOpen, setIsRightOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1280 : true));
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [uncheckedIds, setUncheckedIds] = useState<Record<string, boolean>>({});
  const [editingGroupName, setEditingGroupName] = useState<string | null>(null);
  const [groupRenameDraft, setGroupRenameDraft] = useState('');

  const [vehicles, setVehicles] = useState<LiveVehicle[]>([]);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(initialVehicleId);
  const [searchTerm, setSearchTerm] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Route animation state
  const [animVehicleId, setAnimVehicleId] = useState<string>(initialVehicleId);
  const [rangePreset, setRangePreset] = useState<'2h' | '6h' | 'today' | 'custom'>('2h');
  const [sinceInput, setSinceInput] = useState(() => new Date(Date.now() - 2 * 3600 * 1000).toISOString().slice(0, 16));
  const [untilInput, setUntilInput] = useState(() => new Date().toISOString().slice(0, 16));
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([]);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState<number>(2);
  const [isLoadingRoute, setLoadingRoute] = useState(false);

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileGroupRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const animMarkerRef = useRef<L.Marker | null>(null);
  const hasFittedInitialBoundsRef = useRef(false);

  const fetchLive = async (refresh = false) => {
    if (refresh) setIsRefreshing(true);
    try {
      const [liveRes, evtRes] = await Promise.all([
        api.get(`/tracking/live${refresh ? '?refresh=1' : ''}`),
        api.get(`/tracking/events${refresh ? '?refresh=1' : ''}`).catch(() => ({ data: { events: [] } })),
      ]);
      const list: LiveVehicle[] = liveRes.data.vehicles || [];
      setVehicles(list);
      setEvents(evtRes.data?.events || []);
      if (!animVehicleId && list.length > 0) {
        setAnimVehicleId(list[0].vehicleId);
      }
    } catch (err) {
      console.error('Canlı konum alınamadı:', err);
    } finally {
      if (refresh) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLive();
  }, []);

  useEffect(() => {
    if (activeTab !== 'live') return;
    const timer = setInterval(() => fetchLive(), 15000);
    return () => clearInterval(timer);
  }, [activeTab]);

  // Single responsive Google Maps-backed Leaflet instance
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapRef.current) {
      setTimeout(() => mapRef.current?.invalidateSize(), 150);
      return;
    }

    const map = L.map(mapContainerRef.current, {
      center: [39.9, 35.0],
      zoom: 6,
      zoomControl: false,
      attributionControl: false,
    });
    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);
    mapRef.current = map;
    applyTileLayer(map, baseTileGroupRef, mapType);
    markersLayerRef.current = L.layerGroup().addTo(map);

    const onZoomEnd = () => setMapZoom(map.getZoom());
    const onResize = () => map.invalidateSize();
    map.on('zoomend', onZoomEnd);
    window.addEventListener('resize', onResize);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(mapContainerRef.current);
    }

    return () => {
      ro?.disconnect();
      map.off('zoomend', onZoomEnd);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapRef.current = null;
      baseTileGroupRef.current = null;
      markersLayerRef.current = null;
      animMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    applyTileLayer(mapRef.current, baseTileGroupRef, mapType);
  }, [mapType]);

  // Recalculate map dimensions when drawers, fullscreen, or tab change
  useEffect(() => {
    mapRef.current?.invalidateSize();
    const t1 = setTimeout(() => mapRef.current?.invalidateSize(), 60);
    const t2 = setTimeout(() => mapRef.current?.invalidateSize(), 250);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [activeTab, routeSummary, isLeftOpen, isRightOpen, isMapFullscreen]);

  // Allow Escape to exit fullscreen map
  useEffect(() => {
    if (!isMapFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMapFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMapFullscreen]);

  // Group vehicles by Trio tag for the left tree
  const groupedTree = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const map = new Map<string, LiveVehicle[]>();
    vehicles.forEach((v) => {
      if (
        q &&
        !v.plate.toLowerCase().includes(q) &&
        !v.brand.toLowerCase().includes(q) &&
        !(v.tag || '').toLowerCase().includes(q)
      ) {
        return;
      }
      const groupName = v.tag || 'Genel Grup';
      if (!map.has(groupName)) map.set(groupName, []);
      map.get(groupName)!.push(v);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'tr'));
  }, [vehicles, searchTerm]);

  const visibleVehicles = useMemo(() => {
    return vehicles.filter((v) => !uncheckedIds[v.vehicleId]);
  }, [vehicles, uncheckedIds]);

  const stats = useMemo(() => {
    let moving = 0;
    let idle = 0;
    let parked = 0;
    let offline = 0;
    vehicles.forEach((v) => {
      if (v.motionState === 'Hareket Halinde') moving++;
      else if (v.motionState === 'Rölantide') idle++;
      else if (v.motionState === 'Park Halinde') parked++;
      else offline++;
    });
    return { moving, idle, parked, offline, total: vehicles.length };
  }, [vehicles]);

  // Render Live Markers (with optional screen-pixel clustering)
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer || activeTab !== 'live') return;

    layer.clearLayers();
    animMarkerRef.current = null;
    const validVehicles = visibleVehicles.filter((v) => v.lat !== null && v.lon !== null);
    const validBounds: [number, number][] = validVehicles.map((v) => [v.lat!, v.lon!]);

    if (selectedVehicleId) {
      const sel = vehicles.find((v) => v.vehicleId === selectedVehicleId);
      if (sel && sel.lat !== null && sel.lon !== null && !hasFittedInitialBoundsRef.current) {
        map.setView([sel.lat, sel.lon], 14);
        hasFittedInitialBoundsRef.current = true;
      }
    } else if (validBounds.length > 0 && !hasFittedInitialBoundsRef.current) {
      map.fitBounds(validBounds, { padding: [40, 40], maxZoom: 13 });
      hasFittedInitialBoundsRef.current = true;
    }

    const currentZoom = map.getZoom();
    const shouldCluster = clusterEnabled && currentZoom < 16 && validVehicles.length > 1;

    if (!shouldCluster) {
      validVehicles.forEach((v) => {
        const isSelected = v.vehicleId === selectedVehicleId;
        const marker = L.marker([v.lat!, v.lon!], {
          icon: createVehicleMarkerIcon(v.plate, v.motionState, v.speed, isSelected),
          zIndexOffset: isSelected ? 1000 : 0,
        });
        marker.on('click', () => {
          setSelectedVehicleId(v.vehicleId);
          map.flyTo([v.lat!, v.lon!], Math.max(map.getZoom(), 14), { duration: 0.45 });
        });
        marker.addTo(layer);
      });
      return;
    }

    interface ClusterGroup {
      vehicles: LiveVehicle[];
      sumLat: number;
      sumLon: number;
      pxX: number;
      pxY: number;
    }

    const clusters: ClusterGroup[] = [];
    const CLUSTER_RADIUS_PX = 54;

    validVehicles.forEach((v) => {
      const pt = map.project([v.lat!, v.lon!], currentZoom);
      const match = clusters.find((c) => Math.hypot(c.pxX - pt.x, c.pxY - pt.y) <= CLUSTER_RADIUS_PX);
      if (match) {
        match.vehicles.push(v);
        match.sumLat += v.lat!;
        match.sumLon += v.lon!;
        const n = match.vehicles.length;
        const avgPt = map.project([match.sumLat / n, match.sumLon / n], currentZoom);
        match.pxX = avgPt.x;
        match.pxY = avgPt.y;
      } else {
        clusters.push({
          vehicles: [v],
          sumLat: v.lat!,
          sumLon: v.lon!,
          pxX: pt.x,
          pxY: pt.y,
        });
      }
    });

    clusters.forEach((group) => {
      if (group.vehicles.length === 1) {
        const v = group.vehicles[0];
        const isSelected = v.vehicleId === selectedVehicleId;
        const marker = L.marker([v.lat!, v.lon!], {
          icon: createVehicleMarkerIcon(v.plate, v.motionState, v.speed, isSelected),
          zIndexOffset: isSelected ? 1000 : 0,
        });
        marker.on('click', () => {
          setSelectedVehicleId(v.vehicleId);
          map.flyTo([v.lat!, v.lon!], Math.max(map.getZoom(), 14), { duration: 0.45 });
        });
        marker.addTo(layer);
        return;
      }

      const n = group.vehicles.length;
      const centerLat = group.sumLat / n;
      const centerLon = group.sumLon / n;
      const clusterMarker = L.marker([centerLat, centerLon], {
        icon: createClusterMarkerIcon(group.vehicles),
        zIndexOffset: 500,
      });

      const listHtml =
        group.vehicles
          .slice(0, 8)
          .map((v) => `<div style="font-weight:700;font-size:11px;padding:2px 0;">${v.plate} • ${v.motionState}</div>`)
          .join('') + (n > 8 ? `<div style="font-size:10px;opacity:0.7;">+${n - 8} araç daha</div>` : '');

      clusterMarker.bindPopup(
        `<div style="min-width:155px;"><div style="font-weight:900;font-size:12px;margin-bottom:4px;color:#f97316;">Bu bölgede ${n} araç</div>${listHtml}</div>`
      );

      clusterMarker.on('click', () => {
        const bounds: [number, number][] = group.vehicles.map((v) => [v.lat!, v.lon!]);
        const latSpan = Math.max(...bounds.map((b) => b[0])) - Math.min(...bounds.map((b) => b[0]));
        const lonSpan = Math.max(...bounds.map((b) => b[1])) - Math.min(...bounds.map((b) => b[1]));
        if ((latSpan > 0.0002 || lonSpan > 0.0002) && map.getZoom() < 16) {
          map.flyToBounds(bounds, {
            padding: [55, 55],
            maxZoom: Math.min(16, map.getZoom() + 3),
            duration: 0.45,
          });
        } else {
          clusterMarker.openPopup();
        }
      });

      clusterMarker.addTo(layer);
    });
  }, [vehicles, visibleVehicles, selectedVehicleId, activeTab, clusterEnabled, mapZoom]);

  // Load driving history
  const loadRoute = async (targetId?: string, customSince?: string, customUntil?: string) => {
    const vId = targetId || animVehicleId || vehicles[0]?.vehicleId;
    if (!vId) return;
    setLoadingRoute(true);
    setIsPlaying(false);
    setFrameIndex(0);

    let since = customSince || sinceInput;
    let until = customUntil || untilInput;
    if (!customSince) {
      const now = new Date();
      if (rangePreset === '2h') {
        since = new Date(now.getTime() - 2 * 3600 * 1000).toISOString();
        until = now.toISOString();
      } else if (rangePreset === '6h') {
        since = new Date(now.getTime() - 6 * 3600 * 1000).toISOString();
        until = now.toISOString();
      } else if (rangePreset === 'today') {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        since = start.toISOString();
        until = now.toISOString();
      }
    }

    try {
      const res = await api.get('/tracking/history', {
        params: { vehicleId: vId, since, until },
      });
      setRoutePoints(res.data.points || []);
      setRouteSummary(res.data.summary || null);
    } catch (err) {
      console.error('Geçmiş rota yüklenemedi:', err);
    } finally {
      setLoadingRoute(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'animation' && (animVehicleId || vehicles.length > 0) && routePoints.length === 0) {
      loadRoute(animVehicleId || vehicles[0]?.vehicleId);
    }
  }, [activeTab, animVehicleId, vehicles.length]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer || activeTab !== 'animation') return;

    layer.clearLayers();
    animMarkerRef.current = null;
    if (routePoints.length === 0) return;

    const coords: [number, number][] = routePoints.map((p) => [p.lat, p.lon]);
    L.polyline(coords, { color: '#f97316', weight: 5, opacity: 0.9 }).addTo(layer);

    const startPt = routePoints[0];
    const endPt = routePoints[routePoints.length - 1];

    L.circleMarker([startPt.lat, startPt.lon], {
      radius: 7,
      fillColor: '#16a34a',
      color: '#fff',
      weight: 2,
      fillOpacity: 1,
    })
      .bindPopup(`<b>Başlangıç</b><br/>${new Date(startPt.ts).toLocaleString('tr-TR')}`)
      .addTo(layer);

    L.circleMarker([endPt.lat, endPt.lon], {
      radius: 7,
      fillColor: '#dc2626',
      color: '#fff',
      weight: 2,
      fillOpacity: 1,
    })
      .bindPopup(`<b>Bitiş</b><br/>${new Date(endPt.ts).toLocaleString('tr-TR')}`)
      .addTo(layer);

    const activeVeh = vehicles.find((v) => v.vehicleId === animVehicleId);
    const cur = routePoints[frameIndex] || startPt;
    const marker = L.marker([cur.lat, cur.lon], {
      icon: createVehicleMarkerIcon(activeVeh?.plate || 'Araç', cur.speed > 5 ? 'Hareket Halinde' : 'Rölantide', cur.speed, true),
      zIndexOffset: 1000,
    }).addTo(layer);
    animMarkerRef.current = marker;

    map.fitBounds(coords, { padding: [45, 45] });
  }, [routePoints, activeTab]);

  useEffect(() => {
    const marker = animMarkerRef.current;
    if (!marker || routePoints.length === 0 || activeTab !== 'animation') return;
    const pt = routePoints[frameIndex];
    if (!pt) return;
    const activeVeh = vehicles.find((v) => v.vehicleId === animVehicleId);
    marker.setLatLng([pt.lat, pt.lon]);
    marker.setIcon(
      createVehicleMarkerIcon(
        activeVeh?.plate || 'Araç',
        pt.speed > 5 ? 'Hareket Halinde' : 'Rölantide',
        pt.speed,
        true
      )
    );
  }, [frameIndex, activeTab]);

  useEffect(() => {
    if (!isPlaying || routePoints.length <= 1) return;
    const intervalMs = Math.max(80, Math.round(600 / playSpeed));
    const id = setInterval(() => {
      setFrameIndex((prev) => {
        if (prev >= routePoints.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(id);
  }, [isPlaying, playSpeed, routePoints.length]);

  const handleFitAll = () => {
    setSelectedVehicleId('');
    const validBounds = visibleVehicles
      .filter((v) => v.lat !== null && v.lon !== null)
      .map((v) => [v.lat!, v.lon!] as [number, number]);
    if (mapRef.current && validBounds.length > 0) {
      mapRef.current.fitBounds(validBounds, { padding: [40, 40], maxZoom: 13 });
    }
  };

  const focusVehicle = (v: LiveVehicle) => {
    if (uncheckedIds[v.vehicleId]) {
      setUncheckedIds((prev) => {
        const next = { ...prev };
        delete next[v.vehicleId];
        return next;
      });
    }
    setActiveTab('live');
    setSelectedVehicleId(v.vehicleId);
    if (v.lat !== null && v.lon !== null && mapRef.current) {
      mapRef.current.flyTo([v.lat, v.lon], 15, { duration: 0.45 });
    }
  };

  const toggleGroupCheck = (groupVehicles: LiveVehicle[]) => {
    const allChecked = groupVehicles.every((v) => !uncheckedIds[v.vehicleId]);
    setUncheckedIds((prev) => {
      const next = { ...prev };
      groupVehicles.forEach((v) => {
        if (allChecked) next[v.vehicleId] = true;
        else delete next[v.vehicleId];
      });
      return next;
    });
  };

  const toggleVehicleCheck = (vId: string) => {
    setUncheckedIds((prev) => {
      const next = { ...prev };
      if (next[vId]) delete next[vId];
      else next[vId] = true;
      return next;
    });
  };

  const handleGroupChange = async (vehicleId: string, group: string) => {
    await api.put(`/tracking/groups/vehicle/${vehicleId}`, { group });
    await fetchLive(true);
  };

  const handleRenameGroup = async (oldName: string) => {
    const nextName = groupRenameDraft.trim();
    if (!nextName || nextName === oldName) {
      setEditingGroupName(null);
      return;
    }
    try {
      await api.put('/tracking/groups/rename', { from: oldName, to: nextName });
      setEditingGroupName(null);
      await fetchLive(true);
    } catch (err) {
      console.error('Grup adı değiştirilemedi:', err);
    }
  };

  const allGroupNames = useMemo(() => {
    const set = new Set<string>();
    vehicles.forEach((v) => set.add(v.tag || 'Genel Grup'));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [vehicles]);

  const selectedVehicle = vehicles.find((v) => v.vehicleId === selectedVehicleId);
  const currentFrame = routePoints[frameIndex];

  return (
    <div className="flex flex-col gap-2 flex-1 min-h-0">
      {/* Slim Trio-Style Top Workspace Bar */}
      <div className={`bg-card border border-border rounded-2xl px-1.5 sm:px-2.5 py-1.5 shadow-sm flex justify-between gap-2 shrink-0 ${activeTab === 'animation' ? 'flex-col lg:flex-row lg:items-center' : 'flex-row items-center flex-nowrap'}`}>
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center gap-0.5 sm:gap-1 p-0.5 bg-accent/60 rounded-xl border border-border shrink-0">
            <button
              onClick={() => setActiveTab('live')}
              className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all flex items-center gap-1 sm:gap-1.5 whitespace-nowrap ${
                activeTab === 'live' ? 'bg-background shadow-sm text-foreground' : 'text-foreground/60 hover:text-foreground'
              }`}
            >
              <MapPin className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${activeTab === 'live' ? 'text-primary' : ''}`} />
              Canlı Harita
            </button>
            <button
              onClick={() => setActiveTab('animation')}
              className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all flex items-center gap-1 sm:gap-1.5 whitespace-nowrap ${
                activeTab === 'animation' ? 'bg-background shadow-sm text-foreground' : 'text-foreground/60 hover:text-foreground'
              }`}
            >
              <Play className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${activeTab === 'animation' ? 'text-orange-500' : ''}`} />
              Animasyon
            </button>
          </div>

          {activeTab === 'live' && (
            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-bold">
              <span className="px-2 py-1 rounded-lg bg-green-500/10 text-green-600 border border-green-500/20">
                Aktif: {stats.moving}
              </span>
              <span className="px-2 py-1 rounded-lg bg-orange-500/10 text-orange-600 border border-orange-500/20">
                Rölanti: {stats.idle}
              </span>
              <span className="px-2 py-1 rounded-lg bg-red-500/10 text-red-600 border border-red-500/20">
                Park: {stats.parked}
              </span>
              {stats.offline > 0 && (
                <span className="px-2 py-1 rounded-lg bg-accent text-foreground/60 border border-border">
                  Sinyal Yok: {stats.offline}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Animation Controls Inline When Active */}
        {activeTab === 'animation' && (
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 flex-1 lg:justify-end w-full lg:w-auto">
            <div className="w-full sm:w-56">
              <Select
                value={animVehicleId}
                onChange={(e) => setAnimVehicleId(e.target.value)}
                options={vehicles.map((v) => ({ label: `${v.plate} (${v.brand})`, value: v.vehicleId }))}
                className="py-1.5 text-xs"
              />
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="flex-1 sm:w-36">
                <Select
                  value={rangePreset}
                  onChange={(e) => setRangePreset(e.target.value as any)}
                  options={[
                    { label: 'Son 2 Saat', value: '2h' },
                    { label: 'Son 6 Saat', value: '6h' },
                    { label: 'Bugün', value: 'today' },
                    { label: 'Özel Tarih', value: 'custom' },
                  ]}
                  className="py-1.5 text-xs"
                />
              </div>
              <button
                onClick={() => loadRoute()}
                disabled={isLoadingRoute}
                className="px-3 py-2 sm:py-1.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs flex items-center justify-center gap-1.5 hover:opacity-90 shrink-0 whitespace-nowrap"
              >
                <Activity className="w-3.5 h-3.5" />
                {isLoadingRoute ? 'Yükleniyor...' : 'Rotayı Getir'}
              </button>
            </div>
            {rangePreset === 'custom' && (
              <div className="grid grid-cols-1 sm:flex items-center gap-2 w-full sm:w-auto">
                <div className="w-full sm:w-44">
                  <Input type="datetime-local" value={sinceInput} onChange={(e) => setSinceInput(e.target.value)} className="py-1 text-xs" />
                </div>
                <div className="w-full sm:w-44">
                  <Input type="datetime-local" value={untilInput} onChange={(e) => setUntilInput(e.target.value)} className="py-1 text-xs" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Drawer Panel Toggles */}
        {activeTab === 'live' && (
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setIsLeftOpen((prev) => {
                  const next = !prev;
                  if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
                    setIsRightOpen(false);
                  }
                  return next;
                })
              }
              className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold flex items-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors ${
                isLeftOpen ? 'bg-primary/10 text-primary border-primary/25' : 'bg-accent border-border text-foreground/75'
              }`}
            >
              <Car className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>Araçlar ({stats.total})</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setIsRightOpen((prev) => {
                  const next = !prev;
                  if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
                    setIsLeftOpen(false);
                  }
                  return next;
                })
              }
              className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold flex items-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors ${
                isRightOpen ? 'bg-primary/10 text-primary border-primary/25' : 'bg-accent border-border text-foreground/75'
              }`}
            >
              <Bell className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>Akış</span>
            </button>
          </div>
        )}
      </div>

      {/* 3-Column Workspace (Trio GPS Layout in Our Theme) */}
      <div className="flex-1 min-h-0 flex gap-2.5 relative">
        {/* Left Grouped Fleet Tree Panel */}
        {activeTab === 'live' && isLeftOpen && (
          <aside className="w-72 max-w-[85vw] lg:w-56 xl:w-60 shrink-0 bg-card border border-border rounded-2xl shadow-xl lg:shadow-sm flex flex-col overflow-hidden z-[450] absolute lg:static inset-y-0 left-0">
            <div className="p-2 border-b border-border flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-foreground/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cihaz Ara..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-accent/50 border border-border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsLeftOpen(false)}
                className="lg:hidden p-1.5 rounded-lg bg-accent text-foreground/70"
                aria-label="Listeyi Kapat"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-1.5 space-y-2">
              {groupedTree.map(([groupName, groupVehicles]) => {
                const isGroupCollapsed = Boolean(collapsedGroups[groupName]);
                const allChecked = groupVehicles.every((v) => !uncheckedIds[v.vehicleId]);
                const isRenaming = editingGroupName === groupName;
                return (
                  <div key={groupName} className="rounded-xl overflow-hidden">
                    <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-accent/70 border border-border/70 hover:border-primary/30 transition-colors">
                      <button
                        type="button"
                        onClick={() => setCollapsedGroups((prev) => ({ ...prev, [groupName]: !isGroupCollapsed }))}
                        className="text-primary/80 hover:text-primary shrink-0"
                        aria-label="Grubu Aç/Kapat"
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isGroupCollapsed ? '-rotate-90' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleGroupCheck(groupVehicles)}
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                          allChecked ? 'bg-primary border-primary text-primary-foreground' : 'border-border bg-background'
                        }`}
                      >
                        {allChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>
                      {isRenaming ? (
                        <div className="flex items-center gap-1 flex-1 min-w-0">
                          <input
                            autoFocus
                            value={groupRenameDraft}
                            onChange={(e) => setGroupRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRenameGroup(groupName);
                              if (e.key === 'Escape') setEditingGroupName(null);
                            }}
                            className="w-full px-1.5 py-0.5 text-[11px] font-bold bg-background border border-primary rounded-md focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameGroup(groupName)}
                            className="p-0.5 rounded bg-primary text-primary-foreground shrink-0"
                            title="Kaydet"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <Tag className="w-3 h-3 text-primary shrink-0" />
                          <span
                            onClick={() => setCollapsedGroups((prev) => ({ ...prev, [groupName]: !isGroupCollapsed }))}
                            className="text-[10.5px] font-black uppercase tracking-wide text-primary truncate cursor-pointer flex-1"
                            title={groupName}
                          >
                            {groupName}
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroupName(groupName);
                                setGroupRenameDraft(groupName);
                              }}
                              className="p-0.5 rounded text-foreground/45 hover:text-primary hover:bg-background/60 shrink-0"
                              title="Grup adını değiştir"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-primary/15 text-primary shrink-0">
                            {groupVehicles.length}
                          </span>
                        </>
                      )}
                    </div>

                    {!isGroupCollapsed && (
                      <div className="ml-2.5 pl-2 pr-0.5 mt-1 border-l-2 border-primary/20 space-y-0.5">
                        {groupVehicles.map((v) => {
                          const checked = !uncheckedIds[v.vehicleId];
                          const isSelected = v.vehicleId === selectedVehicleId;
                          const color = getStateColor(v.motionState);
                          return (
                            <div
                              key={v.vehicleId}
                              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg cursor-pointer transition-colors ${
                                isSelected ? 'bg-primary/15 border border-primary/25' : 'hover:bg-accent/50'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleVehicleCheck(v.vehicleId);
                                }}
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                  checked ? 'bg-primary border-primary text-primary-foreground' : 'border-border bg-background'
                                }`}
                              >
                                {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => focusVehicle(v)}
                                className="flex-1 min-w-0 flex items-center justify-between gap-1.5 text-left"
                              >
                                <span className={`text-xs font-bold truncate ${isSelected ? 'text-primary' : 'text-foreground'}`}>
                                  {v.plate}
                                </span>
                                <span className="flex items-center gap-1 shrink-0" title={v.motionState}>
                                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                                  {v.motionState === 'Sinyal Yok' ? (
                                    <WifiOff className="w-3.5 h-3.5 text-foreground/40" />
                                  ) : (
                                    <Car className="w-3.5 h-3.5" style={{ color }} />
                                  )}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {groupedTree.length === 0 && (
                <p className="text-xs font-bold text-foreground/45 text-center py-6">Eşleşen araç yok</p>
              )}
            </div>

            {/* Bottom Summary Bar matching Trio GPS footer */}
            <div className="px-2.5 py-2 border-t border-border bg-accent/20 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsLeftOpen(false)}
                className="p-1 rounded-lg hover:bg-accent text-foreground/70"
                title="Paneli Gizle"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <Car className="w-4 h-4 text-foreground/60 shrink-0" />
              <div className="flex-1 h-2 bg-accent rounded-full overflow-hidden flex">
                {stats.total > 0 && (
                  <>
                    <div className="bg-green-500 h-full" style={{ width: `${(stats.moving / stats.total) * 100}%` }} />
                    <div className="bg-orange-500 h-full" style={{ width: `${(stats.idle / stats.total) * 100}%` }} />
                    <div className="bg-red-500 h-full" style={{ width: `${(stats.parked / stats.total) * 100}%` }} />
                    <div className="bg-slate-400 h-full" style={{ width: `${(stats.offline / stats.total) * 100}%` }} />
                  </>
                )}
              </div>
              <span className="text-[10px] font-black text-foreground/60">{visibleVehicles.length}/{stats.total}</span>
            </div>
          </aside>
        )}

        {/* Center Full-Height High-Resolution Map */}
        <div
          className={
            isMapFullscreen
              ? 'fixed inset-0 z-[9999] bg-card flex flex-col overflow-hidden'
              : 'flex-1 min-w-0 relative bg-card rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col'
          }
        >
          <div className="flex-1 min-h-0 relative w-full">
            <div ref={mapContainerRef} className="w-full h-full z-0" />

            {/* Top-Left Map Controls Stack (+ / - / Fit / Refresh) */}
            <div className={`absolute top-3 left-3 z-[400] flex-col bg-card/95 backdrop-blur-md border border-border rounded-xl shadow-lg overflow-hidden ${activeTab === 'live' && isLeftOpen ? 'hidden lg:flex' : 'flex'}`}>
              <button
                type="button"
                onClick={() => mapRef.current?.zoomIn()}
                className="p-2 hover:bg-accent transition-colors border-b border-border text-foreground/80"
                title="Yakınlaştır"
                aria-label="Yakınlaştır"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => mapRef.current?.zoomOut()}
                className="p-2 hover:bg-accent transition-colors border-b border-border text-foreground/80"
                title="Uzaklaştır"
                aria-label="Uzaklaştır"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleFitAll}
                className="p-2 hover:bg-accent transition-colors border-b border-border text-foreground/80"
                title="Tüm Araçları Sığdır"
                aria-label="Tüm Araçları Sığdır"
              >
                <LocateFixed className="w-4 h-4" />
              </button>
              {activeTab === 'live' && (
                <button
                  type="button"
                  onClick={() => fetchLive(true)}
                  className="p-2 hover:bg-accent transition-colors text-foreground/80"
                  title="Konumları Yenile"
                  aria-label="Konumları Yenile"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-primary' : ''}`} />
                </button>
              )}
            </div>

            {/* Top-Right On-Map Switcher: Harita / Uydu + Tam Ekran */}
            <div className={`absolute top-3 right-3 z-[400] items-center gap-1.5 ${activeTab === 'live' && (isLeftOpen || isRightOpen) ? 'hidden lg:flex' : 'flex'}`}>
              <div className="flex items-center p-1 bg-card/95 backdrop-blur-md rounded-xl border border-border shadow-lg">
                <button
                  type="button"
                  onClick={() => setMapType('standard')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                    mapType === 'standard' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-foreground/70 hover:text-foreground'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Harita
                </button>
                <button
                  type="button"
                  onClick={() => setMapType('satellite')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                    mapType === 'satellite' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-foreground/70 hover:text-foreground'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Uydu
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsMapFullscreen((p) => !p)}
                className={`p-2 rounded-xl border shadow-lg backdrop-blur-md transition-colors ${
                  isMapFullscreen
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card/95 text-foreground/80 border-border hover:text-foreground'
                }`}
                title={isMapFullscreen ? 'Tam Ekrandan Çık (ESC)' : 'Haritayı Tam Ekran Yap'}
                aria-label={isMapFullscreen ? 'Tam Ekrandan Çık' : 'Haritayı Tam Ekran Yap'}
              >
                {isMapFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>

            {/* Bottom-Right Sleek Cluster Toggle Switch */}
            {activeTab === 'live' && (
              <button
                type="button"
                onClick={() => setClusterEnabled((prev) => !prev)}
                className={`absolute bottom-3 right-3 z-[400] bg-card/95 backdrop-blur-md border border-border rounded-xl px-2.5 py-1.5 shadow-lg items-center gap-2 hover:bg-card transition-all active:scale-95 ${isLeftOpen || isRightOpen ? 'hidden lg:flex' : 'flex'}`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-primary shrink-0">
                  <circle cx="9" cy="10" r="5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="2" />
                  <circle cx="16" cy="15" r="4.5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2" />
                </svg>
                <span className="text-xs font-bold text-foreground whitespace-nowrap">Gruplandır</span>
                <span
                  className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                    clusterEnabled ? 'bg-primary justify-end' : 'bg-foreground/20 justify-start'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm block" />
                </span>
              </button>
            )}

            {/* Floating Trio-Style Selected Vehicle Info Card */}
            {activeTab === 'live' && selectedVehicle && (
              <div className="absolute inset-2 sm:inset-auto sm:top-14 2xl:top-3 sm:bottom-3 sm:left-14 sm:w-[340px] sm:max-w-[calc(100%-11.5rem)] z-[420] flex flex-col pointer-events-auto">
                <VehicleInfoCard
                  vehicle={selectedVehicle}
                  groups={allGroupNames}
                  canEditGroup={isAdmin}
                  onClose={() => setSelectedVehicleId('')}
                  onGroupChange={handleGroupChange}
                  onAnimate={(vId, dayIso) => {
                    const start = new Date(dayIso);
                    start.setHours(0, 0, 0, 0);
                    const endMs = Math.min(start.getTime() + 24 * 3600 * 1000 - 1000, Date.now());
                    const sinceIso = start.toISOString();
                    const untilIso = new Date(Math.max(endMs, start.getTime() + 60000)).toISOString();
                    setAnimVehicleId(vId);
                    setRangePreset('custom');
                    setSinceInput(new Date(start.getTime() - start.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
                    setUntilInput(new Date(Math.max(endMs, start.getTime() + 60000) - start.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
                    setActiveTab('animation');
                    loadRoute(vId, sinceIso, untilIso);
                  }}
                />
              </div>
            )}
          </div>

          {/* Animation Player Dock */}
          {activeTab === 'animation' && (
            <div className="border-t border-border bg-card/95 backdrop-blur-md p-2.5 sm:p-3 flex flex-col gap-2 shrink-0 z-[400]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (frameIndex >= routePoints.length - 1) setFrameIndex(0);
                      setIsPlaying((prev) => !prev);
                    }}
                    disabled={routePoints.length === 0}
                    className="px-3.5 py-1.5 rounded-xl bg-orange-500 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {isPlaying ? 'Duraklat' : 'Oynat'}
                  </button>
                  <button
                    onClick={() => {
                      setIsPlaying(false);
                      setFrameIndex(0);
                    }}
                    className="p-1.5 rounded-xl bg-background border border-border hover:bg-accent"
                    title="Başa Sar"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  {routeSummary && (
                    <div className="hidden md:flex items-center gap-2 ml-2 text-xs font-bold text-foreground/70">
                      <span className="px-2 py-0.5 rounded-md bg-accent">{routeSummary.totalKm} km</span>
                      <span className="px-2 py-0.5 rounded-md bg-accent text-red-500">Maks {routeSummary.maxSpeed} km/s</span>
                      <span className="px-2 py-0.5 rounded-md bg-accent">{routeSummary.durationMinutes} dk</span>
                      <span className="px-2 py-0.5 rounded-md bg-accent">{routeSummary.stopCount} durak</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {[1, 2, 4, 8].map((spd) => (
                    <button
                      key={spd}
                      onClick={() => setPlaySpeed(spd)}
                      className={`px-2 py-1 rounded-lg text-xs font-black border ${
                        playSpeed === spd
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background border-border text-foreground/70 hover:bg-accent'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              {routePoints.length > 0 ? (
                <div className="space-y-1">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, routePoints.length - 1)}
                    value={frameIndex}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setFrameIndex(Number(e.target.value));
                    }}
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                  {currentFrame && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-foreground/70">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-primary" />
                        {new Date(currentFrame.ts).toLocaleString('tr-TR')}
                      </span>
                      <span className="flex items-center gap-1">
                        <Gauge className="w-3.5 h-3.5 text-orange-500" />
                        {currentFrame.speed} km/s • {currentFrame.ignitionOn ? 'Kontak Açık' : 'Kontak Kapalı'}
                      </span>
                      <span className="truncate max-w-full sm:max-w-md">{currentFrame.address}</span>
                    </div>
                  )}
                </div>
              ) : (
                !isLoadingRoute && (
                  <p className="text-xs font-semibold text-foreground/50">
                    Seçilen zaman aralığında sürüş kaydı bulunamadı. Farklı bir aralık seçebilirsiniz.
                  </p>
                )
              )}
            </div>
          )}
        </div>

        {/* Right Docked Live Activity & Alerts Stream */}
        {activeTab === 'live' && isRightOpen && (
          <aside className="w-72 max-w-[85vw] lg:w-56 xl:w-64 shrink-0 bg-card border border-border rounded-2xl shadow-xl lg:shadow-sm flex flex-col overflow-hidden z-[450] absolute lg:static inset-y-0 right-0">
            <div className="px-3 py-2.5 border-b border-border bg-accent/20 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <span className="text-xs font-black">Canlı Hareket Akışı</span>
              </div>
              <button
                type="button"
                onClick={() => setIsRightOpen(false)}
                className="p-1 rounded-lg hover:bg-accent text-foreground/60"
                title="Akışı Gizle"
                aria-label="Akışı Gizle"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {events.map((ev) => {
                const isAlert = ev.kind === 'alert';
                const badgeColor =
                  ev.kind === 'on'
                    ? 'border-green-500'
                    : ev.kind === 'idle'
                    ? 'border-orange-500'
                    : ev.kind === 'off'
                    ? 'border-red-500'
                    : ev.kind === 'recovered'
                    ? 'border-emerald-500'
                    : 'border-red-600';

                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      const found = vehicles.find((v) => v.plate === ev.plate || v.vehicleId === ev.vehicleId);
                      if (found) focusVehicle(found);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-start gap-2.5 ${
                      isAlert
                        ? 'bg-red-500/10 border-red-500/20 hover:bg-red-500/15'
                        : 'bg-accent/30 border-border/60 hover:bg-accent/60'
                    }`}
                  >
                    {isAlert ? (
                      <Bell className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    ) : (
                      <span className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 mt-1 ${badgeColor}`} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-black text-foreground truncate">{ev.plate}</span>
                        <span className="text-[10px] font-semibold text-foreground/45 whitespace-nowrap">
                          {formatEventTime(ev.ts)}
                        </span>
                      </div>
                      <p
                        className={`text-[11px] font-bold mt-0.5 ${
                          ev.kind === 'on'
                            ? 'text-green-600'
                            : ev.kind === 'idle'
                            ? 'text-orange-600'
                            : ev.kind === 'alert'
                            ? 'text-red-600'
                            : 'text-foreground/75'
                        }`}
                      >
                        {ev.title}
                      </p>
                      <p className="text-[10px] text-foreground/60 line-clamp-2 mt-0.5">{ev.detail}</p>
                    </div>
                  </button>
                );
              })}
              {events.length === 0 && (
                <p className="text-xs font-bold text-foreground/45 text-center py-8">Son hareket kaydı bulunmuyor.</p>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
