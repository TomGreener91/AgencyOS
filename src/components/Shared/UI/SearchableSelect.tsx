import React, { useState, useRef, useEffect } from 'react';
import { Search, X, ChevronDown, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export interface SelectOption {
  id: string;
  label: string;
  description?: string;
  subLabel?: string;
}

interface SearchableSelectProps {
  options: SelectOption[];
  selectedIds: string[];
  onChange: (selectedIds: string[]) => void;
  placeholder?: string;
  label?: string;
  multi?: boolean;
  maxHeight?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  options,
  selectedIds,
  onChange,
  placeholder = "Select options...",
  label,
  multi = true,
  maxHeight = "max-h-60"
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = options.filter(option => 
    option.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (option.subLabel && option.subLabel.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const toggleOption = (id: string) => {
    if (multi) {
      if (selectedIds.includes(id)) {
        onChange(selectedIds.filter(selectedId => selectedId !== id));
      } else {
        onChange([...selectedIds, id]);
      }
    } else {
      onChange([id]);
      setIsOpen(false);
      setSearchTerm('');
    }
  };

  const removeOption = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    onChange(selectedIds.filter(selectedId => selectedId !== id));
  };

  const selectedOptions = options.filter(option => selectedIds.includes(option.id));

  return (
    <div className="relative" ref={containerRef}>
      {label && (
        <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">
          {label}
        </label>
      )}
      
      <div 
        className={`w-full bg-gray-50 border-none rounded-2xl px-4 py-3 min-h-[48px] flex flex-wrap gap-2 items-center cursor-pointer focus-within:ring-2 focus-within:ring-blue-500 transition-all ${isOpen ? 'ring-2 ring-blue-500' : ''}`}
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) setTimeout(() => inputRef.current?.focus(), 100);
        }}
      >
        {selectedOptions.length > 0 ? (
          <>
            {selectedOptions.map(option => (
              <span 
                key={option.id}
                className="bg-blue-600 text-white text-[10px] font-black uppercase tracking-tighter px-3 py-1 rounded-lg flex items-center gap-1 shadow-md shadow-blue-100"
              >
                {option.label}
                <button 
                  onClick={(e) => removeOption(e, option.id)}
                  className="hover:bg-blue-700 rounded-full p-0.5"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
          </>
        ) : (
          <span className="text-gray-400 font-medium">{placeholder}</span>
        )}
        
        <div className="flex-1 min-w-[50px]">
          {isOpen && (
             <input
              ref={inputRef}
              type="text"
              className="w-full bg-transparent border-none p-0 focus:ring-0 text-sm font-medium outline-none"
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClick={(e) => e.stopPropagation()}
            />
          )}
        </div>
        
        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
            className={`absolute z-50 left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden ${maxHeight} overflow-y-auto no-scrollbar`}
          >
            {filteredOptions.length > 0 ? (
              <div className="p-2 space-y-1">
                {filteredOptions.map(option => {
                  const isSelected = selectedIds.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => toggleOption(option.id)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl transition-all text-left ${isSelected ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'}`}
                    >
                      <div className="flex flex-col">
                        <span className="text-sm font-bold">{option.label}</span>
                        {option.subLabel && <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">{option.subLabel}</span>}
                      </div>
                      {isSelected && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-gray-400">
                <Search className="w-8 h-8 mx-auto mb-2 opacity-20" />
                <p className="text-sm font-bold uppercase tracking-widest text-[10px]">No matches found</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
