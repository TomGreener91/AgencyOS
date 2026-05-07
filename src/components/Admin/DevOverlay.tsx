import React, { useState } from 'react';
import { Bot, RefreshCcw, Trash2, ShieldCheck, Mail } from 'lucide-react';
import { dataService } from '../../services/dataService';
import * as INITIAL_DATA from '../../data/initialData';
import { getAdminAuth } from '../../lib/firebase';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';

export const DevOverlay: React.FC = () => {
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const performReset = async () => {
    if (!confirming) {
        setConfirming(true);
        return;
    }
    setLoading(true);
    try {
        await dataService.wipeDatabase();
        
        // Use the consistent initial data defined in initialData.ts
        const templateData = {
          SECTORS: INITIAL_DATA.SECTORS,
          REGIONS: INITIAL_DATA.REGIONS,
          OFFICES: INITIAL_DATA.OFFICES,
          TEAMS: INITIAL_DATA.TEAMS,
          PERMISSIONS: INITIAL_DATA.PERMISSIONS,
          ROLES: INITIAL_DATA.ROLES,
          STAFF: INITIAL_DATA.STAFF,
          CLIENTS: INITIAL_DATA.CLIENTS,
          ENGAGEMENTS: INITIAL_DATA.ENGAGEMENTS,
          PROJECTS: INITIAL_DATA.PROJECTS,
          ALLOCATIONS: INITIAL_DATA.ALLOCATIONS,
          HARDWARE: INITIAL_DATA.HARDWARE,
          QUOTES: INITIAL_DATA.QUOTES,
          LEAVE_REQUESTS: INITIAL_DATA.LEAVE_REQUESTS,
          QUOTE_TEMPLATES: INITIAL_DATA.QUOTE_TEMPLATES,
          PROJECT_EXPENSES: INITIAL_DATA.PROJECT_EXPENSES,
          TIMESHEETS: INITIAL_DATA.TIMESHEETS,
          STAFF_HISTORY_MAP: INITIAL_DATA.STAFF_HISTORY ? {} : {}, // Historical mapper handled by provider
          STAFF_HISTORY: INITIAL_DATA.STAFF_HISTORY
        };
        
        await dataService.seedDatabase(templateData);
        console.log("Database reset successfully with initial data");
        window.location.reload();
    } catch (e: any) {
        console.error("Reset failed: " + e.message);
        setConfirming(false);
    } finally {
        setLoading(false);
    }
  };

  const provisionAuthUsers = async () => {
    setProvisioning(true);
    setStatus("Provisioning...");
    try {
      const adminAuth = getAdminAuth();
      const staffToProvision = INITIAL_DATA.STAFF;
      const pass = 'AgencyOS2026!';
      
      let successCount = 0;
      let errorCount = 0;

      for (const member of staffToProvision) {
        try {
          const userCred = await createUserWithEmailAndPassword(adminAuth, member.email, pass);
          await updateProfile(userCred.user, { displayName: member.fullName });
          successCount++;
        } catch (err: any) {
          if (err.code === 'auth/email-already-in-use') {
             // Already exists, that's fine
             successCount++;
          } else {
             console.error(`Failed to provision ${member.email}:`, err);
             errorCount++;
          }
        }
      }
      
      await adminAuth.signOut();
      setStatus(`Success: ${successCount} users. Errors: ${errorCount}`);
      setTimeout(() => setStatus(null), 5000);
    } catch (e: any) {
      console.error("Provisioning failed:", e);
      setStatus("Provisioning failed: " + e.message);
    } finally {
      setProvisioning(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-[9999] flex flex-col items-end gap-2">
      {status && (
        <div className="bg-white border border-gray-100 shadow-xl p-3 rounded-xl mb-2 animate-bounce">
          <p className="text-xs font-bold text-gray-900">{status}</p>
        </div>
      )}
      
      <button
        onClick={provisionAuthUsers}
        disabled={provisioning}
        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-4 rounded-full shadow-lg flex items-center gap-2 transition-colors text-sm"
      >
        <ShieldCheck className={`w-4 h-4 ${provisioning ? 'animate-pulse' : ''}`} />
        {provisioning ? 'Provisioning...' : 'Provision Auth Users'}
      </button>

      <button
        onClick={performReset}
        disabled={loading}
        className={`${confirming ? 'bg-amber-600 hover:bg-amber-700' : 'bg-rose-600 hover:bg-rose-700'} text-white font-bold py-3 px-6 rounded-full shadow-2xl flex items-center gap-2 transition-colors`}
      >
        <RefreshCcw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
        {loading ? 'Resetting...' : (confirming ? 'Click to Confirm Wipe & Re-seed' : 'Hard Reset DB')}
      </button>
    </div>
  );
};
