import React from 'react';
import { ChevronDown } from 'lucide-react';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options: { label: string; value: string | number }[];
}

export const Select = ({ options, className = '', ...props }: SelectProps) => {
  return (
    <div className="relative group min-w-0 sm:min-w-[130px]">
      <select
        className={`w-full bg-background border-2 border-border rounded-xl pl-3 sm:pl-4 pr-8 sm:pr-10 py-2.5 text-xs sm:text-sm font-bold appearance-none outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10 cursor-pointer hover:bg-accent/50 ${className}`}
        {...props}
      >
        {options.map((opt, i) => (
          <option key={i} value={opt.value} className="bg-card text-foreground font-semibold">
            {opt.label}
          </option>
        ))}
      </select>
      <div className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 pointer-events-none text-foreground/50 group-hover:text-foreground transition-colors">
        <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />
      </div>
    </div>
  );
};
