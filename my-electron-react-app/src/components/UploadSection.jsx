import React from 'react';
import './UploadSection.css';
import './shared.css';

const UploadSection = ({ demoFiles, selectFile, selectDemoFile }) => {
  return (
    <section className="upload-section">
      <div className="upload-methods">
        {/* File Upload Area */}
        <div className="upload-area" onClick={selectFile}>
          <div className="upload-icon">📁</div>
          <h3>Drag & Drop PDF Here</h3>
          <p>or</p>
          <button className="btn btn-primary">Choose PDF File</button>
        </div>

        {/* Demo Files Section */}
        <div className="demo-section">
          <h3>🧪 Try Demo Files</h3>
          <div className="demo-files">
            {demoFiles.length > 0 ? (
              demoFiles.map((file, index) => (
                <div
                  key={index}
                  className="demo-file-item"
                  onClick={() => selectDemoFile(file.name)}
                >
                  📄 {file.name}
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