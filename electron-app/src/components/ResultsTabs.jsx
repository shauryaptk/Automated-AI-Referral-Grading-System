import React from "react";
import "./ResultsTabs.css";

const ResultsTabs = ({
  activeTab,
  setActiveTab,
  stepOutputs,
  currentResults,
}) => {
  return (
    <>
      {/* Results Tabs */}
      <div className="tabs">
        <button
          className={`tab-btn ${activeTab === "raw" ? "active" : ""}`}
          onClick={() => setActiveTab("raw")}
        >
          Raw LLM Output
        </button>
        <button
          className={`tab-btn ${activeTab === "sanitized" ? "active" : ""}`}
          onClick={() => setActiveTab("sanitized")}
        >
          Sanitised Data
        </button>
      </div>

      {/* Tab Content */}
      <div className="tab-content">
        <div className={`tab-pane ${activeTab === "raw" ? "active" : ""}`}>
          <div className="json-viewer">
            <pre>
              {stepOutputs.grading?.llm_output ||
                (currentResults
                  ? JSON.stringify(currentResults, null, 2)
                  : "Processing...")}
            </pre>
          </div>
        </div>

        <div
          className={`tab-pane ${activeTab === "sanitized" ? "active" : ""}`}
        >
          <div className="json-viewer">
            <pre>
              {stepOutputs.sanitized?.sanitized_content
                ? JSON.stringify(
                    stepOutputs.sanitized.sanitized_content,
                    null,
                    2
                  )
                : "Processing..."}
            </pre>
          </div>
        </div>
      </div>
    </>
  );
};

export default ResultsTabs;
