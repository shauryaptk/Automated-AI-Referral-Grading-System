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
    }

    setupProcessingUpdates() {
        // Set up real-time processing updates
        this.processingUpdateCleanup = window.electronAPI.onProcessingUpdate((data) => {
            this.updateLoadingMessage(data.message);
            this.updateProgressSteps(data.stage);
            console.log(`Processing Update - Stage: ${data.stage}, Message: ${data.message}`);
        });
    }

    updateProgressSteps(stage) {
        // Reset all steps
        document.querySelectorAll('.step').forEach(step => {
            step.classList.remove('active', 'completed');
        });

        // Update based on stage
        switch(stage) {
            case 'initializing':
                document.getElementById('step-init').classList.add('active');
                break;
            case 'processing':
            case 'extracting':
                document.getElementById('step-init').classList.add('completed');
                document.getElementById('step-extract').classList.add('active');
                break;
            case 'queuing':
                document.getElementById('step-init').classList.add('completed');
                document.getElementById('step-extract').classList.add('completed');
                document.getElementById('step-queue').classList.add('active');
                break;
            case 'waiting':
                document.getElementById('step-init').classList.add('completed');
                document.getElementById('step-extract').classList.add('completed');
                document.getElementById('step-queue').classList.add('completed');
                document.getElementById('step-wait').classList.add('active');
                break;
            case 'finalizing':
            case 'complete':
                document.querySelectorAll('.step').forEach(step => {
                    step.classList.add('completed');
                });
                break;
        }
    }

    setupEventListeners() {
        // File selection
        document.getElementById('select-file-btn').addEventListener('click', () => this.selectFile());
        
        // Processing
        document.getElementById('process-btn').addEventListener('click', () => this.processSelectedFile());
        
        // Tab switching
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchTab(e.target.dataset.tab));
        });
        
        // Action buttons
        document.getElementById('process-another-btn').addEventListener('click', () => this.resetApp());
        document.getElementById('export-results-btn').addEventListener('click', () => this.exportResults());
    }

    setupDragAndDrop() {
        const uploadArea = document.getElementById('upload-area');
        
        uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadArea.classList.add('drag-over');
        });
        
        uploadArea.addEventListener('dragleave', (e) => {
            e.preventDefault();
            uploadArea.classList.remove('drag-over');
        });
        
        uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadArea.classList.remove('drag-over');
            
            const files = e.dataTransfer.files;
            if (files.length > 0 && files[0].type === 'application/pdf') {
                this.handleFileSelection(files[0].path, files[0].name);
            } else {
                this.showError('Please drop a PDF file only.');
            }
        });
    }

    async loadDemoFiles() {
        try {
            const result = await window.electronAPI.getDemoPdfs();
            const demoFilesContainer = document.getElementById('demo-files');
            
            if (result.success && result.files.length > 0) {
                demoFilesContainer.innerHTML = '';
                result.files.forEach(file => {
                    const fileItem = document.createElement('div');
                    fileItem.className = 'demo-file-item';
                    fileItem.textContent = `📄 ${file.name}`;
                    fileItem.addEventListener('click', () => this.selectDemoFile(file.name));
                    demoFilesContainer.appendChild(fileItem);
                });
            } else {
                demoFilesContainer.innerHTML = '<p class="loading">No demo files found</p>';
            }
        } catch (error) {
            console.error('Error loading demo files:', error);
            document.getElementById('demo-files').innerHTML = '<p class="loading">Error loading demo files</p>';
        }
    }

    async selectFile() {
        try {
            const result = await window.electronAPI.selectPdfFile();
            if (result.success) {
                this.handleFileSelection(result.filePath, result.fileName);
            }
        } catch (error) {
            console.error('Error selecting file:', error);
            this.showError('Error selecting file: ' + error.message);
        }
    }

    selectDemoFile(fileName) {
        this.selectedDemoFile = fileName;
        this.selectedFile = null;
        this.showOptionsPanel();
        this.updateSelectedFileInfo(fileName, 'Demo File', 'Unknown');
    }

    handleFileSelection(filePath, fileName) {
        this.selectedFile = filePath;
        this.selectedDemoFile = null;
        this.showOptionsPanel();
        
        // Get file stats if possible
        this.updateSelectedFileInfo(fileName, 'Local File', 'Unknown');
    }

    showOptionsPanel() {
        const optionsPanel = document.getElementById('options-panel');
        optionsPanel.style.display = 'block';
        optionsPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    updateSelectedFileInfo(fileName, type, size) {
        const fileInfoContainer = document.getElementById('selected-file-info');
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
            this.showError('Please select a file to process.');
            return;
        }

        const options = {
            extractOnly: document.getElementById('extract-only-option').checked,
            ruleset: document.getElementById('ruleset-select').value || null,
            useDemo: !!this.selectedDemoFile,
            demoFile: this.selectedDemoFile
        };

        this.showLoadingOverlay(true);
        this.updateLoadingMessage('Preparing to process PDF...');

        try {
            const filePath = this.selectedFile || 'demo-file';
            
            const result = await window.electronAPI.processPdf(filePath, options);
            
            this.showLoadingOverlay(false);
            
            if (result.success) {
                this.currentResults = result.data;
                this.displayResults();
                this.showResultsSection();
                this.showSuccessMessage('PDF processed successfully!');
            } else {
                this.showError('Processing failed: ' + (result.error || 'Unknown error'));
            }
            
        } catch (error) {
            this.showLoadingOverlay(false);
            console.error('Error processing PDF:', error);
            this.showError('Error processing PDF: ' + error.message);
        }
    }

    showLoadingOverlay(show) {
        const overlay = document.getElementById('loading-overlay');
        overlay.style.display = show ? 'flex' : 'none';
    }

    updateLoadingMessage(message) {
        const details = document.getElementById('loading-details');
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
        const statusPanel = document.getElementById('status-panel');
        const data = this.currentResults;
        
        let statusClass = 'status-success';
        let statusIcon = '✅';
        let statusText = `Processing completed successfully`;
        
        statusPanel.className = `status-panel ${statusClass}`;
        statusPanel.innerHTML = `
            <div style="display: flex; align-items: center; gap: 0.5rem;">
                <span style="font-size: 1.2rem;">${statusIcon}</span>
                <div>
                    <strong>${statusText}</strong>
                    <br>
                    <small>Referral ID: ${data.referralId || 'N/A'}</small>
                </div>
            </div>
        `;
    }

    populateSanitizedTab() {
        const jsonViewer = document.getElementById('sanitized-json');
        
        // Display only the sanitized content from LLM processing
        let sanitizedData = {};
        if (this.currentResults.finalResults && this.currentResults.finalResults.sanitized_content) {
            sanitizedData = this.currentResults.finalResults.sanitized_content;
        } else if (this.currentResults.sanitizedContent) {
            sanitizedData = this.currentResults.sanitizedContent;
        } else {
            sanitizedData = { message: "No sanitized data available" };
        }
        
        jsonViewer.textContent = JSON.stringify(sanitizedData, null, 2);
    }

    populateRawTab() {
        const rawJson = document.getElementById('raw-json');
        
        // Display the complete raw LLM output
        let rawData = this.currentResults;
        
        // If we have final results from the complete pipeline, show that
        if (this.currentResults.finalResults) {
            rawData = this.currentResults.finalResults;
        }
        
        rawJson.textContent = JSON.stringify(rawData, null, 2);
    }

    showResultsSection() {
        document.getElementById('results-section').style.display = 'block';
        document.getElementById('results-section').scrollIntoView({ behavior: 'smooth' });
    }

    switchTab(tabName) {
        // Remove active class from all tabs and panes
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-pane').forEach(pane => pane.classList.remove('active'));
        
        // Add active class to selected tab and pane
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
        document.getElementById(`${tabName}-tab`).classList.add('active');
    }

    resetApp() {
        this.selectedFile = null;
        this.selectedDemoFile = null;
        this.currentResults = null;
        
        // Hide sections
        document.getElementById('options-panel').style.display = 'none';
        document.getElementById('results-section').style.display = 'none';
        
        // Reset form
        document.getElementById('extract-only-option').checked = false;
        document.getElementById('ruleset-select').selectedIndex = 0;
        
        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async exportResults() {
        if (!this.currentResults) return;
        
        try {
            const dataStr = JSON.stringify(this.currentResults, null, 2);
            const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
            
            const exportFileDefaultName = `referral-results-${this.currentResults.referralId || 'unknown'}-${Date.now()}.json`;
            
            const linkElement = document.createElement('a');
            linkElement.setAttribute('href', dataUri);
            linkElement.setAttribute('download', exportFileDefaultName);
            linkElement.click();
            
        } catch (error) {
            console.error('Error exporting results:', error);
            this.showError('Error exporting results: ' + error.message);
        }
    }

    showError(message) {
        // Create a simple error notification
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-notification';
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
        const successDiv = document.createElement('div');
        successDiv.className = 'success-notification';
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

    cleanup() {
        if (this.processingUpdateCleanup) {
            this.processingUpdateCleanup();
        }
    }

    formatDate(dateString) {
        if (!dateString) return 'N/A';
        try {
            return new Date(dateString).toLocaleString();
        } catch (error) {
            return dateString;
        }
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new PDFProcessorApp();
});