import React, { useState, useEffect } from 'react';
import { MessageSquare, X } from 'lucide-react';

interface TextInputModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (text: string) => void;
  title: string;
  message?: string;
  placeholder: string;
  submitText?: string;
  cancelText?: string;
  required?: boolean;
  maxLength?: number;
  isLoading?: boolean;
}

/**
 * Modal for collecting text input from user with validation.
 * Supports required/optional fields, character limits, and Ctrl+Enter submission.
 */
const TextInputModal: React.FC<TextInputModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  title,
  message,
  placeholder,
  submitText = 'Submit',
  cancelText = 'Cancel',
  required = true,
  maxLength = 500,
  isLoading = false
}) => {
  const [text, setText] = useState('');

  // Clear text when modal opens
  useEffect(() => {
    if (isOpen) {
      setText('');
    }
  }, [isOpen]);

  // Don't render if modal is closed
  if (!isOpen) return null;

  // Validate and submit text input
  const handleSubmit = () => {
    if (required && !text.trim()) return;
    onSubmit(text);
  };

  // Handle Ctrl+Enter keyboard shortcut for submission
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      handleSubmit();
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
      {/* Backdrop overlay - click to close */}
      <div className="absolute inset-0 bg-gray-900/60" onClick={onClose} />
      
      {/* Modal container */}
      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="p-6">
          {/* Header with icon, title, and close button */}
          <div className="flex items-center mb-4">
            {/* Message icon with blue background */}
            <div className="flex-shrink-0 w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
              <MessageSquare className="w-6 h-6 text-blue-600" />
            </div>
            {/* Title and optional message */}
            <div className="ml-4 flex-1">
              <h3 className="text-lg font-semibold text-gray-900">
                {title}
              </h3>
              {message && (
                <p className="mt-1 text-sm text-gray-500">
                  {message}
                </p>
              )}
            </div>
            {/* Close button (X) */}
            <button
              onClick={onClose}
              className="flex-shrink-0 ml-4 p-1 rounded-full text-gray-400 hover:text-gray-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Text input area with validation info */}
          <div className="space-y-4">
            {/* Multi-line text input with character limit */}
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              maxLength={maxLength}
              rows={4}
              className="w-full rounded-lg border-2 border-gray-200 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none"
              autoFocus
            />
            {/* Required indicator and character count */}
            <div className="flex justify-between items-center text-xs text-gray-500">
              <span>
                {required ? '*Required' : 'Optional'}
              </span>
              <span>
                {text.length}/{maxLength}
              </span>
            </div>
            {/* Keyboard shortcut hint */}
            <p className="text-xs text-gray-400">
              Press Ctrl+Enter to submit
            </p>
          </div>
        </div>
        
        {/* Action buttons footer */}
        <div className="px-6 py-4 bg-gray-50 flex justify-end gap-3">
          {/* Cancel button */}
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {cancelText}
          </button>
          {/* Submit button with loading spinner (disabled if required and empty) */}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading || (required && !text.trim())}
            className="px-4 py-2 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {/* Show spinner when loading */}
            {isLoading && (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            )}
            {submitText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TextInputModal;