import React from 'react';
import './ProcessingStatus.css';

/**
 * Status indicator component showing processing state (loading, success, or hidden).
 * Displays current step message during processing and referral ID on completion.
 */
const ProcessingStatus = ({ isLoading, loadingMessage, currentResults }) => {
  // Show loading state with current processing step
  if (isLoading) {
    return (
      <div className="status-panel status-warning">
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span style={{ fontSize: "1.2rem" }}>⏳</span>
          <div>
            <strong>Processing in progress...</strong>
            <br />
            {/* Display current processing step message */}
            <small>{loadingMessage}</small>
          </div>
        </div>
      </div>
    );
  }

  // Show success state with referral ID when processing complete
  if (currentResults) {
    return (
      <div className="status-panel status-success">
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span style={{ fontSize: "1.2rem" }}>✅</span>
          <div>
            <strong>Processing completed successfully</strong>
            <br />
            {/* Display generated referral ID */}
            <small>Referral ID: {currentResults.referralId || "N/A"}</small>
          </div>
        </div>
      </div>
    );
  }

  // Hide status panel when not loading and no results
  return null;
};

export default ProcessingStatus;