import React, { useState, useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { format, subDays, subWeeks, subMonths, subYears, startOfDay, endOfDay, eachDayOfInterval, eachMonthOfInterval } from 'date-fns';

interface ProcessedGradingLog {
  log: {
    id: string;
    request_id: string;
    created_at: string;
    model: string;
    ruleset: string;
    output: string;
  };
  parsed: any;
  normalizedEligibility: string;
  normalizedPriority: string;
}

interface PerformanceChartProps {
  processedGradingLogs: ProcessedGradingLog[];
  panelClassName?: string;
}

type TimeRange = '1day' | '1week' | '1month' | '1year';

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

const TIME_RANGE_OPTIONS: { value: TimeRange; label: string }[] = [
  { value: '1day', label: '1 Day' },
  { value: '1week', label: '1 Week' },
  { value: '1month', label: '1 Month' },
  { value: '1year', label: '1 Year' },
];

const PerformanceChart: React.FC<PerformanceChartProps> = ({ processedGradingLogs, panelClassName = 'bg-white border border-gray-200 rounded-lg p-4' }) => {
  const [selectedTimeRange, setSelectedTimeRange] = useState<TimeRange>('1week');

  const chartData = useMemo(() => {
    const now = new Date();
    let startDate: Date;
    let intervals: Date[];
    let formatPattern: string;

    // Calculate start date and intervals based on selected time range
    switch (selectedTimeRange) {
      case '1day':
        startDate = subDays(now, 1);
        intervals = Array.from({ length: 24 }, (_, i) => new Date(startDate.getTime() + i * 60 * 60 * 1000));
        formatPattern = 'HH:mm';
        break;
      case '1week':
        startDate = subWeeks(now, 1);
        intervals = eachDayOfInterval({ start: startDate, end: now });
        formatPattern = 'MMM dd';
        break;
      case '1month':
        startDate = subMonths(now, 1);
        intervals = eachDayOfInterval({ start: startDate, end: now });
        formatPattern = 'MMM dd';
        break;
      case '1year':
        startDate = subYears(now, 1);
        intervals = eachMonthOfInterval({ start: startDate, end: now });
        formatPattern = 'MMM yyyy';
        break;
      default:
        startDate = subWeeks(now, 1);
        intervals = eachDayOfInterval({ start: startDate, end: now });
        formatPattern = 'MMM dd';
    }

    // Filter logs within the time range
    const filteredLogs = processedGradingLogs.filter(processedLog => {
      const logDate = new Date(processedLog.log.created_at);
      return logDate >= startDate && logDate <= now;
    });

    // Group logs by time intervals
    const dataPoints: ChartDataPoint[] = intervals.map(intervalDate => {
      const intervalStart = selectedTimeRange === '1day' 
        ? intervalDate 
        : startOfDay(intervalDate);
      const intervalEnd = selectedTimeRange === '1day'
        ? new Date(intervalDate.getTime() + 60 * 60 * 1000) // 1 hour
        : endOfDay(intervalDate);

      const intervalLogs = filteredLogs.filter(processedLog => {
        const logDate = new Date(processedLog.log.created_at);
        return logDate >= intervalStart && logDate < intervalEnd;
      });

      let accepted = 0;
      let declined = 0;
      let manual = 0;
      let p1 = 0;
      let p2 = 0;
      let p3 = 0;

      // usning pre-processed normalized data
      intervalLogs.forEach(processedLog => {
        const { normalizedEligibility, normalizedPriority } = processedLog;

        // Count by eligibility (using normalized data)
        if (normalizedEligibility === 'Accept') accepted++;
        else if (normalizedEligibility === 'Decline') declined++;
        else if (normalizedEligibility === 'Manual Review') manual++;

        // Count by priority (using normalized data)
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
  }, [processedGradingLogs, selectedTimeRange]);

  const maxValue = Math.max(...chartData.map(d => d.total));

  return (
    <div className={panelClassName}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">
          Performance Over Time
        </h3>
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

      {chartData.length === 0 ? (
        <div className="flex items-center justify-center h-64 text-gray-500">
          <div className="text-center">
            <div className="text-sm">No data available for selected time range</div>
            <div className="text-xs mt-1">Try selecting a different time period</div>
          </div>
        </div>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis 
                dataKey="date" 
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={{ stroke: '#e2e8f0' }}
                axisLine={{ stroke: '#e2e8f0' }}
              />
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
              <Line 
                type="monotone" 
                dataKey="total" 
                stroke="#3b82f6" 
                strokeWidth={2}
                name="Total Referrals"
                dot={{ fill: '#3b82f6', strokeWidth: 2, r: 3 }}
                activeDot={{ r: 4, stroke: '#3b82f6', strokeWidth: 2, fill: 'white' }}
              />
              <Line 
                type="monotone" 
                dataKey="accepted" 
                stroke="#10b981" 
                strokeWidth={2}
                name="Accepted"
                dot={{ fill: '#10b981', strokeWidth: 2, r: 3 }}
                activeDot={{ r: 4, stroke: '#10b981', strokeWidth: 2, fill: 'white' }}
              />
              <Line 
                type="monotone" 
                dataKey="declined" 
                stroke="#ef4444" 
                strokeWidth={2}
                name="Declined"
                dot={{ fill: '#ef4444', strokeWidth: 2, r: 3 }}
                activeDot={{ r: 4, stroke: '#ef4444', strokeWidth: 2, fill: 'white' }}
              />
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

      <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
        <div className="text-center">
          <div className="font-semibold text-blue-600">{chartData.reduce((sum, d) => sum + d.total, 0)}</div>
          <div className="text-gray-500">Total</div>
        </div>
        <div className="text-center">
          <div className="font-semibold text-green-600">{chartData.reduce((sum, d) => sum + d.accepted, 0)}</div>
          <div className="text-gray-500">Accepted</div>
        </div>
        <div className="text-center">
          <div className="font-semibold text-red-600">{chartData.reduce((sum, d) => sum + d.declined, 0)}</div>
          <div className="text-gray-500">Declined</div>
        </div>
        <div className="text-center">
          <div className="font-semibold text-amber-600">{chartData.reduce((sum, d) => sum + d.manual, 0)}</div>
          <div className="text-gray-500">Manual</div>
        </div>
      </div>
    </div>
  );
};

export default PerformanceChart;