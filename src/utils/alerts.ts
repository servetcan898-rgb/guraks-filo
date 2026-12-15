import { isPassiveVehicle } from './vehicleStatus';

export interface FleetAlarm {
  id: string;
  plate: string;
  category: 'Muayene' | 'Sigorta' | 'Bakım' | 'Eksik Evrak' | 'Onay';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
}

export function computeFleetAlarms(vehicles: any[], approvals: any[] = []): FleetAlarm[] {
  const alarms: FleetAlarm[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const daysUntil = (dateStr?: string | null) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    return Math.ceil((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  };

  const passivePlates = new Set(vehicles.filter((v) => isPassiveVehicle(v)).map((v) => v.plate));

  vehicles.filter((v) => !isPassiveVehicle(v)).forEach((v) => {
    const inspDays = daysUntil(v.inspectionDate);
    if (inspDays === null) {
      alarms.push({
        id: `insp-miss-${v.id}`,
        plate: v.plate,
        category: 'Eksik Evrak',
        severity: 'warning',
        title: `${v.plate} - Muayene Tarihi Eksik`,
        detail: `${v.brand} için araç muayene tarihi girilmemiş.`,
      });
    } else if (inspDays <= 30) {
      alarms.push({
        id: `insp-soon-${v.id}`,
        plate: v.plate,
        category: 'Muayene',
        severity: inspDays <= 7 ? 'critical' : 'warning',
        title: `${v.plate} - Muayene ${inspDays <= 0 ? 'Süresi Doldu' : `${inspDays} Gün Kaldı`}`,
        detail: `Son geçerlilik: ${new Date(v.inspectionDate).toLocaleDateString('tr-TR')}`,
      });
    }

    const insDays = daysUntil(v.insuranceDate);
    if (insDays === null) {
      alarms.push({
        id: `ins-miss-${v.id}`,
        plate: v.plate,
        category: 'Eksik Evrak',
        severity: 'warning',
        title: `${v.plate} - Trafik Sigortası Eksik`,
        detail: `${v.brand} için trafik sigortası bitiş tarihi girilmemiş.`,
      });
    } else if (insDays <= 30) {
      alarms.push({
        id: `ins-soon-${v.id}`,
        plate: v.plate,
        category: 'Sigorta',
        severity: insDays <= 7 ? 'critical' : 'warning',
        title: `${v.plate} - Trafik Sigortası ${insDays <= 0 ? 'Süresi Doldu' : `${insDays} Gün Kaldı`}`,
        detail: `Bitiş tarihi: ${new Date(v.insuranceDate).toLocaleDateString('tr-TR')}`,
      });
    }

    const kaskoDays = daysUntil(v.kaskoDate);
    if (!v.kaskoDocUrl && kaskoDays === null) {
      alarms.push({
        id: `kasko-miss-${v.id}`,
        plate: v.plate,
        category: 'Eksik Evrak',
        severity: 'warning',
        title: `${v.plate} - Kasko Poliçesi Eksik`,
        detail: `${v.brand} için kasko poliçesi belgesi yüklenmemiş.`,
      });
    } else if (kaskoDays !== null && kaskoDays <= 30) {
      alarms.push({
        id: `kasko-soon-${v.id}`,
        plate: v.plate,
        category: 'Sigorta',
        severity: kaskoDays <= 7 ? 'critical' : 'warning',
        title: `${v.plate} - Kasko ${kaskoDays <= 0 ? 'Süresi Doldu' : `${kaskoDays} Gün Kaldı`}`,
        detail: `Bitiş tarihi: ${new Date(v.kaskoDate).toLocaleDateString('tr-TR')}`,
      });
    }

    const currentKm = Number(v.currentKm ?? v.km ?? 0);
    const nextMaintKm = Number(v.nextMaintenanceKm ?? 0);
    if (nextMaintKm > 0 && nextMaintKm - currentKm <= 1000) {
      const rem = nextMaintKm - currentKm;
      alarms.push({
        id: `maint-${v.id}`,
        plate: v.plate,
        category: 'Bakım',
        severity: rem <= 0 ? 'critical' : 'warning',
        title: `${v.plate} - Periyodik Bakım Yaklaşıyor`,
        detail: `Güncel: ${currentKm.toLocaleString('tr-TR')} KM / Bakım: ${nextMaintKm.toLocaleString('tr-TR')} KM (${rem > 0 ? `${rem} KM kaldı` : 'Bakım KM aşıldı'})`,
      });
    }
  });

  approvals
    .filter((a) => a.status === 'Onay Bekliyor' && !passivePlates.has(a.plate))
    .forEach((a) => {
      alarms.push({
        id: `app-${a.id}`,
        plate: a.plate,
        category: 'Onay',
        severity: 'info',
        title: `${a.plate} - ${a.type} Proforma Onayı Bekliyor`,
        detail: `Tahmini tutar: ₺${Number(a.amount || 0).toLocaleString('tr-TR')}`,
      });
    });

  const order = { critical: 0, warning: 1, info: 2 };
  return alarms.sort((a, b) => order[a.severity] - order[b.severity]);
}
