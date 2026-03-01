
import React from 'react';
import { Card } from '../Shared/UI/Card';
import { Badge } from '../Shared/UI/Badge';

export interface PerformanceRow {
  id: string;
  label: string;
  subLabel?: string;
  icon?: React.ReactNode;
  // Metrics to display in middle columns
  metrics: {
    value: string | number | React.ReactNode;
    align?: 'left' | 'right';
    className?: string;
  }[];
  // Optional utilization column at the end
  utilization?: {
    value: number;
  };
}

interface PerformanceTableProps {
  title: string;
  headers: { label: string; align?: 'left' | 'right' }[];
  rows: PerformanceRow[];
  className?: string;
  emptyMessage?: string;
}

export const PerformanceTable: React.FC<PerformanceTableProps> = ({ 
  title, 
  headers, 
  rows, 
  className,
  emptyMessage = "No data available."
}) => {
  // Determine middle headers
  const hasUtilization = rows.length > 0 && !!rows[0].utilization;
  const middleHeaders = headers.slice(1, hasUtilization ? -1 : undefined);
  const lastHeader = hasUtilization ? headers[headers.length - 1] : undefined;

  return (
    <Card title={title} className={className}>
      {rows.length === 0 ? (
         <div className="text-center py-8 text-gray-400">{emptyMessage}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                {/* First Header (Entity) */}
                <th className={`px-4 py-2 text-${headers[0]?.align || 'left'}`}>
                    {headers[0]?.label}
                </th>
                
                {/* Middle Headers */}
                {middleHeaders.map((h, i) => (
                  <th key={i} className={`px-4 py-2 text-${h.align || 'right'}`}>
                    {h.label}
                  </th>
                ))}

                {/* Last Header (Utilization) - only if rows have utilization */}
                {lastHeader && (
                    <th className={`px-4 py-2 text-${lastHeader.align || 'right'}`}>
                        {lastHeader.label}
                    </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-gray-50">
                  {/* Entity Column */}
                  <td className="px-4 py-3">
                     <div className="flex items-center gap-2">
                        {row.icon && <div className="text-gray-400">{row.icon}</div>}
                        <div>
                            <div className="font-medium text-gray-900">{row.label}</div>
                            {row.subLabel && <div className="text-xs text-gray-500">{row.subLabel}</div>}
                        </div>
                     </div>
                  </td>

                  {/* Metric Columns */}
                  {row.metrics.map((m, idx) => (
                    <td key={idx} className={`px-4 py-3 text-${m.align || 'right'} ${m.className || ''}`}>
                      {m.value}
                    </td>
                  ))}

                  {/* Utilization Column */}
                  {row.utilization && (
                    <td className="px-4 py-3 text-right">
                      <Badge variant={
                        row.utilization.value > 85 ? 'danger' : 
                        row.utilization.value > 70 ? 'success' : 'warning'
                      }>
                        {row.utilization.value.toFixed(1)}%
                      </Badge>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
