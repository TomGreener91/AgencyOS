import React from 'react';
import { Card } from './Card';
import { LucideIcon } from 'lucide-react';
import { IconPill } from './IconPill';

export type StatCardVariant = 'compact' | 'standard' | 'horizontal';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
  color?: 'blue' | 'green' | 'red' | 'amber' | 'purple' | 'gray' | 'indigo' | 'cyan' | 'emerald';
  variant?: StatCardVariant;
  className?: string;
}

const colorMap = {
  blue: { border: 'border-l-blue-500', bg: 'bg-blue-50', text: 'text-blue-600' },
  green: { border: 'border-l-green-500', bg: 'bg-green-50', text: 'text-green-600' },
  red: { border: 'border-l-red-500', bg: 'bg-red-50', text: 'text-red-600' },
  amber: { border: 'border-l-amber-500', bg: 'bg-amber-50', text: 'text-amber-600' },
  purple: { border: 'border-l-purple-500', bg: 'bg-purple-50', text: 'text-purple-600' },
  gray: { border: 'border-l-gray-500', bg: 'bg-gray-50', text: 'text-gray-600' },
  indigo: { border: 'border-l-indigo-500', bg: 'bg-indigo-50', text: 'text-indigo-600' },
  cyan: { border: 'border-l-cyan-500', bg: 'bg-cyan-50', text: 'text-cyan-600' },
  emerald: { border: 'border-l-emerald-500', bg: 'bg-emerald-50', text: 'text-emerald-600' }
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  color = 'blue',
  variant = 'compact',
  className = ''
}) => {
  const styles = colorMap[color] || colorMap.blue;

  if (variant === 'standard') {
    return (
      <Card noPadding className={`p-5 lg:p-6 flex flex-col justify-center border-l-4 ${styles.border} ${className}`}>
        {Icon && (
          <div className="mb-4">
            <IconPill icon={Icon} color={color} />
          </div>
        )}
        <div className="text-sm font-medium text-gray-500 mb-1 truncate">{title}</div>
        <div className="text-2xl lg:text-3xl font-black text-gray-900 tracking-tight truncate">{value}</div>
        {subtitle && (
          <div className="text-xs text-gray-400 mt-2 font-medium truncate">{subtitle}</div>
        )}
      </Card>
    );
  }

  if (variant === 'horizontal') {
    return (
      <Card noPadding className={`flex items-center p-4 border-l-4 ${styles.border} ${className}`}>
        {Icon && (
          <div className={`p-3 ${styles.bg} rounded-full mr-4`}>
            <Icon className={`w-6 h-6 ${styles.text}`} />
          </div>
        )}
        <div className="flex-1 min-w-0">
            <div className="text-2xl font-bold text-gray-900 truncate">{value}</div>
            <div className="text-xs text-gray-500 font-bold uppercase truncate">{title}</div>
            {subtitle && <div className="text-xs text-gray-400 truncate mt-0.5">{subtitle}</div>}
        </div>
      </Card>
    );
  }

  // compact (default)
  return (
    <Card noPadding className={`p-4 flex flex-col justify-center border-l-4 ${styles.border} ${className}`}>
      <div className="text-gray-500 text-[10px] sm:text-xs font-bold uppercase tracking-wide mb-1 truncate">
        {title}
      </div>
      <div className="text-xl sm:text-2xl font-bold text-gray-900 leading-none truncate">
        {value}
      </div>
      {subtitle && (
        <div className="text-[10px] sm:text-xs text-gray-400 mt-1 truncate">{subtitle}</div>
      )}
    </Card>
  );
};
