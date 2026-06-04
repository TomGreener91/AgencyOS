
import React, { useEffect, useState, useMemo } from 'react';
import { PageLayout } from '../components/Shared/Layout/PageLayout';
import { Card } from '../components/Shared/UI/Card';
import { StatCard } from '../components/Shared/UI/StatCard';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { Client, Project, Sector, Staff, ClientContact, Engagement, EngagementType, Permission, Quote } from '../types';
import { calculateApprovedProjectBudget } from '../utils/projectUtils';
import { 
  ArrowLeft, Building2, Mail, Phone, Globe, MapPin, 
  Plus, Filter, X, User, Calendar, MessageSquare, Briefcase, CheckCircle, Users,
  ChevronLeft, ChevronRight, Edit2, Archive, Clock
} from 'lucide-react';
import { Modal } from '../components/Shared/UI/Modal';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';
import { PageHeader } from '../components/Shared/UI/PageHeader';
import { SearchableSelect } from '../components/Shared/UI/SearchableSelect';

interface ClientDetailPageProps {
  clientId: string;
  onBack: () => void;
  onProjectClick: (projectId: string) => void;
  permissions: Permission | null;
}

type TimeFilter = 'all' | 'this_week' | 'this_month' | 'last_month' | 'this_year' | 'last_year';

const ENGAGEMENTS_PER_PAGE = 5;

export const ClientDetailPage: React.FC<ClientDetailPageProps> = ({ clientId, onBack, onProjectClick, permissions }) => {
  const isAdmin = permissions?.id === 'perm_admin';
  const canEditCRM = isAdmin || permissions?.access?.crm?.actions?.edit;
  const canManageCRM = isAdmin || permissions?.access?.crm?.actions?.manage;
  const canAddEngagement = isAdmin || permissions?.access?.engagements?.actions?.modify;
  const canAddProject = isAdmin || permissions?.access?.projects?.actions?.edit;
  const [client, setClient] = useState<Client | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter State
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [engagementPage, setEngagementPage] = useState(1);

  // Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isOppModalOpen, setIsOppModalOpen] = useState(false);
  const [isEngagementModalOpen, setIsEngagementModalOpen] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [processing, setProcessing] = useState(false);

  // Form States
  const [editForm, setEditForm] = useState<Partial<Client>>({});
  const [oppForm, setOppForm] = useState({
    name: '',
    description: '',
    startDate: new Date().toISOString().split('T')[0],
    dueDate: '',
    budget: 0
  });

  const [editingContact, setEditingContact] = useState<ClientContact | null>(null);
  const [contactForm, setContactForm] = useState<{
    name: string;
    role: string;
    email: string;
    phone: string;
    isPrimary: boolean;
  }>({ name: '', role: '', email: '', phone: '', isPrimary: false });

  const [engagementForm, setEngagementForm] = useState<{
    date: string;
    type: EngagementType;
    subject: string;
    notes: string;
    internalAttendeeIds: string[];
    selectedContactIds: string[]; // For picking external attendees
    externalAttendeeNames: string; // For manual entry if needed (fallback)
    actionItems: string;
  }>({
    date: new Date().toISOString().split('T')[0],
    type: 'Meeting',
    subject: '',
    notes: '',
    internalAttendeeIds: [],
    selectedContactIds: [],
    externalAttendeeNames: '',
    actionItems: ''
  });

  useEffect(() => {
    Promise.all([
      dataService.getClientById(clientId),
      dataService.getProjectsByClient(clientId),
      dataService.getSectors(),
      dataService.getStaff(),
      dataService.getEngagementsByClient(clientId),
      dataService.getQuotesByProject('all') // Or filter by client if we had that, but standard is all and we filter
    ]).then(([c, p, s, st, e, q]) => {
      setClient(c || null);
      if (c) setEditForm(c);
      setProjects(p);
      setSectors(s);
      setStaff(st);
      setEngagements(e);
      setQuotes(q);
      setLoading(false);
    });
  }, [clientId]);

  const handleUpdateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || processing) return;
    
    setProcessing(true);
    try {
      const updatedClient = { ...client, ...editForm } as Client;
      await dataService.updateClient(updatedClient);
      setClient(updatedClient);
      setIsEditModalOpen(false);
    } finally {
      setProcessing(false);
    }
  };

  const handleCreateOpportunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || processing) return;

    setProcessing(true);
    try {
      const newProject: Project = {
        id: `prj_${Date.now()}`,
        clientId: client.id,
        name: oppForm.name,
        description: oppForm.description,
        status: 'Lead',
        startDate: oppForm.startDate,
        dueDate: oppForm.dueDate,
        estimatedBudgetValue: Number(oppForm.budget),
        defaultUpliftMultiplier: 1.6
      };

      await dataService.addProject(newProject);
      setProjects([...projects, newProject]);
      setIsOppModalOpen(false);
      setOppForm({
        name: '',
        description: '',
        startDate: new Date().toISOString().split('T')[0],
        dueDate: '',
        budget: 0
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleLogEngagement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || processing) return;

    setProcessing(true);
    try {
      // Combine manual names with selected contact names
      const contacts = Array.isArray(client.contacts) ? client.contacts : [];
      const selectedContactNames = contacts
        .filter(c => engagementForm.selectedContactIds.includes(c.id))
        .map(c => c.name);
      
      const manualNames = engagementForm.externalAttendeeNames.split(',').map(s => s.trim()).filter(s => s);
      const finalExternalNames = [...new Set([...selectedContactNames, ...manualNames])];

      const newEngagement: Engagement = {
        id: `eng_${Date.now()}`,
        clientId: client.id,
        date: engagementForm.date,
        type: engagementForm.type,
        subject: engagementForm.subject,
        notes: engagementForm.notes,
        internalAttendeeIds: engagementForm.internalAttendeeIds,
        externalAttendeeNames: finalExternalNames,
        actionItems: engagementForm.actionItems
      };

      await dataService.addEngagement(newEngagement);
      // Add to top
      const newEngagementsList = [newEngagement, ...engagements];
      setEngagements(newEngagementsList);
      setIsEngagementModalOpen(false);
      
      // Reset form
      setEngagementForm({
          date: new Date().toISOString().split('T')[0],
          type: 'Meeting',
          subject: '',
          notes: '',
          internalAttendeeIds: [],
          selectedContactIds: [],
          externalAttendeeNames: '',
          actionItems: ''
      });
      // Reset to page 1
      setEngagementPage(1);
    } finally {
      setProcessing(false);
    }
  };

  const openContactModal = (contact?: ClientContact) => {
    if (contact) {
      setEditingContact(contact);
      setContactForm({
        name: contact.name,
        role: contact.role,
        email: contact.email,
        phone: contact.phone || '',
        isPrimary: contact.isPrimary
      });
    } else {
      setEditingContact(null);
      setContactForm({ name: '', role: '', email: '', phone: '', isPrimary: false });
    }
    setIsContactModalOpen(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || processing) return;

    setProcessing(true);
    try {
      const contacts = Array.isArray(client.contacts) ? client.contacts : [];
      let updatedContacts = [...contacts];

      if (editingContact) {
        // Edit
        updatedContacts = updatedContacts.map(c => c.id === editingContact.id ? { ...c, ...contactForm } : c);
      } else {
        // Add
        const newContact: ClientContact = {
          id: `cc_${Date.now()}`,
          name: contactForm.name,
          role: contactForm.role,
          email: contactForm.email,
          phone: contactForm.phone,
          isPrimary: contactForm.isPrimary,
          archived: false
        };
        updatedContacts.push(newContact);
      }

      const updatedClient = { ...client, contacts: updatedContacts };
      await dataService.updateClient(updatedClient);
      setClient(updatedClient);
      setEditForm(updatedClient); 
      setIsContactModalOpen(false);
    } finally {
      setProcessing(false);
    }
  };

  const handleArchiveContact = async (contactId: string) => {
    if (!client || processing) return;

    setProcessing(true);
    try {
      const contacts = Array.isArray(client.contacts) ? client.contacts : [];
      const updatedContacts = contacts.map(c => 
        c.id === contactId ? { ...c, archived: true } : c
      );
      const updatedClient = { ...client, contacts: updatedContacts };
      await dataService.updateClient(updatedClient);
      setClient(updatedClient);
      setEditForm(updatedClient);
    } finally {
      setProcessing(false);
    }
  };

  const toggleOwner = (staffId: string) => {
    const currentOwners = Array.isArray(editForm.ownerIds) ? editForm.ownerIds : [];
    if (currentOwners.includes(staffId)) {
      setEditForm({ ...editForm, ownerIds: currentOwners.filter(id => id !== staffId) });
    } else {
      setEditForm({ ...editForm, ownerIds: [...currentOwners, staffId] });
    }
  };

  const toggleInternalAttendee = (staffId: string) => {
    const current = engagementForm.internalAttendeeIds;
    if (current.includes(staffId)) {
        setEngagementForm({ ...engagementForm, internalAttendeeIds: current.filter(id => id !== staffId) });
    } else {
        setEngagementForm({ ...engagementForm, internalAttendeeIds: [...current, staffId] });
    }
  };

  const toggleContactSelection = (contactId: string) => {
    const current = engagementForm.selectedContactIds;
    if (current.includes(contactId)) {
        setEngagementForm({ ...engagementForm, selectedContactIds: current.filter(id => id !== contactId) });
    } else {
        setEngagementForm({ ...engagementForm, selectedContactIds: [...current, contactId] });
    }
  };

  // --- Filtering Logic ---
  const getDateRange = (filter: TimeFilter): { start: Date | null, end: Date | null } => {
    const now = new Date();
    const start = new Date(now);
    const end = new Date(now);

    switch(filter) {
      case 'this_week':
        const day = start.getDay();
        const diff = start.getDate() - day + (day === 0 ? -6 : 1); 
        start.setDate(diff);
        start.setHours(0,0,0,0);
        end.setDate(start.getDate() + 6);
        end.setHours(23,59,59,999);
        break;
      case 'this_month':
        start.setDate(1);
        start.setHours(0,0,0,0);
        end.setMonth(end.getMonth() + 1, 0);
        end.setHours(23,59,59,999);
        break;
      case 'last_month':
        start.setMonth(start.getMonth() - 1, 1);
        start.setHours(0,0,0,0);
        end.setDate(0); 
        end.setHours(23,59,59,999);
        break;
      case 'this_year':
        start.setMonth(0, 1);
        start.setHours(0,0,0,0);
        end.setMonth(11, 31);
        end.setHours(23,59,59,999);
        break;
      case 'last_year':
        start.setFullYear(start.getFullYear() - 1, 0, 1);
        start.setHours(0,0,0,0);
        end.setFullYear(end.getFullYear() - 1, 11, 31);
        end.setHours(23,59,59,999);
        break;
      case 'all':
        return { start: null, end: null };
    }
    return { start, end };
  };

  const filteredProjects = useMemo(() => {
    const { start, end } = getDateRange(timeFilter);
    if (!start || !end) return projects;

    return projects.filter(p => {
      const pStart = new Date(p.startDate);
      const pEnd = new Date(p.dueDate);
      return pStart <= end && pEnd >= start;
    });
  }, [projects, timeFilter]);

  // --- Pagination Logic ---
  const totalEngagementPages = Math.ceil(engagements.length / ENGAGEMENTS_PER_PAGE);
  const displayedEngagements = engagements.slice(
    (engagementPage - 1) * ENGAGEMENTS_PER_PAGE, 
    engagementPage * ENGAGEMENTS_PER_PAGE
  );


  if (loading) return <LoadingScreen message="Loading client details..." />;
  if (!client) return <div className="p-8">Client not found.</div>;

  const sectorName = sectors.find(s => s.id === client.sectorId)?.name || 'Unknown';
  const ownerIds = Array.isArray(client.ownerIds) ? client.ownerIds : [];
  const clientOwners = staff.filter(s => ownerIds.includes(s.id));
  const contacts = Array.isArray(client.contacts) ? client.contacts : [];
  const activeContacts = contacts.filter(c => !c.archived);
  const activeStaff = staff.filter(s => !s.archived);
  
  // Latest engagement for the header
  const latestEngagement = engagements.length > 0 ? engagements[0].date : null;

  // --- Calculations for Info Bursts ---
  const totalProjects = filteredProjects.length;
  
  // Won: Active or Closed(Won)
  const wonProjects = filteredProjects.filter(p => p.status === 'Active' || (p.status === 'Closed' && p.closureType === 'Won'));
  const lostProjects = filteredProjects.filter(p => p.status === 'Closed' && p.closureType === 'Lost');
  const activeProjects = filteredProjects.filter(p => p.status === 'Active');
  const upcomingProjects = filteredProjects.filter(p => ['Lead', 'Quoting'].includes(p.status));
  
  // 1. Lifetime Revenue (Total Won - Approved Budget)
  const totalRevenue = wonProjects.reduce((sum, p) => {
    const projectQuotes = quotes.filter(q => q.projectId === p.id);
    return sum + calculateApprovedProjectBudget(projectQuotes);
  }, 0);
  
  // 2. Win Rate (Won / (Won + Lost))
  // Ignore active/pipeline for Win Rate as they are undecided
  const settledProjectsCount = wonProjects.length + lostProjects.length;
  const winRate = settledProjectsCount > 0 ? Math.round((wonProjects.length / settledProjectsCount) * 100) : 0;
  
  // 3. Pipeline Value (Approved Budget of Active projects)
  const approvedPipelineValue = activeProjects.reduce((sum, p) => {
    const projectQuotes = quotes.filter(q => q.projectId === p.id);
    return sum + calculateApprovedProjectBudget(projectQuotes);
  }, 0);
  
  // 4. Estimated Upcoming (Estimated Budget of Leads)
  const estimatedUpcomingValue = upcomingProjects.reduce((sum, p) => sum + (p.estimatedBudgetValue || 0), 0);
  
  // 5. Avg Project Cost (Won)
  const avgProjectValue = wonProjects.length > 0 ? totalRevenue / wonProjects.length : 0;


  const statusData = [
    { name: 'Active', value: activeProjects.length, color: '#22c55e' }, 
    { name: 'Won', value: filteredProjects.filter(p => p.status === 'Closed' && p.closureType === 'Won').length, color: '#64748b' }, 
    { name: 'Lost', value: lostProjects.length, color: '#ef4444' }, 
    { name: 'Pipeline', value: upcomingProjects.length, color: '#f59e0b' }, 
  ].filter(d => d.value > 0);

  return (
    <PageLayout className="relative"
      header={
        <div className="space-y-4">
          {/* Navigation */}
          <button 
            onClick={onBack}
            className="flex items-center text-sm text-gray-500 hover:text-gray-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Back to Directory
          </button>

          {/* Header */}
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="flex items-center gap-4">
              <div className={`w-16 h-16 rounded-lg flex items-center justify-center border shrink-0 ${client.type === 'Person' ? 'bg-purple-100 border-purple-200' : 'bg-blue-100 border-blue-200'}`}>
                 {client.type === 'Person' ? <User className="w-8 h-8 text-purple-600" /> : <Building2 className="w-8 h-8 text-blue-600" />}
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">{client.name}</h1>
                <div className="flex flex-wrap items-center gap-3 mt-1">
                  <span className="text-gray-500 font-medium">{sectorName}</span>
                  <Badge variant={client.status === 'Active' ? 'success' : 'neutral'}>
                    {client.status}
                  </Badge>
                  {latestEngagement && (
                    <div className="flex items-center text-amber-700 bg-amber-50 px-2 py-0.5 rounded text-xs font-medium border border-amber-100">
                        <Clock className="w-3 h-3 mr-1 shrink-0" />
                        Last engaged: {new Date(latestEngagement).toLocaleDateString('en-GB')}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full lg:w-auto">
               {/* Time Filter */}
               <div className="flex items-center bg-white border border-gray-300 rounded-lg p-1 px-2 shadow-sm sm:mr-2 w-full sm:w-auto">
                 <Filter className="w-4 h-4 text-gray-400 mr-2 shrink-0" />
                 <select 
                   className="bg-transparent border-none text-sm font-medium text-gray-700 focus:ring-0 cursor-pointer py-1 w-full"
                   value={timeFilter}
                   onChange={(e) => setTimeFilter(e.target.value as TimeFilter)}
                 >
                   <option value="all">All Time</option>
                   <option value="this_week">This Week</option>
                   <option value="this_month">This Month</option>
                   <option value="last_month">Last Month</option>
                   <option value="this_year">This Year</option>
                   <option value="last_year">Last Year</option>
                 </select>
               </div>

               {canEditCRM && (
                 <button 
                   onClick={() => setIsEditModalOpen(true)}
                   className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 text-gray-700 transition-colors w-full sm:w-auto text-center"
                 >
                   Edit Details
                 </button>
               )}
               {canAddProject && (
                 <button 
                   onClick={() => setIsOppModalOpen(true)}
                   className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors w-full sm:w-auto text-center"
                 >
                   Create Opportunity
                 </button>
               )}
            </div>
          </div>
        </div>
      }
    >
      {/* Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* Left Column: Stats & Projects (2/3 width) */}
        <div className="xl:col-span-2 space-y-6">
          
          {/* Info Bursts / KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
             <StatCard 
                color="blue"
                title={timeFilter === 'all' ? 'Lifetime Revenue' : 'Period Revenue'}
                value={`£${totalRevenue?.toLocaleString()}`}
             />
             <StatCard 
                color="green"
                title="Win Rate"
                value={`${winRate}%`}
             />
             <StatCard 
                color="indigo"
                title="Active Value"
                value={`£${approvedPipelineValue?.toLocaleString()}`}
             />
             <StatCard 
                color="amber"
                title="Est. Pipeline"
                value={`£${estimatedUpcomingValue?.toLocaleString()}`}
             />
             <StatCard 
                color="purple"
                title="Avg. Project"
                value={`£${avgProjectValue?.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
             />
          </div>

          <Card title={`Project History ${timeFilter !== 'all' ? '(Filtered)' : ''}`}>
            <div className="overflow-x-auto overflow-y-hidden no-scrollbar">
              <table className="min-w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-500 font-medium border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3">Project Name</th>
                    <th className="px-4 py-3">Timeline</th>
                    <th className="px-4 py-3">Value</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredProjects.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No projects found for this period.</td></tr>
                  ) : (
                    filteredProjects.map(p => {
                      const projectQuotes = quotes.filter(q => q.projectId === p.id);
                      const approvedBudget = calculateApprovedProjectBudget(projectQuotes);
                      const isSecure = p.status === 'Active' || p.status === 'Closed';
                      const displayValue = isSecure ? approvedBudget : (p.estimatedBudgetValue || 0);
                      
                      return (
                        <tr 
                          key={p.id} 
                          className="hover:bg-gray-50 cursor-pointer transition-colors"
                          onClick={() => onProjectClick(p.id)}
                        >
                          <td className="px-4 py-3 font-medium text-blue-600 hover:underline">{p.name}</td>
                          <td className="px-4 py-3 text-gray-600">{new Date(p.startDate).toLocaleDateString('en-GB')} — {new Date(p.dueDate).toLocaleDateString('en-GB')}</td>
                          <td className="px-4 py-3 text-gray-900 font-medium">
                             £{displayValue?.toLocaleString()}
                             {!isSecure && <span className="text-xs text-gray-400 ml-1">(Est)</span>}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={
                              p.status === 'Active' ? 'success' : 
                              p.status === 'Closed' ? (p.closureType === 'Won' ? 'neutral' : 'danger') : 'warning'
                            }>
                              {p.status === 'Closed' && p.closureType ? `${p.status} (${p.closureType})` : p.status}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Engagement History - New Section */}
          <Card 
            title="Engagement History" 
            action={
                canAddEngagement && (
                  <button onClick={() => setIsEngagementModalOpen(true)} className="text-sm bg-blue-50 text-blue-700 hover:bg-blue-100 px-3 py-1 rounded-lg flex items-center font-medium transition-colors">
                      <MessageSquare className="w-3 h-3 mr-1.5" /> Log Engagement
                  </button>
                )
            }
          >
             <div className="relative border-l-2 border-gray-100 ml-4 space-y-8 py-2">
                 {displayedEngagements.map(eng => {
                    return (
                        <div key={eng.id} className="ml-10 relative">
                            <span className={`absolute -left-[56px] flex h-8 w-8 items-center justify-center rounded-full ring-4 ring-white ${eng.type === 'Meeting' ? 'bg-blue-100 text-blue-600' : eng.type === 'Call' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                                {eng.type === 'Meeting' ? <Users className="h-4 w-4" /> : eng.type === 'Call' ? <Phone className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
                            </span>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start mb-2">
                                <div>
                                    <h4 className="text-sm font-bold text-gray-900 leading-tight">{eng.subject}</h4>
                                    <p className="text-[11px] text-gray-500">{new Date(eng.date).toLocaleDateString('en-GB')} • {eng.type}</p>
                                </div>
                                <div className="flex -space-x-1.5 overflow-hidden sm:mb-0 mb-2">
                                    {(Array.isArray(eng.internalAttendeeIds) ? staff.filter(s => eng.internalAttendeeIds.includes(s.id)) : []).map(s => (
                                        <div key={s.id} title={s.fullName} className="inline-block h-6 w-6 rounded-full ring-2 ring-white bg-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-600">
                                            {s.fullName.slice(0,1)}
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="bg-gray-50/80 rounded-xl p-4 text-sm text-gray-700 mb-3 border border-gray-100/50">
                                <p className="leading-relaxed">{eng.notes}</p>
                            </div>
                            {eng.actionItems && (
                                <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50/50 p-3 rounded-lg border border-amber-100/50 mb-3">
                                    <CheckCircle className="w-3.5 h-3.5 mt-0.5 text-amber-500" />
                                    <span><strong>Action:</strong> {eng.actionItems}</span>
                                </div>
                            )}
                            {Array.isArray(eng.externalAttendeeNames) && eng.externalAttendeeNames.length > 0 && (
                                <p className="text-[11px] text-gray-400 font-medium">With: {eng.externalAttendeeNames.join(', ')}</p>
                            )}
                        </div>
                    );
                 })}
                 {engagements.length === 0 && (
                    <div className="ml-10 text-sm text-gray-500 italic">No engagements logged yet.</div>
                 )}
             </div>
             
             {/* Pagination Controls */}
             {totalEngagementPages > 1 && (
                <div className="flex justify-center items-center mt-4 gap-2 border-t border-gray-100 pt-4">
                    <button 
                        onClick={() => setEngagementPage(p => Math.max(1, p - 1))}
                        disabled={engagementPage === 1}
                        className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                        <ChevronLeft className="w-4 h-4 text-gray-600" />
                    </button>
                    <span className="text-xs text-gray-500 font-medium">Page {engagementPage} of {totalEngagementPages}</span>
                    <button 
                        onClick={() => setEngagementPage(p => Math.min(totalEngagementPages, p + 1))}
                        disabled={engagementPage === totalEngagementPages}
                        className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                        <ChevronRight className="w-4 h-4 text-gray-600" />
                    </button>
                </div>
             )}
          </Card>
        </div>

        {/* Right Column: Info & Analytics (1/3 width) */}
        <div className="space-y-6">
          <Card title="Client Details">
             <div className="space-y-4">
                <div className="flex items-start gap-3">
                   <Mail className="w-5 h-5 text-gray-400 mt-0.5" />
                   <div>
                      <div className="text-xs text-gray-500">Email Address</div>
                      <a href={`mailto:${client.contactEmail}`} className="text-sm font-medium text-blue-600 hover:underline">
                        {client.contactEmail}
                      </a>
                   </div>
                </div>
                <div className="flex items-start gap-3">
                   <Phone className="w-5 h-5 text-gray-400 mt-0.5" />
                   <div>
                      <div className="text-xs text-gray-500">Phone Number</div>
                      <div className="text-sm font-medium text-gray-900">+1 (555) 123-4567</div>
                   </div>
                </div>
                <div className="flex items-start gap-3">
                   <Globe className="w-5 h-5 text-gray-400 mt-0.5" />
                   <div>
                      <div className="text-xs text-gray-500">Website</div>
                      <div className="text-sm font-medium text-blue-600 hover:underline cursor-pointer">www.example.com</div>
                   </div>
                </div>
                <div className="flex items-start gap-3">
                   <MapPin className="w-5 h-5 text-gray-400 mt-0.5" />
                   <div>
                      <div className="text-xs text-gray-500">Headquarters</div>
                      <div className="text-sm font-medium text-gray-900">New York, NY</div>
                   </div>
                </div>
             </div>
             
             <hr className="my-4 border-gray-100" />
             
             <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
               <div className="text-xs text-gray-500 mb-2 font-medium uppercase">Internal Owner(s)</div>
               <div className="flex flex-col gap-2">
                 {clientOwners.length > 0 ? clientOwners.map(owner => (
                   <div key={owner.id} className="flex items-center gap-2">
                     <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-700 border border-indigo-200">
                       {owner.fullName.split(' ').map(n=>n[0]).join('')}
                     </div>
                     <span className="text-sm text-gray-700">
                        {owner.fullName} <span className="text-xs text-gray-400">({owner.jobTitle})</span>
                        {owner.archived && <span className="ml-1 text-xs text-red-400 font-semibold">(Archived)</span>}
                     </span>
                   </div>
                 )) : (
                   <span className="text-sm text-gray-400 italic">No internal owner assigned.</span>
                 )}
               </div>
             </div>
          </Card>

          {client.type === 'Company' && (
              <Card 
                title="Key Contacts"
                action={
                    canEditCRM && (
                      <button onClick={() => openContactModal()} className="p-1 hover:bg-gray-100 rounded-full text-blue-600">
                          <Plus className="w-4 h-4" />
                      </button>
                    )
                }
              >
                  <div className="space-y-3">
                      {activeContacts.map(contact => (
                          <div key={contact.id} className="flex justify-between items-start group p-2 rounded hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
                              <div>
                                  <div className="font-medium text-gray-900 text-sm">{contact.name} {contact.isPrimary && <span className="text-[10px] text-blue-600 bg-blue-50 px-1 rounded border border-blue-100 ml-1">Primary</span>}</div>
                                  <div className="text-xs text-gray-500">{contact.role}</div>
                                  <a href={`mailto:${contact.email}`} className="text-xs text-blue-600 hover:underline block mt-0.5">{contact.email}</a>
                              </div>
                              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                {canEditCRM && (
                                  <>
                                    <button onClick={() => openContactModal(contact)} className="p-1 text-gray-400 hover:text-blue-600">
                                        <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button onClick={() => handleArchiveContact(contact.id)} className="p-1 text-gray-400 hover:text-red-500" title="Archive Contact">
                                        <Archive className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                          </div>
                      ))}
                      {activeContacts.length === 0 && (
                          <div className="text-sm text-gray-400 italic">No active contacts.</div>
                      )}
                  </div>
              </Card>
          )}

          <Card title="Project Distribution">
            <div className="h-64 w-full">
               <ResponsiveContainer width="100%" height="100%">
                 <PieChart>
                   <Pie
                     data={statusData}
                     cx="50%"
                     cy="50%"
                     innerRadius={50}
                     outerRadius={70}
                     paddingAngle={5}
                     dataKey="value"
                   >
                     {statusData.map((entry, index) => (
                       <Cell key={`cell-${index}`} fill={entry.color} />
                     ))}
                   </Pie>
                   <Tooltip />
                   <Legend verticalAlign="bottom" height={36}/>
                 </PieChart>
               </ResponsiveContainer>
            </div>
            {totalProjects === 0 && (
               <div className="text-center text-xs text-gray-400 mt-[-20px] pb-4">No data to display</div>
            )}
          </Card>
        </div>
      </div>

      {/* Edit Client Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit Client"
        maxWidth="max-w-xl"
        footer={
          <div className="flex justify-end gap-3 w-full">
            <button 
              type="button" 
              onClick={() => setIsEditModalOpen(false)}
              className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
            >
              Cancel
            </button>
            <button 
              form="edit-client-form"
              type="submit" 
              disabled={processing}
              className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all uppercase tracking-widest text-[10px] disabled:opacity-50"
            >
              {processing ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        }
      >
        <form id="edit-client-form" onSubmit={handleUpdateClient} className="space-y-6">
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Company Name</label>
            <input 
              required
              type="text"
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              value={editForm.name || ''}
              onChange={e => setEditForm({ ...editForm, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <SearchableSelect
                label="Sector"
                placeholder="Select Sector..."
                options={sectors.map(s => ({ id: s.id, label: s.name }))}
                selectedIds={editForm.sectorId ? [editForm.sectorId] : []}
                multi={false}
                onChange={(ids) => setEditForm({ ...editForm, sectorId: ids[0] || '' })}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Status</label>
              <select 
                className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                value={editForm.status || 'Active'}
                onChange={e => setEditForm({ ...editForm, status: e.target.value as 'Active' | 'Prospect' })}
              >
                <option value="Active">Active</option>
                <option value="Prospect">Prospect</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Contact Email</label>
            <input 
              required
              type="email"
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              value={editForm.contactEmail || ''}
              onChange={e => setEditForm({ ...editForm, contactEmail: e.target.value })}
            />
          </div>

          {/* Internal Owners Selection */}
          <div>
            <SearchableSelect
              label="Internal Owner(s)"
              placeholder="Search team members..."
              options={activeStaff.map(s => ({ id: s.id, label: s.fullName, subLabel: s.jobTitle }))}
              selectedIds={Array.isArray(editForm.ownerIds) ? editForm.ownerIds : []}
              multi={true}
              onChange={(ids) => setEditForm({ ...editForm, ownerIds: ids })}
            />
            <p className="text-[10px] text-gray-400 mt-2 font-bold uppercase tracking-tight">Select staff members responsible for this account.</p>
          </div>
        </form>
      </Modal>

      {/* New Opportunity Modal */}
      <Modal
        isOpen={isOppModalOpen}
        onClose={() => setIsOppModalOpen(false)}
        title="Create Opportunity"
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-3 w-full">
            <button 
              type="button" 
              onClick={() => setIsOppModalOpen(false)}
              className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
            >
              Cancel
            </button>
            <button 
              form="new-opportunity-form"
              disabled={processing}
              type="submit" 
              className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all uppercase tracking-widest text-[10px] disabled:opacity-50 flex items-center"
            >
              <Plus className="w-4 h-4 mr-2" /> {processing ? 'Creating...' : 'Create Lead'}
            </button>
          </div>
        }
      >
        <form id="new-opportunity-form" onSubmit={handleCreateOpportunity} className="space-y-6">
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Opportunity Name</label>
            <input 
              required
              type="text"
              placeholder="e.g. Q1 Marketing Campaign"
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              value={oppForm.name}
              onChange={e => setOppForm({ ...oppForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Description</label>
            <textarea 
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all h-32 resize-none"
              placeholder="Brief details about the project scope..."
              value={oppForm.description}
              onChange={e => setOppForm({ ...oppForm, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
             <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Est. Start</label>
                <input 
                  type="date"
                  className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  value={oppForm.startDate}
                  onChange={e => setOppForm({ ...oppForm, startDate: e.target.value })}
                />
             </div>
             <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Target End</label>
                <input 
                  type="date"
                  className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  value={oppForm.dueDate}
                  onChange={e => setOppForm({ ...oppForm, dueDate: e.target.value })}
                />
             </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Estimated Budget (£)</label>
            <input 
              type="number"
              min="0"
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              value={oppForm.budget}
              onChange={e => setOppForm({ ...oppForm, budget: parseFloat(e.target.value) })}
            />
          </div>
        </form>
      </Modal>

      {/* Log Engagement Modal */}
      <Modal
        isOpen={isEngagementModalOpen}
        onClose={() => setIsEngagementModalOpen(false)}
        title="Log Engagement"
        maxWidth="max-w-lg"
        footer={
          <div className="flex justify-end gap-3 w-full">
            <button 
              type="button" 
              onClick={() => setIsEngagementModalOpen(false)}
              className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
            >
              Cancel
            </button>
            <button 
              form="engagement-form"
              disabled={processing}
              type="submit" 
              className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all uppercase tracking-widest text-[10px] disabled:opacity-50"
            >
              {processing ? 'Logging...' : 'Record History'}
            </button>
          </div>
        }
      >
        <form id="engagement-form" onSubmit={handleLogEngagement} className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Date</label>
                <input 
                    required
                    type="date"
                    className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    value={engagementForm.date}
                    onChange={e => setEngagementForm({...engagementForm, date: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Type</label>
                <select
                    className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    value={engagementForm.type}
                    onChange={e => setEngagementForm({...engagementForm, type: e.target.value as EngagementType})}
                >
                    <option value="Meeting">Meeting</option>
                    <option value="Call">Call</option>
                    <option value="Email">Email</option>
                    <option value="Workshop">Workshop</option>
                    <option value="Other">Other</option>
                </select>
              </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Subject / Reference</label>
            <input 
              required
              type="text"
              placeholder="e.g. Q1 Strategy Sync"
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              value={engagementForm.subject}
              onChange={e => setEngagementForm({...engagementForm, subject: e.target.value})}
            />
          </div>
          
          {/* External Attendees (Searchable Select) */}
          <div>
            <SearchableSelect
              label="Client Side Attendees"
              placeholder="Search client contacts..."
              options={activeContacts.map(c => ({ id: c.id, label: c.name, subLabel: c.role }))}
              selectedIds={engagementForm.selectedContactIds}
              multi={true}
              onChange={(ids) => setEngagementForm({...engagementForm, selectedContactIds: ids})}
            />
            
            <div className="mt-3">
              <input 
                type="text"
                placeholder="Other names (comma separated)..."
                className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm"
                value={engagementForm.externalAttendeeNames}
                onChange={e => setEngagementForm({...engagementForm, externalAttendeeNames: e.target.value})}
              />
            </div>
          </div>

          <div>
            <SearchableSelect
              label="Internal Host(s)"
              placeholder="Search team members..."
              options={activeStaff.map(s => ({ id: s.id, label: s.fullName, subLabel: s.jobTitle }))}
              selectedIds={engagementForm.internalAttendeeIds}
              multi={true}
              onChange={(ids) => setEngagementForm({...engagementForm, internalAttendeeIds: ids})}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Meeting Notes / Summary</label>
            <textarea 
              required
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all h-32 resize-none"
              value={engagementForm.notes}
              onChange={e => setEngagementForm({...engagementForm, notes: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Agreed Action Items</label>
            <input 
              type="text"
              placeholder="e.g. Send quote by Friday"
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              value={engagementForm.actionItems}
              onChange={e => setEngagementForm({...engagementForm, actionItems: e.target.value})}
            />
          </div>
        </form>
      </Modal>

      {/* Add/Edit Contact Modal */}
      <Modal
        isOpen={isContactModalOpen}
        onClose={() => setIsContactModalOpen(false)}
        title={editingContact ? 'Edit Contact' : 'Add New Contact'}
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-3 w-full">
            <button 
              type="button" 
              onClick={() => setIsContactModalOpen(false)}
              className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
            >
              Cancel
            </button>
            <button 
              form="contact-form"
              disabled={processing}
              type="submit" 
              className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all uppercase tracking-widest text-[10px] disabled:opacity-50"
            >
              {processing ? 'Saving...' : (editingContact ? 'Update Contact' : 'Register Contact')}
            </button>
          </div>
        }
      >
        <form id="contact-form" onSubmit={handleSaveContact} className="space-y-6">
            <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Full Name</label>
                <input 
                    required
                    type="text"
                    className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                    placeholder="e.g. Sarah Jenkins"
                    value={contactForm.name}
                    onChange={e => setContactForm({...contactForm, name: e.target.value})}
                />
            </div>
            <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Professional Role</label>
                <input 
                    required
                    type="text"
                    className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                    placeholder="e.g. CTO / Head of Marketing"
                    value={contactForm.role}
                    onChange={e => setContactForm({...contactForm, role: e.target.value})}
                />
            </div>
            <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Email Address</label>
                <input 
                    required
                    type="email"
                    className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                    placeholder="s.jenkins@client.com"
                    value={contactForm.email}
                    onChange={e => setContactForm({...contactForm, email: e.target.value})}
                />
            </div>
            <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Direct Phone (Optional)</label>
                <input 
                    type="tel"
                    className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                    placeholder="+44 (0) ..."
                    value={contactForm.phone}
                    onChange={e => setContactForm({...contactForm, phone: e.target.value})}
                />
            </div>
            <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-2xl border border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors group">
                <input 
                    type="checkbox"
                    className="w-5 h-5 rounded-lg text-blue-600 focus:ring-blue-500 border-gray-200"
                    checked={contactForm.isPrimary}
                    onChange={e => setContactForm({...contactForm, isPrimary: e.target.checked})}
                />
                <div className="flex flex-col">
                    <span className="text-sm font-bold text-gray-900 leading-tight">Primary Contact</span>
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">Main point of contact for this entity</span>
                </div>
            </label>
        </form>
      </Modal>

    </PageLayout>
  );
};
