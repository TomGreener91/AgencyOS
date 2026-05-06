
import React, { useState, useEffect } from 'react';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { Engagement, Client, Staff, EngagementType, PermissionId } from '../types';
import { MessageSquare, Calendar, User, Search, CheckCircle, Plus, X, Users, Phone } from 'lucide-react';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';

interface EngagementsPageProps {
  permissions: PermissionId[];
}

export const EngagementsPage: React.FC<EngagementsPageProps> = ({ permissions }) => {
  const canManage = permissions.includes('manage_engagements') || permissions.includes('admin');
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState<{
    clientId: string;
    date: string;
    type: EngagementType;
    subject: string;
    notes: string;
    internalAttendeeIds: string[];
    externalAttendeeNames: string;
    actionItems: string;
  }>({
    clientId: '',
    date: new Date().toISOString().split('T')[0],
    type: 'Meeting',
    subject: '',
    notes: '',
    internalAttendeeIds: [],
    externalAttendeeNames: '',
    actionItems: ''
  });

  useEffect(() => {
    const fetchData = async () => {
      const [allEngagements, allClients, allStaff] = await Promise.all([
        dataService.getAllEngagements(),
        dataService.getClients(),
        dataService.getStaff()
      ]);
      // Sort by date desc using a copy
      const sortedEngagements = [...allEngagements].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      
      setEngagements(sortedEngagements);
      setClients(allClients);
      setStaff(allStaff);
      setLoading(false);
    };
    fetchData();
  }, []);

  const handleAddEngagement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.clientId || processing) return;

    setProcessing(true);
    try {
      const externalNames = formData.externalAttendeeNames.split(',').map(s => s.trim()).filter(s => s);

      const newEngagement: Engagement = {
        id: `eng_${Date.now()}`,
        clientId: formData.clientId,
        date: formData.date,
        type: formData.type,
        subject: formData.subject,
        notes: formData.notes,
        internalAttendeeIds: formData.internalAttendeeIds,
        externalAttendeeNames: externalNames,
        actionItems: formData.actionItems
      };

      await dataService.addEngagement(newEngagement);
      setEngagements([newEngagement, ...engagements]);
      setIsModalOpen(false);
      
      // Reset form
      setFormData({
          clientId: '',
          date: new Date().toISOString().split('T')[0],
          type: 'Meeting',
          subject: '',
          notes: '',
          internalAttendeeIds: [],
          externalAttendeeNames: '',
          actionItems: ''
      });
    } finally {
      setProcessing(false);
    }
  };

  const toggleInternalAttendee = (id: string) => {
    const current = formData.internalAttendeeIds;
    if (current.includes(id)) {
        setFormData({ ...formData, internalAttendeeIds: current.filter(x => x !== id) });
    } else {
        setFormData({ ...formData, internalAttendeeIds: [...current, id] });
    }
  };

  const activeStaff = staff.filter(s => !s.archived);

  const filteredEngagements = engagements.filter(eng => {
    const client = clients.find(c => c.id === eng.clientId);
    const search = searchTerm.toLowerCase();
    
    return (
      eng.subject.toLowerCase().includes(search) ||
      (client?.name?.toLowerCase().includes(search) ?? false) ||
      eng.type.toLowerCase().includes(search)
    );
  });

  if (loading) return <LoadingScreen message="Loading engagements..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">All Engagements</h2>
          <p className="text-gray-500">History of all client interactions.</p>
        </div>
        {canManage && (
          <button 
              onClick={() => setIsModalOpen(true)}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm flex items-center justify-center w-full sm:w-auto"
          >
              <Plus className="w-4 h-4 mr-2" /> Log Engagement
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
        <input 
          type="text" 
          placeholder="Search subject, client, or type..." 
          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 font-medium border-b border-gray-100">
              <tr>
                <th className="px-6 py-3 w-32">Date</th>
                <th className="px-6 py-3 w-48">Client</th>
                <th className="px-6 py-3 w-32">Type</th>
                <th className="px-6 py-3">Subject / Notes</th>
                <th className="px-6 py-3 w-48">Internal Team</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredEngagements.map(eng => {
                const client = clients.find(c => c.id === eng.clientId);
                const internalTeam = staff.filter(s => eng.internalAttendeeIds.includes(s.id));
                
                return (
                  <tr key={eng.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-gray-600">
                      <div className="flex items-center">
                        <Calendar className="w-4 h-4 mr-2 text-gray-400" />
                        {new Date(eng.date).toLocaleDateString('en-GB')}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-900">
                      {client?.name || 'Unknown Client'}
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant="neutral">{eng.type}</Badge>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">{eng.subject}</div>
                      <div className="text-gray-500 mt-1 line-clamp-2">{eng.notes}</div>
                      {eng.actionItems && (
                        <div className="flex items-start gap-1 text-amber-700 bg-amber-50 px-2 py-1 rounded text-xs mt-2 w-fit">
                           <CheckCircle className="w-3 h-3 mt-0.5" />
                           <span>Action: {eng.actionItems}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex -space-x-2">
                        {internalTeam.map(s => (
                          <div key={s.id} title={s.fullName} className="w-8 h-8 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-xs font-bold text-slate-600">
                            {s.fullName.slice(0, 1)}
                          </div>
                        ))}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        {internalTeam.map(s => s.fullName).join(', ')}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredEngagements.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-gray-500">
                    No engagements found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add Engagement Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-y-auto animate-scale-in">
            <div className="flex justify-between items-center mb-4">
               <h3 className="text-lg font-bold">Log New Engagement</h3>
               <button onClick={() => setIsModalOpen(false)}><X className="w-5 h-5 text-gray-400 hover:text-gray-600" /></button>
            </div>
            <form onSubmit={handleAddEngagement} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Client</label>
                <select
                    required
                    className="w-full border border-gray-300 rounded-lg p-2"
                    value={formData.clientId}
                    onChange={e => setFormData({...formData, clientId: e.target.value})}
                >
                    <option value="">Select Client...</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                    <input 
                        required
                        type="date"
                        className="w-full border border-gray-300 rounded-lg p-2"
                        value={formData.date}
                        onChange={e => setFormData({...formData, date: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                    <select
                        className="w-full border border-gray-300 rounded-lg p-2"
                        value={formData.type}
                        onChange={e => setFormData({...formData, type: e.target.value as EngagementType})}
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
                  value={formData.subject}
                  onChange={e => setFormData({...formData, subject: e.target.value})}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">External Attendees</label>
                <input 
                  type="text"
                  placeholder="Names (comma separated)..."
                  className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                  value={formData.externalAttendeeNames}
                  onChange={e => setFormData({...formData, externalAttendeeNames: e.target.value})}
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
                            className={`px-2 py-1 text-xs rounded-full border ${formData.internalAttendeeIds.includes(s.id) ? 'bg-blue-100 border-blue-300 text-blue-700' : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'}`}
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
                  value={formData.notes}
                  onChange={e => setFormData({...formData, notes: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Action Items (Optional)</label>
                <input 
                  type="text"
                  className="w-full border border-gray-300 rounded-lg p-2"
                  value={formData.actionItems}
                  onChange={e => setFormData({...formData, actionItems: e.target.value})}
                />
              </div>
              <div className="flex justify-end pt-4">
                <button 
                  type="submit" 
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors"
                >
                  Log Engagement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
