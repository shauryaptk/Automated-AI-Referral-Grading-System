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
} from "../../utils/dashboard.utils";
import { PDFViewer } from "../viewers/PDFViewer";
import ReferralEditForm from "./ReferralEditForm";
import ReferralChangeHistory from "./ReferralChangeHistory";
import { ReferralChangeService } from "../../services/referralChangeService";
import { useAuth } from "../../hooks/useAuth";
import { ConfirmationModal } from "../ui";

interface ReferralDetailsModalProps {
  referral: ProcessedGradingLog | null;
  onClose: () => void;
  onReferralUpdate?: () => void; // Callback when referral is updated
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
  const [originalData, setOriginalData] = useState<
    | {
        eligibility_grade?: string;
        priority_grade?: string;
        reasoning?: string;
        description?: string;
      }
    | undefined
  >();
  const handleSave = async (formData: EditFormData) => {
    if (!referral || !user?.email) {
      throw new Error("Missing referral data or user information");
    }

    setIsSubmitting(true);
    try {
      await ReferralChangeService.saveReferralEdit(
        parseInt(referral.log.id),
        referral,
        formData,
        user.email,
        formData.change_reason
      );

      // Notify parent component to refresh data FIRST
      if (onReferralUpdate) {
        await onReferralUpdate();
      }

      // Show success modal
      setShowSuccessModal(false);

      // Switch back to details tab after successful save and data refresh
      setActiveTab("details");
    } catch (error) {
      console.error("Failed to save changes:", error);
      throw error;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevert = async () => {
    try {
      // Refresh the data after revert
      if (onReferralUpdate) {
        await onReferralUpdate();
      }

      // Switch to details tab to show updated data
      setActiveTab("details");
    } catch (error) {
      console.error("Failed to refresh data after revert:", error);
    }
  };

  useEffect(() => {
    if (!referral) {
      return;
    }

    // Reset tab to details when modal opens
    setActiveTab("details");

    // Capture original data for revert functionality
    if (referral.parsed) {
      setOriginalData({
        eligibility_grade: referral.parsed.eligibility_grade,
        priority_grade: referral.parsed.priority_grade,
        reasoning: referral.parsed.reasoning,
        description: referral.parsed.description,
      });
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

  const tabs = [
    { id: "details" as const, label: "Details", icon: Eye },
    { id: "edit" as const, label: "Edit", icon: Edit3 },
    { id: "history" as const, label: "History", icon: History },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-gray-900/60" onClick={onClose} />
      <div
        className="absolute inset-0 bg-gray-900/60"
        onClick={onClose}
      />
      <div className="relative z-10 w-full bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col" style={{height: '85vh', maxHeight: '85vh'}}>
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
              Referral {referral.log.request_id || "—"}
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
              {referral.log.created_at
                ? format(
                    new Date(referral.log.created_at),
                    "MMM dd, yyyy HH:mm"
                  )
                : "—"}
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200 flex-shrink-0">
          <nav className="flex space-x-8 px-6" aria-label="Tabs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 transition-colors ${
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
          {activeTab === "details" && (
            <div className="h-full grid grid-cols-2 divide-x divide-gray-200">
              {/* Grading Results Panel */}
              <div
                className="px-6 py-6 space-y-6 overflow-y-scroll"
                style={{ height: "calc(85vh - 140px)" }}
              >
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
                      {referral.log.model &&
                      (referral.log.model.includes("gpt") ||
                        referral.log.model.includes("openai"))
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

                    {referral.parsed.description && (
                      <div className="bg-white border border-gray-200 rounded-lg p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <FileText className="w-4 h-4 text-blue-600" />
                          <p className="text-sm font-semibold text-gray-900">
                            Description
                          </p>
                        </div>
                        <p className="text-sm leading-relaxed text-gray-700 whitespace-pre-line">
                          {referral.parsed.description}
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
                              {typeof referral.parsed.criteria_analysis ===
                              "object"
                                ? JSON.stringify(
                                    referral.parsed.criteria_analysis,
                                    null,
                                    2
                                  )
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
                              {typeof referral.parsed.missing_information ===
                              "object"
                                ? JSON.stringify(
                                    referral.parsed.missing_information,
                                    null,
                                    2
                                  )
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
                  requestId={referral.log.request_id || ""}
                  onClose={() => {}}
                />
              </div>
            </div>
          )}

          {activeTab === "edit" && (
            <div className="h-full grid grid-cols-2 divide-x divide-gray-200">
              {/* Edit Form Panel */}
              <div
                className="overflow-y-scroll"
                style={{ height: "calc(85vh - 140px)" }}
              >
                <ReferralEditForm
                  referral={referral}
                  onSave={handleSave}
                  onCancel={() => setActiveTab("details")}
                  isSubmitting={isSubmitting}
                />
              </div>

              {/* PDF Viewer Panel */}
              <div className="h-full">
                <PDFViewer
                  requestId={referral.log.request_id || ""}
                  onClose={() => {}}
                />
              </div>
            </div>
          )}

          {activeTab === "history" && (
            <div className="h-full grid grid-cols-2 divide-x divide-gray-200">
              {/* History Panel */}
              <div
                className="overflow-y-scroll px-6 py-6"
                style={{ height: "calc(85vh - 140px)" }}
              >
                <ReferralChangeHistory
                  referralId={parseInt(referral.log.id)}
                  onRevert={handleRevert}
                  originalData={originalData}
                />
              </div>

              {/* PDF Viewer Panel */}
              <div className="h-full">
                <PDFViewer
                  requestId={referral.log.request_id || ""}
                  onClose={() => {}}
                />
              </div>
            </div>
          )}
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
