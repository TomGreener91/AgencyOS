
import React from 'react';
import { LayoutDashboard, Users, Briefcase, Calendar, PieChart, Settings, LogOut, X, Shield, MessageSquare, Monitor } from 'lucide-react';
import { Staff } from '../../../types';

interface SidebarProps {
  activePage: string;
  onNavigate: (page: string) => void;
  isOpen: boolean;
  onClose: () => void;
  currentUser?: Staff;
  onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activePage, onNavigate, isOpen, onClose, currentUser, onLogout }) => {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'crm', label: 'CRM', icon: Users },
    { id: 'engagements', label: 'Engagements', icon: MessageSquare },
    { id: 'projects', label: 'Projects', icon: Briefcase },
    { id: 'resources', label: 'Resourcing', icon: Calendar },
    { id: 'hardware', label: 'Hardware', icon: Monitor },
    { id: 'leave', label: 'Leave', icon: Settings },
    { id: 'admin', label: 'Admin', icon: Shield },
  ];

  return (
    <>
      <aside 
        className={`
          fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-white 
          transform transition-transform duration-300 ease-in-out shadow-xl
          ${isOpen ? 'translate-x-0' : '-translate-x-full'} 
          md:translate-x-0 flex flex-col
        `}
      >
        <div className="p-6 border-b border-slate-800 flex justify-between items-center shrink-0">
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
              <PieChart className="w-5 h-5 text-white" />
            </div>
            AgencyOS
          </h1>
          <button onClick={onClose} className="md:hidden text-slate-400 hover:text-white">
            <X className="w-6 h-6" />
          </button>
        </div>

        <nav className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 mr-3" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 shrink-0">
          {currentUser && (
            <div className="flex items-center gap-3 px-4 mb-4">
               <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold border border-slate-600">
                  {currentUser.fullName.slice(0,2).toUpperCase()}
               </div>
               <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">{currentUser.fullName}</div>
                  <div className="text-xs text-slate-400 truncate">{currentUser.jobTitle}</div>
               </div>
            </div>
          )}
          <button 
            onClick={onLogout}
            className="flex items-center w-full px-4 py-2 text-sm font-medium text-slate-400 hover:text-white transition-colors hover:bg-slate-800 rounded-lg"
          >
            <LogOut className="w-5 h-5 mr-3" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
};
