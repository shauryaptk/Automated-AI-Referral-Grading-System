import React, { useState, useEffect } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';

interface PDFViewerProps {
  requestId: string;
  onClose: () => void;
}

/**
 * PDF viewer component that fetches and displays the original referral PDF.
 * Retrieves signed URL from backend and renders PDF in iframe.
 */
export const PDFViewer: React.FC<PDFViewerProps> = ({ requestId, onClose }) => {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchPDF = async () => {
      try {
        setLoading(true);
        setError(null);

        // Get signed URL from API for secure PDF access
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
        const response = await fetch(`${apiUrl}/referrals/${requestId}/pdf`);
        
        // Handle error responses
        if (!response.ok) {
          if (response.status === 404) {
            throw new Error('PDF not found for this referral');
          }
          throw new Error('Failed to fetch PDF');
        }

        // Extract signed URL from response
        const data = await response.json();
        setPdfUrl(data.signed_url);
      } catch (err) {
        // Silently handle PDF loading errors
        setError(err instanceof Error ? err.message : 'Failed to load PDF');
      } finally {
        setLoading(false);
      }
    };

    fetchPDF();
  }, [requestId]);

  return (
    <div className="flex flex-col h-full">
      {/* Header with title */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-900">Original Referral PDF</h3>
      </div>

      {/* PDF viewer area with loading/error/content states */}
      <div className="flex-1 bg-gray-100">
        {/* Loading state with spinner */}
        {loading && (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          </div>
        )}

        {/* Error state with message and close button */}
        {error && (
          <div className="flex flex-col items-center justify-center h-full gap-3 px-4">
            <AlertCircle className="w-12 h-12 text-red-500" />
            <p className="text-sm text-red-600 text-center">{error}</p>
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              Close
            </button>
          </div>
        )}

        {/* PDF iframe display when loaded successfully */}
        {pdfUrl && !loading && !error && (
          <iframe
            src={pdfUrl}
            className="w-full h-full border-0"
            title="Referral PDF"
          />
        )}
      </div>
    </div>
  );
};
