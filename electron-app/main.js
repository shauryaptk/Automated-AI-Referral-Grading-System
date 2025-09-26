const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
try {
  require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });
} catch (_) {}
const fs = require("fs");
const { spawn } = require("child_process");
const express = require("express");
const FormData = require("form-data");
const http = require("http");
const { Resend } = require("resend");

class ElectronApp {
  constructor() {
    this.mainWindow = null;
    this.expressServer = null;
    this.serverPort = 3001;
    this.isDev = process.env.NODE_ENV === "development";
  }

  createWindow() {
    // Create the browser window
    this.mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, "preload.js"),
      },
      show: false, // Don't show until ready
      icon: path.join(__dirname, "assets", "icon.png"), // Optional: add app icon
    });

    // Load the app
    this.mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));

    // Show window when ready to prevent visual flash
    this.mainWindow.once("ready-to-show", () => {
      this.mainWindow.show();

      if (this.isDev) {
        this.mainWindow.webContents.openDevTools();
      }
    });

    // Handle window closed
    this.mainWindow.on("closed", () => {
      this.mainWindow = null;
    });
  }

  setupIPCHandlers() {
    // Handle file selection dialog
    ipcMain.handle("select-pdf-file", async () => {
      const result = await dialog.showOpenDialog(this.mainWindow, {
        properties: ["openFile"],
        filters: [{ name: "PDF Files", extensions: ["pdf"] }],
      });

      if (!result.canceled && result.filePaths.length > 0) {
        return {
          success: true,
          filePath: result.filePaths[0],
          fileName: path.basename(result.filePaths[0]),
        };
      }

      return { success: false, message: "No file selected" };
    });

    // Handle legacy Docker-based PDF processing (kept for reference)
    ipcMain.handle("process-pdf", async (event, filePath, options = {}) => {
      return new Promise((resolve, reject) => {
        try {
          const projectRoot = path.resolve(__dirname, "..");

          // Build docker compose exec command arguments
          const dockerArgs = [
            "compose",
            "exec",
            "-T", // -T disables TTY allocation for non-interactive use
            "extraction", // Use the extraction service container
            "python",
            "/app/scripts/process_referral_pdf.py",
          ];

          // Add script arguments
          if (options.useDemo && options.demoFile) {
            dockerArgs.push("--dummy", options.demoFile);
          } else {
            // For file uploads, we need to copy the file to the container or handle path mapping
            // For now, let's focus on demo files since they're already available
            resolve({
              success: false,
              error:
                "File upload not yet implemented. Please use demo files for now.",
            });
            return;
          }

          if (options.ruleset) {
            dockerArgs.push("--ruleset", options.ruleset);
          }

          if (options.extractOnly) {
            dockerArgs.push("--extract-only");
          }
          // Remove --dry-run to allow full processing through the pipeline

          dockerArgs.push("--verbose");

          console.log(
            "Executing Docker compose command:",
            "docker",
            dockerArgs.join(" ")
          );

          // Find docker executable in common locations
          const dockerPaths = [
            "/usr/local/bin/docker",
            "/opt/homebrew/bin/docker",
            "/usr/bin/docker",
            "docker", // fallback to PATH
          ];

          let dockerExecutable = "docker";
          for (const dockerPath of dockerPaths) {
            try {
              if (fs.existsSync(dockerPath) || dockerPath === "docker") {
                dockerExecutable = dockerPath;
                break;
              }
            } catch (error) {
              // Continue to next path
            }
          }

          // Spawn Docker process with enhanced PATH
          const env = {
            ...process.env,
            PATH:
              process.env.PATH + ":/usr/local/bin:/opt/homebrew/bin:/usr/bin",
          };

          const dockerProcess = spawn(dockerExecutable, dockerArgs, {
            cwd: projectRoot,
            stdio: ["pipe", "pipe", "pipe"],
            env: env,
          });

          let stdout = "";
          let stderr = "";

          // Send initial progress update
          if (this.mainWindow && !this.mainWindow.isDestroyed()) {
            this.mainWindow.webContents.send("processing-update", {
              stage: "initializing",
              message: "Starting Docker container execution...",
            });
          }

          dockerProcess.stdout.on("data", (data) => {
            const chunk = data.toString();
            stdout += chunk;

            // Send progress updates based on output
            if (this.mainWindow && !this.mainWindow.isDestroyed()) {
              if (chunk.includes("Processing PDF:")) {
                this.mainWindow.webContents.send("processing-update", {
                  stage: "processing",
                  message: "Processing PDF document...",
                });
              } else if (chunk.includes("Successfully extracted")) {
                this.mainWindow.webContents.send("processing-update", {
                  stage: "extracting",
                  message: "Successfully extracted text from PDF",
                });
              } else if (chunk.includes("Sent to queue:")) {
                this.mainWindow.webContents.send("processing-update", {
                  stage: "queuing",
                  message: "Sent to processing pipeline - processing complete!",
                });
              }
            }
          });

          dockerProcess.stderr.on("data", (data) => {
            stderr += data.toString();
          });

          dockerProcess.on("close", (code) => {
            if (code === 0) {
              // Send completion update
              if (this.mainWindow && !this.mainWindow.isDestroyed()) {
                this.mainWindow.webContents.send("processing-update", {
                  stage: "complete",
                  message: "Processing completed successfully!",
                });
              }

              // Parse the output to extract relevant information
              const result = this.parsePythonOutput(stdout, stderr);
              resolve({
                success: true,
                data: result,
              });
            } else {
              console.error("Docker process failed:", stderr);
              resolve({
                success: false,
                error: stderr || "Process failed with code " + code,
              });
            }
          });

          dockerProcess.on("error", (error) => {
            console.error("Failed to start Docker process:", error);
            resolve({
              success: false,
              error:
                "Failed to start Docker process: " +
                error.message +
                '. Make sure Docker services are running with "docker compose up".',
            });
          });
        } catch (error) {
          console.error("Error processing PDF:", error);
          resolve({
            success: false,
            error: error.message,
          });
        }
      });
    });

    // New: Stream processing via local API (SSE over POST)
    ipcMain.handle("api-process-pdf", async (event, params) => {
      const { demoFile, ruleset, filePath } = params || {};
      return new Promise(async (resolve) => {
        try {
          const apiUrl = "http://localhost:8000/referrals";

          const form = new FormData();
          form.append("ruleset_id", ruleset || "");
          form.append("stream_form", "true");

          // Prefer demo file from repo
          let fileBuffer;
          let fileName = "document.pdf";
          if (demoFile) {
            const projectRoot = path.resolve(__dirname, "..");
            const demoPath = path.join(projectRoot, "referral-data", demoFile);
            fileBuffer = fs.readFileSync(demoPath);
            fileName = path.basename(demoPath);
          } else if (filePath && fs.existsSync(filePath)) {
            fileBuffer = fs.readFileSync(filePath);
            fileName = path.basename(filePath);
          } else {
            resolve({ success: false, error: "No file provided" });
            return;
          }
          form.append("file", fileBuffer, {
            filename: fileName,
            contentType: "application/pdf",
          });

          const headers = form.getHeaders({ Accept: "text/event-stream" });

          const req = http.request(
            apiUrl,
            {
              method: "POST",
              headers,
            },
            (res) => {
              res.setEncoding("utf8");
              let buffer = "";
              res.on("data", (chunk) => {
                buffer += chunk;
                const parts = buffer.split("\n\n");
                buffer = parts.pop();
                for (const part of parts) {
                  const line = part.trim();
                  if (!line) continue;
                  if (line.startsWith("data:")) {
                    const jsonStr = line.slice(5).trim();
                    try {
                      const evt = JSON.parse(jsonStr);
                      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
                        this.mainWindow.webContents.send("api-event", evt);
                      }
                    } catch (_) {}
                  }
                }
              });
              res.on("end", () => resolve({ success: true }));
            }
          );
          req.on("error", (err) =>
            resolve({ success: false, error: err.message })
          );
          form.pipe(req);
        } catch (e) {
          resolve({ success: false, error: e.message });
        }
      });
    });

    // Get list of demo PDFs
    ipcMain.handle("get-demo-pdfs", async () => {
      try {
        const projectRoot = path.resolve(__dirname, "..");
        const demoPath = path.join(projectRoot, "referral-data");

        if (!fs.existsSync(demoPath)) {
          return { success: false, message: "Demo data directory not found" };
        }

        const files = fs
          .readdirSync(demoPath)
          .filter((file) => file.toLowerCase().endsWith(".pdf"))
          .map((file) => ({
            name: file,
            path: path.join(demoPath, file),
          }));

        return { success: true, files };
      } catch (error) {
        return { success: false, error: error.message };
      }
    });

    // Handle email sending
    ipcMain.handle("send-email", async (event, emailData) => {
      const { to, subject, message, results } = emailData || {};

      // Basic validation
      if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        return { success: false, error: "Invalid recipient email address" };
      }

      const logoUrl = "https://i.imgur.com/lc1Xx1a.png"
      // Build content
      const text = this.formatEmailContent(results, message);
      const html = text
        .split("\n")
        .map((line) => `<p>${line.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`)
        .join("") + `
        <br>
        <div style="width:100%;text-align:center;margin-top:32px;">
          <img src="${logoUrl}" alt="Health New Zealand" style="width:100%;max-width:600px;height:auto;display:block;margin:0 auto;border-radius:8px;"/>
        </div>`;

      // Require API key
      const apiKey = process.env.RESEND_API_KEY;
      if (!apiKey) {
        console.error("Resend: Missing RESEND_API_KEY env var");
        return { success: false, error: "Server missing RESEND_API_KEY" };
      }

      // Sender
      const from = process.env.EMAIL_FROM || "referral-grades <noreply@tikstock.live>";

      try {
        const resend = new Resend(apiKey);

        console.log("Sending email via Resend →", { to, from, subject });
        const response = await resend.emails.send({
          from,
          to: [to],
          subject,
          text,
          html,
        });

        console.log("Resend response:", response);

        if (response?.data?.id) {
          return { success: true, messageId: response.data.id };
        }
        const errMsg = response?.error?.message || "Unknown error from Resend";
        return { success: false, error: errMsg };
      } catch (err) {
        console.error("Resend send error:", err);
        if (String(err?.message || "").includes("Cannot find module 'resend'")) {
          return { success: false, error: "Resend SDK not installed. Run: npm i resend" };
        }
        return { success: false, error: err.message || String(err) };
      }
    });
  }

  parsePythonOutput(stdout, stderr) {
    // Extract relevant information from Python script output
    const lines = stdout.split("\n");
    let referralId = "";
    let status = "Processing Complete";

    // Look for the JSON output section
    let jsonStartIndex = -1;
    let jsonEndIndex = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Extract referral ID
      if (line.includes("Referral ID:")) {
        referralId = line.split("Referral ID:")[1]?.trim() || "";
      }

      // Update status based on output
      if (
        line.includes("Processing completed successfully") ||
        line.includes("COMPLETE PROCESSING RESULTS")
      ) {
        status = "Successfully Processed";
      } else if (
        line.includes("Processing failed") ||
        line.includes("timed out")
      ) {
        status = "Processing Failed";
      }

      // Find JSON output boundaries - look for the structured output
      if (line.includes("COMPLETE PROCESSING RESULTS")) {
        // Skip the separator line and find the JSON start
        for (let j = i + 1; j < lines.length; j++) {
          if (lines[j].trim().startsWith("{")) {
            jsonStartIndex = j;
            break;
          }
        }
      } else if (jsonStartIndex > -1 && line.includes("====")) {
        jsonEndIndex = i;
        break;
      }
    }

    // Try to parse the actual JSON results
    let actualResults = null;
    if (jsonStartIndex > -1 && jsonEndIndex > -1) {
      const jsonLines = lines.slice(jsonStartIndex, jsonEndIndex);
      const jsonString = jsonLines.join("\n").trim();

      try {
        actualResults = JSON.parse(jsonString);
        console.log("Successfully parsed complete results:", actualResults);

        // Extract the final report data if available
        const finalReport = actualResults.final_report;

        return {
          referralId: actualResults.ref_id || referralId,
          status:
            actualResults.status === "completed"
              ? "Successfully Processed"
              : actualResults.status,
          extractionSummary: {
            charactersExtracted: actualResults.extracted_text_length || 0,
            preview: actualResults.extraction_preview || "",
          },
          sanitizedContent: finalReport ? finalReport.sanitized_content : null,
          finalResults: finalReport,
          rawLLMOutput: actualResults,
          metadata: {
            processedAt: new Date().toISOString(),
            extractionMethod: "Complete LLM Pipeline",
            processingTime: actualResults.processing_time,
            pipelineStatus: "Complete",
          },
        };
      } catch (error) {
        console.error("Failed to parse JSON results:", error);
        console.log("JSON string was:", jsonString);
      }
    }

    // Fallback parsing if JSON extraction failed
    console.log("Falling back to basic parsing");

    // Create the response structure with available data
    const processedData = {
      referralId,
      status,
      extractionSummary: {
        charactersExtracted: 0,
        preview: "",
      },
      sanitizedContent: {
        message: "Processing completed but structured results not available",
        note: "Check the raw output tab for detailed information",
      },
      rawLLMOutput: {
        message: "Raw pipeline output",
        stdout:
          stdout.substring(0, 1000) +
          (stdout.length > 1000 ? "...[truncated]" : ""),
      },
      metadata: {
        processedAt: new Date().toISOString(),
        extractionMethod: "End-to-end Pipeline Processing",
        processingTime: "Full pipeline execution",
        pipelineStatus: "Complete",
      },
    };

    return processedData;
  }

  formatEmailContent(results, additionalMessage) {
    const { referralId, finalResults } = results;
    
    // Parse grading results and format as plain text
    let gradingInfo = "No grading information available";
    if (finalResults && finalResults.grading) {
      try {
        const extracted = this.extractJsonFromText(finalResults.grading) || finalResults.grading;
        const gradingData = JSON.parse(extracted);
        
        // Format eligibility with clear status
        const eligibility = gradingData.eligibility_grade || "Unknown";
        const eligibilityStatus = this.getEligibilityStatus(eligibility);
        
        // Format priority with clear level
        const priority = gradingData.priority_grade || "Unknown";
        const priorityLevel = this.getPriorityLevel(priority);
        
        // Format reasoning with proper line breaks
        const reasoning = gradingData.reasoning || "No reasoning provided";
        const formattedReasoning = reasoning.replace(/\n/g, '\n   ');
        
        gradingInfo = `
ELIGIBILITY DECISION: ${eligibilityStatus}
PRIORITY LEVEL: ${priorityLevel}

CLINICAL REASONING:
   ${formattedReasoning}

${gradingData.criteria_analysis ? `CRITERIA ANALYSIS:
   ${gradingData.criteria_analysis.replace(/\n/g, '\n   ')}` : ''}

${gradingData.missing_information ? `MISSING INFORMATION:
   ${gradingData.missing_information.replace(/\n/g, '\n   ')}` : ''}
        `.trim();
      } catch (e) {
        // If JSON parsing fails, try extracting and parsing again; otherwise format raw
        try {
          const cleaned = this.stripCodeFences(finalResults.grading);
          const extracted = this.extractJsonFromText(cleaned) || cleaned;
          const parsed = JSON.parse(extracted);
          const eligibility = parsed.eligibility_grade || "Unknown";
          const eligibilityStatus = this.getEligibilityStatus(eligibility);
          const priorityLevel = this.getPriorityLevel(parsed.priority_grade || "Unknown");
          const formattedReasoning = (parsed.reasoning || "No reasoning provided").replace(/\n/g, '\n   ');
          gradingInfo = `
ELIGIBILITY DECISION: ${eligibilityStatus}
PRIORITY LEVEL: ${priorityLevel}

CLINICAL REASONING:
   ${formattedReasoning}

${parsed.criteria_analysis ? `CRITERIA ANALYSIS:\n   ${parsed.criteria_analysis.replace(/\n/g, '\n   ')}` : ''}

${parsed.missing_information ? `MISSING INFORMATION:\n   ${parsed.missing_information.replace(/\n/g, '\n   ')}` : ''}
          `.trim();
        } catch (_) {
          gradingInfo = this.formatRawGradingContent(finalResults.grading);
        }
      }
    }
    
    return `
REFERRAL GRADING RESULTS
========================

Referral ID: ${referralId}
Processed: ${new Date().toLocaleString()}

${gradingInfo}

${additionalMessage ? `\nADDITIONAL NOTES:\n${additionalMessage}` : ''}

---
This email was generated by the Referral Grading System.
    `.trim();
  }

  getEligibilityStatus(eligibility) {
    const statusMap = {
      'Accept': 'ACCEPTED',
      'Decline': 'DECLINED', 
      'Manual Review': 'MANUAL REVIEW REQUIRED'
    };
    return statusMap[eligibility] || `❓ ${eligibility.toUpperCase()}`;
  }

  getPriorityLevel(priority) {
    if (!priority) return 'NOT APPLICABLE';
    const normalized = String(priority)
      .replace(/_/g, ' ')
      .replace(/-/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (normalized.includes('p1')) return 'PRIORITY 1 - URGENT';
    if (normalized.includes('p2')) return 'PRIORITY 2 - SEMI-URGENT';
    if (normalized.includes('p3')) return 'PRIORITY 3 - ROUTINE';
    if (normalized === 'n/a' || normalized === 'na' || normalized === 'not applicable') return 'NOT APPLICABLE';
    return `❓ ${priority.toString().toUpperCase()}`;
  }

  formatRawGradingContent(rawContent) {
    // If we can't parse as JSON, try to extract key information from raw text
    const cleaned = this.stripCodeFences(rawContent);
    const lines = cleaned.split('\n').filter(line => line.trim());
    let formatted = '';
    
    lines.forEach((line, index) => {
      if (line.trim()) {
        formatted += `${line.trim()}\n`;
      }
    });
    
    return formatted.trim();
  }

  stripCodeFences(text) {
    if (!text) return '';
    // Remove triple backtick fences and optional language hint
    return String(text)
      .replace(/```\s*json\s*/gi, '')
      .replace(/```/g, '')
      .trim();
  }

  extractJsonFromText(text) {
    if (!text) return null;
    const str = String(text);
    // Try code-fenced JSON first
    const fenceMatch = str.match(/```\s*json\s*([\s\S]*?)```/i) || str.match(/```([\s\S]*?)```/);
    if (fenceMatch && fenceMatch[1]) {
      return fenceMatch[1].trim();
    }
    // Fallback: find first { ... last }
    const firstBrace = str.indexOf('{');
    const lastBrace = str.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      return str.slice(firstBrace, lastBrace + 1);
    }
    return null;
  }

  setupExpressServer() {
    const app = express();
    app.use(express.json());
    app.use(express.static(path.join(__dirname, "renderer")));

    // Serve the main HTML file
    app.get("/", (req, res) => {
      res.sendFile(path.join(__dirname, "renderer", "index.html"));
    });

    // API endpoint for health check
    app.get("/api/health", (req, res) => {
      res.json({ status: "OK", timestamp: new Date().toISOString() });
    });

    this.expressServer = app.listen(this.serverPort, () => {
      console.log(`Express server running on port ${this.serverPort}`);
    });
  }

  async initialize() {
    // Set up IPC handlers
    this.setupIPCHandlers();

    // Express server is not required; Electron talks directly to FastAPI
    // this.setupExpressServer();

    // Create main window
    this.createWindow();
  }

  cleanup() {
    if (this.expressServer) {
      this.expressServer.close();
    }
  }
}

// App event handlers
const electronApp = new ElectronApp();

app.whenReady().then(() => {
  electronApp.initialize();
});

app.on("window-all-closed", () => {
  electronApp.cleanup();
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    electronApp.createWindow();
  }
});

// Handle app quit
app.on("before-quit", () => {
  electronApp.cleanup();
});
