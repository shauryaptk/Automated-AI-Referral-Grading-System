import type { ParsedGradingResult } from '../types/dashboard.types';

// LocalStorage key for persisting filter state across sessions
export const FILTER_STORAGE_KEY = "referral-dashboard:filters";
// Base panel styling with shadow and hover effects
export const PANEL_CONTAINER_CLASS =
  "rounded-2xl border border-slate-200 bg-white/80 shadow-sm backdrop-blur transition-shadow hover:shadow-md";
export const PANEL_PADDING_CLASS = "p-5 sm:p-6";
// Combined panel class for content sections
export const PANEL_LAYOUT_CLASS = `${PANEL_CONTAINER_CLASS} ${PANEL_PADDING_CLASS}`;

/**
 * Parse AI grading output string into structured result.
 * Handles multiple formats: JSON markdown blocks, plain JSON, regex extraction, and fallback patterns.
 */
export const parseGradingResult = (outputString: string): ParsedGradingResult | null => {
  if (!outputString || outputString.trim().length === 0) {
    return null;
  }

  try {
    // Try parsing JSON markdown code block (```json {...} ```)
    const jsonMarkdownMatch = outputString.match(/```json\s*(\{[\s\S]*?\})\s*```/);
    if (jsonMarkdownMatch) {
      return JSON.parse(jsonMarkdownMatch[1]);
    }

    // Try parsing as plain JSON object
    if (outputString.trim().startsWith("{") && outputString.trim().endsWith("}")) {
      return JSON.parse(outputString);
    }

    // Try finding JSON object embedded in text
    const jsonObjectMatch = outputString.match(
      /\{[\s\S]*?"eligibility_grade"[\s\S]*?"priority_grade"[\s\S]*?"reasoning"[\s\S]*?\}/
    );
    if (jsonObjectMatch) {
      return JSON.parse(jsonObjectMatch[0]);
    }

    // Fallback: Extract fields using regex patterns
    const eligibilityMatch =
      outputString.match(/"eligibility_grade"\s*:\s*"([^"]+)"/i) ||
      outputString.match(/eligibility_grade["\s]*:?\s*["\s]*([^,\n}]+)/i);
    const priorityMatch =
      outputString.match(/"priority_grade"\s*:\s*"([^"]+)"/i) ||
      outputString.match(/priority_grade["\s]*:?\s*["\s]*([^,\n}]+)/i);
    const reasoningMatch =
      outputString.match(/"reasoning"\s*:\s*"([^"]+(?:\\.[^"]*)*)"$/s) ||
      outputString.match(/reasoning["\s]*:?\s*["\s]*([^}]+?)(?=,\s*"|}$)/s);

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

    // Last resort: Search for keywords in unstructured text
    const acceptMatch = /accept/i.test(outputString) ? "Accept" : null;
    const declineMatch = /decline/i.test(outputString) ? "Decline" : null;
    const manualMatch = /manual/i.test(outputString) ? "Manual Review" : null;

    const p1Match = /p1/i.test(outputString) ? "P1 - Urgent" : null;
    const p2Match = /p2/i.test(outputString) ? "P2 - Semi-urgent" : null;
    const p3Match = /p3/i.test(outputString) ? "P3 - Routine" : null;

    if (
      (acceptMatch || declineMatch || manualMatch) &&
      (p1Match || p2Match || p3Match)
    ) {
      return {
        eligibility_grade:
          acceptMatch || declineMatch || manualMatch || "Unknown",
        priority_grade: p1Match || p2Match || p3Match || "Unknown",
        reasoning:
          outputString.substring(0, 500).replace(/\s+/g, " ").trim() ||
          "No reasoning available",
      };
    }

    return null;
  } catch (parseError) {
    console.warn(
      "Could not parse grading result, displaying as text:",
      parseError
    );
    return null;
  }
};

/**
 * Normalize eligibility value to standard format (Accept, Decline, Manual Review, Other).
 */
export const normalizeEligibility = (eligibilityValue?: string | null) => {
  if (!eligibilityValue) {
    return "Other";
  }

  const lowerValue = eligibilityValue.trim().toLowerCase();

  if (lowerValue.includes("accept")) {
    return "Accept";
  }

  if (lowerValue.includes("decline")) {
    return "Decline";
  }

  if (lowerValue.includes("manual")) {
    return "Manual Review";
  }

  return "Other";
};

/**
 * Normalize priority value to standard format (P1 - Urgent, P2 - Semi-urgent, P3 - Routine, N/A, Other).
 */
export const normalizePriority = (priorityValue?: string | null) => {
  if (!priorityValue) {
    return "Other";
  }

  const upperValue = priorityValue.trim().toUpperCase();

  // Handle both short and full labels - return full labels for consistency
  if (upperValue.includes("P1")) {
    return "P1 - Urgent";
  }

  if (upperValue.includes("P2")) {
    return "P2 - Semi-urgent";
  }

  if (upperValue.includes("P3")) {
    return "P3 - Routine";
  }

  if (upperValue.includes("N/A")) {
    return "N/A";
  }

  return "Other";
};

/**
 * Get Tailwind CSS classes for eligibility badge color coding.
 */
export const getEligibilityBadgeClasses = (eligibilityValue: string) => {
  switch (eligibilityValue) {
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

/**
 * Get Tailwind CSS classes for priority badge color coding.
 */
export const getPriorityBadgeClasses = (priorityValue: string) => {
  if (priorityValue?.includes('P1')) {
    return "bg-red-100 text-red-700";
  }
  if (priorityValue?.includes('P2')) {
    return "bg-yellow-100 text-yellow-700";
  }
  if (priorityValue?.includes('P3')) {
    return "bg-green-100 text-green-700";
  }
  if (priorityValue?.includes('N/A')) {
    return "bg-slate-100 text-slate-700";
  }
  return "bg-gray-100 text-gray-700";
};

/**
 * Get Tailwind CSS classes for priority indicator dot.
 */
export const getPriorityDotClass = (priorityValue: string) => {
  if (priorityValue?.includes('P1')) {
    return "bg-red-500";
  }
  if (priorityValue?.includes('P2')) {
    return "bg-yellow-500";
  }
  if (priorityValue?.includes('P3')) {
    return "bg-green-500";
  }
  if (priorityValue?.includes('N/A')) {
    return "bg-slate-400";
  }
  return "bg-gray-400";
};

/**
 * Get Tailwind CSS classes for microservice status color coding.
 */
export const getStatusColor = (statusValue: string) => {
  switch (statusValue) {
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

/**
 * Map microservice status to Lucide icon type for display.
 */
export const getStatusIconType = (statusValue: string): 'clock' | 'checkCircle' | 'xCircle' | 'alertCircle' => {
  switch (statusValue) {
    case "[ENTERING]":
      return 'clock';
    case "[LEAVING]":
      return 'checkCircle';
    case "[FAILED]":
      return 'xCircle';
    default:
      return 'alertCircle';
  }
};
