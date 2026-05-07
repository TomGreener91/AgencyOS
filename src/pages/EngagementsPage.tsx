
import React, { useState, useEffect } from 'react';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { Engagement, Client, Staff, EngagementType, Permission } from '../types';
import { MessageSquare, Calendar, User, Search, CheckCircle, Plus, X, Users, Phone } from 'lucide-react';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';
import { Modal } from '../components/Shared/UI/Modal';

interface EngagementsPageProps {
  permissions: Permission | null;
}

export const EngagementsPage: React.FC<EngagementsPageProps> = ({ permissions }) => {
  const isAdmin = permissions?.id === 'perm_admin';
  const canModify = isAdmin || permissions?.access?.engagements?.actions?.modify;
  const canAddEngagement = canModify || isAdmin;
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
        {canAddEngagement && (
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

      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        title="Log New Engagement"
      >
        <form onSubmit={handleAddEngagement} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Client</label>
              <select
                  required
                  className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  value={formData.clientId}
                  onChange={e => setFormData({...formData, clientId: e.target.value})}
              >
                  <option value="">Select Client...</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Date</label>
              <div className="relative">
                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <input 
                    required
                    type="date"
                    className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    value={formData.date}
                    onChange={e => setFormData({...formData, date: e.target.value})}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Type</label>
              <select
                  className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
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
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Subject</label>
            <input 
              required
              type="text"
              placeholder="e.g. Q1 Strategy Sync"
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
              value={formData.subject}
              onChange={e => setFormData({...formData, subject: e.target.value})}
            />
          </div>
          
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">External Attendees</label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input 
                type="text"
                placeholder="Names (comma separated)..."
                className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                value={formData.externalAttendeeNames}
                onChange={e => setFormData({...formData, externalAttendeeNames: e.target.value})}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Internal Attendees</label>
            <div className="flex flex-wrap gap-2 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                {activeStaff.map(s => (
                    <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleInternalAttendee(s.id)}
                        className={`px-4 py-2 text-[10px] font-black uppercase tracking-tighter rounded-xl transition-all ${formData.internalAttendeeIds.includes(s.id) ? 'bg-blue-600 text-white shadow-lg shadow-blue-100' : 'bg-white text-gray-400 hover:text-gray-600 hober:bg-gray-100 shadow-sm'}`}
                    >
                        {s.fullName}
                    </button>
                ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Notes & Summary</label>
            <textarea 
              required
              rows={4}
              className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none placeholder:text-gray-300"
              placeholder="What was discussed?"
              value={formData.notes}
              onChange={e => setFormData({...formData, notes: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Follow-up Action Items</label>
            <div className="relative">
              <CheckCircle className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input 
                type="text"
                className="w-full bg-gray-50 border-none rounded-2xl pl-12 pr-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                placeholder="Enter key next steps..."
                value={formData.actionItems}
                onChange={e => setFormData({...formData, actionItems: e.target.value})}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-6 border-t border-gray-100">
            <button 
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              disabled={processing}
              className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all flex items-center gap-2 uppercase tracking-widest text-[10px] disabled:opacity-50"
            >
              {processing ? 'Logging...' : 'Log Engagement'}
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
};
