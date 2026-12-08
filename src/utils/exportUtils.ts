export const exportToExcel = (filename: string, headers: string[], data: any[][]) => {
  const BOM = '\uFEFF';
  const csvContent = [
    headers.join(';'),
    ...data.map(row => row.map(cell => {
      if (cell === null || cell === undefined) return '';
      // Escape quotes and wrap in quotes if contains delimiter or newline
      const stringCell = String(cell).replace(/"/g, '""');
      if (stringCell.includes(';') || stringCell.includes('\n') || stringCell.includes('"')) {
        return `"${stringCell}"`;
      }
      return stringCell;
    }).join(';'))
  ].join('\n');

  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
