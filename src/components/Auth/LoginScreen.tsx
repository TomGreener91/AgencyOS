
import React from 'react';
import { Staff } from '../../types';
import { User, Shield, Briefcase, PieChart } from 'lucide-react';

interface LoginScreenProps {
  onLogin: (staff: Staff) => void;
  staff: Staff[];
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin, staff }) => {
  
  // Filter for specific personas to show
  const adminPersona = staff.find(s => s.id === 'st_10'); // Ron
  const managerPersona = staff.find(s => s.id === 'st_9'); // Leslie
  const userPersona = staff.find(s => s.id === 'st_4'); // Tom

  const personas = [
    { staff: adminPersona, label: 'Admin / Director', icon: Shield, color: 'bg-indigo-600', hover: 'hover:bg-indigo-700' },
    { staff: managerPersona, label: 'Line Manager', icon: Briefcase, color: 'bg-blue-600', hover: 'hover:bg-blue-700' },
    { staff: userPersona, label: 'Staff Member', icon: User, color: 'bg-emerald-600', hover: 'hover:bg-emerald-700' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-gray-200 max-w-md w-full p-8 text-center space-y-8 animate-scale-in">
        
        <div>
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-200">
            <PieChart className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">AgencyOS</h1>
          <p className="text-gray-500 mt-2">Sign in to manage your agency</p>
        </div>

        <div className="space-y-3">
          {personas.map((persona, index) => {
            if (!persona.staff) return null;
            const Icon = persona.icon;
            
            return (
              <button
                key={persona.staff.id}
                onClick={() => onLogin(persona.staff!)}
                className={`w-full flex items-center p-4 rounded-xl border border-gray-200 hover:border-gray-300 transition-all hover:shadow-md group relative overflow-hidden text-left`}
              >
                <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white ${persona.color} mr-4 shadow-sm`}>
                   <Icon className="w-6 h-6" />
                </div>
                <div>
                   <div className="font-bold text-gray-900">{persona.staff.fullName}</div>
                   <div className="text-xs text-gray-500 font-medium uppercase tracking-wide">{persona.label}</div>
                </div>
                <div className="absolute right-4 opacity-0 group-hover:opacity-100 transition-opacity text-gray-400">
                   →
                </div>
              </button>
            );
          })}
        </div>

        <div className="text-xs text-gray-400">
          This is a demo environment. Authentication is simulated.
        </div>
      </div>
    </div>
  );
};
