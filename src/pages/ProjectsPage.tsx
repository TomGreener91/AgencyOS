
import React, { useState, useEffect, useMemo } from 'react';
import { PageLayout } from '../components/Shared/Layout/PageLayout';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { Project, Client, ProjectStatus, Permission, Quote } from '../types';
import { ArrowRight, PoundSterling, Calendar, X, Plus, Globe, Search, Filter } from 'lucide-react';
import { calculateApprovedProjectBudget } from '../utils/projectUtils';
import { Modal } from '../components/Shared/UI/Modal';
import { PageHeader } from '../components/Shared/UI/PageHeader';
import { SearchableSelect } from '../components/Shared/UI/SearchableSelect';

interface ProjectsPageProps {
  onManageProject: (projectId: string) => void;
  permissions: Permission | null;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({ onManageProject, permissions }) => {
  const isAdmin = permissions?.id === 'perm_admin';
  const canEdit = isAdmin || permissions?.access?.projects?.actions?.edit;
  const canAddProject = canEdit || isAdmin;
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [allQuotes, setAllQuotes] = useState<Quote[]>([]);
  
  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'All'>('All');

  // Create Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [createForm, setCreateForm] = useState<Partial<Project>>({
    name: '',
    clientId: '',
    startDate: new Date().toISOString().split('T')[0],
    dueDate: '',
    estimatedBudgetValue: 0,
    description: '',
    defaultUpliftMultiplier: 1.6,
    isExternal: false,
    color: '#3b82f6' // Default blue
  });

  useEffect(() => {
    // We want to fetch all projects, clients and their quotes to calculate budgets
    Promise.all([
      dataService.getProjects(), 
      dataService.getClients(),
      // In a real large app we might only fetch approved quotes for projects in view, 
      // but for internal agency tools, fetching all approved quotes once is usually fine.
      dataService.getQuotesByProject('all') // Need to add this or use collectionGroup
    ])
      .then(([p, c, q]) => {
        setProjects(p);
        setClients(c);
        setAllQuotes(q || []);
      });
  }, []);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;
    if (!createForm.name || !createForm.clientId) return;
    setProcessing(true);

    try {
      const newProject: Project = {
        id: `prj_${Date.now()}`,
        clientId: createForm.clientId,
        name: createForm.name,
        description: createForm.description || '',
        status: 'Lead', // Default status
        startDate: createForm.startDate || new Date().toISOString().split('T')[0],
        dueDate: createForm.dueDate || '',
        estimatedBudgetValue: Number(createForm.estimatedBudgetValue),
        defaultUpliftMultiplier: Number(createForm.defaultUpliftMultiplier) || 1.6,
        isExternal: createForm.isExternal || false,
        color: createForm.color || '#3b82f6'
      };

      await dataService.addProject(newProject);
      setProjects([...projects, newProject]);
      setIsCreateModalOpen(false);
      // Reset
      setCreateForm({
          name: '',
          clientId: '',
          startDate: new Date().toISOString().split('T')[0],
          dueDate: '',
          estimatedBudgetValue: 0,
          description: '',
          defaultUpliftMultiplier: 1.6,
          isExternal: false,
          color: '#3b82f6'
      });
    } finally {
      setProcessing(false);
    }
  };

  const filteredProjects = useMemo(() => {
    return projects.filter(project => {
        const clientName = clients.find(c => c.id === project.clientId)?.name || '';
        const searchLower = searchTerm.toLowerCase();
        
        const matchesSearch = 
            (project.name?.toLowerCase().includes(searchLower) ?? false) || 
            (clientName?.toLowerCase().includes(searchLower) ?? false);
            
        const matchesFilter = statusFilter === 'All' ? true : project.status === statusFilter;

        return matchesSearch && matchesFilter;
    }).sort((a, b) => {
        // Sort by status priority (Active first) then date
        const statusPriority: Record<string, number> = { 'Active': 1, 'With Client': 2, 'Quoting': 3, 'Lead': 4, 'Closed': 5 };
        const scoreA = statusPriority[a.status] || 99;
        const scoreB = statusPriority[b.status] || 99;
        if (scoreA !== scoreB) return scoreA - scoreB;
        return new Date(b.startDate).getTime() - new Date(a.startDate).getTime();
    });
  }, [projects, clients, searchTerm, statusFilter]);

  return (
    <PageLayout
      header={
        <div className="space-y-4">
          <PageHeader 
            title="Projects"
            description="Manage ongoing work and pipeline opportunities."
            actions={
              canAddProject && (
                <button 
                  onClick={() => setIsCreateModalOpen(true)}
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm flex items-center justify-center w-full sm:w-auto"
                >
                  <Plus className="w-4 h-4 mr-2" /> New Project
                </button>
              )
            }
          />

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-4 bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
             <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input 
                    type="text" 
                    placeholder="Search projects or clients..." 
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
             </div>
             <div className="flex items-center border border-gray-300 rounded-lg px-3 py-2 bg-gray-50 min-w-[180px]">
                <Filter className="w-4 h-4 text-gray-500 mr-2" />
                <select 
                    className="bg-transparent border-none text-sm font-medium text-gray-700 focus:ring-0 cursor-pointer w-full"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as ProjectStatus | 'All')}
                >
                    <option value="All">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="With Client">With Client</option>
                    <option value="Quoting">Quoting</option>
                    <option value="Lead">Lead</option>
                    <option value="Closed">Closed</option>
                </select>
             </div>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
        {filteredProjects.map(project => {
          const clientName = clients.find(c => c.id === project.clientId)?.name || 'Unknown Client';
          
          // Calculate approved budget dynamically
          const projectQuotes = allQuotes.filter(q => q.projectId === project.id);
          const approvedBudget = calculateApprovedProjectBudget(projectQuotes);
          const displayValue = approvedBudget > 0 ? approvedBudget : (project.estimatedBudgetValue || 0);
          
          return (
            <Card 
              key={project.id} 
              className="group cursor-pointer border border-gray-200 shadow-sm hover:shadow-lg hover:border-blue-400 transition-all border-l-4"
              style={project.color ? { borderLeftColor: project.color } : {}}
              onClick={() => onManageProject(project.id)}
            >
              <div className="flex flex-col h-full">
                {/* Header: Client & Status */}
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider truncate max-w-[120px]">{clientName}</span>
                  </div>
                  <Badge variant={
                      project.status === 'Active' ? 'success' : 
                      project.status === 'Closed' ? 'neutral' : 
                      project.status === 'Lead' ? 'info' : 'warning'
                  } className="px-1.5 py-0 text-[10px] whitespace-nowrap">
                    {project.status}
                  </Badge>
                </div>

                {/* Title & Description */}
                <div className="flex-1">
                  <h3 className="text-sm font-bold text-gray-900 group-hover:text-blue-600 transition-colors leading-tight mb-1 line-clamp-2 min-h-[2.5rem]">
                    {project.name}
                  </h3>
                  <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed min-h-[2rem] mb-4">
                    {project.description || 'No description provided.'}
                  </p>
                </div>
                
                {/* Footer: Metrics */}
                <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-[11px] mt-auto">
                  <div className="flex items-center text-gray-500">
                    <Calendar className="w-3 h-3 mr-1 text-gray-400" />
                    <span>{project.dueDate ? new Date(project.dueDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'TBD'}</span>
                  </div>
                  <div className="flex items-center font-bold text-gray-900">
                    <PoundSterling className="w-3 h-3 mr-0.5 text-gray-400" />
                    £{displayValue >= 1000 ? `${(displayValue/1000).toFixed(1)}k` : displayValue?.toLocaleString()}
                    {approvedBudget === 0 && displayValue > 0 && <span className="text-[8px] text-gray-400 ml-0.5 font-normal underline decoration-dotted">Est</span>}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
        
        {filteredProjects.length === 0 && (
            <div className="col-span-full text-center py-12 bg-gray-50 border border-dashed rounded-lg text-gray-500">
                <p>No projects found matching your criteria.</p>
                {searchTerm && <button onClick={() => {setSearchTerm(''); setStatusFilter('All');}} className="text-blue-600 text-sm mt-2 hover:underline">Clear filters</button>}
            </div>
        )}
      </div>

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Project"
        maxWidth="max-w-2xl"
        footer={
          <div className="flex justify-end gap-3 w-full">
              <button 
                type="button" 
                onClick={() => setIsCreateModalOpen(false)} 
                className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
              >
                Cancel
              </button>
              <button 
                form="create-project-form"
                type="submit" 
                disabled={processing} 
                className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all flex items-center gap-2 uppercase tracking-widest text-[10px] disabled:opacity-50"
              >
                  {processing ? 'Creating...' : 'Launch Project'}
              </button>
          </div>
        }
      >
          <form id="create-project-form" onSubmit={handleCreateProject} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Project Name</label>
                      <input 
                          required
                          type="text"
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                          placeholder="e.g. Website Redesign"
                          value={createForm.name}
                          onChange={e => setCreateForm({...createForm, name: e.target.value})}
                      />
                  </div>
                  <div className="md:col-span-2">
                    <SearchableSelect
                      label="Client"
                      placeholder="Select Client..."
                      options={clients.map(c => ({ id: c.id, label: c.name, subLabel: c.type }))}
                      selectedIds={createForm.clientId ? [createForm.clientId] : []}
                      multi={false}
                      onChange={(ids) => setCreateForm({...createForm, clientId: ids[0] || ''})}
                    />
                  </div>
                  <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Project Vision / Description</label>
                      <textarea 
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none placeholder:text-gray-300"
                          rows={3}
                          placeholder="What are we delivering?"
                          value={createForm.description}
                          onChange={e => setCreateForm({...createForm, description: e.target.value})}
                      />
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Start Date</label>
                      <div className="relative">
                        <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input 
                            required
                            type="date"
                            className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={createForm.startDate}
                            onChange={e => setCreateForm({...createForm, startDate: e.target.value})}
                        />
                      </div>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Due Date (Target)</label>
                      <div className="relative">
                        <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input 
                            type="date"
                            className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={createForm.dueDate}
                            onChange={e => setCreateForm({...createForm, dueDate: e.target.value})}
                        />
                      </div>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 text-blue-500">Est. Budget (£)</label>
                      <div className="relative">
                        <Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-400" />
                        <input 
                            type="number"
                            min="0"
                            className="w-full bg-blue-50/30 border-none rounded-2xl pl-12 pr-4 py-3 font-black text-blue-600 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                            value={createForm.estimatedBudgetValue}
                            onChange={e => setCreateForm({...createForm, estimatedBudgetValue: Number(e.target.value)})}
                        />
                      </div>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Default Uplift</label>
                      <input 
                          type="number"
                          step="0.1"
                          min="1"
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={createForm.defaultUpliftMultiplier}
                          onChange={e => setCreateForm({...createForm, defaultUpliftMultiplier: Number(e.target.value)})}
                      />
                  </div>

                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Display Tone / Color</label>
                      <div className="flex items-center gap-4 bg-gray-50 p-2 rounded-2xl border border-gray-100">
                          <input 
                              type="color" 
                              className="w-12 h-12 p-1 border-none bg-transparent cursor-pointer rounded-xl"
                              value={createForm.color}
                              onChange={e => setCreateForm({...createForm, color: e.target.value})}
                          />
                          <span className="text-xs font-black text-gray-400 font-mono uppercase tracking-widest">{createForm.color}</span>
                      </div>
                  </div>
                  <div className="bg-blue-600 p-4 rounded-3xl border border-blue-400 flex items-start gap-4 shadow-xl shadow-blue-100">
                      <input 
                          type="checkbox" 
                          id="isExternal"
                          className="mt-1 w-5 h-5 rounded-lg border-none text-blue-900 focus:ring-offset-0 focus:ring-0 checked:bg-white"
                          checked={createForm.isExternal}
                          onChange={e => setCreateForm({...createForm, isExternal: e.target.checked})}
                      />
                      <div>
                          <label htmlFor="isExternal" className="block text-sm font-black text-white uppercase tracking-widest">External Project</label>
                          <p className="text-[10px] font-bold text-blue-100 mt-1">
                              Auto-applies 8% levy to quotes.
                          </p>
                      </div>
                  </div>
              </div>
          </form>
      </Modal>

    </PageLayout>
  );
};
