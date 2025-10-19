// Application constants

export const STEP_ORDER = [
  "queued",
  "received", 
  "sanitizing",
  "sanitized",
  "grading_started", 
  "grading_completed",
  "reporting_started",
  "reporting_completed", 
  "completed",
];

export const RULESET_OPTIONS = [
  { value: "", label: "Standard LLM Processing" },
  { value: "bariatric_surgery_v1", label: "Bariatric Surgery v1" }
];

export const TIMER_UPDATE_INTERVAL = 250;

export const PROCESSING_STATES = {
  INITIALIZING: "initializing",
  PROCESSING: "processing", 
  EXTRACTING: "extracting",
  COMPLETE: "complete"
};