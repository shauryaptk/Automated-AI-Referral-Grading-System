# Electron App - Referral Processing Desktop Application

This Electron application serves as the **ingestion point** for the referral grading pipeline. It provides a desktop interface for uploading and processing medical referral documents, simulating how the system would work in a real-world clinical environment.

## Purpose

The Electron app acts as the **front-end entry point** to the entire referral processing pipeline. In a production environment, this would be the primary interface through which healthcare staff submit referrals for automated grading and quality assessment. For this project, it serves as a mock desktop application to demonstrate:

- How referrals would be ingested into the system
- Real-time processing status and feedback
- Interactive results visualization
- Integration with the backend processing pipeline

## Architecture Overview

```text
┌─────────────────┐
│  Electron App   │ ← User uploads referral PDF
│  (This App)     │
└────────┬────────┘
         │ HTTP/IPC
         ▼
┌─────────────────┐
│  Backend API    │ ← Processes via RabbitMQ
│  (FastAPI)      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Processing     │ ← Extraction → Grading
│  Pipeline       │
└─────────────────┘
```

## Key Features

### 1. File Upload & Selection

- **Browse for Files**: Select PDF referrals from your local filesystem
- **Demo Files**: Quick access to pre-loaded sample referrals (structured and unstructured)
- File validation and type checking

### 2. Processing Options

- **Extract Only Mode**: Extract information from the referral without grading
- **Full Processing Mode**: Complete extraction and grading pipeline
- **Ruleset Selection**: Choose which grading criteria to apply

### 3. Real-Time Processing Status

- Live status updates during processing
- Step-by-step timeline visualization
- Detailed timing information for each processing stage:
  - PDF Upload
  - Text Extraction
  - Information Extraction
  - Grading
  - Report Generation

### 4. Results Visualization

Multiple views of processing results:

- **Raw Output**: Complete JSON response from the backend
- **Extracted Data**: Structured information extracted from the referral
- **Grading Results**: Quality scores and assessment details
- **Report**: Human-readable summary and recommendations

### 5. Export Functionality

- Export results as JSON for further analysis
- Preserve complete processing data including timing and outputs

## Project Structure

```text
electron-app/
├── src/
│   ├── main.js              # Electron main process (backend)
│   ├── preload.js           # Secure IPC bridge
│   ├── renderer.js          # React app entry point
│   ├── index.html           # Main HTML template
│   ├── index.css            # Global styles
│   │
│   ├── components/          # React components
│   │   ├── App.jsx          # Main application component
│   │   ├── Header.jsx       # App header with branding
│   │   ├── UploadSection.jsx       # File selection UI
│   │   ├── ProcessingOptions.jsx   # Configuration options
│   │   ├── ProcessingStatus.jsx    # Loading and status display
│   │   ├── ResultsSection.jsx      # Results container
│   │   ├── ResultsTabs.jsx         # Tabbed results view
│   │   ├── GradingCard.jsx         # Individual grade display
│   │   └── StepTimeline.jsx        # Processing timeline
│   │
│   ├── hooks/
│   │   └── useProcessing.js # Main processing logic hook
│   │
│   └── utils/
│       ├── constants.js     # App constants and configurations
│       └── processing.js    # Utility functions
│
├── webpack.*.config.js      # Webpack configurations
├── forge.config.js          # Electron Forge configuration
└── package.json             # Dependencies and scripts
```

## How It Works

### Application Flow

1. **Initialization**
   - Electron app launches and creates a browser window
   - Embedded Express server starts on port 3001
   - Demo referral files are loaded from the backend

2. **File Selection**
   - User selects a PDF file (local file or demo file)
   - Options panel appears with processing configurations

3. **Processing Request**
   - User clicks "Process File"
   - File is sent to the backend API via HTTP
   - Real-time status updates stream back via IPC (Inter-Process Communication)

4. **Backend Processing**
   - PDF is uploaded and queued in the processing pipeline
   - Text extraction service extracts content
   - NLP service extracts structured information
   - Grading service applies ruleset and generates scores
   - Report generation service creates summary

5. **Results Display**
   - Processed results are received and parsed
   - Multiple views render the data (raw, extracted, graded, report)
   - Timing information shows performance metrics
   - User can export or reset for new processing

### Key Technologies

- **Electron**: Cross-platform desktop application framework
- **React**: Component-based UI library
- **Express**: Embedded web server for API communication
- **Webpack**: Module bundler for the application
- **IPC (Inter-Process Communication)**: Secure communication between main and renderer processes

### Communication Pattern

The app uses a **dual communication approach**:

1. **HTTP Requests**: For sending files and receiving final results
2. **IPC Events**: For real-time status updates and local file operations

This is implemented through:

- `main.js` - Electron main process (handles file system, HTTP requests)
- `preload.js` - Secure bridge exposing limited APIs to renderer
- `renderer.js` - React application (UI and user interactions)

## Running the Application

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn package manager
- Backend API running (see main project README)

### Installation

```bash
cd electron-app
npm install
```

### Development Mode

```bash
npm start
```

This launches the app with:

- Hot reload enabled
- Developer tools open
- Debug logging active

### Building for Production

```bash
# Package the application
npm run package

# Create distributable installers
npm run make
```

## Configuration

### API Endpoint

The app connects to the backend API. Default configuration in `main.js`:

```javascript
const API_BASE_URL = 'http://localhost:8000'; // Backend API
const EXPRESS_PORT = 3001;                     // Embedded server
```

### Demo Files Location

Demo referrals are loaded from the backend at startup, typically from:

```text
/referral-data/*.pdf
/referral-data/Unstructured Referrals/*.pdf
```

## State Management

The application uses React hooks for state management:

- `useProcessing.js` - Central hook managing all processing state
- Local component state for UI-specific interactions
- Event-driven updates from the backend via IPC

## Security Considerations

- **Context Isolation**: Renderer process runs in isolated context
- **Preload Script**: Limited API surface exposed to renderer
- **No Node Integration**: Renderer cannot directly access Node.js APIs
- **File Path Validation**: User-selected files are validated before processing

## Future Enhancements

- **Batch Processing**: Process multiple referrals simultaneously
- **History & Caching**: Save and review past processing results
- **User Preferences**: Remember settings and configurations
- **Offline Mode**: Queue referrals for processing when backend is unavailable
- **Authentication**: User login and session management for production use

## Development Notes

This is a development/demonstration application. In production:

- Would include proper authentication and authorization
- Would have encrypted communication with the backend
- Would integrate with hospital information systems
- Would include audit logging and compliance features
- Would be packaged and signed for enterprise deployment
