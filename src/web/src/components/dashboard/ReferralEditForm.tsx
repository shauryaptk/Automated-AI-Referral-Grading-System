import React, { useState, useEffect } from 'react';
import { CheckCircle, XCircle, Brain, FileText, MessageSquare } from 'lucide-react';
import type { ProcessedGradingLog, EditFormData } from '../../types/dashboard.types';

interface ReferralEditFormProps {
  referral: ProcessedGradingLog;
  onSave: (formData: EditFormData) => Promise<void>;
  onCancel: () => void;
  isSubmitting?: boolean;
}

/**
 * Form component for editing referral eligibility, priority, and clinical reasoning.
 * Includes real-time validation and tracks changes for audit purposes.
 */
const ReferralEditForm: React.FC<ReferralEditFormProps> = ({
  referral,
  onSave,
  onCancel,
  isSubmitting = false
}) => {
  // Form data state with all editable fields
  const [formData, setFormData] = useState<EditFormData>({
    eligibility_grade: '',
    priority_grade: '',
    reasoning: '',
    description: '',
    change_reason: ''
  });

  // Track validation errors for each field
  const [errors, setErrors] = useState<Partial<Record<keyof EditFormData, string>>>({});

  // Initialize form with current referral data
  useEffect(() => {
    // Convert short priority codes to full labels (P1 → P1 - Urgent)
    const mapPriorityToFullLabel = (priority: string) => {
      switch (priority) {
        case 'P1': return 'P1 - Urgent';
        case 'P2': return 'P2 - Semi-urgent';
        case 'P3': return 'P3 - Routine';
        case 'Other': return 'P3 - Routine';
        default: return priority.includes(' - ') ? priority : 'P3 - Routine';
      }
    };
    
    // Populate form with referral data, converting Manual Review to Accept
    const initialFormData = {
      eligibility_grade: referral.normalizedEligibility === "Manual Review" ? "Accept" : referral.normalizedEligibility,
      priority_grade: mapPriorityToFullLabel(referral.parsed?.priority_grade || referral.normalizedPriority),
      reasoning: referral.parsed?.reasoning || '',
      description: referral.parsed?.description || '',
      change_reason: ''
    };
    
    setFormData(initialFormData);
    
    // Validate initial form state to display any errors immediately
    const initialErrors: Partial<Record<keyof EditFormData, string>> = {};
    
    if (!initialFormData.eligibility_grade) {
      initialErrors.eligibility_grade = 'Eligibility decision is required';
    }
    if (!initialFormData.priority_grade) {
      initialErrors.priority_grade = 'Priority level is required';
    }
    if (!initialFormData.reasoning.trim()) {
      initialErrors.reasoning = 'Reasoning is required';
    } else if (initialFormData.reasoning.trim().length < 10) {
      initialErrors.reasoning = 'Reasoning must be at least 10 characters';
    }
    if (!initialFormData.change_reason?.trim()) {
      initialErrors.change_reason = 'Please provide a reason for this change';
    }
    
    setErrors(initialErrors);
  }, [referral]);

  // Validate all form fields before submission
  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof EditFormData, string>> = {};

    if (!formData.eligibility_grade) {
      newErrors.eligibility_grade = 'Eligibility decision is required';
    }

    if (!formData.priority_grade) {
      newErrors.priority_grade = 'Priority level is required';
    }

    if (!formData.reasoning.trim()) {
      newErrors.reasoning = 'Reasoning is required';
    }

    if (formData.reasoning.trim().length < 10) {
      newErrors.reasoning = 'Reasoning must be at least 10 characters';
    }

    if (!formData.change_reason?.trim()) {
      newErrors.change_reason = 'Please provide a reason for this change';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle form submission with validation
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    await onSave(formData);
  };

  // Validate individual field in real-time as user types
  const validateField = (field: keyof EditFormData, value: string) => {
    const newErrors = { ...errors };
    
    switch (field) {
      case 'eligibility_grade':
        if (!value) {
          newErrors.eligibility_grade = 'Eligibility decision is required';
        } else {
          delete newErrors.eligibility_grade;
        }
        break;
      case 'priority_grade':
        if (!value) {
          newErrors.priority_grade = 'Priority level is required';
        } else {
          delete newErrors.priority_grade;
        }
        break;
      case 'reasoning':
        if (!value.trim()) {
          newErrors.reasoning = 'Reasoning is required';
        } else if (value.trim().length < 10) {
          newErrors.reasoning = 'Reasoning must be at least 10 characters';
        } else {
          delete newErrors.reasoning;
        }
        break;
      case 'change_reason':
        if (!value?.trim()) {
          newErrors.change_reason = 'Please provide a reason for this change';
        } else {
          delete newErrors.change_reason;
        }
        break;
      default:
        // For description and other optional fields, clear any existing errors
        delete newErrors[field];
        break;
    }
    
    setErrors(newErrors);
  };

  // Handle field changes with automatic priority adjustment rules
  const handleFieldChange = <K extends keyof EditFormData>(
    field: K,
    value: EditFormData[K]
  ) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    
    // Validate the field in real-time
    validateField(field, value as string);

    // Auto-set priority to N/A when eligibility is Decline
    if (field === 'eligibility_grade' && value === 'Decline') {
      setFormData(prev => ({ ...prev, priority_grade: 'N/A' }));
      validateField('priority_grade', 'N/A');
    }

    // Reset priority from N/A when eligibility changes from Decline
    if (field === 'eligibility_grade' && value !== 'Decline' && formData.priority_grade === 'N/A') {
      setFormData(prev => ({ ...prev, priority_grade: 'P3 - Routine' }));
      validateField('priority_grade', 'P3 - Routine');
    }
  };

  // Return color class based on character count vs minimum requirement
  const getCharacterCountColor = (text: string, minLength: number) => {
    if (text.length === 0) return 'text-gray-500';
    if (text.length < minLength) return 'text-red-500';
    return 'text-green-600';
  };

  // Check if any field has been modified from original values
  const hasChanges = () => {
    const currentEligibility = referral.normalizedEligibility === "Manual Review" ? "Accept" : referral.normalizedEligibility;
    
    // Convert priority to full label for comparison
    const mapPriorityToFullLabel = (priority: string) => {
      switch (priority) {
        case 'P1': return 'P1 - Urgent';
        case 'P2': return 'P2 - Semi-urgent';
        case 'P3': return 'P3 - Routine';
        case 'Other': return 'P3 - Routine';
        default: return priority.includes(' - ') ? priority : 'P3 - Routine';
      }
    };
    
    const currentPriority = mapPriorityToFullLabel(referral.parsed?.priority_grade || referral.normalizedPriority);
    const currentReasoning = referral.parsed?.reasoning || '';
    const currentDescription = referral.parsed?.description || '';

    // Compare all fields to detect changes
    return (
      formData.eligibility_grade !== currentEligibility ||
      formData.priority_grade !== currentPriority ||
      formData.reasoning !== currentReasoning ||
      formData.description !== currentDescription
    );
  };

  return (
    <div className="px-6 py-6">
      <form onSubmit={handleSubmit} className="space-y-6">
      {/* Eligibility Selection - Accept/Decline buttons */}
      <div>
        <label className="block text-sm font-semibold text-gray-900 mb-3">
          Eligibility Decision *
        </label>
        <div className="grid grid-cols-2 gap-3">
          {/* Accept button with green styling when selected */}
          <button
            type="button"
            onClick={() => handleFieldChange('eligibility_grade', 'Accept')}
            className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 font-medium transition-all ${
              formData.eligibility_grade === 'Accept'
                ? 'border-green-500 bg-green-50 text-green-700'
                : 'border-gray-200 bg-white text-gray-700 hover:border-green-300'
            }`}
          >
            <CheckCircle className="w-5 h-5" />
            Accept
          </button>
          {/* Decline button with red styling when selected */}
          <button
            type="button"
            onClick={() => handleFieldChange('eligibility_grade', 'Decline')}
            className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 font-medium transition-all ${
              formData.eligibility_grade === 'Decline'
                ? 'border-red-500 bg-red-50 text-red-700'
                : 'border-gray-200 bg-white text-gray-700 hover:border-red-300'
            }`}
          >
            <XCircle className="w-5 h-5" />
            Decline
          </button>
        </div>
        {errors.eligibility_grade && (
          <p className="mt-2 text-sm text-red-600">{errors.eligibility_grade}</p>
        )}
      </div>

      {/* Priority Selection - Dropdown disabled when Decline is selected */}
      <div>
        <label htmlFor="priority" className="block text-sm font-semibold text-gray-900 mb-2">
          Priority Level *
        </label>
        <select
          id="priority"
          value={formData.priority_grade}
          onChange={(e) => handleFieldChange('priority_grade', e.target.value)}
          disabled={formData.eligibility_grade === 'Decline'}
          className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-sm font-medium bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:bg-gray-50 disabled:text-gray-500"
        >
          <option value="P1 - Urgent">P1 - Urgent</option>
          <option value="P2 - Semi-urgent">P2 - Semi-urgent</option>
          <option value="P3 - Routine">P3 - Routine</option>
          <option value="N/A">N/A</option>
        </select>
        {/* Show helper text when priority is auto-set to N/A for declined referrals */}
        {formData.eligibility_grade === 'Decline' && (
          <p className="mt-2 text-xs text-gray-500">
            Priority is automatically set to N/A for declined referrals
          </p>
        )}
        {errors.priority_grade && (
          <p className="mt-2 text-sm text-red-600">{errors.priority_grade}</p>
        )}
      </div>

      {/* Description Field - Optional */}
      <div>
        <label htmlFor="description" className="block text-sm font-semibold text-gray-900 mb-2">
          Description
        </label>
        <textarea
          id="description"
          value={formData.description}
          onChange={(e) => handleFieldChange('description', e.target.value)}
          placeholder="Optional description or additional notes about this referral..."
          rows={3}
          className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none"
        />
        <p className="mt-2 text-xs text-gray-500">
          {formData.description?.length || 0} characters
        </p>
      </div>

      {/* Reasoning Textarea - Required with minimum 10 characters */}
      <div>
        <label htmlFor="reasoning" className="block text-sm font-semibold text-gray-900 mb-2">
          Clinical Reasoning *
        </label>
        <textarea
          id="reasoning"
          value={formData.reasoning}
          onChange={(e) => handleFieldChange('reasoning', e.target.value)}
          placeholder="Provide detailed clinical reasoning for your decision..."
          rows={8}
          className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none"
        />
        {/* Character count with color coding (gray/red/green) */}
        <p className={`mt-2 text-xs ${getCharacterCountColor(formData.reasoning, 10)}`}>
          {formData.reasoning.length} characters (minimum 10 required)
        </p>
        {errors.reasoning && (
          <p className="mt-2 text-sm text-red-600">{errors.reasoning}</p>
        )}
      </div>

      {/* Change Reason - Required for audit trail */}
      <div>
        <label htmlFor="changeReason" className="block text-sm font-semibold text-gray-900 mb-2">
          Reason for Change *
        </label>
        <div className="relative">
          <MessageSquare className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
          <textarea
            id="changeReason"
            value={formData.change_reason}
            onChange={(e) => handleFieldChange('change_reason', e.target.value)}
            placeholder="Why are you making this change? (e.g., 'Additional information received', 'Correcting initial assessment', etc.)"
            rows={3}
            className="w-full rounded-lg border-2 border-gray-200 pl-10 pr-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none"
          />
        </div>
        {errors.change_reason && (
          <p className="mt-2 text-sm text-red-600">{errors.change_reason}</p>
        )}
        <p className="mt-2 text-xs text-gray-500">
          This reason will be recorded in the change history for audit purposes
        </p>
      </div>

      {/* Original AI Reasoning Reference - Show for comparison */}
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
        {/* Action Buttons - Cancel and Save with change indicator */}
        <div className="flex justify-between items-center pt-6 border-t border-gray-200 mt-6">
        {/* Show unsaved changes indicator */}
        <div className="text-sm text-gray-500">
          {hasChanges() ? (
            <span className="text-amber-600 font-medium">● Unsaved changes</span>
          ) : (
            <span>No changes made</span>
          )}
        </div>

        <div className="flex gap-3">
          {/* Cancel button */}
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          {/* Save button - disabled if no changes, has errors, or is submitting */}
          <button
            type="submit"
            onClick={handleSubmit}
            disabled={isSubmitting || !hasChanges() || Object.keys(errors).length > 0}
            className="px-4 py-2 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <FileText className="w-4 h-4" />
                Save Changes
              </>
            )}
          </button>
        </div>
        </div>
      </form>
    </div>
  );
};

export default ReferralEditForm;