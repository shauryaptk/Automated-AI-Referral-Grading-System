import React from 'react';
import { useProcessing } from '../hooks/useProcessing.js';
import Header from './Header.jsx';
import UploadSection from './UploadSection.jsx';
import ProcessingOptions from './ProcessingOptions.jsx';
import ResultsSection from './ResultsSection.jsx';
import Footer from './Footer.jsx';

function App() {
  const {
    // State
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

    // Actions
    setActiveTab,
    setExtractOnly,
    setSelectedRuleset,
    selectFile,
    selectDemoFile,
    processSelectedFile,
    resetApp,
    exportResults,

    // Computed values
    getStepDuration,
    getTotalElapsed,
  } = useProcessing();

  return (
    <div className="app-container">
      <Header />
      
      <main className="main-content">
        <UploadSection 
          demoFiles={demoFiles}
          selectFile={selectFile}
          selectDemoFile={selectDemoFile}
          selectedDemoFile={selectedDemoFile}
          selectedFile={selectedFile}
        />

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

      <Footer />
    </div>
  );
}

export default App;