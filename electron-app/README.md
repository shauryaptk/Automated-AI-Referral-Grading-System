# Referral PDF Processor - Electron App

A desktop application built with Electron for processing medical referral PDFs using the existing Python-based processing pipeline.

## Features

- 📄 **PDF Upload**: Drag & drop or select PDF files for processing
- 🧪 **Demo Files**: Quick access to sample referral documents
- ⚙️ **Processing Options**: Configure rulesets and extraction modes
- 📊 **Results Visualization**: View sanitized JSON output and processing summaries
- 💾 **Export Results**: Save processing results as JSON files
- 🎨 **Modern UI**: Clean, responsive interface with real-time feedback

## Quick Start

### Prerequisites

- Node.js (v18 or higher)
- Docker and Docker Compose
- The main project's Docker services running (`docker compose up`)

### Installation

1. Make sure the main project's Docker services are running:
   ```bash
   # From the main project directory
   docker compose up -d
   ```

2. Navigate to the electron-app directory:
   ```bash
   cd electron-app
   ```

3. Install dependencies:
   ```bash
   npm install
   ```

4. Start the development server:
   ```bash
   npm start
   ```

## Development Scripts

- `npm start` - Run the app in development mode
- `npm run dev` - Run with nodemon for auto-restart during development
- `npm run build-mac` - Build for macOS
- `npm run build-win` - Build for Windows
- `npm run build-linux` - Build for Linux
- `npm run dist` - Build for all platforms

## How It Works

1. **File Selection**: Users can select from available demo files (file upload feature can be added later)
2. **Configuration**: Choose processing options like rulesets (e.g., bariatric_surgery_v1) or extraction-only mode
3. **Processing**: The app executes the Python `process_referral_pdf.py` script within the existing Docker container using `docker compose exec`
4. **Results Display**: Shows processed data in multiple views:
   - **Summary**: Key metrics and patient information (sanitized)
   - **Sanitized Data**: JSON view of processed medical data with PII removed
   - **Raw Output**: Complete processing results

## Architecture

The Electron app consists of:

- **Main Process** (`main.js`): Handles window management and IPC with Docker containers
- **Renderer Process** (`renderer/`): Frontend HTML/CSS/JS for the user interface
- **Preload Script** (`preload.js`): Secure bridge between main and renderer processes
- **Docker Integration**: Executes scripts in existing extraction container via `docker compose exec`

## Integration with Main Project

The Electron app integrates seamlessly with the existing referral processing system:

- Uses the same `process_referral_pdf.py` script
- Supports all existing rulesets and processing modes
- Accesses demo files from the `referral-data/` directory
- Maintains compatibility with the message queue system (when not in dry-run mode)

## File Structure

```
electron-app/
├── main.js              # Main Electron process
├── preload.js           # Security bridge
├── package.json         # Dependencies and scripts
├── renderer/            # Frontend files
│   ├── index.html      # Main UI
│   ├── styles.css      # Styling
│   └── renderer.js     # Frontend logic
└── README.md           # This file
```

## Security Features

- Context isolation enabled
- Node.js integration disabled in renderer
- Secure IPC communication through preload script
- File system access controlled through main process

## Future Enhancements

- Real-time processing status updates
- Batch PDF processing
- Integration with the full message queue pipeline
- Advanced result filtering and search
- PDF preview functionality
- Processing history and logs
- Dark mode support

## Troubleshooting

### Common Issues

1. **Python script not found**: Ensure you're running from the correct directory and Python dependencies are installed
2. **Demo files not loading**: Check that the `referral-data/` directory exists in the parent project
3. **Processing fails**: Verify Python environment and script permissions

### Debug Mode

Run the app with development tools:
```bash
NODE_ENV=development npm start
```

This enables the Chrome DevTools for debugging the renderer process.

## Contributing

When making changes to the Electron app:

1. Test both file upload and demo file processing
2. Ensure all processing options work correctly
3. Verify results display properly in all tabs
4. Test export functionality
5. Check responsive design on different screen sizes