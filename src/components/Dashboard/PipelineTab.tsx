
import React from 'react';
import { Card } from '../Shared/UI/Card';
import { Badge } from '../Shared/UI/Badge';
import { Project, Client, Quote } from '../../types';
import { calculateApprovedProjectBudget } from '../../utils/projectUtils';

interface PipelineTabProps {
  projects: Project[];
  clients: Client[];
  quotes: Quote[];
  startDate: string;
  endDate: string;
  onNavigateToProject?: (id: string) => void;
}

export const PipelineTab: React.FC<PipelineTabProps> = ({ projects, clients, quotes, startDate, endDate, onNavigateToProject }) => {
  const filteredProjects = React.useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    
    return projects.filter(p => {
      const pStart = new Date(p.startDate);
      const pEnd = new Date(p.dueDate);
      return pStart <= end && pEnd >= start;
    });
  }, [projects, startDate, endDate]);

  const activeFilteredProjects = filteredProjects.filter(p => p.status === 'Active');
  // Include Leads, Quoting, and With Client in Potential Projects
  const potentialProjects = filteredProjects.filter(p => ['Lead', 'Quoting', 'With Client'].includes(p.status));
  const completedProjects = filteredProjects.filter(p => p.status === 'Closed' && p.closureType === 'Won');
  const lostProjects = filteredProjects.filter(p => p.status === 'Closed' && p.closureType !== 'Won');

  const renderProjectTable = (projList: Project[], emptyMsg: string) => (
    <div className="overflow-x-auto">
        <table className="min-w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 font-medium">
            <tr>
                <th className="px-4 py-2 min-w-[150px]">Project</th>
                <th className="px-4 py-2">Value</th>
                <th className="px-4 py-2 min-w-[100px]">Due Date</th>
                <th className="px-4 py-2">Status</th>
            </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
            {projList.length > 0 ? projList.map((p) => {
                const projectQuotes = quotes.filter(q => q.projectId === p.id);
                const approvedBudget = calculateApprovedProjectBudget(projectQuotes);
                const isSecure = p.status === 'Active' || p.status === 'Closed';
                const displayValue = isSecure ? approvedBudget : p.estimatedBudgetValue || 0;
                return (
                <tr 
                    key={p.id} 
                    className="hover:bg-gray-50 cursor-pointer transition-colors"
                    onClick={() => onNavigateToProject && onNavigateToProject(p.id)}
                >
                    <td className="px-4 py-3 font-medium text-gray-900">{p.name}</td>
                    <td className="px-4 py-3">
                        £{displayValue?.toLocaleString()}
                        {!isSecure && <span className="text-[10px] text-gray-400 ml-1">(Est)</span>}
                    </td>
                    <td className="px-4 py-3">{new Date(p.dueDate).toLocaleDateString('en-GB')}</td>
                    <td className="px-4 py-3">
                        <Badge variant={
                            p.status === 'Active' ? 'success' : 
                            p.status === 'Closed' && p.closureType === 'Won' ? 'neutral' :
                            p.status === 'Closed' ? 'danger' : 'warning'
                        }>
                            {p.status} {p.status === 'Closed' && p.closureType ? `(${p.closureType})` : ''}
                        </Badge>
                    </td>
                </tr>
                );
            }) : (
                <tr>
                <td colSpan={4} className="text-center py-6 text-gray-400">{emptyMsg}</td>
                </tr>
            )}
            </tbody>
        </table>
    </div>
  );

  return (
    <div className="space-y-8">
        <Card title="Active Projects">
            {renderProjectTable(activeFilteredProjects, "No active projects in this period")}
        </Card>
        
        <Card title="Potential Projects">
            {renderProjectTable(potentialProjects, "No potential projects found (Leads, Quoting, With Client)")}
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Completed Projects">
                {renderProjectTable(completedProjects, "No completed projects in this period")}
            </Card>
            <Card title="Lost / Cancelled">
                {renderProjectTable(lostProjects, "No lost or cancelled projects in this period")}
            </Card>
        </div>
    </div>
  );
};
