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
      <div className="upload-methods">
        {/* File Upload Area */}
        <div className={`upload-area ${selectedFile ? 'selected' : ''}`} onClick={selectFile}>
          <div className="upload-icon">📁</div>
          <h3>Drag & Drop PDF Here</h3>
          <p>or</p>
          <button className="btn btn-primary">Choose PDF File</button>
          {selectedFile && (
            <div className="selected-indicator">
              <span className="checkmark">✓</span>
              <span>File Selected</span>
            </div>
          )}
        </div>

        {/* Demo Files Section */}
        <div className="demo-section">
          <h3>Try Demo Files</h3>
          <div className="demo-files">
            {demoFiles.length > 0 ? (
              demoFiles.map((file, index) => (
                <div
                  key={index}
                  className={`demo-file-item ${
                    selectedDemoFile === file.name ? 'selected' : ''
                  }`}
                  onClick={() => selectDemoFile(file.name)}
                >
                  <span className="file-icon">📄</span>
                  <span className="file-name">{file.name}</span>
                  {selectedDemoFile === file.name && (
                    <span className="checkmark">✓</span>
                  )}
                </div>
              ))
            ) : (
              <p className="loading">Loading demo files...</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default UploadSection;