import React, { useMemo, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { format, subDays, startOfDay, eachDayOfInterval } from "date-fns";

import type { MicroserviceLog } from "../../types/dashboard.types";

interface MicroserviceTimingChartProps {
  microserviceLogs: MicroserviceLog[];
  panelClassName?: string;
}

type TimeRange = 7 | 14 | 30 | 60 | 90;

const TIME_RANGE_OPTIONS: { value: TimeRange; label: string }[] = [
  { value: 7, label: "1 Week" },
  { value: 30, label: "1 Month" },
  { value: 90, label: "90 Days" },
];

const MicroserviceTimingChart: React.FC<MicroserviceTimingChartProps> = ({
  microserviceLogs,
  panelClassName = "bg-white border border-gray-200 rounded-lg p-4",
}) => {
  const [selectedTimeRange, setSelectedTimeRange] = useState<TimeRange>(30);

  const chartData = useMemo(() => {
    const now = new Date();
    const startDate = subDays(now, selectedTimeRange - 1);

    // Group logs by request_id and microservice
    const logsByRequest = microserviceLogs.reduce((acc, log) => {
      const key = `${log.request_id}-${log.microservice}`;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(log);
      return acc;
    }, {} as Record<string, MicroserviceLog[]>);

    // Calculate durations for each request-microservice pair
    const durations: Array<{
      microservice: string;
      date: Date;
      duration: number;
    }> = [];

    Object.entries(logsByRequest).forEach(([, logs]) => {
      const enterLog = logs.find((log) => log.status === "[ENTERING]");
      const leaveLog = logs.find((log) => log.status === "[LEAVING]");

      // Only process if we have both entering and leaving
      if (enterLog && leaveLog && enterLog.created_at && leaveLog.created_at) {
        const enterTime = new Date(enterLog.created_at);
        const leaveTime = new Date(leaveLog.created_at);
        const duration = (leaveTime.getTime() - enterTime.getTime()) / 1000; // Convert to seconds

        // Only include if duration is positive and within date range
        if (duration > 0 && enterTime >= startDate && enterTime <= now) {
          durations.push({
            microservice: enterLog.microservice,
            date: startOfDay(enterTime),
            duration,
          });
        }
      }
    });

    // Get all unique microservices
    const allMicroservices = Array.from(
      new Set(durations.map((d) => d.microservice))
    ).sort();

    // Only include days that have data
    const daysWithData = new Set(
      durations.map((d) => format(d.date, "yyyy-MM-dd"))
    );

    // Get all days in the interval
    const allDays = eachDayOfInterval({ start: startDate, end: now });

    // Filter to only days with data
    const daysToShow = allDays.filter((day) =>
      daysWithData.has(format(day, "yyyy-MM-dd"))
    );

    // Group by date and microservice, calculate averages
    const groupedByDate = durations.reduce((acc, item) => {
      const dateKey = format(item.date, "yyyy-MM-dd");
      if (!acc[dateKey]) {
        acc[dateKey] = {};
      }
      if (!acc[dateKey][item.microservice]) {
        acc[dateKey][item.microservice] = [];
      }
      acc[dateKey][item.microservice].push(item.duration);
      return acc;
    }, {} as Record<string, Record<string, number[]>>);

    // Create data points for each day with data
    const data = daysToShow.map((date) => {
      const dateKey = format(date, "yyyy-MM-dd");
      const dataPoint: any = {
        date: format(date, "MMM dd"),
        fullDate: dateKey,
      };

      // Calculate average for each microservice on this day
      allMicroservices.forEach((microservice) => {
        const values = groupedByDate[dateKey]?.[microservice] || [];
        if (values.length > 0) {
          const avg = values.reduce((sum, val) => sum + val, 0) / values.length;
          dataPoint[microservice] = Number(avg.toFixed(2));
        }
      });

      return dataPoint;
    });

    return { data, microservices: allMicroservices, durations };
  }, [microserviceLogs, selectedTimeRange]);

  // Color palette for different microservices
  const colors = [
    "#3b82f6", // blue
    "#10b981", // green
    "#f59e0b", // amber
    "#ef4444", // red
    "#8b5cf6", // purple
    "#ec4899", // pink
    "#14b8a6", // teal
    "#f97316", // orange
  ];

  const maxValue = Math.max(
    ...chartData.data.flatMap((d) =>
      chartData.microservices.map((m) => d[m] || 0)
    ),
    10
  );

  if (chartData.microservices.length === 0) {
    return (
      <div className={panelClassName}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Average Time per Microservice
          </h3>
          <div className="flex rounded-lg bg-gray-100 p-1">
            {TIME_RANGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                onClick={() => setSelectedTimeRange(option.value)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  selectedTimeRange === option.value
                    ? "bg-white text-gray-900 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-center h-64 text-gray-500">
          <div className="text-center">
            <div className="text-sm">
              No completed microservice requests to display
            </div>
            <div className="text-xs mt-1">
              Data will appear once requests complete their microservice flow
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={panelClassName}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Average Time Spent per Microservice
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Time in seconds from entering to leaving each microservice
          </p>
        </div>
        <div className="flex rounded-lg bg-gray-100 p-1">
          {TIME_RANGE_OPTIONS.map((option) => (
            <button
              key={option.value}
              onClick={() => setSelectedTimeRange(option.value)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                selectedTimeRange === option.value
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {chartData.data.length === 0 ? (
        <div className="flex items-center justify-center h-64 text-gray-500">
          <div className="text-center">
            <div className="text-sm">
              No data available for selected time range
            </div>
            <div className="text-xs mt-1">
              Try selecting a different time period
            </div>
          </div>
        </div>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData.data}
              margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: "#64748b" }}
                tickLine={{ stroke: "#e2e8f0" }}
                axisLine={{ stroke: "#e2e8f0" }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748b" }}
                tickLine={{ stroke: "#e2e8f0" }}
                axisLine={{ stroke: "#e2e8f0" }}
                domain={[0, maxValue]}
                label={{
                  value: "Time (seconds)",
                  angle: -90,
                  position: "insideLeft",
                  style: { fontSize: "11px", fill: "#64748b" },
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "white",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                  fontSize: "12px",
                }}
                labelStyle={{ color: "#374151", fontWeight: "medium" }}
                formatter={(value: any, name: string) => [
                  `${Number(value).toFixed(2)}s`,
                  name,
                ]}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} iconType="line" />
              {chartData.microservices.map((microservice, index) => (
                <Line
                  key={microservice}
                  type="monotone"
                  dataKey={microservice}
                  stroke={colors[index % colors.length]}
                  strokeWidth={2}
                  name={microservice}
                  dot={{
                    fill: colors[index % colors.length],
                    strokeWidth: 2,
                    r: 3,
                  }}
                  activeDot={{
                    r: 4,
                    stroke: colors[index % colors.length],
                    strokeWidth: 2,
                    fill: "white",
                  }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-4 flex justify-center gap-20 text-xs flex-wrap">
        {chartData.microservices.map((microservice, index) => {
          // Calculate overall average for this microservice across all data points
          const allValues = chartData.data
            .map((d) => d[microservice])
            .filter((v): v is number => v !== undefined && v !== null);
          const overallAvg =
            allValues.length > 0
              ? allValues.reduce((sum, val) => sum + val, 0) / allValues.length
              : 0;

          return (
            <div key={microservice} className="text-center">
              <div
                className="font-semibold"
                style={{ color: colors[index % colors.length] }}
              >
                {overallAvg.toFixed(2)}s
              </div>
              <div className="text-gray-500 truncate" title={microservice}>
                {microservice}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MicroserviceTimingChart;
