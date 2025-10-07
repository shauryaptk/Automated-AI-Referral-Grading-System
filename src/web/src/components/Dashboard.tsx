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

const Dashboard: React.FC = () => {
  const { user, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState("grading");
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

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch requests
      const { data: requestsData } = await supabase
        .from("requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (requestsData) {
        setRequests(requestsData);
        setStats((prev) => ({ ...prev, totalRequests: requestsData.length }));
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

  const processedGradingLogs = useMemo(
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

  const handleResetGradingFilters = () => {
    setGradingSearchTerm("");
    setGradingPriorityFilter("");
    setGradingEligibilityFilter("");
    setGradingSortOrder("newest");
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

    return (
      <div className="space-y-4">
        <h3 className="text-lg font-medium text-gray-900">
          Request Details: {requestId}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <h4 className="font-medium text-gray-900 mb-2">
              Microservice Flow
            </h4>
            <div className="space-y-2">
              {requestLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center space-x-2 text-sm"
                >
                  {getStatusIcon(log.status)}
                  <span className="font-medium">{log.microservice}</span>
                  <span
                    className={`px-2 py-1 rounded-full text-xs ${getStatusColor(
                      log.status
                    )}`}
                  >
                    {log.status}
                  </span>
                  <span className="text-gray-500">
                    {format(new Date(log.created_at), "HH:mm:ss")}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <h4 className="font-medium text-gray-900 mb-2">Extraction Data</h4>
            {requestExtraction ? (
              <div className="text-sm">
                <p className="text-gray-600">
                  Processed at:{" "}
                  {format(
                    new Date(requestExtraction.created_at),
                    "MMM dd, HH:mm:ss"
                  )}
                </p>
                <p className="text-gray-600 mt-2">
                  Data Length: {requestExtraction.clean_data?.length || 0} chars
                </p>
                <div className="mt-2 p-2 bg-gray-50 rounded text-xs max-h-32 overflow-y-auto">
                  {requestExtraction.clean_data?.substring(0, 200)}
                  {(requestExtraction.clean_data?.length || 0) > 200 && "..."}
                </div>
              </div>
            ) : (
              <p className="text-gray-500 text-sm">
                No extraction data available
              </p>
            )}
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <h4 className="font-medium text-gray-900 mb-2">Grading Results</h4>
            {requestGrading ? (
              (() => {
                const parsedResult = parseGradingResult(
                  requestGrading.output || ""
                );

                return (
                  <div className="text-sm space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-gray-600">Model:</span>
                        <span className="font-medium ml-2 text-blue-600">
                          {requestGrading.model}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-600">Processed at:</span>
                        <span className="font-medium ml-2">
                          {format(
                            new Date(requestGrading.created_at),
                            "MMM dd, HH:mm:ss"
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-600">Format:</span>
                        <span
                          className={`font-medium ml-2 px-2 py-1 rounded text-xs ${
                            parsedResult
                              ? "bg-green-100 text-green-800"
                              : "bg-gray-100 text-gray-800"
                          }`}
                        >
                          {parsedResult ? "Structured" : "Text"}
                        </span>
                      </div>
                    </div>

                    {parsedResult ? (
                      <div className="space-y-4">
                        {/* Status Summary */}
                        <div className="bg-white border-2 border-gray-100 rounded-xl p-5 shadow-sm">
                          <div className="flex items-center justify-center">
                            <div className="flex items-center space-x-12">
                              <div className="text-center">
                                <div className="flex items-center justify-center mb-2">
                                  <div
                                    className={`w-3 h-3 rounded-full ${
                                      parsedResult.eligibility_grade ===
                                      "Accept"
                                        ? "bg-green-500"
                                        : parsedResult.eligibility_grade ===
                                          "Decline"
                                        ? "bg-red-500"
                                        : "bg-yellow-500"
                                    }`}
                                  />
                                </div>
                                <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">
                                  Eligibility
                                </div>
                                <div
                                  className={`text-lg font-bold ${
                                    parsedResult.eligibility_grade === "Accept"
                                      ? "text-green-600"
                                      : parsedResult.eligibility_grade ===
                                        "Decline"
                                      ? "text-red-600"
                                      : "text-yellow-600"
                                  }`}
                                >
                                  {parsedResult.eligibility_grade}
                                </div>
                              </div>

                              <div className="w-px h-10 bg-gray-200"></div>

                              <div className="text-center">
                                <div className="flex items-center justify-center mb-2">
                                  <div
                                    className={`w-3 h-3 rounded-full ${
                                      parsedResult.priority_grade &&
                                      parsedResult.priority_grade.includes("P1")
                                        ? "bg-red-500"
                                        : parsedResult.priority_grade &&
                                          parsedResult.priority_grade.includes(
                                            "P2"
                                          )
                                        ? "bg-yellow-500"
                                        : "bg-green-500"
                                    }`}
                                  />
                                </div>
                                <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">
                                  Priority
                                </div>
                                <div
                                  className={`text-lg font-bold ${
                                    parsedResult.priority_grade &&
                                    parsedResult.priority_grade.includes("P1")
                                      ? "text-red-600"
                                      : parsedResult.priority_grade &&
                                        parsedResult.priority_grade.includes(
                                          "P2"
                                        )
                                      ? "text-yellow-600"
                                      : "text-green-600"
                                  }`}
                                >
                                  {parsedResult.priority_grade}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="p-3 bg-gray-50 rounded">
                          <div className="flex items-center space-x-2 mb-2">
                            <Brain className="w-3 h-3 text-blue-600" />
                            <span className="font-medium text-gray-900">
                              Clinical Reasoning
                            </span>
                          </div>
                          <div className="text-sm text-gray-700 max-h-32 overflow-y-auto">
                            {parsedResult.reasoning}
                          </div>
                        </div>

                        {parsedResult.criteria_analysis && (
                          <div className="p-3 bg-blue-50 rounded">
                            <div className="flex items-center space-x-2 mb-2">
                              <Database className="w-3 h-3 text-blue-600" />
                              <span className="font-medium text-blue-900">
                                Criteria Analysis
                              </span>
                            </div>
                            <div className="text-sm text-blue-800 max-h-24 overflow-y-auto">
                              {typeof parsedResult.criteria_analysis ===
                              "object"
                                ? JSON.stringify(
                                    parsedResult.criteria_analysis,
                                    null,
                                    2
                                  )
                                : parsedResult.criteria_analysis}
                            </div>
                          </div>
                        )}

                        {parsedResult.missing_information && (
                          <div className="p-3 bg-yellow-50 border border-yellow-200 rounded">
                            <div className="flex items-center space-x-2 mb-2">
                              <AlertCircle className="w-3 h-3 text-yellow-600" />
                              <span className="font-medium text-yellow-800">
                                Missing Information
                              </span>
                            </div>
                            <div className="text-sm text-yellow-700 max-h-24 overflow-y-auto">
                              {typeof parsedResult.missing_information ===
                              "object"
                                ? JSON.stringify(
                                    parsedResult.missing_information,
                                    null,
                                    2
                                  )
                                : parsedResult.missing_information}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-3 bg-gray-50 border border-gray-200 rounded">
                        <div className="flex items-center space-x-2 mb-2">
                          <FileText className="w-3 h-3 text-gray-600" />
                          <span className="font-medium text-gray-800">
                            Raw Analysis
                          </span>
                        </div>
                        <div className="text-sm text-gray-700 max-h-40 overflow-y-auto">
                          {requestGrading.output?.substring(0, 600)}
                          {(requestGrading.output?.length || 0) > 600 && "..."}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
              <p className="text-gray-500 text-sm">No grading data available</p>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <Database className="w-8 h-8 text-blue-600" />
              <h1 className="text-2xl font-bold text-gray-900">
                Referral Admin Portal
              </h1>
            </div>
            <div className="flex items-center space-x-4">
              <button
                onClick={fetchData}
                className="flex items-center space-x-2 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                disabled={loading}
              >
                <RefreshCw
                  className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <Users className="w-4 h-4" />
                <span>{user?.email}</span>
              </div>
              <button
                onClick={signOut}
                className="flex items-center space-x-2 px-3 py-2 text-sm bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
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
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex">
              {[
                { id: "grading", name: "Grading Logs", icon: Brain, hidden: false },
                { id: "graded", name: "Graded Referrals", icon: Check, hidden: false },
                { id: "manual", name: "Manual Referrals", icon: Wrench, hidden: false },
                { id: "requests", name: "Requests", icon: FileText, hidden: false },
                { id: "metrics", name: "Performance Metrics", icon: BarChart, hidden: false },
                { id: "overview", name: "Overview", icon: Activity, hidden: true },
                { id: "extraction", name: "Extraction Logs", icon: Database, hidden: true },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                const baseClasses = "flex items-center space-x-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors";
                const stateClasses = isActive
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300";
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
              <div className="flex justify-center items-center py-12">
                <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
              </div>
            ) : (
              <>
                {activeTab === "overview" && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">
                      Recent Activity
                    </h2>
                    <div className="space-y-4">
                      {microserviceLogs.slice(0, 10).map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
                        >
                          <div className="flex items-center space-x-3">
                            {getStatusIcon(log.status)}
                            <span className="font-medium">
                              {log.microservice}
                            </span>
                            <span
                              className={`px-2 py-1 rounded-full text-xs ${getStatusColor(
                                log.status
                              )}`}
                            >
                              {log.status}
                            </span>
                          </div>
                          <div className="text-sm text-gray-500">
                            Request: {log.request_id} •{" "}
                            {format(
                              new Date(log.created_at),
                              "MMM dd, HH:mm:ss"
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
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
                      <div className="space-y-2">
                        {requests.map((request) => (
                          <div
                            key={request.id}
                            className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 cursor-pointer transition-colors"
                            onClick={() => setSelectedRequestId(request.id)}
                          >
                            <div>
                              <span className="font-medium">
                                Request {request.id}
                              </span>
                            </div>
                            <div className="text-sm text-gray-500">
                              {format(
                                new Date(request.created_at),
                                "MMM dd, yyyy HH:mm:ss"
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "extraction" && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">
                      Extraction Logs
                    </h2>
                    <div className="space-y-4">
                      {extractionLogs.map((log) => (
                        <div key={log.id} className="p-4 bg-gray-50 rounded-lg">
                          <div className="flex justify-between items-center mb-2">
                            <span className="font-medium">
                              Request {log.request_id}
                            </span>
                            <span className="text-sm text-gray-500">
                              {format(
                                new Date(log.created_at),
                                "MMM dd, yyyy HH:mm:ss"
                              )}
                            </span>
                          </div>
                          <div className="text-sm text-gray-600">
                            Data length: {log.clean_data?.length || 0}{" "}
                            characters
                          </div>
                          <div className="mt-2 p-2 bg-white rounded text-xs max-h-32 overflow-y-auto border">
                            {log.clean_data?.substring(0, 500)}
                            {(log.clean_data?.length || 0) > 500 && "..."}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === "grading" && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">
                      Grading Logs
                    </h2>
                    <div className="space-y-4">
                      <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-4">
                        <div className="flex flex-col sm:flex-row gap-3">
                          <div className="flex-1">
                            <label
                              htmlFor="grading-search"
                              className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
                            >
                              Search logs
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

                      {filteredGradingLogs.length === 0 ? (
                        <div className="p-4 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-sm text-gray-500">
                          No grading logs match the current filters.
                        </div>
                      ) : (
                        filteredGradingLogs.map(({ log, parsed: parsedResult }) => (
                          <div
                            key={log.id}
                            className="p-4 bg-gray-50 rounded-lg"
                          >
                            <div className="flex justify-between items-center mb-3">
                              <span className="font-medium">
                                Request {log.request_id}
                              </span>
                              <span className="text-sm text-gray-500">
                                {format(
                                  new Date(log.created_at),
                                  "MMM dd, yyyy HH:mm:ss"
                                )}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm mb-3">
                              <div>
                                <span className="text-gray-600">Model:</span>
                                <span className="font-medium ml-2 text-blue-600">
                                  {log.model}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-600">Ruleset:</span>
                                <span className="font-medium ml-2 text-purple-600">
                                  {log.ruleset || "Default"}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-600">Source:</span>
                                <span
                                  className={`font-medium ml-2 px-2 py-1 rounded text-xs ${
                                    log.model && log.model.includes("gemini")
                                      ? "bg-blue-100 text-blue-800"
                                      : "bg-green-100 text-green-800"
                                  }`}
                                >
                                  {log.model && log.model.includes("gemini")
                                    ? "Cloud LLM"
                                    : "Local LLM"}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-600">Format:</span>
                                <span
                                  className={`font-medium ml-2 px-2 py-1 rounded text-xs ${
                                    parsedResult
                                      ? "bg-green-100 text-green-800"
                                      : "bg-gray-100 text-gray-800"
                                  }`}
                                >
                                  {parsedResult ? "Structured" : "Text"}
                                </span>
                              </div>
                            </div>

                            {parsedResult ? (
                              <div className="space-y-4">
                                {/* Status Summary */}
                                <div className="bg-white border-2 border-gray-100 rounded-xl p-6 shadow-sm">
                                  <div className="flex items-center justify-center">
                                    <div className="flex items-center space-x-12">
                                      <div className="text-center">
                                        <div className="flex items-center justify-center mb-2">
                                          <div
                                            className={`w-3 h-3 rounded-full ${
                                              parsedResult.eligibility_grade ===
                                              "Accept"
                                                ? "bg-green-500"
                                                : parsedResult.eligibility_grade ===
                                                  "Decline"
                                                ? "bg-red-500"
                                                : "bg-yellow-500"
                                            }`}
                                          />
                                        </div>
                                        <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">
                                          Eligibility
                                        </div>
                                        <div
                                          className={`text-xl font-bold ${
                                            parsedResult.eligibility_grade ===
                                            "Accept"
                                              ? "text-green-600"
                                              : parsedResult.eligibility_grade ===
                                                "Decline"
                                              ? "text-red-600"
                                              : "text-yellow-600"
                                          }`}
                                        >
                                          {parsedResult.eligibility_grade}
                                        </div>
                                      </div>

                                      <div className="w-px h-12 bg-gray-200"></div>

                                      <div className="text-center">
                                        <div className="flex items-center justify-center mb-2">
                                          <div
                                            className={`w-3 h-3 rounded-full ${
                                              parsedResult.priority_grade &&
                                              parsedResult.priority_grade.includes(
                                                "P1"
                                              )
                                                ? "bg-red-500"
                                                : parsedResult.priority_grade &&
                                                  parsedResult.priority_grade.includes(
                                                    "P2"
                                                  )
                                                ? "bg-yellow-500"
                                                : "bg-green-500"
                                            }`}
                                          />
                                        </div>
                                        <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">
                                          Priority
                                        </div>
                                        <div
                                          className={`text-xl font-bold ${
                                            parsedResult.priority_grade &&
                                            parsedResult.priority_grade.includes(
                                              "P1"
                                            )
                                              ? "text-red-600"
                                              : parsedResult.priority_grade &&
                                                parsedResult.priority_grade.includes(
                                                  "P2"
                                                )
                                              ? "text-yellow-600"
                                              : "text-green-600"
                                          }`}
                                        >
                                          {parsedResult.priority_grade}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Clinical Reasoning */}
                                <div className="p-4 bg-white border-l-4 border-blue-200">
                                  <div className="flex items-center space-x-2 mb-3">
                                    <Brain className="w-4 h-4 text-blue-600" />
                                    <span className="font-medium text-gray-900">
                                      Clinical Reasoning
                                    </span>
                                  </div>
                                  <div className="text-sm text-gray-700 leading-relaxed max-h-40 overflow-y-auto">
                                    {parsedResult.reasoning}
                                  </div>
                                </div>

                                {/* Additional Information */}
                                {(parsedResult.criteria_analysis ||
                                  parsedResult.missing_information) && (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {parsedResult.criteria_analysis && (
                                      <div className="p-3 bg-gray-50 rounded-lg">
                                        <div className="flex items-center space-x-2 mb-2">
                                          <Database className="w-3 h-3 text-gray-600" />
                                          <span className="text-sm font-medium text-gray-700">
                                            Criteria Analysis
                                          </span>
                                        </div>
                                        <div className="text-xs text-gray-600 max-h-20 overflow-y-auto">
                                          {typeof parsedResult.criteria_analysis ===
                                          "object"
                                            ? JSON.stringify(
                                                parsedResult.criteria_analysis,
                                                null,
                                                2
                                              )
                                            : parsedResult.criteria_analysis}
                                        </div>
                                      </div>
                                    )}

                                    {parsedResult.missing_information && (
                                      <div className="p-3 bg-amber-50 rounded-lg">
                                        <div className="flex items-center space-x-2 mb-2">
                                          <AlertCircle className="w-3 h-3 text-amber-600" />
                                          <span className="text-sm font-medium text-amber-800">
                                            Missing Information
                                          </span>
                                        </div>
                                        <div className="text-xs text-amber-700 max-h-20 overflow-y-auto">
                                          {typeof parsedResult.missing_information ===
                                          "object"
                                            ? JSON.stringify(
                                                parsedResult.missing_information,
                                                null,
                                                2
                                              )
                                            : parsedResult.missing_information}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="p-3 bg-gray-50 border border-gray-200 rounded">
                                <div className="flex items-center space-x-2 mb-2">
                                  <FileText className="w-4 h-4 text-gray-600" />
                                  <span className="font-medium text-gray-800">
                                    Raw Analysis
                                  </span>
                                </div>
                                <div className="text-sm text-gray-700 max-h-40 overflow-y-auto">
                                  {log.output?.substring(0, 600)}
                                  {(log.output?.length || 0) > 600 && "..."}
                                </div>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
