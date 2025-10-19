import React from 'react';
import { useProcessing } from '../hooks/useProcessing.js';
import Header from './Header.jsx';
import UploadSection from './UploadSection.jsx';
import ProcessingOptions from './ProcessingOptions.jsx';
import ResultsSection from './ResultsSection.jsx';

/**
 * Main Electron app component for PDF referral processing.
 * Manages file selection, processing options, and results display.
 */
function App() {
  // Get all state and actions from processing hook
  const {
    // State - file selection and UI visibility
    selectedFile,
    selectedDemoFile,
    currentResults,
    showOptionsPanel,
    showResults,
    demoFiles,
    isLoading,
    loadingMessage,
    activeTab,
    extractOnly,
    selectedRuleset,
    stepTimers,
    stepOutputs,
    stepOrder,

    // Actions - user interactions
    setActiveTab,
    setExtractOnly,
    setSelectedRuleset,
    selectFile,
    selectDemoFile,
    processSelectedFile,
    resetApp,
    exportResults,

    // Computed values - timing calculations
    getStepDuration,
    getTotalElapsed,
  } = useProcessing();

  return (
    <div className="app-container">
      {/* App header with logo and title */}
      <Header />
      
      <main className="main-content">
        {/* File selection section (local or demo files) */}
        <UploadSection 
          demoFiles={demoFiles}
          selectFile={selectFile}
          selectDemoFile={selectDemoFile}
          selectedDemoFile={selectedDemoFile}
          selectedFile={selectedFile}
        />

        {/* Processing configuration (extract-only mode and ruleset selection) */}
        <ProcessingOptions 
          showOptionsPanel={showOptionsPanel}
          extractOnly={extractOnly}
          setExtractOnly={setExtractOnly}
          selectedRuleset={selectedRuleset}
          setSelectedRuleset={setSelectedRuleset}
          selectedFile={selectedFile}
          selectedDemoFile={selectedDemoFile}
          processSelectedFile={processSelectedFile}
        />

        {/* Results display with timing and tabbed output views */}
        <ResultsSection 
          showResults={showResults}
          isLoading={isLoading}
          loadingMessage={loadingMessage}
          currentResults={currentResults}
          stepOrder={stepOrder}
          stepTimers={stepTimers}
          getStepDuration={getStepDuration}
          getTotalElapsed={getTotalElapsed}
          stepOutputs={stepOutputs}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          resetApp={resetApp}
          exportResults={exportResults}
        />
      </main>
    </div>
  );
}

export default App;