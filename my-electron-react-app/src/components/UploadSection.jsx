import React, { useEffect } from 'react';
import './UploadSection.css';
import './shared.css';

const UploadSection = ({ demoFiles, selectFile, selectDemoFile, selectedDemoFile, selectedFile }) => {
  
  // Auto-scroll to processing options when a file is selected
  useEffect(() => {
    if (selectedDemoFile || selectedFile) {
      const processingOptionsElement = document.querySelector('.options-panel');
      if (processingOptionsElement) {
        processingOptionsElement.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'start' 
        });
      }
    }
  }, [selectedDemoFile, selectedFile]);

  return (
    <section className="upload-section">
      <div className="upload-container">
        {/* Main Upload Area */}
        <div className={`upload-area ${selectedFile || selectedDemoFile ? 'has-selection' : ''}`} onClick={selectFile}>
          <div className="upload-content">
            <div className="upload-icon">📁</div>
            <h3>Select PDF File</h3>
            <p>Drag & drop a PDF here or click to browse</p>
            <button className="btn btn-primary">Browse Files</button>
          </div>
        </div>

        {/* Demo Files Dropdown */}
        <div className="demo-selector">
          <label htmlFor="demo-select" className="demo-label">
            Or try a demo file:
          </label>
          <select
            id="demo-select"
            value={selectedDemoFile || ''}
            onChange={(e) => {
              if (e.target.value) {
                selectDemoFile(e.target.value);
              }
            }}
            className="demo-dropdown"
          >
            <option value="">Choose a demo file...</option>
            {demoFiles.map((file, index) => (
              <option key={index} value={file.name}>
                {file.name}
              </option>
            ))}
          </select>
        </div>

        {/* Selected File Display - Shows final selection */}
        {(selectedFile || selectedDemoFile) && (
          <div className="selected-file-display">
            <div className="file-info">
              <span className="file-icon">📄</span>
              <div className="file-details">
                <span className="file-name">
                  {selectedFile ? selectedFile.split('/').pop() : selectedDemoFile}
                </span>
                <span className="file-type">
                  {selectedFile ? "Local File" : "Demo File"}
                </span>
              </div>
            </div>
            <span className="checkmark">✓</span>
          </div>
        )}
      </div>
    </section>
  );
};

export default UploadSection;