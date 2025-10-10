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
      <h4>Grading Result</h4>
      <div className="grading-row">
        <div className="grading-reasoning">
          <details open>
            <summary>Reasoning</summary>
            <div className="reasoning-text">
              {reasoning || "No reasoning provided."}
            </div>
          </details>
        </div>
        <div className="grading-meta">
          <div>
            <span className="chip chip-muted">Eligibility</span>{" "}
            <span className={`chip ${getChipClass(eligibility)}`}>{eligibility}</span>
          </div>
          <div style={{ marginTop: "0.5rem" }}>
            <span className="chip chip-muted">Priority</span>{" "}
            <span className={`chip ${getChipClass(priority)}`}>{priority}</span>
          </div>
        </div>
      </div>
      {json && (
        <div className="json-viewer" style={{ marginTop: "1rem" }}>
          <pre>{JSON.stringify(json, null, 2)}</pre>
        </div>
      )}
    </div>
  );
};

export default GradingCard;