
import React, { useEffect, useState, useMemo } from 'react';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { Client, Project, Sector, Staff, ClientContact, Engagement, EngagementType, PermissionId, Quote } from '../types';
import { calculateApprovedProjectBudget } from '../utils/projectUtils';
import { 
  ArrowLeft, Building2, Mail, Phone, Globe, MapPin, 
  Plus, Filter, X, User, Calendar, MessageSquare, Briefcase, CheckCircle, Users,
  ChevronLeft, ChevronRight, Edit2, Archive, Clock
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';

interface ClientDetailPageProps {
  clientId: string;
  onBack: () => void;
  onProjectClick: (projectId: string) => void;
  permissions: PermissionId[];
}

type TimeFilter = 'all' | 'this_week' | 'this_month' | 'last_month' | 'this_year' | 'last_year';

const ENGAGEMENTS_PER_PAGE = 5;

export const ClientDetailPage: React.FC<ClientDetailPageProps> = ({ clientId, onBack, onProjectClick, permissions }) => {
  const canManage = permissions.includes('manage_crm') || permissions.includes('admin');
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
    if (!window.confirm("Are you sure you want to archive this contact? They will be hidden from new selections but preserved in history.")) return;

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
    <div className="space-y-6 pb-20 relative">
      {/* Navigation */}
      <button 
        onClick={onBack}
        className="flex items-center text-sm text-gray-500 hover:text-gray-900 mb-4 transition-colors"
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

           {canManage && (
             <button 
               onClick={() => setIsEditModalOpen(true)}
               className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 text-gray-700 transition-colors w-full sm:w-auto text-center"
             >
               Edit Details
             </button>
           )}
           {canManage && (
             <button 
               onClick={() => setIsOppModalOpen(true)}
               className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors w-full sm:w-auto text-center"
             >
               Create Opportunity
             </button>
           )}
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* Left Column: Stats & Projects (2/3 width) */}
        <div className="xl:col-span-2 space-y-6">
          
          {/* Info Bursts / KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
             <Card className="p-3 flex flex-col justify-center border-l-4 border-l-blue-500">
                <div className="text-gray-500 text-[10px] font-bold uppercase tracking-wide mb-1 truncate">
                   {timeFilter === 'all' ? 'Lifetime Revenue' : 'Period Revenue'}
                </div>
                <div className="text-lg font-bold text-gray-900">£{totalRevenue?.toLocaleString()}</div>
             </Card>
             <Card className="p-3 flex flex-col justify-center border-l-4 border-l-green-500">
                <div className="text-gray-500 text-[10px] font-bold uppercase tracking-wide mb-1 truncate">Win Rate</div>
                <div className="text-lg font-bold text-gray-900">{winRate}%</div>
             </Card>
             <Card className="p-3 flex flex-col justify-center border-l-4 border-l-indigo-500">
                <div className="text-gray-500 text-[10px] font-bold uppercase tracking-wide mb-1 truncate" title="Pipeline Value (Approved)">Active Value</div>
                <div className="text-lg font-bold text-gray-900">£{approvedPipelineValue?.toLocaleString()}</div>
             </Card>
             <Card className="p-3 flex flex-col justify-center border-l-4 border-l-amber-500">
                <div className="text-gray-500 text-[10px] font-bold uppercase tracking-wide mb-1 truncate" title="Estimated Upcoming">Est. Pipeline</div>
                <div className="text-lg font-bold text-gray-900">£{estimatedUpcomingValue?.toLocaleString()}</div>
             </Card>
             <Card className="p-3 flex flex-col justify-center border-l-4 border-l-purple-500">
                <div className="text-gray-500 text-[10px] font-bold uppercase tracking-wide mb-1 truncate">Avg. Project</div>
                <div className="text-lg font-bold text-gray-900">£{avgProjectValue?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
             </Card>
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
                canManage && (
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
                    canManage && (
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
                                {canManage && (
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
      {isEditModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-y-auto animate-scale-in">
            <div className="flex justify-between items-center mb-4">
               <h3 className="text-lg font-bold">Edit Client</h3>
               <button onClick={() => setIsEditModalOpen(false)}><X className="w-5 h-5 text-gray-400 hover:text-gray-600" /></button>
            </div>
            <form onSubmit={handleUpdateClient} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Company Name</label>
                <input 
                  required
                  type="text"
                  className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                  value={editForm.name || ''}
                  onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sector</label>
                  <select 
                    className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                    value={editForm.sectorId || ''}
                    onChange={e => setEditForm({ ...editForm, sectorId: e.target.value })}
                  >
                    {sectors.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select 
                    className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                    value={editForm.status || 'Active'}
                    onChange={e => setEditForm({ ...editForm, status: e.target.value as 'Active' | 'Prospect' })}
                  >
                    <option value="Active">Active</option>
                    <option value="Prospect">Prospect</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Contact Email</label>
                <input 
                  required
                  type="email"
                  className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                  value={editForm.contactEmail || ''}
                  onChange={e => setEditForm({ ...editForm, contactEmail: e.target.value })}
                />
              </div>

              {/* Internal Owners Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Internal Owner(s)</label>
                <div className="border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto space-y-2 bg-gray-50">
                  {activeStaff.map(member => (
                    <label key={member.id} className="flex items-center gap-3 p-2 bg-white rounded border border-gray-100 hover:bg-blue-50 cursor-pointer transition-colors">
                      <input 
                        type="checkbox"
                        className="rounded text-blue-600 focus:ring-blue-500"
                        checked={Array.isArray(editForm.ownerIds) ? editForm.ownerIds.includes(member.id) : false}
                        onChange={() => toggleOwner(member.id)}
                      />
                      <div className="flex items-center gap-2">
                         <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-xs text-slate-600 border border-slate-200">
                             {member.fullName.slice(0,2).toUpperCase()}
                         </div>
                         <div className="text-sm">
                           <span className="font-medium text-gray-900">{member.fullName}</span>
                           <span className="text-gray-400 ml-1 text-xs">({member.jobTitle})</span>
                         </div>
                      </div>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-1">Select staff members responsible for this account.</p>
              </div>

              <div className="flex justify-end pt-4 border-t border-gray-100">
                <button 
                  type="submit" 
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Opportunity Modal */}
      {isOppModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-xl animate-scale-in">
            <div className="flex justify-between items-center mb-4">
               <h3 className="text-lg font-bold">Create Opportunity</h3>
               <button onClick={() => setIsOppModalOpen(false)}><X className="w-5 h-5 text-gray-400 hover:text-gray-600" /></button>
            </div>
            <form onSubmit={handleCreateOpportunity} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Opportunity Name</label>
                <input 
                  required
                  type="text"
                  placeholder="e.g. Q1 Marketing Campaign"
                  className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                  value={oppForm.name}
                  onChange={e => setOppForm({ ...oppForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea 
                  className="w-full border border-gray-300 rounded-lg p-2 h-24 resize-none focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="Brief details about the project scope..."
                  value={oppForm.description}
                  onChange={e => setOppForm({ ...oppForm, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Est. Start Date</label>
                    <input 
                      type="date"
                      className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                      value={oppForm.startDate}
                      onChange={e => setOppForm({ ...oppForm, startDate: e.target.value })}
                    />
                 </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Target Due Date</label>
                    <input 
                      type="date"
                      className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                      value={oppForm.dueDate}
                      onChange={e => setOppForm({ ...oppForm, dueDate: e.target.value })}
                    />
                 </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Estimated Budget (£)</label>
                <input 
                  type="number"
                  min="0"
                  className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                  value={oppForm.budget}
                  onChange={e => setOppForm({ ...oppForm, budget: parseFloat(e.target.value) })}
                />
              </div>
              <div className="flex justify-end pt-4">
                <button 
                  disabled={processing}
                  type="submit" 
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 flex items-center transition-colors disabled:opacity-50"
                >
                  <Plus className="w-4 h-4 mr-2" /> {processing ? 'Creating...' : 'Create Opportunity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Engagement Modal */}
      {isEngagementModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-y-auto animate-scale-in">
            <div className="flex justify-between items-center mb-4">
               <h3 className="text-lg font-bold">Log Engagement</h3>
               <button onClick={() => setIsEngagementModalOpen(false)}><X className="w-5 h-5 text-gray-400 hover:text-gray-600" /></button>
            </div>
            <form onSubmit={handleLogEngagement} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                    <input 
                        required
                        type="date"
                        className="w-full border border-gray-300 rounded-lg p-2"
                        value={engagementForm.date}
                        onChange={e => setEngagementForm({...engagementForm, date: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                    <select
                        className="w-full border border-gray-300 rounded-lg p-2"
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
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                <input 
                  required
                  type="text"
                  placeholder="e.g. Q1 Strategy Sync"
                  className="w-full border border-gray-300 rounded-lg p-2"
                  value={engagementForm.subject}
                  onChange={e => setEngagementForm({...engagementForm, subject: e.target.value})}
                />
              </div>
              
              {/* External Attendees (Key Contacts Checkboxes) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Client Attendees</label>
                {activeContacts.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                        {activeContacts.map(c => (
                            <label key={c.id} className="flex items-center gap-2 p-2 border rounded cursor-pointer hover:bg-gray-50 text-sm">
                                <input 
                                    type="checkbox"
                                    checked={engagementForm.selectedContactIds.includes(c.id)}
                                    onChange={() => toggleContactSelection(c.id)}
                                    className="rounded text-blue-600 focus:ring-blue-500"
                                />
                                <span className="truncate">{c.name}</span>
                            </label>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-gray-400 italic mb-2">No key contacts available. Add some to the client first.</p>
                )}
                
                <input 
                  type="text"
                  placeholder="Or enter other names manually (comma separated)..."
                  className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                  value={engagementForm.externalAttendeeNames}
                  onChange={e => setEngagementForm({...engagementForm, externalAttendeeNames: e.target.value})}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Internal Attendees</label>
                <div className="flex flex-wrap gap-2">
                    {activeStaff.map(s => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleInternalAttendee(s.id)}
                            className={`px-2 py-1 text-xs rounded-full border ${engagementForm.internalAttendeeIds.includes(s.id) ? 'bg-blue-100 border-blue-300 text-blue-700' : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'}`}
                        >
                            {s.fullName}
                        </button>
                    ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea 
                  required
                  className="w-full border border-gray-300 rounded-lg p-2 h-20 resize-none"
                  value={engagementForm.notes}
                  onChange={e => setEngagementForm({...engagementForm, notes: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Action Items (Optional)</label>
                <input 
                  type="text"
                  className="w-full border border-gray-300 rounded-lg p-2"
                  value={engagementForm.actionItems}
                  onChange={e => setEngagementForm({...engagementForm, actionItems: e.target.value})}
                />
              </div>
              <div className="flex justify-end pt-4">
                <button 
                  disabled={processing}
                  type="submit" 
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  {processing ? 'Logging...' : 'Log Engagement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Contact Modal */}
      {isContactModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-xl w-full max-w-md p-6 shadow-xl animate-scale-in">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-bold">{editingContact ? 'Edit Contact' : 'Add New Contact'}</h3>
                    <button onClick={() => setIsContactModalOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                </div>
                <form onSubmit={handleSaveContact} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                        <input 
                            required
                            type="text"
                            className="w-full border border-gray-300 rounded-lg p-2"
                            value={contactForm.name}
                            onChange={e => setContactForm({...contactForm, name: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Role / Job Title</label>
                        <input 
                            required
                            type="text"
                            className="w-full border border-gray-300 rounded-lg p-2"
                            value={contactForm.role}
                            onChange={e => setContactForm({...contactForm, role: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                        <input 
                            required
                            type="email"
                            className="w-full border border-gray-300 rounded-lg p-2"
                            value={contactForm.email}
                            onChange={e => setContactForm({...contactForm, email: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Phone (Optional)</label>
                        <input 
                            type="tel"
                            className="w-full border border-gray-300 rounded-lg p-2"
                            value={contactForm.phone}
                            onChange={e => setContactForm({...contactForm, phone: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input 
                                type="checkbox"
                                className="rounded text-blue-600 focus:ring-blue-500"
                                checked={contactForm.isPrimary}
                                onChange={e => setContactForm({...contactForm, isPrimary: e.target.checked})}
                            />
                            <span className="text-sm font-medium text-gray-700">Primary Contact</span>
                        </label>
                    </div>
                    <div className="flex justify-end pt-4">
                        <button disabled={processing} type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50">
                            {processing ? 'Saving...' : (editingContact ? 'Save Changes' : 'Add Contact')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
      )}
    </div>
  );
};
