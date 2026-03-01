import React from 'react';
import { useDroppable } from '@dnd-kit/core';

interface GridCellProps {
  id: string;
  minHeight: number;
  width: number;
  granularity: 'day' | 'week' | 'month';
  children?: React.ReactNode;
}

export const GridCell: React.FC<GridCellProps> = ({ id, minHeight, width, granularity, children }) => {
  const { setNodeRef, isOver } = useDroppable({ 
    id,
    data: {
      type: 'grid-cell',
      id
    }
  });
  
  const subDivisions = granularity === 'week' ? 7 : granularity === 'month' ? 30 : 0;
  
  return (
    <div
      ref={setNodeRef}
      style={{ height: minHeight, minWidth: width, width: width }}
      className={`relative border-r border-gray-100 transition-colors duration-200 ${isOver ? 'bg-blue-50/50' : ''}`}
    >
      {/* Subtle day grid lines */}
      {subDivisions > 0 && (
        <div className="absolute inset-0 flex pointer-events-none">
          {Array.from({ length: subDivisions }).map((_, i) => (
            <div key={i} className="flex-1 border-r border-gray-50/50 last:border-r-0" />
          ))}
        </div>
      )}
      {children}
    </div>
  );
};
