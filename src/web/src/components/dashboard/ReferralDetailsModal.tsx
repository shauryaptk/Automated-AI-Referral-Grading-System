import React, { useEffect, useState } from "react";
import { format } from "date-fns";
import { X, Brain, FileText, Edit3, History, Eye } from "lucide-react";
import type {
  ProcessedGradingLog,
  EditFormData,
} from "../../types/dashboard.types";
import {
  getEligibilityBadgeClasses,
  getPriorityBadgeClasses,
  normalizeEligibility,
  normalizePriority,
  parseGradingResult,
} from "../../utils/dashboard.utils";
import { getDatabase } from "../../database";
import { PDFViewer } from "../viewers/PDFViewer";
import ReferralEditForm from "./ReferralEditForm";
import ReferralChangeHistory from "./ReferralChangeHistory";
import { ReferralChangeService } from "../../services/referralChangeService";
import { useAuth } from "../../hooks/useAuth";
import { ConfirmationModal } from "../ui";

interface ReferralDetailsModalProps {
  referral: ProcessedGradingLog | null;
  onClose: () => void;
  onReferralUpdate?: (updatedReferral: ProcessedGradingLog) => void;
}

type TabType = "details" | "edit" | "history";

const ReferralDetailsModal: React.FC<ReferralDetailsModalProps> = ({
  referral,
  onClose,
  onReferralUpdate,
}) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>("details");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [localReferral, setLocalReferral] =
    useState<ProcessedGradingLog | null>(referral);
  const handleSave = async (formData: EditFormData) => {
    if (!localReferral || !user?.email) {
      throw new Error("Missing referral data or user information");
    }

    setIsSubmitting(true);
    try {
      await ReferralChangeService.saveReferralEdit(
        parseInt(localReferral.log.id),
        localReferral,
        formData,
        user.email,
        formData.change_reason
      );

      const updatedOutput = {
        eligibility_grade: formData.eligibility_grade,
        priority_grade: formData.priority_grade,
        reasoning: formData.reasoning,
        description:
          formData.description || localReferral.parsed?.description || "",
      };

      const updatedReferral: ProcessedGradingLog = {
        ...localReferral,
        log: {
          ...localReferral.log,
          output: JSON.stringify(updatedOutput),
        },
        parsed: updatedOutput,
        normalizedEligibility: normalizeEligibility(formData.eligibility_grade),
        normalizedPriority: normalizePriority(formData.priority_grade),
      };

      setLocalReferral(updatedReferral);

      if (onReferralUpdate) {
        onReferralUpdate(updatedReferral);
      }

      setActiveTab("details");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevert = async (changeId: string, isOriginal: boolean) => {
    if (!localReferral || !onReferralUpdate) {
      return;
    }

    try {
      console.log('Modal: Handling revert', { changeId, isOriginal, referralId: localReferral.log.id });
      
      // Refresh the referral data from database after revert
      const db = getDatabase();
      const updatedLog = await db.grading.getGradingLogById(
        parseInt(localReferral.log.id)
      );

      console.log('Modal: Updated log from DB:', updatedLog);

      const parsedResult = parseGradingResult(updatedLog.output || "");
      
      console.log('Modal: Parsed result:', parsedResult);

      const updatedReferral: ProcessedGradingLog = {
        log: { ...updatedLog },
        parsed: parsedResult,
        normalizedEligibility: normalizeEligibility(
          parsedResult?.eligibility_grade
        ),
        normalizedPriority: normalizePriority(parsedResult?.priority_grade),
      };

      console.log('Modal: Updated referral object:', {
        eligibility: updatedReferral.normalizedEligibility,
        priority: updatedReferral.normalizedPriority,
        parsed: updatedReferral.parsed
      });

      setLocalReferral(updatedReferral);
      onReferralUpdate(updatedReferral);
      
      // Force the details tab to refresh by switching away and back
      setActiveTab("history");
      setTimeout(() => setActiveTab("details"), 100);
      
      console.log('Modal: Revert handling completed');
      
    } catch (error) {
      console.error('Modal: Failed to refresh referral data after revert:', error);
      // Still switch to details tab even if refresh fails
      setActiveTab("details");
    }
  };

  useEffect(() => {
    setLocalReferral(referral);
    if (referral) {
      setActiveTab("details");
    }
  }, [referral]);

  useEffect(() => {
    if (!localReferral) {
      return;
    }

    setActiveTab("details");

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [localReferral, onClose]);

  if (!localReferral) {
    return null;
  }

  const tabs = [
    { id: "details" as const, label: "Details", icon: Eye },
    { id: "edit" as const, label: "Edit", icon: Edit3 },
    { id: "history" as const, label: "History", icon: History },
  ];

  const isCloudModel = (model?: string) => {
    if (!model) return false;
    const m = model.toLowerCase();
    return m.includes("gpt") || m.includes("openai") || m.includes("gemini");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-gray-900/60" onClick={onClose} />
      <div
        className="relative z-10 w-full bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ height: "85vh", maxHeight: "85vh" }}
      >
        {/* Header */}
        <div className="relative px-6 py-4 border-b border-gray-200 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-6 top-4 rounded-full p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="sr-only">Close modal</span>
            <X className="w-5 h-5" />
          </button>
          <div className="text-center pr-12">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
              Referral {localReferral.log.request_id || "—"}
            </p>
            <h3 className="text-lg font-semibold text-gray-900 mt-1">
              {activeTab === "edit"
                ? "Edit Referral"
                : activeTab === "history"
                ? "Change History"
                : "Referral Details"}
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              Processed{" "}
              {localReferral.log.created_at
                ? format(
                    new Date(localReferral.log.created_at),
                    "MMM dd, yyyy HH:mm"
                  )
                : "—"}
            </p>
          </div>
        </div>

        <div className="border-b border-gray-200 flex-shrink-0">
          <nav className="flex space-x-8 px-6" aria-label="Tabs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 transition-colours ${
                    activeTab === tab.id
                      ? "border-blue-500 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content */}
        <div
          className="flex-1 overflow-hidden"
          style={{ height: "calc(85vh - 140px)" }}
        >
          <div className="h-full grid grid-cols-2 divide-x divide-gray-200">
            {/* Tab Content Panel */}
            <div
              className="overflow-y-scroll"
              style={{ height: "calc(85vh - 140px)" }}
            >
              {activeTab === "details" && (
                <div className="px-6 py-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Model
                      </p>
                      <p className="mt-2 font-medium text-gray-900">
                        {localReferral.log.model || "—"}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Ruleset
                      </p>
                      <p className="mt-2 font-medium text-gray-900">
                        {localReferral.log.ruleset || "Default"}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Source
                      </p>
                      <p className="mt-2 font-medium text-gray-900">
                        {isCloudModel(localReferral.log.model)
                          ? "Cloud LLM"
                          : "Local LLM"}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Format detected
                      </p>
                      <p className="mt-2 font-medium text-gray-900">
                        {localReferral.parsed ? "Structured" : "Unstructured"}
                      </p>
                    </div>
                  </div>

                  {localReferral.parsed ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-white border border-gray-200 rounded-xl p-4">
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                            Eligibility decision
                          </p>
                          <span
                            className={`mt-3 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-sm font-semibold ${getEligibilityBadgeClasses(
                              localReferral.normalizedEligibility
                            )}`}
                          >
                            {localReferral.normalizedEligibility}
                          </span>
                        </div>
                        <div className="bg-white border border-gray-200 rounded-xl p-4">
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                            Priority grading
                          </p>
                          <span
                            className={`mt-3 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-sm font-semibold ${getPriorityBadgeClasses(
                              localReferral.normalizedPriority
                            )}`}
                          >
                            {localReferral.normalizedPriority}
                          </span>
                        </div>
                      </div>

                      {localReferral.parsed.description && (
                        <div className="bg-white border border-gray-200 rounded-lg p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <FileText className="w-4 h-4 text-blue-600" />
                            <p className="text-sm font-semibold text-gray-900">
                              Description
                            </p>
                          </div>
                          <p className="text-sm leading-relaxed text-gray-700 whitespace-pre-line">
                            {localReferral.parsed.description}
                          </p>
                        </div>
                      )}

                      <div className="bg-white border border-gray-200 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <Brain className="w-4 h-4 text-blue-600" />
                          <p className="text-sm font-semibold text-gray-900">
                            Clinical reasoning
                          </p>
                        </div>
                        <p className="text-sm leading-relaxed text-gray-700 whitespace-pre-line">
                          {localReferral.parsed.reasoning}
                        </p>
                      </div>

                      {(localReferral.parsed.criteria_analysis ||
                        localReferral.parsed.missing_information) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {localReferral.parsed.criteria_analysis && (
                            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                              <p className="text-sm font-semibold text-gray-900 mb-2">
                                Criteria analysis
                              </p>
                              <pre className="text-xs text-gray-700 whitespace-pre-wrap max-h-48 overflow-y-auto">
                                {typeof localReferral.parsed
                                  .criteria_analysis === "object"
                                  ? JSON.stringify(
                                      localReferral.parsed.criteria_analysis,
                                      null,
                                      2
                                    )
                                  : localReferral.parsed.criteria_analysis}
                              </pre>
                            </div>
                          )}

                          {localReferral.parsed.missing_information && (
                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                              <p className="text-sm font-semibold text-amber-900 mb-2">
                                Missing information
                              </p>
                              <pre className="text-xs text-amber-800 whitespace-pre-wrap max-h-48 overflow-y-auto">
                                {typeof localReferral.parsed
                                  .missing_information === "object"
                                  ? JSON.stringify(
                                      localReferral.parsed.missing_information,
                                      null,
                                      2
                                    )
                                  : localReferral.parsed.missing_information}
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
                        {localReferral.log.output || "No output provided"}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "edit" && (
                <ReferralEditForm
                  referral={localReferral}
                  onSave={handleSave}
                  onCancel={() => setActiveTab("details")}
                  isSubmitting={isSubmitting}
                />
              )}

              {activeTab === "history" && (
                <div className="px-6 py-6">
                  <ReferralChangeHistory
                    referralId={parseInt(localReferral.log.id)}
                    onRevert={handleRevert}
                  />
                </div>
              )}
            </div>

            {/* Persistent PDF Viewer Panel */}
            <div className="h-full">
              <PDFViewer
                requestId={localReferral.log.request_id || ""}
                onClose={() => {}}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Success Modal */}
      <ConfirmationModal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        onConfirm={() => setShowSuccessModal(false)}
        title="Changes Saved Successfully"
        message="Your changes have been saved and recorded in the change history."
        confirmText="OK"
        cancelText=""
        type="success"
      />
    </div>
  );
};

export default ReferralDetailsModal;
