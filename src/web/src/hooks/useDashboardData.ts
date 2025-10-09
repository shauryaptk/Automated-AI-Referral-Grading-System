import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useDebouncedCallback } from './useDebouncedCallback';
import type {
  Request,
  MicroserviceLog,
  ExtractionLog,
  GradingLog,
  DashboardStats,
  ProcessedGradingLog,
} from '../types/dashboard.types';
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
  const [gradingLogs, setGradingLogs] = useState<GradingLog[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { count: totalRequestsCount } = await supabase
        .from("requests")
        .select("*", { count: 'exact', head: true });

      const { data: requestsData } = await supabase
        .from("requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (requestsData) {
        setRequests(requestsData);
        setStats((previousStats) => ({ ...previousStats, totalRequests: totalRequestsCount || 0 }));
      }

      const { data: microserviceData } = await supabase
        .from("microservices")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);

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

      const { data: extractionData } = await supabase
        .from("extraction")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (extractionData) {
        setExtractionLogs(extractionData);
      }

      // Get total grading count for accurate analytics
      const { count: totalGradingCount } = await supabase
        .from("grading")
        .select("*", { count: 'exact', head: true });

      console.log("Total grading count:", totalGradingCount);

      // Fetch recent grading logs for UI display
      const { data: gradingData } = await supabase
        .from("grading")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      console.log("UI grading data length:", gradingData?.length);

      if (gradingData) {
        setGradingLogs(gradingData);
        // Store the total count to use in analytics
        setStats((previousStats) => ({ 
          ...previousStats, 
          totalGradingLogs: totalGradingCount || 0 
        }));
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  // function to fetch grading logs for specific time ranges
  const fetchGradingLogsForTimeRange = useCallback(async (startDate: Date, endDate: Date): Promise<ProcessedGradingLog[]> => {
    try {    
      const { data: gradingData, error } = await supabase
        .from("grading")
        .select("*")
        .gte("created_at", startDate.toISOString())
        .lte("created_at", endDate.toISOString())
        .order("created_at", { ascending: false });

      if (!gradingData) return [];

      // Process the logs similar to how we process the regular grading logs
      return gradingData.map((logEntry) => {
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

  const debouncedFetchData = useDebouncedCallback(fetchData, 1000);

  useEffect(() => {
    fetchData();
    const requestsSubscription = supabase
      .channel("requests")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "requests" },
        () => debouncedFetchData()
      )
      .subscribe();

    const microservicesSubscription = supabase
      .channel("microservices")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "microservices" },
        () => debouncedFetchData()
      )
      .subscribe();

    const gradingSubscription = supabase
      .channel("grading")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "grading" },
        () => debouncedFetchData()
      )
      .subscribe();

    return () => {
      requestsSubscription.unsubscribe();
      microservicesSubscription.unsubscribe();
      gradingSubscription.unsubscribe();
    };
  }, [fetchData, debouncedFetchData]);

  const processedGradingLogs = useMemo<ProcessedGradingLog[]>(
    () =>
      gradingLogs.map((logEntry) => {
        const parsedResult = parseGradingResult(logEntry.output || "");

        return {
          log: logEntry,
          parsed: parsedResult,
          normalizedEligibility: normalizeEligibility(
            parsedResult?.eligibility_grade
          ),
          normalizedPriority: normalizePriority(parsedResult?.priority_grade),
        };
      }),
    [gradingLogs]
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
        case "P1":
        case "P2":
        case "P3":
          priorityKey = referralEntry.normalizedPriority as keyof typeof priorityCounts;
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
      total: stats.totalGradingLogs || total, // Use DB total for display, but processed total for calculations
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
  };
};

export default useDashboardData;
