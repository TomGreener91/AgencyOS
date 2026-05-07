
import React, { useState, useEffect, useMemo } from 'react';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { HardwareItem, Office, Staff, HardwareType, HardwareCondition, Permission } from '../types';
import { Search, Filter, Plus, Monitor, Smartphone, MousePointer, MapPin, User, LogOut, LogIn, X, Briefcase, Tablet, Laptop, Check, Edit2, Archive, ArchiveRestore } from 'lucide-react';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';
import { Modal } from '../components/Shared/UI/Modal';

interface HardwarePageProps {
  currentUser: Staff;
  permissions: Permission | null;
}

export const HardwarePage: React.FC<HardwarePageProps> = ({ currentUser, permissions }) => {
  const isAdmin = permissions?.id === 'perm_admin';
  const canManage = isAdmin || permissions?.access?.hardware?.actions?.manage_inventory;
  const canAllocate = isAdmin || permissions?.access?.hardware?.actions?.allocate;
  const canCheckout = isAdmin || permissions?.access?.hardware?.actions?.checkout || canAllocate || canManage;
  const canAdd = isAdmin || permissions?.access?.hardware?.actions?.manage_inventory;
  const canEdit = isAdmin || permissions?.access?.hardware?.actions?.manage_inventory;
  const [hardware, setHardware] = useState<HardwareItem[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterOffice, setFilterOffice] = useState('All');
  const [filterType, setFilterType] = useState('All');
  const [showArchived, setShowArchived] = useState(false);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCheckInModalOpen, setIsCheckInModalOpen] = useState(false);
  const [isCheckOutModalOpen, setIsCheckOutModalOpen] = useState(false);
  
  const [editingItem, setEditingItem] = useState<HardwareItem | null>(null);
  const [selectedItem, setSelectedItem] = useState<HardwareItem | null>(null);

  // Forms
  const [formData, setFormData] = useState<{
    name: string;
    serialNumber: string;
    type: HardwareType;
    condition: HardwareCondition;
    officeId: string;
    purchaseDate: string;
    assignedUserId: string;
  }>({
    name: '',
    serialNumber: '',
    type: 'Laptop',
    condition: 'New',
    officeId: '',
    purchaseDate: '',
    assignedUserId: ''
  });
  
  const [checkInLocationId, setCheckInLocationId] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      const [h, o, s] = await Promise.all([
        dataService.getHardware(),
        dataService.getOffices(),
        dataService.getStaff()
      ]);
      setHardware(h);
      setOffices(o);
      setStaff(s);
      
      setLoading(false);
    };
    fetchData();
  }, []);

  const handleOpenAdd = () => {
      setEditingItem(null);
      setFormData({
          name: '',
          serialNumber: '',
          type: 'Laptop',
          condition: 'New',
          officeId: offices.length > 0 ? offices[0].id : '',
          purchaseDate: new Date().toISOString().split('T')[0],
          assignedUserId: ''
      });
      setIsModalOpen(true);
  };

  const handleOpenEdit = (item: HardwareItem) => {
      setEditingItem(item);
      setFormData({
          name: item.name,
          serialNumber: item.serialNumber,
          type: item.type,
          condition: item.condition,
          officeId: item.officeId,
          purchaseDate: item.purchaseDate || '',
          assignedUserId: item.assignedUserId || ''
      });
      setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;
    if (!formData.name || !formData.officeId) return;

    setProcessing(true);
    try {
        const commonData = {
            name: formData.name,
            serialNumber: formData.serialNumber || 'N/A',
            type: formData.type,
            officeId: formData.officeId,
            condition: formData.condition,
            purchaseDate: formData.purchaseDate || new Date().toISOString().split('T')[0],
            assignedUserId: formData.assignedUserId || undefined,
            archived: false
        };

        if (editingItem) {
            // Update
            const updated: HardwareItem = { ...editingItem, ...commonData };
            await dataService.updateHardware(updated);
            const latest = await dataService.getHardware();
            setHardware(latest);
        } else {
            // Create
            // Check for archived item with same serial
            const existingArchived = hardware.find(h => h.archived && h.serialNumber !== 'N/A' && h.serialNumber?.toLowerCase() === formData.serialNumber?.toLowerCase());
            
            if (existingArchived) {
                if (window.confirm(`An archived hardware item with serial "${existingArchived.serialNumber}" already exists. Restore it?`)) {
                    await dataService.updateHardware({ ...existingArchived, ...commonData, archived: false });
                    const latest = await dataService.getHardware();
                    setHardware(latest);
                    setIsModalOpen(false);
                    return;
                }
            }

            const newItem: HardwareItem = {
                id: `hw_${Date.now()}`,
                ...commonData
            };
            await dataService.addHardware(newItem);
            setHardware([...hardware, newItem]);
        }
        setIsModalOpen(false);
    } finally {
        setProcessing(false);
    }
  };

  const handleOpenCheckOut = (item: HardwareItem) => {
    setSelectedItem(item);
    setIsCheckOutModalOpen(true);
  };

  const handleConfirmCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || processing) return;
    
    setProcessing(true);
    try {
        const updated = { ...selectedItem, assignedUserId: currentUser.id };
        await dataService.updateHardware(updated);
        setHardware(hardware.map(h => h.id === selectedItem.id ? updated : h));
        setIsCheckOutModalOpen(false);
        setSelectedItem(null);
    } finally {
        setProcessing(false);
    }
  };

  const handleOpenCheckIn = (item: HardwareItem) => {
      setSelectedItem(item);
      setCheckInLocationId(item.officeId); // Default to current base location
      setIsCheckInModalOpen(true);
  };

  const handleCheckIn = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedItem || processing) return;

      setProcessing(true);
      try {
          const updated = { 
              ...selectedItem, 
              assignedUserId: undefined,
              officeId: checkInLocationId // Update location on check-in (Move logic)
          };

          await dataService.updateHardware(updated);
          setHardware(hardware.map(h => h.id === selectedItem.id ? updated : h));
          setIsCheckInModalOpen(false);
          setSelectedItem(null);
      } finally {
          setProcessing(false);
      }
  };

  const handleDelete = async (id: string) => {
      if (processing) return;
      const item = hardware.find(h => h.id === id);
      const isArchiving = !item?.archived;
      if (!window.confirm(`Are you sure you want to ${isArchiving ? 'archive' : 'restore'} this hardware item?`)) return;
      
      setProcessing(true);
      try {
          if (isArchiving) {
              await dataService.deleteHardware(id);
          } else {
              if (item) {
                  await dataService.updateHardware({ ...item, archived: false });
              }
          }
          const latest = await dataService.getHardware();
          setHardware(latest);
      } finally {
          setProcessing(false);
      }
  };

  // --- Filtering ---
  const filteredHardware = useMemo(() => {
    return hardware.filter(item => {
      const matchesSearch = (item.name?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) || 
                            (item.serialNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);
      const matchesOffice = filterOffice === 'All' || item.officeId === filterOffice;
      const matchesType = filterType === 'All' || item.type === filterType;
      const matchesArchived = showArchived || !item.archived;
      return matchesSearch && matchesOffice && matchesType && matchesArchived;
    });
  }, [hardware, searchTerm, filterOffice, filterType, showArchived]);

  // --- Stats ---
  const stats = useMemo(() => {
      const total = hardware.length;
      const checkedOut = hardware.filter(h => h.assignedUserId).length;
      const available = total - checkedOut;
      return { total, checkedOut, available };
  }, [hardware]);

  // --- Icon Helper ---
  const getIcon = (type: HardwareType) => {
      switch(type) {
          case 'Laptop': return <Laptop className="w-5 h-5" />;
          case 'Phone': return <Smartphone className="w-5 h-5" />;
          case 'Tablet': return <Tablet className="w-5 h-5" />;
          case 'Monitor': return <Monitor className="w-5 h-5" />;
          case 'Accessory': return <MousePointer className="w-5 h-5" />;
          default: return <Briefcase className="w-5 h-5" />;
      }
  };

  if (loading) return <LoadingScreen message="Loading inventory..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Hardware Inventory</h2>
          <p className="text-gray-500">Track and manage office equipment.</p>
        </div>
        <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-lg shrink-0">
               <span className="text-xs font-medium text-gray-600">Show Archived</span>
               <button 
                 onClick={() => setShowArchived(!showArchived)}
                 className={`w-10 h-5 rounded-full transition-colors relative ${showArchived ? 'bg-blue-600' : 'bg-gray-300'}`}
               >
                  <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${showArchived ? 'translate-x-5' : ''}`} />
               </button>
            </div>
            {canAdd && (
                <button 
                    type="button"
                    onClick={handleOpenAdd}
                    className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center justify-center shadow-sm"
                >
                    <Plus className="w-4 h-4 mr-2" /> Add Hardware
                </button>
            )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="flex items-center p-4 border-l-4 border-l-blue-500">
              <div className="bg-blue-50 p-3 rounded-full mr-4"><Monitor className="w-6 h-6 text-blue-600" /></div>
              <div>
                  <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
                  <div className="text-xs text-gray-500 font-medium uppercase">Total Assets</div>
              </div>
          </Card>
          <Card className="flex items-center p-4 border-l-4 border-l-green-500">
              <div className="bg-green-50 p-3 rounded-full mr-4"><Check className="w-6 h-6 text-green-600" /></div>
              <div>
                  <div className="text-2xl font-bold text-gray-900">{stats.available}</div>
                  <div className="text-xs text-gray-500 font-medium uppercase">Available</div>
              </div>
          </Card>
          <Card className="flex items-center p-4 border-l-4 border-l-amber-500">
              <div className="bg-amber-50 p-3 rounded-full mr-4"><LogOut className="w-6 h-6 text-amber-600" /></div>
              <div>
                  <div className="text-2xl font-bold text-gray-900">{stats.checkedOut}</div>
                  <div className="text-xs text-gray-500 font-medium uppercase">Checked Out</div>
              </div>
          </Card>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-4 bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
         <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input 
                type="text" 
                placeholder="Search name or serial..." 
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
            />
         </div>
         <div className="flex items-center border border-gray-300 rounded-lg px-3 py-2 bg-gray-50 min-w-[150px]">
            <Filter className="w-4 h-4 text-gray-500 mr-2" />
            <select 
                className="bg-transparent border-none text-sm font-medium text-gray-700 focus:ring-0 cursor-pointer w-full"
                value={filterOffice}
                onChange={e => setFilterOffice(e.target.value)}
            >
                <option value="All">All Offices</option>
                {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
         </div>
         <div className="flex items-center border border-gray-300 rounded-lg px-3 py-2 bg-gray-50 min-w-[150px]">
            <Filter className="w-4 h-4 text-gray-500 mr-2" />
            <select 
                className="bg-transparent border-none text-sm font-medium text-gray-700 focus:ring-0 cursor-pointer w-full"
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
            >
                <option value="All">All Types</option>
                <option value="Laptop">Laptop</option>
                <option value="Monitor">Monitor</option>
                <option value="Phone">Phone</option>
                <option value="Tablet">Tablet</option>
                <option value="Accessory">Accessory</option>
            </select>
         </div>
      </div>

      {/* Hardware List */}
      <Card>
          <div className="overflow-x-auto">
              <table className="min-w-full text-sm text-left">
                  <thead className="bg-gray-50 text-gray-500 font-medium border-b border-gray-100">
                      <tr>
                          <th className="px-6 py-3 w-10"></th>
                          <th className="px-6 py-3">Item</th>
                          <th className="px-6 py-3">Serial</th>
                          <th className="px-6 py-3">Location</th>
                          <th className="px-6 py-3">Status</th>
                          <th className="px-6 py-3 text-right">Actions</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                      {filteredHardware.length === 0 ? (
                          <tr><td colSpan={6} className="px-6 py-8 text-center text-gray-500">No hardware found.</td></tr>
                      ) : (
                          filteredHardware.map(item => {
                              const officeName = offices.find(o => o.id === item.officeId)?.name || 'Unknown';
                              const assignee = staff.find(s => s.id === item.assignedUserId);
                              const isAssigned = !!item.assignedUserId;
                              const isMyItem = item.assignedUserId === currentUser.id;
                              const canUserCheckIn = (isMyItem && canCheckout) || canManage;

                              return (
                                  <tr key={item.id} className={`hover:bg-gray-50 transition-colors ${item.archived ? 'bg-gray-50 opacity-60 italic' : ''}`}>
                                      <td className="px-6 py-4 text-gray-400">
                                          {getIcon(item.type)}
                                      </td>
                                      <td className="px-6 py-4 font-medium text-gray-900">
                                          <div className="flex items-center gap-2">
                                              {item.name}
                                              {item.archived && <Badge variant="default" className="text-[10px]">Archived</Badge>}
                                          </div>
                                          <div className="text-xs text-gray-500">{item.condition}</div>
                                      </td>
                                      <td className="px-6 py-4 text-gray-500 font-mono text-xs">
                                          {item.serialNumber}
                                      </td>
                                      <td className="px-6 py-4">
                                          <div className="flex items-center text-gray-600">
                                              <MapPin className="w-3 h-3 mr-1" />
                                              {officeName}
                                          </div>
                                      </td>
                                      <td className="px-6 py-4">
                                          {isAssigned ? (
                                              <div className="flex items-center gap-2">
                                                  <Badge variant="warning">Checked Out</Badge>
                                                  <div className="flex items-center text-xs text-gray-600" title={assignee?.fullName}>
                                                      <User className="w-3 h-3 mr-1" />
                                                      {isMyItem ? 'You' : assignee?.fullName || 'Unknown User'}
                                                  </div>
                                              </div>
                                          ) : (
                                              <Badge variant="success">Available</Badge>
                                          )}
                                      </td>
                                      <td className="px-6 py-4 text-right">
                                          <div className="flex justify-end gap-2">
                                              {/* Check In Action */}
                                              {isAssigned && canUserCheckIn && (
                                                  <button 
                                                      type="button"
                                                      onClick={() => handleOpenCheckIn(item)}
                                                      className="text-xs bg-amber-50 text-amber-700 hover:bg-amber-100 px-3 py-1.5 rounded border border-amber-200 flex items-center"
                                                  >
                                                      <LogIn className="w-3 h-3 mr-1" /> Check In
                                                  </button>
                                              )}

                                              {/* Check Out Action - Only if available */}
                                              {!isAssigned && canCheckout && (
                                                  <button 
                                                      type="button"
                                                      onClick={() => handleOpenCheckOut(item)}
                                                      className="text-xs bg-blue-50 text-blue-700 hover:bg-blue-100 px-3 py-1.5 rounded border border-blue-200 flex items-center"
                                                  >
                                                      <LogOut className="w-3 h-3 mr-1" /> Check Out
                                                  </button>
                                              )}
                                              
                                              {/* Admin Actions */}
                                              {(canEdit || canManage) && (
                                                  <>
                                                      {canEdit && (
                                                        <button 
                                                            type="button"
                                                            onClick={() => handleOpenEdit(item)}
                                                            className="text-gray-400 hover:text-blue-600 p-1.5 rounded hover:bg-gray-100"
                                                            title="Edit"
                                                        >
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                      )}
                                                      {canManage && (
                                                        <button 
                                                            type="button"
                                                            onClick={() => handleDelete(item.id)}
                                                            className="text-gray-400 hover:text-red-500 p-1.5 rounded hover:bg-gray-100"
                                                            title={item.archived ? 'Restore' : 'Archive'}
                                                        >
                                                            {item.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                                                        </button>
                                                      )}
                                                  </>
                                              )}
                                          </div>
                                      </td>
                                  </tr>
                              );
                          })
                      )}
                  </tbody>
              </table>
          </div>
      </Card>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? 'Edit Hardware' : 'Add Hardware'}
        maxWidth="max-w-md"
      >
          <form onSubmit={handleSave} className="space-y-6">
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Item Name</label>
                  <input 
                      required
                      type="text"
                      className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                      value={formData.name}
                      onChange={e => setFormData({...formData, name: e.target.value})}
                      placeholder="e.g. MacBook Pro 16"
                  />
              </div>
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Serial Number</label>
                  <input 
                      type="text"
                      className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-300"
                      value={formData.serialNumber}
                      onChange={e => setFormData({...formData, serialNumber: e.target.value})}
                  />
              </div>
              <div className="grid grid-cols-2 gap-4">
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Type</label>
                      <select 
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={formData.type}
                          onChange={e => setFormData({...formData, type: e.target.value as HardwareType})}
                      >
                          <option value="Laptop">Laptop</option>
                          <option value="Phone">Phone</option>
                          <option value="Tablet">Tablet</option>
                          <option value="Monitor">Monitor</option>
                          <option value="Accessory">Accessory</option>
                          <option value="Other">Other</option>
                      </select>
                  </div>
                  <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Condition</label>
                      <select 
                          className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={formData.condition}
                          onChange={e => setFormData({...formData, condition: e.target.value as HardwareCondition})}
                      >
                          <option value="New">New</option>
                          <option value="Good">Good</option>
                          <option value="Fair">Fair</option>
                          <option value="Poor">Poor</option>
                      </select>
                  </div>
              </div>
              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Location</label>
                  <select 
                      required
                      className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                      value={formData.officeId}
                      onChange={e => setFormData({...formData, officeId: e.target.value})}
                  >
                      {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
              </div>
              
              {(canEdit || canManage) && (
                  <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl">
                      <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Assigned To (Admin Override)</label>
                      <select 
                          className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2 font-medium text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                          value={formData.assignedUserId}
                          onChange={e => setFormData({...formData, assignedUserId: e.target.value})}
                      >
                          <option value="">-- Unassigned (In Office) --</option>
                          {staff.filter(s => !s.archived).map(s => (
                              <option key={s.id} value={s.id}>{s.fullName}</option>
                          ))}
                      </select>
                      <p className="text-[10px] text-gray-400 mt-2 font-bold uppercase tracking-tight">Manual override of asset status</p>
                  </div>
              )}

              <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Purchase Date</label>
                  <input 
                      type="date"
                      className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                      value={formData.purchaseDate}
                      onChange={e => setFormData({...formData, purchaseDate: e.target.value})}
                  />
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
                    disabled={processing} 
                    type="submit" 
                    className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all uppercase tracking-widest text-[10px] disabled:opacity-50"
                  >
                      {processing ? 'Saving...' : (editingItem ? 'Save Changes' : 'Register Hardware')}
                  </button>
              </div>
          </form>
      </Modal>


      <Modal
        isOpen={isCheckOutModalOpen && !!selectedItem}
        onClose={() => setIsCheckOutModalOpen(false)}
        title="Check Out Asset"
        maxWidth="max-w-sm"
      >
          {selectedItem && (
            <form onSubmit={handleConfirmCheckOut} className="space-y-6">
                <div className="p-4 bg-blue-50/50 rounded-2xl text-sm text-blue-900 border border-blue-100 font-medium">
                    You are checking out <strong className="font-black underline">{selectedItem.name}</strong>.
                </div>
                
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest leading-relaxed">
                    This asset will be registered to your professional profile: <strong className="text-gray-900">{currentUser.fullName}</strong>.
                </div>

                <div className="flex flex-col gap-3 pt-6 border-t border-gray-100">
                    <button 
                      type="submit" 
                      className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black hover:bg-blue-700 shadow-xl shadow-blue-100 transition-all uppercase tracking-widest text-[10px] flex items-center justify-center"
                    >
                        <LogOut className="w-4 h-4 mr-2" /> Confirm Assignment
                    </button>
                    <button 
                      type="button"
                      onClick={() => setIsCheckOutModalOpen(false)} 
                      className="w-full py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
                    >
                      Cancel
                    </button>
                </div>
            </form>
          )}
      </Modal>


      <Modal
        isOpen={isCheckInModalOpen && !!selectedItem}
        onClose={() => setIsCheckInModalOpen(false)}
        title="Return Hardware"
        maxWidth="max-w-sm"
      >
          {selectedItem && (
            <form onSubmit={handleCheckIn} className="space-y-6">
                <div className="p-4 bg-green-50/50 rounded-2xl text-sm text-green-900 border border-green-100 font-medium">
                    Returning <strong className="font-black underline">{selectedItem.name}</strong> to office inventory.
                </div>
                
                <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Return Location</label>
                    <select 
                        required
                        className="w-full bg-gray-50 border-none rounded-2xl px-4 py-3 font-medium focus:ring-2 focus:ring-green-500 outline-none transition-all"
                        value={checkInLocationId}
                        onChange={e => setCheckInLocationId(e.target.value)}
                    >
                        {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                    <p className="text-[10px] text-gray-400 mt-2 font-bold uppercase tracking-tight">Select office where asset was left</p>
                </div>

                <div className="flex flex-col gap-3 pt-6 border-t border-gray-100">
                    <button 
                      type="submit" 
                      className="w-full py-4 bg-green-600 text-white rounded-2xl font-black hover:bg-green-700 shadow-xl shadow-green-100 transition-all uppercase tracking-widest text-[10px] flex items-center justify-center"
                    >
                        <Check className="w-4 h-4 mr-2" /> Complete Return
                    </button>
                    <button 
                      type="button"
                      onClick={() => setIsCheckInModalOpen(false)}
                      className="w-full py-3 text-gray-400 font-bold hover:text-gray-600 transition-colors uppercase tracking-widest text-[10px]"
                    >
                      Cancel
                    </button>
                </div>
            </form>
          )}
      </Modal>

    </div>
  );
};
