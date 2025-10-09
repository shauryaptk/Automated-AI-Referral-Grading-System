import React, { useState, useEffect, useMemo } from "react";
import {
  LogOut,
  Database,
  Activity,
  FileText,
  Brain,
  Users,
  Clock,
  AlertCircle,
  CheckCircle,
  XCircle,
  RefreshCw,
  BarChart,
  Check,
  Wrench,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import type {
  Request,
  MicroserviceLog,
  ExtractionLog,
  GradingLog,
} from "../lib/supabase";
import { useAuth } from "../hooks/useAuth";
import { format } from "date-fns";
import PerformanceChart from "./PerformanceChart";
import MicroserviceTimingChart from "./MicroserviceTimingChart";
import ModelPerformanceChart from "./ModelPerformanceChart";
import { PDFViewer } from "./PDFViewer";

interface DashboardStats {
  totalRequests: number;
  activeRequests: number;
  completedRequests: number;
  failedRequests: number;
}

interface ParsedGradingResult {
  eligibility_grade: string;
  priority_grade: string;
  reasoning: string;
  total_score?: number;
  criteria_analysis?: string | object;
  missing_information?: string | object;
}

interface ProcessedGradingLog {
  log: GradingLog;
  parsed: ParsedGradingResult | null;
  normalizedEligibility: string;
  normalizedPriority: string;
}

const FILTER_STORAGE_KEY = "referral-dashboard:filters";
const PANEL_CONTAINER_CLASS =
  "rounded-2xl border border-slate-200 bg-white/80 shadow-sm backdrop-blur transition-shadow hover:shadow-md";
const PANEL_PADDING_CLASS = "p-5 sm:p-6";
const PANEL_LAYOUT_CLASS = `${PANEL_CONTAINER_CLASS} ${PANEL_PADDING_CLASS}`;

const Dashboard: React.FC = () => {
  const { user, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState("all-referrals");
  const [stats, setStats] = useState<DashboardStats>({
    totalRequests: 0,
    activeRequests: 0,
    completedRequests: 0,
    failedRequests: 0,
  });
  const [requests, setRequests] = useState<Request[]>([]);
  const [microserviceLogs, setMicroserviceLogs] = useState<MicroserviceLog[]>(
    []
  );
  const [extractionLogs, setExtractionLogs] = useState<ExtractionLog[]>([]);
  const [gradingLogs, setGradingLogs] = useState<GradingLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    null
  );
  const [gradingSearchTerm, setGradingSearchTerm] = useState("");
  const [gradingPriorityFilter, setGradingPriorityFilter] = useState("");
  const [gradingEligibilityFilter, setGradingEligibilityFilter] = useState("");
  const [gradingSortOrder, setGradingSortOrder] = useState<"newest" | "oldest">(
    "newest"
  );
  const [selectedReferral, setSelectedReferral] = useState<ProcessedGradingLog | null>(null);
  const [gradedSearchTerm, setGradedSearchTerm] = useState("");
  const [gradedPriorityFilter, setGradedPriorityFilter] = useState("");
  const [gradedDecisionFilter, setGradedDecisionFilter] = useState("");
  const [gradedSortOrder, setGradedSortOrder] = useState<"newest" | "oldest">("newest");
  const [manualSearchTerm, setManualSearchTerm] = useState("");
  const [manualPriorityFilter, setManualPriorityFilter] = useState("");
  const [manualSortOrder, setManualSortOrder] = useState<"newest" | "oldest">("newest");

  const [editingReferral, setEditingReferral] = useState<ProcessedGradingLog | null>(null);
  const [editEligibility, setEditEligibility] = useState("");
  const [editPriority, setEditPriority] = useState("");
  const [editReasoning, setEditReasoning] = useState("");

  const handleEditReferral = (referral: ProcessedGradingLog) => {
    setEditingReferral(referral);
    setEditEligibility(referral.normalizedEligibility === "Manual Review" ? "Accept" : referral.normalizedEligibility);
    setEditPriority(referral.normalizedPriority === "Other" ? "P3" : referral.normalizedPriority);
    setEditReasoning("");
  }

  const handleSaveEdit = async () => {
    if (!editingReferral) {
      return;
    }
    try {
      const updatedResult = {
        eligibility_grade: editEligibility,
        priority_grade: editPriority,
        reasoning: editReasoning
      };

      const { error } = await supabase
        .from("grading")
        .update({
          output: JSON.stringify(updatedResult),
        })
        .eq("id", editingReferral.log.id);

      if (error) {
        console.log("Failed to update changes", error);
        alert("Failed to save changes");
        return;
      }

      await fetchData();

      setEditingReferral(null);
      setEditEligibility("");
      setEditPriority("null");
      setEditReasoning("null");
    } catch (error) {
      console.log("Unable to save changes", error);
      alert("An error occured while saving. Please try again")
    }
  }

  const handleCancelEdit = () => {
    setEditingReferral(null);
    setEditEligibility("");
    setEditPriority("null");
    setEditReasoning("null");
  };

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const raw = localStorage.getItem(FILTER_STORAGE_KEY);
      if (!raw) {
        return;
      }

      const saved = JSON.parse(raw) as {
        all?: {
          searchTerm?: string;
          priority?: string;
          eligibility?: string;
          sortOrder?: "newest" | "oldest";
        };
        graded?: {
          searchTerm?: string;
          priority?: string;
          decision?: string;
          sortOrder?: "newest" | "oldest";
        };
        manual?: {
          searchTerm?: string;
          priority?: string;
          sortOrder?: "newest" | "oldest";
        };
      };

      if (saved.all) {
        if (typeof saved.all.searchTerm === "string") {
          setGradingSearchTerm(saved.all.searchTerm);
        }
        if (typeof saved.all.priority === "string") {
          setGradingPriorityFilter(saved.all.priority);
        }
        if (typeof saved.all.eligibility === "string") {
          setGradingEligibilityFilter(saved.all.eligibility);
        }
        if (saved.all.sortOrder === "newest" || saved.all.sortOrder === "oldest") {
          setGradingSortOrder(saved.all.sortOrder);
        }
      }

      if (saved.graded) {
        if (typeof saved.graded.searchTerm === "string") {
          setGradedSearchTerm(saved.graded.searchTerm);
        }
        if (typeof saved.graded.priority === "string") {
          setGradedPriorityFilter(saved.graded.priority);
        }
        if (typeof saved.graded.decision === "string") {
          setGradedDecisionFilter(saved.graded.decision);
        }
        if (saved.graded.sortOrder === "newest" || saved.graded.sortOrder === "oldest") {
          setGradedSortOrder(saved.graded.sortOrder);
        }
      }

      if (saved.manual) {
        if (typeof saved.manual.searchTerm === "string") {
          setManualSearchTerm(saved.manual.searchTerm);
        }
        if (typeof saved.manual.priority === "string") {
          setManualPriorityFilter(saved.manual.priority);
        }
        if (saved.manual.sortOrder === "newest" || saved.manual.sortOrder === "oldest") {
          setManualSortOrder(saved.manual.sortOrder);
        }
      }
    } catch (error) {
      console.warn("Failed to restore dashboard filter state", error);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const payload = {
      all: {
        searchTerm: gradingSearchTerm,
        priority: gradingPriorityFilter,
        eligibility: gradingEligibilityFilter,
        sortOrder: gradingSortOrder,
      },
      graded: {
        searchTerm: gradedSearchTerm,
        priority: gradedPriorityFilter,
        decision: gradedDecisionFilter,
        sortOrder: gradedSortOrder,
      },
      manual: {
        searchTerm: manualSearchTerm,
        priority: manualPriorityFilter,
        sortOrder: manualSortOrder,
      },
    };

    try {
      localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(payload));
    } catch (error) {
      console.warn("Failed to persist dashboard filter state", error);
    }
  }, [
    gradingSearchTerm,
    gradingPriorityFilter,
    gradingEligibilityFilter,
    gradingSortOrder,
    gradedSearchTerm,
    gradedPriorityFilter,
    gradedDecisionFilter,
    gradedSortOrder,
    manualSearchTerm,
    manualPriorityFilter,
    manualSortOrder,
  ]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Get total requests count for accurate statistics
      const { count: totalRequestsCount } = await supabase
        .from("requests")
        .select("*", { count: 'exact', head: true });

      // Fetch recent requests for UI display
      const { data: requestsData } = await supabase
        .from("requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (requestsData) {
        setRequests(requestsData);
        setStats((prev) => ({ ...prev, totalRequests: totalRequestsCount || 0 }));
      }

      // Fetch microservice logs
      const { data: microserviceData } = await supabase
        .from("microservices")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);

      if (microserviceData) {
        setMicroserviceLogs(microserviceData);
        // Calculate active and failed requests based on unique request IDs
        const uniqueActiveRequests = new Set(
          microserviceData
            .filter((log) => log.status === "[ENTERING]")
            .map((log) => log.request_id)
        ).size;

        const uniqueFailedRequests = new Set(
          microserviceData
            .filter((log) => log.status === "[FAILED]")
            .map((log) => log.request_id)
        ).size;

        const uniqueCompletedRequests = new Set(
          microserviceData
            .filter((log) => log.status === "[LEAVING]")
            .map((log) => log.request_id)
        ).size;

        setStats((prev) => ({
          ...prev,
          activeRequests: uniqueActiveRequests,
          failedRequests: uniqueFailedRequests,
          completedRequests: uniqueCompletedRequests,
        }));
      }

      // Fetch extraction logs
      const { data: extractionData } = await supabase
        .from("extraction")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (extractionData) {
        setExtractionLogs(extractionData);
      }

      // Fetch grading logs
      const { data: gradingData } = await supabase
        .from("grading")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (gradingData) {
        setGradingLogs(gradingData);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    // Set up real-time subscriptions
    const requestsSubscription = supabase
      .channel("requests")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "requests" },
        () => fetchData()
      )
      .subscribe();

    const microservicesSubscription = supabase
      .channel("microservices")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "microservices" },
        () => fetchData()
      )
      .subscribe();

    return () => {
      requestsSubscription.unsubscribe();
      microservicesSubscription.unsubscribe();
    };
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "[ENTERING]":
        return "text-yellow-600 bg-yellow-100";
      case "[LEAVING]":
        return "text-green-600 bg-green-100";
      case "[FAILED]":
        return "text-red-600 bg-red-100";
      default:
        return "text-gray-600 bg-gray-100";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "[ENTERING]":
        return <Clock className="w-4 h-4" />;
      case "[LEAVING]":
        return <CheckCircle className="w-4 h-4" />;
      case "[FAILED]":
        return <XCircle className="w-4 h-4" />;
      default:
        return <AlertCircle className="w-4 h-4" />;
    }
  };

  const parseGradingResult = (output: string): ParsedGradingResult | null => {
    if (!output || output.trim().length === 0) {
      return null;
    }

    try {
      // Try to extract JSON from the output string (markdown wrapped)
      const jsonMatch = output.match(/```json\s*(\{[\s\S]*?\})\s*```/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[1]);
      }

      // Try to extract JSON from the output string (without markdown wrapper)
      if (output.trim().startsWith("{") && output.trim().endsWith("}")) {
        return JSON.parse(output);
      }

      // Try to find any JSON object in the text
      const jsonObjectMatch = output.match(
        /\{[\s\S]*?"eligibility_grade"[\s\S]*?"priority_grade"[\s\S]*?"reasoning"[\s\S]*?\}/
      );
      if (jsonObjectMatch) {
        return JSON.parse(jsonObjectMatch[0]);
      }

      // Try to extract individual fields using regex
      const eligibilityMatch =
        output.match(/"eligibility_grade"\s*:\s*"([^"]+)"/i) ||
        output.match(/eligibility_grade["\s]*:?\s*["\s]*([^,\n}]+)/i);
      const priorityMatch =
        output.match(/"priority_grade"\s*:\s*"([^"]+)"/i) ||
        output.match(/priority_grade["\s]*:?\s*["\s]*([^,\n}]+)/i);
      const reasoningMatch =
        output.match(/"reasoning"\s*:\s*"([^"]+(?:\\.[^"]*)*)"/s) ||
        output.match(/reasoning["\s]*:?\s*["\s]*([^}]+?)(?=,\s*"|}$)/s);

      if (eligibilityMatch && priorityMatch && reasoningMatch) {
        return {
          eligibility_grade:
            eligibilityMatch[1]?.replace(/"/g, "").trim() || "Unknown",
          priority_grade:
            priorityMatch[1]?.replace(/"/g, "").trim() || "Unknown",
          reasoning:
            reasoningMatch[1]?.replace(/"/g, "").trim() ||
            "No reasoning provided",
        };
      }

      // If we can't parse structured data, try to extract text-based information
      const acceptMatch = /accept/i.test(output) ? "Accept" : null;
      const declineMatch = /decline/i.test(output) ? "Decline" : null;
      const manualMatch = /manual/i.test(output) ? "Manual Review" : null;

      const p1Match = /p1/i.test(output) ? "P1 - Urgent" : null;
      const p2Match = /p2/i.test(output) ? "P2 - Semi-urgent" : null;
      const p3Match = /p3/i.test(output) ? "P3 - Routine" : null;

      if (
        (acceptMatch || declineMatch || manualMatch) &&
        (p1Match || p2Match || p3Match)
      ) {
        return {
          eligibility_grade:
            acceptMatch || declineMatch || manualMatch || "Unknown",
          priority_grade: p1Match || p2Match || p3Match || "Unknown",
          reasoning:
            output.substring(0, 500).replace(/\s+/g, " ").trim() ||
            "No reasoning available",
        };
      }

      return null;
    } catch (error) {
      // Gracefully handle parsing errors - don't show error to user
      console.warn(
        "Could not parse grading result, displaying as text:",
        error
      );
      return null;
    }
  };

  const normalizeEligibility = (value?: string | null) => {
    if (!value) {
      return "Other";
    }

    const lower = value.trim().toLowerCase();

    if (lower.includes("accept")) {
      return "Accept";
    }

    if (lower.includes("decline")) {
      return "Decline";
    }

    if (lower.includes("manual")) {
      return "Manual Review";
    }

    return "Other";
  };

  const normalizePriority = (value?: string | null) => {
    if (!value) {
      return "Other";
    }

    const upper = value.trim().toUpperCase();

    if (upper.includes("P1")) {
      return "P1";
    }

    if (upper.includes("P2")) {
      return "P2";
    }

    if (upper.includes("P3")) {
      return "P3";
    }

    return "Other";
  };

  const getEligibilityBadgeClasses = (value: string) => {
    switch (value) {
      case "Accept":
        return "bg-green-100 text-green-700";
      case "Decline":
        return "bg-red-100 text-red-700";
      case "Manual Review":
        return "bg-yellow-100 text-yellow-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const getPriorityBadgeClasses = (value: string) => {
    switch (value) {
      case "P1":
        return "bg-red-100 text-red-700";
      case "P2":
        return "bg-yellow-100 text-yellow-700";
      case "P3":
        return "bg-green-100 text-green-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const getPriorityDotClass = (value: string) => {
    switch (value) {
      case "P1":
        return "bg-red-500";
      case "P2":
        return "bg-yellow-500";
      case "P3":
        return "bg-green-500";
      default:
        return "bg-gray-400";
    }
  };

  const processedGradingLogs = useMemo<ProcessedGradingLog[]>(
    () =>
      gradingLogs.map((log) => {
        const parsed = parseGradingResult(log.output || "");

        return {
          log,
          parsed,
          normalizedEligibility: normalizeEligibility(
            parsed?.eligibility_grade
          ),
          normalizedPriority: normalizePriority(parsed?.priority_grade),
        };
      }),
    [gradingLogs]
  );

  useEffect(() => {
    if (!selectedReferral) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedReferral(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedReferral]);

  useEffect(() => {
    if (!editingReferral) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleCancelEdit();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };

  }, [editingReferral]);

  useEffect(() => {
    if (!selectedReferral) {
      return;
    }

    const stillExists = processedGradingLogs.find(
      (item) => item.log.id === selectedReferral.log.id
    );

    if (!stillExists) {
      setSelectedReferral(null);
    }
  }, [processedGradingLogs, selectedReferral]);

  const filteredGradingLogs = useMemo(() => {
    const query = gradingSearchTerm.trim().toLowerCase();

    const filtered = processedGradingLogs.filter(
      ({
        log,
        parsed,
        normalizedEligibility,
        normalizedPriority,
      }) => {
        if (gradingPriorityFilter && normalizedPriority !== gradingPriorityFilter) {
          return false;
        }

        if (
          gradingEligibilityFilter &&
          normalizedEligibility !== gradingEligibilityFilter
        ) {
          return false;
        }

        if (query) {
          const searchableText = [
            log.request_id,
            log.model,
            log.ruleset,
            log.output,
            parsed?.eligibility_grade,
            parsed?.priority_grade,
            parsed?.reasoning,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          if (!searchableText.includes(query)) {
            return false;
          }
        }

        return true;
      }
    );

    const sorted = [...filtered].sort((a, b) => {
      const dateA = new Date(a.log.created_at).getTime();
      const dateB = new Date(b.log.created_at).getTime();

      const aIsNaN = Number.isNaN(dateA);
      const bIsNaN = Number.isNaN(dateB);

      if (aIsNaN && bIsNaN) {
        return 0;
      }
      if (aIsNaN) {
        return 1;
      }
      if (bIsNaN) {
        return -1;
      }

      return gradingSortOrder === "newest" ? dateB - dateA : dateA - dateB;
    });

    return sorted;
  }, [
    processedGradingLogs,
    gradingPriorityFilter,
    gradingEligibilityFilter,
    gradingSearchTerm,
    gradingSortOrder,
  ]);

  const gradedReferrals = useMemo(
    () =>
      processedGradingLogs.filter((entry) =>
        ["Accept", "Decline"].includes(entry.normalizedEligibility)
      ),
    [processedGradingLogs]
  );

  const manualReferrals = useMemo(
    () =>
      processedGradingLogs.filter(
        (entry) => entry.normalizedEligibility === "Manual Review"
      ),
    [processedGradingLogs]
  );

  const filteredGradedReferrals = useMemo(() => {
    const query = gradedSearchTerm.trim().toLowerCase();

    const filtered = gradedReferrals.filter(
      ({
        log,
        parsed,
        normalizedEligibility,
        normalizedPriority,
      }) => {
        if (gradedPriorityFilter && normalizedPriority !== gradedPriorityFilter) {
          return false;
        }

        if (gradedDecisionFilter && normalizedEligibility !== gradedDecisionFilter) {
          return false;
        }

        if (query) {
          const searchableText = [
            log.request_id,
            log.model,
            log.ruleset,
            log.output,
            parsed?.eligibility_grade,
            parsed?.priority_grade,
            parsed?.reasoning,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          if (!searchableText.includes(query)) {
            return false;
          }
        }

        return true;
      }
    );

    const sorted = [...filtered].sort((a, b) => {
      const dateA = new Date(a.log.created_at).getTime();
      const dateB = new Date(b.log.created_at).getTime();

      const aIsNaN = Number.isNaN(dateA);
      const bIsNaN = Number.isNaN(dateB);

      if (aIsNaN && bIsNaN) {
        return 0;
      }
      if (aIsNaN) {
        return 1;
      }
      if (bIsNaN) {
        return -1;
      }

      return gradedSortOrder === "newest" ? dateB - dateA : dateA - dateB;
    });

    return sorted;
  }, [
    gradedReferrals,
    gradedPriorityFilter,
    gradedDecisionFilter,
    gradedSearchTerm,
    gradedSortOrder,
  ]);

  const filteredManualReferrals = useMemo(() => {
    const query = manualSearchTerm.trim().toLowerCase();

    const filtered = manualReferrals.filter(({ log, parsed, normalizedPriority }) => {
      if (manualPriorityFilter && normalizedPriority !== manualPriorityFilter) {
        return false;
      }

      if (query) {
        const searchableText = [
          log.request_id,
          log.model,
          log.ruleset,
          log.output,
          parsed?.priority_grade,
          parsed?.reasoning,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (!searchableText.includes(query)) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      const dateA = new Date(a.log.created_at).getTime();
      const dateB = new Date(b.log.created_at).getTime();

      const aIsNaN = Number.isNaN(dateA);
      const bIsNaN = Number.isNaN(dateB);

      if (aIsNaN && bIsNaN) {
        return 0;
      }
      if (aIsNaN) {
        return 1;
      }
      if (bIsNaN) {
        return -1;
      }

      return manualSortOrder === "newest" ? dateB - dateA : dateA - dateB;
    });

    return sorted;
  }, [
    manualReferrals,
    manualPriorityFilter,
    manualSearchTerm,
    manualSortOrder,
  ]);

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

    processedGradingLogs.forEach((entry) => {
      let eligibilityKey: keyof typeof eligibilityCounts;
      switch (entry.normalizedEligibility) {
        case "Accept":
        case "Decline":
        case "Manual Review":
          eligibilityKey = entry.normalizedEligibility as keyof typeof eligibilityCounts;
          break;
        default:
          eligibilityKey = "Other";
      }
      eligibilityCounts[eligibilityKey] += 1;

      let priorityKey: keyof typeof priorityCounts;
      switch (entry.normalizedPriority) {
        case "P1":
        case "P2":
        case "P3":
          priorityKey = entry.normalizedPriority as keyof typeof priorityCounts;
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
      total,
      eligibilityCounts,
      priorityCounts,
      manualReferrals: manualEntries,
      acceptanceRate,
      manualReviewRate,
    };
  }, [manualReferrals, processedGradingLogs]);

  const handleResetGradingFilters = () => {
    setGradingSearchTerm("");
    setGradingPriorityFilter("");
    setGradingEligibilityFilter("");
    setGradingSortOrder("newest");
    setSelectedReferral(null);
  };

  const handleResetGradedFilters = () => {
    setGradedSearchTerm("");
    setGradedPriorityFilter("");
    setGradedDecisionFilter("");
    setGradedSortOrder("newest");
    setSelectedReferral(null);
  };

  const handleResetManualFilters = () => {
    setManualSearchTerm("");
    setManualPriorityFilter("");
    setManualSortOrder("newest");
    setSelectedReferral(null);
  };

  const ReferralTableSkeleton: React.FC<{ rows?: number }> = ({ rows = 6 }) => (
    <div className={`${PANEL_CONTAINER_CLASS} overflow-hidden`}>
      <div className="hidden md:grid md:grid-cols-[1.1fr_1.8fr_1fr_1fr_1.1fr] gap-4 bg-slate-50/80 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 md:[&>span]:flex md:[&>span]:items-center">
        <span>Timestamp</span>
        <span>Referral ID</span>
        <span>Eligibility</span>
        <span>Priority</span>
        <span>Grading model</span>
      </div>
      <div className="divide-y divide-gray-200">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={`referral-skeleton-${index}`}
            className="grid grid-cols-1 gap-2 px-5 py-3 md:grid-cols-[1.1fr_1.8fr_1fr_1fr_1.1fr] md:gap-4"
          >
            <div className="h-3 w-2/3 rounded bg-slate-200/80 animate-pulse md:w-3/5" />
            <div className="h-3 w-full rounded bg-slate-200/80 animate-pulse" />
            <div className="h-6 w-28 rounded-full bg-slate-200/80 animate-pulse" />
            <div className="h-3 w-24 rounded bg-slate-200/80 animate-pulse" />
            <div className="h-3 w-1/2 rounded bg-slate-200/80 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );

  const EmptyState: React.FC<{
    title: string;
    description: string;
    icon: React.ReactNode;
  }> = ({ title, description, icon }) => (
    <div className={`${PANEL_CONTAINER_CLASS} flex flex-col items-center justify-center gap-3 px-6 py-10 text-center`}>
      <div className="rounded-full bg-blue-50 text-blue-500 p-3 shadow-sm">{icon}</div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="max-w-sm text-sm text-slate-500">{description}</p>
    </div>
  );

  const renderReferralTable = (
    entries: ProcessedGradingLog[],
    emptyMessage: string,
    isManualTab: boolean = false
  ) => {
    if (entries.length === 0) {
      return (
        <div className={`${PANEL_CONTAINER_CLASS} px-6 py-8 text-center text-sm text-slate-500`}>{emptyMessage}</div>
      );
    }

    return (
      <div className={`${PANEL_CONTAINER_CLASS} overflow-hidden`}>
        <div className="hidden md:grid md:grid-cols-[1.1fr_1.8fr_1fr_1fr_1.1fr] gap-4 bg-slate-50/80 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 md:[&>span]:flex md:[&>span]:items-center">
          <span>Timestamp</span>
          <span>Referral ID</span>
          <span>Eligibility</span>
          <span>Priority</span>
          <span>Grading model</span>
        </div>
        <div className="divide-y divide-slate-100">
          {entries.map((entry) => {
            const { log, parsed, normalizedEligibility, normalizedPriority } = entry;
            const formattedTimestamp = log.created_at
              ? format(new Date(log.created_at), "MMM dd, yyyy HH:mm")
              : "—";

            return (
              <div
                key={log.id}
                className="w-full grid grid-cols-1 gap-2 px-5 py-3 text-left hover:bg-blue-50/40 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-blue-500 md:grid-cols-[1.1fr_1.8fr_1fr_1fr_1.1fr] md:gap-4 md:items-center cursor-pointer"
                onClick={() => {
                  // If in manual tab and it's a manual review, open edit modal
                  if (isManualTab && normalizedEligibility === "Manual Review") {
                    handleEditReferral(entry);
                  } else {
                    // Otherwise show the view-only modal
                    setSelectedReferral(entry);
                  }
                }}
              >
                <span className="text-sm text-slate-500">{formattedTimestamp}</span>
                <span className="text-sm font-medium text-slate-900 break-words md:break-normal">
                  {log.request_id || "—"}
                </span>
                <span>
                  <span
                    className={`inline-flex items-center justify-center rounded-full px-2.5 py-1 text-xs font-medium ${getEligibilityBadgeClasses(
                      normalizedEligibility
                    )}`}
                  >
                    {parsed?.eligibility_grade || normalizedEligibility}
                  </span>
                </span>
                <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${getPriorityDotClass(
                      normalizedPriority
                    )}`}
                  />
                  {parsed?.priority_grade || normalizedPriority}
                </span>
                <span className="text-sm text-slate-700 truncate">
                  {log.model || "—"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderLoadingState = () => {
    switch (activeTab) {
      case "overview":
        return (
          <div className="space-y-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={`overview-skeleton-${index}`}
                className="flex items-center justify-between rounded-lg bg-gray-50 p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gray-200 animate-pulse" />
                  <div className="space-y-2">
                    <div className="h-3 w-28 rounded bg-gray-200 animate-pulse" />
                    <div className="h-3 w-20 rounded bg-gray-200 animate-pulse" />
                  </div>
                </div>
                <div className="h-3 w-24 rounded bg-gray-200 animate-pulse" />
              </div>
            ))}
          </div>
        );
      case "requests":
        return (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={`request-skeleton-${index}`}
                className="rounded-lg bg-gray-50 p-4"
              >
                <div className="space-y-3 animate-pulse">
                  <div className="h-4 w-1/3 rounded bg-gray-200" />
                  <div className="h-3 w-1/4 rounded bg-gray-200" />
                </div>
              </div>
            ))}
          </div>
        );
      case "extraction":
        return (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={`extraction-skeleton-${index}`}
                className="rounded-lg bg-gray-50 p-4"
              >
                <div className="space-y-3 animate-pulse">
                  <div className="flex justify-between">
                    <div className="h-3 w-32 rounded bg-gray-200" />
                    <div className="h-3 w-24 rounded bg-gray-200" />
                  </div>
                  <div className="h-3 w-1/2 rounded bg-gray-200" />
                  <div className="h-20 w-full rounded bg-gray-200" />
                </div>
              </div>
            ))}
          </div>
        );
      case "performance-metrics":
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={`metrics-skeleton-${index}`}
                  className="rounded-lg border border-gray-200 bg-white p-4"
                >
                  <div className="space-y-3 animate-pulse">
                    <div className="h-3 w-1/2 rounded bg-gray-200" />
                    <div className="h-8 w-1/3 rounded bg-gray-200" />
                    <div className="h-3 w-2/3 rounded bg-gray-200" />
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <div className="space-y-3 animate-pulse">
                <div className="h-4 w-40 rounded bg-gray-200" />
                <div className="h-3 w-full rounded bg-gray-200" />
                <div className="h-3 w-3/4 rounded bg-gray-200" />
                <div className="h-3 w-2/3 rounded bg-gray-200" />
              </div>
            </div>
          </div>
        );
      default:
        return (
          <div className="space-y-4">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <div className="grid grid-cols-1 gap-3 animate-pulse md:grid-cols-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={`filter-skeleton-${index}`} className="space-y-2">
                    <div className="h-3 w-24 rounded bg-gray-200" />
                    <div className="h-9 w-full rounded bg-gray-200" />
                  </div>
                ))}
                <div className="space-y-2">
                  <div className="h-3 w-24 rounded bg-gray-200" />
                  <div className="h-9 w-full rounded bg-gray-200" />
                </div>
              </div>
            </div>
            <ReferralTableSkeleton />
          </div>
        );
    }
  };

  const StatCard: React.FC<{
    title: string;
    value: number;
    icon: React.ReactNode;
    color: string;
  }> = ({ title, value, icon, color }) => (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className={`text-2xl font-bold ${color}`}>{value}</p>
        </div>
        <div
          className={`p-3 rounded-full ${color
            .replace("text-", "bg-")
            .replace("-600", "-100")}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );

  const RequestDetails: React.FC<{ requestId: string }> = ({ requestId }) => {
    const requestLogs = microserviceLogs.filter(
      (log) => log.request_id === requestId
    );
    const requestExtraction = extractionLogs.find(
      (log) => log.request_id === requestId
    );
    const requestGrading = gradingLogs.find(
      (log) => log.request_id === requestId
    );
    const requestRecord = requests.find((request) => request.id === requestId);

    const sortedLogs = [...requestLogs].sort((a, b) => {
      const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return timeA - timeB;
    });

    const firstEvent = sortedLogs[0];
    const lastEvent = sortedLogs[sortedLogs.length - 1];
    const currentStatus = lastEvent?.status;

    const formatDateTime = (value?: string | null) =>
      value ? format(new Date(value), "MMM dd, yyyy HH:mm:ss") : "—";

    const statusDotClass = (status: string) => {
      switch (status) {
        case "[ENTERING]":
          return "bg-blue-500";
        case "[LEAVING]":
          return "bg-green-500";
        case "[FAILED]":
          return "bg-red-500";
        default:
          return "bg-slate-400";
      }
    };

    const renderStatusIcon = (status: string) => {
      const icon = getStatusIcon(status);
      return <span className="text-slate-500">{icon}</span>;
    };

    const getEligibilityStyles = (grade?: string) => {
      switch (grade) {
        case "Accept":
          return {
            border: "border-green-200",
            bg: "bg-green-50/80",
            text: "text-green-700",
            dot: "bg-green-500",
          };
        case "Decline":
          return {
            border: "border-red-200",
            bg: "bg-red-50/80",
            text: "text-red-600",
            dot: "bg-red-500",
          };
        case "Manual Review":
          return {
            border: "border-amber-200",
            bg: "bg-amber-50",
            text: "text-amber-600",
            dot: "bg-amber-500",
          };
        default:
          return {
            border: "border-slate-200",
            bg: "bg-slate-50/80",
            text: "text-slate-600",
            dot: "bg-slate-400",
          };
      }
    };

    const getPriorityStyles = (grade?: string) => {
      if (!grade) {
        return {
          border: "border-slate-200",
          bg: "bg-slate-50/80",
          text: "text-slate-600",
          dot: "bg-slate-400",
        };
      }

      if (grade.toUpperCase().includes("P1")) {
        return {
          border: "border-red-200",
          bg: "bg-red-50/80",
          text: "text-red-600",
          dot: "bg-red-500",
        };
      }

      if (grade.toUpperCase().includes("P2")) {
        return {
          border: "border-amber-200",
          bg: "bg-amber-50",
          text: "text-amber-600",
          dot: "bg-amber-500",
        };
      }

      if (grade.toUpperCase().includes("P3")) {
        return {
          border: "border-green-200",
          bg: "bg-green-50/80",
          text: "text-green-600",
          dot: "bg-green-500",
        };
      }

      return {
        border: "border-slate-200",
        bg: "bg-slate-50/80",
        text: "text-slate-600",
        dot: "bg-slate-400",
      };
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-xl font-semibold text-slate-900">
            Request {requestId}
          </h3>
          {currentStatus && (
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${getStatusColor(
                currentStatus
              )}`}
            >
              <span className="hidden sm:inline">Current status:</span>
              {currentStatus}
            </span>
          )}
        </div>

        <div className={`${PANEL_LAYOUT_CLASS} grid gap-4 sm:grid-cols-2 lg:grid-cols-4`}>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Created
            </span>
            <span className="text-sm font-medium text-slate-900">
              {formatDateTime(requestRecord?.created_at || firstEvent?.created_at)}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Last update
            </span>
            <span className="text-sm font-medium text-slate-900">
              {formatDateTime(lastEvent?.created_at)}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Microservice events
            </span>
            <span className="text-sm font-medium text-slate-900">
              {requestLogs.length}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Model version
            </span>
            <span className="text-sm font-medium text-slate-900">
              {requestGrading?.model || "—"}
            </span>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className={`${PANEL_LAYOUT_CLASS} flex h-full flex-col`}>
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-base font-semibold text-slate-900">
                  Microservice timeline
                </h4>
                <span className="text-xs text-slate-500">
                  {requestLogs.length} {requestLogs.length === 1 ? "event" : "events"}
                </span>
              </div>

              <div className="flex-1">
                {sortedLogs.length === 0 ? (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-sm text-slate-500">
                    No microservice events recorded for this request yet.
                  </div>
                ) : (
                  <ol className="relative ml-2 h-full overflow-y-auto border-l border-slate-200 pl-4 pr-1">
                    {sortedLogs.map((log) => (
                      <li key={log.id} className="relative pb-4 last:pb-0">
                        <span
                          className={`absolute -left-3 top-2 h-2.5 w-2.5 rounded-full ${statusDotClass(
                            log.status
                          )}`}
                        />
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-50 text-slate-500">
                              {renderStatusIcon(log.status)}
                            </div>
                            <div className="space-y-1">
                              <p className="text-sm font-medium text-slate-900">
                                {log.microservice}
                              </p>
                              <span
                                className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium ${getStatusColor(
                                  log.status
                                )}`}
                              >
                                {log.status}
                              </span>
                            </div>
                          </div>
                          <span className="text-xs text-slate-500">
                            {format(new Date(log.created_at), "MMM dd, HH:mm:ss")}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className={`${PANEL_LAYOUT_CLASS}`}>
              <div className="flex items-center justify-between">
                <h4 className="text-base font-semibold text-slate-900">
                  Extraction Data
                </h4>
                {requestExtraction && (
                  <span className="text-xs text-slate-500">
                    {requestExtraction.clean_data?.length || 0} chars
                  </span>
                )}
              </div>

              {requestExtraction ? (
                <div className="mt-4 space-y-4 text-sm text-slate-600">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Processed at
                      </p>
                      <p className="mt-1 font-medium text-slate-900">
                        {formatDateTime(requestExtraction.created_at)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Data length
                      </p>
                      <p className="mt-1 font-medium text-slate-900">
                        {requestExtraction.clean_data?.length || 0} characters
                      </p>
                    </div>
                  </div>
                  <div className="max-h-96 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/80 p-4 text-xs font-mono leading-relaxed text-slate-700 whitespace-pre-wrap">
                    {requestExtraction.clean_data?.trim() || "No extracted content"}
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-sm text-slate-500">
                  No extraction data available for this request.
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-12">
            <div className={PANEL_LAYOUT_CLASS}>
              <div className="flex items-center justify-between">
                <h4 className="text-base font-semibold text-slate-900">
                  Grading Results
                </h4>
                {requestGrading && (
                  <span className="text-xs text-slate-500">
                    Processed {formatDateTime(requestGrading.created_at)}
                  </span>
                )}
              </div>

              {requestGrading ? (
                (() => {
                  const parsedResult = parseGradingResult(
                    requestGrading.output || ""
                  );

                  if (!parsedResult) {
                    return (
                      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-700">
                        <div className="mb-2 flex items-center gap-2 font-medium text-slate-800">
                          <FileText className="h-4 w-4 text-slate-500" />
                          Raw analysis
                        </div>
                        <div className="max-h-40 overflow-y-auto text-xs font-mono leading-relaxed">
                          {requestGrading.output?.slice(0, 800) || "No raw output provided."}
                          {(requestGrading.output?.length || 0) > 800 && "…"}
                        </div>
                      </div>
                    );
                  }

                  const eligibilityStyles = getEligibilityStyles(
                    parsedResult.eligibility_grade
                  );
                  const priorityStyles = getPriorityStyles(
                    parsedResult.priority_grade
                  );

                  return (
                    <div className="mt-4 space-y-5 text-sm text-slate-600">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Model
                          </p>
                          <p className="mt-1 font-medium text-blue-600">
                            {requestGrading.model}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Result format
                          </p>
                          <span className="mt-1 inline-flex w-fit items-center gap-2 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                            {parsedResult ? "Structured" : "Text"}
                          </span>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div
                          className={`rounded-2xl border ${eligibilityStyles.border} ${eligibilityStyles.bg} p-4 text-center`}
                        >
                          <div
                            className={`mx-auto mb-2 h-2.5 w-2.5 rounded-full ${eligibilityStyles.dot}`}
                          />
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Eligibility
                          </p>
                          <p className={`mt-1 text-lg font-semibold ${eligibilityStyles.text}`}>
                            {parsedResult.eligibility_grade}
                          </p>
                        </div>
                        <div
                          className={`rounded-2xl border ${priorityStyles.border} ${priorityStyles.bg} p-4 text-center`}
                        >
                          <div
                            className={`mx-auto mb-2 h-2.5 w-2.5 rounded-full ${priorityStyles.dot}`}
                          />
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Priority
                          </p>
                          <p className={`mt-1 text-lg font-semibold ${priorityStyles.text}`}>
                            {parsedResult.priority_grade}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
                        <div className="mb-2 flex items-center gap-2 font-medium text-slate-900">
                          <Brain className="h-4 w-4 text-blue-600" />
                          Clinical reasoning
                        </div>
                        <div className="max-h-48 overflow-y-auto text-sm text-slate-700">
                          {parsedResult.reasoning}
                        </div>
                      </div>

                      {parsedResult.criteria_analysis && (
                        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                          <div className="mb-2 flex items-center gap-2 font-medium text-blue-900">
                            <Database className="h-4 w-4 text-blue-600" />
                            Criteria analysis
                          </div>
                          <div className="max-h-48 overflow-y-auto text-sm text-blue-900">
                            {typeof parsedResult.criteria_analysis === "object"
                              ? JSON.stringify(parsedResult.criteria_analysis, null, 2)
                              : parsedResult.criteria_analysis}
                          </div>
                        </div>
                      )}

                      {parsedResult.missing_information && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                          <div className="mb-2 flex items-center gap-2 font-medium text-amber-800">
                            <AlertCircle className="h-4 w-4 text-amber-600" />
                            Missing information
                          </div>
                          <div className="max-h-48 overflow-y-auto text-sm text-amber-700">
                            {typeof parsedResult.missing_information === "object"
                              ? JSON.stringify(parsedResult.missing_information, null, 2)
                              : parsedResult.missing_information}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  No grading data available for this request.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-white text-slate-900">
      {/* Header */}
      <header className="bg-white/70 backdrop-blur border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <Database className="w-8 h-8 text-blue-600" />
              <h1 className="text-2xl font-semibold text-slate-900">
                Referral Admin Portal
              </h1>
            </div>
            <div className="flex items-center space-x-4">
              <button
                onClick={fetchData}
                className="flex items-center space-x-2 rounded-xl bg-blue-600 px-3 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                disabled={loading}
              >
                <RefreshCw
                  className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>
              <div className="flex items-center space-x-2 rounded-full border border-slate-200 bg-white/70 px-3 py-2 text-sm text-slate-600 shadow-sm">
                <Users className="w-4 h-4 text-blue-500" />
                <span className="font-medium">{user?.email}</span>
              </div>
              <button
                onClick={signOut}
                className="flex items-center space-x-2 rounded-xl bg-slate-900 px-3 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-slate-800"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Stats Overview */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-4">
          <StatCard
            title="Total Requests"
            value={stats.totalRequests}
            icon={<FileText className="w-6 h-6" />}
            color="text-blue-600"
          />
          <StatCard
            title="Active Requests"
            value={stats.activeRequests}
            icon={<Activity className="w-6 h-6" />}
            color="text-yellow-600"
          />
          <StatCard
            title="Completed"
            value={stats.completedRequests}
            icon={<CheckCircle className="w-6 h-6" />}
            color="text-green-600"
          />
          <StatCard
            title="Failed"
            value={stats.failedRequests}
            icon={<XCircle className="w-6 h-6" />}
            color="text-red-600"
          />
        </div>

        {/* Tabs */}
        <div className={`${PANEL_CONTAINER_CLASS} overflow-hidden p-0`}>
          <div className="border-b border-slate-200 bg-slate-50/70">
            <nav className="-mb-px flex flex-wrap">
              {[
                { id: "all-referrals", name: "All Referrals", icon: Brain, hidden: false },
                { id: "graded-referrals", name: "Graded Referrals", icon: Check, hidden: false },
                { id: "manual-referrals", name: "Manual Referrals", icon: Wrench, hidden: false },
                { id: "requests", name: "Requests", icon: FileText, hidden: false },
                { id: "performance-metrics", name: "Performance Metrics", icon: BarChart, hidden: false },
                { id: "overview", name: "Overview", icon: Activity, hidden: true },
                { id: "extraction", name: "Extraction Logs", icon: Database, hidden: true },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                const baseClasses = "flex flex-1 items-center justify-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-blue-500";
                const stateClasses = isActive
                  ? "border-blue-500 bg-white text-blue-600"
                  : "border-transparent text-slate-500 hover:bg-white/70 hover:text-blue-600";
                const hiddenClasses = tab.hidden ? "hidden" : "";

                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`${baseClasses} ${stateClasses} ${hiddenClasses}`}
                    aria-hidden={tab.hidden}
                    tabIndex={tab.hidden ? -1 : 0}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.name}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-6">
            {loading ? (
              renderLoadingState()
            ) : (
              <>
                {activeTab === "overview" && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">
                      Recent Activity
                    </h2>
                    {microserviceLogs.length === 0 ? (
                      <EmptyState
                        icon={<Activity className="w-5 h-5" />}
                        title="No recent activity"
                        description="When microservices process referrals, their latest events will appear here."
                      />
                    ) : (
                      <div className="space-y-4">
                        {microserviceLogs.slice(0, 10).map((log) => (
                          <div
                            key={log.id}
                            className={`${PANEL_CONTAINER_CLASS} flex items-center justify-between px-5 py-4 transition-transform hover:-translate-y-0.5`}
                          >
                            <div className="flex items-center space-x-3">
                              {getStatusIcon(log.status)}
                              <span className="font-medium">
                                {log.microservice}
                              </span>
                              <span
                                className={`rounded-full px-2 py-1 text-xs ${getStatusColor(
                                  log.status
                                )}`}
                              >
                                {log.status}
                              </span>
                            </div>
                            <div className="text-sm text-slate-500">
                              Request: {log.request_id} •{" "}
                              {format(
                                new Date(log.created_at),
                                "MMM dd, HH:mm:ss"
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "requests" && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">
                      All Requests
                    </h2>
                    {selectedRequestId ? (
                      <div>
                        <button
                          onClick={() => setSelectedRequestId(null)}
                          className="mb-4 text-blue-600 hover:text-blue-800 text-sm font-medium"
                        >
                          ← Back to requests list
                        </button>
                        <RequestDetails requestId={selectedRequestId} />
                      </div>
                    ) : (
                      (requests.length === 0 ? (
                        <EmptyState
                          icon={<FileText className="w-5 h-5" />}
                          title="No requests found"
                          description="When new referrals enter the system, they will appear in this list."
                        />
                      ) : (
                        <div className="space-y-3">
                          {requests.map((request) => (
                            <div
                              key={request.id}
                              className={`flex cursor-pointer items-center justify-between px-5 py-4 transition transform hover:-translate-y-0.5 ${PANEL_CONTAINER_CLASS}`}
                              onClick={() => setSelectedRequestId(request.id)}
                            >
                              <div>
                                <span className="font-medium text-slate-900">
                                  Request {request.id}
                                </span>
                              </div>
                              <div className="text-sm text-slate-500">
                                {format(
                                  new Date(request.created_at),
                                  "MMM dd, yyyy HH:mm:ss"
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === "extraction" && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">
                      Extraction Logs
                    </h2>
                    {extractionLogs.length === 0 ? (
                      <EmptyState
                        icon={<Database className="w-5 h-5" />}
                        title="No extraction logs yet"
                        description="Once documents are processed, the cleaned extraction output will be listed here."
                      />
                    ) : (
                      <div className="space-y-4">
                        {extractionLogs.map((log) => (
                          <div key={log.id} className={`${PANEL_LAYOUT_CLASS}`}>
                            <div className="mb-3 flex items-center justify-between">
                              <span className="font-medium text-slate-900">
                                Request {log.request_id}
                              </span>
                              <span className="text-sm text-slate-500">
                                {format(
                                  new Date(log.created_at),
                                  "MMM dd, yyyy HH:mm:ss"
                                )}
                              </span>
                            </div>
                            <div className="text-sm text-slate-600">
                              Data length: {log.clean_data?.length || 0} characters
                            </div>
                            <div className="mt-3 max-h-32 overflow-y-auto rounded border border-slate-100 bg-white/90 p-3 text-xs text-slate-600">
                              {log.clean_data?.substring(0, 500)}
                              {(log.clean_data?.length || 0) > 500 && "..."}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "all-referrals" && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-semibold text-gray-900">
                        All Referrals
                      </h2>
                      <p className="text-xs text-gray-500 hidden sm:block">
                        Click any referral to view full reasoning and grading details.
                      </p>
                    </div>
                    <div className="space-y-4">
                      <div className={`${PANEL_LAYOUT_CLASS} space-y-5`}>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <div className="flex-1">
                            <label
                              htmlFor="grading-search"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Search referrals
                            </label>
                            <input
                              id="grading-search"
                              type="search"
                              value={gradingSearchTerm}
                              onChange={(event) =>
                                setGradingSearchTerm(event.target.value)
                              }
                              placeholder="Search by request, model, ruleset, or reasoning"
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            />
                          </div>
                          <div className="sm:w-48">
                            <span className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2 invisible">
                              Reset filters
                            </span>
                            <button
                              type="button"
                              onClick={handleResetGradingFilters}
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              Reset filters
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label
                              htmlFor="grading-priority-filter"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Priority tag
                            </label>
                            <select
                              id="grading-priority-filter"
                              value={gradingPriorityFilter}
                              onChange={(event) =>
                                setGradingPriorityFilter(event.target.value)
                              }
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              <option value="">All priorities</option>
                              <option value="P1">P1 - Urgent</option>
                              <option value="P2">P2 - Semi-urgent</option>
                              <option value="P3">P3 - Routine</option>
                              <option value="Other">Other / Unknown</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="grading-eligibility-filter"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Eligibility
                            </label>
                            <select
                              id="grading-eligibility-filter"
                              value={gradingEligibilityFilter}
                              onChange={(event) =>
                                setGradingEligibilityFilter(event.target.value)
                              }
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              <option value="">All outcomes</option>
                              <option value="Accept">Accept</option>
                              <option value="Decline">Decline</option>
                              <option value="Manual Review">Manual Review</option>
                              <option value="Other">Other / Unknown</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="grading-sort-order"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Sort by
                            </label>
                            <select
                              id="grading-sort-order"
                              value={gradingSortOrder}
                              onChange={(event) =>
                                setGradingSortOrder(
                                  event.target.value as "newest" | "oldest"
                                )
                              }
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              <option value="newest">Newest first</option>
                              <option value="oldest">Oldest first</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {renderReferralTable(
                        filteredGradingLogs,
                        "No referrals match the current filters.",
                        false
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "graded-referrals" && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-semibold text-gray-900">
                        Graded Referrals
                      </h2>
                      <p className="text-xs text-gray-500 hidden sm:block">
                        Referrals automatically resolved by the model.
                      </p>
                    </div>
                    <div className="space-y-4">
                      <div className={`${PANEL_LAYOUT_CLASS} space-y-5`}>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <div className="flex-1">
                            <label
                              htmlFor="graded-search"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Search graded referrals
                            </label>
                            <input
                              id="graded-search"
                              type="search"
                              value={gradedSearchTerm}
                              onChange={(event) =>
                                setGradedSearchTerm(event.target.value)
                              }
                              placeholder="Search by request, model, ruleset, or reasoning"
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            />
                          </div>
                          <div className="sm:w-48">
                            <span className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2 invisible">
                              Reset filters
                            </span>
                            <button
                              type="button"
                              onClick={handleResetGradedFilters}
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              Reset filters
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label
                              htmlFor="graded-priority-filter"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Priority tag
                            </label>
                            <select
                              id="graded-priority-filter"
                              value={gradedPriorityFilter}
                              onChange={(event) =>
                                setGradedPriorityFilter(event.target.value)
                              }
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              <option value="">All priorities</option>
                              <option value="P1">P1 - Urgent</option>
                              <option value="P2">P2 - Semi-urgent</option>
                              <option value="P3">P3 - Routine</option>
                              <option value="Other">Other / Unknown</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="graded-decision-filter"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Decision
                            </label>
                            <select
                              id="graded-decision-filter"
                              value={gradedDecisionFilter}
                              onChange={(event) =>
                                setGradedDecisionFilter(event.target.value)
                              }
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              <option value="">All decisions</option>
                              <option value="Accept">Accept</option>
                              <option value="Decline">Decline</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="graded-sort-order"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Sort by
                            </label>
                            <select
                              id="graded-sort-order"
                              value={gradedSortOrder}
                              onChange={(event) =>
                                setGradedSortOrder(
                                  event.target.value as "newest" | "oldest"
                                )
                              }
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              <option value="newest">Newest first</option>
                              <option value="oldest">Oldest first</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {renderReferralTable(
                        filteredGradedReferrals,
                        "No graded referrals are available yet.",
                        false
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "manual-referrals" && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-semibold text-gray-900">
                        Manual Referrals
                      </h2>
                      <p className="text-xs text-gray-500 hidden sm:block">
                        These referrals need a human decision.
                      </p>
                    </div>
                    <div className="space-y-4">
                      <div className={`${PANEL_LAYOUT_CLASS} space-y-5`}>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <div className="flex-1">
                            <label
                              htmlFor="manual-search"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Search manual referrals
                            </label>
                            <input
                              id="manual-search"
                              type="search"
                              value={manualSearchTerm}
                              onChange={(event) =>
                                setManualSearchTerm(event.target.value)
                              }
                              placeholder="Search by request, model, or reasoning"
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            />
                          </div>
                          <div className="sm:w-48">
                            <span className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2 invisible">
                              Reset filters
                            </span>
                            <button
                              type="button"
                              onClick={handleResetManualFilters}
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              Reset filters
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="manual-priority-filter"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Priority tag
                            </label>
                            <select
                              id="manual-priority-filter"
                              value={manualPriorityFilter}
                              onChange={(event) =>
                                setManualPriorityFilter(event.target.value)
                              }
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              <option value="">All priorities</option>
                              <option value="P1">P1 - Urgent</option>
                              <option value="P2">P2 - Semi-urgent</option>
                              <option value="P3">P3 - Routine</option>
                              <option value="Other">Other / Unknown</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="manual-sort-order"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Sort by
                            </label>
                            <select
                              id="manual-sort-order"
                              value={manualSortOrder}
                              onChange={(event) =>
                                setManualSortOrder(
                                  event.target.value as "newest" | "oldest"
                                )
                              }
                              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                            >
                              <option value="newest">Newest first</option>
                              <option value="oldest">Oldest first</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {renderReferralTable(
                        filteredManualReferrals,
                        "There are currently no referrals requiring manual review.",
                        true
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "performance-metrics" && (
                  
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-semibold text-gray-900">
                        Performance Metrics
                      </h2>
                      <p className="text-xs text-gray-500 hidden sm:block">
                        Monitor performance of automation over time.
                      </p>
                    </div>
                    {gradingAnalytics.total === 0 && (
                      <EmptyState
                        icon={<BarChart className="w-5 h-5" />}
                        title="No performance data yet"
                        description="Metrics will populate once referrals have been processed by the grading service."
                      />
                    )}
                    
                    {/* Main layout */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                      {/* Stats stacked vertically in single panel */}
                      <div className="lg:col-span-1">
                        <div className={PANEL_LAYOUT_CLASS}>
                          <h3 className="text-lg font-semibold text-gray-900 mb-4">
                            Key Metrics
                          </h3>
                          <div className="space-y-3">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                Total referrals processed
                              </p>
                              <p className="mt-1 text-xl font-bold text-blue-600">
                                {gradingAnalytics.total}
                              </p>
                            </div>
                            
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                P1 - Urgent Referrals
                              </p>
                              <p className="mt-1 text-xl font-bold text-red-600">
                                {gradingAnalytics.total > 0
                                  ? ((gradingAnalytics.priorityCounts.P1 / gradingAnalytics.total) * 100).toFixed(1)
                                  : "0.0"}
                                %
                              </p>
                            </div>
                            
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                Manual Grading
                              </p>
                              <p className="mt-1 text-xl font-bold text-red-900">
                                {(gradingAnalytics.manualReviewRate * 100).toFixed(1)}%
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Priority Distribution with Lines */}
                      <div className="lg:col-span-2">
                        <div className={PANEL_LAYOUT_CLASS}>
                          <h3 className="text-lg font-semibold text-gray-900 mb-4">
                            Priority Distribution
                          </h3>
                          <div className="space-y-4">
                            {[
                              { label: "P1 - Urgent", value: gradingAnalytics.priorityCounts.P1, classes: "bg-red-500" },
                              { label: "P2 - Semi-urgent", value: gradingAnalytics.priorityCounts.P2, classes: "bg-yellow-500" },
                              { label: "P3 - Routine", value: gradingAnalytics.priorityCounts.P3, classes: "bg-green-500" },
                              { label: "Other / Unknown", value: gradingAnalytics.priorityCounts.Other, classes: "bg-gray-400" },
                            ].map((item) => {
                              const total = gradingAnalytics.total || 1;
                              const percentage = ((item.value / total) * 100).toFixed(1);
                              return (
                                <div key={item.label} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs font-semibold text-gray-600 uppercase tracking-wide">
                                    <span>{item.label}</span>
                                    <span>{percentage}%</span>
                                  </div>
                                  <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                                    <div
                                      className={`h-full ${item.classes}`}
                                      style={{ width: `${Math.min(100, (item.value / total) * 100)}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                    {/* Performance Over Time Chart */}
                    <PerformanceChart 
                      processedGradingLogs={processedGradingLogs} 
                      panelClassName={PANEL_LAYOUT_CLASS}
                    />
                    <ModelPerformanceChart
                      processedGradingLogs={processedGradingLogs}
                      panelClassName={PANEL_LAYOUT_CLASS}
                    />
                    <MicroserviceTimingChart
                      microserviceLogs={microserviceLogs}
                      panelClassName={PANEL_LAYOUT_CLASS}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {selectedReferral && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div
            className="absolute inset-0 bg-gray-900/60"
            onClick={() => setSelectedReferral(null)}
          />
          <div className="relative z-10 w-full max-w-7xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="relative px-6 py-4 border-b border-gray-200">
              <button
                type="button"
                onClick={() => setSelectedReferral(null)}
                className="absolute right-6 top-4 rounded-full p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <span className="sr-only">Close details</span>
                <X className="w-5 h-5" />
              </button>
              <div className="text-center pr-12">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                  Referral {selectedReferral.log.request_id || "—"}
                </p>
                <h3 className="text-lg font-semibold text-gray-900 mt-1">
                  Grading overview
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  Processed {selectedReferral.log.created_at ? format(new Date(selectedReferral.log.created_at), "MMM dd, yyyy HH:mm") : "—"}
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-hidden">
              <div className="h-full grid grid-cols-2 divide-x divide-gray-200">
                {/* Grading Results Panel */}
                <div className="px-6 py-6 space-y-6 overflow-y-auto">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Model
                      </p>
                      <p className="mt-2 font-medium text-gray-900">
                        {selectedReferral.log.model || "—"}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Ruleset
                      </p>
                      <p className="mt-2 font-medium text-gray-900">
                        {selectedReferral.log.ruleset || "Default"}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Source
                      </p>
                      <p className="mt-2 font-medium text-gray-900">
                        {selectedReferral.log.model && selectedReferral.log.model.includes("gemini")
                          ? "Cloud LLM"
                          : "Local LLM"}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Format detected
                      </p>
                      <p className="mt-2 font-medium text-gray-900">
                        {selectedReferral.parsed ? "Structured" : "Unstructured"}
                      </p>
                    </div>
                  </div>

                  {selectedReferral.parsed ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-white border border-gray-200 rounded-xl p-4">
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                            Eligibility decision
                          </p>
                          <span
                            className={`mt-3 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-sm font-semibold ${getEligibilityBadgeClasses(
                              selectedReferral.normalizedEligibility
                            )}`}
                          >
                            {selectedReferral.parsed.eligibility_grade ||
                              selectedReferral.normalizedEligibility}
                          </span>
                        </div>
                        <div className="bg-white border border-gray-200 rounded-xl p-4">
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                            Priority grading
                          </p>
                          <span
                            className={`mt-3 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-sm font-semibold ${getPriorityBadgeClasses(
                              selectedReferral.normalizedPriority
                            )}`}
                          >
                            {selectedReferral.parsed.priority_grade ||
                              selectedReferral.normalizedPriority}
                          </span>
                        </div>
                      </div>

                      <div className="bg-white border border-gray-200 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <Brain className="w-4 h-4 text-blue-600" />
                          <p className="text-sm font-semibold text-gray-900">
                            Clinical reasoning
                          </p>
                        </div>
                        <p className="text-sm leading-relaxed text-gray-700 whitespace-pre-line">
                          {selectedReferral.parsed.reasoning}
                        </p>
                      </div>

                      {(selectedReferral.parsed.criteria_analysis ||
                        selectedReferral.parsed.missing_information) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {selectedReferral.parsed.criteria_analysis && (
                              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                                <p className="text-sm font-semibold text-gray-900 mb-2">
                                  Criteria analysis
                                </p>
                                <pre className="text-xs text-gray-700 whitespace-pre-wrap max-h-48 overflow-y-auto">
                                  {typeof selectedReferral.parsed.criteria_analysis === "object"
                                    ? JSON.stringify(selectedReferral.parsed.criteria_analysis, null, 2)
                                    : selectedReferral.parsed.criteria_analysis}
                                </pre>
                              </div>
                            )}

                            {selectedReferral.parsed.missing_information && (
                              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                                <p className="text-sm font-semibold text-amber-900 mb-2">
                                  Missing information
                                </p>
                                <pre className="text-xs text-amber-800 whitespace-pre-wrap max-h-48 overflow-y-auto">
                                  {typeof selectedReferral.parsed.missing_information === "object"
                                    ? JSON.stringify(selectedReferral.parsed.missing_information, null, 2)
                                    : selectedReferral.parsed.missing_information}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                    </div>
                  ) : (
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <FileText className="w-4 h-4 text-gray-600" />
                        <p className="text-sm font-semibold text-gray-900">
                          Raw analysis output
                        </p>
                      </div>
                      <pre className="text-sm text-gray-700 whitespace-pre-wrap max-h-72 overflow-y-auto">
                        {selectedReferral.log.output || "No output provided"}
                      </pre>
                    </div>
                  )}
                </div>

                {/* PDF Viewer Panel */}
                <div className="h-full">
                  <PDFViewer
                    requestId={selectedReferral.log.request_id}
                    onClose={() => { }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {editingReferral && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div
            className="absolute inset-0 bg-gray-900/60"
            onClick={handleCancelEdit}
          />
          <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden">
            <div className="relative px-6 py-4 border-b border-gray-200 bg-blue-50">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="absolute right-6 top-4 rounded-full p-2 text-gray-500 hover:text-gray-700 hover:bg-white/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <span className="sr-only">Close editor</span>
                <X className="w-5 h-5" />
              </button>
              <div className="text-center">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                  Referral {editingReferral?.log.request_id || "—"}
                </p>
                <h3 className="text-lg font-semibold text-gray-900 mt-1">
                  Manual Review Editor
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  Make your decision and provide clinical reasoning
                </p>
              </div>
            </div>

            <div className="px-6 py-6 space-y-6 max-h-[70vh] overflow-y-auto">
              {/* Eligibility Selection */}
              <div>
                <label htmlFor="edit-eligibility" className="block text-sm font-semibold text-gray-900 mb-2">
                  Eligibility Decision *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditEligibility("Accept");
                      if (editPriority === "N/A") {
                        setEditPriority("P3");
                      }
                    }}
                    className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 font-medium transition-all ${editEligibility === "Accept"
                      ? "border-green-500 bg-green-50 text-green-700"
                      : "border-gray-200 bg-white text-gray-700 hover:border-green-300"
                      }`}
                  >
                    <CheckCircle className="w-5 h-5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditEligibility("Decline");
                      setEditPriority("N/A");
                    }}
                    className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 font-medium transition-all ${editEligibility === "Decline"
                      ? "border-red-500 bg-red-50 text-red-700"
                      : "border-gray-200 bg-white text-gray-700 hover:border-red-300"
                      }`}
                  >
                    <XCircle className="w-5 h-5" />
                    Decline
                  </button>
                </div>
              </div>

              {/* Priority Selection */}
              <div>
                <label htmlFor="edit-priority" className="block text-sm font-semibold text-gray-900 mb-2">
                  Priority Level *
                </label>
                <select
                  id="edit-priority"
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value)}
                  disabled={editEligibility === "Decline"}
                  className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-sm font-medium bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  <option value="P1">P1 - Urgent</option>
                  <option value="P2">P2 - Semi-urgent</option>
                  <option value="P3">P3 - Routine</option>
                  <option value="N/A">N/A</option>
                </select>
                {editEligibility === "Decline" && (
                  <p className="mt-2 text-xs text-gray-500">
                    Priority is automatically set to N/A for declined referrals
                  </p>)}
              </div>

              {/* Reasoning Textarea */}
              <div>
                <label htmlFor="edit-reasoning" className="block text-sm font-semibold text-gray-900 mb-2">
                  Clinician Reasoning *
                </label>
                <textarea
                  id="edit-reasoning"
                  value={editReasoning}
                  onChange={(e) => setEditReasoning(e.target.value)}
                  placeholder="Provide detailed clinical reasoning for your decision..."
                  rows={8}
                  className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none"
                />
                <p className="mt-2 text-xs text-gray-500">
                  {editReasoning.length} characters
                </p>
              </div>

              {/* Original AI Reasoning Reference */}
              {editingReferral?.parsed?.reasoning && (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Brain className="w-4 h-4 text-gray-600" />
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Original AI Reasoning (for reference)
                    </p>
                  </div>
                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line max-h-32 overflow-y-auto">
                    {editingReferral?.parsed?.reasoning}
                  </p>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={!editEligibility || !editPriority || !editReasoning.trim()}
                className="px-4 py-2 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save Decision
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};



export default Dashboard;
