import React from 'react';
import { RULESET_OPTIONS } from '../utils/constants.js';
import './ProcessingOptions.css';
import './shared.css';

const ProcessingOptions = ({
  showOptionsPanel,
  extractOnly,
  setExtractOnly,
  selectedRuleset,
  setSelectedRuleset,
  selectedFile,
  selectedDemoFile,
  processSelectedFile
}) => {
  if (!showOptionsPanel) return null;

  return (
    <div className="options-panel">
      <div className="options-header">
        <h3>Processing Options</h3>
        <p>Configure how your PDF will be processed</p>
      </div>

      <div className="options-content">
        {/* Selected File Display */}
        <div className="selected-file-display">
          <div className="file-details">
            <h4>{selectedFile ? selectedFile.split('/').pop() : selectedDemoFile}</h4>
            <span className="file-type-badge">
              {selectedFile ? "Local File" : "Demo File"}
            </span>
          </div>
        </div>

        {/* Processing Options Grid */}
        <div className="options-grid">
          <div className="option-card">
            <div className="option-header">
              <label className="option-title">Processing Mode</label>
            </div>
            <div className="option-control">
              <div className="toggle-switch-container">
                <div className="toggle-options">
                  <span className={`toggle-label ${!extractOnly ? 'active' : ''}`}>
                    Full Processing
                  </span>
                  <span className={`toggle-label ${extractOnly ? 'active' : ''}`}>
                    Extract Only
                  </span>
                </div>
                <div className="toggle-switch" onClick={() => setExtractOnly(!extractOnly)}>
                  <div className={`toggle-slider ${extractOnly ? 'right' : 'left'}`}></div>
                </div>
                <div className="toggle-description">
                  {extractOnly 
                    ? "Only extract text without analysis" 
                    : "Extract and analyse content"
                  }
                </div>
              </div>
            </div>
          </div>

          <div className="option-card">
            <div className="option-header">
              <label className="option-title" htmlFor="ruleset-select">Ruleset</label>
            </div>
            <div className="option-control">
              <select
                id="ruleset-select"
                value={selectedRuleset}
                onChange={(e) => setSelectedRuleset(e.target.value)}
                className="modern-select"
              >
                {RULESET_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="select-description">
                Choose the evaluation criteria
              </span>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="action-section">
          <button className="btn btn-process" onClick={processSelectedFile}>
            <span className="btn-text">
              <strong>Process PDF</strong>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProcessingOptions;