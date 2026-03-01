
import React, { useState, useEffect } from 'react';
import { Sidebar } from './src/components/Shared/Layout/Sidebar';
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
import { Staff } from './src/types';
import { dataService } from './src/services/dataService';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<Staff | null>(null);
  const [allStaff, setAllStaff] = useState<Staff[]>([]);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    dataService.getStaff().then(setAllStaff);
  }, []);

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

  const handleLogout = () => {
    setCurrentUser(null);
    setCurrentPage('dashboard');
  };

  if (!currentUser) {
    return <LoginScreen onLogin={setCurrentUser} staff={allStaff} />;
  }

  const renderPage = () => {
    switch(currentPage) {
      case 'dashboard': return <DashboardPage onNavigateToProject={handleManageProject} />;
      case 'crm': return <CRMPage onClientClick={handleManageClient} />;
      case 'engagements': return <EngagementsPage />;
      case 'projects': return <ProjectsPage onManageProject={handleManageProject} />;
      
      case 'project-detail': 
        return selectedProjectId 
          ? <ProjectDetailPage 
              projectId={selectedProjectId} 
              onBack={() => handleNavigate('projects')} 
              onViewQuote={handleReviewQuote} 
            /> 
          : <ProjectsPage onManageProject={handleManageProject} />;
      
      case 'client-detail':
        return selectedClientId
          ? <ClientDetailPage clientId={selectedClientId} onBack={() => handleNavigate('crm')} onProjectClick={handleManageProject} />
          : <CRMPage onClientClick={handleManageClient} />;

      case 'quote-review':
        return selectedQuoteId 
          ? <ClientQuoteReviewPage quoteId={selectedQuoteId} onBack={() => handleNavigate('project-detail')} />
          : <ProjectsPage onManageProject={handleManageProject} />;

      case 'resources': return <ResourcePage />;
      case 'hardware': return <HardwarePage currentUser={currentUser} />;
      case 'leave': return <LeavePage currentUser={currentUser} />;
      case 'admin': return <AdminPage />;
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
      />
      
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
