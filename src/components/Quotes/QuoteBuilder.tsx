
import React, { useState, useEffect } from 'react';
import { Quote, StaffRole, QuoteLineItem, QuoteExpense, QuoteConfig, UpliftMultiplier, QuotePercentageItem, QuoteSection, QuoteTemplate, Staff } from '../../types';
import { Plus, Archive, Calculator, AlertCircle, X, Save, Percent, Globe, Layers, MoreHorizontal, RotateCcw, User } from 'lucide-react';
import { dataService } from '../../services/dataService';
import { calculateQuoteValues } from '../../utils/projectUtils';

interface QuoteBuilderProps {
  projectId: string;
  onClose: () => void;
  onSave: (quote: Quote) => void;
  baseQuote?: Quote; // Used when creating a new version
  initialData?: QuoteTemplate; // Used when loading from template (New)
  defaultUplift?: number;
  isExternal?: boolean; 
}

const PERCENTAGE_OPTIONS = [5, 10, 15, 20, 25, 30];

export const QuoteBuilder: React.FC<QuoteBuilderProps> = ({ projectId, onClose, onSave, baseQuote, initialData, defaultUplift, isExternal }) => {
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  
  // -- Initialization Logic --
  
  // 1. Description & Date
  const [description, setDescription] = useState(
      baseQuote ? baseQuote.description : 
      initialData ? initialData.name : ''
  );
  const [quoteDate, setQuoteDate] = useState(
      baseQuote ? baseQuote.config.quoteDate : new Date().toISOString().split('T')[0]
  );

  // 2. Sections & Items (Handle ID regeneration if template)
  const initializeStructure = () => {
      if (baseQuote) {
          // Versioning: Keep sections and items mostly as is (deep copy)
          // We don't regenerate IDs for items unless we want them to be distinct entities in DB, 
          // but usually versions might share item lineage or be completely separate. 
          // For simplicity, we assume completely separate records on save.
          const secs = baseQuote.sections && baseQuote.sections.length > 0 
            ? JSON.parse(JSON.stringify(baseQuote.sections)) 
            : [{ id: 'sec_default', name: 'Production' }];
          
          const its = JSON.parse(JSON.stringify(baseQuote.items)).map((i: any) => ({
              ...i,
              sectionId: i.sectionId || secs[0].id
          }));
          
          return { sections: secs, items: its };
      } else if (initialData) {
          // Template: Must regenerate IDs to avoid collisions if template used multiple times
          const sectionIdMap: Record<string, string> = {};
          const newSections = initialData.sections.map(s => {
              const newId = `sec_${Date.now()}_${Math.random().toString(36).substr(2,5)}`;
              sectionIdMap[s.id] = newId;
              return { ...s, id: newId };
          });

          const newItems = initialData.items.map(i => ({
              ...i,
              id: `qi_${Date.now()}_${Math.random().toString(36).substr(2,5)}`,
              sectionId: sectionIdMap[i.sectionId!] || newSections[0].id
          }));

          return { sections: newSections, items: newItems };
      } else {
          // Default Blank
          const defSec = { id: `sec_${Date.now()}`, name: 'Production' };
          return { sections: [defSec], items: [] };
      }
  };

  const { sections: initSections, items: initItems } = initializeStructure();
  const [sections, setSections] = useState<QuoteSection[]>(initSections);
  const [items, setItems] = useState<QuoteLineItem[]>(initItems);

  // 3. Percentage Items & Expenses
  const initializeExtras = () => {
      if (baseQuote) {
          return {
              pct: JSON.parse(JSON.stringify(baseQuote.percentageItems)),
              exp: JSON.parse(JSON.stringify(baseQuote.expenses)),
              cont: baseQuote.config.contingencyPercent
          };
      } else if (initialData) {
          // Regenerate IDs
          const newPct = initialData.percentageItems.map(p => ({
              ...p,
              id: `qpi_${Date.now()}_${Math.random().toString(36).substr(2,5)}`
          }));
          const newExp = initialData.expenses.map(e => ({
              ...e,
              id: `exp_${Date.now()}_${Math.random().toString(36).substr(2,5)}`
          }));
          return { pct: newPct, exp: newExp, cont: initialData.defaultContingencyPercent };
      } else {
          return { pct: [], exp: [], cont: 5 };
      }
  };

  const extras = initializeExtras();
  const [percentageItems, setPercentageItems] = useState<QuotePercentageItem[]>(extras.pct);
  const [expenses, setExpenses] = useState<QuoteExpense[]>(extras.exp);
  const [contingencyPercent, setContingencyPercent] = useState<number>(extras.cont);

  // 4. Config
  const [uplift, setUplift] = useState<UpliftMultiplier>(
    baseQuote ? baseQuote.config.upliftMultiplier : (defaultUplift || 1.6)
  );
  
  const [hasInitializedDefaults, setHasInitializedDefaults] = useState(false);

  // Load Rates & Initialize Defaults (Only if Blank)
  useEffect(() => {
    Promise.all([
      dataService.getRoles(quoteDate),
      dataService.getStaff()
    ]).then(([cards, allStaff]) => {
      setRoles(cards);
      setStaff(allStaff.filter(s => !s.archived));

      // Auto-populate defaults for completely new blank quotes only
      if (!baseQuote && !initialData && !hasInitializedDefaults && cards.length > 0) {
        const rolesToFind = [
            { name: 'Project Manager', pct: 10 },
            { name: 'Account Manager', pct: 10 },
            { name: 'Associate Project Director', pct: 5 },
            { name: 'Project Director', pct: 5 }
        ];
        
        const newDefaults: QuotePercentageItem[] = [];
        
        rolesToFind.forEach(target => {
            const match = cards.find(rc => rc.roleName?.toLowerCase() === target.name?.toLowerCase());
            if (match) {
                newDefaults.push({
                    id: `qpi_def_${match.id}`,
                    roleId: match.id,
                    roleName: match.roleName,
                    band: match.band,
                    percentage: target.pct,
                    rate: match.hourlyRate
                });
            }
        });

        if (newDefaults.length > 0) {
            setPercentageItems(prev => {
                return [...prev, ...newDefaults];
            });
        }
        setHasInitializedDefaults(true);
      }
    });
  }, [quoteDate, baseQuote, initialData, hasInitializedDefaults]);

  // --- Calculations ---
  
  const roundToQuarter = (value: number) => {
    return Math.round(value * 4) / 4;
  };

  // 1. Base Labor from Standard Resources
  const baseStandardLaborHours = items.reduce((acc, item) => acc + item.hours, 0);

  const quotePreview: Quote = {
    id: 'temp',
    quoteGroupId: 'temp',
    projectId,
    version: 1,
    description,
    status: 'Draft',
    dateCreated: quoteDate,
    items,
    percentageItems,
    expenses,
    config: { upliftMultiplier: uplift, contingencyPercent, quoteDate },
    externalLevyPercent: isExternal ? 8 : 0
  };

  const calculated = calculateQuoteValues(quotePreview);

  // --- Handlers: Section Management ---

  const handleAddSection = () => {
    const newSection: QuoteSection = {
      id: `sec_${Date.now()}`,
      name: 'New Section'
    };
    setSections([...sections, newSection]);
  };

  const handleUpdateSectionName = (id: string, name: string) => {
    setSections(sections.map(s => s.id === id ? { ...s, name } : s));
  };

  const handleDeleteSection = (id: string) => {
    if (sections.length === 1 && items.length > 0) {
      alert("Cannot delete the only section while items exist.");
      return;
    }
    
    if (items.some(i => i.sectionId === id)) {
        if (!window.confirm("This section contains items. Deleting it will remove those items. Continue?")) return;
    }

    setSections(sections.filter(s => s.id !== id));
    setItems(items.filter(i => i.sectionId !== id));
  };

  // --- Handlers: Standard Items ---

  const handleAddItem = (sectionId: string) => {
    if (roles.length === 0) return;
    const defaultRate = roles[0];
    const newItem: QuoteLineItem = {
      id: `qi_${Date.now()}`,
      roleId: defaultRate.id,
      roleName: defaultRate.roleName,
      band: defaultRate.band,
      hours: 1,
      rate: defaultRate.hourlyRate,
      total: defaultRate.hourlyRate, // 1 hour * rate
      sectionId
    };
    setItems([...items, newItem]);
  };

  const handleUpdateItem = (id: string, field: keyof QuoteLineItem, value: any) => {
    setItems(items.map(item => {
      if (item.id !== id) return item;

      const updatedItem = { ...item, [field]: value };
      
      // If role changed, update rate and defaults
      if (field === 'roleId') {
        const role = roles.find(rc => rc.id === value);
        if (role) {
            updatedItem.roleName = role.roleName;
            updatedItem.band = role.band;
            updatedItem.rate = role.hourlyRate;
        }
      }

      // Recalculate total if hours or rate changes
      updatedItem.total = updatedItem.hours * updatedItem.rate;
      return updatedItem;
    }));
  };

  const handleRemoveItem = (id: string) => {
    setItems(items.filter(i => i.id !== id));
  };

  // --- Handlers: Percentage Items ---

  const handleAddPercentageItem = () => {
     if (roles.length === 0) return;
     // Prefer finding a Project Manager role if available, else first
     const pmRole = roles.find(rc => rc.roleName.includes('Manager')) || roles[0];
     
     const newItem: QuotePercentageItem = {
         id: `qpi_${Date.now()}`,
         roleId: pmRole.id,
         roleName: pmRole.roleName,
         band: pmRole.band,
         percentage: 10,
         rate: pmRole.hourlyRate
     };
     setPercentageItems([...percentageItems, newItem]);
  };

  const handleUpdatePercentageItem = (id: string, field: keyof QuotePercentageItem, value: any) => {
    setPercentageItems(percentageItems.map(item => {
        if (item.id !== id) return item;
        const updatedItem = { ...item, [field]: value };

        if (field === 'roleId') {
            const role = roles.find(rc => rc.id === value);
            if (role) {
                updatedItem.roleName = role.roleName;
                updatedItem.band = role.band;
                updatedItem.rate = role.hourlyRate;
            }
        }
        return updatedItem;
    }));
  };

  const handleRemovePercentageItem = (id: string) => {
      setPercentageItems(percentageItems.filter(i => i.id !== id));
  };

  // --- Handlers: Expenses ---

  const handleAddExpense = () => {
    setExpenses([...expenses, { id: `exp_${Date.now()}`, description: '', amount: 0 }]);
  };

  const handleUpdateExpense = (id: string, field: keyof QuoteExpense, value: any) => {
    setExpenses(expenses.map(e => e.id === id ? { ...e, [field]: value } : e));
  };

  const handleRemoveExpense = (id: string) => {
    setExpenses(expenses.filter(e => e.id !== id));
  };

  // --- Save ---

  const handleResetRate = async (itemId: string, isPercentage: boolean) => {
    // Re-fetch roles for the target date to be sure, or use existing if already filtered
    const roleCard = roles.find(r => 
        isPercentage 
        ? percentageItems.find(i => i.id === itemId)?.roleId === r.id
        : items.find(i => i.id === itemId)?.roleId === r.id
    );
    
    if (roleCard) {
        if (isPercentage) {
            handleUpdatePercentageItem(itemId, 'rate', roleCard.hourlyRate);
        } else {
            handleUpdateItem(itemId, 'rate', roleCard.hourlyRate);
        }
    }
  };

  const handleFinalSave = () => {
    const newQuote: Quote = {
      id: `qt_${Date.now()}`,
      projectId,
      quoteGroupId: baseQuote ? baseQuote.quoteGroupId : `qg_${Date.now()}`,
      version: baseQuote ? baseQuote.version + 1 : 1,
      description,
      status: 'Draft',
      dateCreated: new Date().toISOString().split('T')[0],
      sections,
      items,
      percentageItems,
      expenses,
      config: {
        upliftMultiplier: uplift,
        contingencyPercent: contingencyPercent,
        quoteDate
      },
      externalLevyPercent: isExternal ? 8 : 0
    };
    onSave(newQuote);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-2 md:p-4 animate-fade-in">
      <div className="bg-white rounded-xl md:rounded-2xl w-full max-w-6xl h-full md:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-scale-in">
        
        {/* Header */}
        <div className="px-4 md:px-6 py-4 border-b border-gray-200 flex justify-between items-center bg-gray-50 shrink-0">
          <div>
            <h2 className="text-lg md:text-xl font-bold text-gray-900 flex items-center gap-2">
              <Calculator className="w-5 h-5 text-blue-600" />
              {baseQuote ? `New Version (v${baseQuote.version + 1})` : 'Quote Builder'}
            </h2>
            <p className="text-xs md:text-sm text-gray-500 hidden sm:block">
              {baseQuote ? `Based on: ${baseQuote.description}` : 
               initialData ? `Template: ${initialData.name}` : 'Create a comprehensive cost estimate'}
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full transition-colors">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 md:space-y-8">
          
          {/* 1. General Info */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 md:gap-6">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Quote Description</label>
              <input 
                type="text" 
                className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="e.g. Phase 2 Production Scope"
                value={description}
                onChange={e => setDescription(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Effective Date</label>
              <input 
                type="date" 
                className="w-full border border-gray-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                value={quoteDate}
                onChange={e => setQuoteDate(e.target.value)}
              />
            </div>
            <div>
               <label className="block text-sm font-medium text-gray-700 mb-1">Contingency %</label>
               <div className="relative">
                  <input 
                     type="number"
                     min="0"
                     max="100"
                     className="w-full border border-gray-300 rounded-lg p-2 pr-8 focus:ring-2 focus:ring-blue-500 outline-none"
                     value={contingencyPercent}
                     onChange={e => setContingencyPercent(parseFloat(e.target.value))}
                  />
                  <span className="absolute right-3 top-2 text-gray-400 text-sm">%</span>
               </div>
               <p className="text-[10px] text-gray-400 mt-1">Applied to Labor Only</p>
            </div>
          </div>

          {/* 2. Labor Resource Costs (Grouped by Sections) */}
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-gray-500" />
                  Standard Resources
              </h3>
            </div>
            
            {/* Iterate Sections */}
            {sections.map((section, index) => {
                const sectionItems = items.filter(i => i.sectionId === section.id);
                return (
                    <div key={section.id} className="border border-gray-200 rounded-lg overflow-hidden">
                        {/* Section Header */}
                        <div className="bg-gray-100 p-3 flex justify-between items-center border-b border-gray-200">
                            <div className="flex-1 mr-4">
                                <input 
                                    type="text"
                                    className="bg-transparent font-bold text-gray-700 focus:bg-white focus:ring-1 focus:ring-blue-500 px-2 py-1 rounded w-full max-w-sm"
                                    value={section.name}
                                    onChange={(e) => handleUpdateSectionName(section.id, e.target.value)}
                                    placeholder="Section Name"
                                />
                            </div>
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={() => handleAddItem(section.id)}
                                    className="text-xs bg-white border border-gray-300 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 text-gray-600 font-medium px-3 py-1.5 rounded-md flex items-center transition-colors"
                                >
                                    <Plus className="w-3 h-3 mr-1" /> Add Role
                                </button>
                                {sections.length > 1 && (
                                    <button 
                                        onClick={() => handleDeleteSection(section.id)}
                                        className="text-gray-400 hover:text-red-500 p-1.5 rounded hover:bg-gray-200 transition-colors"
                                        title="Delete Section"
                                    >
                                        <Archive className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Items Table */}
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase min-w-[200px]">Role & Band</th>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase min-w-[150px]">Person (Optional)</th>
                                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase min-w-[80px]">Hours</th>
                                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase min-w-[120px]">Rate</th>
                                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase min-w-[100px]">Total</th>
                                        <th className="px-4 py-2 w-10"></th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-100">
                                    {sectionItems.map(item => (
                                        <tr key={item.id} className="group hover:bg-gray-50">
                                            <td className="px-4 py-2">
                                                <select 
                                                className="w-full border-gray-300 rounded-md text-sm focus:ring-blue-500 focus:border-blue-500 py-1"
                                                value={item.roleId}
                                                onChange={(e) => handleUpdateItem(item.id, 'roleId', e.target.value)}
                                                >
                                                {roles.map(rc => (
                                                    <option key={rc.id} value={rc.id}>
                                                    {rc.roleName} — {rc.band}
                                                    </option>
                                                ))}
                                                </select>
                                            </td>
                                            <td className="px-4 py-2">
                                                <select 
                                                className="w-full border-gray-300 rounded-md text-sm focus:ring-blue-500 focus:border-blue-500 py-1"
                                                value={item.staffId || ''}
                                                onChange={(e) => handleUpdateItem(item.id, 'staffId', e.target.value || undefined)}
                                                >
                                                <option value="">N/A</option>
                                                {staff.filter(s => s.jobTitle === item.roleName || !item.roleName).map(s => (
                                                    <option key={s.id} value={s.id}>{s.fullName}</option>
                                                ))}
                                                </select>
                                            </td>
                                            <td className="px-4 py-2">
                                                <input 
                                                type="number" 
                                                min="0" step="1"
                                                className="w-full text-right border-gray-300 rounded-md text-sm py-1"
                                                value={item.hours}
                                                onChange={(e) => handleUpdateItem(item.id, 'hours', parseFloat(e.target.value))}
                                                />
                                            </td>
                                            <td className="px-4 py-2">
                                                <div className="flex items-center gap-1">
                                                    <div className="relative flex-1">
                                                        <span className="absolute left-2 top-1.5 text-gray-400 text-xs">£</span>
                                                        <input 
                                                            type="number" 
                                                            className="w-full text-right pl-4 border-gray-300 rounded-md text-sm py-1 bg-gray-50"
                                                            value={item.rate}
                                                            onChange={(e) => handleUpdateItem(item.id, 'rate', parseFloat(e.target.value))}
                                                        />
                                                    </div>
                                                    <button 
                                                        onClick={() => handleResetRate(item.id, false)}
                                                        className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                                                        title="Reset to Rate Card value"
                                                    >
                                                        <RotateCcw className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                            <td className="px-4 py-2 text-right font-medium text-gray-900">
                                                £{item.total?.toLocaleString()}
                                            </td>
                                            <td className="px-4 py-2 text-center">
                                                <button onClick={() => handleRemoveItem(item.id)} className="text-gray-300 group-hover:text-red-400 hover:text-red-500 transition-colors">
                                                <Archive className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    {sectionItems.length === 0 && (
                                        <tr><td colSpan={5} className="px-4 py-4 text-center text-gray-400 text-xs italic">No roles added to this section.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                );
            })}

            <button 
                onClick={handleAddSection}
                className="w-full py-3 border-2 border-dashed border-gray-300 rounded-lg text-gray-500 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all flex items-center justify-center font-medium"
            >
                <Plus className="w-4 h-4 mr-2" /> Add New Section
            </button>

            <div className="flex justify-end text-sm text-gray-600 border-t border-gray-200 pt-3">
              <div className="flex gap-4">
                  <span>Total Hours: <span className="font-semibold">{baseStandardLaborHours}</span></span>
                  <span>Base Total: <span className="font-semibold">£{calculated.baseLaborCost?.toLocaleString()}</span></span>
              </div>
            </div>
          </div>

          {/* 3. Percentage Based Resources */}
          <div className="space-y-3">
             <div className="flex justify-between items-center">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <Percent className="w-5 h-5 text-gray-500" />
                    Percentage-based Resources
                </h3>
                <button onClick={handleAddPercentageItem} className="text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center">
                    <Plus className="w-4 h-4 mr-1" /> Add Resource
                </button>
             </div>
             <div className="text-xs text-gray-500 mb-2">
                Roles calculated as a percentage of the <strong>{baseStandardLaborHours}</strong> standard hours (rounded to nearest 0.25).
             </div>

             <div className="border border-gray-200 rounded-lg overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase min-w-[200px]">Role & Band</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase min-w-[150px]">Person (Optional)</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase min-w-[120px]">Allocation %</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase min-w-[100px]">Calc. Hours</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase min-w-[100px]">Rate</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase min-w-[100px]">Total</th>
                            <th className="px-4 py-3 w-10"></th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {percentageItems.map(item => {
                            const baseHours = items.reduce((acc, i) => acc + i.hours, 0);
                            const calcHours = Math.round(baseHours * (item.percentage / 100) * 4) / 4;
                            const itemTotal = calcHours * item.rate;

                            return (
                                <tr key={item.id}>
                                    <td className="px-4 py-2">
                                        <select 
                                            className="w-full border-gray-300 rounded-md text-sm focus:ring-blue-500 focus:border-blue-500 py-1"
                                            value={item.roleId}
                                            onChange={(e) => handleUpdatePercentageItem(item.id, 'roleId', e.target.value)}
                                        >
                                            {roles.map(rc => (
                                                <option key={rc.id} value={rc.id}>
                                                    {rc.roleName} — {rc.band}
                                                </option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-4 py-2">
                                        <select 
                                            className="w-full border-gray-300 rounded-md text-sm focus:ring-blue-500 focus:border-blue-500 py-1"
                                            value={item.staffId || ''}
                                            onChange={(e) => handleUpdatePercentageItem(item.id, 'staffId', e.target.value || undefined)}
                                        >
                                            <option value="">N/A</option>
                                            {staff.filter(s => s.jobTitle === item.roleName || !item.roleName).map(s => (
                                                <option key={s.id} value={s.id}>{s.fullName}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-4 py-2">
                                        <select
                                            className="w-full text-right border-gray-300 rounded-md text-sm py-1"
                                            value={item.percentage}
                                            onChange={(e) => handleUpdatePercentageItem(item.id, 'percentage', parseFloat(e.target.value))}
                                        >
                                            {PERCENTAGE_OPTIONS.map(opt => (
                                                <option key={opt} value={opt}>{opt}%</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-4 py-2 text-right text-gray-700 bg-gray-50">
                                        {calcHours}
                                    </td>
                                    <td className="px-4 py-2">
                                        <div className="flex items-center gap-1">
                                            <div className="relative flex-1">
                                                <span className="absolute left-2 top-1.5 text-gray-400 text-xs">£</span>
                                                <input 
                                                    type="number" 
                                                    className="w-full text-right pl-4 border-gray-300 rounded-md text-sm py-1 bg-gray-50"
                                                    value={item.rate}
                                                    onChange={(e) => handleUpdatePercentageItem(item.id, 'rate', parseFloat(e.target.value))}
                                                />
                                            </div>
                                            <button 
                                                onClick={() => handleResetRate(item.id, true)}
                                                className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                                                title="Reset to Rate Card value"
                                            >
                                                <RotateCcw className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </td>
                                    <td className="px-4 py-2 text-right font-medium text-gray-900">
                                        £{itemTotal?.toLocaleString()}
                                    </td>
                                    <td className="px-4 py-2 text-center">
                                        <button onClick={() => handleRemovePercentageItem(item.id)} className="text-gray-400 hover:text-red-500">
                                            <Archive className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                         {percentageItems.length === 0 && (
                             <tr><td colSpan={6} className="px-4 py-4 text-center text-gray-400 text-sm italic">No percentage-based resources added.</td></tr>
                         )}
                    </tbody>
                </table>
             </div>
          </div>

          {/* 4. Modifiers & Expenses Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            {/* Expenses */}
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-semibold text-gray-900">Expenses & Costs</h3>
                <button onClick={handleAddExpense} className="text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center">
                  <Plus className="w-4 h-4 mr-1" /> Add Expense
                </button>
              </div>
              <div className="bg-gray-50 rounded-lg p-4 space-y-3 border border-gray-200">
                {expenses.map(exp => (
                  <div key={exp.id} className="flex gap-2">
                    <input 
                      type="text" 
                      placeholder="Description"
                      className="flex-1 border-gray-300 rounded-md text-sm p-2"
                      value={exp.description}
                      onChange={(e) => handleUpdateExpense(exp.id, 'description', e.target.value)}
                    />
                    <div className="relative w-24 sm:w-32 shrink-0">
                      <span className="absolute left-2 top-2 text-gray-400 text-xs">£</span>
                      <input 
                        type="number"
                        className="w-full pl-6 border-gray-300 rounded-md text-sm p-2"
                        value={exp.amount}
                        onChange={(e) => handleUpdateExpense(exp.id, 'amount', parseFloat(e.target.value))}
                      />
                    </div>
                    <button onClick={() => handleRemoveExpense(exp.id)} className="text-gray-400 hover:text-red-500 p-2 shrink-0">
                      <Archive className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {expenses.length === 0 && <div className="text-sm text-gray-400 text-center py-2">No additional expenses</div>}
              </div>
            </div>

            {/* Calculations Panel */}
            <div className="bg-slate-50 rounded-xl p-6 border border-slate-200 space-y-4">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Quote Summary</h3>
              
              {/* Uplift - Read Only */}
              <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                 <div>
                   <label className="text-sm font-medium text-slate-700 block">Uplift Multiplier</label>
                   <span className="text-xs text-slate-500">Defined in Project Settings</span>
                 </div>
                 <div className="flex items-center">
                    <span className="text-sm font-bold mr-2">x</span>
                    <span className="text-sm font-bold bg-slate-100 px-3 py-1 rounded text-slate-700">
                       {uplift}
                    </span>
                 </div>
              </div>

              {/* Breakdown */}
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Standard Labor</span>
                  <span>£{calculated.baseLaborCost?.toLocaleString()}</span>
                </div>
                {calculated.percentageLaborCost > 0 && (
                    <div className="flex justify-between text-slate-600">
                        <span>Percentage-based Resources</span>
                        <span>£{calculated.percentageLaborCost?.toLocaleString()}</span>
                    </div>
                )}
                <div className="flex justify-between text-slate-800 font-medium pt-1">
                  <span>Total Base Labor</span>
                  <span>£{calculated.totalLaborCost?.toLocaleString()}</span>
                </div>
                
                <div className="h-px bg-slate-200 my-1"></div>

                <div className="flex justify-between text-slate-600">
                  <span>Uplifted Labor ({uplift}x)</span>
                  <span className="font-medium text-slate-900">£{calculated.upliftedLaborCost?.toLocaleString()}</span>
                </div>
                
                {/* Contingency Row */}
                <div className="flex justify-between text-slate-600">
                   <div className="flex items-center gap-1">
                     <span>Contingency</span>
                     <span className="text-xs text-slate-400">({contingencyPercent}%)</span>
                   </div>
                   <span>£{calculated.contingencyAmount?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                </div>

                <div className="h-px bg-slate-200 my-1"></div>

                <div className="flex justify-between text-slate-600">
                  <span>Expenses</span>
                  <span>£{calculated.totalExpenses?.toLocaleString()}</span>
                </div>

                {isExternal && (
                    <>
                        <div className="h-px bg-slate-200 my-1"></div>
                        <div className="flex justify-between text-blue-800 bg-blue-50 p-1 rounded">
                            <div className="flex items-center gap-1">
                                <Globe className="w-3 h-3" />
                                <span>External Levy (8%)</span>
                            </div>
                            <span>£{calculated.externalLevyAmount?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                        </div>
                    </>
                )}
                
                <div className="h-px bg-slate-200 my-2"></div>
              </div>

              {/* Total */}
              <div className="pt-4 border-t border-slate-300 mt-4">
                <div className="flex justify-between items-end">
                  <span className="text-lg font-bold text-slate-900">Total Estimate</span>
                  <span className="text-2xl font-bold text-blue-600">£{calculated.totalAmount?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                </div>
              </div>
            </div>

          </div>

        </div>

        {/* Footer */}
        <div className="px-4 md:px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-end gap-3 shrink-0">
          <button onClick={onClose} className="px-4 py-2 text-gray-700 font-medium hover:bg-gray-200 rounded-lg transition-colors">
            Cancel
          </button>
          <button 
            onClick={handleFinalSave}
            className="px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 shadow-sm flex items-center transition-colors"
          >
            <Save className="w-4 h-4 mr-2" />
            {baseQuote ? 'Save New Version' : 'Save Quote'}
          </button>
        </div>

      </div>
    </div>
  );
};
