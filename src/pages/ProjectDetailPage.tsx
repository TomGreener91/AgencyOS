
import React, { useEffect, useState, useMemo } from 'react';
import { PageLayout } from '../components/Shared/Layout/PageLayout';
import { dataService } from '../services/dataService';
import { Project, Client, Allocation, Staff, Quote, ProjectStatus, Team, LeaveRequest, StaffHistory, ProjectExpense, ProjectClosureType, QuoteTemplate, Permission } from '../types';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { QuoteBuilder } from '../components/Quotes/QuoteBuilder';
import { ResourceTimeline } from '../components/Resources/ResourceTimeline';
import { 
  ArrowLeft, Calendar, PoundSterling, Users, 
  CheckCircle2, Circle, FileText, Plus, Briefcase, Flame, Copy, History, Lock, Pencil, X, Eye, Receipt, ChevronDown, ChevronUp, AlertCircle, Archive,
  PieChart, TrendingUp, Wallet, Sparkles, Check, Loader2, Edit2, Save, XCircle, Globe, LayoutTemplate
} from 'lucide-react';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';
import { Modal } from '../components/Shared/UI/Modal';
import { SearchableSelect } from '../components/Shared/UI/SearchableSelect';
import { calculateQuoteValues } from '../utils/projectUtils';
import { getWorkingDaysCount, isWorkingDay, getStaffHistoryForDate } from '../utils/dashboardUtils';

interface ProjectDetailPageProps {
  projectId: string;
  onBack: () => void;
  onViewQuote?: (quoteId: string) => void;
  permissions: Permission | null;
}

const STAGES: ProjectStatus[] = ['Lead', 'Quoting', 'With Client', 'Active', 'Closed'];

const LOST_REASONS = [
  "Budget Constraints",
  "Competitor Selected",
  "Internal Client Decision",
  "Timing / Delays",
  "Capabilities Mismatch",
  "Ghosted / No Response",
  "Project Cancelled",
  "Other"
];

// Type for the AI suggestion
type OptimizationSuggestion = {
  staffId: string;
  staffName: string;
  role: string;
  hours: number;
  costRate: number; // Internal Hourly Rate
  rate: number; // Hourly Sell Rate (Cost * Uplift)
  totalValue: number;
  reason: string; // AI Reasoning
};

export const ProjectDetailPage: React.FC<ProjectDetailPageProps> = ({ projectId, onBack, onViewQuote, permissions }) => {
  const isAdmin = permissions?.id === 'perm_admin';
  const canModifyProject = isAdmin || permissions?.access?.projects?.actions?.modify;
  const canEditProject = isAdmin || permissions?.access?.projects?.actions?.edit;
  const canManageProject = isAdmin || permissions?.access?.projects?.actions?.manage;
  const canManageResources = isAdmin || permissions?.access?.resources?.actions?.manage;
  
  const [project, setProject] = useState<Project | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [staffHistory, setStaffHistory] = useState<StaffHistory[]>([]);
  const [projectExpenses, setProjectExpenses] = useState<ProjectExpense[]>([]);
  const [quoteTemplates, setQuoteTemplates] = useState<QuoteTemplate[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showAllSections, setShowAllSections] = useState(false);
  
  // Modals
  const [isQuoteBuilderOpen, setIsQuoteBuilderOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [isEditProjectModalOpen, setIsEditProjectModalOpen] = useState(false);
  const [isBudgetEditModalOpen, setIsBudgetEditModalOpen] = useState(false); // Dedicated budget modal
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isOptimizationModalOpen, setIsOptimizationModalOpen] = useState(false);
  
  // Forms
  const [editProjectForm, setEditProjectForm] = useState<Partial<Project>>({});
  const [briefingNotes, setBriefingNotes] = useState('');
  const [closeoutNotes, setCloseoutNotes] = useState('');
  const [expenseForm, setExpenseForm] = useState<Partial<ProjectExpense>>({ category: 'Other', date: new Date().toISOString().split('T')[0] });
  
  // Budget Edit Logic
  const [budgetFormValue, setBudgetFormValue] = useState(0);
  
  // Versioning & Template State
  const [baseQuoteForVersion, setBaseQuoteForVersion] = useState<Quote | undefined>(undefined);
  const [initialQuoteTemplate, setInitialQuoteTemplate] = useState<QuoteTemplate | undefined>(undefined);
  const [expandedQuoteHistory, setExpandedQuoteHistory] = useState<Record<string, boolean>>({});

  // Optimization State
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationSuggestions, setOptimizationSuggestions] = useState<OptimizationSuggestion[]>([]);

  useEffect(() => {
    fetchProjectData();
  }, [projectId]);

  const fetchProjectData = async () => {
    const proj = await dataService.getProjectById(projectId);
    if (proj) {
      setProject(proj);
      setBriefingNotes(proj.briefingNotes || '');
      setCloseoutNotes(proj.closeoutNotes || '');
      
      const [clients, allAllocs, allStaff, allTeams, projQuotes, allProjects, allLeaves, expenses, templates] = await Promise.all([
        dataService.getClients(),
        dataService.getAllocations(), 
        dataService.getStaff(),
        dataService.getTeams(),
        dataService.getQuotesByProject(projectId),
        dataService.getProjects(),
        dataService.getLeaveRequests(),
        dataService.getProjectExpenses(projectId),
        dataService.getQuoteTemplates()
      ]);
      
      const allHistory = (await Promise.all(allStaff.map(s => dataService.getStaffHistory(s.id)))).flat();
      
      setClient(clients.find(c => c.id === proj.clientId) || null);
      setAllocations(allAllocs);
      setStaff(allStaff);
      setTeams(allTeams);
      setQuotes(projQuotes);
      setProjects(allProjects);
      setLeaves(allLeaves);
      setStaffHistory(allHistory);
      setProjectExpenses(expenses);
      setQuoteTemplates(templates);
    }
    setLoading(false);
  };

  const handleStageChange = async (newStatus: ProjectStatus) => {
    if (!project) return;
    await dataService.updateProjectStatus(project.id, newStatus);
    setProject({ ...project, status: newStatus });
  };

  const handleSaveNotes = async (type: 'briefing' | 'closeout') => {
    if (!project) return;
    const updated = { ...project };
    if (type === 'briefing') updated.briefingNotes = briefingNotes;
    if (type === 'closeout') updated.closeoutNotes = closeoutNotes;
    
    await dataService.updateProject(updated);
    setProject(updated);
  };

  const openBudgetModal = () => {
    if (!project) return;
    setBudgetFormValue(project.estimatedBudgetValue || 0);
    setIsBudgetEditModalOpen(true);
  };

  const handleSaveBudget = async () => {
     if (!project) return;
     let updated = { ...project };
     updated.estimatedBudgetValue = budgetFormValue;
     
     await dataService.updateProject(updated);
     setProject(updated);
     setIsBudgetEditModalOpen(false);
  };

  const handleSaveProjectExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    
    const newExpense: ProjectExpense = {
        id: `pexp_${Date.now()}`,
        projectId: project.id,
        description: expenseForm.description || '',
        amount: Number(expenseForm.amount),
        date: expenseForm.date || new Date().toISOString().split('T')[0],
        category: expenseForm.category as any
    };

    await dataService.addProjectExpense(newExpense);
    setProjectExpenses([...projectExpenses, newExpense]);
    setIsExpenseModalOpen(false);
    setExpenseForm({ category: 'Other', date: new Date().toISOString().split('T')[0], description: '', amount: 0 });
  };

  const handleDeleteExpense = async (id: string) => {
      if (!project) return;
      await dataService.deleteProjectExpense(project.id, id);
      setProjectExpenses(projectExpenses.filter(e => e.id !== id));
  };

  // --- Quote Handlers ---
  
  // Open Template Modal
  const handleOpenNewQuote = () => {
      setBaseQuoteForVersion(undefined);
      setInitialQuoteTemplate(undefined);
      setIsTemplateModalOpen(true);
  };

  const handleSelectTemplate = (template?: QuoteTemplate) => {
      setInitialQuoteTemplate(template);
      setIsTemplateModalOpen(false);
      setIsQuoteBuilderOpen(true);
  };

  const handleSaveQuote = async (newQuote: Quote) => {
    await dataService.addQuote(newQuote);
    setQuotes([...quotes, newQuote]);
    setIsQuoteBuilderOpen(false);
    setBaseQuoteForVersion(undefined);
    setInitialQuoteTemplate(undefined);
  };

  const handleCreateNewVersion = (quote: Quote) => {
    setBaseQuoteForVersion(quote);
    setInitialQuoteTemplate(undefined);
    setIsQuoteBuilderOpen(true);
  };

  const handleStatusChange = async (quote: Quote, newStatus: string) => {
    const updatedQuote = { ...quote, status: newStatus as any };
    await dataService.updateQuote(updatedQuote);
    
    const newQuotesList = quotes.map(q => q.id === quote.id ? updatedQuote : q);
    setQuotes(newQuotesList);
  };

  const toggleHistory = (quoteGroupId: string) => {
    setExpandedQuoteHistory(prev => ({ ...prev, [quoteGroupId]: !prev[quoteGroupId] }));
  };

  // --- Project Edit Handlers ---
  const handleOpenEditProject = () => {
    if (!project) return;
    setEditProjectForm({
        name: project.name,
        description: project.description,
        startDate: project.startDate,
        dueDate: project.dueDate,
        defaultUpliftMultiplier: project.defaultUpliftMultiplier,
        isExternal: project.isExternal || false,
        color: project.color || '#3b82f6'
    });
    setIsEditProjectModalOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || isProcessing) return;
    setIsProcessing(true);
    try {
      const updated = { ...project, ...editProjectForm } as Project;
      await dataService.updateProject(updated);
      setProject(updated);
      setIsEditProjectModalOpen(false);
    } catch (error) {
       console.error("Failed to update project", error);
    } finally {
       setIsProcessing(false);
    }
  };

  // --- Resource Timeline Handlers ---
  const handleUpdateAllocation = async (updated: Allocation) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      await dataService.updateAllocation(updated);
      setAllocations(prev => prev.map(a => a.id === updated.id ? updated : a));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAddAllocation = async (newAlloc: Allocation) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      await dataService.addAllocation(newAlloc);
      setAllocations(prev => [...prev, newAlloc]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteAllocation = async (id: string) => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      await dataService.deleteAllocation(id);
      setAllocations(prev => prev.filter(a => a.id !== id));
    } finally {
      setIsProcessing(false);
    }
  };

  // --- Calculations ---
  
  const approvedBudget = useMemo(() => {
    const approvedQuotes = quotes.filter(q => q.status === 'Approved');
    const latestVersions: Record<string, Quote> = {};
    
    approvedQuotes.forEach(q => {
      if (!latestVersions[q.quoteGroupId] || q.version > latestVersions[q.quoteGroupId].version) {
        latestVersions[q.quoteGroupId] = q;
      }
    });

    return Object.values(latestVersions).reduce((sum, q) => {
        const { totalAmount } = calculateQuoteValues(q);
        return sum + totalAmount;
    }, 0);
  }, [quotes]);

  const approvedLevy = useMemo(() => {
    const approvedQuotes = quotes.filter(q => q.status === 'Approved');
    const latestVersions: Record<string, Quote> = {};
    
    approvedQuotes.forEach(q => {
      if (!latestVersions[q.quoteGroupId] || q.version > latestVersions[q.quoteGroupId].version) {
        latestVersions[q.quoteGroupId] = q;
      }
    });

    return Object.values(latestVersions).reduce((sum, q) => {
        const { externalLevyAmount } = calculateQuoteValues(q);
        return sum + externalLevyAmount;
    }, 0);
  }, [quotes]);

  const financials = useMemo(() => {
    let actualLabor = 0;
    let committedLabor = 0;
    let tentativeLabor = 0;
    let investmentUsed = 0;
    let investmentPlanned = 0;

    const departmentBreakdown: Record<string, { name: string, hours: number, cost: number }> = {};

    const projectAllocations = allocations.filter(a => a.projectId === projectId);
    const uplift = project?.defaultUpliftMultiplier || 1.6;
    const now = new Date();
    now.setHours(0,0,0,0);

    projectAllocations.forEach(alloc => {
        const staffMember = staff.find(s => s.id === alloc.staffId);
        const workingDays = staffMember?.workingDays || [1, 2, 3, 4, 5];
        const aStart = new Date(alloc.startDate);
        const aEnd = new Date(alloc.endDate);
        const totalAllocWorkingDays = getWorkingDaysCount(aStart, aEnd, workingDays);

        if (totalAllocWorkingDays > 0) {
            const dailyAllocHours = alloc.hours / totalAllocWorkingDays;
            
            let calcCursor = new Date(aStart);
            calcCursor.setHours(0,0,0,0);
            const calcEnd = new Date(aEnd);
            calcEnd.setHours(23,59,59,999);

            while (calcCursor <= calcEnd) {
                if (isWorkingDay(calcCursor, workingDays)) {
                    const config = getStaffHistoryForDate(alloc.staffId, calcCursor, staffHistory);
                    const hourlyRate = config ? (config.hourlyRate || 0) : 0;
                    const sellRate = hourlyRate * uplift;
                    
                    const dayCost = dailyAllocHours * sellRate;
                    const isPast = calcCursor < now;

                    if (alloc.billableType === 'Investment') {
                        if (isPast) investmentUsed += dayCost;
                        else investmentPlanned += dayCost;
                    } else {
                        if (alloc.status === 'Provisional') {
                            tentativeLabor += dayCost;
                        } else {
                            if (isPast) actualLabor += dayCost;
                            else committedLabor += dayCost;
                        }
                    }

                    if (alloc.billableType === 'Productive') {
                        const teamId = staffMember?.teamId || 'unknown';
                        const teamName = teams.find(t => t.id === teamId)?.name || 'Unassigned';
                        
                        if (!departmentBreakdown[teamId]) {
                            departmentBreakdown[teamId] = { name: teamName, hours: 0, cost: 0 };
                        }
                        departmentBreakdown[teamId].hours += dailyAllocHours;
                        departmentBreakdown[teamId].cost += dayCost;
                    }
                }
                calcCursor.setDate(calcCursor.getDate() + 1);
            }
        }
    });

    const totalExpenses = projectExpenses.reduce((acc, e) => acc + e.amount, 0);
    const actualTotal = actualLabor + totalExpenses + approvedLevy;

    return {
        actualLabor,
        actualTotal,
        expenses: totalExpenses,
        committed: committedLabor,
        tentative: tentativeLabor,
        investmentUsed,
        investmentPlanned,
        investmentTotal: investmentUsed + investmentPlanned,
        projectedTotal: actualTotal + committedLabor + tentativeLabor,
        departmentBreakdown
    };
  }, [allocations, projectId, staffHistory, projectExpenses, project, staff, teams, approvedLevy]);

  // Removed redundant totalBudgetValue sync - calculating dynamically in UI

  const estimatedBudget = project?.estimatedBudgetValue || 0;
  const budgetToTrackAgainst = approvedBudget > 0 ? approvedBudget : estimatedBudget;
  const budgetVariance = budgetToTrackAgainst - financials.projectedTotal;
  const isOverBudget = budgetVariance < 0;
  const totalProjectSpend = financials.actualTotal; 
  const unclaimedBudget = budgetToTrackAgainst - totalProjectSpend;
  const isLoss = unclaimedBudget > 0;

  const groupedQuotes = useMemo(() => {
    const groups: Record<string, Quote[]> = {};
    quotes.forEach(q => {
      if (!groups[q.quoteGroupId]) groups[q.quoteGroupId] = [];
      groups[q.quoteGroupId].push(q);
    });
    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => b.version - a.version);
    });
    return groups;
  }, [quotes]);

  const sortedGroupKeys = useMemo(() => {
    return Object.keys(groupedQuotes).sort((a, b) => {
      const latestA = groupedQuotes[a][0];
      const latestB = groupedQuotes[b][0];
      return new Date(latestB.dateCreated).getTime() - new Date(latestA.dateCreated).getTime();
    });
  }, [groupedQuotes]);

  const projectStaffIds = useMemo(() => new Set(allocations.filter(a => a.projectId === projectId).map(a => a.staffId)), [allocations, projectId]);
  const filteredStaff = useMemo(() => {
    if (projectStaffIds.size === 0) return staff;
    return staff.filter(s => projectStaffIds.has(s.id));
  }, [staff, projectStaffIds]);


  // --- Optimization Logic ---
  const generateOptimizationSuggestions = () => {
    if (!project || budgetVariance <= 0) return;

    setIsOptimizing(true);
    setIsOptimizationModalOpen(true);
    setOptimizationSuggestions([]);

    setTimeout(() => {
        const uplift = project.defaultUpliftMultiplier || 1.6;
        
        const candidates = staff
          .filter(s => !s.archived)
          .map(s => {
            const isOnProject = projectStaffIds.has(s.id);
            let priorityScore = isOnProject ? 1000 : 0;
            const title = s.jobTitle?.toLowerCase() || '';
            if (title.includes('director') || title.includes('head')) priorityScore += 40;
            else if (title.includes('senior')) priorityScore += 30;
            else if (title.includes('mid')) priorityScore += 20;
            else priorityScore += 10;

            const config = getStaffHistoryForDate(s.id, new Date(), staffHistory);
            const costRate = config ? (config.hourlyRate || 50) : 50; 
            const sellRate = costRate * uplift;

            return { 
                ...s, 
                priorityScore,
                sellRate, 
                costRate,
                allocatedDuringOptimization: 0 
            };
          });

        candidates.sort((a, b) => b.priorityScore - a.priorityScore);

        let remainingBudget = budgetVariance;
        const SOFT_CAP_PER_PERSON = 160; 
        const suggestionsMap = new Map<string, OptimizationSuggestion>();
        let iterations = 0;
        const MAX_ITERATIONS = 100;

        while (remainingBudget > 25 && iterations < MAX_ITERATIONS) {
            iterations++;
            let budgetConsumedInPass = false;

            for (const candidate of candidates) {
                if (remainingBudget <= 25) break;
                
                const isExistingTeam = candidate.priorityScore >= 1000;
                
                if (!isExistingTeam) {
                    const existingTeamUnsaturated = candidates.some(c => c.priorityScore >= 1000 && c.allocatedDuringOptimization < SOFT_CAP_PER_PERSON);
                    if (existingTeamUnsaturated) continue;
                }

                let hoursToAdd = 0;
                const cost8 = 8 * candidate.sellRate;
                const cost4 = 4 * candidate.sellRate;
                const cost1 = 1 * candidate.sellRate;
                const cost025 = 0.25 * candidate.sellRate;

                if (remainingBudget >= cost8) hoursToAdd = 8;
                else if (remainingBudget >= cost4) hoursToAdd = 4;
                else if (remainingBudget >= cost1) hoursToAdd = 1;
                else if (remainingBudget >= cost025) hoursToAdd = 0.25;

                if (hoursToAdd > 0) {
                    const value = hoursToAdd * candidate.sellRate;
                    remainingBudget -= value;
                    candidate.allocatedDuringOptimization += hoursToAdd;
                    budgetConsumedInPass = true;

                    if (suggestionsMap.has(candidate.id)) {
                        const existing = suggestionsMap.get(candidate.id)!;
                        existing.hours += hoursToAdd;
                        existing.totalValue += value;
                    } else {
                        let reason = "Resource Availability";
                        if (candidate.priorityScore >= 1040) reason = "Priority: Project Director";
                        else if (candidate.priorityScore >= 1000) reason = "Priority: Project Team";
                        else if (candidate.priorityScore < 1000) reason = "Additional Capacity Required";
                        
                        suggestionsMap.set(candidate.id, {
                            staffId: candidate.id,
                            staffName: candidate.fullName,
                            role: candidate.jobTitle,
                            hours: hoursToAdd,
                            costRate: candidate.costRate,
                            rate: candidate.sellRate,
                            totalValue: value,
                            reason
                        });
                    }
                }
            }

            if (!budgetConsumedInPass) break;
        }
        setOptimizationSuggestions(Array.from(suggestionsMap.values()));
        setIsOptimizing(false);
    }, 800); 
  };

  const handleApplyOptimization = async () => {
    if (!project) return;
    
    const today = new Date();
    const startDay = new Date(today);
    startDay.setDate(startDay.getDate() + 1);
    const endDay = new Date(startDay);
    endDay.setDate(endDay.getDate() + 5); 

    const promises = optimizationSuggestions.map(sugg => {
        const newAlloc: Allocation = {
            id: `alloc_ai_${Date.now()}_${Math.random().toString(36).substr(2,9)}`,
            projectId: project.id,
            staffId: sugg.staffId,
            hours: sugg.hours,
            startDate: startDay.toISOString().split('T')[0],
            endDate: endDay.toISOString().split('T')[0],
            status: 'Provisional',
            billableType: 'Productive'
        };
        return dataService.addAllocation(newAlloc);
    });

    await Promise.all(promises);
    const allAllocs = await dataService.getAllocations();
    setAllocations(allAllocs);
    setIsOptimizationModalOpen(false);
  };


  if (loading) return <LoadingScreen message="Loading project details..." />;
  if (!project) return <div className="p-8">Project not found.</div>;

  const BriefingSection = () => (
      <Card title="Project Briefing" className="mb-6">
          <div className="space-y-4">
              <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Briefing Notes & Objectives</label>
                  <textarea 
                      className="w-full border border-gray-200 rounded-lg p-3 h-32 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                      placeholder="Enter key project objectives, client requirements, and success criteria..."
                      value={briefingNotes}
                      onChange={e => setBriefingNotes(e.target.value)}
                      onBlur={() => handleSaveNotes('briefing')}
                  />
              </div>
          </div>
      </Card>
  );

  const QuotingSection = () => (
      <div className="mb-6">
          <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900">Quotes & Estimates</h3>
              {canModifyProject && (
                <button 
                  onClick={handleOpenNewQuote}
                  className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg flex items-center font-medium hover:bg-blue-700 shadow-sm transition-colors"
                >
                  <Plus className="w-4 h-4 mr-1" /> New Quote
                </button>
              )}
          </div>
          <div className="space-y-3">
              {sortedGroupKeys.length === 0 ? (
                <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                  <FileText className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                  <p>No quotes created yet.</p>
                </div>
              ) : (
                sortedGroupKeys.map(groupId => {
                  const groupVersions = groupedQuotes[groupId];
                  const latestVersion = groupVersions[0];
                  const isExpanded = expandedQuoteHistory[groupId];

                  return (
                    <div key={groupId} className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                      <div className="p-4 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 hover:bg-gray-50 transition-colors">
                         <div className="flex-1">
                           <div className="font-medium text-gray-900 flex items-center gap-2">
                             {latestVersion.description || 'Untitled Quote'}
                             <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded text-xs font-semibold">v{latestVersion.version}</span>
                           </div>
                           <div className="text-xs text-gray-500 mt-0.5">{latestVersion.dateCreated}</div>
                         </div>
                         <div className="flex items-center gap-4 justify-between sm:justify-end">
                            <div className="font-bold text-gray-900 text-right">
                                £{calculateQuoteValues(latestVersion).totalAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                            </div>
                            <div className="flex items-center gap-2">
                                {/* Preview Client Link */}
                                <button 
                                   onClick={() => onViewQuote && onViewQuote(latestVersion.id)}
                                   className="text-xs flex items-center gap-1 text-blue-600 bg-blue-50 px-2 py-1 rounded border border-blue-100 hover:bg-blue-100 transition-colors"
                                >
                                   <Eye className="w-3 h-3" /> Review
                                </button>

                                <select 
                                  className={`text-xs font-medium rounded-full px-2 py-1 border-0 ring-1 ring-inset cursor-pointer focus:ring-2 focus:ring-blue-500 ${latestVersion.status === 'Approved' ? 'bg-green-50 text-green-700 ring-green-600/20' : latestVersion.status === 'Sent' ? 'bg-blue-50 text-blue-700 ring-blue-700/10' : 'bg-gray-50 text-gray-600 ring-gray-500/10'}`}
                                  value={latestVersion.status}
                                  onChange={(e) => handleStatusChange(latestVersion, e.target.value)}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <option value="Draft">Draft</option>
                                  <option value="Sent">Sent</option>
                                  <option value="Approved">Approved</option>
                                  <option value="Rejected">Rejected</option>
                                </select>
                                <div className="flex items-center border-l border-gray-300 pl-2 gap-1">
                                    <button onClick={() => handleCreateNewVersion(latestVersion)} title="Create New Version" className="p-1 text-gray-400 hover:text-blue-600 transition-colors"><Copy className="w-4 h-4" /></button>
                                    {groupVersions.length > 1 && (
                                      <button onClick={() => toggleHistory(groupId)} title="View History" className={`p-1 transition-colors ${isExpanded ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}><History className="w-4 h-4" /></button>
                                    )}
                                </div>
                            </div>
                         </div>
                      </div>
                      {isExpanded && groupVersions.length > 1 && (
                        <div className="border-t border-gray-100 bg-gray-50">
                           {groupVersions.slice(1).map(pastQuote => (
                              <div key={pastQuote.id} className="p-2 pl-8 flex justify-between items-center text-sm border-b border-gray-100 last:border-0 hover:bg-gray-100">
                                 <div className="flex items-center gap-2 text-gray-500"><span className="font-mono text-xs bg-white border px-1 rounded">v{pastQuote.version}</span><span>{pastQuote.dateCreated}</span></div>
                                 <div className="flex items-center gap-4"><span className="text-gray-600">£{calculateQuoteValues(pastQuote).totalAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span><span className={`text-xs px-2 py-0.5 rounded-full ${pastQuote.status === 'Approved' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{pastQuote.status}</span></div>
                              </div>
                           ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
          </div>
      </div>
  );

  const ActiveTrackingSection = () => (
      <div className="space-y-6 mb-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Financial Overview - Enhanced */}
              <Card title="Financial Performance">
                  <div className="space-y-6">
                      
                      {/* Budget vs Projected */}
                      <div>
                          <div className="flex justify-between items-end mb-2">
                              <div>
                                  <span className="text-sm text-gray-500 block flex items-center gap-2">
                                      {approvedBudget > 0 ? 'Approved Budget' : 'Estimated Budget (Draft)'}
                                      {approvedBudget > 0 ? <Lock className="w-3 h-3 text-gray-400" /> : <Edit2 className="w-3 h-3 text-gray-400" />}
                                  </span>
                                   <div className="flex items-center gap-2">
                                      <span className="text-2xl font-bold text-gray-900">£{budgetToTrackAgainst?.toLocaleString()}</span>
                                  </div>
                              </div>
                              <div className="text-right">
                                  <span className={`text-sm font-medium block ${isOverBudget ? 'text-red-600' : 'text-green-600'}`}>
                                      {isOverBudget ? 'Over Budget' : 'Remaining'}
                                  </span>
                                  <div className="flex items-center gap-2 justify-end">
                                      <span className={`text-xl font-bold ${isOverBudget ? 'text-red-600' : 'text-green-600'}`}>
                                          {isOverBudget ? '-' : ''}£{Math.abs(budgetVariance)?.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                      </span>
                                      {!isOverBudget && budgetVariance > 0 && (
                                          <button 
                                            onClick={generateOptimizationSuggestions}
                                            className="p-1.5 bg-blue-100 text-blue-700 hover:bg-blue-200 rounded-lg transition-colors flex items-center shadow-sm border border-blue-200"
                                            title="AI Budget Optimization: Distribute remaining funds"
                                          >
                                              <Sparkles className="w-4 h-4" />
                                          </button>
                                      )}
                                  </div>
                              </div>
                          </div>

                          {/* Complex Progress Bar */}
                          <div className="relative h-4 bg-gray-100 rounded-full overflow-hidden flex mb-2">
                              {/* 1. External Levy */}
                              {approvedLevy > 0 && (
                                <div 
                                    className="h-full bg-indigo-500"
                                    style={{ width: `${Math.min((approvedLevy / budgetToTrackAgainst) * 100, 100)}%` }}
                                    title={`External Levy: £${approvedLevy?.toLocaleString()}`}
                                />
                              )}
                              {/* 2. Expenses */}
                              {financials.expenses > 0 && (
                                <div 
                                    className="h-full bg-rose-500"
                                    style={{ width: `${Math.min((financials.expenses / budgetToTrackAgainst) * 100, 100 - ((approvedLevy / budgetToTrackAgainst) * 100))}%` }}
                                    title={`Expenses: £${financials.expenses?.toLocaleString()}`}
                                />
                              )}
                              {/* 3. Actual Labor */}
                              <div 
                                className="h-full bg-blue-600"
                                style={{ width: `${Math.min((financials.actualLabor / budgetToTrackAgainst) * 100, 100 - (((approvedLevy + financials.expenses) / budgetToTrackAgainst) * 100))}%` }}
                                title={`Actual Labor: £${financials.actualLabor?.toLocaleString()}`}
                              />
                              {/* 4. Committed */}
                              <div 
                                className="h-full bg-blue-300"
                                style={{ width: `${Math.min((financials.committed / budgetToTrackAgainst) * 100, 100 - (((financials.actualTotal) / budgetToTrackAgainst) * 100))}%` }} 
                                title={`Committed: £${financials.committed?.toLocaleString()}`}
                              />
                              {/* 5. Tentative */}
                              <div 
                                className="h-full bg-amber-300 pattern-diagonal-stripes"
                                style={{ width: `${Math.min((financials.tentative / budgetToTrackAgainst) * 100, 100 - (((financials.actualTotal + financials.committed) / budgetToTrackAgainst) * 100))}%` }}
                                title={`Tentative: £${financials.tentative?.toLocaleString()}`}
                              />
                          </div>
                          
                          {/* Legend */}
                          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500 justify-center">
                              {approvedLevy > 0 && <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-indigo-500"></div>Levy (8%)</div>}
                              {financials.expenses > 0 && <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-rose-500"></div>Expenses</div>}
                              <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-blue-600"></div>Labor</div>
                              <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-blue-300"></div>Committed</div>
                              <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-amber-300"></div>Tentative</div>
                          </div>
                      </div>

                      {/* Detailed Grid */}
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 pt-4 border-t border-gray-100">
                          <div>
                              <div className="text-xs text-gray-500 mb-1 flex items-center gap-1"><TrendingUp className="w-3 h-3" /> Actual Labor</div>
                              <div className="font-semibold text-gray-900">£{financials.actualLabor?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                              <div className="text-[10px] text-gray-400">Productive Work</div>
                          </div>
                          <div>
                              <div className="text-xs text-gray-500 mb-1 flex items-center gap-1"><Globe className="w-3 h-3" /> External Levy</div>
                              <div className="font-semibold text-gray-700">£{approvedLevy?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                              <div className="text-[10px] text-gray-400">Reserved (8%)</div>
                          </div>
                          <div>
                              <div className="text-xs text-gray-500 mb-1 flex items-center gap-1"><Receipt className="w-3 h-3" /> Expenses</div>
                              <div className="font-semibold text-gray-900">£{financials.expenses?.toLocaleString()}</div>
                              <div className="text-[10px] text-gray-400">Passthrough</div>
                          </div>
                          <div>
                              <div className="text-xs text-gray-500 mb-1 flex items-center gap-1"><Wallet className="w-3 h-3" /> Future Work</div>
                              <div className="font-semibold text-gray-900">£{(financials.committed + financials.tentative)?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                              <div className="text-[10px] text-gray-400">Committed + Tentative</div>
                          </div>
                          <div>
                              <div className="text-xs text-gray-500 mb-1 flex items-center gap-1"><Users className="w-3 h-3" /> Investment</div>
                              <div className="font-semibold text-slate-700">£{financials.investmentTotal?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                              <div className="text-[10px] text-gray-400">Investment Time</div>
                          </div>
                      </div>
                  </div>
              </Card>

              {/* Expenses Tracker */}
              <Card 
                title="Expenses Tracker" 
                action={
                    canModifyProject && <button onClick={() => setIsExpenseModalOpen(true)} className="p-1 hover:bg-gray-100 rounded text-blue-600"><Plus className="w-4 h-4" /></button>
                }
              >
                  <div className="overflow-y-auto max-h-56 space-y-2">
                      {projectExpenses.length === 0 ? (
                          <div className="h-full flex flex-col items-center justify-center text-gray-400 py-8">
                              <Receipt className="w-8 h-8 mb-2 opacity-20" />
                              <p className="text-sm italic">No expenses logged.</p>
                          </div>
                      ) : (
                          projectExpenses.map(exp => (
                              <div key={exp.id} className="flex justify-between items-center p-3 hover:bg-gray-50 rounded-lg border border-transparent hover:border-gray-100 group transition-all">
                                  <div className="flex items-center gap-3">
                                      <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                                          <PoundSterling className="w-4 h-4" />
                                      </div>
                                      <div>
                                          <div className="text-sm font-medium text-gray-900">{exp.description}</div>
                                          <div className="text-xs text-gray-500">{new Date(exp.date).toLocaleDateString()} • {exp.category}</div>
                                      </div>
                                  </div>
                                  <div className="flex items-center gap-3">
                                      <span className="font-medium text-gray-900">£{exp.amount?.toLocaleString()}</span>
                                      {canModifyProject && <button onClick={() => handleDeleteExpense(exp.id)} className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"><Archive className="w-3 h-3" /></button>}
                                  </div>
                              </div>
                          ))
                      )}
                  </div>
              </Card>
          </div>

          {/* Resource Schedule */}
          <div>
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-gray-900">Resource Schedule</h3>
                <div className="flex gap-2 text-xs">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500"></span> Billable</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-400"></span> Non-Billable</span>
                </div>
            </div>
            <div className="h-[400px] border border-gray-200 rounded-lg overflow-hidden">
                <ResourceTimeline
                    staff={filteredStaff.length > 0 ? filteredStaff : staff}
                    teams={teams}
                    allocations={allocations}
                    projects={projects}
                    leaves={leaves}
                    staffHistory={staffHistory}
                    filterProjectId={projectId}
                    onAllocationUpdate={handleUpdateAllocation}
                    onAllocationAdd={handleAddAllocation}
                    onAllocationDelete={handleDeleteAllocation}
                    readOnly={!canManageResources}
                />
            </div>
          </div>
      </div>
  );

  const ClosedSection = () => {
    // ... (Closed Section code remains same)
    const [isEditingClosure, setIsEditingClosure] = useState(false);
    const [editClosureType, setEditClosureType] = useState<ProjectClosureType>(project!.closureType || 'Won');
    const [editClosureReason, setEditClosureReason] = useState(project!.closureReason || '');
    const [reasonCategory, setReasonCategory] = useState('');

    const handleSaveClosure = async () => {
        if (!project) return;
        const updatedReason = (editClosureType === 'Lost' || editClosureType === 'Cancelled') && reasonCategory 
            ? `${reasonCategory}: ${editClosureReason}` 
            : editClosureReason;

        const updated = { 
            ...project, 
            closureType: editClosureType,
            closureReason: updatedReason
        };
        await dataService.updateProject(updated);
        setProject(updated);
        setIsEditingClosure(false);
    };

    const isWon = project?.closureType === 'Won';
    const showDetails = isWon;

    return (
      <Card title="Project Closeout" className="mb-6 border-t-4 border-t-gray-500">
          <div className="mb-6">
             {isEditingClosure ? (
                 <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-4">
                    <div className="flex justify-between items-center mb-2">
                        <h4 className="font-bold text-gray-900">Update Project Status</h4>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-gray-500 mb-1">Outcome</label>
                            <SearchableSelect
                                options={[
                                    { id: 'Won', label: 'Won / Completed' },
                                    { id: 'Lost', label: 'Lost' },
                                    { id: 'Cancelled', label: 'Cancelled' }
                                ]}
                                selectedIds={[editClosureType]}
                                onChange={(ids) => setEditClosureType(ids[0] as ProjectClosureType)}
                                placeholder="Outcome"
                                multi={false}
                            />
                        </div>
                        
                        {(editClosureType === 'Lost' || editClosureType === 'Cancelled') && (
                            <div>
                                <label className="block text-xs font-medium text-gray-500 mb-1">Reason Category</label>
                                <SearchableSelect
                                    options={LOST_REASONS.map(r => ({ id: r, label: r }))}
                                    selectedIds={reasonCategory ? [reasonCategory] : []}
                                    onChange={(ids) => setReasonCategory(ids[0] || '')}
                                    placeholder="Select Reason..."
                                    multi={false}
                                />
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-gray-500 mb-1">
                            {editClosureType === 'Won' ? 'Summary' : 'Details / Notes'}
                        </label>
                        <input 
                            type="text" 
                            className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                            value={editClosureReason}
                            onChange={(e) => setEditClosureReason(e.target.value)}
                            placeholder={editClosureType === 'Won' ? "Succesfully delivered" : "Additional context..."}
                        />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button onClick={() => setIsEditingClosure(false)} className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-200 rounded">Cancel</button>
                        <button onClick={handleSaveClosure} className="px-3 py-1.5 text-sm bg-blue-600 text-white hover:bg-blue-700 rounded flex items-center">
                            <Save className="w-3 h-3 mr-1" /> Update Status
                        </button>
                    </div>
                 </div>
             ) : (
                 <div className={`p-4 rounded-lg border ${isWon ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'} flex justify-between items-start`}>
                    <div>
                        <h4 className="font-bold flex items-center gap-2">
                            {isWon ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                            Project {project?.closureType || 'Closed'}
                        </h4>
                        <p className="text-sm mt-1">{project?.closureReason || (isWon ? 'Completed successfully.' : 'No reason specified.')}</p>
                    </div>
                    <button 
                        onClick={() => {
                            setIsEditingClosure(true);
                            setEditClosureType(project?.closureType || 'Won');
                            setEditClosureReason(project?.closureReason || '');
                        }} 
                        className={`p-2 rounded-full hover:bg-white/50 transition-colors ${isWon ? 'text-green-700' : 'text-red-700'}`}
                    >
                        <Pencil className="w-4 h-4" />
                    </button>
                 </div>
             )}
          </div>

          {/* Financials & Detailed Notes - Only if Won */}
          {showDetails && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    <div className="bg-gray-50 p-4 rounded-lg text-center">
                        <div className="text-xs text-gray-500 uppercase font-bold mb-1">Final Budget</div>
                        <div className="text-xl font-bold text-gray-900">£{budgetToTrackAgainst?.toLocaleString()}</div>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-lg text-center">
                        <div className="text-xs text-gray-500 uppercase font-bold mb-1">Total Spend</div>
                        <div className="text-xl font-bold text-gray-900">£{totalProjectSpend?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
                    </div>
                    <div className={`p-4 rounded-lg text-center border ${isLoss ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-200'}`}>
                        <div className={`text-xs uppercase font-bold mb-1 ${isLoss ? 'text-red-700' : 'text-gray-600'}`}>{isLoss ? 'Unclaimed Budget (Loss)' : unclaimedBudget < 0 ? 'Overspend' : 'Balanced'}</div>
                        <div className={`text-xl font-bold ${isLoss ? 'text-red-800' : 'text-gray-800'}`}>
                            £{Math.abs(unclaimedBudget)?.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </div>
                    </div>
                </div>

                <div className="mb-6">
                    <h4 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                        <PieChart className="w-4 h-4 text-blue-600" />
                        Department Breakdown
                    </h4>
                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <table className="min-w-full text-sm">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
                                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Hours</th>
                                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Cost/Value</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {Object.entries(financials.departmentBreakdown).length === 0 ? (
                                <tr><td colSpan={3} className="px-4 py-3 text-center text-gray-500">No billable allocations recorded.</td></tr>
                            ) : (
                                Object.values(financials.departmentBreakdown).map((dept: any, idx) => (
                                    <tr key={idx}>
                                    <td className="px-4 py-2 text-gray-900 font-medium">{dept.name}</td>
                                    <td className="px-4 py-2 text-right text-gray-600">{dept.hours.toFixed(1)}</td>
                                    <td className="px-4 py-2 text-right text-gray-600">£{dept.cost?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                        </table>
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Closeout Notes & Learnings
                    </label>
                    <textarea 
                        className="w-full border border-gray-200 rounded-lg p-3 h-32 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                        placeholder="Record final thoughts, lessons learned..."
                        value={closeoutNotes}
                        onChange={e => setCloseoutNotes(e.target.value)}
                        onBlur={() => handleSaveNotes('closeout')}
                    />
                </div>
              </>
          )}
      </Card>
    );
  };

  // --- Reusable Top Cards ---
  const TimelineCard = () => (
    <Card className="flex flex-col justify-center">
        <div className="flex items-center text-gray-500 mb-1 text-sm"><Calendar className="w-4 h-4 mr-2" /> Timeline</div>
        <div className="font-semibold text-gray-900">{new Date(project.startDate).toLocaleDateString()} — {new Date(project.dueDate).toLocaleDateString()}</div>
    </Card>
  );

  const EstimatedBudgetCard = () => (
    <Card className="flex flex-col justify-center bg-gray-50 border-dashed">
        <div className="flex items-center justify-between text-gray-500 mb-1 text-sm">
           <div className="flex items-center"><PoundSterling className="w-4 h-4 mr-2" /> Estimated Budget</div>
           {canEditProject && <button onClick={() => openBudgetModal()} className="text-blue-500 hover:underline"><Pencil className="w-3 h-3" /></button>}
        </div>
        <div className="font-semibold text-gray-700">£{estimatedBudget?.toLocaleString()}</div>
    </Card>
  );

  const ApprovedBudgetCard = () => (
    <Card className="flex flex-col justify-center bg-green-50 border-green-100">
        <div className="flex items-center justify-between text-green-700 mb-1 text-sm">
           <div className="flex items-center"><Lock className="w-4 h-4 mr-2" /> Approved Budget</div>
        </div>
        <div className="font-semibold text-green-900">£{approvedBudget?.toLocaleString()}</div>
    </Card>
  );

  return (
    <PageLayout
      header={
        <div className="space-y-4">
          {/* Header */}
          <div>
            <button onClick={onBack} className="flex items-center text-sm text-gray-500 hover:text-gray-900 mb-4 transition-colors">
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Projects
            </button>
            
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="w-full md:w-auto">
                <div className="flex flex-wrap items-center gap-3">
                   {/* Color Dot */}
                   {project.color && (
                       <div className="w-4 h-4 rounded-full shadow-sm border border-black/10 shrink-0" style={{ backgroundColor: project.color }} title="Project Color" />
                   )}
                   <h1 className="text-2xl md:text-3xl font-bold text-gray-900">{project.name}</h1>
                   {canEditProject && <button onClick={handleOpenEditProject} className="text-gray-400 hover:text-blue-600 transition-colors shrink-0"><Pencil className="w-4 h-4" /></button>}
                </div>
                <p className="text-gray-500 mt-1 flex flex-wrap items-center gap-2 text-sm md:text-base">
                   {client?.name} <span className="text-gray-300 hidden md:inline">•</span> {project.description}
                </p>
                {project.isExternal && (
                   <div className="mt-2 inline-flex items-center text-xs text-blue-700 bg-blue-50 border border-blue-100 px-2 py-1 rounded">
                       <Globe className="w-3 h-3 mr-1 shrink-0" /> External Project (8% Levy Applied)
                   </div>
                )}
              </div>
              <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-full border border-gray-200 shadow-sm shrink-0">
                <div className={`w-2 h-2 rounded-full shrink-0 ${project.status === 'Active' ? 'bg-green-500' : project.status === 'Closed' ? 'bg-gray-500' : 'bg-blue-500'}`} />
                <span className="font-medium text-sm text-gray-700">{project.status}</span>
              </div>
            </div>
          </div>
          
          {/* Workflow Stepper */}
          <Card className="overflow-hidden">
            <div className="relative overflow-x-auto overflow-y-hidden no-scrollbar pb-4 md:pb-0">
              <div className="absolute top-[26px] left-0 w-full h-1 bg-gray-100 -translate-y-1/2 z-0 hidden md:block"></div>
              <div className="relative z-10 flex md:justify-between px-2 md:px-12 min-w-[320px] gap-6 md:gap-0">
                {STAGES.map((stage, index) => {
                  const isActive = project && stage === project.status;
                  const isPast = (project && project.status) ? STAGES.indexOf(project.status) > index : false;
                  return (
                    <button 
                      key={stage}
                      onClick={() => canManageProject && handleStageChange(stage)}
                      className={`flex flex-col items-center group focus:outline-none flex-shrink-0 ${!canManageProject ? 'cursor-default' : ''}`}
                    >
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all duration-200 bg-white ${isActive || isPast ? 'border-blue-600 text-blue-600' : 'border-gray-300 text-gray-300'} ${isActive ? 'ring-4 ring-blue-50' : ''}`}>
                        {isPast ? <CheckCircle2 className="w-6 h-6 fill-blue-50" /> : <Circle className="w-6 h-6" />}
                      </div>
                      <span className={`mt-2 text-xs font-semibold ${isActive || isPast ? 'text-blue-600' : 'text-gray-400'}`}>{stage}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
        </div>
      }
    >
      {/* Details Cards */}

      {/* Stats Row - Conditionals */}
      {project.status !== 'Closed' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
             <TimelineCard />
             
             {project.status === 'Lead' && (
                <EstimatedBudgetCard />
             )}

             {(project.status === 'Quoting' || project.status === 'With Client') && (
                <>
                   <EstimatedBudgetCard />
                   <ApprovedBudgetCard />
                </>
             )}

             {project.status === 'Active' && (
                <ApprovedBudgetCard />
             )}
        </div>
      )}

      {/* Section Toggle */}
      <div className="flex justify-end">
          <button onClick={() => setShowAllSections(!showAllSections)} className="text-xs font-medium text-blue-600 flex items-center hover:underline">
              {showAllSections ? <ChevronUp className="w-3 h-3 mr-1" /> : <ChevronDown className="w-3 h-3 mr-1" />}
              {showAllSections ? 'Hide Irrelevant Sections' : 'Show All Sections'}
          </button>
      </div>

      {/* Dynamic Sections Based on Stage */}
      {(showAllSections || project.status === 'Lead') && <Briefcase className="w-5 h-5 text-gray-400 mb-2 inline-block mr-2" /> && <BriefingSection />}
      
      {(showAllSections || project.status === 'Quoting' || project.status === 'With Client') && <QuotingSection />}
      
      {(showAllSections || project.status === 'Active') && (
        <ActiveTrackingSection />
      )}
      
      {(showAllSections || project.status === 'Closed') && <ClosedSection />}

      {/* Modals */}
      
      {/* Quote Builder */}
      {isQuoteBuilderOpen && (
        <QuoteBuilder 
            projectId={projectId} 
            onClose={() => setIsQuoteBuilderOpen(false)} 
            onSave={handleSaveQuote} 
            baseQuote={baseQuoteForVersion} 
            initialData={initialQuoteTemplate}
            defaultUplift={project.defaultUpliftMultiplier} 
            isExternal={project.isExternal} 
        />
      )}

      {/* Template Selection Modal */}
      <Modal
        isOpen={isTemplateModalOpen}
        onClose={() => setIsTemplateModalOpen(false)}
        title="New Quote"
        maxWidth="max-w-2xl"
        footer={
          <div className="flex justify-end w-full">
            <button 
                type="button"
                onClick={() => setIsTemplateModalOpen(false)} 
                className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
            >
                Cancel
            </button>
          </div>
        }
      >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Blank Option */}
              <button 
                  onClick={() => handleSelectTemplate(undefined)}
                  className="flex flex-col items-start p-4 border border-gray-200 rounded-xl hover:border-blue-500 hover:ring-1 hover:ring-blue-500 transition-all bg-gray-50 hover:bg-white text-left group"
              >
                  <div className="w-10 h-10 bg-white border border-gray-200 rounded-lg flex items-center justify-center mb-3 group-hover:border-blue-200 group-hover:bg-blue-50">
                      <FileText className="w-5 h-5 text-gray-400 group-hover:text-blue-600" />
                  </div>
                  <div className="font-bold text-gray-900 mb-1">Blank Quote</div>
                  <p className="text-xs text-gray-500">Start from scratch with a clean slate.</p>
              </button>

              {/* Templates */}
              {quoteTemplates.map(tpl => (
                  <button 
                      key={tpl.id}
                      onClick={() => handleSelectTemplate(tpl)}
                      className="flex flex-col items-start p-4 border border-gray-200 rounded-xl hover:border-blue-500 hover:ring-1 hover:ring-blue-500 transition-all bg-white text-left group"
                  >
                      <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 rounded-lg flex items-center justify-center mb-3 group-hover:bg-blue-50 group-hover:border-blue-200">
                          <LayoutTemplate className="w-5 h-5 text-indigo-600 group-hover:text-blue-600" />
                      </div>
                      <div className="font-bold text-gray-900 mb-1">{tpl.name}</div>
                      <p className="text-xs text-gray-500 line-clamp-2">{tpl.description}</p>
                  </button>
              ))}
          </div>
      </Modal>

      {/* Budget Edit Modal (Estimated Only) */}
      <Modal
        isOpen={isBudgetEditModalOpen}
        onClose={() => setIsBudgetEditModalOpen(false)}
        title="Update Estimated Budget"
        maxWidth="max-w-sm"
        footer={
          <div className="flex justify-end gap-3 w-full">
              <button 
                type="button"
                onClick={() => setIsBudgetEditModalOpen(false)} 
                className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
              >
                Cancel
              </button>
              <button 
                onClick={handleSaveBudget} 
                className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all uppercase tracking-widest text-[10px]"
              >
                Save Budget
              </button>
          </div>
        }
      >
        <div className="space-y-6">
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Budget Value (£)</label>
            <input 
              type="number" 
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-black text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none transition-all" 
              value={budgetFormValue} 
              onChange={e => setBudgetFormValue(parseFloat(e.target.value))} 
            />
          </div>
        </div>
      </Modal>

      {/* Edit Project Details Modal */}
      <Modal
        isOpen={isEditProjectModalOpen}
        onClose={() => setIsEditProjectModalOpen(false)}
        title="Edit Project Details"
        maxWidth="max-w-lg"
        footer={
          <div className="flex justify-end gap-3 w-full">
              <button 
                type="button" 
                onClick={() => setIsEditProjectModalOpen(false)} 
                className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
              >
                Cancel
              </button>
              <button 
                form="edit-project-form" 
                type="submit" 
                disabled={isProcessing}
                className={`px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold uppercase tracking-widest text-[10px] shadow-xl shadow-blue-100 transition-all ${isProcessing ? 'opacity-50 cursor-not-allowed' : 'hover:bg-blue-700'}`}
              >
                {isProcessing ? 'Saving...' : 'Save Changes'}
              </button>
          </div>
        }
      >
          <form id="edit-project-form" onSubmit={handleSaveProject} className="space-y-6">
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Project Name</label>
                  <input 
                      required
                      type="text"
                      className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                      value={editProjectForm.name || ''}
                      onChange={e => setEditProjectForm({...editProjectForm, name: e.target.value})}
                  />
              </div>
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Description</label>
                  <textarea 
                      className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all h-20 resize-none"
                      value={editProjectForm.description || ''}
                      onChange={e => setEditProjectForm({...editProjectForm, description: e.target.value})}
                  />
              </div>
              <div className="grid grid-cols-2 gap-6">
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Start Date</label>
                      <input 
                          required
                          type="date"
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={editProjectForm.startDate || ''}
                          onChange={e => setEditProjectForm({...editProjectForm, startDate: e.target.value})}
                      />
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Due Date</label>
                      <input 
                          type="date"
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={editProjectForm.dueDate || ''}
                          onChange={e => setEditProjectForm({...editProjectForm, dueDate: e.target.value})}
                      />
                  </div>
              </div>
              <div className="grid grid-cols-2 gap-6">
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Uplift Multiplier</label>
                      <input 
                          type="number"
                          step="0.1"
                          min="1"
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={editProjectForm.defaultUpliftMultiplier || 1.6}
                          onChange={e => setEditProjectForm({...editProjectForm, defaultUpliftMultiplier: Number(e.target.value)})}
                      />
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Display Color</label>
                      <div className="flex items-center gap-4 bg-gray-50 p-2 rounded-2xl border border-gray-100">
                          <input 
                              type="color"
                              className="w-12 h-12 p-1 border-none bg-transparent cursor-pointer rounded-xl"
                              value={editProjectForm.color || '#3b82f6'}
                              onChange={e => setEditProjectForm({...editProjectForm, color: e.target.value})}
                          />
                          <span className="text-xs font-black text-gray-400 font-mono uppercase tracking-widest">{editProjectForm.color}</span>
                      </div>
                  </div>
              </div>
              <div className="bg-blue-600 p-4 rounded-3xl border border-blue-400 flex items-start gap-4 shadow-xl shadow-blue-100">
                  <input 
                      type="checkbox" 
                      id="isExternalEdit"
                      className="mt-1 w-5 h-5 rounded-lg border-none text-blue-900 focus:ring-offset-0 focus:ring-0 checked:bg-white"
                      checked={editProjectForm.isExternal}
                      onChange={e => setEditProjectForm({...editProjectForm, isExternal: e.target.checked})}
                  />
                  <div>
                      <label htmlFor="isExternalEdit" className="block text-sm font-black text-white uppercase tracking-widest">External Project</label>
                      <p className="text-[10px] font-bold text-blue-100 mt-1">Applies 8% Levy to quotes.</p>
                  </div>
              </div>
          </form>
      </Modal>

      {/* Add Expense Modal */}
      <Modal
        isOpen={isExpenseModalOpen}
        onClose={() => setIsExpenseModalOpen(false)}
        title="Add Expense"
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-3 w-full">
              <button 
                type="button" 
                onClick={() => setIsExpenseModalOpen(false)} 
                className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
              >
                Cancel
              </button>
              <button 
                form="add-expense-form" 
                type="submit" 
                className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all uppercase tracking-widest text-[10px]"
              >
                Add Expense
              </button>
          </div>
        }
      >
          <form id="add-expense-form" onSubmit={handleSaveProjectExpense} className="space-y-6">
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Description</label>
                  <input 
                      required
                      type="text"
                      className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                      value={expenseForm.description}
                      onChange={e => setExpenseForm({...expenseForm, description: e.target.value})}
                  />
              </div>
              <div className="grid grid-cols-2 gap-6">
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Amount (£)</label>
                      <input 
                          required
                          type="number"
                          min="0"
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-black text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={expenseForm.amount}
                          onChange={e => setExpenseForm({...expenseForm, amount: parseFloat(e.target.value)})}
                      />
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Date</label>
                      <input 
                          required
                          type="date"
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={expenseForm.date}
                          onChange={e => setExpenseForm({...expenseForm, date: e.target.value})}
                      />
                  </div>
              </div>
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Category</label>
                  <SearchableSelect
                      options={[
                          { id: 'Software', label: 'Software' },
                          { id: 'Travel', label: 'Travel' },
                          { id: 'Equipment', label: 'Equipment' },
                          { id: 'External', label: 'External Service' },
                          { id: 'Other', label: 'Other' }
                      ]}
                      selectedIds={expenseForm.category ? [expenseForm.category] : []}
                      onChange={ids => setExpenseForm({...expenseForm, category: ids[0] as any})}
                      placeholder="Select Category..."
                      multi={false}
                  />
              </div>
          </form>
      </Modal>

      {/* AI Optimization Modal */}
      <Modal
        isOpen={isOptimizationModalOpen}
        onClose={() => !isOptimizing && setIsOptimizationModalOpen(false)}
        title={
            <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-600" />
                AI Resource Optimization
            </div>
        }
        maxWidth="max-w-2xl"
        footer={
          !isOptimizing && optimizationSuggestions.length > 0 && (
            <div className="flex justify-between items-center w-full">
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  Proposed: <span className="text-gray-900">£{Math.round(optimizationSuggestions.reduce((a,b) => a + b.totalValue, 0))?.toLocaleString()}</span>
              </div>
              <div className="flex gap-4">
                  <button 
                    onClick={() => setIsOptimizationModalOpen(false)} 
                    className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleApplyOptimization} 
                    className="px-8 py-3 bg-purple-600 text-white rounded-2xl font-bold hover:bg-purple-700 shadow-xl shadow-purple-100 transition-all flex items-center gap-2 uppercase tracking-widest text-[10px]"
                  >
                      <Check className="w-4 h-4" /> Apply Allocation
                  </button>
              </div>
            </div>
          )
        }
      >
            {isOptimizing ? (
                <div className="flex flex-col items-center justify-center py-12">
                    <Loader2 className="w-10 h-10 text-blue-500 animate-spin mb-4" />
                    <p className="text-gray-600 font-medium">Analyzing budget and staff availability...</p>
                    <p className="text-gray-400 text-sm mt-1">Calculating optimal resource distribution.</p>
                </div>
            ) : optimizationSuggestions.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                    <p>Unable to find suitable optimization options within the remaining budget.</p>
                </div>
            ) : (
                <>
                    <div className="bg-blue-50 p-4 rounded-lg mb-6 text-sm text-blue-800 border border-blue-100">
                        <p className="font-semibold mb-1">Proposed Strategy:</p>
                        <p>Based on the remaining <strong>£{budgetVariance?.toLocaleString()}</strong>, the AI suggests allocating additional hours to the following team members to maximize delivery value while staying within budget.</p>
                    </div>

                    <div className="border rounded-lg overflow-hidden mb-6">
                        <table className="min-w-full text-sm">
                            <thead className="bg-gray-50 text-gray-500">
                                <tr>
                                    <th className="px-4 py-2 text-left">Staff Member</th>
                                    <th className="px-4 py-2 text-left">Role</th>
                                    <th className="px-4 py-2 text-right">Hours</th>
                                    <th className="px-4 py-2 text-right">Value</th>
                                    <th className="px-4 py-2 text-left pl-6">Reasoning</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {optimizationSuggestions.map((sugg, idx) => (
                                    <tr key={idx}>
                                        <td className="px-4 py-2 font-medium text-gray-900">{sugg.staffName}</td>
                                        <td className="px-4 py-2 text-gray-500">{sugg.role}</td>
                                        <td className="px-4 py-2 text-right font-medium">{sugg.hours}</td>
                                        <td className="px-4 py-2 text-right text-gray-600">£{Math.round(sugg.totalValue)?.toLocaleString()}</td>
                                        <td className="px-4 py-2 pl-6 text-xs text-gray-500">{sugg.reason}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
      </Modal>

    </PageLayout>
  );
};
