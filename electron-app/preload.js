const { contextBridge, ipcRenderer } = require("electron");

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld("electronAPI", {
  // File operations
  selectPdfFile: () => ipcRenderer.invoke("select-pdf-file"),

  // PDF processing
  processPdf: (filePath, options) =>
    ipcRenderer.invoke("process-pdf", filePath, options),
  startApiProcessing: (params) => ipcRenderer.invoke("api-process-pdf", params),

  // Demo data
  getDemoPdfs: () => ipcRenderer.invoke("get-demo-pdfs"),

  // Email functionality
  sendEmail: (emailData) => ipcRenderer.invoke("send-email", emailData),

  // Utility functions
  platform: process.platform,

  // Event listeners
  onProcessingUpdate: (callback) => {
    ipcRenderer.on("processing-update", (event, data) => callback(data));
    // Return a cleanup function
    return () => ipcRenderer.removeListener("processing-update", callback);
  },
  onApiEvent: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on("api-event", handler);
    return () => ipcRenderer.removeListener("api-event", handler);
  },
});
