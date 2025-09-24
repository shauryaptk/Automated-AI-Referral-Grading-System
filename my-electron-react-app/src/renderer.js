import * as React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

// React component that replicates the PDF Processor functionality
function PDFProcessorApp() {
  const [selectedFile, setSelectedFile] = React.useState(null);
  const [selectedDemoFile, setSelectedDemoFile] = React.useState(null);
  const [currentResults, setCurrentResults] = React.useState(null);
  const [showOptionsPanel, setShowOptionsPanel] = React.useState(false);
  const [showResults, setShowResults] = React.useState(false);
  const [demoFiles, setDemoFiles] = React.useState([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [loadingMessage, setLoadingMessage] = React.useState("");
  const [activeTab, setActiveTab] = React.useState("raw");
  const [extractOnly, setExtractOnly] = React.useState(false);
  const [selectedRuleset, setSelectedRuleset] = React.useState("");
  const [stepTimers, setStepTimers] = React.useState({});
  const [stepOutputs, setStepOutputs] = React.useState({});
  const [totalStart, setTotalStart] = React.useState(null);
  const [processingStatus, setProcessingStatus] = React.useState("");
  const [timerTick, setTimerTick] = React.useState(0); // Add timer tick state

  const timerIntervalRef = React.useRef(null);
  const apiEventCleanupRef = React.useRef(null);
  const processingUpdateCleanupRef = React.useRef(null);

  const stepOrder = [
    "queued",
    "received", 
    "sanitizing",
    "sanitized",
    "grading_started", 
    "grading_completed",
    "reporting_started",
    "reporting_completed", 
    "completed",
  ];

  // Load demo files on component mount
  React.useEffect(() => {
    loadDemoFiles();
    setupEventListeners();
    
    return () => {
      // Cleanup event listeners
      if (apiEventCleanupRef.current) {
        apiEventCleanupRef.current();
      }
      if (processingUpdateCleanupRef.current) {
        processingUpdateCleanupRef.current();
      }
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, []);

  const setupEventListeners = () => {
    if (window.electronAPI) {
      // Set up processing updates
      processingUpdateCleanupRef.current = window.electronAPI.onProcessingUpdate((data) => {
        setLoadingMessage(data.message);
        console.log(`Processing Update - Stage: ${data.stage}, Message: ${data.message}`);
      });

      // Set up API events  
      apiEventCleanupRef.current = window.electronAPI.onApiEvent((evt) => {
        handleApiEvent(evt);
      });
    }
  };

  const loadDemoFiles = async () => {
    try {
      if (!window.electronAPI) return;
      
      const result = await window.electronAPI.getDemoPdfs();
      if (result.success && result.files.length > 0) {
        setDemoFiles(result.files);
      }
    } catch (error) {
      console.error("Error loading demo files:", error);
    }
  };

  const selectFile = async () => {
    try {
      const result = await window.electronAPI.selectPdfFile();
      if (result.success) {
        setSelectedFile(result.filePath);
        setSelectedDemoFile(null);
        setShowOptionsPanel(true);
      }
    } catch (error) {
      console.error("Error selecting file:", error);
    }
  };

  const selectDemoFile = (fileName) => {
    setSelectedDemoFile(fileName);
    setSelectedFile(null);
    setShowOptionsPanel(true);
  };

  const processSelectedFile = async () => {
    if (!selectedFile && !selectedDemoFile) {
      alert("Please select a file to process.");
      return;
    }

    const params = {
      filePath: selectedFile || null,
      demoFile: selectedDemoFile || null,
      ruleset: selectedRuleset || null,
    };

    setIsLoading(true);
    setShowResults(true);
    setLoadingMessage("Preparing to process PDF...");
    prepareStreamingUI();

    try {
      const result = await window.electronAPI.startApiProcessing(params);
      if (!result.success) {
        setIsLoading(false);
        alert("API processing failed: " + (result.error || "Unknown error"));
      }
    } catch (error) {
      setIsLoading(false);
      console.error("Error processing PDF:", error);
      alert("Error processing PDF: " + error.message);
    }
  };

  const prepareStreamingUI = () => {
    setProcessingStatus("initializing");
    initStepTimersUI();
  };

  const initStepTimersUI = () => {
    const now = Date.now();
    setTotalStart(now);
    setStepTimers({});
    setStepOutputs({});

    timerIntervalRef.current = setInterval(() => {
      // Update timer tick to force React re-render for live timers
      setTimerTick(prev => prev + 1);
    }, 250);
  };

  const handleApiEvent = (evt) => {
    if (!evt || !evt.step) return;
    
    const step = evt.step;
    
    // Close any earlier step timers still running
    endPreviousTimers(step);
    
    setStepTimers(prev => {
      const updated = { ...prev };
      if (!updated[step]) {
        updated[step] = { start: Date.now(), end: null };
      } else if (
        !updated[step].end &&
        (step === "sanitized" || 
         step === "grading_completed" || 
         step === "reporting_completed")
      ) {
        updated[step].end = Date.now();
      }
      return updated;
    });

    if (step === "queued") setProcessingStatus("processing");
    if (step === "received") setProcessingStatus("extracting");
    if (step === "sanitizing") setLoadingMessage("Sanitizing (LLM)...");
    if (step === "sanitized") {
      setStepOutputs(prev => ({
        ...prev,
        sanitized: {
          sanitized_content: evt.sanitized_content,
          extracted_metadata: evt.extracted_metadata,
        }
      }));
    }
    if (step === "grading_completed") {
      setStepOutputs(prev => ({
        ...prev,
        grading: { llm_output: evt.llm_output }
      }));
    }
    if (step === "completed") {
      setIsLoading(false);
      
      setStepTimers(prev => ({
        ...prev,
        completed: prev.completed || { start: Date.now(), end: Date.now() }
      }));
      
      endPreviousTimers("completed");
      
      setCurrentResults({
        referralId: evt.ref_id,
        finalResults: {
          sanitized_content: evt.sanitized_content,
          extracted_metadata: evt.extracted_metadata,
          grading: evt.llm_output,
        },
      });
      
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    }
  };

  const endPreviousTimers = (currentStep) => {
    const idx = stepOrder.indexOf(currentStep);
    if (idx <= 0) return;
    
    setStepTimers(prev => {
      const updated = { ...prev };
      for (let i = 0; i < idx; i++) {
        const key = stepOrder[i];
        const t = updated[key];
        if (t && !t.end) t.end = Date.now();
      }
      return updated;
    });
  };

  const resetApp = () => {
    setSelectedFile(null);
    setSelectedDemoFile(null);
    setCurrentResults(null);
    setShowOptionsPanel(false);
    setShowResults(false);
    setExtractOnly(false);
    setSelectedRuleset("");
    setIsLoading(false);
    setStepTimers({});
    setStepOutputs({});
    setTimerTick(0); // Reset timer tick
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }
  };

  const exportResults = () => {
    if (!currentResults) return;

    try {
      const dataStr = JSON.stringify(currentResults, null, 2);
      const dataUri = "data:application/json;charset=utf-8," + encodeURIComponent(dataStr);
      
      const exportFileDefaultName = `referral-results-${currentResults.referralId || "unknown"}-${Date.now()}.json`;
      
      const linkElement = document.createElement("a");
      linkElement.setAttribute("href", dataUri);
      linkElement.setAttribute("download", exportFileDefaultName);
      linkElement.click();
    } catch (error) {
      console.error("Error exporting results:", error);
      alert("Error exporting results: " + error.message);
    }
  };

  // Parse LLM output for grading display
  const parseLlmOutput = (raw) => {
    if (!raw || typeof raw !== "string") return { reasoning: "", json: null };
    let reasoning = "";
    let jsonObj = null;

    // Extract reasoning between <think> tags
    const thinkMatch = raw.match(/<think>([\s\S]*?)<\/think>/i);
    if (thinkMatch) {
      reasoning = thinkMatch[1].trim();
    }

    // Extract JSON from fenced block or fallback to first JSON-like braces
    let jsonText = null;
    const fenceMatch = raw.match(/```json\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      jsonText = fenceMatch[1].trim();
    } else {
      const braceMatch = raw.match(/\{[\s\S]*\}/);
      if (braceMatch) jsonText = braceMatch[0];
    }
    if (jsonText) {
      try {
        jsonObj = JSON.parse(jsonText);
      } catch (_) {
        // keep null on parse failure
      }
    }
    // Fallback: if no <think> reasoning, use JSON.reasoning if present
    if (!reasoning && jsonObj && typeof jsonObj.reasoning === "string") {
      reasoning = jsonObj.reasoning;
    }
    return { reasoning, json: jsonObj };
  };

  const renderGradingCard = () => {
    if (!stepOutputs.grading?.llm_output) return null;
    
    const { reasoning, json } = parseLlmOutput(stepOutputs.grading.llm_output);
    if (!reasoning && !json) return null;

    const eligibility = json?.eligibility_grade ?? "Unknown";
    const priority = json?.priority_grade ?? "Unknown";

    const chipClass = (text) => {
      if (text.toLowerCase().includes("accept")) return "chip-success";
      if (text.toLowerCase().includes("p1")) return "chip-danger"; 
      return "chip-info";
    };

    return (
      <div className="summary-card grading-card">
        <h4>Grading Result</h4>
        <div className="grading-row">
          <div className="grading-meta">
            <div>
              <span className="chip chip-muted">Eligibility</span>{" "}
              <span className={`chip ${chipClass(eligibility)}`}>{eligibility}</span>
            </div>
            <div style={{ marginTop: "0.5rem" }}>
              <span className="chip chip-muted">Priority</span>{" "}
              <span className={`chip ${chipClass(priority)}`}>{priority}</span>
            </div>
          </div>
          <div className="grading-reasoning">
            <details open>
              <summary>Reasoning</summary>
              <div className="reasoning-text">
                {reasoning || "No reasoning provided."}
              </div>
            </details>
          </div>
        </div>
        {json && (
          <div className="json-viewer" style={{ marginTop: "1rem" }}>
            <pre>{JSON.stringify(json, null, 2)}</pre>
          </div>
        )}
      </div>
    );
  };

  const formatDuration = (ms) => `${(ms / 1000).toFixed(1)}s`;

  const getStepDuration = React.useCallback((stepKey) => {
    const timer = stepTimers[stepKey];
    if (!timer) return "-";
    const now = Date.now();
    const duration = formatDuration((timer.end || now) - timer.start);
    return duration + (timer.end ? "" : " (running)");
  }, [stepTimers, timerTick]); // Include timerTick as dependency

  const getTotalElapsed = React.useCallback(() => {
    if (!totalStart) return "0.0s";
    return formatDuration(Date.now() - totalStart);
  }, [totalStart, timerTick]); // Include timerTick as dependency

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <h1>📄 Referral PDF Processor</h1>
        <p>Upload PDF referral documents to extract and process medical information</p>
      </header>

      {/* Main Content */}
      <main className="main-content">
        {/* Upload Section */}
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

          {/* Processing Options */}
          {showOptionsPanel && (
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
                  <option value="">Standard LLM Processing</option>
                  <option value="bariatric_surgery_v1">Bariatric Surgery v1</option>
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
          )}
        </section>

        {/* Results Section */}
        {showResults && (
          <section className="results-section">
            <h2>📊 Processing Results</h2>

            {/* Processing Status */}
            {isLoading ? (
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
            ) : currentResults ? (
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
            ) : null}

            {/* Live Step Timeline */}
            <div className="summary-card">
              <h4>Pipeline Steps</h4>
              <div>
                {stepOrder.map(step => {
                  const timer = stepTimers[step];
                  if (!timer) return null;
                  
                  return (
                    <div key={step} className="summary-item">
                      <span className="summary-label">
                        {step.replace("_", " ").replace(/\b\w/g, l => l.toUpperCase())}
                      </span>
                      <span className="summary-value">
                        {getStepDuration(step)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div style={{ marginTop: "0.75rem", textAlign: "right" }}>
                <small>Total elapsed: <strong>{getTotalElapsed()}</strong></small>
              </div>
            </div>

            {/* Grading Result Card */}
            {renderGradingCard()}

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
                Sanitized Data
              </button>
            </div>

            {/* Tab Content */}
            <div className="tab-content">
              <div className={`tab-pane ${activeTab === "raw" ? "active" : ""}`}>
                <div className="json-viewer">
                  <pre>
                    {stepOutputs.grading?.llm_output || 
                     (currentResults ? JSON.stringify(currentResults, null, 2) : "Processing...")}
                  </pre>
                </div>
              </div>

              <div className={`tab-pane ${activeTab === "sanitized" ? "active" : ""}`}>
                <div className="json-viewer">
                  <pre>
                    {stepOutputs.sanitized?.sanitized_content ? 
                     JSON.stringify(stepOutputs.sanitized.sanitized_content, null, 2) :
                     "Processing..."}
                  </pre>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            {currentResults && (
              <div className="action-buttons">
                <button className="btn btn-secondary" onClick={resetApp}>
                  📄 Process Another PDF
                </button>
                <button className="btn btn-info" onClick={exportResults}>
                  💾 Export Results
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="app-footer">
        <p>Referral Grader System v1.0</p>
      </footer>
    </div>
  );
}

const root = createRoot(document.body);
root.render(<PDFProcessorApp />);