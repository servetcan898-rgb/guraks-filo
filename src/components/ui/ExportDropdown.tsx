import React, { useState, useRef, useEffect } from 'react';
import { Download, FileText, Table } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ExportDropdownProps {
  onExportPDF: () => void;
  onExportExcel: () => void;
}

export const ExportDropdown: React.FC<ExportDropdownProps> = ({ onExportPDF, onExportExcel }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base rounded-xl bg-accent text-foreground font-bold hover:bg-accent/80 transition-all border border-border whitespace-nowrap"
      >
        <Download className="w-4 h-4 sm:w-5 sm:h-5" /> Dışa Aktar
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-48 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden"
          >
            <button 
              onClick={() => {
                onExportPDF();
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-foreground/80 hover:text-foreground hover:bg-accent transition-colors border-b border-border"
            >
              <FileText className="w-4 h-4 text-red-500" /> PDF Olarak İndir
            </button>
            <button 
              onClick={() => {
                onExportExcel();
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-foreground/80 hover:text-foreground hover:bg-accent transition-colors"
            >
              <Table className="w-4 h-4 text-green-500" /> Excel Olarak İndir
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
