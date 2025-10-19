import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { format, subDays, subWeeks, subMonths, subYears, startOfDay, endOfDay, startOfMonth, endOfMonth, eachDayOfInterval, eachMonthOfInterval } from 'date-fns';

import type { ProcessedGradingLog } from '../../types/dashboard.types';

interface PerformanceChartProps {
  processedGradingLogs: ProcessedGradingLog[];
  fetchGradingLogsForTimeRange: (startDate: Date, endDate: Date) => Promise<ProcessedGradingLog[]>;
  panelClassName?: string;
}

type TimeRange = '1day' | '1week' | '1month' | '1year';

// Data structure for each point on the chart
interface ChartDataPoint {
  date: string;
  total: number;
  accepted: number;
  declined: number;
  manual: number;
  p1: number;
  p2: number;
  p3: number;
}

// Available time range filter options
const TIME_RANGE_OPTIONS: { value: TimeRange; label: string }[] = [
  { value: '1day', label: '1 Day' },
  { value: '1week', label: '1 Week' },
  { value: '1month', label: '1 Month' },
  { value: '1year', label: '1 Year' },
];

/**
 * Chart component that displays performance metrics (acceptance, decline, manual review)
 * over various time ranges with trend lines.
 */
const PerformanceChart: React.FC<PerformanceChartProps> = ({ processedGradingLogs, fetchGradingLogsForTimeRange, panelClassName = 'bg-white border border-gray-200 rounded-lg p-4' }) => {
  // Track selected time range for filtering
  const [selectedTimeRange, setSelectedTimeRange] = useState<TimeRange>('1week');
  // Store data for the current time range
  const [timeRangeData, setTimeRangeData] = useState<ProcessedGradingLog[]>(processedGradingLogs);
  const [isLoadingTimeRange, setIsLoadingTimeRange] = useState(false);

  // Fetch data for the selected time range with smart caching
  const fetchTimeRangeData = useCallback(async (timeRange: TimeRange) => {
    setIsLoadingTimeRange(true);
    try {
      const now = new Date();
      let startDate: Date;

      // Calculate start date based on selected time range
      switch (timeRange) {
        case '1day':
          startDate = subDays(now, 1);
          break;
        case '1week':
          startDate = subWeeks(now, 1);
          break;
        case '1month':
          startDate = subMonths(now, 1);
          break;
        case '1year':
          startDate = subYears(now, 1);
          break;
        default:
          startDate = subWeeks(now, 1);
      }

      // Use existing data for short ranges to avoid unnecessary API calls
      if (timeRange === '1day' || timeRange === '1week') {
        const filteredData = processedGradingLogs.filter(log => {
          if (!log.log.created_at) return false;
          const logDate = new Date(log.log.created_at);
          return logDate >= startDate && logDate <= now;
        });
        setTimeRangeData(filteredData);
      } else {
        // Fetch fresh data from API for longer time ranges
        const data = await fetchGradingLogsForTimeRange(startDate, now);
        setTimeRangeData(data);
      }
    } catch (error) {
      console.error('Error fetching time range data:', error);
      setTimeRangeData(processedGradingLogs);
    } finally {
      setIsLoadingTimeRange(false);
    }
  }, [processedGradingLogs, fetchGradingLogsForTimeRange]);

  // Fetch data when time range selection changes
  useEffect(() => {
    fetchTimeRangeData(selectedTimeRange);
  }, [selectedTimeRange, fetchTimeRangeData]);

  // Process logs into chart data points grouped by time intervals
  const chartData = useMemo(() => {
    const now = new Date();
    let startDate: Date;
    let intervals: Date[];
    let formatPattern: string;

    // Configure intervals and date format based on selected time range
    switch (selectedTimeRange) {
      case '1day':
        // Hourly intervals for 24 hours
        startDate = subDays(now, 1);
        intervals = Array.from({ length: 24 }, (_, i) => new Date(startDate.getTime() + i * 60 * 60 * 1000));
        formatPattern = 'HH:mm';
        break;
      case '1week':
        // Daily intervals for 7 days
        startDate = subWeeks(now, 1);
        intervals = eachDayOfInterval({ start: startDate, end: now });
        formatPattern = 'MMM dd';
        break;
      case '1month':
        // Daily intervals for 30 days
        startDate = subMonths(now, 1);
        intervals = eachDayOfInterval({ start: startDate, end: now });
        formatPattern = 'MMM dd';
        break;
      case '1year':
        // Monthly intervals for 12 months
        startDate = subYears(now, 1);
        intervals = eachMonthOfInterval({ start: startDate, end: now });
        formatPattern = 'MMM yyyy';
        break;
      default:
        startDate = subWeeks(now, 1);
        intervals = eachDayOfInterval({ start: startDate, end: now });
        formatPattern = 'MMM dd';
    }

    // Use time range specific data
    const filteredLogs = timeRangeData;

    // Group logs by time intervals and calculate metrics
    const dataPoints: ChartDataPoint[] = intervals.map(intervalDate => {
      let intervalStart: Date;
      let intervalEnd: Date;

      // Define interval boundaries based on time range granularity
      if (selectedTimeRange === '1day') {
        // 1-hour buckets for daily view
        intervalStart = intervalDate;
        intervalEnd = new Date(intervalDate.getTime() + 60 * 60 * 1000);
      } else if (selectedTimeRange === '1year') {
        // Full month buckets for yearly view
        intervalStart = startOfMonth(intervalDate);
        intervalEnd = endOfMonth(intervalDate);
      } else {
        // Full day buckets for week/month views
        intervalStart = startOfDay(intervalDate);
        intervalEnd = endOfDay(intervalDate);
      }

      // Filter logs that fall within this interval
      const intervalLogs = filteredLogs.filter(processedLog => {
        if (!processedLog.log.created_at) return false;
        const logDate = new Date(processedLog.log.created_at);
        return logDate >= intervalStart && logDate < intervalEnd;
      });

      // Initialize counters for all metrics
      let accepted = 0;
      let declined = 0;
      let manual = 0;
      let p1 = 0;
      let p2 = 0;
      let p3 = 0;

      // Count metrics using pre-processed normalized data
      intervalLogs.forEach(processedLog => {
        const { normalizedEligibility, normalizedPriority } = processedLog;

        // Count by eligibility outcome
        if (normalizedEligibility === 'Accept') accepted++;
        else if (normalizedEligibility === 'Decline') declined++;
        else if (normalizedEligibility === 'Manual Review') manual++;

        // Count by priority level
        if (normalizedPriority === 'P1 - Urgent') p1++;
        else if (normalizedPriority === 'P2 - Semi-urgent') p2++;
        else if (normalizedPriority === 'P3 - Routine') p3++;
      });

      return {
        date: format(intervalDate, formatPattern),
        total: intervalLogs.length,
        accepted,
        declined,
        manual,
        p1,
        p2,
        p3,
      };
    });

    return dataPoints;
  }, [timeRangeData, selectedTimeRange]);

  // Calculate maximum value for Y-axis scaling
  const maxValue = Math.max(...chartData.map(d => d.total));

  return (
    <div className={panelClassName}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">
          Performance Over Time
        </h3>
        {/* Time range selector buttons */}
        <div className="flex rounded-lg bg-gray-100 p-1">
          {TIME_RANGE_OPTIONS.map((option) => (
            <button
              key={option.value}
              onClick={() => setSelectedTimeRange(option.value)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                selectedTimeRange === option.value
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {isLoadingTimeRange ? (
        // Loading state while fetching time range data
        <div className="flex items-center justify-center h-64 text-gray-500">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
            <div className="text-sm">Loading data for selected time range...</div>
          </div>
        </div>
      ) : chartData.length === 0 ? (
        // Empty state when no data available
        <div className="flex items-center justify-center h-64 text-gray-500">
          <div className="text-center">
            <div className="text-sm">No data available for selected time range</div>
            <div className="text-xs mt-1">Try selecting a different time period</div>
          </div>
        </div>
      ) : (
        // Line chart showing performance trends over time
        <div className="h-96">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              {/* X-axis shows time intervals */}
              <XAxis 
                dataKey="date" 
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={{ stroke: '#e2e8f0' }}
                axisLine={{ stroke: '#e2e8f0' }}
              />
              {/* Y-axis shows count of referrals */}
              <YAxis 
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={{ stroke: '#e2e8f0' }}
                axisLine={{ stroke: '#e2e8f0' }}
                domain={[0, maxValue || 10]}
              />
              <Tooltip 
                contentStyle={{
                  backgroundColor: 'white',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                  fontSize: '12px'
                }}
                labelStyle={{ color: '#374151', fontWeight: 'medium' }}
              />
              <Legend 
                wrapperStyle={{ fontSize: '11px' }}
                iconType="line"
              />
              {/* Total referrals trend line */}
              <Line 
                type="monotone" 
                dataKey="total" 
                stroke="#3b82f6" 
                strokeWidth={2}
                name="Total Referrals"
                dot={{ fill: '#3b82f6', strokeWidth: 2, r: 3 }}
                activeDot={{ r: 4, stroke: '#3b82f6', strokeWidth: 2, fill: 'white' }}
              />
              {/* Accepted referrals trend line */}
              <Line 
                type="monotone" 
                dataKey="accepted" 
                stroke="#10b981" 
                strokeWidth={2}
                name="Accepted"
                dot={{ fill: '#10b981', strokeWidth: 2, r: 3 }}
                activeDot={{ r: 4, stroke: '#10b981', strokeWidth: 2, fill: 'white' }}
              />
              {/* Declined referrals trend line */}
              <Line 
                type="monotone" 
                dataKey="declined" 
                stroke="#ef4444" 
                strokeWidth={2}
                name="Declined"
                dot={{ fill: '#ef4444', strokeWidth: 2, r: 3 }}
                activeDot={{ r: 4, stroke: '#ef4444', strokeWidth: 2, fill: 'white' }}
              />
              {/* Manual review referrals trend line */}
              <Line 
                type="monotone" 
                dataKey="manual" 
                stroke="#f59e0b" 
                strokeWidth={2}
                name="Manual Review"
                dot={{ fill: '#f59e0b', strokeWidth: 2, r: 3 }}
                activeDot={{ r: 4, stroke: '#f59e0b', strokeWidth: 2, fill: 'white' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Summary statistics totals for selected time range */}
      <div className="mt-4 flex justify-center gap-20 text-xs">
        {/* Total accepted in time range */}
        <div className="text-center">
          <div className="font-semibold text-green-600">{chartData.reduce((sum, d) => sum + d.accepted, 0)}</div>
          <div className="text-gray-500">Accepted</div>
        </div>
        {/* Total declined in time range */}
        <div className="text-center">
          <div className="font-semibold text-red-600">{chartData.reduce((sum, d) => sum + d.declined, 0)}</div>
          <div className="text-gray-500">Declined</div>
        </div>
        {/* Total manual reviews in time range */}
        <div className="text-center">
          <div className="font-semibold text-amber-600">{chartData.reduce((sum, d) => sum + d.manual, 0)}</div>
          <div className="text-gray-500">Manual</div>
        </div>
        {/* Total referrals in time range */}
        <div className="text-center">
          <div className="font-semibold text-blue-600">{chartData.reduce((sum, d) => sum + d.total, 0)}</div>
          <div className="text-gray-500">Total</div>
        </div>
      </div>
    </div>
  );
};

export default PerformanceChart;