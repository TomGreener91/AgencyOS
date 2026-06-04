import React from 'react';
import { LucideIcon } from 'lucide-react';

export interface IconPillProps {
  icon: LucideIcon;
  color?: 'blue' | 'green' | 'red' | 'amber' | 'purple' | 'gray' | 'indigo' | 'cyan' | 'emerald';
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const colorMap = {
  blue: { bg: 'bg-blue-50', text: 'text-blue-600' },
  green: { bg: 'bg-green-50', text: 'text-green-600' },
  red: { bg: 'bg-red-50', text: 'text-red-600' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-600' },
  purple: { bg: 'bg-purple-50', text: 'text-purple-600' },
  gray: { bg: 'bg-gray-50', text: 'text-gray-600' },
  indigo: { bg: 'bg-indigo-50', text: 'text-indigo-600' },
  cyan: { bg: 'bg-cyan-50', text: 'text-cyan-600' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600' }
};

const sizeMap = {
  sm: { outer: 'h-8 w-12', icon: 'w-4 h-4' },
  md: { outer: 'h-10 w-16', icon: 'w-5 h-5' },
  lg: { outer: 'h-12 w-20', icon: 'w-6 h-6' }
};

export const IconPill: React.FC<IconPillProps> = ({ 
  icon: Icon, 
  color = 'blue', 
  className = '',
  size = 'md'
}) => {
  const colorStyles = colorMap[color] || colorMap.blue;
  const sizeStyles = sizeMap[size];

  return (
    <div className={`inline-flex items-center rounded-full ${sizeStyles.outer} ${colorStyles.bg} ${className}`}>
      <Icon className={`${sizeStyles.icon} ml-[15%] ${colorStyles.text}`} />
    </div>
  );
};
