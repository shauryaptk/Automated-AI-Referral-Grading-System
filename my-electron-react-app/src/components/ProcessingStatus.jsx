import React from 'react';
import './ProcessingStatus.css';

const ProcessingStatus = ({ isLoading, loadingMessage, currentResults }) => {
  if (isLoading) {
    return (
      <div className="status-panel status-warning">
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span style={{ fontSize: "1.2rem" }}>⏳</span>
          <div>
            <strong>Processing in progress...</strong>
            <br />
            <small>{loadingMessage}</small>
          </div>
        </div>
      </div>
    );
  }

  if (currentResults) {
    return (
      <div className="status-panel status-success">
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span style={{ fontSize: "1.2rem" }}>✅</span>
          <div>
            <strong>Processing completed successfully</strong>
            <br />
            <small>Referral ID: {currentResults.referralId || "N/A"}</small>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

export default ProcessingStatus;