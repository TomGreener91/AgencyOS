import React, { useState } from 'react';
import { Bot, RefreshCcw, Trash2 } from 'lucide-react';
import { dataService } from '../../services/dataService';
import * as MOCK_DATA from '../../data/mockData';

export const DevOverlay: React.FC = () => {
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);

  const performReset = async () => {
    if (!confirming) {
        setConfirming(true);
        return;
    }
    setLoading(true);
    try {
        await dataService.wipeDatabase();
        
        // Use the consistent mock data defined in mockData.ts
        const templateData = {
          SECTORS: MOCK_DATA.SECTORS,
          REGIONS: MOCK_DATA.REGIONS,
          OFFICES: MOCK_DATA.OFFICES,
          TEAMS: MOCK_DATA.TEAMS,
          PERMISSIONS: MOCK_DATA.PERMISSIONS,
          ROLES: MOCK_DATA.ROLES,
          STAFF: MOCK_DATA.STAFF,
          CLIENTS: MOCK_DATA.CLIENTS,
          ENGAGEMENTS: MOCK_DATA.ENGAGEMENTS,
          PROJECTS: MOCK_DATA.PROJECTS,
          ALLOCATIONS: MOCK_DATA.ALLOCATIONS,
          HARDWARE: MOCK_DATA.HARDWARE,
          QUOTES: MOCK_DATA.QUOTES,
          LEAVE_REQUESTS: MOCK_DATA.LEAVE_REQUESTS,
          QUOTE_TEMPLATES: MOCK_DATA.QUOTE_TEMPLATES,
          PROJECT_EXPENSES: MOCK_DATA.PROJECT_EXPENSES,
          TIMESHEETS: MOCK_DATA.TIMESHEETS,
          STAFF_HISTORY_MAP: MOCK_DATA.STAFF_HISTORY ? {} : {}, // Historical mapper handled by provider
          STAFF_HISTORY: MOCK_DATA.STAFF_HISTORY
        };
        
        await dataService.seedDatabase(templateData);
        alert("Database reset successfully with full production-ready data structure!");
        window.location.reload();
    } catch (e: any) {
        alert("Reset failed: " + e.message);
        setConfirming(false);
    } finally {
        setLoading(false);
    }
  };

  return (
    <button
      onClick={performReset}
      disabled={loading}
      className={`fixed bottom-4 right-4 z-[9999] ${confirming ? 'bg-amber-600 hover:bg-amber-700' : 'bg-rose-600 hover:bg-rose-700'} text-white font-bold py-3 px-6 rounded-full shadow-2xl flex items-center gap-2 transition-colors`}
    >
      <RefreshCcw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
      {loading ? 'Resetting...' : (confirming ? 'Click to Confirm Wipe & Re-seed' : 'Hard Reset DB')}
    </button>
  );
};
