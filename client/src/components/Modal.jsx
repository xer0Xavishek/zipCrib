import { useEffect } from 'react';

/**
 * Modal — accessible dialog overlay with Escape key and backdrop dismissal.
 *
 * Why: locks body scroll while open and attaches a keydown listener so
 * keyboard users can dismiss the dialog naturally with Escape.
 *
 * @param {object} props
 * @param {boolean} props.isOpen - Controls modal visibility.
 * @param {() => void} props.onClose - Callback fired when user dismisses modal.
 * @param {string} [props.title] - Optional heading displayed in the modal header.
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Max width preset.
 * @param {React.ReactNode} props.children - Modal body content.
 * @param {React.ReactNode} [props.footer] - Optional footer action bar.
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  size = 'md',
  children,
  footer,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizes = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-heading/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'modal-title' : undefined}
      onClick={onClose}
    >
      <div
        className={`w-full ${sizes[size] || sizes.md} rounded-card border border-surface-alt bg-white shadow-xl transition-all duration-150`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-surface-alt px-5 py-4">
          {title ? (
            <h2 id="modal-title" className="font-display text-xl font-medium text-heading">
              {title}
            </h2>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-body hover:bg-surface-alt/70 hover:text-heading transition-colors duration-150"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 text-sm text-body max-h-[75vh] overflow-y-auto">
          {children}
        </div>

        {/* Optional footer */}
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-surface-alt px-5 py-3 bg-bg/40 rounded-b-card">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
