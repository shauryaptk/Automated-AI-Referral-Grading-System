import { useState, useEffect, useRef, useCallback } from 'react';
import { formatDuration, exportResultsToJson } from '../utils/processing.js';
import { STEP_ORDER, TIMER_UPDATE_INTERVAL, PROCESSING_STATES } from '../utils/constants.js';

export const useProcessing = () => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedDemoFile, setSelectedDemoFile] = useState(null);
  const [currentResults, setCurrentResults] = useState(null);
  const [showOptionsPanel, setShowOptionsPanel] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [demoFiles, setDemoFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [activeTab, setActiveTab] = useState("raw");
  const [extractOnly, setExtractOnly] = useState(false);
  const [selectedRuleset, setSelectedRuleset] = useState("");
  const [stepTimers, setStepTimers] = useState({});
  const [stepOutputs, setStepOutputs] = useState({});
  const [totalStart, setTotalStart] = useState(null);
  const [processingStatus, setProcessingStatus] = useState("");
  const [timerTick, setTimerTick] = useState(0);

  const timerIntervalRef = useRef(null);
  const apiEventCleanupRef = useRef(null);
  const processingUpdateCleanupRef = useRef(null);

  const stepOrder = STEP_ORDER;

  // Load demo files on hook initialization
  useEffect(() => {
    loadDemoFiles();
    setupEventListeners();
    
    return () => {
      // Cleanup event listeners
      if (apiEventCleanupRef.current) {
        apiEventCleanupRef.current();
      }
      if (processingUpdateCleanupRef.current) {
        processingUpdateCleanupRef.current();
      }
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, []);

  const setupEventListeners = () => {
    if (window.electronAPI) {
      // Set up processing updates
      processingUpdateCleanupRef.current = window.electronAPI.onProcessingUpdate((data) => {
        setLoadingMessage(data.message);
        console.log(`Processing Update - Stage: ${data.stage}, Message: ${data.message}`);
      });

      // Set up API events  
      apiEventCleanupRef.current = window.electronAPI.onApiEvent((evt) => {
        handleApiEvent(evt);
      });
    }
  };

  const loadDemoFiles = async () => {
    try {
      if (!window.electronAPI) return;
      
      const result = await window.electronAPI.getDemoPdfs();
      if (result.success && result.files.length > 0) {
        setDemoFiles(result.files);
      }
    } catch (error) {
      console.error("Error loading demo files:", error);
    }
  };

  const selectFile = async () => {
    try {
      const result = await window.electronAPI.selectPdfFile();
      if (result.success) {
        setSelectedFile(result.filePath);
        setSelectedDemoFile(null);
        setShowOptionsPanel(true);
      }
    } catch (error) {
      console.error("Error selecting file:", error);
    }
  };

  const selectDemoFile = (fileName) => {
    setSelectedDemoFile(fileName);
    setSelectedFile(null);
    setShowOptionsPanel(true);
  };

  const processSelectedFile = async () => {
    if (!selectedFile && !selectedDemoFile) {
      alert("Please select a file to process.");
      return;
    }

    const params = {
      filePath: selectedFile || null,
      demoFile: selectedDemoFile || null,
      ruleset: selectedRuleset || null,
    };

    setIsLoading(true);
    setShowResults(true);
    setLoadingMessage("Preparing to process PDF...");
    prepareStreamingUI();

    try {
      const result = await window.electronAPI.startApiProcessing(params);
      if (!result.success) {
        setIsLoading(false);
        alert("API processing failed: " + (result.error || "Unknown error"));
      }
    } catch (error) {
      setIsLoading(false);
      console.error("Error processing PDF:", error);
      alert("Error processing PDF: " + error.message);
    }
  };

  const prepareStreamingUI = () => {
    setProcessingStatus(PROCESSING_STATES.INITIALIZING);
    initStepTimersUI();
  };

  const initStepTimersUI = () => {
    const now = Date.now();
    setTotalStart(now);
    setStepTimers({});
    setStepOutputs({});

    timerIntervalRef.current = setInterval(() => {
      // Update timer tick to force React re-render for live timers
      setTimerTick(prev => prev + 1);
    }, TIMER_UPDATE_INTERVAL);
  };

  const handleApiEvent = (evt) => {
    if (!evt || !evt.step) return;
    
    const step = evt.step;
    const now = Date.now();
    
    // End all previous step timers when a new step starts
    endPreviousTimers(step);
    
    // Start timer for current step if it doesn't exist
    if (!stepTimers[step]) {
      setStepTimers(prev => ({
        ...prev,
        [step]: { start: now, end: null }
      }));
    }

    if (step === "queued") setProcessingStatus(PROCESSING_STATES.PROCESSING);
    if (step === "received") setProcessingStatus(PROCESSING_STATES.EXTRACTING);
    if (step === "sanitizing") setLoadingMessage("Sanitizing extracted text...");
    if (step === "sanitized") {
      setLoadingMessage("Sanitization complete");
      setStepOutputs(prev => ({
        ...prev,
        sanitized: {
          sanitized_content: evt.sanitized_content,
          extracted_metadata: evt.extracted_metadata,
        }
      }));
    }
    if (step === "grading_started") {
      setLoadingMessage("Grading referral...");
    }
    if (step === "grading_completed") {
      setLoadingMessage("Grading complete");
      setStepOutputs(prev => ({
        ...prev,
        grading: { llm_output: evt.llm_output }
      }));
    }
    if (step === "reporting_started") {
      setLoadingMessage("Generating final report...");
    }
    if (step === "reporting_completed") {
      setLoadingMessage("Report generation complete");
    }
    if (step === "completed") {
      setIsLoading(false);
      
      // End all remaining timers including completed
      setStepTimers(prev => {
        const updated = { ...prev };
        // End all running timers
        Object.keys(updated).forEach(key => {
          if (updated[key] && !updated[key].end) {
            updated[key].end = now;
          }
        });
        // Ensure completed step exists and is ended
        if (!updated.completed) {
          updated.completed = { start: now, end: now };
        } else if (!updated.completed.end) {
          updated.completed.end = now;
        }
        return updated;
      });
      
      setCurrentResults({
        referralId: evt.ref_id,
        finalResults: {
          sanitized_content: evt.sanitized_content,
          extracted_metadata: evt.extracted_metadata,
          grading: evt.llm_output,
        },
      });
      
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    }
  };

  const endPreviousTimers = (currentStep) => {
    const idx = stepOrder.indexOf(currentStep);
    if (idx <= 0) return;
    
    const now = Date.now();
    setStepTimers(prev => {
      const updated = { ...prev };
      // End all previous steps in the order
      for (let i = 0; i < idx; i++) {
        const key = stepOrder[i];
        if (updated[key] && !updated[key].end) {
          updated[key].end = now;
        }
      }
      return updated;
    });
  };

  const resetApp = () => {
    setSelectedFile(null);
    setSelectedDemoFile(null);
    setCurrentResults(null);
    setShowOptionsPanel(false);
    setShowResults(false);
    setExtractOnly(false);
    setSelectedRuleset("");
    setIsLoading(false);
    setStepTimers({});
    setStepOutputs({});
    setTimerTick(0);
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }
  };

  const exportResults = () => {
    try {
      exportResultsToJson(currentResults);
    } catch (error) {
      alert(error.message);
    }
  };

  const getStepDuration = useCallback((stepKey) => {
    const timer = stepTimers[stepKey];
    if (!timer) return "-";
    
    // If step is ended, show the actual duration from start to end
    if (timer.end) {
      const duration = formatDuration(timer.end - timer.start);
      return duration;
    }
    
    // If step is still running, show current elapsed time
    const now = Date.now();
    const duration = formatDuration(now - timer.start);
    return duration + " (running)";
  }, [stepTimers, timerTick]);

  const getTotalElapsed = useCallback(() => {
    if (!totalStart) return "0.0s";
    
    // Calculate total as sum of all step durations
    let totalDuration = 0;
    Object.values(stepTimers).forEach(timer => {
      if (timer) {
        if (timer.end) {
          // Step is complete, use actual duration
          totalDuration += (timer.end - timer.start);
        } else {
          // Step is still running, use current elapsed time
          totalDuration += (Date.now() - timer.start);
        }
      }
    });
    
    return formatDuration(totalDuration);
  }, [totalStart, stepTimers, timerTick]);

  return {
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
    processingStatus,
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
  };
};