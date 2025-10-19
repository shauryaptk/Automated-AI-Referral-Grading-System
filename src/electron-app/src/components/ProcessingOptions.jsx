import React from 'react';
import { RULESET_OPTIONS } from '../utils/constants.js';
import './ProcessingOptions.css';
import './shared.css';

/**
 * Processing configuration panel for selecting mode and ruleset.
 * Allows user to choose between full processing or extract-only mode.
 */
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
  // Hide panel until file is selected
  if (!showOptionsPanel) return null;

  return (
    <div className="options-panel">
      <div className="options-header">
        <h3>Processing Options</h3>
        <p>Configure how your PDF will be processed</p>
      </div>

      <div className="options-content">
        {/* Display selected file name and type */}
        <div className="selected-file-display">
          <div className="file-details">
            <h4>{selectedFile ? selectedFile.split('/').pop() : selectedDemoFile}</h4>
            <span className="file-type-badge">
              {selectedFile ? "Local File" : "Demo File"}
            </span>
          </div>
        </div>

        {/* Processing options: mode toggle and ruleset selector */}
        <div className="options-grid">
          {/* Processing mode toggle (Full/Extract-only) */}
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
                {/* Toggle switch for processing mode */}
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

          {/* Ruleset selection dropdown */}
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
                {/* Render all available ruleset options */}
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

        {/* Process button to start PDF processing */}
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