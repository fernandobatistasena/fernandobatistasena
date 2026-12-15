import { useCallback, useState } from 'react';
import { ConfirmState, ToastItem } from '../types';
import { generateId } from '../utils/finance';

export function useFeedback() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [, setFatalError] = useState<Error | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const surfaceFatalError = useCallback((err: unknown) => {
    const wrapped = err instanceof Error ? err : new Error(String(err));
    setFatalError(() => {
      throw wrapped;
    });
  }, []);

  const showConfirm = useCallback((title: string, message: string): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ title, message, resolve });
    });
  }, []);

  const handleConfirmResult = useCallback(
    (ok: boolean) => {
      if (confirmState) {
        confirmState.resolve(ok);
        setConfirmState(null);
      }
    },
    [confirmState]
  );

  return {
    toasts,
    showToast,
    confirmState,
    showConfirm,
    handleConfirmResult,
    surfaceFatalError,
  };
}
