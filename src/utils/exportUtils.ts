const formatExcelCell = (cell: unknown): string => {
  if (cell === null || cell === undefined) return '';

  let raw = '';
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell)) return '';
    raw = Number.isInteger(cell)
      ? String(cell)
      : String(Number(cell.toFixed(4))).replace('.', ',');
  } else if (cell instanceof Date) {
    raw = Number.isNaN(cell.getTime()) ? '' : cell.toLocaleString('tr-TR');
  } else {
    raw = String(cell).replace(/\r\n|\r|\n/g, ' ').trim();
  }

  const escaped = raw.replace(/"/g, '""');
  if (escaped.includes(';') || escaped.includes('"')) {
    return `"${escaped}"`;
  }
  return escaped;
};

export const exportToExcel = (filename: string, headers: string[], data: any[][]) => {
  const BOM = '\uFEFF';
  const csvContent = [
    headers.map((h) => formatExcelCell(h)).join(';'),
    ...data.map((row) => row.map((cell) => formatExcelCell(cell)).join(';')),
  ].join('\r\n');

  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const exportArchiveZip = async (apiClient: { get: (url: string, config?: any) => Promise<any> }) => {
  const res = await apiClient.get('/export/archive', { responseType: 'blob' });
  const blob = new Blob([res.data], { type: 'application/zip' });
  const today = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Guraks_Filo_Arsiv_${today}.zip`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
