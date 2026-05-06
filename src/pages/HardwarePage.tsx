
import React, { useState, useEffect, useMemo } from 'react';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { dataService } from '../services/dataService';
import { HardwareItem, Office, Staff, HardwareType, HardwareCondition, PermissionId } from '../types';
import { Search, Filter, Plus, Monitor, Smartphone, MousePointer, MapPin, User, LogOut, LogIn, X, Briefcase, Tablet, Laptop, Check, Edit2, Archive, ArchiveRestore } from 'lucide-react';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';

interface HardwarePageProps {
  currentUser: Staff;
  permissions: PermissionId[];
}

export const HardwarePage: React.FC<HardwarePageProps> = ({ currentUser, permissions }) => {
  const canManage = permissions.includes('manage_hardware') || permissions.includes('admin');
  const canCheckout = permissions.includes('checkout_hardware') || canManage;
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
            {canManage && (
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
                                              {canManage && (
                                                  <>
                                                      <button 
                                                          type="button"
                                                          onClick={() => handleOpenEdit(item)}
                                                          className="text-gray-400 hover:text-blue-600 p-1.5 rounded hover:bg-gray-100"
                                                          title="Edit"
                                                      >
                                                          <Edit2 className="w-4 h-4" />
                                                      </button>
                                                      <button 
                                                          type="button"
                                                          onClick={() => handleDelete(item.id)}
                                                          className="text-gray-400 hover:text-red-500 p-1.5 rounded hover:bg-gray-100"
                                                          title={item.archived ? 'Restore' : 'Archive'}
                                                      >
                                                          {item.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                                                      </button>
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

      {/* Add / Edit Modal */}
      {isModalOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
              <div className="bg-white rounded-xl w-full max-w-md p-6 shadow-xl animate-scale-in max-h-[90vh] overflow-y-auto">
                  <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-bold">{editingItem ? 'Edit Hardware' : 'Add Hardware'}</h3>
                      <button onClick={() => setIsModalOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                  </div>
                  <form onSubmit={handleSave} className="space-y-4">
                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Item Name</label>
                          <input 
                              required
                              type="text"
                              className="w-full border border-gray-300 rounded-lg p-2"
                              value={formData.name}
                              onChange={e => setFormData({...formData, name: e.target.value})}
                              placeholder="e.g. MacBook Pro 16"
                          />
                      </div>
                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Serial Number</label>
                          <input 
                              type="text"
                              className="w-full border border-gray-300 rounded-lg p-2"
                              value={formData.serialNumber}
                              onChange={e => setFormData({...formData, serialNumber: e.target.value})}
                          />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                              <select 
                                  className="w-full border border-gray-300 rounded-lg p-2"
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
                              <label className="block text-sm font-medium text-gray-700 mb-1">Condition</label>
                              <select 
                                  className="w-full border border-gray-300 rounded-lg p-2"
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
                          <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                          <select 
                              required
                              className="w-full border border-gray-300 rounded-lg p-2"
                              value={formData.officeId}
                              onChange={e => setFormData({...formData, officeId: e.target.value})}
                          >
                              {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                          </select>
                      </div>
                      
                      {canManage && (
                          <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                              <label className="block text-sm font-medium text-gray-700 mb-1">Assigned To (Admin Override)</label>
                              <select 
                                  className="w-full border border-gray-300 rounded-lg p-2 text-sm"
                                  value={formData.assignedUserId}
                                  onChange={e => setFormData({...formData, assignedUserId: e.target.value})}
                              >
                                  <option value="">-- Unassigned (In Office) --</option>
                                  {staff.filter(s => !s.archived).map(s => (
                                      <option key={s.id} value={s.id}>{s.fullName}</option>
                                  ))}
                              </select>
                              <p className="text-xs text-gray-500 mt-1">Use this to force check-out or fix assignments.</p>
                          </div>
                      )}

                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Date (Optional)</label>
                          <input 
                              type="date"
                              className="w-full border border-gray-300 rounded-lg p-2"
                              value={formData.purchaseDate}
                              onChange={e => setFormData({...formData, purchaseDate: e.target.value})}
                          />
                      </div>
                      <div className="flex justify-end pt-4">
                          <button disabled={processing} type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50">
                              {processing ? 'Saving...' : (editingItem ? 'Save Changes' : 'Add Item')}
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      {/* Check Out Confirmation Modal */}
      {isCheckOutModalOpen && selectedItem && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
              <div className="bg-white rounded-xl w-full max-w-sm p-6 shadow-xl animate-scale-in">
                  <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-bold">Check Out Item</h3>
                      <button onClick={() => setIsCheckOutModalOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                  </div>
                  <form onSubmit={handleConfirmCheckOut} className="space-y-4">
                      <div className="p-3 bg-blue-50 rounded-lg text-sm text-blue-800 mb-4 border border-blue-100">
                          Confirming check out of <strong>{selectedItem.name}</strong>.
                      </div>
                      
                      <div className="text-sm text-gray-600">
                          This item will be assigned to <strong>{currentUser.fullName}</strong>.
                      </div>

                      <div className="flex justify-end pt-4 gap-2">
                          <button 
                            type="button"
                            onClick={() => setIsCheckOutModalOpen(false)} 
                            className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium"
                          >
                            Cancel
                          </button>
                          <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 flex items-center">
                              <LogOut className="w-4 h-4 mr-2" /> Confirm Check Out
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      {/* Check In / Move Modal */}
      {isCheckInModalOpen && selectedItem && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
              <div className="bg-white rounded-xl w-full max-w-sm p-6 shadow-xl animate-scale-in">
                  <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-bold">Check In Item</h3>
                      <button onClick={() => setIsCheckInModalOpen(false)}><X className="w-5 h-5 text-gray-400" /></button>
                  </div>
                  <form onSubmit={handleCheckIn} className="space-y-4">
                      <div className="p-3 bg-gray-50 rounded-lg text-sm text-gray-600 mb-4">
                          Checking in <strong>{selectedItem.name}</strong>.
                      </div>
                      
                      <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Return Location</label>
                          <p className="text-xs text-gray-500 mb-2">If you are returning this item to a different office, select it below.</p>
                          <select 
                              required
                              className="w-full border border-gray-300 rounded-lg p-2"
                              value={checkInLocationId}
                              onChange={e => setCheckInLocationId(e.target.value)}
                          >
                              {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                          </select>
                      </div>

                      <div className="flex justify-end pt-2">
                          <button type="submit" className="bg-green-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-700 flex items-center">
                              <Check className="w-4 h-4 mr-2" /> Confirm Return
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      )}
    </div>
  );
};
