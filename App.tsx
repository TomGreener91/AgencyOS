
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
import { Menu, PieChart } from 'lucide-react';
import { Staff, Permission, PermissionId } from './src/types';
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
  const [currentPage, setCurrentPage] = useState('dashboard');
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
        const [staffList, roles] = await Promise.all([
          dataService.getStaff(),
          dataService.getPermissions()
        ]);
        setAllStaff(staffList);
        setPermissions(roles);
        
        let member = staffList.find(s => s.email === user.email);
        
        if (member) {
          // Force admin role if it's the developer
          if (user.email === 'thomas.greener1991@gmail.com' && member.permissionId !== 'perm_admin') {
            await dataService.updateStaff({ ...member, permissionId: 'perm_admin' }, { hourlyRate: 150, weeklyCapacity: 40, targetUtilization: 0.8 });
            member.permissionId = 'perm_admin'; // Update local object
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
               officeId: 'off_1', // Default office
               permissionId: 'perm_admin',
               jobTitle: 'System Administrator',
               avatarUrl: user.photoURL || undefined,
               workingDays: [1,2,3,4,5],
               allowances: [{ year: new Date().getFullYear(), base: 200, brought: 0, sold: 0, carryOver: 0 }],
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
    setCurrentPage('dashboard');
  };

  const handleNavigate = (page: string) => {
    setCurrentPage(page);
    if (page !== 'project-detail') setSelectedProjectId(null);
    if (page !== 'client-detail') setSelectedClientId(null);
    if (page !== 'quote-review') setSelectedQuoteId(null);
    setIsSidebarOpen(false); 
  };

  const handleManageProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setCurrentPage('project-detail');
  };

  const handleManageClient = (clientId: string) => {
    setSelectedClientId(clientId);
    setCurrentPage('client-detail');
  }

  const handleReviewQuote = (quoteId: string) => {
    setSelectedQuoteId(quoteId);
    setCurrentPage('quote-review');
  }

  const userPermissions = React.useMemo(() => {
    if (!currentUser) return [];
    
    // Developer override
    if (currentUser.email === 'thomas.greener1991@gmail.com') {
      return ['dashboard', 'crm', 'manage_crm', 'engagements', 'manage_engagements', 'projects', 'manage_projects', 'resources', 'manage_resources', 'view_hardware', 'checkout_hardware', 'manage_hardware', 'leave', 'approve_leave', 'admin', 'view_financials'] as PermissionId[];
    }
    
    const role = permissions.find(r => r.id === currentUser.permissionId);
    if (role) return role.permissions || [];
    
    // If no permissionId is set, they get a minimal set of permissions (just dashboard)
    return ['dashboard'] as PermissionId[];
  }, [currentUser, permissions]);

  if (isLoading) {
    return <LoadingScreen fullPage message="Initialising AgencyOS..." />;
  }

  if (!currentUser) {
    return <LoginScreen onLogin={handleLogin} externalError={authError} />;
  }

  const renderPage = () => {
    const hasAccess = (perm: PermissionId) => userPermissions.includes(perm);

    switch(currentPage) {
      case 'dashboard': return <DashboardPage onNavigateToProject={handleManageProject} />;
      case 'crm': return hasAccess('crm') ? <CRMPage onClientClick={handleManageClient} permissions={userPermissions} /> : <DashboardPage />;
      case 'engagements': return hasAccess('engagements') ? <EngagementsPage permissions={userPermissions} /> : <DashboardPage />;
      case 'projects': return hasAccess('projects') ? <ProjectsPage onManageProject={handleManageProject} permissions={userPermissions} /> : <DashboardPage />;
      
      case 'project-detail': 
        return selectedProjectId 
          ? <ProjectDetailPage 
              projectId={selectedProjectId} 
              onBack={() => handleNavigate('projects')} 
              onViewQuote={handleReviewQuote} 
              permissions={userPermissions}
            /> 
          : <DashboardPage />;
      
      case 'client-detail':
        return selectedClientId
          ? <ClientDetailPage 
              clientId={selectedClientId} 
              onBack={() => handleNavigate('crm')} 
              onProjectClick={handleManageProject} 
              permissions={userPermissions}
            />
          : <DashboardPage />;

      case 'quote-review':
        return selectedQuoteId 
          ? <ClientQuoteReviewPage quoteId={selectedQuoteId} onBack={() => handleNavigate('project-detail')} />
          : <DashboardPage />;

      case 'resources': return hasAccess('resources') ? <ResourcePage /> : <DashboardPage />;
      case 'hardware': return hasAccess('view_hardware') ? <HardwarePage currentUser={currentUser} permissions={userPermissions} /> : <DashboardPage />;
      case 'leave': return hasAccess('leave') ? <LeavePage currentUser={currentUser} permissions={userPermissions} /> : <DashboardPage />;
      case 'admin': return hasAccess('admin') ? <AdminPage permissions={userPermissions} /> : <DashboardPage />;
      default: return <DashboardPage />;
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
        permissions={userPermissions}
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
