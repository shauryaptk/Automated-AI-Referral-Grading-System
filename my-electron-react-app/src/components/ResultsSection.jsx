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
      <div className="results-header">
        <h2>Processing Results</h2>
        <p>View your PDF analysis results and export data</p>
      </div>

      <div className="results-content">
        {/* Processing Status */}
        <ProcessingStatus 
          isLoading={isLoading}
          loadingMessage={loadingMessage}
          currentResults={currentResults}
        />

        {/* Results Grid */}
        <div className="results-grid">
          {/* Live Step Timeline */}
          <StepTimeline 
            stepOrder={stepOrder}
            stepTimers={stepTimers}
            getStepDuration={getStepDuration}
            getTotalElapsed={getTotalElapsed}
          />

          {/* Grading Result Card */}
          <GradingCard stepOutputs={stepOutputs} />
        </div>

        {/* Results Tabs */}
        <div className="tabs-container">
          <ResultsTabs 
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            stepOutputs={stepOutputs}
            currentResults={currentResults}
          />
        </div>

        {/* Action Buttons */}
        {currentResults && (
          <div className="action-section">
            <div className="action-buttons">
              <button className="btn btn-secondary-modern" onClick={resetApp}>
                <span className="btn-text">
                  <strong>Process Another</strong>
                  <small>Start with new PDF</small>
                </span>
              </button>
              <button className="btn btn-primary-modern" onClick={exportResults}>
                <span className="btn-text">
                  <strong>Export Results</strong>
                  <small>Download analysis data</small>
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default ResultsSection;