import React, { useState, useEffect } from 'react';
import { X, CheckCircle, XCircle, Brain } from 'lucide-react';
import type { ProcessedGradingLog } from '../../types/dashboard.types';
import { PDFViewer } from '../viewers/PDFViewer';

interface ReferralEditModalProps {
  referral: ProcessedGradingLog | null;
  onClose: () => void;
  onSave: (eligibility: string, priority: string, reasoning: string) => Promise<void>;
}

/**
 * Modal for manual review and editing of referral decisions.
 * Provides side-by-side PDF viewing with eligibility/priority editing form.
 */
const ReferralEditModal: React.FC<ReferralEditModalProps> = ({
  referral,
  onClose,
  onSave,
}) => {
  // Form state for eligibility decision, priority level, and clinician reasoning
  const [eligibility, setEligibility] = useState("");
  const [priority, setPriority] = useState("");
  const [reasoning, setReasoning] = useState("");

  // Initialize form with referral data, converting Manual Review to Accept and Other to P3
  useEffect(() => {
    if (referral) {
      setEligibility(referral.normalizedEligibility === "Manual Review" ? "Accept" : referral.normalizedEligibility);
      setPriority(referral.normalizedPriority === "Other" ? "P3" : referral.normalizedPriority);
      setReasoning("");
    }
  }, [referral]);

  // Set up keyboard shortcut to close modal on Escape key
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

  // Save decision if all required fields are filled
  const handleSave = async () => {
    if (!eligibility || !priority || !reasoning.trim()) {
      return;
    }

    await onSave(eligibility, priority, reasoning);
    onClose();
  };

  // Don't render if no referral data
  if (!referral) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      {/* Backdrop overlay */}
      <div
        className="absolute inset-0 bg-gray-900/60"
        onClick={onClose}
      />
      {/* Modal container with 85% viewport height */}
      <div className="relative z-10 w-full bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col" style={{height: '85vh', maxHeight: '85vh'}}>
        {/* Header section with blue background */}
        <div className="relative px-6 py-4 border-b border-gray-200 bg-blue-50 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-6 top-4 rounded-full p-2 text-gray-500 hover:text-gray-700 hover:bg-white/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="sr-only">Close editor</span>
            <X className="w-5 h-5" />
          </button>
          {/* Header content with referral ID */}
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
              Referral {referral?.log.request_id || "—"}
            </p>
            <h3 className="text-lg font-semibold text-gray-900 mt-1">
              Manual Review Editor
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              Make your decision and provide clinical reasoning
            </p>
          </div>
        </div>

        {/* Main content area with two-column layout */}
        <div className="flex-1 overflow-hidden" style={{height: 'calc(85vh - 180px)'}}>
          <div className="h-full grid grid-cols-2 divide-x divide-gray-200">
            {/* Left panel: Edit form */}
            <div className="px-6 py-6 space-y-6 overflow-y-scroll" style={{height: 'calc(85vh - 180px)'}}>
          {/* Eligibility Selection - Accept/Decline buttons */}
          <div>
            <label htmlFor="edit-eligibility" className="block text-sm font-semibold text-gray-900 mb-2">
              Eligibility Decision *
            </label>
            <div className="grid grid-cols-2 gap-3">
              {/* Accept button - resets priority from N/A if selected */}
              <button
                type="button"
                onClick={() => {
                  setEligibility("Accept");
                  if (priority === "N/A") {
                    setPriority("P3");
                  }
                }}
                className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 font-medium transition-all ${
                  eligibility === "Accept"
                    ? "border-green-500 bg-green-50 text-green-700"
                    : "border-gray-200 bg-white text-gray-700 hover:border-green-300"
                }`}
              >
                <CheckCircle className="w-5 h-5" />
                Accept
              </button>
              {/* Decline button - automatically sets priority to N/A */}
              <button
                type="button"
                onClick={() => {
                  setEligibility("Decline");
                  setPriority("N/A");
                }}
                className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 font-medium transition-all ${
                  eligibility === "Decline"
                    ? "border-red-500 bg-red-50 text-red-700"
                    : "border-gray-200 bg-white text-gray-700 hover:border-red-300"
                }`}
              >
                <XCircle className="w-5 h-5" />
                Decline
              </button>
            </div>
          </div>

          {/* Priority Selection - Disabled when Decline is selected */}
          <div>
            <label htmlFor="edit-priority" className="block text-sm font-semibold text-gray-900 mb-2">
              Priority Level *
            </label>
            <select
              id="edit-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              disabled={eligibility === "Decline"}
              className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-sm font-medium bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
            >
              <option value="P1">P1 - Urgent</option>
              <option value="P2">P2 - Semi-urgent</option>
              <option value="P3">P3 - Routine</option>
              <option value="N/A">N/A</option>
            </select>
            {/* Show helper text when priority is auto-set to N/A */}
            {eligibility === "Decline" && (
              <p className="mt-2 text-xs text-gray-500">
                Priority is automatically set to N/A for declined referrals
              </p>
            )}
          </div>

          {/* Reasoning Textarea - Required field */}
          <div>
            <label htmlFor="edit-reasoning" className="block text-sm font-semibold text-gray-900 mb-2">
              Clinician Reasoning *
            </label>
            <textarea
              id="edit-reasoning"
              value={reasoning}
              onChange={(e) => setReasoning(e.target.value)}
              placeholder="Provide detailed clinical reasoning for your decision..."
              rows={8}
              className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none"
            />
            <p className="mt-2 text-xs text-gray-500">
              {reasoning.length} characters
            </p>
          </div>

          {/* Original AI Reasoning - Show for reference */}
          {referral?.parsed?.reasoning && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <Brain className="w-4 h-4 text-gray-600" />
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">
                  Original AI Reasoning (for reference)
                </p>
              </div>
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line max-h-32 overflow-y-auto">
                {referral?.parsed?.reasoning}
              </p>
            </div>
          )}
            </div>
            
            {/* Right panel: Persistent PDF viewer */}
            <div className="h-full">
              <PDFViewer
                requestId={referral?.log.request_id || ''}
                onClose={() => {}}
              />
            </div>
          </div>
        </div>

        {/* Action Buttons - Cancel and Save */}
        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-end gap-3 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-500"
          >
            Cancel
          </button>
          {/* Save button - disabled if any required field is empty */}
          <button
            type="button"
            onClick={handleSave}
            disabled={!eligibility || !priority || !reasoning.trim()}
            className="px-4 py-2 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Save Decision
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReferralEditModal;