import React from 'react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

/**
 * Generic modal component with optional title and custom content.
 * Includes backdrop overlay and click-to-close functionality.
 */
const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  // Don't render if modal is closed
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      {/* Backdrop overlay - click to close */}
      <div className="absolute inset-0 bg-gray-900/60" onClick={onClose} />
      {/* Modal container */}
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Optional header with title */}
        {title && (
          <div className="bg-gray-100 p-4 border-b">
            <h2 className="text-lg font-semibold">{title}</h2>
          </div>
        )}
        {/* Modal content */}
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
};

export default Modal;