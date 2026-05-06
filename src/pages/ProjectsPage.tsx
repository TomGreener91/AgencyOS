
import React, { useState, useEffect, useMemo } from 'react';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { Project, Client, ProjectStatus, PermissionId, Quote } from '../types';
import { ArrowRight, PoundSterling, Calendar, X, Plus, Globe, Search, Filter } from 'lucide-react';
import { calculateApprovedProjectBudget } from '../utils/projectUtils';

interface ProjectsPageProps {
  onManageProject: (projectId: string) => void;
  permissions: PermissionId[];
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({ onManageProject, permissions }) => {
  const canManage = permissions.includes('manage_projects') || permissions.includes('admin');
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
            <h2 className="text-2xl font-bold text-gray-900">Projects</h2>
            <p className="text-gray-500">Manage ongoing work and pipeline opportunities.</p>
        </div>
        {canManage && (
          <button 
            onClick={() => setIsCreateModalOpen(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm flex items-center justify-center w-full sm:w-auto"
          >
            <Plus className="w-4 h-4 mr-2" /> New Project
          </button>
        )}
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-4 bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
         <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input 
                type="text" 
                placeholder="Search projects or clients..." 
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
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

      <div className="space-y-4">
        {filteredProjects.map(project => {
          const clientName = clients.find(c => c.id === project.clientId)?.name || 'Unknown Client';
          
          // Calculate approved budget dynamically
          const projectQuotes = allQuotes.filter(q => q.projectId === project.id);
          const approvedBudget = calculateApprovedProjectBudget(projectQuotes);
          const displayValue = approvedBudget > 0 ? approvedBudget : (project.estimatedBudgetValue || 0);
          
          return (
            <Card key={project.id} className="transition-all hover:border-blue-300 group cursor-pointer border border-gray-200 shadow-sm hover:shadow-md">
              <div 
                className="flex flex-col sm:flex-row justify-between sm:items-center gap-4"
                onClick={() => onManageProject(project.id)}
              >
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    {/* Color dot if set */}
                    {project.color && (
                        <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: project.color }} title="Resource Color" />
                    )}
                    <h3 className="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition-colors">{project.name}</h3>
                    <Badge variant={
                        project.status === 'Active' ? 'success' : 
                        project.status === 'Closed' ? 'neutral' : 
                        project.status === 'Lead' ? 'info' : 'warning'
                    }>
                      {project.status} {project.status === 'Closed' && project.closureType ? `(${project.closureType})` : ''}
                    </Badge>
                    {project.isExternal && (
                        <Badge variant="info">External</Badge>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 mb-2">{clientName} • {project.description}</p>
                  
                  <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                    <div className="flex items-center whitespace-nowrap">
                      <Calendar className="w-4 h-4 mr-1 text-gray-400 shrink-0" />
                      Due: {project.dueDate ? new Date(project.dueDate).toLocaleDateString('en-GB') : 'TBD'}
                    </div>
                    <div className="flex items-center whitespace-nowrap">
                      <PoundSterling className="w-4 h-4 mr-1 text-gray-400 shrink-0" />
                      Budget: £{displayValue?.toLocaleString()}
                      {approvedBudget === 0 && <span className="text-[10px] text-gray-400 ml-1">(Est)</span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto mt-4 sm:mt-0">
                  <button 
                    onClick={(e) => { e.stopPropagation(); onManageProject(project.id); }}
                    className="w-full sm:w-auto justify-center px-4 py-2 bg-gray-50 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-white hover:text-blue-600 transition-all flex items-center shadow-sm"
                  >
                    Manage Details
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
        
        {filteredProjects.length === 0 && (
            <div className="text-center py-12 bg-gray-50 border border-dashed rounded-lg text-gray-500">
                <p>No projects found matching your criteria.</p>
                {searchTerm && <button onClick={() => {setSearchTerm(''); setStatusFilter('All');}} className="text-blue-600 text-sm mt-2 hover:underline">Clear filters</button>}
            </div>
        )}
      </div>

      {/* New Project Modal */}
      {isCreateModalOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
              <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-y-auto animate-scale-in">
                  <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-bold">New Project</h3>
                      <button onClick={() => setIsCreateModalOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                  </div>
                  <form onSubmit={handleCreateProject} className="space-y-4">
                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Project Name</label>
                          <input 
                              required
                              type="text"
                              className="w-full border border-gray-300 rounded-lg p-2"
                              value={createForm.name}
                              onChange={e => setCreateForm({...createForm, name: e.target.value})}
                          />
                      </div>
                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Client</label>
                          <select
                              required
                              className="w-full border border-gray-300 rounded-lg p-2"
                              value={createForm.clientId}
                              onChange={e => setCreateForm({...createForm, clientId: e.target.value})}
                          >
                              <option value="">Select Client...</option>
                              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                      </div>
                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                          <textarea 
                              className="w-full border border-gray-300 rounded-lg p-2 h-20 resize-none"
                              value={createForm.description}
                              onChange={e => setCreateForm({...createForm, description: e.target.value})}
                          />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                              <input 
                                  required
                                  type="date"
                                  className="w-full border border-gray-300 rounded-lg p-2"
                                  value={createForm.startDate}
                                  onChange={e => setCreateForm({...createForm, startDate: e.target.value})}
                              />
                          </div>
                          <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
                              <input 
                                  type="date"
                                  className="w-full border border-gray-300 rounded-lg p-2"
                                  value={createForm.dueDate}
                                  onChange={e => setCreateForm({...createForm, dueDate: e.target.value})}
                              />
                          </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">Est. Budget (£)</label>
                              <input 
                                  type="number"
                                  min="0"
                                  className="w-full border border-gray-300 rounded-lg p-2"
                                  value={createForm.estimatedBudgetValue}
                                  onChange={e => setCreateForm({...createForm, estimatedBudgetValue: Number(e.target.value)})}
                              />
                          </div>
                          <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">Default Uplift (x)</label>
                              <input 
                                  type="number"
                                  step="0.1"
                                  min="1"
                                  className="w-full border border-gray-300 rounded-lg p-2"
                                  value={createForm.defaultUpliftMultiplier}
                                  onChange={e => setCreateForm({...createForm, defaultUpliftMultiplier: Number(e.target.value)})}
                              />
                          </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">Display Color</label>
                              <div className="flex items-center gap-2">
                                  <input 
                                      type="color" 
                                      className="w-10 h-10 p-1 border border-gray-300 rounded"
                                      value={createForm.color}
                                      onChange={e => setCreateForm({...createForm, color: e.target.value})}
                                  />
                                  <span className="text-sm text-gray-500">{createForm.color}</span>
                              </div>
                          </div>
                          <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 flex items-start gap-3">
                              <input 
                                  type="checkbox" 
                                  id="isExternal"
                                  className="mt-1 rounded text-blue-600 focus:ring-blue-500"
                                  checked={createForm.isExternal}
                                  onChange={e => setCreateForm({...createForm, isExternal: e.target.checked})}
                              />
                              <div>
                                  <label htmlFor="isExternal" className="block text-sm font-medium text-blue-900">External Project</label>
                                  <p className="text-xs text-blue-700 mt-0.5">
                                      Applies an automatic <strong>8% levy</strong> to quotes.
                                  </p>
                              </div>
                          </div>
                      </div>
                      
                      <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                          <button type="button" onClick={() => setIsCreateModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium">Cancel</button>
                          <button type="submit" disabled={processing} className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50">
                              {processing ? 'Creating...' : 'Create Project'}
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      )}
    </div>
  );
};
