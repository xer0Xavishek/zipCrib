import { ToastProvider, useToast, useToastState } from '../context/ToastContext';

/**
 * ToastViewport — renders active toasts from ToastContext in the bottom-right corner.
 *
 * Why: mounted once near the root so any component calling useToast() can show
 * feedback without managing local alert banners.
 */
export function ToastViewport() {
  const toasts = useToastState();
  const { removeToast } = useToast();

  if (!toasts.length) return null;

  const styles = {
    success: 'border-primary/40 bg-white text-heading',
    error: 'border-error/40 bg-white text-error',
    warning: 'border-highlight/40 bg-white text-heading',
    info: 'border-sage-fill bg-white text-heading',
  };

  const dotColors = {
    success: 'bg-primary',
    error: 'bg-error',
    warning: 'bg-highlight',
    info: 'bg-sage-fill',
  };

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0 pointer-events-none"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-3 rounded-card border p-3.5 shadow-card transition-all duration-150 ${
            styles[item.type] || styles.info
          }`}
        >
          <span
            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
              dotColors[item.type] || dotColors.info
            }`}
            aria-hidden="true"
          />
          <div className="flex-1 text-sm">
            {item.title && <p className="font-semibold text-heading">{item.title}</p>}
            {item.message && <p className="text-body">{item.message}</p>}
          </div>
          <button
            type="button"
            onClick={() => removeToast(item.id)}
            aria-label="Dismiss notification"
            className="rounded p-1 text-body hover:bg-surface-alt/70 hover:text-heading transition-colors duration-150"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}

export { ToastProvider, useToast };
export default ToastViewport;
