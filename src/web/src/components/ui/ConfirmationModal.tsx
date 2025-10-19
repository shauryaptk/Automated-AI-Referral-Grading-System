import React from 'react';
import { AlertTriangle, CheckCircle, X } from 'lucide-react';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: 'warning' | 'success' | 'danger';
  isLoading?: boolean;
}

/**
 * Reusable confirmation modal with customizable type (warning/success/danger),
 * supporting loading states and custom button text.
 */
const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  type = 'warning',
  isLoading = false
}) => {
  // Don't render if modal is closed
  if (!isOpen) return null;

  // Return icon and color scheme based on modal type
  const getIconAndColors = () => {
    switch (type) {
      case 'success':
        return {
          icon: <CheckCircle className="w-6 h-6 text-green-600" />,
          confirmButtonClass: 'bg-green-600 hover:bg-green-700 focus-visible:ring-green-500',
          iconBgClass: 'bg-green-100'
        };
      case 'danger':
        return {
          icon: <AlertTriangle className="w-6 h-6 text-red-600" />,
          confirmButtonClass: 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500',
          iconBgClass: 'bg-red-100'
        };
      default: // warning
        return {
          icon: <AlertTriangle className="w-6 h-6 text-yellow-600" />,
          confirmButtonClass: 'bg-yellow-600 hover:bg-yellow-700 focus-visible:ring-yellow-500',
          iconBgClass: 'bg-yellow-100'
        };
    }
  };

  const { icon, confirmButtonClass, iconBgClass } = getIconAndColors();

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
      {/* Backdrop overlay - click to close */}
      <div className="absolute inset-0 bg-gray-900/60" onClick={onClose} />
      
      {/* Modal container */}
      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Modal content with icon, title, message, and close button */}
        <div className="p-6">
          <div className="flex items-center">
            {/* Icon with colored background circle */}
            <div className={`flex-shrink-0 w-12 h-12 rounded-full ${iconBgClass} flex items-center justify-center`}>
              {icon}
            </div>
            {/* Title and message */}
            <div className="ml-4 flex-1">
              <h3 className="text-lg font-semibold text-gray-900">
                {title}
              </h3>
              <p className="mt-2 text-sm text-gray-500">
                {message}
              </p>
            </div>
            {/* Close button (X) */}
            <button
              onClick={onClose}
              className="flex-shrink-0 ml-4 p-1 rounded-full text-gray-400 hover:text-gray-500"
            >
              <X className="w-5 h-5" />
            </button>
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
          {/* Confirm button with loading spinner */}
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4 py-2 rounded-lg text-sm font-medium text-white focus:outline-none focus-visible:ring-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 ${confirmButtonClass}`}
          >
            {/* Show spinner when loading */}
            {isLoading && (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            )}
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmationModal;