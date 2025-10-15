import React from "react";
import "./StepTimeline.css";

const StepTimeline = ({
  stepOrder,
  stepTimers,
  getStepDuration,
  getTotalElapsed,
}) => {
  // Map step keys to display labels to match the old implementation
  const stepLabels = {
    queued: "Queued",
    received: "Received",
    sanitizing: "Sanitising Started",
    sanitized: "Sanitised Completed",
    grading_started: "Grading Started",
    grading_completed: "Grading Completed",
    reporting_started: "Reporting Started",
    reporting_completed: "Reporting Completed",
    completed: "Completed",
  };

  // Filter to only show "started" steps and exclude completed ones
  const filteredSteps = stepOrder.filter((step) => {
    // Keep queued, received, and all "started" steps
    return (
      step === "queued" ||
      step === "received" ||
      step.includes("started") ||
      step === "sanitizing"
    ); // sanitizing is the "started" version of sanitization
  });

  return (
    <div className="summary-card">
      <h4>Pipeline Steps</h4>
      <div>
        {filteredSteps.map((step) => {
          const timer = stepTimers[step];
          if (!timer) return null;

          return (
            <div key={step} className="summary-item">
              <span className="summary-label">{stepLabels[step] || step}</span>
              <span className="summary-value">{getStepDuration(step)}</span>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: "0.75rem", textAlign: "right" }}>
        <small>
          Total elapsed: <strong>{getTotalElapsed()}</strong>
        </small>
      </div>
    </div>
  );
};

export default StepTimeline;
