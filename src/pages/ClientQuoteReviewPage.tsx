
import React, { useEffect, useState } from 'react';
import { Quote, Project, Client } from '../types';
import { dataService } from '../services/dataService';
import { Card } from '../components/Shared/UI/Card';
import { Badge } from '../components/Shared/UI/Badge';
import { CheckCircle2, AlertTriangle, ArrowLeft } from 'lucide-react';
import { LoadingScreen } from '../components/Shared/UI/LoadingScreen';
import { calculateQuoteValues } from '../utils/projectUtils';

interface ClientQuoteReviewPageProps {
  quoteId: string;
  onBack: () => void;
}

export const ClientQuoteReviewPage: React.FC<ClientQuoteReviewPageProps> = ({ quoteId, onBack }) => {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [isApproving, setIsApproving] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      const q = await dataService.getQuoteById(quoteId);
      if (q) {
        setQuote(q);
        const [p, c] = await Promise.all([
           dataService.getProjectById(q.projectId),
           dataService.getClients()
        ]);
        if (p) {
          setProject(p);
          const foundClient = c.find(cl => cl.id === p.clientId);
          if (foundClient) setClient(foundClient);
        }
      }
      setLoading(false);
    };
    fetchData();
  }, [quoteId]);

  const handleApprove = async () => {
    if (!quote || !project) return;
    
    setIsApproving(true);
    // Update Quote Status
    const updatedQuote = { ...quote, status: 'Approved' as const };
    await dataService.updateQuote(updatedQuote);
    
    // Transition project to Active if it was in Lead/Quoting stage
    if (project.status === 'Lead' || project.status === 'Quoting') {
       const updatedProject = { ...project, status: 'Active' as const };
       await dataService.updateProject(updatedProject);
       setProject(updatedProject);
    }

    setQuote(updatedQuote);
    setIsApproving(false);
  };

  if (loading) return <LoadingScreen message="Loading estimate details..." />;
  if (!quote || !project) return <div className="p-8 flex justify-center text-gray-500">Quote not found.</div>;

  // Render Helper: Group items by section for display (Handle legacy items without sectionId)
  const sections = quote.sections || [{ id: 'sec_legacy', name: 'Scope' }];
  const itemsBySection = (sectionId: string) => {
      // If legacy, return all items that have no sectionId, or all items if no sections exist
      if (sectionId === 'sec_legacy') return quote.items;
      return quote.items.filter(i => i.sectionId === sectionId);
  };

  const calculated = calculateQuoteValues(quote);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center py-10 px-4">
       <div className="w-full max-w-4xl space-y-6">
          <button onClick={onBack} className="flex items-center text-sm text-gray-500 hover:text-gray-900 transition-colors">
             <ArrowLeft className="w-4 h-4 mr-1" /> Back to Dashboard
          </button>

          {/* Header Card */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center space-y-4">
             <h1 className="text-3xl font-bold text-gray-900">{client?.name} Quote Review</h1>
             <p className="text-gray-500 max-w-lg mx-auto">
               Please review the estimate below for <strong>{project.name}</strong>. 
               This quote outlines the proposed resources, timeline, and costs.
             </p>
             <div className="flex justify-center gap-4 pt-2">
                <Badge variant={quote.status === 'Approved' ? 'success' : quote.status === 'Rejected' ? 'danger' : 'warning'}>
                   Status: {quote.status}
                </Badge>
                <Badge variant="neutral">Version {quote.version}</Badge>
             </div>
          </div>

          {/* Main Content */}
          <Card title="Estimate Details">
             <div className="space-y-6">
                <div>
                   <h3 className="text-lg font-bold text-gray-900 mb-2">{quote.description}</h3>
                   <p className="text-sm text-gray-500">Created: {quote.dateCreated}</p>
                </div>

                {/* Iterate Sections */}
                {sections.map(section => {
                    const sectionItems = itemsBySection(section.id);
                    if (sectionItems.length === 0) return null;

                    return (
                        <div key={section.id} className="space-y-2">
                            {quote.sections && quote.sections.length > 0 && (
                                <h4 className="font-bold text-gray-800 border-b border-gray-100 pb-1 mt-4">{section.name}</h4>
                            )}
                            <div className="overflow-x-auto border border-gray-100 rounded-lg">
                                <table className="min-w-full text-sm">
                                    <thead className="bg-gray-50 text-gray-500">
                                        <tr>
                                            <th className="px-4 py-2 text-left">Role / Item</th>
                                            <th className="px-4 py-2 text-right">Details</th>
                                            <th className="px-4 py-2 text-right">Cost</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {sectionItems.map(item => (
                                            <tr key={item.id}>
                                                <td className="px-4 py-3">
                                                    <div className="font-medium text-gray-900">{item.roleName}</div>
                                                    <div className="text-xs text-gray-400">{item.band}</div>
                                                </td>
                                                <td className="px-4 py-3 text-right text-gray-500">{item.hours} hrs @ £{item.rate}/hr</td>
                                                <td className="px-4 py-3 text-right font-medium text-gray-900">£{item.total?.toLocaleString()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    );
                })}

                {/* Percentage Items */}
                {quote.percentageItems.length > 0 && (
                    <div className="space-y-2">
                        <h4 className="font-bold text-gray-800 border-b border-gray-100 pb-1 mt-4">Support & Management</h4>
                        <div className="overflow-x-auto border border-gray-100 rounded-lg">
                            <table className="min-w-full text-sm">
                                <tbody className="divide-y divide-gray-100">
                                    {quote.percentageItems.map(item => (
                                        <tr key={item.id}>
                                            <td className="px-4 py-3 text-left">
                                                <div className="font-medium text-gray-900">{item.roleName}</div>
                                                <div className="text-xs text-gray-400">{item.band} (Percentage Based)</div>
                                            </td>
                                            <td className="px-4 py-3 text-right text-gray-500">{item.percentage}% Allocation</td>
                                            <td className="px-4 py-3 text-right font-medium text-gray-900">£{item.total?.toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Expenses */}
                {quote.expenses.length > 0 && (
                    <div className="space-y-2">
                        <h4 className="font-bold text-gray-800 border-b border-gray-100 pb-1 mt-4">Expenses</h4>
                        <div className="overflow-x-auto border border-gray-100 rounded-lg">
                            <table className="min-w-full text-sm">
                                <tbody className="divide-y divide-gray-100">
                                    {quote.expenses.map(exp => (
                                        <tr key={exp.id}>
                                            <td className="px-4 py-3 font-medium text-gray-900">{exp.description}</td>
                                            <td className="px-4 py-3 text-right text-gray-500">Expense</td>
                                            <td className="px-4 py-3 text-right font-medium text-gray-900">£{exp.amount?.toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Summary */}
                <div className="bg-gray-50 p-4 rounded-lg space-y-2 text-sm border border-gray-100 mt-6">
                   <div className="flex justify-between text-gray-600">
                      <span>Subtotal (Labor + Expenses)</span>
                      <span>£{(calculated.upliftedLaborCost + calculated.totalExpenses)?.toLocaleString()}</span>
                   </div>
                   {calculated.contingencyAmount > 0 && (
                       <div className="flex justify-between text-gray-600">
                          <span>Contingency ({quote.config.contingencyPercent}%)</span>
                          <span>£{calculated.contingencyAmount?.toLocaleString()}</span>
                       </div>
                   )}
                   {calculated.externalLevyAmount > 0 && (
                       <div className="flex justify-between text-gray-600">
                          <span>External Levy ({quote.externalLevyPercent || 0}%)</span>
                          <span>£{calculated.externalLevyAmount?.toLocaleString()}</span>
                       </div>
                   )}
                   <div className="border-t border-gray-200 pt-2 flex justify-between items-center mt-2">
                      <span className="font-bold text-lg text-gray-900">Total Estimate</span>
                      <span className="font-bold text-2xl text-blue-600">£{calculated.totalAmount?.toLocaleString()}</span>
                   </div>
                </div>

                {/* Caveats / Terms (Mock) */}
                <div className="text-xs text-gray-500 mt-4 border-t pt-4">
                   <p className="font-semibold mb-1">Terms & Conditions:</p>
                   <ul className="list-disc pl-4 space-y-1">
                      <li>Valid for 30 days from date of issue.</li>
                      <li>Payment terms: 50% upfront, 50% on delivery.</li>
                      <li>Changes to scope may result in additional costs.</li>
                   </ul>
                </div>
             </div>
          </Card>

          {/* Action Footer */}
          {quote.status !== 'Approved' && (
             <div className="flex flex-col items-center gap-4 pt-4">
                <button 
                  onClick={handleApprove}
                  disabled={isApproving}
                  className="bg-green-600 text-white px-8 py-3 rounded-lg font-bold text-lg shadow-lg hover:bg-green-700 hover:scale-105 transition-all flex items-center"
                >
                   <CheckCircle2 className="w-6 h-6 mr-2" />
                   {isApproving ? 'Processing...' : 'Approve Quote'}
                </button>
                <p className="text-sm text-gray-500">By clicking approve, you agree to the terms listed above.</p>
             </div>
          )}
          
          {quote.status === 'Approved' && (
             <div className="bg-green-50 border border-green-200 rounded-xl p-6 text-center">
                <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-2" />
                <h3 className="text-xl font-bold text-green-800">Quote Approved</h3>
                <p className="text-green-700 mt-1">Thank you! We have been notified and will proceed with the project.</p>
             </div>
          )}
       </div>
    </div>
  );
};
