import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Download, Filter } from 'lucide-react';
import { Input } from './Input';
import { motion, AnimatePresence } from 'framer-motion';

export interface Column<T> {
  header: string;
  accessorKey: keyof T | string;
  cell?: (item: T) => React.ReactNode;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  searchable?: boolean;
  exportable?: boolean;
  title?: string;
}

export function DataTable<T>({ data, columns, searchable = true, exportable = true, title }: DataTableProps<T>) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: keyof T | string; direction: 'asc' | 'desc' } | null>(null);

  const sortedData = React.useMemo(() => {
    let sortableItems = [...data];
    if (sortConfig !== null) {
      sortableItems.sort((a: any, b: any) => {
        if (a[sortConfig.key] < b[sortConfig.key]) {
          return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (a[sortConfig.key] > b[sortConfig.key]) {
          return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [data, sortConfig]);

  const filteredData = React.useMemo(() => {
    return sortedData.filter(item => {
      if (!searchTerm) return true;
      return Object.values(item as any).some(val => 
        String(val).toLowerCase().includes(searchTerm.toLowerCase())
      );
    });
  }, [sortedData, searchTerm]);

  const requestSort = (key: keyof T | string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  return (
    <div className="flex flex-col w-full bg-card border border-border rounded-3xl shadow-sm overflow-hidden">
      <div className="p-4 sm:p-6 border-b border-border flex flex-col gap-4">
        {title && <h3 className="text-lg sm:text-xl font-bold">{title}</h3>}
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          {searchable && (
            <div className="w-full sm:w-80">
              <Input 
                icon 
                placeholder="Tabloda ara..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          )}
          
          <div className="flex items-center gap-2 sm:gap-3 ml-auto w-full sm:w-auto justify-end">
            <button className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold border-2 border-border rounded-xl hover:bg-accent transition-colors">
              <Filter className="w-4 h-4" />
              Filtrele
            </button>
            {exportable && (
              <button className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold bg-primary text-primary-foreground rounded-xl shadow-lg shadow-primary/20 hover:opacity-90 transition-all active:scale-95">
                <Download className="w-4 h-4" />
                Dışa Aktar
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-accent/40 text-foreground/70 uppercase font-extrabold text-xs">
            <tr>
              {columns.map((col, i) => (
                <th 
                  key={i} 
                  className="px-6 py-5 cursor-pointer hover:bg-accent/60 transition-colors select-none"
                  onClick={() => requestSort(col.accessorKey)}
                >
                  <div className="flex items-center gap-2">
                    {col.header}
                    {sortConfig?.key === col.accessorKey && (
                      <span className="text-primary">
                        {sortConfig.direction === 'asc' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            <AnimatePresence>
              {filteredData.length > 0 ? (
                filteredData.map((row, rowIndex) => (
                  <motion.tr 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    key={rowIndex} 
                    className="hover:bg-accent/30 transition-colors group"
                  >
                    {columns.map((col, colIndex) => (
                      <td key={colIndex} className="px-6 py-4 font-semibold text-foreground/80 group-hover:text-foreground transition-colors">
                        {col.cell ? col.cell(row) : (row as any)[col.accessorKey]}
                      </td>
                    ))}
                  </motion.tr>
                ))
              ) : (
                <tr>
                  <td colSpan={columns.length} className="px-6 py-16 text-center text-foreground/50 font-semibold text-base">
                    Arama kriterlerinize uygun sonuç bulunamadı.
                  </td>
                </tr>
              )}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
      
      {/* Footer / Pagination Placeholder */}
      <div className="p-3 sm:p-4 border-t border-border bg-accent/20 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-foreground/60">
        <p>Toplam {filteredData.length} kayıt listeleniyor.</p>
        <div className="flex items-center gap-2">
           <button className="px-3 py-1.5 rounded-lg border border-border hover:bg-accent disabled:opacity-50" disabled>Önceki</button>
           <button className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground">1</button>
           <button className="px-3 py-1.5 rounded-lg border border-border hover:bg-accent disabled:opacity-50" disabled>Sonraki</button>
        </div>
      </div>
    </div>
  );
}
