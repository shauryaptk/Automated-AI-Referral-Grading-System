import React, { useState, useEffect } from 'react';
import { X, Download, Loader2, AlertCircle } from 'lucide-react';

interface PDFViewerProps {
  requestId: string;
  onClose: () => void;
}

export const PDFViewer: React.FC<PDFViewerProps> = ({ requestId, onClose }) => {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchPDF = async () => {
      try {
        setLoading(true);
        setError(null);

        // Get signed URL from API
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000';
        const response = await fetch(`${apiUrl}/referrals/${requestId}/pdf`);
        
        if (!response.ok) {
          if (response.status === 404) {
            throw new Error('PDF not found for this referral');
          }
          throw new Error('Failed to fetch PDF');
        }

        const data = await response.json();
        setPdfUrl(data.signed_url);
        setFilename(data.filename || `referral-${requestId}.pdf`);
      } catch (err) {
        console.error('Error loading PDF:', err);
        setError(err instanceof Error ? err.message : 'Failed to load PDF');
      } finally {
        setLoading(false);
      }
    };

    fetchPDF();
  }, [requestId]);

  const handleDownload = () => {
    if (pdfUrl) {
      const link = document.createElement('a');
      link.href = pdfUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-900">Original Referral PDF</h3>
        <div className="flex items-center gap-2">
          {pdfUrl && (
            <button
              onClick={handleDownload}
              className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              title="Download PDF"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={onClose}
            className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 bg-gray-100">
        {loading && (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          </div>
        )}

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
