export interface FleetAlarm {
  id: string;
  plate: string;
  category: 'Muayene' | 'Sigorta' | 'Bakım' | 'Eksik Evrak' | 'Onay';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  isDemo?: boolean;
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

  vehicles.forEach((v) => {
    const inspDays = daysUntil(v.inspectionDate);
    if (inspDays === null) {
      alarms.push({
        id: `insp-miss-${v.id}`,
        plate: v.plate,
        category: 'Eksik Evrak',
        severity: 'warning',
        title: `${v.plate} - Muayene Tarihi Eksik`,
        detail: `${v.brand} için araç muayene tarihi girilmemiş.`,
        isDemo: v.isDemo,
      });
    } else if (inspDays <= 30) {
      alarms.push({
        id: `insp-soon-${v.id}`,
        plate: v.plate,
        category: 'Muayene',
        severity: inspDays <= 7 ? 'critical' : 'warning',
        title: `${v.plate} - Muayene ${inspDays <= 0 ? 'Süresi Doldu' : `${inspDays} Gün Kaldı`}`,
        detail: `Son geçerlilik: ${new Date(v.inspectionDate).toLocaleDateString('tr-TR')}`,
        isDemo: v.isDemo,
      });
    }

    const insDays = daysUntil(v.insuranceDate);
    if (insDays === null) {
      alarms.push({
        id: `ins-miss-${v.id}`,
        plate: v.plate,
        category: 'Eksik Evrak',
        severity: 'warning',
        title: `${v.plate} - Sigorta / Poliçe Eksik`,
        detail: `${v.brand} için poliçe bitiş tarihi girilmemiş.`,
        isDemo: v.isDemo,
      });
    } else if (insDays <= 30) {
      alarms.push({
        id: `ins-soon-${v.id}`,
        plate: v.plate,
        category: 'Sigorta',
        severity: insDays <= 7 ? 'critical' : 'warning',
        title: `${v.plate} - Poliçe ${insDays <= 0 ? 'Süresi Doldu' : `${insDays} Gün Kaldı`}`,
        detail: `Bitiş tarihi: ${new Date(v.insuranceDate).toLocaleDateString('tr-TR')}`,
        isDemo: v.isDemo,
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
        isDemo: v.isDemo,
      });
    }
  });

  approvals
    .filter((a) => a.status === 'Onay Bekliyor')
    .forEach((a) => {
      alarms.push({
        id: `app-${a.id}`,
        plate: a.plate,
        category: 'Onay',
        severity: 'info',
        title: `${a.plate} - ${a.type} Proforma Onayı Bekliyor`,
        detail: `Tahmini tutar: ₺${Number(a.amount || 0).toLocaleString('tr-TR')}`,
        isDemo: a.isDemo,
      });
    });

  const order = { critical: 0, warning: 1, info: 2 };
  return alarms.sort((a, b) => order[a.severity] - order[b.severity]);
}
