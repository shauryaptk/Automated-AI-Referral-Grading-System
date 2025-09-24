class PDFProcessorApp {
  constructor() {
    this.selectedFile = null;
    this.selectedDemoFile = null;
    this.currentResults = null;
    this.processingUpdateCleanup = null;
    this.initializeApp();
  }

  initializeApp() {
    this.setupEventListeners();
    this.loadDemoFiles();
    this.setupDragAndDrop();
    this.setupProcessingUpdates();
    this.setupApiEvents();
  }

  setupProcessingUpdates() {
    // Set up real-time processing updates
    this.processingUpdateCleanup = window.electronAPI.onProcessingUpdate(
      (data) => {
        this.updateLoadingMessage(data.message);
        this.updateProgressSteps(data.stage);
        console.log(
          `Processing Update - Stage: ${data.stage}, Message: ${data.message}`
        );
      }
    );
  }

  updateProgressSteps(stage) {
    // Reset all steps
    document.querySelectorAll(".step").forEach((step) => {
      step.classList.remove("active", "completed");
    });

    // Update based on stage
    switch (stage) {
      case "initializing":
        {
          const el = document.getElementById("step-init");
          if (el) el.classList.add("active");
        }
        break;
      case "processing":
      case "extracting":
        {
          const a = document.getElementById("step-init");
          if (a) a.classList.add("completed");
          const b = document.getElementById("step-extract");
          if (b) b.classList.add("active");
        }
        break;
      case "queuing":
        {
          const a = document.getElementById("step-init");
          if (a) a.classList.add("completed");
          const b = document.getElementById("step-extract");
          if (b) b.classList.add("completed");
          const c = document.getElementById("step-queue");
          if (c) c.classList.add("active");
        }
        break;
      case "waiting":
        {
          const a = document.getElementById("step-init");
          if (a) a.classList.add("completed");
          const b = document.getElementById("step-extract");
          if (b) b.classList.add("completed");
          const c = document.getElementById("step-queue");
          if (c) c.classList.add("completed");
          const d = document.getElementById("step-wait");
          if (d) d.classList.add("active");
        }
        break;
      case "finalizing":
      case "complete":
        document.querySelectorAll(".step").forEach((step) => {
          step.classList.add("completed");
        });
        break;
    }
  }

  setupEventListeners() {
    // File selection
    document
      .getElementById("select-file-btn")
      .addEventListener("click", () => this.selectFile());

    // Processing
    document
      .getElementById("process-btn")
      .addEventListener("click", () => this.processSelectedFile());

    // Tab switching
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", (e) =>
        this.switchTab(e.target.dataset.tab)
      );
    });

    // Action buttons
    document
      .getElementById("process-another-btn")
      .addEventListener("click", () => this.resetApp());
    document
      .getElementById("export-results-btn")
      .addEventListener("click", () => this.exportResults());
    
    // Email functionality
    document
      .getElementById("email-results-btn")
      .addEventListener("click", () => this.showEmailModal());
    
    // Email modal event listeners
    document
      .getElementById("email-modal-close")
      .addEventListener("click", () => this.hideEmailModal());
    document
      .getElementById("email-cancel-btn")
      .addEventListener("click", () => this.hideEmailModal());
    document
      .getElementById("email-send-btn")
      .addEventListener("click", () => this.sendEmail());
    
    // Close modal when clicking outside
    document
      .getElementById("email-modal")
      .addEventListener("click", (e) => {
        if (e.target.id === "email-modal") {
          this.hideEmailModal();
        }
      });
  }

  setupDragAndDrop() {
    const uploadArea = document.getElementById("upload-area");

    uploadArea.addEventListener("dragover", (e) => {
      e.preventDefault();
      uploadArea.classList.add("drag-over");
    });

    uploadArea.addEventListener("dragleave", (e) => {
      e.preventDefault();
      uploadArea.classList.remove("drag-over");
    });

    uploadArea.addEventListener("drop", (e) => {
      e.preventDefault();
      uploadArea.classList.remove("drag-over");

      const files = e.dataTransfer.files;
      if (files.length > 0 && files[0].type === "application/pdf") {
        this.handleFileSelection(files[0].path, files[0].name);
      } else {
        this.showError("Please drop a PDF file only.");
      }
    });
  }

  async loadDemoFiles() {
    try {
      const result = await window.electronAPI.getDemoPdfs();
      const demoFilesContainer = document.getElementById("demo-files");

      if (result.success && result.files.length > 0) {
        demoFilesContainer.innerHTML = "";
        result.files.forEach((file) => {
          const fileItem = document.createElement("div");
          fileItem.className = "demo-file-item";
          fileItem.textContent = `📄 ${file.name}`;
          fileItem.addEventListener("click", () =>
            this.selectDemoFile(file.name)
          );
          demoFilesContainer.appendChild(fileItem);
        });
      } else {
        demoFilesContainer.innerHTML =
          '<p class="loading">No demo files found</p>';
      }
    } catch (error) {
      console.error("Error loading demo files:", error);
      document.getElementById("demo-files").innerHTML =
        '<p class="loading">Error loading demo files</p>';
    }
  }

  async selectFile() {
    try {
      const result = await window.electronAPI.selectPdfFile();
      if (result.success) {
        this.handleFileSelection(result.filePath, result.fileName);
      }
    } catch (error) {
      console.error("Error selecting file:", error);
      this.showError("Error selecting file: " + error.message);
    }
  }

  selectDemoFile(fileName) {
    this.selectedDemoFile = fileName;
    this.selectedFile = null;
    this.showOptionsPanel();
    this.updateSelectedFileInfo(fileName, "Demo File", "Unknown");
  }

  handleFileSelection(filePath, fileName) {
    this.selectedFile = filePath;
    this.selectedDemoFile = null;
    this.showOptionsPanel();

    // Get file stats if possible
    this.updateSelectedFileInfo(fileName, "Local File", "Unknown");
  }

  showOptionsPanel() {
    const optionsPanel = document.getElementById("options-panel");
    optionsPanel.style.display = "block";
    optionsPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  updateSelectedFileInfo(fileName, type, size) {
    const fileInfoContainer = document.getElementById("selected-file-info");
    fileInfoContainer.innerHTML = `
            <h4>📁 Selected File</h4>
            <div class="file-info-item">
                <span class="file-info-label">Name:</span>
                <span class="file-info-value">${fileName}</span>
            </div>
            <div class="file-info-item">
                <span class="file-info-label">Type:</span>
                <span class="file-info-value">${type}</span>
            </div>
            <div class="file-info-item">
                <span class="file-info-label">Size:</span>
                <span class="file-info-value">${size}</span>
            </div>
        `;
  }

  async processSelectedFile() {
    if (!this.selectedFile && !this.selectedDemoFile) {
      this.showError("Please select a file to process.");
      return;
    }

    const options = {
      extractOnly: document.getElementById("extract-only-option").checked,
      ruleset: document.getElementById("ruleset-select").value || null,
      useDemo: !!this.selectedDemoFile,
      demoFile: this.selectedDemoFile,
    };

    this.showLoadingOverlay(true);
    this.updateLoadingMessage("Preparing to process PDF...");

    try {
      const params = {
        filePath: this.selectedFile || null,
        demoFile: this.selectedDemoFile || null,
        ruleset: options.ruleset,
      };
      this.prepareStreamingUI();
      const result = await window.electronAPI.startApiProcessing(params);
      if (!result.success) {
        this.showLoadingOverlay(false);
        this.showError(
          "API processing failed: " + (result.error || "Unknown error")
        );
      }
    } catch (error) {
      this.showLoadingOverlay(false);
      console.error("Error processing PDF:", error);
      this.showError("Error processing PDF: " + error.message);
    }
  }

  setupApiEvents() {
    // Track step timers and outputs
    this.stepTimers = {};
    this.stepOutputs = {};
    this.apiUnsub = window.electronAPI.onApiEvent((evt) =>
      this.handleApiEvent(evt)
    );
    // Define order to auto-close previous running steps when a new step arrives
    this.stepOrder = [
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
  }

  prepareStreamingUI() {
    this.showResultsSection();
    // Overlay removed; use inline timeline
    this.updateProgressSteps("initializing");
    this.initStepTimersUI();
  }

  initStepTimersUI() {
    const statusPanel = document.getElementById("status-panel");
    statusPanel.innerHTML = "";
    this.totalStart = Date.now();
    this.timerInterval = setInterval(() => {
      this.renderTimers();
      const totalEl = document.getElementById("total-elapsed");
      if (totalEl && this.totalStart) {
        totalEl.textContent = `${(
          (Date.now() - this.totalStart) /
          1000
        ).toFixed(1)}s`;
      }
      this.renderTimelineDurations();
    }, 250);
  }

  handleApiEvent(evt) {
    if (!evt || !evt.step) return;
    const step = evt.step;
    // Close any earlier step timers still running
    this.endPreviousTimers(step);
    if (!this.stepTimers[step]) {
      this.stepTimers[step] = { start: Date.now(), end: null };
    } else if (
      !this.stepTimers[step].end &&
      (step === "sanitized" ||
        step === "grading_completed" ||
        step === "reporting_completed")
    ) {
      this.stepTimers[step].end = Date.now();
    }

    if (step === "queued") this.updateProgressSteps("processing");
    if (step === "received") this.updateProgressSteps("extracting");
    if (step === "sanitizing") this.updateLoadingMessage("Sanitizing (LLM)...");
    if (step === "sanitized") {
      this.stepOutputs.sanitized = {
        sanitized_content: evt.sanitized_content,
        extracted_metadata: evt.extracted_metadata,
      };
    }
    if (step === "grading_completed") {
      this.stepOutputs.grading = { llm_output: evt.llm_output };
    }
    if (step === "completed") {
      this.showLoadingOverlay(false);
      // mark completed timer if missing and end it
      if (!this.stepTimers.completed)
        this.stepTimers.completed = { start: Date.now(), end: Date.now() };
      // ensure all earlier timers are ended
      this.endPreviousTimers("completed");
      this.currentResults = {
        referralId: evt.ref_id,
        finalResults: {
          sanitized_content: evt.sanitized_content,
          extracted_metadata: evt.extracted_metadata,
          grading: evt.llm_output,
        },
      };
      this.displayResults();
      clearInterval(this.timerInterval);
    }
    this.renderTimers();
    this.renderOutputs();
    this.renderTimelineDurations();
  }

  endPreviousTimers(currentStep) {
    if (!this.stepOrder) return;
    const idx = this.stepOrder.indexOf(currentStep);
    if (idx <= 0) return;
    for (let i = 0; i < idx; i++) {
      const key = this.stepOrder[i];
      const t = this.stepTimers[key];
      if (t && !t.end) t.end = Date.now();
    }
  }

  renderTimers() {
    const statusPanel = document.getElementById("status-panel");
    const format = (ms) => `${(ms / 1000).toFixed(1)}s`;
    const now = Date.now();
    const steps = [
      { key: "queued", label: "Queued" },
      { key: "received", label: "Received" },
      { key: "sanitizing", label: "Sanitizing" },
      { key: "sanitized", label: "Sanitized" },
      { key: "grading_started", label: "Grading" },
      { key: "grading_completed", label: "Graded" },
      { key: "reporting_started", label: "Reporting" },
      { key: "reporting_completed", label: "Reported" },
      { key: "completed", label: "Completed" },
    ];
    let html = "";
    steps.forEach((s) => {
      const t = this.stepTimers[s.key];
      if (!t) return;
      const dur = format((t.end || now) - t.start);
      html += `<div class="summary-item"><span class="summary-label">${
        s.label
      }</span><span class="summary-value">${dur}${
        t.end ? "" : " (running)"
      }${this.stepOutputsForLabel(s.key)}</span></div>`;
    });
    statusPanel.innerHTML = `<div class="summary-card"><h4>Pipeline Timing</h4>${
      html ||
      '<div class="summary-item"><span class="summary-label">Waiting for events...</span><span></span></div>'
    }</div>`;
  }

  stepOutputsForLabel(stepKey) {
    if (stepKey === "sanitized" && this.stepOutputs.sanitized)
      return " – ready";
    if (stepKey === "grading_completed" && this.stepOutputs.grading)
      return " – ready";
    return "";
  }

  renderOutputs() {
    // Show sanitized and grading outputs live if available
    const rawJson = document.getElementById("raw-json");
    const sanitizedJson = document.getElementById("sanitized-json");
    if (this.stepOutputs.grading) {
      const raw = this.stepOutputs.grading.llm_output || "";
      rawJson.textContent = raw;
      // Also render pretty grading card
      this.renderGradingCard(raw);
    }
    if (this.stepOutputs.sanitized) {
      sanitizedJson.textContent = JSON.stringify(
        this.stepOutputs.sanitized.sanitized_content || {},
        null,
        2
      );
    }
  }

  // Parse llm_output that may include <think>…</think> and a ```json block
  parseLlmOutput(raw) {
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
  }

  renderGradingCard(raw) {
    const container = document.getElementById("grading-card-container");
    if (!container) return;
    const { reasoning, json } = this.parseLlmOutput(raw);
    if (!reasoning && !json) {
      container.style.display = "none";
      container.innerHTML = "";
      return;
    }

    const eligibility = json?.eligibility_grade ?? "Unknown";
    const priority = json?.priority_grade ?? "Unknown";

    const badge = (text, cls) => `<span class="chip ${cls}">${text}</span>`;

    container.innerHTML = `
      <h4>Grading Result</h4>
      <div class="grading-row">
        <div class="grading-meta">
          <div>${badge("Eligibility", "chip-muted")} ${badge(
      eligibility,
      eligibility.toLowerCase().includes("accept")
        ? "chip-success"
        : "chip-warning"
    )}</div>
          <div style="margin-top:0.5rem">${badge(
            "Priority",
            "chip-muted"
          )} ${badge(
      priority,
      priority.toLowerCase().includes("p1") ? "chip-danger" : "chip-info"
    )}</div>
        </div>
        <div class="grading-reasoning">
          <details open>
            <summary>Reasoning</summary>
            <div class="reasoning-text">${(
              reasoning || "No reasoning provided."
            )
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/\n/g, "<br>")}</div>
          </details>
        </div>
      </div>
      ${
        json
          ? `<div class="json-viewer" style="margin-top:1rem"><pre>${JSON.stringify(
              json,
              null,
              2
            )
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")}</pre></div>`
          : ""
      }
    `;
    container.style.display = "block";
  }

  renderTimelineDurations() {
    const now = Date.now();
    const setDur = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      const t = this.stepTimers[key];
      if (!t) return;
      const ms = (t.end || now) - t.start;
      el.textContent = `${(ms / 1000).toFixed(1)}s${t.end ? "" : " (running)"}`;
    };
    setDur("t-queued", "queued");
    setDur("t-received", "received");
    setDur("t-sanitizing", "sanitizing");
    setDur("t-sanitized", "sanitized");
    setDur("t-grading_started", "grading_started");
    setDur("t-grading_completed", "grading_completed");
    setDur("t-reporting_started", "reporting_started");
    setDur("t-reporting_completed", "reporting_completed");
    setDur("t-completed", "completed");
  }

  showLoadingOverlay(show) {
    const overlay = document.getElementById("loading-overlay");
    if (!overlay) return; // Overlay removed; no-op
    overlay.style.display = show ? "flex" : "none";
  }

  updateLoadingMessage(message) {
    const details = document.getElementById("loading-details");
    if (details) {
      details.textContent = message;
    }
  }

  displayResults() {
    if (!this.currentResults) return;

    // Update status panel
    this.updateStatusPanel();

    // Populate raw LLM output tab
    this.populateRawTab();

    // Populate sanitized data tab
    this.populateSanitizedTab();
  }

  updateStatusPanel() {
    const statusPanel = document.getElementById("status-panel");
    const data = this.currentResults;

    let statusClass = "status-success";
    let statusIcon = "✅";
    let statusText = `Processing completed successfully`;

    statusPanel.className = `status-panel ${statusClass}`;
    statusPanel.innerHTML = `
            <div style="display: flex; align-items: center; gap: 0.5rem;">
                <span style="font-size: 1.2rem;">${statusIcon}</span>
                <div>
                    <strong>${statusText}</strong>
                    <br>
                    <small>Referral ID: ${data.referralId || "N/A"}</small>
                </div>
            </div>
        `;
  }

  populateSanitizedTab() {
    const jsonViewer = document.getElementById("sanitized-json");

    // Display only the sanitized content from LLM processing
    let sanitizedData = {};
    if (
      this.currentResults.finalResults &&
      this.currentResults.finalResults.sanitized_content
    ) {
      sanitizedData = this.currentResults.finalResults.sanitized_content;
    } else if (this.currentResults.sanitizedContent) {
      sanitizedData = this.currentResults.sanitizedContent;
    } else {
      sanitizedData = { message: "No sanitized data available" };
    }

    if (typeof sanitizedData === "string") {
      jsonViewer.textContent = sanitizedData;
    } else {
      jsonViewer.textContent = JSON.stringify(sanitizedData, null, 2);
    }
  }

  populateRawTab() {
    const rawJson = document.getElementById("raw-json");

    // Display the complete raw LLM output
    let rawData = this.currentResults;

    // If we have final results from the complete pipeline, show that
    if (this.currentResults.finalResults) {
      rawData = this.currentResults.finalResults;
    }

    rawJson.textContent = JSON.stringify(rawData, null, 2);
  }

  showResultsSection() {
    document.getElementById("results-section").style.display = "block";
    document
      .getElementById("results-section")
      .scrollIntoView({ behavior: "smooth" });
  }

  switchTab(tabName) {
    // Remove active class from all tabs and panes
    document
      .querySelectorAll(".tab-btn")
      .forEach((btn) => btn.classList.remove("active"));
    document
      .querySelectorAll(".tab-pane")
      .forEach((pane) => pane.classList.remove("active"));

    // Add active class to selected tab and pane
    document.querySelector(`[data-tab="${tabName}"]`).classList.add("active");
    document.getElementById(`${tabName}-tab`).classList.add("active");
  }

  resetApp() {
    this.selectedFile = null;
    this.selectedDemoFile = null;
    this.currentResults = null;

    // Hide sections
    document.getElementById("options-panel").style.display = "none";
    document.getElementById("results-section").style.display = "none";

    // Reset form
    document.getElementById("extract-only-option").checked = false;
    document.getElementById("ruleset-select").selectedIndex = 0;

    // Scroll to top
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async exportResults() {
    if (!this.currentResults) return;

    try {
      const dataStr = JSON.stringify(this.currentResults, null, 2);
      const dataUri =
        "data:application/json;charset=utf-8," + encodeURIComponent(dataStr);

      const exportFileDefaultName = `referral-results-${
        this.currentResults.referralId || "unknown"
      }-${Date.now()}.json`;

      const linkElement = document.createElement("a");
      linkElement.setAttribute("href", dataUri);
      linkElement.setAttribute("download", exportFileDefaultName);
      linkElement.click();
    } catch (error) {
      console.error("Error exporting results:", error);
      this.showError("Error exporting results: " + error.message);
    }
  }

  showError(message) {
    // Create a simple error notification
    const errorDiv = document.createElement("div");
    errorDiv.className = "error-notification";
    errorDiv.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #fee2e2;
            border: 1px solid #fecaca;
            color: #dc2626;
            padding: 1rem;
            border-radius: 8px;
            z-index: 1001;
            max-width: 400px;
            box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
        `;
    errorDiv.innerHTML = `
            <div style="display: flex; align-items: center; gap: 0.5rem;">
                <span style="font-size: 1.2rem;">❌</span>
                <div>
                    <strong>Error</strong><br>
                    ${message}
                </div>
            </div>
        `;

    document.body.appendChild(errorDiv);

    // Remove after 5 seconds
    setTimeout(() => {
      if (errorDiv.parentNode) {
        errorDiv.parentNode.removeChild(errorDiv);
      }
    }, 5000);
  }

  showSuccessMessage(message) {
    // Create a success notification
    const successDiv = document.createElement("div");
    successDiv.className = "success-notification";
    successDiv.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #f0fdf4;
            border: 1px solid #bbf7d0;
            color: #166534;
            padding: 1rem;
            border-radius: 8px;
            z-index: 1001;
            max-width: 400px;
            box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
        `;
    successDiv.innerHTML = `
            <div style="display: flex; align-items: center; gap: 0.5rem;">
                <span style="font-size: 1.2rem;">✅</span>
                <div>
                    <strong>Success</strong><br>
                    ${message}
                </div>
            </div>
        `;

    document.body.appendChild(successDiv);

    // Remove after 3 seconds
    setTimeout(() => {
      if (successDiv.parentNode) {
        successDiv.parentNode.removeChild(successDiv);
      }
    }, 3000);
  }

  showEmailModal() {
    if (!this.currentResults) {
      this.showError("No results to email. Please process a PDF first.");
      return;
    }

    const modal = document.getElementById("email-modal");
    const subjectInput = document.getElementById("email-subject");
    
    // Set default subject
    const referralId = this.currentResults.referralId || "Unknown";
    subjectInput.value = `Referral Grading Results - ${referralId}`;
    
    modal.style.display = "flex";
    
    // Focus on email input
    document.getElementById("email-address").focus();
  }

  hideEmailModal() {
    const modal = document.getElementById("email-modal");
    modal.style.display = "none";
    
    // Clear form
    document.getElementById("email-address").value = "";
    document.getElementById("email-subject").value = "";
    document.getElementById("email-message").value = "";
  }

  async sendEmail() {
    const emailAddress = document.getElementById("email-address").value.trim();
    const subject = document.getElementById("email-subject").value.trim();
    const message = document.getElementById("email-message").value.trim();

    if (!emailAddress) {
      this.showError("Please enter an email address.");
      return;
    }

    if (!this.isValidEmail(emailAddress)) {
      this.showError("Please enter a valid email address.");
      return;
    }

    try {
      // Show loading state
      const sendBtn = document.getElementById("email-send-btn");
      const originalText = sendBtn.textContent;
      sendBtn.textContent = "Sending...";
      sendBtn.disabled = true;

      // Prepare email data
      const emailData = {
        to: emailAddress,
        subject: subject || `Referral Grading Results - ${this.currentResults.referralId}`,
        message: message,
        results: this.currentResults
      };

      // Send email via main process
      const result = await window.electronAPI.sendEmail(emailData);
      
      if (result.success) {
        this.showSuccessMessage("Email sent successfully!");
        this.hideEmailModal();
      } else {
        this.showError(`Failed to send email: ${result.error}`);
      }

    } catch (error) {
      console.error("Error sending email:", error);
      this.showError("Error sending email: " + error.message);
    } finally {
      // Reset button state
      const sendBtn = document.getElementById("email-send-btn");
      sendBtn.textContent = originalText;
      sendBtn.disabled = false;
    }
  }

  isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  cleanup() {
    if (this.processingUpdateCleanup) {
      this.processingUpdateCleanup();
    }
  }

  formatDate(dateString) {
    if (!dateString) return "N/A";
    try {
      return new Date(dateString).toLocaleString();
    } catch (error) {
      return dateString;
    }
  }
}

// Initialize the app when DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  new PDFProcessorApp();
});
