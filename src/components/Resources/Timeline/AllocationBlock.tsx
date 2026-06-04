import React, { useState, useRef } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { Allocation, Project } from '../../../types';
import { GripVertical } from 'lucide-react';
import { ROW_HEIGHT, getAllocationColor } from './utils';

interface AllocationBlockProps {
  id: string;
  allocation: Allocation;
  project?: Project;
  stackIndex: number;
  colorMode: 'project' | 'status' | 'billable';
  cellWidth: number;
  daysInPeriod: number;
  periodStart: Date;
  timelineEnd: Date;
  onClick: (alloc: Allocation) => void;
  onResizeEnd: (allocId: string, startDiff: number, endDiff: number) => Promise<void>;
  isOverlay?: boolean;
  readOnly?: boolean;
}

export const AllocationBlock: React.FC<AllocationBlockProps> = ({ 
  id, allocation, project, stackIndex, colorMode, cellWidth, daysInPeriod, periodStart, timelineEnd, onClick, onResizeEnd, isOverlay, readOnly = false
}) => {
  // Only use draggable if not an overlay and not readonly
  const draggable = useDraggable({ 
    id,
    data: {
      type: 'allocation',
      allocation
    },
    disabled: isOverlay || readOnly
  });
  
  const { attributes, listeners, setNodeRef, transform, isDragging } = draggable;
  
  const startDate = new Date(allocation.startDate + 'T00:00:00');
  const endDate = new Date(allocation.endDate + 'T00:00:00');
  
  // Calculate relative geometry
  const periodStartMs = periodStart.getTime();
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();
  const msPerDay = 1000 * 60 * 60 * 24;
  const pxPerDay = cellWidth / daysInPeriod;

  // Offset: How far from the left of the cell does this block start?
  const relativeStartMs = Math.max(startMs, periodStartMs);
  const startOffsetDays = (relativeStartMs - periodStartMs) / msPerDay;
  const leftPx = Math.floor(startOffsetDays * pxPerDay) + 2;

  // Width: From effective start to end
  const durationMs = endMs - relativeStartMs;
  const durationDays = Math.ceil(durationMs / msPerDay) + 1;
  const widthPx = Math.max(durationDays * pxPerDay - 4, 10);

  // Resizing state
  const [resizing, setResizing] = useState<'start' | 'end' | null>(null);
  const [tempWidth, setTempWidth] = useState<number | null>(null);
  const [tempLeft, setTempLeft] = useState<number | null>(null);
  const resizeStartX = useRef<number>(0);
  const initialWidth = useRef<number>(0);
  const initialLeft = useRef<number>(0);

  const isResizingRef = useRef(false);

  const handleResizeStart = (e: React.MouseEvent, type: 'start' | 'end') => {
    e.stopPropagation();
    e.preventDefault();
    isResizingRef.current = true;
    setResizing(type);
    resizeStartX.current = e.clientX;
    initialWidth.current = widthPx;
    initialLeft.current = leftPx;
    
    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - resizeStartX.current;
      const daysMoved = Math.round(delta / pxPerDay);
      const snappedDelta = daysMoved * pxPerDay;
      
      if (type === 'end') {
        setTempWidth(Math.max(pxPerDay, initialWidth.current + snappedDelta));
      } else {
        const newLeft = initialLeft.current + snappedDelta;
        const newWidth = initialWidth.current - snappedDelta;
        if (newWidth >= pxPerDay) {
          setTempLeft(newLeft);
          setTempWidth(newWidth);
        }
      }
    };

    const handleMouseUp = async (upEvent: MouseEvent) => {
      const delta = upEvent.clientX - resizeStartX.current;
      const daysDiff = Math.round(delta / pxPerDay);

      if (daysDiff !== 0) {
        try {
          await onResizeEnd(allocation.id, type === 'start' ? daysDiff : 0, type === 'end' ? daysDiff : 0);
        } catch (error) {
          console.error("Failed to update allocation on resize", error);
        }
      }

      setResizing(null);
      setTempWidth(null);
      setTempLeft(null);
      
      // Small delay to prevent the click event from firing
      setTimeout(() => {
        isResizingRef.current = false;
      }, 50);
      
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const { className: colorClasses, style: colorStyle } = getAllocationColor(allocation, project, colorMode);

  const currentWidth = tempWidth ?? widthPx;
  const currentLeft = tempLeft ?? leftPx;

  const style: React.CSSProperties = {
    width: `${currentWidth}px`,
    height: `${ROW_HEIGHT - 8}px`,
    position: isOverlay ? 'relative' : 'absolute',
    top: isOverlay ? '0' : `${stackIndex * ROW_HEIGHT + 4}px`,
    left: isOverlay ? '0' : `${currentLeft}px`,
    zIndex: isDragging ? 999 : 10,
    transform: transform && !isOverlay ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isOverlay ? 0.7 : 1,
    visibility: !isOverlay && isDragging ? 'hidden' : 'visible',
    cursor: isOverlay ? 'grabbing' : (resizing ? (resizing === 'start' ? 'w-resize' : 'e-resize') : 'default'),
    ...colorStyle 
  };

  const isLeftClipped = !isOverlay && startMs < periodStartMs;
  const isRightClipped = !isOverlay && endMs > timelineEnd.getTime();
  
  const clipClass = `
    ${isLeftClipped ? 'rounded-l-none border-l-0' : 'rounded-l-lg'} 
    ${isRightClipped ? 'rounded-r-none border-r-0' : 'rounded-r-lg'}
  `;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`
        border flex flex-col justify-center px-2 text-xs group transition-shadow duration-200
        ${clipClass} ${colorClasses || ''} 
        ${isDragging ? 'shadow-xl ring-2 ring-blue-400 ring-offset-1' : 'hover:shadow-md hover:brightness-105'} 
        ${allocation.status === 'Provisional' ? 'border-dashed border-2' : 'border-solid border-transparent'}
      `}
      onClick={(e) => { 
        if (isResizingRef.current || readOnly) return;
        e.stopPropagation(); 
        onClick(allocation); 
      }}
    >
      {/* Left Resize Handle */}
      {!isOverlay && !isDragging && !isLeftClipped && !readOnly && (
        <div 
          onMouseDown={(e) => handleResizeStart(e, 'start')}
          className="absolute left-0 top-0 bottom-0 w-3 cursor-w-resize hover:bg-black/30 flex items-center justify-center z-20 opacity-60 group-hover:opacity-100 transition-opacity"
        >
          <div className="w-1.5 h-4 bg-white/90 rounded-full shadow-sm" />
        </div>
      )}

      <div 
        {...listeners} 
        {...attributes} 
        className={`flex-1 flex flex-col justify-center ${readOnly ? '' : 'cursor-grab active:cursor-grabbing'} w-full overflow-hidden select-none`}
      >
        <div className="font-bold truncate text-[11px] leading-tight flex items-center">
            {isDragging && <GripVertical className="w-3 h-3 mr-1 shrink-0" />}
            <span className="truncate">{project?.name || 'Unknown Project'}</span>
        </div>
        <div className="flex items-center gap-1 opacity-90 truncate text-[10px] mt-0.5">
          <span className="font-medium">{allocation.hours}h</span>
          {allocation.status === 'Provisional' && <span className="text-[9px] uppercase tracking-wider opacity-75">(Prov)</span>}
        </div>
      </div>

      {/* Right Resize Handle */}
      {!isOverlay && !isDragging && !isRightClipped && !readOnly && (
        <div 
          onMouseDown={(e) => handleResizeStart(e, 'end')}
          className="absolute right-0 top-0 bottom-0 w-3 cursor-e-resize hover:bg-black/30 flex items-center justify-center z-20 opacity-60 group-hover:opacity-100 transition-opacity"
        >
          <div className="w-1.5 h-4 bg-white/90 rounded-full shadow-sm" />
        </div>
      )}
    </div>
  );
};
