export const PASSIVE_VEHICLE_STATUSES = ['Satıldı', 'İade Edildi', 'Pert'] as const;

export const VEHICLE_STATUS_OPTIONS = [
  'Zimmetli',
  'Boşta',
  'Serviste',
  'Satıldı',
  'İade Edildi',
  'Pert',
] as const;

export const PRESET_VEHICLE_TYPES = [
  'Otomobil',
  'Kamyonet',
  'Panelvan',
  'Minibüs',
  'Pick-up',
  'Kamyon',
  'SUV',
  'Motosiklet',
] as const;

export const isPassiveVehicle = (vehicle?: { status?: string | null } | null): boolean =>
  PASSIVE_VEHICLE_STATUSES.includes((vehicle?.status || '') as (typeof PASSIVE_VEHICLE_STATUSES)[number]);

export const getVehicleStatusBadgeVariant = (
  status?: string | null
): 'success' | 'info' | 'warning' | 'danger' | 'default' => {
  switch (status) {
    case 'Zimmetli':
      return 'success';
    case 'Boşta':
      return 'info';
    case 'Serviste':
      return 'warning';
    case 'Pert':
      return 'danger';
    case 'Satıldı':
    case 'İade Edildi':
    default:
      return 'default';
  }
};

export const comparePlates = (a?: string | null, b?: string | null): number =>
  String(a || '').localeCompare(String(b || ''), 'tr-TR', { sensitivity: 'base' });

export const matchesPlateSearch = (plate?: string | null, query?: string | null): boolean => {
  const normalizedQuery = String(query || '')
    .replace(/\s+/g, '')
    .toLocaleUpperCase('tr-TR');
  if (!normalizedQuery) return true;
  const normalizedPlate = String(plate || '')
    .replace(/\s+/g, '')
    .toLocaleUpperCase('tr-TR');
  return normalizedPlate.includes(normalizedQuery);
};
