import React from 'react';
import { parseLlmOutput, getChipClass } from '../utils/processing.js';
import './GradingCard.css';
import './shared.css';

const GradingCard = ({ stepOutputs }) => {
  if (!stepOutputs.grading?.llm_output) return null;
  
  const { reasoning, json } = parseLlmOutput(stepOutputs.grading.llm_output);
  if (!reasoning && !json) return null;

  const eligibility = json?.eligibility_grade ?? "Unknown";
  const priority = json?.priority_grade ?? "Unknown";

  return (
    <div className="summary-card grading-card">
      <div className="grading-header">
        <h4>Grading Result</h4>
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
        <div className="reasoning-text">
          {reasoning || "No reasoning provided."}
        </div>
      </div>
    </div>
  );
};

export default GradingCard;