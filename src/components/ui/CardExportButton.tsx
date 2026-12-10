import React, { useState, useRef, useEffect } from 'react';
import { Download, FileText, Table } from 'lucide-react';

interface CardExportButtonProps {
  title: string;
  onExportExcel: () => void;
  onExportPDF: () => void;
}

export const CardExportButton: React.FC<CardExportButtonProps> = ({
  title,
  onExportExcel,
  onExportPDF,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <div className="relative shrink-0 print:hidden" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((p) => !p);
        }}
        title={`${title} — Dışa Aktar`}
        aria-label={`${title} Dışa Aktar`}
        className="p-1.5 rounded-lg bg-accent/60 hover:bg-accent border border-border/80 text-foreground/70 hover:text-foreground transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full mt-1.5 w-40 bg-card border border-border rounded-xl shadow-xl z-[70] overflow-hidden"
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setTimeout(() => onExportPDF(), 60);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-foreground/80 hover:text-foreground hover:bg-accent transition-colors border-b border-border"
          >
            <FileText className="w-3.5 h-3.5 text-red-500 shrink-0" /> PDF İndir
          </button>
          <button
            type="button"
            onClick={() => {
              onExportExcel();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-foreground/80 hover:text-foreground hover:bg-accent transition-colors"
          >
            <Table className="w-3.5 h-3.5 text-green-500 shrink-0" /> Excel İndir
          </button>
        </div>
      )}
    </div>
  );
};
