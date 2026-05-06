import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Staff, Team, Allocation, Project, AllocationStatus, BillableType, LeaveRequest, StaffHistory 
} from '../../types';
import { 
  ChevronLeft, ChevronRight, X, Trash2, BarChart3, 
  LayoutGrid, Plus
} from 'lucide-react';
import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, PointerSensor, useSensor, useSensors, pointerWithin } from '@dnd-kit/core';

import { 
  ROW_HEIGHT, getMonday, addDays, addMonths, formatDateKey, getWeekNumber, 
  isWorkingDay, getWorkingDaysCount, calculateStackingLayout 
} from './Timeline/utils';
import { AllocationBlock } from './Timeline/AllocationBlock';
import { LeaveBlock } from './Timeline/LeaveBlock';
import { GridCell } from './Timeline/GridCell';

type ViewMode = 'bookings' | 'capacity';
type Granularity = 'day' | 'week' | 'month';
type ColorMode = 'project' | 'status' | 'billable';

interface ResourceTimelineProps {
  staff: Staff[];
  teams: Team[];
  allocations: Allocation[];
  projects: Project[];
  leaves: LeaveRequest[];
  staffHistory: StaffHistory[];
  
  // If provided, the timeline acts in "Project Mode"
  filterProjectId?: string;
  readOnly?: boolean;
  
  onAllocationUpdate: (updated: Allocation) => Promise<void>;
  onAllocationAdd: (newAlloc: Allocation) => Promise<void>;
  onAllocationDelete: (id: string) => Promise<void>;
}

export const ResourceTimeline: React.FC<ResourceTimelineProps> = ({
  staff, teams, allocations, projects, leaves, staffHistory,
  filterProjectId, readOnly = false, onAllocationUpdate, onAllocationAdd, onAllocationDelete
}) => {
  // State
  const [viewMode, setViewMode] = useState<ViewMode>('bookings');
  const [granularity, setGranularity] = useState<Granularity>('week');
  const [viewStartDate, setViewStartDate] = useState(addDays(getMonday(new Date()), -28));
  const [colorMode, setColorMode] = useState<ColorMode>('project');
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(60);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScrollWidth = useRef<number>(0);
  const isAdjustingScroll = useRef<boolean>(false);
  const isResettingToToday = useRef<boolean>(false);
  
  // Sensors for better drag handling
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  // Modals
  const [editingAllocation, setEditingAllocation] = useState<Allocation | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  
  // Form State
  const [allocForm, setAllocForm] = useState({
    projectId: filterProjectId || '',
    staffId: '',
    startDate: formatDateKey(getMonday(new Date())),
    endDate: formatDateKey(addDays(new Date(), 7)),
    hours: 40,
    status: 'Confirmed' as AllocationStatus,
    billableType: 'Productive' as BillableType,
    notes: ''
  });

  // Filter out archived staff for new allocations
  const activeStaff = staff.filter(s => !s.archived);

  // Pre-fill form if needed
  useEffect(() => {
    if (filterProjectId) setAllocForm(prev => ({ ...prev, projectId: filterProjectId }));
    if (activeStaff.length > 0 && !allocForm.staffId) setAllocForm(prev => ({ ...prev, staffId: activeStaff[0].id }));
  }, [filterProjectId, staff]);

  // --- Dynamic Grid Generation ---
  const { periods, cellWidth } = useMemo(() => {
    const periods = [];
    let width = 140;

    if (granularity === 'day') {
      width = 130;
    } else if (granularity === 'month') {
      width = 200;
    }

    const current = new Date(viewStartDate);
    
    for (let i = 0; i < visibleCount; i++) {
       let start: Date, end: Date, label: string, subLabel: string;
       
       if (granularity === 'day') {
          start = new Date(current);
          end = new Date(current);
          end.setHours(23,59,59,999);
          label = start.toLocaleDateString(undefined, { weekday: 'short' });
          subLabel = start.getDate().toString();
          current.setDate(current.getDate() + 1);
       } else if (granularity === 'month') {
          start = new Date(current);
          end = new Date(current.getFullYear(), current.getMonth() + 1, 0, 23, 59, 59);
          label = start.toLocaleDateString(undefined, { month: 'long' });
          subLabel = start.getFullYear().toString();
          current.setMonth(current.getMonth() + 1);
       } else {
          start = new Date(current);
          end = addDays(start, 6);
          end.setHours(23,59,59,999);
          label = `Week ${getWeekNumber(start)}`;
          subLabel = start.toLocaleDateString(undefined, { month: 'short', day: 'numeric'});
          current.setDate(current.getDate() + 7);
       }
       periods.push({ start, end, label, subLabel, key: formatDateKey(start) });
    }
    return { periods, cellWidth: width };
  }, [viewStartDate, granularity, visibleCount]);

  const pxPerDay = useMemo(() => {
    const daysInPeriod = granularity === 'day' ? 1 : granularity === 'week' ? 7 : 30;
    return cellWidth / daysInPeriod;
  }, [cellWidth, granularity]);

  const activeAllocation = useMemo(() => 
    allocations.find(a => a.id === activeDragId),
    [allocations, activeDragId]
  );

  const timelineEnd = useMemo(() => {
    if (periods.length === 0) return new Date();
    return periods[periods.length - 1].end;
  }, [periods]);

  // --- Calculations ---

  const getStaffConfig = (staffId: string) => {
    const hist = staffHistory.filter(h => h.staffId === staffId)
      .sort((a,b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime());
    return hist[0] || { weeklyCapacity: 40, targetUtilization: 0.8 };
  };

  const calculateCapacity = (staffId: string, start: Date, end: Date) => {
    const member = staff.find(s => s.id === staffId);
    if (!member) return { bookedHours: 0, maxHours: 0, targetHours: 0, hasWorkingDays: false };

    const memberWorkingDays = Array.isArray(member.workingDays) ? member.workingDays : [1, 2, 3, 4, 5]; 
    const config = getStaffConfig(staffId);
    const workingDaysPerWeek = memberWorkingDays.length || 5; 
    const dailyStandardCapacity = config.weeklyCapacity / workingDaysPerWeek;

    let totalMaxHours = 0;
    let totalBookedHours = 0;
    let hasWorkingDays = false;

    const current = new Date(start);
    const safetyBreak = new Date(end);
    safetyBreak.setDate(safetyBreak.getDate() + 1);

    while (current <= end) {
      if (isWorkingDay(current, memberWorkingDays)) {
        hasWorkingDays = true;
        const isLeave = leaves.some(l => {
          if (l.staffId !== staffId || l.status === 'Rejected') return false;
          const lStart = new Date(l.startDate + 'T00:00:00');
          const lEnd = new Date(l.endDate + 'T00:00:00');
          lEnd.setHours(23,59,59,999);
          return current >= lStart && current <= lEnd;
        });

        const dayAvailability = isLeave ? 0 : dailyStandardCapacity;
        totalMaxHours += dayAvailability;

        allocations.filter(a => a.staffId === staffId).forEach(alloc => {
           const aStart = new Date(alloc.startDate + 'T00:00:00');
           const aEnd = new Date(alloc.endDate + 'T00:00:00');
           aEnd.setHours(23,59,59,999);
           if (current >= aStart && current <= aEnd) {
             const allocTotalWorkingDays = getWorkingDaysCount(aStart, aEnd, memberWorkingDays);
             if (allocTotalWorkingDays > 0) {
               totalBookedHours += (alloc.hours / allocTotalWorkingDays);
             }
           }
        });
      }
      current.setDate(current.getDate() + 1);
    }
    const targetHours = totalMaxHours * config.targetUtilization;
    return { bookedHours: totalBookedHours, maxHours: totalMaxHours, targetHours, hasWorkingDays };
  };

  const getCapacityColor = (booked: number, max: number, target: number, hasWorkingDays: boolean) => {
    if (!hasWorkingDays) return 'bg-gray-50 text-gray-300';
    if (max === 0) return booked > 0 ? 'bg-red-100 text-red-600 font-bold' : 'bg-gray-100 text-gray-400';
    if (booked > max) return 'bg-red-100 text-red-700 font-bold'; 
    if (booked > target) return 'bg-amber-100 text-amber-700 font-medium'; 
    return 'bg-emerald-50 text-emerald-700'; 
  };

  const staffLayouts = useMemo(() => {
    if (viewMode === 'capacity') return {};
    const layouts: Record<string, { layout: Map<string, number>, maxStack: number }> = {};
    staff.forEach(s => {
      const relevantAllocations = filterProjectId 
        ? allocations.filter(a => a.projectId === filterProjectId && a.staffId === s.id)
        : allocations.filter(a => a.staffId === s.id);

      const staffAllocs = relevantAllocations.map(a => ({
        type: 'allocation' as const,
        id: a.id,
        start: new Date(a.startDate + 'T00:00:00').getTime(),
        end: new Date(a.endDate + 'T00:00:00').getTime(),
        data: a
      }));
      
      const staffLeaves = leaves.filter(l => l.staffId === s.id).map(l => ({
        type: 'leave' as const,
        id: l.id,
        start: new Date(l.startDate + 'T00:00:00').getTime(),
        end: new Date(l.endDate + 'T00:00:00').getTime(),
        data: l
      }));

      const items = [...staffAllocs, ...staffLeaves];
      const layout = calculateStackingLayout(items);
      const maxStack = Math.max(0, ...Array.from(layout.values()));
      layouts[s.id] = { layout, maxStack };
    });
    return layouts;
  }, [allocations, leaves, staff, viewMode, filterProjectId]);

  // --- Handlers ---

  const handleDragStart = (event: DragStartEvent) => setActiveDragId(event.active.id as string);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over, delta } = event;
    setActiveDragId(null);
    
    if (over && active.id !== over.id) {
      const draggedAllocId = active.id as string;
      const [targetStaffId] = (over.id as string).split('|');
      const originalAlloc = allocations.find(a => a.id === draggedAllocId);
      if (!originalAlloc) return;

      // Use the snapped delta directly for horizontal movement
      const daysMoved = Math.round(delta.x / pxPerDay);
      
      const oldStart = new Date(originalAlloc.startDate + 'T00:00:00');
      const newStart = addDays(oldStart, daysMoved);
      
      const oldEnd = new Date(originalAlloc.endDate + 'T00:00:00');
      const newEnd = addDays(oldEnd, daysMoved);

      await onAllocationUpdate({ 
          ...originalAlloc, 
          staffId: targetStaffId, 
          startDate: formatDateKey(newStart),
          endDate: formatDateKey(newEnd)
      });
    }
  };

  const todayMarkerPos = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const start = periods[0]?.start;
    if (!start) return null;
    
    // For month view, we need to find the specific month cell and then offset within it
    if (granularity === 'month') {
      const monthIndex = periods.findIndex(p => 
        now.getFullYear() === p.start.getFullYear() && 
        now.getMonth() === p.start.getMonth()
      );
      if (monthIndex === -1) return null;
      
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const dayOffset = (now.getDate() - 1) / daysInMonth;
      return (monthIndex + dayOffset) * cellWidth;
    }

    const diffMs = now.getTime() - start.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return diffDays * pxPerDay;
  }, [periods, pxPerDay, granularity, cellWidth]);

  const handleResizeEnd = async (allocId: string, startDiff: number, endDiff: number) => {
    const alloc = allocations.find(a => a.id === allocId);
    if (!alloc) return;
    
    const startDate = new Date(alloc.startDate + 'T00:00:00');
    const endDate = new Date(alloc.endDate + 'T00:00:00');
    
    startDate.setDate(startDate.getDate() + startDiff);
    endDate.setDate(endDate.getDate() + endDiff);
    
    if (endDate < startDate) return;
    
    await onAllocationUpdate({ 
      ...alloc, 
      startDate: formatDateKey(startDate),
      endDate: formatDateKey(endDate) 
    });
  };

  const handleToday = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let start: Date;
    let count: number;

    if (granularity === 'day') {
      start = addDays(today, -28);
      count = 56;
    } else if (granularity === 'month') {
      start = addMonths(today, -3);
      count = 12;
    } else {
      // Week
      start = addDays(getMonday(today), -28);
      count = 12; // 4 before, 1 current, 7 after
    }

    start.setHours(0, 0, 0, 0);
    setViewStartDate(start);
    setVisibleCount(count);
    isResettingToToday.current = true;
  };

  // Reset view when granularity changes
  useEffect(() => {
    handleToday();
  }, [granularity]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (isAdjustingScroll.current) return;
    
    const { scrollLeft, scrollWidth, clientWidth } = e.currentTarget;
    
    // Load more to the right
    if (scrollLeft + clientWidth > scrollWidth - 600) {
      setVisibleCount(prev => prev + 10);
    }
    
    // Load more to the left
    if (scrollLeft < 200) {
      isAdjustingScroll.current = true;
      lastScrollWidth.current = scrollWidth;
      
      const loadCount = 10;
      let newStartDate: Date;
      
      if (granularity === 'day') {
        newStartDate = addDays(viewStartDate, -loadCount);
      } else if (granularity === 'month') {
        newStartDate = addMonths(viewStartDate, -loadCount);
      } else {
        newStartDate = addDays(viewStartDate, -(loadCount * 7));
      }
      
      setViewStartDate(newStartDate);
      setVisibleCount(prev => prev + loadCount);
    }
  };

  // Adjust scroll position after prepending periods or resetting to today
  useEffect(() => {
    if (scrollRef.current && periods.length > 0) {
      if (isResettingToToday.current) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const start = periods[0]?.start;
        let todayX: number;
        
        if (granularity === 'month') {
           const monthIndex = periods.findIndex(p => 
              today.getFullYear() === p.start.getFullYear() && 
              today.getMonth() === p.start.getMonth()
           );
           if (monthIndex !== -1) {
             todayX = monthIndex * cellWidth;
             const scrollPos = todayX - (scrollRef.current.clientWidth / 2) + 128 + (cellWidth / 2);
             scrollRef.current.scrollLeft = Math.max(0, scrollPos);
           }
        } else {
           const diffDays = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
           todayX = diffDays * pxPerDay;
           const scrollPos = todayX - (scrollRef.current.clientWidth / 2) + 128;
           scrollRef.current.scrollLeft = Math.max(0, scrollPos);
        }
        isResettingToToday.current = false;
      } else if (isAdjustingScroll.current) {
        const newScrollWidth = scrollRef.current.scrollWidth;
        const widthDiff = newScrollWidth - lastScrollWidth.current;
        scrollRef.current.scrollLeft += widthDiff;
        isAdjustingScroll.current = false;
      }
    }
  }, [periods, granularity, cellWidth, pxPerDay]);

  const handleSaveNewAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;
    setProcessing(true);
    
    try {
      const newAlloc: Allocation = {
        id: `alloc_${Date.now()}`,
        ...allocForm,
        hours: Number(allocForm.hours)
      };
      await onAllocationAdd(newAlloc);
      setIsAddModalOpen(false);
      setAllocForm(prev => ({ ...prev, notes: '' }));
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteAllocationClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editingAllocation) return;
    
    if (window.confirm('Are you sure you want to delete this booking?')) {
      try {
        await onAllocationDelete(editingAllocation.id);
        setEditingAllocation(null);
      } catch (error) {
        console.error("Failed to delete allocation", error);
        alert("Failed to delete allocation");
      }
    }
  };

  const staffByTeam = useMemo(() => {
    const map = new Map<string, Staff[]>();
    teams.forEach(t => map.set(t.id, []));
    staff.forEach(s => {
      if (map.has(s.teamId)) {
        map.get(s.teamId)?.push(s);
      }
    });
    return map;
  }, [staff, teams]);

  const rowPositions = useMemo(() => {
    let currentY = 0;
    const positions: { staffId: string, y: number, height: number }[] = [];
    
    teams.forEach(team => {
      const teamStaff = staffByTeam.get(team.id) || [];
      if (teamStaff.length === 0) return;
      
      // Team header height (corresponds to sticky left-0 w-64 px-4 py-1.5)
      currentY += 28; 
      
      teamStaff.forEach(member => {
        const { maxStack } = staffLayouts[member.id] || { maxStack: 0 };
        let rowHeight = ROW_HEIGHT;
        if (viewMode === 'bookings') {
           rowHeight = Math.max(ROW_HEIGHT + 10, (maxStack + 1) * ROW_HEIGHT + 12);
        }
        positions.push({ staffId: member.id, y: currentY, height: rowHeight });
        currentY += rowHeight;
      });
    });
    return positions;
  }, [teams, staffByTeam, staffLayouts, viewMode]);

  const snapModifier = useMemo(() => {
    return ({ transform, active }: { transform: any, active: any }) => {
      const x = Math.round(transform.x / pxPerDay) * pxPerDay;
      let y = transform.y;
      
      if (active && active.data.current?.type === 'allocation' && viewMode === 'bookings' && rowPositions.length > 0) {
        const allocation = active.data.current.allocation;
        if (allocation && allocation.staffId) {
          const startRow = rowPositions.find(p => p.staffId === allocation.staffId);
          
          if (startRow) {
            const currentCenterY = startRow.y + transform.y + (startRow.height / 2);
            let closestRow = startRow;
            let minDiff = Infinity;
            
            rowPositions.forEach(row => {
              const rowCenterY = row.y + (row.height / 2);
              const diff = Math.abs(rowCenterY - currentCenterY);
              if (diff < minDiff) {
                minDiff = diff;
                closestRow = row;
              }
            });
            
            y = closestRow.y - startRow.y;
          }
        }
      }
      
      return { ...transform, x, y };
    };
  }, [pxPerDay, rowPositions, viewMode]);

  return (
    <div className="flex flex-col h-full bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden font-sans">
      {/* Controls Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center px-4 py-3 border-b border-gray-200 gap-3 bg-white">
        <div className="flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-2 w-full lg:w-auto">
            <div className="bg-gray-100 p-1 rounded-lg flex w-full sm:w-auto overflow-x-auto overflow-y-hidden no-scrollbar">
               <button onClick={() => setViewMode('bookings')} className={`flex-1 sm:flex-none justify-center px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1 transition-all whitespace-nowrap ${viewMode === 'bookings' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
                 <LayoutGrid className="w-3 h-3" /> Bookings
               </button>
               <button onClick={() => setViewMode('capacity')} className={`flex-1 sm:flex-none justify-center px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1 transition-all whitespace-nowrap ${viewMode === 'capacity' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>
                 <BarChart3 className="w-3 h-3" /> Capacity
               </button>
            </div>

            <div className="bg-gray-100 p-1 rounded-lg flex w-full sm:w-auto overflow-x-auto overflow-y-hidden no-scrollbar">
               <button onClick={() => { setGranularity('day'); setViewStartDate(new Date()); }} className={`flex-1 sm:flex-none justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${granularity === 'day' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>Day</button>
               <button onClick={() => { setGranularity('week'); setViewStartDate(getMonday(new Date())); }} className={`flex-1 sm:flex-none justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${granularity === 'week' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>Week</button>
               <button onClick={() => { setGranularity('month'); setViewStartDate(new Date(new Date().getFullYear(), 0, 1)); }} className={`flex-1 sm:flex-none justify-center px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${granularity === 'month' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}>Month</button>
            </div>
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto justify-end">
            <button 
              onClick={handleToday}
              className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50 shadow-sm transition-colors"
            >
              Today
            </button>

            {!readOnly && (
              <button 
                onClick={() => setIsAddModalOpen(true)}
                className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-blue-700 flex items-center shadow-sm transition-colors"
              >
                <Plus className="w-3 h-3 mr-1" /> Add
              </button>
            )}
        </div>
      </div>
      
      {!filterProjectId && viewMode === 'bookings' && (
        <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 flex gap-2 overflow-x-auto overflow-y-hidden no-scrollbar">
            <button onClick={() => setColorMode('project')} className={`px-2 py-0.5 text-[10px] rounded border transition-all ${colorMode === 'project' ? 'bg-white border-gray-300 shadow-sm font-medium' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>By Project</button>
            <button onClick={() => setColorMode('status')} className={`px-2 py-0.5 text-[10px] rounded border transition-all ${colorMode === 'status' ? 'bg-white border-gray-300 shadow-sm font-medium' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>By Status</button>
            <button onClick={() => setColorMode('billable')} className={`px-2 py-0.5 text-[10px] rounded border transition-all ${colorMode === 'billable' ? 'bg-white border-gray-300 shadow-sm font-medium' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>By Billable Type</button>
        </div>
      )}

      <DndContext 
        sensors={sensors} 
        onDragStart={handleDragStart} 
        onDragEnd={handleDragEnd} 
        modifiers={[snapModifier]}
        collisionDetection={pointerWithin}
      >
        <div 
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-auto relative bg-white custom-scrollbar"
        >
          
          <div className="flex sticky top-0 z-30 bg-gray-50 border-b border-gray-200 min-w-max">
            <div className="sticky left-0 w-64 bg-gray-50 border-r border-gray-200 p-3 font-semibold text-[10px] text-gray-400 uppercase tracking-widest z-40 flex items-center shadow-[1px_0_3px_rgba(0,0,0,0.05)]">
              Staff Member
            </div>
            {periods.map((period, periodIndex) => (
               <div key={period.key} style={{ minWidth: cellWidth, width: cellWidth }} className="p-2 text-center border-r border-gray-200/60 relative">
                 <div className="text-xs font-bold text-gray-900">{period.label}</div>
                 <div className="text-[10px] text-gray-500 font-medium">{period.subLabel}</div>
                 
                 {/* Today Marker Indicator in Header */}
                 {todayMarkerPos !== null && (
                   (() => {
                     const now = new Date();
                     now.setHours(0, 0, 0, 0);
                     const isTodayInPeriod = now >= period.start && now <= period.end;
                     
                     if (isTodayInPeriod) {
                       const markerOffset = todayMarkerPos - (periodIndex * cellWidth);
                       return (
                         <div 
                           className="absolute bottom-0 w-2.5 h-2.5 bg-red-500 rotate-45 translate-y-1/2 -translate-x-1/2 z-40 shadow-sm"
                           style={{ left: markerOffset }}
                         />
                       );
                     }
                     return null;
                   })()
                 )}
               </div>
            ))}
          </div>

          <div className="min-w-max pb-20 relative">
            {/* Today Marker Line */}
            {todayMarkerPos !== null && (
              <div 
                className="absolute top-0 bottom-0 w-px bg-red-500/40 z-10 pointer-events-none"
                style={{ left: todayMarkerPos + 256 }}
              />
            )}

            {teams.map(team => {
              const teamStaff = staffByTeam.get(team.id) || [];
              if (teamStaff.length === 0) return null;
              
              return (
                <div key={team.id}>
                  <div className="bg-slate-50/80 backdrop-blur-sm border-b border-slate-100 z-20">
                    <div className="sticky left-0 w-64 px-4 py-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-widest shadow-[1px_0_3px_rgba(0,0,0,0.05)]">
                      {team.name}
                    </div>
                  </div>

                  {teamStaff.map(member => {
                      const { layout, maxStack } = staffLayouts[member.id] || { layout: new Map(), maxStack: 0 };
                      let rowHeight = ROW_HEIGHT;
                      if (viewMode === 'bookings') {
                         rowHeight = Math.max(ROW_HEIGHT + 10, (maxStack + 1) * ROW_HEIGHT + 12);
                      }

                      return (
                        <div key={member.id} className={`flex border-b border-gray-100 group transition-colors ${member.archived ? 'opacity-60 bg-gray-50' : ''}`}>
                          <div 
                            className="sticky left-0 w-64 bg-white border-r border-gray-200 p-3 flex items-center z-20 group-hover:bg-gray-50 transition-colors shadow-[1px_0_3px_rgba(0,0,0,0.05)]"
                            style={{ height: rowHeight }}
                          >
                             <div className="flex items-center gap-3 w-full">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold border shrink-0 ${member.archived ? 'bg-gray-200 text-gray-500 border-gray-300' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                                    {member.fullName.split(' ').map(n => n[0]).join('').toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <div className="text-sm font-semibold text-gray-900 truncate">
                                      {member.fullName}
                                      {member.archived && <span className="ml-1 text-[10px] text-gray-400 font-normal">(Arch)</span>}
                                    </div>
                                    <div className="text-[10px] text-gray-400 truncate uppercase tracking-tight">{member.jobTitle}</div>
                                </div>
                             </div>
                          </div>

                          {periods.map((period, periodIndex) => {
                            if (viewMode === 'capacity') {
                               const { bookedHours, maxHours, targetHours, hasWorkingDays } = calculateCapacity(member.id, period.start, period.end);
                               const colorClass = getCapacityColor(bookedHours, maxHours, targetHours, hasWorkingDays);
                               const percent = maxHours > 0 ? Math.round((bookedHours / maxHours) * 100) : 0;
                               return (
                                 <div 
                                    key={period.key}
                                    style={{ width: cellWidth }} 
                                    className={`border-r border-white p-1 flex flex-col items-center justify-center text-xs font-medium transition-all hover:brightness-95 ${colorClass}`}
                                    title={`Booked: ${Math.round(bookedHours)}h / Max: ${Math.round(maxHours)}h`}
                                 >
                                    {!hasWorkingDays ? (
                                        <span className="text-gray-300">-</span>
                                    ) : (
                                        <>
                                            <span className="leading-tight">{Math.round(bookedHours)} <span className="opacity-60 text-[10px]">/ {Math.round(maxHours)}</span></span>
                                            {maxHours > 0 && <span className="text-[10px] opacity-80">({percent}%)</span>}
                                        </>
                                    )}
                                 </div>
                               );
                            }

                            const relevantAllocs = allocations.filter(a => {
                                if (a.staffId !== member.id) return false;
                                if (filterProjectId && a.projectId !== filterProjectId) return false;

                                const aStart = new Date(a.startDate + 'T00:00:00');
                                const aEnd = new Date(a.endDate + 'T00:00:00');
                                aEnd.setHours(23, 59, 59, 999);
                                const pStart = new Date(period.start);
                                pStart.setHours(0,0,0,0);
                                const pEnd = new Date(period.end);
                                pEnd.setHours(23,59,59,999);

                                if (aEnd < pStart || aStart > pEnd) return false;
                                const startsInPeriod = aStart >= pStart && aStart <= pEnd;
                                const isLeftClipped = periodIndex === 0 && aStart < pStart;

                                return startsInPeriod || isLeftClipped;
                            });

                            const cellLeaves = leaves.filter(l => {
                                const lStart = new Date(l.startDate + 'T00:00:00');
                                const lEnd = new Date(l.endDate + 'T00:00:00');
                                const pStart = new Date(period.start);
                                pStart.setHours(0,0,0,0);
                                const pEnd = new Date(period.end);
                                pEnd.setHours(23,59,59,999);

                                if (l.staffId !== member.id) return false;
                                if (lEnd < pStart || lStart > pEnd) return false;
                                
                                const startsInPeriod = lStart >= pStart && lStart <= pEnd;
                                const isLeftClipped = periodIndex === 0 && lStart < pStart;
                                return startsInPeriod || isLeftClipped;
                            });

                            return (
                              <GridCell 
                                key={period.key} 
                                id={`${member.id}|${period.key}`}
                                width={cellWidth}
                                minHeight={rowHeight}
                                granularity={granularity}
                              >
                                {relevantAllocs.map(alloc => (
                                  <AllocationBlock 
                                    key={alloc.id} 
                                    id={alloc.id} 
                                    allocation={alloc}
                                    stackIndex={layout.get(alloc.id) || 0}
                                    project={projects.find(p => p.id === alloc.projectId)}
                                    colorMode={filterProjectId ? 'status' : colorMode} 
                                    cellWidth={cellWidth}
                                    daysInPeriod={granularity === 'day' ? 1 : granularity === 'week' ? 7 : 30}
                                    periodStart={period.start}
                                    timelineEnd={timelineEnd}
                                    onClick={setEditingAllocation}
                                    onResizeEnd={handleResizeEnd}
                                    readOnly={readOnly}
                                  />
                                ))}
                                {cellLeaves.map(leave => (
                                   <LeaveBlock 
                                      key={leave.id}
                                      leave={leave}
                                      stackIndex={layout.get(leave.id) || 0}
                                      cellWidth={cellWidth}
                                      daysInPeriod={granularity === 'day' ? 1 : granularity === 'week' ? 7 : 30}
                                      periodStart={period.start}
                                   />
                                ))}
                              </GridCell>
                            );
                          })}
                        </div>
                      );
                  })}
                </div>
              )
            })}
          </div>
        </div>
        {viewMode === 'bookings' && (
            <DragOverlay dropAnimation={null} modifiers={[snapModifier]}>
            {activeAllocation ? (
                <AllocationBlock 
                  id={activeAllocation.id} 
                  allocation={activeAllocation}
                  stackIndex={0}
                  project={projects.find(p => p.id === activeAllocation.projectId)}
                  colorMode={filterProjectId ? 'status' : colorMode} 
                  cellWidth={cellWidth}
                  daysInPeriod={granularity === 'day' ? 1 : granularity === 'week' ? 7 : 30}
                  periodStart={new Date(activeAllocation.startDate + 'T00:00:00')} 
                  timelineEnd={timelineEnd}
                  onClick={() => {}}
                  onResizeEnd={() => {}}
                  isOverlay
                />
            ) : null}
            </DragOverlay>
        )}
      </DndContext>

      {/* Edit Modal */}
      {editingAllocation && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="text-lg font-bold text-gray-900">Edit Booking</h3>
                  <button onClick={() => setEditingAllocation(null)} className="p-1 hover:bg-gray-100 rounded-full transition-colors"><X className="w-5 h-5 text-gray-400" /></button>
              </div>
              
              <div className="space-y-5">
                 <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Staff Member</label>
                    <select 
                        className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                        value={editingAllocation.staffId}
                        onChange={e => setEditingAllocation({...editingAllocation, staffId: e.target.value})}
                    >
                        {staff.filter(s => !s.archived || s.id === editingAllocation.staffId).map(s => (
                            <option key={s.id} value={s.id}>{s.fullName}</option>
                        ))}
                    </select>
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Start Date</label>
                        <input 
                            type="date" 
                            className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={editingAllocation.startDate}
                            onChange={e => setEditingAllocation({...editingAllocation, startDate: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">End Date</label>
                        <input 
                            type="date" 
                            className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={editingAllocation.endDate}
                            onChange={e => setEditingAllocation({...editingAllocation, endDate: e.target.value})}
                        />
                    </div>
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Total Hours</label>
                        <input 
                            type="number" 
                            className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={editingAllocation.hours}
                            onChange={e => setEditingAllocation({...editingAllocation, hours: Number(e.target.value)})}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Status</label>
                        <select 
                            className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={editingAllocation.status}
                            onChange={e => setEditingAllocation({...editingAllocation, status: e.target.value as AllocationStatus})}
                        >
                            <option value="Confirmed">Confirmed</option>
                            <option value="Provisional">Provisional</option>
                        </select>
                    </div>
                 </div>

                 <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Billable Type</label>
                    <select 
                        className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                        value={editingAllocation.billableType}
                        onChange={e => setEditingAllocation({...editingAllocation, billableType: e.target.value as BillableType})}
                    >
                        <option value="Productive">Productive (Billable)</option>
                        <option value="Investment">Investment (Non-Billable)</option>
                    </select>
                 </div>

                 <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Notes</label>
                    <textarea 
                        className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all h-20 resize-none"
                        value={editingAllocation.notes || ''}
                        onChange={e => setEditingAllocation({...editingAllocation, notes: e.target.value})}
                        placeholder="Add any notes about this booking..."
                    />
                 </div>

                 <div className="flex gap-3 pt-4 border-t border-gray-100">
                    <button 
                        onClick={handleDeleteAllocationClick}
                        className="p-3 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                        title="Delete Booking"
                    >
                        <Trash2 className="w-5 h-5" />
                    </button>
                    <div className="flex-1" />
                    <button 
                        onClick={() => setEditingAllocation(null)}
                        className="px-6 py-3 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={() => { onAllocationUpdate(editingAllocation); setEditingAllocation(null); }}
                        className="px-6 py-3 text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 rounded-xl shadow-lg shadow-blue-200 transition-all"
                    >
                        Save Changes
                    </button>
                 </div>
              </div>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="text-lg font-bold text-gray-900">New Booking</h3>
                  <button onClick={() => setIsAddModalOpen(false)} className="p-1 hover:bg-gray-100 rounded-full transition-colors"><X className="w-5 h-5 text-gray-400" /></button>
              </div>
              
              <form onSubmit={handleSaveNewAllocation} className="space-y-5">
                 <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Project</label>
                    <select 
                        className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                        value={allocForm.projectId}
                        onChange={e => setAllocForm({...allocForm, projectId: e.target.value})}
                        required
                    >
                        <option value="">Select a project...</option>
                        {projects.filter(p => p.status === 'Active').map(p => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                    </select>
                 </div>

                 <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Staff Member</label>
                    <select 
                        className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                        value={allocForm.staffId}
                        onChange={e => setAllocForm({...allocForm, staffId: e.target.value})}
                        required
                    >
                        <option value="">Select staff...</option>
                        {activeStaff.map(s => (
                            <option key={s.id} value={s.id}>{s.fullName}</option>
                        ))}
                    </select>
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Start Date</label>
                        <input 
                            type="date" 
                            className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={allocForm.startDate}
                            onChange={e => setAllocForm({...allocForm, startDate: e.target.value})}
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">End Date</label>
                        <input 
                            type="date" 
                            className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={allocForm.endDate}
                            onChange={e => setAllocForm({...allocForm, endDate: e.target.value})}
                            required
                        />
                    </div>
                 </div>

                 <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Total Hours</label>
                        <input 
                            type="number" 
                            className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={allocForm.hours}
                            onChange={e => setAllocForm({...allocForm, hours: Number(e.target.value)})}
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Status</label>
                        <select 
                            className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={allocForm.status}
                            onChange={e => setAllocForm({...allocForm, status: e.target.value as AllocationStatus})}
                        >
                            <option value="Confirmed">Confirmed</option>
                            <option value="Provisional">Provisional</option>
                        </select>
                    </div>
                 </div>

                 <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Billable Type</label>
                    <select 
                        className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                        value={allocForm.billableType}
                        onChange={e => setAllocForm({...allocForm, billableType: e.target.value as BillableType})}
                    >
                        <option value="Productive">Productive (Billable)</option>
                        <option value="Investment">Investment (Non-Billable)</option>
                    </select>
                 </div>

                 <div className="flex gap-3 pt-4 border-t border-gray-100">
                    <div className="flex-1" />
                    <button 
                        type="button"
                        onClick={() => setIsAddModalOpen(false)}
                        className="px-6 py-3 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
                    >
                        Cancel
                    </button>
                    <button 
                        type="submit"
                        disabled={processing}
                        className="px-6 py-3 text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 rounded-xl shadow-lg shadow-blue-200 transition-all disabled:opacity-50"
                    >
                        {processing ? 'Creating...' : 'Create Booking'}
                    </button>
                 </div>
              </form>
          </div>
        </div>
      )}
    </div>
  );
};
