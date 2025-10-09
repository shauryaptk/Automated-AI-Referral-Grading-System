import React, { useEffect } from 'react';
import { format } from 'date-fns';
import { X, Brain, FileText } from 'lucide-react';
import type { ProcessedGradingLog } from '../../types/dashboard.types';
import { getEligibilityBadgeClasses, getPriorityBadgeClasses } from '../../utils/dashboard.utils';
import { PDFViewer } from '../viewers/PDFViewer';

interface ReferralDetailsModalProps {
  referral: ProcessedGradingLog | null;
  onClose: () => void;
}

const ReferralDetailsModal: React.FC<ReferralDetailsModalProps> = ({
  referral,
  onClose,
}) => {
  useEffect(() => {
    if (!referral) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [referral, onClose]);

  if (!referral) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div
        className="absolute inset-0 bg-gray-900/60"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-7xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="relative px-6 py-4 border-b border-gray-200">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-6 top-4 rounded-full p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="sr-only">Close details</span>
            <X className="w-5 h-5" />
          </button>
          <div className="text-center pr-12">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
              Referral {referral.log.request_id || "—"}
            </p>
            <h3 className="text-lg font-semibold text-gray-900 mt-1">
              Grading overview
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              Processed {referral.log.created_at ? format(new Date(referral.log.created_at), "MMM dd, yyyy HH:mm") : "—"}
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
                    {referral.log.model || "—"}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Ruleset
                  </p>
                  <p className="mt-2 font-medium text-gray-900">
                    {referral.log.ruleset || "Default"}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Source
                  </p>
                  <p className="mt-2 font-medium text-gray-900">
                    {referral.log.model && referral.log.model.includes("gemini")
                      ? "Cloud LLM"
                      : "Local LLM"}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Format detected
                  </p>
                  <p className="mt-2 font-medium text-gray-900">
                    {referral.parsed ? "Structured" : "Unstructured"}
                  </p>
                </div>
              </div>

              {referral.parsed ? (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Eligibility decision
                      </p>
                      <span
                        className={`mt-3 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-sm font-semibold ${getEligibilityBadgeClasses(
                          referral.normalizedEligibility
                        )}`}
                      >
                        {referral.parsed.eligibility_grade ||
                          referral.normalizedEligibility}
                      </span>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Priority grading
                      </p>
                      <span
                        className={`mt-3 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-sm font-semibold ${getPriorityBadgeClasses(
                          referral.normalizedPriority
                        )}`}
                      >
                        {referral.parsed.priority_grade ||
                          referral.normalizedPriority}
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
                      {referral.parsed.reasoning}
                    </p>
                  </div>

                  {(referral.parsed.criteria_analysis ||
                    referral.parsed.missing_information) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {referral.parsed.criteria_analysis && (
                        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                          <p className="text-sm font-semibold text-gray-900 mb-2">
                            Criteria analysis
                          </p>
                          <pre className="text-xs text-gray-700 whitespace-pre-wrap max-h-48 overflow-y-auto">
                            {typeof referral.parsed.criteria_analysis === "object"
                              ? JSON.stringify(referral.parsed.criteria_analysis, null, 2)
                              : referral.parsed.criteria_analysis}
                          </pre>
                        </div>
                      )}

                      {referral.parsed.missing_information && (
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                          <p className="text-sm font-semibold text-amber-900 mb-2">
                            Missing information
                          </p>
                          <pre className="text-xs text-amber-800 whitespace-pre-wrap max-h-48 overflow-y-auto">
                            {typeof referral.parsed.missing_information === "object"
                              ? JSON.stringify(referral.parsed.missing_information, null, 2)
                              : referral.parsed.missing_information}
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
                    {referral.log.output || "No output provided"}
                  </pre>
                </div>
              )}
            </div>

            {/* PDF Viewer Panel */}
            <div className="h-full">
              <PDFViewer
                requestId={referral.log.request_id || ''}
                onClose={() => {}}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReferralDetailsModal;