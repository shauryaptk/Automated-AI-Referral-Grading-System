const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
    // File operations
    selectPdfFile: () => ipcRenderer.invoke('select-pdf-file'),
    
    // PDF processing
    processPdf: (filePath, options) => ipcRenderer.invoke('process-pdf', filePath, options),
    
    // Demo data
    getDemoPdfs: () => ipcRenderer.invoke('get-demo-pdfs'),
    
    // Utility functions
    platform: process.platform,
    
    // Event listeners
    onProcessingUpdate: (callback) => {
        ipcRenderer.on('processing-update', (event, data) => callback(data));
        // Return a cleanup function
        return () => ipcRenderer.removeListener('processing-update', callback);
    }
});