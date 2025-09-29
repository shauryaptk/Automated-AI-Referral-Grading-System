// Utility functions for processing logic

export const formatDuration = (ms) => `${(ms / 1000).toFixed(1)}s`;

export const parseLlmOutput = (raw) => {
  if (!raw || typeof raw !== "string") return { reasoning: "", json: null };
  let reasoning = "";
  let jsonObj = null;

  // Extract reasoning between <think> tags
  const thinkMatch = raw.match(/<think>([\s\S]*?)<\/think>/i);
  if (thinkMatch) {
    reasoning = thinkMatch[1].trim();
  }

  // Extract JSON from fenced block or fallback to first JSON-like braces
  let jsonText = null;
  const fenceMatch = raw.match(/```json\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    jsonText = fenceMatch[1].trim();
  } else {
    const braceMatch = raw.match(/\{[\s\S]*\}/);
    if (braceMatch) jsonText = braceMatch[0];
  }
  if (jsonText) {
    try {
      jsonObj = JSON.parse(jsonText);
    } catch (_) {
      // keep null on parse failure
    }
  }
  // Fallback: if no <think> reasoning, use JSON.reasoning if present
  if (!reasoning && jsonObj && typeof jsonObj.reasoning === "string") {
    reasoning = jsonObj.reasoning;
  }
  return { reasoning, json: jsonObj };
};

export const getChipClass = (text) => {
  if (text.toLowerCase().includes("accept")) return "chip-success";
  if (text.toLowerCase().includes("p1")) return "chip-danger"; 
  return "chip-info";
};

export const exportResultsToJson = (currentResults) => {
  if (!currentResults) return;

  try {
    const dataStr = JSON.stringify(currentResults, null, 2);
    const dataUri = "data:application/json;charset=utf-8," + encodeURIComponent(dataStr);
    
    const exportFileDefaultName = `referral-results-${currentResults.referralId || "unknown"}-${Date.now()}.json`;
    
    const linkElement = document.createElement("a");
    linkElement.setAttribute("href", dataUri);
    linkElement.setAttribute("download", exportFileDefaultName);
    linkElement.click();
  } catch (error) {
    console.error("Error exporting results:", error);
    throw new Error("Error exporting results: " + error.message);
  }
};