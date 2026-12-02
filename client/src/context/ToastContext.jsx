import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);
const ToastStateContext = createContext([]);

/**
 * ToastProvider — manages transient toast notifications via React Context.
 *
 * Why: keeps feedback messages (API success, validation errors, copied links)
 * decoupled from individual pages without introducing an external toast library.
 *
 * @param {object} props
 * @param {React.ReactNode} props.children - Application tree.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const removeToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, message, type = 'info', duration = 4000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, title, message, type }]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          removeToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [removeToast]
  );

  const actions = useMemo(
    () => ({
      addToast,
      removeToast,
      success: (message, opts = {}) => addToast({ ...opts, message, type: 'success' }),
      error: (message, opts = {}) => addToast({ ...opts, message, type: 'error' }),
      warning: (message, opts = {}) => addToast({ ...opts, message, type: 'warning' }),
      info: (message, opts = {}) => addToast({ ...opts, message, type: 'info' }),
    }),
    [addToast, removeToast]
  );

  return (
    <ToastContext.Provider value={actions}>
      <ToastStateContext.Provider value={toasts}>{children}</ToastStateContext.Provider>
    </ToastContext.Provider>
  );
}

/**
 * useToastState — subscribe to active toast list (used by ToastViewport).
 */
export function useToastState() {
  return useContext(ToastStateContext);
}

/**
 * useToast — read toast actions from anywhere inside ToastProvider.
 */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
