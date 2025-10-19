import React from 'react';
import { format } from 'date-fns';
import {
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileText,
  Brain,
  Database,
} from 'lucide-react';
import type {
  Request,
  MicroserviceLog,
  ExtractionLog,
  GradingLog,
} from '../../types/dashboard.types';
import {
  PANEL_LAYOUT_CLASS,
  getStatusColor,
  parseGradingResult,
} from '../../utils/dashboard.utils';

interface RequestDetailsProps {
  requestId: string;
  requests: Request[];
  microserviceLogs: MicroserviceLog[];
  extractionLogs: ExtractionLog[];
  gradingLogs: GradingLog[];
}

/**
 * Detailed view component for a single request showing microservice timeline,
 * extraction data, and grading results with visual status indicators.
 */
const RequestDetails: React.FC<RequestDetailsProps> = ({
  requestId,
  requests,
  microserviceLogs,
  extractionLogs,
  gradingLogs,
}) => {
  // Filter logs for the current request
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

  // Sort logs chronologically by creation time
  const sortedLogs = [...requestLogs].sort((a, b) => {
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return timeA - timeB;
  });

  // Determine first and last events for timeline display
  const firstEvent = sortedLogs[0];
  const lastEvent = sortedLogs[sortedLogs.length - 1];
  const currentStatus = lastEvent?.status;

  // Format date/time or return placeholder if null
  const formatDateTime = (value?: string | null) =>
    value ? format(new Date(value), "MMM dd, yyyy HH:mm:ss") : "—";

  // Return color class for status dot indicator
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

  // Return appropriate icon component for status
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

  // Wrap status icon in styled span
  const renderStatusIcon = (status: string) => {
    const icon = getStatusIcon(status);
    return <span className="text-slate-500">{icon}</span>;
  };

  // Return style classes for eligibility badges (Accept/Decline/Manual Review)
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

  // Return style classes for priority badges (P1/P2/P3)
  const getPriorityStyles = (grade?: string) => {
    if (!grade) {
      return {
        border: "border-slate-200",
        bg: "bg-slate-50/80",
        text: "text-slate-600",
        dot: "bg-slate-400",
      };
    }

    // P1 - Urgent (red)
    if (grade.toUpperCase().includes("P1")) {
      return {
        border: "border-red-200",
        bg: "bg-red-50/80",
        text: "text-red-600",
        dot: "bg-red-500",
      };
    }

    // P2 - Semi-urgent (amber)
    if (grade.toUpperCase().includes("P2")) {
      return {
        border: "border-amber-200",
        bg: "bg-amber-50",
        text: "text-amber-600",
        dot: "bg-amber-500",
      };
    }

    // P3 - Routine (green)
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
      {/* Header with request ID and current status badge */}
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

      {/* Summary statistics: Created, Last update, Events count, Model */}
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
        {/* Left panel: Microservice timeline */}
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
              {/* Empty state for timeline */}
              {sortedLogs.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-sm text-slate-500">
                  No microservice events recorded for this request yet.
                </div>
              ) : (
                // Vertical timeline with status indicators
                <ol className="relative ml-2 h-full overflow-y-auto border-l border-slate-200 pl-4 pr-1">
                  {sortedLogs.map((log) => (
                    <li key={log.id} className="relative pb-4 last:pb-0">
                      {/* Status dot on timeline */}
                      <span
                        className={`absolute -left-3 top-2 h-2.5 w-2.5 rounded-full ${statusDotClass(
                          log.status
                        )}`}
                      />
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                          {/* Status icon */}
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-50 text-slate-500">
                            {renderStatusIcon(log.status)}
                          </div>
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-slate-900">
                              {log.microservice}
                            </p>
                            {/* Status badge */}
                            <span
                              className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium ${getStatusColor(
                                log.status
                              )}`}
                            >
                              {log.status}
                            </span>
                          </div>
                        </div>
                        {/* Event timestamp */}
                        <span className="text-xs text-slate-500">
                          {log.created_at ? format(new Date(log.created_at), "MMM dd, HH:mm:ss") : "—"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>

        {/* Right panel: Extraction data */}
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
                {/* Extraction metadata */}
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
                {/* Extracted text content in monospace font */}
                <div className="max-h-96 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/80 p-4 text-xs font-mono leading-relaxed text-slate-700 whitespace-pre-wrap">
                  {requestExtraction.clean_data?.trim() || "No extracted content"}
                </div>
              </div>
            ) : (
              // Empty state for extraction data
              <div className="mt-4 flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-sm text-slate-500">
                No extraction data available for this request.
              </div>
            )}
          </div>
        </div>

        {/* Full-width panel: Grading results */}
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
                // Parse grading output (structured JSON or raw text)
                const parsedResult = parseGradingResult(
                  requestGrading.output || ""
                );

                // Show raw output if parsing fails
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

                // Get styling for eligibility and priority badges
                const eligibilityStyles = getEligibilityStyles(
                  parsedResult.eligibility_grade
                );
                const priorityStyles = getPriorityStyles(
                  parsedResult.priority_grade
                );

                return (
                  <div className="mt-4 space-y-5 text-sm text-slate-600">
                    {/* Model and format metadata */}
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

                    {/* Eligibility and Priority cards with color coding */}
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

                    {/* Clinical reasoning from AI */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
                      <div className="mb-2 flex items-center gap-2 font-medium text-slate-900">
                        <Brain className="h-4 w-4 text-blue-600" />
                        Clinical reasoning
                      </div>
                      <div className="max-h-48 overflow-y-auto text-sm text-slate-700">
                        {parsedResult.reasoning}
                      </div>
                    </div>

                    {/* Optional: Criteria analysis section */}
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

                    {/* Optional: Missing information section */}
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
              // Empty state for grading results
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

export default RequestDetails;