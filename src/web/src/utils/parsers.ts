// Structured grading result parsed from AI output
interface ParsedGradingResult {
  eligibility_grade: string;
  priority_grade: string;
  reasoning: string;
  total_score?: number;
  criteria_analysis?: string | object;
  missing_information?: string | object;
}

/**
 * Parse AI grading output string into structured result.
 * Handles multiple formats: JSON markdown blocks, plain JSON, regex extraction, and fallback patterns.
 */
const parseGradingResult = (output: string): ParsedGradingResult | null => {
  if (!output || output.trim().length === 0) {
    return null;
  }

  try {
    // Try parsing JSON markdown code block (```json {...} ```)
    const jsonMatch = output.match(/```json\s*(\{[\s\S]*?\})\s*```/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1]);
    }

    // Try parsing as plain JSON object
    if (output.trim().startsWith("{") && output.trim().endsWith("}")) {
      return JSON.parse(output);
    }

    // Try finding JSON object embedded in text
    const jsonObjectMatch = output.match(
      /\{[\s\S]*?"eligibility_grade"[\s\S]*?"priority_grade"[\s\S]*?"reasoning"[\s\S]*?\}/
    );
    if (jsonObjectMatch) {
      return JSON.parse(jsonObjectMatch[0]);
    }

    // Fallback: Extract fields using regex patterns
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

    // Last resort: Search for keywords in unstructured text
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
    console.warn(
      "Could not parse grading result, displaying as text:",
      error
    );
    return null;
  }
};

export { parseGradingResult };