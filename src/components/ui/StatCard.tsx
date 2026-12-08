import React from 'react';
import { motion } from 'framer-motion';


interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ElementType;
  trend?: { value: number; isPositive: boolean };
  delay?: number;
}

export const StatCard = ({ title, value, icon: Icon, trend, delay = 0 }: StatCardProps) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
      className="bg-card p-6 rounded-3xl border border-border shadow-sm flex flex-col relative overflow-hidden group hover:shadow-md transition-shadow"
    >
      <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
        <Icon className="w-24 h-24 text-primary" />
      </div>
      
      <div className="flex items-center gap-4 mb-4 relative z-10">
        <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center">
          <Icon className="w-6 h-6 text-primary" />
        </div>
        <h3 className="text-foreground/70 font-semibold">{title}</h3>
      </div>
      
      <div className="flex items-baseline gap-3 relative z-10">
        <h2 className="text-3xl font-black text-foreground tracking-tight">{value}</h2>
        {trend && (
          <span className={`text-sm font-bold px-2.5 py-1 rounded-xl ${trend.isPositive ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
            {trend.isPositive ? '+' : '-'}{Math.abs(trend.value)}%
          </span>
        )}
      </div>
    </motion.div>
  );
};
