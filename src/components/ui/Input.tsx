import React from 'react';
import { Search } from 'lucide-react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: boolean;
}

export const Input = ({ icon, className = '', ...props }: InputProps) => {
  return (
    <div className="relative group w-full">
      {icon && (
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-foreground/40 group-focus-within:text-primary transition-colors">
          <Search className="w-5 h-5" />
        </div>
      )}
      <input
        className={`w-full bg-background border-2 border-border rounded-xl px-4 py-3 text-sm font-semibold outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10 placeholder:text-foreground/30 ${icon ? 'pl-11' : ''} ${className}`}
        {...props}
      />
    </div>
  );
};
