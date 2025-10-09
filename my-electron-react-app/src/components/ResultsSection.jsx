import React from 'react';
import ProcessingStatus from './ProcessingStatus.jsx';
import StepTimeline from './StepTimeline.jsx';
import GradingCard from './GradingCard.jsx';
import ResultsTabs from './ResultsTabs.jsx';
import './ResultsSection.css';
import './shared.css';

const ResultsSection = ({
  showResults,
  isLoading,
  loadingMessage,
  currentResults,
  stepOrder,
  stepTimers,
  getStepDuration,
  getTotalElapsed,
  stepOutputs,
  activeTab,
  setActiveTab,
  resetApp,
  exportResults
}) => {
  if (!showResults) return null;

  return (
    <section className="results-section">
      <h2>📊 Processing Results</h2>

      {/* Processing Status */}
      <ProcessingStatus 
        isLoading={isLoading}
        loadingMessage={loadingMessage}
        currentResults={currentResults}
      />

      {/* Live Step Timeline */}
      <StepTimeline 
        stepOrder={stepOrder}
        stepTimers={stepTimers}
        getStepDuration={getStepDuration}
        getTotalElapsed={getTotalElapsed}
      />

      {/* Grading Result Card */}
      <GradingCard stepOutputs={stepOutputs} />

      {/* Results Tabs */}
      <ResultsTabs 
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        stepOutputs={stepOutputs}
        currentResults={currentResults}
      />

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
  );
};

export default ResultsSection;