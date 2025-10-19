import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

import type { ProcessedGradingLog } from '../../types/dashboard.types';

interface ModelPerformanceChartProps {
  processedGradingLogs: ProcessedGradingLog[];
  fetchGradingLogsForTimeRange: (startDate: Date, endDate: Date) => Promise<ProcessedGradingLog[]>;
  panelClassName?: string;
}

type ViewType = 'rates' | 'volume';

// View mode options for displaying rates or absolute volume
const VIEW_OPTIONS: { value: ViewType; label: string }[] = [
  { value: 'rates', label: 'Rates (%)' },
  { value: 'volume', label: 'Total Volume' },
];

// Statistics structure for each model's performance metrics
interface ModelStats {
  model: string;
  fullModel: string;
  total: number;
  accepted: number;
  declined: number;
  manual: number;
  acceptanceRate: number;
  declineRate: number;
  manualRate: number;
}

/**
 * Chart component that compares performance metrics across different grading models.
 * Displays acceptance, decline, and manual review rates or volumes.
 */
const ModelPerformanceChart: React.FC<ModelPerformanceChartProps> = ({
  processedGradingLogs,
  fetchGradingLogsForTimeRange,
  panelClassName = 'bg-white border border-gray-200 rounded-lg p-4',
}) => {
  // Track selected view mode (rates vs volume)
  const [selectedView, setSelectedView] = useState<ViewType>('rates');
  // Store comprehensive 6-month dataset for model analysis
  const [comprehensiveData, setComprehensiveData] = useState<ProcessedGradingLog[]>(processedGradingLogs);
  const [isLoadingComprehensive, setIsLoadingComprehensive] = useState(false);

  // Fetch comprehensive model data spanning 6 months on component mount
  const fetchComprehensiveData = useCallback(async () => {
    setIsLoadingComprehensive(true);
    try {
      // Fetch data from last 6 months for comprehensive model analysis
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      const now = new Date();
      
      const data = await fetchGradingLogsForTimeRange(sixMonthsAgo, now);
      // Use fetched data if available, otherwise fall back to provided logs
      setComprehensiveData(data.length > 0 ? data : processedGradingLogs);
    } catch (error) {
      console.error('Error fetching comprehensive model data:', error);
      setComprehensiveData(processedGradingLogs);
    } finally {
      setIsLoadingComprehensive(false);
    }
  }, [fetchGradingLogsForTimeRange, processedGradingLogs]);

  // Load comprehensive data on mount
  useEffect(() => {
    fetchComprehensiveData();
  }, [fetchComprehensiveData]);

  // Process logs to calculate model performance statistics
  const chartData = useMemo(() => {
    // Group logs by model name for aggregation
    const modelGroups = comprehensiveData.reduce((acc, log) => {
      const model = log.log.model || 'Unknown Model';
      if (!acc[model]) {
        acc[model] = [];
      }
      acc[model].push(log);
      return acc;
    }, {} as Record<string, ProcessedGradingLog[]>);

    // Calculate statistics for each model
    const stats: ModelStats[] = Object.entries(modelGroups).map(([model, logs]) => {
      const total = logs.length;
      // Count each eligibility outcome
      const accepted = logs.filter(log => log.normalizedEligibility === 'Accept').length;
      const declined = logs.filter(log => log.normalizedEligibility === 'Decline').length;
      const manual = logs.filter(log => log.normalizedEligibility === 'Manual Review').length;

      // Shorten long model names for display on chart
      const shortModel = model.length > 25 
        ? model.substring(0, 22) + '...' 
        : model;

      return {
        model: shortModel,
        fullModel: model,
        total,
        // Display as percentage or absolute count based on selected view
        accepted: selectedView === 'rates' ? (total > 0 ? (accepted / total) * 100 : 0) : accepted,
        declined: selectedView === 'rates' ? (total > 0 ? (declined / total) * 100 : 0) : declined,
        manual: selectedView === 'rates' ? (total > 0 ? (manual / total) * 100 : 0) : manual,
        // Always store actual percentage rates for summary statistics
        acceptanceRate: total > 0 ? (accepted / total) * 100 : 0,
        declineRate: total > 0 ? (declined / total) * 100 : 0,
        manualRate: total > 0 ? (manual / total) * 100 : 0,
      };
    });

    // Sort models by total volume in descending order
    return stats.sort((a, b) => b.total - a.total);
  }, [comprehensiveData, selectedView]);

  // Custom tooltip showing full model name and detailed breakdown
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      // Find the data point for this model
      const data = chartData.find(d => d.model === label);
      
      return (
        <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3 min-w-[200px]">
          {/* Show full model name in tooltip (may be truncated on chart) */}
          <p className="font-semibold text-gray-900 mb-2 text-sm" title={data?.fullModel}>
            {data?.fullModel}
          </p>
          <div className="space-y-1 text-xs">
            {/* Total requests count */}
            <div className="flex justify-between gap-4">
              <span className="text-gray-600">Total Requests:</span>
              <span className="font-medium text-gray-900">{data?.total || 0}</span>
            </div>
            {/* Show each metric (Accept, Decline, Manual) with color coding */}
            {payload.map((entry: any, index: number) => (
              <div key={index} className="flex justify-between gap-4">
                <span className="text-gray-600">{entry.name}:</span>
                <span className="font-medium" style={{ color: entry.color }}>
                  {selectedView === 'rates' 
                    ? `${entry.value.toFixed(1)}%` 
                    : entry.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }
    return null;
  };

  // Show empty state if no models have been used for grading
  if (chartData.length === 0) {
    return (
      <div className={panelClassName}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Model Performance Comparison
          </h3>
        </div>
        {/* Empty state message */}
        <div className="flex items-center justify-center h-64 text-gray-500">
          <div className="text-center">
            <div className="text-sm">No model performance data available</div>
            <div className="text-xs mt-1">Data will appear once grading requests are processed</div>
          </div>
        </div>
      </div>
    );
  }

  // Calculate Y-axis maximum: 100% for rates, or max value for volume
  const maxValue = selectedView === 'rates' 
    ? 100 
    : Math.max(
        ...chartData.flatMap(d => [d.accepted, d.declined, d.manual]),
        10
      );

  return (
    <div className={panelClassName}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Model Performance Comparison
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Compare performance metrics across different grading models
          </p>
        </div>
        {/* View mode selector (rates vs volume) */}
        <div className="flex rounded-lg bg-gray-100 p-1">
          {VIEW_OPTIONS.map((option) => (
            <button
              key={option.value}
              onClick={() => setSelectedView(option.value)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                selectedView === option.value
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {isLoadingComprehensive ? (
        // Loading state while fetching 6-month data
        <div className="flex items-center justify-center h-80 text-gray-500">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
            <div className="text-sm">Loading comprehensive model data...</div>
          </div>
        </div>
      ) : (
        // Stacked bar chart showing Accept/Decline/Manual for each model
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart 
              data={chartData} 
              margin={{ top: 5, right: 30, left: 20, bottom: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              {/* X-axis shows model names (rotated for readability) */}
              <XAxis
                dataKey="model"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={{ stroke: '#e2e8f0' }}
                axisLine={{ stroke: '#e2e8f0' }}
                angle={-45}
                textAnchor="end"
              height={80}
            />
            {/* Y-axis shows percentage or count based on view mode */}
            <YAxis
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickLine={{ stroke: '#e2e8f0' }}
              axisLine={{ stroke: '#e2e8f0' }}
              domain={[0, maxValue]}
              label={{ 
                value: selectedView === 'rates' ? 'Percentage (%)' : 'Count', 
                angle: -90, 
                position: 'insideLeft', 
                style: { fontSize: '11px', fill: '#64748b' } 
              }}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend 
              wrapperStyle={{ fontSize: '11px' }}
              iconType="rect"
            />
            {/* Stacked bars for each outcome type */}
            <Bar 
              dataKey="accepted" 
              name="Accepted"
              fill="#10b981"
              radius={[4, 4, 0, 0]}
              stackId="a"
            />
            <Bar 
              dataKey="declined" 
              name="Declined"
              fill="#ef4444"
              radius={[4, 4, 0, 0]}
              stackId="a"
            />
            <Bar 
              dataKey="manual" 
              name="Manual Review"
              fill="#f59e0b"
              radius={[4, 4, 0, 0]}
              stackId="a"
            />
          </BarChart>
        </ResponsiveContainer>
        </div>
      )}

      {/* Summary statistics across all models */}
      <div className="mt-4 flex justify-center gap-15 text-xs">
        {/* Average acceptance rate across all models */}
        <div className="text-center">
          <div className="font-semibold text-green-600">
            {(
              (chartData.reduce((sum, s) => sum + s.acceptanceRate, 0) / chartData.length)
            ).toFixed(1)}%
          </div>
          <div className="text-gray-500">Avg Acceptance</div>
        </div>
        {/* Average decline rate across all models */}
        <div className="text-center">
          <div className="font-semibold text-red-600">
            {(
              (chartData.reduce((sum, s) => sum + s.declineRate, 0) / chartData.length)
            ).toFixed(1)}%
          </div>
          <div className="text-gray-500">Avg Decline</div>
        </div>
        {/* Average manual review rate across all models */}
        <div className="text-center">
          <div className="font-semibold text-amber-600">
            {(
              (chartData.reduce((sum, s) => sum + s.manualRate, 0) / chartData.length)
            ).toFixed(1)}%
          </div>
          <div className="text-gray-500">Avg Manual</div>
        </div>
        {/* Total requests across all models */}
        <div className="text-center">
          <div className="font-semibold text-blue-600">
            {chartData.reduce((sum, s) => sum + s.total, 0)}
          </div>
          <div className="text-gray-500">Total Requests</div>
        </div>
      </div>

      <div className="mt-4 text-xs text-gray-500 text-center">
        Hover over bars to see detailed breakdown for each model
      </div>
    </div>
  );
};

export default ModelPerformanceChart;