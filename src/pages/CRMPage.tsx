
import React, { useState, useEffect, useMemo } from 'react';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { Client, ClientType, Sector, Engagement, Project, PermissionId } from '../types';
import { Plus, Search, Building2, Mail, User } from 'lucide-react';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';

interface CRMPageProps {
  onClientClick?: (clientId: string) => void;
  permissions: PermissionId[];
}

export const CRMPage: React.FC<CRMPageProps> = ({ onClientClick, permissions }) => {
  const canManage = permissions.includes('manage_crm') || permissions.includes('admin');
  const [clients, setClients] = useState<Client[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  
  // New Client Form State
  const [newClientName, setNewClientName] = useState('');
  const [newClientSector, setNewClientSector] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientType, setNewClientType] = useState<ClientType>('Company');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      dataService.getClients(), 
      dataService.getSectors(),
      dataService.getAllEngagements(),
      dataService.getProjects()
    ])
      .then(([c, s, e, p]) => {
        setClients(c);
        setSectors(s);
        setEngagements(e);
        setProjects(p);
        const availableSectors = s.filter(sec => !sec.archived);
        if (availableSectors.length > 0) setNewClientSector(availableSectors[0].id);
        setLoading(false);
      });
  }, []);

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;
    setProcessing(true);
    
    try {
      const newClient: Client = {
        id: `cl_${Date.now()}`,
        name: newClientName,
        type: newClientType,
        sectorId: newClientSector,
        contactEmail: newClientEmail,
        status: 'Prospect',
        ownerIds: [],
        contacts: []
      };
      await dataService.addClient(newClient);
      setClients([...clients, newClient]);
      setIsModalOpen(false);
      setNewClientName('');
      setNewClientEmail('');
      setNewClientType('Company');
    } finally {
      setProcessing(false);
    }
  };

  const filteredClients = useMemo(() => {
    let result = clients;

    // Text Search
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(c => 
        (c.name?.toLowerCase().includes(term) ?? false) || 
        (c.contactEmail?.toLowerCase().includes(term) ?? false)
      );
    }

    return result;
  }, [clients, searchTerm]);

  if (loading) return <LoadingScreen message="Loading client directory..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Client Directory</h2>
          <p className="text-gray-500">Manage your clients, prospects, and professional network</p>
        </div>
        
        <div className="flex gap-2 w-full sm:w-auto">
          {canManage && (
            <button 
              onClick={() => setIsModalOpen(true)}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center justify-center whitespace-nowrap w-full sm:w-auto"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Entity
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
        <input 
          type="text" 
          placeholder="Search clients..." 
          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {filteredClients.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg border border-dashed border-gray-200">
           <p className="text-gray-500">No clients found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredClients.map(client => {
            const sectorName = sectors.find(s => s.id === client.sectorId)?.name || 'Unknown';

            return (
              <Card key={client.id} className="hover:shadow-md transition-shadow cursor-pointer hover:border-blue-400 group">
                <div onClick={() => onClientClick && onClientClick(client.id)}>
                  <div className="flex justify-between items-start mb-4">
                    <div className={`p-2 rounded-lg transition-colors ${client.type === 'Person' ? 'bg-purple-50 group-hover:bg-purple-100' : 'bg-blue-50 group-hover:bg-blue-100'}`}>
                      {client.type === 'Person' ? (
                        <User className={`w-6 h-6 ${client.type === 'Person' ? 'text-purple-600' : 'text-blue-600'}`} />
                      ) : (
                        <Building2 className="w-6 h-6 text-blue-600" />
                      )}
                    </div>
                    <Badge variant={client.status === 'Active' ? 'success' : 'neutral'}>
                      {client.status}
                    </Badge>
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-1 group-hover:text-blue-700 transition-colors">{client.name}</h3>
                  <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
                     <span>{client.type}</span>
                     <span>•</span>
                     <span>{sectorName}</span>
                  </div>
                  
                  <div className="flex flex-col gap-2 border-t border-gray-100 pt-3">
                    <div className="flex items-center text-sm text-gray-600">
                      <Mail className="w-4 h-4 mr-2 text-gray-400" />
                      <span className="truncate">{client.contactEmail}</span>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-2xl animate-scale-in">
            <h3 className="text-xl font-bold mb-4">Add New CRM Entity</h3>
            <form onSubmit={handleAddClient} className="space-y-4">
              <div>
                 <label className="block text-sm font-medium text-gray-700 mb-2">Type</label>
                 <div className="flex gap-4">
                    <label className={`flex-1 border rounded-lg p-3 flex items-center justify-center gap-2 cursor-pointer transition-all ${newClientType === 'Company' ? 'bg-blue-50 border-blue-500 text-blue-700 ring-1 ring-blue-500' : 'border-gray-200 hover:bg-gray-50'}`}>
                        <input 
                           type="radio" 
                           name="type" 
                           className="hidden" 
                           checked={newClientType === 'Company'} 
                           onChange={() => setNewClientType('Company')} 
                        />
                        <Building2 className="w-4 h-4" /> Company
                    </label>
                    <label className={`flex-1 border rounded-lg p-3 flex items-center justify-center gap-2 cursor-pointer transition-all ${newClientType === 'Person' ? 'bg-purple-50 border-purple-500 text-purple-700 ring-1 ring-purple-500' : 'border-gray-200 hover:bg-gray-50'}`}>
                        <input 
                           type="radio" 
                           name="type" 
                           className="hidden" 
                           checked={newClientType === 'Person'} 
                           onChange={() => setNewClientType('Person')} 
                        />
                        <User className="w-4 h-4" /> Person
                    </label>
                 </div>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{newClientType === 'Company' ? 'Company Name' : 'Full Name'}</label>
                <input 
                  required
                  type="text"
                  className="w-full border border-gray-300 rounded-md p-2"
                  value={newClientName}
                  onChange={e => setNewClientName(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Sector / Industry</label>
                <select 
                  className="w-full border border-gray-300 rounded-md p-2"
                  value={newClientSector}
                  onChange={e => setNewClientSector(e.target.value)}
                >
                  {sectors.filter(s => !s.archived).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Main Contact Email</label>
                <input 
                  required
                  type="email"
                  className="w-full border border-gray-300 rounded-md p-2"
                  value={newClientEmail}
                  onChange={e => setNewClientEmail(e.target.value)}
                />
              </div>
              <div className="flex justify-end space-x-2 mt-6 border-t pt-4">
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-md font-medium"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={processing}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 font-medium disabled:opacity-50"
                >
                  {processing ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
