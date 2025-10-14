const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("fs");
const { spawn } = require("child_process");
const express = require("express");
const FormData = require("form-data");
const http = require("http");

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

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
        preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      },
      show: false, // Don't show until ready
      icon: path.join(__dirname, "assets", "icon.png"), // Optional: add app icon
    });

    // Load the app
    this.mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);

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
          const projectRoot = path.resolve(__dirname, "..", "..", "..");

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
            const projectRoot = path.resolve(__dirname, "..", "..", "..");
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
        const projectRoot = path.resolve(__dirname, "..", "..", "..");
        const demoPath = path.join(projectRoot, "referral-data");

        if (!fs.existsSync(demoPath)) {
          return { success: false, message: "Demo data directory not found" };
        }

        const files = [];
        
        // Get PDF files from main directory
        const mainFiles = fs
          .readdirSync(demoPath)
          .filter((file) => file.toLowerCase().endsWith(".pdf"))
          .map((file) => ({
            name: file,
            path: path.join(demoPath, file),
          }));
        
        files.push(...mainFiles);
        
        // Get PDF files from Unstructured Referrals subdirectory
        const unstructuredPath = path.join(demoPath, "Unstructured Referrals");
        if (fs.existsSync(unstructuredPath)) {
          const unstructuredFiles = fs
            .readdirSync(unstructuredPath)
            .filter((file) => file.toLowerCase().endsWith(".pdf"))
            .map((file) => ({
              name: `Unstructured Referrals/${file}`,
              path: path.join(unstructuredPath, file),
            }));
          
          files.push(...unstructuredFiles);
        }

        return { success: true, files };
      } catch (error) {
        return { success: false, error: error.message };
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

  async initialize() {
    // Set up IPC handlers
    this.setupIPCHandlers();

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
