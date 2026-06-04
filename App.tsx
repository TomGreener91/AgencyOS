
import React, { useState, useEffect } from 'react';
import { Sidebar } from './src/components/Shared/Layout/Sidebar';
import { DevOverlay } from './src/components/Admin/DevOverlay';
import { LoginScreen } from './src/components/Auth/LoginScreen';
import { DashboardPage } from './src/pages/DashboardPage';
import { CRMPage } from './src/pages/CRMPage';
import { ProjectsPage } from './src/pages/ProjectsPage';
import { ResourcePage } from './src/pages/ResourcePage';
import { LeavePage } from './src/pages/LeavePage';
import { ProjectDetailPage } from './src/pages/ProjectDetailPage';
import { AdminPage } from './src/pages/AdminPage';
import { ClientDetailPage } from './src/pages/ClientDetailPage';
import { EngagementsPage } from './src/pages/EngagementsPage';
import { HardwarePage } from './src/pages/HardwarePage';
import { ClientQuoteReviewPage } from './src/pages/ClientQuoteReviewPage'; 
import { MyDataPage } from './src/pages/MyDataPage';
import { AccessDeniedPage } from './src/pages/AccessDeniedPage';
import { Menu, PieChart } from 'lucide-react';
import { Staff, Permission, PermissionId, PermissionAction, PageAccess } from './src/types';
import { dataService } from './src/services/dataService';
import { auth, signInWithGoogle, logOut } from './src/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { LoadingScreen } from './src/components/Shared/UI/LoadingScreen';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<Staff | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [allStaff, setAllStaff] = useState<Staff[]>([]);
  const [currentPage, setCurrentPage] = useState('my_data');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setIsLoading(true);
      setAuthError(null);
      if (user) {
        // If logged in via Firebase, find corresponding staff record
        const [staffList, roles, allAllowances] = await Promise.all([
          dataService.getStaff(),
          dataService.getPermissions(),
          dataService.getStaffAllowances()
        ]);

        const staffWithAllowances: Staff[] = staffList.map(s => ({
          ...s,
          leaveAllowances: allAllowances.filter((a: any) => a.staffId === s.id)
        }));

        setAllStaff(staffWithAllowances);
        setPermissions(roles);
        
        let member = staffWithAllowances.find(s => s.email === user.email);
        
        if (member) {
          // Sync authUid if it's missing or different - this helps with security rules
          if (member.authUid !== user.uid) {
            const { leaveAllowances, ...staffData } = member;
            const updatedMember = { ...staffData, authUid: user.uid };
            // Fetch baseline config
            const history = await dataService.getStaffHistory(member.id);
            const latest = history.sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
            const config = latest ? {
              hourlyRate: latest.hourlyRate || 100,
              weeklyCapacity: latest.weeklyCapacity || 40,
              targetUtilization: latest.targetUtilization || 0.8
            } : { hourlyRate: 150, weeklyCapacity: 40, targetUtilization: 0.8 };
            
            await dataService.updateStaff(updatedMember as Staff, config as any);
            member = { ...updatedMember, leaveAllowances };
          }
          
          // Ensure UID to StaffID mapping exists for rules
          await dataService.updateUidMapping(user.uid, member.id);

          // Force admin role if it's the developer
          if (user.email === 'thomas.greener1991@gmail.com' && (!member.permissionIds?.includes('perm_admin') || member.officeId === 'off_1')) {
            const { leaveAllowances, ...staffData } = member;
            const updatedMember = { ...staffData, permissionIds: [...(member.permissionIds || []), 'perm_admin'] };
            // Ensure uniqueness
            updatedMember.permissionIds = Array.from(new Set(updatedMember.permissionIds));
            
            if (member.officeId === 'off_1') updatedMember.officeId = 'off_lon';
            await dataService.updateStaff(updatedMember as Staff, { hourlyRate: 150, weeklyCapacity: 40, targetUtilization: 0.8 });
            member = { ...updatedMember, leaveAllowances };
          }
        }
        
        if (!member) {
          // Auto-create developer/admin if the database is empty or user is new
          if (user.email === 'thomas.greener1991@gmail.com') {
             const newAdmin: Staff = {
               id: user.uid,
               fullName: user.displayName || 'Admin User',
               email: user.email!,
               teamId: 't_mgmt', // Default management team
               officeId: 'off_lon', // Default office
               permissionIds: ['perm_admin'],
               jobTitle: 'System Administrator',
               avatarUrl: user.photoURL || undefined,
               workingDays: [1,2,3,4,5],
               leaveAllowances: [{ year: new Date().getFullYear(), base: 200, brought: 0, sold: 0, carryOver: 0 }],
               startDate: new Date().toISOString().split('T')[0]
             };
             await dataService.addStaff(newAdmin, { hourlyRate: 150, weeklyCapacity: 40, targetUtilization: 0.8 });
             member = newAdmin;
             const updatedStaff = await dataService.getStaff();
             setAllStaff(updatedStaff);
          } else {
             // User is authenticated in Firebase but NOT a staff member
             setAuthError('Access Denied: Your account is not registered as an authorized agency staff member. Please contact an administrator.');
             await logOut(); // Sign them out so they can try a different account if needed
          }
        }
        
        setCurrentUser(member || null);
      } else {
        setCurrentUser(null);
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    // Redundant as LoginScreen handles its own methods, but kept for interface compatibility
  };

  const handleLogout = async () => {
    await logOut();
    setCurrentPage('my_data');
  };

  const handleNavigate = (page: string) => {
    setCurrentPage(page);
    if (page !== 'project-detail') setSelectedProjectId(null);
    if (page !== 'client-detail') setSelectedClientId(null);
    if (page !== 'quote-review') setSelectedQuoteId(null);
    setIsSidebarOpen(false); 
    const main = document.querySelector('main');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleManageProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setCurrentPage('project-detail');
    const main = document.querySelector('main');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleManageClient = (clientId: string) => {
    setSelectedClientId(clientId);
    setCurrentPage('client-detail');
    const main = document.querySelector('main');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const handleReviewQuote = (quoteId: string) => {
    setSelectedQuoteId(quoteId);
    setCurrentPage('quote-review');
    const main = document.querySelector('main');
    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const userRole = React.useMemo(() => {
    if (!currentUser || !currentUser.permissionIds || currentUser.permissionIds.length === 0) {
      // Fallback for old data or users with no explicit permissions
      const legacyId = currentUser ? (currentUser as any).permissionId : null;
      if (legacyId) {
        return permissions.find(r => r.id === legacyId) || null;
      }
      return null;
    }
    
    const userPermissions = permissions.filter(p => currentUser.permissionIds?.includes(p.id));
    
    if (userPermissions.length === 0) return null;
    if (userPermissions.length === 1) return userPermissions[0];

    // Merge multiple permissions
    const merged: Permission = {
      id: 'merged',
      name: 'Combined Permissions',
      access: {}
    };

    userPermissions.forEach(p => {
      if (!p.access) return;
      Object.entries(p.access).forEach(([page, accessValue]) => {
        const pageId = page as PermissionId;
        const access = accessValue as PageAccess;
        if (!merged.access[pageId]) {
          merged.access[pageId] = { enabled: access.enabled, actions: { ...access.actions } };
        } else {
          // Both have access to this page, merge enabled and actions
          const mergedAccess = merged.access[pageId]!;
          mergedAccess.enabled = mergedAccess.enabled || access.enabled;
          
          Object.entries(access.actions).forEach(([action, value]) => {
            const actionKey = action as PermissionAction;
            if (value) {
              mergedAccess.actions[actionKey] = true;
            }
          });
        }
      });
    });

    return merged;
  }, [currentUser, permissions]);

  const hasAccess = (pageId: PermissionId, action: PermissionAction = 'view') => {
    if (!currentUser) return false;
    
    // Admin role has full access
    if (userRole?.id === 'perm_admin') return true;

    if (!userRole || !userRole.access) {
      return pageId === 'my_data'; // Minimal access fallback
    }

    const access = userRole.access[pageId];
    if (!access || !access.enabled) return false;
    
    if (action === 'view') return true;
    return !!access.actions[action];
  };

  if (isLoading) {
    return <LoadingScreen fullPage message="Initialising AgencyOS..." />;
  }

  if (!currentUser) {
    return <LoginScreen onLogin={handleLogin} externalError={authError} />;
  }

  const renderPage = () => {
    const renderMyData = () => (
      <MyDataPage 
        currentUser={currentUser!} 
        onNavigateToProject={handleManageProject} 
        onNavigateToLeave={() => handleNavigate('leave')} 
        onAvatarUpdate={(url) => setCurrentUser({ ...currentUser!, avatarUrl: url })}
      />
    );

    const renderAccessDenied = () => (
      <AccessDeniedPage 
        onNavigateHome={() => handleNavigate('my_data')} 
      />
    );

    switch(currentPage) {
      case 'dashboard': return hasAccess('dashboard') ? <DashboardPage onNavigateToProject={handleManageProject} permissions={userRole} /> : renderAccessDenied();
      case 'crm': return hasAccess('crm') ? <CRMPage onClientClick={handleManageClient} permissions={userRole} /> : renderAccessDenied();
      case 'engagements': return hasAccess('engagements') ? <EngagementsPage permissions={userRole} /> : renderAccessDenied();
      case 'projects': return hasAccess('projects') ? <ProjectsPage onManageProject={handleManageProject} permissions={userRole} /> : renderAccessDenied();
      
      case 'project-detail': 
        return selectedProjectId 
          ? <ProjectDetailPage 
              projectId={selectedProjectId} 
              onBack={() => handleNavigate('projects')} 
              onViewQuote={handleReviewQuote} 
              permissions={userRole}
            /> 
          : renderAccessDenied();
      
      case 'client-detail':
        return selectedClientId
          ? <ClientDetailPage 
              clientId={selectedClientId} 
              onBack={() => handleNavigate('crm')} 
              onProjectClick={handleManageProject} 
              permissions={userRole}
            />
          : renderAccessDenied();

      case 'quote-review':
        return selectedQuoteId 
          ? <ClientQuoteReviewPage quoteId={selectedQuoteId} onBack={() => handleNavigate('project-detail')} />
          : renderAccessDenied();

      case 'resources': return hasAccess('resources') ? <ResourcePage permissions={userRole} /> : renderAccessDenied();
      case 'hardware': return hasAccess('hardware') ? <HardwarePage currentUser={currentUser} permissions={userRole} /> : renderAccessDenied();
      case 'leave': return hasAccess('leave') ? <LeavePage currentUser={currentUser} permissions={userRole} /> : renderAccessDenied();
      case 'my_data': return renderMyData();
      case 'admin': return hasAccess('admin') ? <AdminPage userPermissions={userRole} /> : renderAccessDenied();
      default: return renderMyData();
    }
  };

  // If in quote review mode (client view), hide sidebar/app shell
  if (currentPage === 'quote-review') {
    return renderPage();
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      {/* Mobile Header */}
      <div className="md:hidden bg-slate-900 text-white p-4 flex items-center justify-between sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-2 font-bold text-lg">
          <PieChart className="w-6 h-6 text-blue-500" />
          AgencyOS
        </div>
        <button 
          onClick={() => setIsSidebarOpen(true)}
          className="p-1 hover:bg-slate-800 rounded focus:outline-none"
        >
          <Menu className="w-6 h-6" />
        </button>
      </div>

      {/* Overlay for mobile sidebar */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-30 md:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <Sidebar 
        activePage={
          currentPage === 'project-detail' ? 'projects' : 
          currentPage === 'client-detail' ? 'crm' :
          currentPage
        } 
        onNavigate={handleNavigate}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        currentUser={currentUser}
        onLogout={handleLogout}
        permissions={userRole}
      />
      
      {currentUser?.email === 'thomas.greener1991@gmail.com' && <DevOverlay />}
      
      {/* Main Content Area */}
      <main className="flex-1 md:ml-64 p-4 md:p-8 overflow-y-auto h-[calc(100vh-64px)] md:h-screen transition-all duration-300">
        <div className="max-w-7xl mx-auto h-full">
          {renderPage()}
        </div>
      </main>
    </div>
  );
};

export default App;
