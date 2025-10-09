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
      <h3>⚙️ Processing Options</h3>

      <div className="option-group">
        <label>
          <input
            type="checkbox"
            checked={extractOnly}
            onChange={(e) => setExtractOnly(e.target.checked)}
          />
          Extract text only (no processing)
        </label>
      </div>

      <div className="option-group">
        <label htmlFor="ruleset-select">Ruleset:</label>
        <select
          id="ruleset-select"
          value={selectedRuleset}
          onChange={(e) => setSelectedRuleset(e.target.value)}
        >
          {RULESET_OPTIONS.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="selected-file-info">
        <h4>📁 Selected File</h4>
        <div className="file-info-item">
          <span className="file-info-label">Name:</span>
          <span className="file-info-value">
            {selectedFile ? selectedFile.split('/').pop() : selectedDemoFile}
          </span>
        </div>
        <div className="file-info-item">
          <span className="file-info-label">Type:</span>
          <span className="file-info-value">
            {selectedFile ? "Local File" : "Demo File"}
          </span>
        </div>
      </div>

      <button className="btn btn-success" onClick={processSelectedFile}>
        🚀 Process PDF
      </button>
    </div>
  );
};

export default ProcessingOptions;