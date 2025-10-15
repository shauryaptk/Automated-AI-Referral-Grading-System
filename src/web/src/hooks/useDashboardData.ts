import { useState, useEffect, useMemo, useCallback } from 'react';
import { getDatabase } from '../database';
import type {
  Request,
  MicroserviceLog,
  ExtractionLog,
  DashboardStats,
  ProcessedGradingLog,
} from '../types/dashboard.types';
import type { GradingLog as GradingLogBase } from '../types';
import {
  parseGradingResult,
  normalizeEligibility,
  normalizePriority,
} from '../utils/dashboard.utils';

const useDashboardData = () => {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats>({
    totalRequests: 0,
    activeRequests: 0,
    completedRequests: 0,
    failedRequests: 0,
    totalGradingLogs: 0,
  });
  const [requests, setRequests] = useState<Request[]>([]);
  const [microserviceLogs, setMicroserviceLogs] = useState<MicroserviceLog[]>([]);
  const [extractionLogs, setExtractionLogs] = useState<ExtractionLog[]>([]);
  const [gradingLogs, setGradingLogs] = useState<GradingLogBase[]>([]);
  const [stateVersion, setStateVersion] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const db = getDatabase();

      const [totalRequestsCount, requestsData] = await Promise.all([
        db.requests.getTotalRequestsCount(),
        db.requests.fetchRequests()
      ]);

      setRequests(requestsData);
      setStats((previousStats) => ({ ...previousStats, totalRequests: totalRequestsCount || 0 }));

      const microserviceData = await db.microservices.fetchMicroserviceData();

      if (microserviceData) {
        setMicroserviceLogs(microserviceData);
        const uniqueActiveRequests = new Set(
          (microserviceData || [])
            .filter((logEntry) => logEntry.status === "[ENTERING]")
            .map((logEntry) => logEntry.request_id)
        ).size;

        const uniqueFailedRequests = new Set(
          (microserviceData || [])
            .filter((logEntry) => logEntry.status === "[FAILED]")
            .map((logEntry) => logEntry.request_id)
        ).size;

        const uniqueCompletedRequests = new Set(
          (microserviceData || [])
            .filter((logEntry) => logEntry.status === "[LEAVING]")
            .map((logEntry) => logEntry.request_id)
        ).size;

        setStats((previousStats) => ({
          ...previousStats,
          activeRequests: uniqueActiveRequests,
          failedRequests: uniqueFailedRequests,
          completedRequests: uniqueCompletedRequests,
        }));
      }

      setExtractionLogs([]);
      const gradingData: GradingLogBase[] = await db.grading.fetchGradingLogs();

      if (gradingData) {
        setGradingLogs(gradingData);
        setStats((previousStats) => ({
          ...previousStats,
          totalGradingLogs: gradingData.length
        }));
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchGradingLogsForTimeRange = useCallback(async (startDate: Date, endDate: Date): Promise<ProcessedGradingLog[]> => {
    try {
      const db = getDatabase();
      const allGradingData: GradingLogBase[] = await db.grading.fetchGradingLogs();

      const filteredData = allGradingData.filter((logEntry) => {
        if (!logEntry.created_at) return false;
        const logDate = new Date(logEntry.created_at);
        return logDate >= startDate && logDate <= endDate;
      });

      return filteredData.map((logEntry) => {
        const parsedResult = parseGradingResult(logEntry.output || "");

        return {
          log: logEntry,
          parsed: parsedResult,
          normalizedEligibility: normalizeEligibility(
            parsedResult?.eligibility_grade
          ),
          normalizedPriority: normalizePriority(parsedResult?.priority_grade),
        };
      });
    } catch (error) {
      console.error("Error fetching grading logs for time range:", error);
      return [];
    }
  }, []);

  const updateGradingLogInState = useCallback((logId: number, updatedOutput: string) => {
    setGradingLogs(prev => {
      const updated = prev.map(log => {
        const currentLogId = typeof log.id === 'string' ? parseInt(log.id) : log.id;
        if (currentLogId === logId) {
          return {
            ...log,
            output: updatedOutput,
            updated_at: new Date().toISOString()
          };
        }
        return log;
      });
      setStateVersion(prev => prev + 1);
      return updated;
    });
  }, []);

  const refreshGradingLog = useCallback(async (logId: number) => {
    try {
      const db = getDatabase();
      const updatedLog = await db.grading.getGradingLogById(logId);

      setGradingLogs(prev => prev.map(log => {
        const currentLogId = typeof log.id === 'string' ? parseInt(log.id) : log.id;
        return currentLogId === logId ? updatedLog : log;
      }));
    } catch (error) {
      console.error("Error refreshing grading log:", error);
      await fetchData();
    }
  }, [fetchData]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const processedGradingLogs = useMemo<ProcessedGradingLog[]>(
    () => {
      return gradingLogs.map((logEntry) => {
        const parsedResult = parseGradingResult(logEntry.output || "");

        const processedLog: ProcessedGradingLog = {
          log: { ...logEntry },
          parsed: parsedResult,
          normalizedEligibility: normalizeEligibility(
            parsedResult?.eligibility_grade
          ),
          normalizedPriority: normalizePriority(parsedResult?.priority_grade),
        };

        return processedLog;
      });
    },
    [gradingLogs, stateVersion]
  );

  const gradedReferrals = useMemo(
    () =>
      processedGradingLogs.filter((referralEntry) =>
        ["Accept", "Decline"].includes(referralEntry.normalizedEligibility)
      ),
    [processedGradingLogs]
  );

  const manualReferrals = useMemo(
    () =>
      processedGradingLogs.filter(
        (referralEntry) => referralEntry.normalizedEligibility === "Manual Review"
      ),
    [processedGradingLogs]
  );

  const gradingAnalytics = useMemo(() => {
    const eligibilityCounts = {
      Accept: 0,
      Decline: 0,
      "Manual Review": 0,
      Other: 0,
    };

    const priorityCounts = {
      P1: 0,
      P2: 0,
      P3: 0,
      Other: 0,
    };

    processedGradingLogs.forEach((referralEntry) => {
      let eligibilityKey: keyof typeof eligibilityCounts;
      switch (referralEntry.normalizedEligibility) {
        case "Accept":
        case "Decline":
        case "Manual Review":
          eligibilityKey = referralEntry.normalizedEligibility as keyof typeof eligibilityCounts;
          break;
        default:
          eligibilityKey = "Other";
      }
      eligibilityCounts[eligibilityKey] += 1;

      let priorityKey: keyof typeof priorityCounts;
      switch (referralEntry.normalizedPriority) {
        case "P1 - Urgent":
          priorityKey = "P1";
          break;
        case "P2 - Semi-urgent":
          priorityKey = "P2";
          break;
        case "P3 - Routine":
          priorityKey = "P3";
          break;
        default:
          priorityKey = "Other";
      }
      priorityCounts[priorityKey] += 1;
    });

    const total = processedGradingLogs.length;
    const manualEntries = manualReferrals;
    const acceptanceRate =
      total > 0 ? eligibilityCounts.Accept / total : 0;
    const manualReviewRate =
      total > 0 ? manualEntries.length / total : 0;

    return {
      total: stats.totalGradingLogs || total,
      eligibilityCounts,
      priorityCounts,
      manualReferrals: manualEntries,
      acceptanceRate,
      manualReviewRate,
    };
  }, [manualReferrals, processedGradingLogs, stats.totalGradingLogs]);

  return {
    loading,
    stats,
    requests,
    microserviceLogs,
    extractionLogs,
    gradingLogs,
    processedGradingLogs,
    gradedReferrals,
    manualReferrals,
    gradingAnalytics,
    fetchData,
    fetchGradingLogsForTimeRange,
    updateGradingLogInState,
    refreshGradingLog,
    stateVersion,
  };
};

export default useDashboardData;
