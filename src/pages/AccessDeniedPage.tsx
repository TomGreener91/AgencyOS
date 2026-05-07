
import React from 'react';
import { ShieldAlert, ArrowLeft, Home } from 'lucide-react';
import { Card } from '../components/Shared/UI/Card';

interface AccessDeniedPageProps {
  onNavigateHome: () => void;
}

export const AccessDeniedPage: React.FC<AccessDeniedPageProps> = ({ onNavigateHome }) => {
  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <Card className="max-w-md w-full text-center p-8 border-t-4 border-t-red-500 shadow-xl shadow-red-50">
        <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
          <ShieldAlert className="w-10 h-10 text-red-600 animate-pulse" />
        </div>
        
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Restricted</h1>
        <p className="text-gray-500 mb-8">
          You don't have the required permissions to view this module. If you believe this is an error, please contact your system administrator.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={onNavigateHome}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all active:scale-[0.98] shadow-lg shadow-blue-100"
          >
            <Home className="w-4 h-4" />
            Go to My Data
          </button>
          <button
            onClick={() => window.history.back()}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-gray-50 text-gray-600 rounded-xl font-bold hover:bg-gray-100 transition-all active:scale-[0.98] border border-gray-100"
          >
            <ArrowLeft className="w-4 h-4" />
            Go Back
          </button>
        </div>

        <div className="mt-12 pt-8 border-t border-gray-50">
          <p className="text-[10px] text-gray-400 uppercase font-black tracking-widest">
            Security Reference: ERR_AUTH_INSUFFICIENT_PERMISSIONS
          </p>
        </div>
      </Card>
    </div>
  );
};
