import React from 'react';
import { parseLlmOutput, getChipClass } from '../utils/processing.js';
import './GradingCard.css';
import './shared.css';

/**
 * Display card for AI grading results with eligibility, priority, and reasoning.
 */
const GradingCard = ({ stepOutputs }) => {
  // Don't render if no grading output available
  if (!stepOutputs.grading?.llm_output) return null;
  
  // Parse LLM output into structured data
  const { reasoning, json } = parseLlmOutput(stepOutputs.grading.llm_output);
  if (!reasoning && !json) return null;

  // Extract eligibility and priority grades
  const eligibility = json?.eligibility_grade ?? "Unknown";
  const priority = json?.priority_grade ?? "Unknown";

  return (
    <div className="summary-card grading-card">
      <div className="grading-header">
        <h4>Grading Result</h4>
        {/* Display eligibility and priority with color-coded badges */}
        <div className="grading-badges">
          <div>
            <span className="chip chip-muted">Eligibility</span>{" "}
            <span className={`chip ${getChipClass(eligibility)}`}>{eligibility}</span>
          </div>
          <div>
            <span className="chip chip-muted">Priority</span>{" "}
            <span className={`chip ${getChipClass(priority)}`}>{priority}</span>
          </div>
        </div>
      </div>
      <div className="grading-content">
        <h5 className="reasoning-title">Reasoning</h5>
        {/* Display AI reasoning for grading decision */}
        <div className="reasoning-text">
          {reasoning || "No reasoning provided."}
        </div>
      </div>
    </div>
  );
};

export default GradingCard;