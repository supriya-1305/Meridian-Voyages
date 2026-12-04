import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { AlertDialogState } from '../types';

interface AlertDialogProps {
  dialog: AlertDialogState;
  onClose: () => void;
}

export function AlertDialog({ dialog, onClose }: AlertDialogProps) {
  if (!dialog.open) return null;

  const iconMap = {
    info: <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
    warning: <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />,
    error: <XCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />,
    confirm: <Info className="h-5 w-5 text-[var(--accent-text)] shrink-0" />,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alert-dialog-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-xl">
        <div className="flex items-start gap-3">
          {iconMap[dialog.tone]}
          <div className="min-w-0 flex-1">
            <h3 id="alert-dialog-title" className="text-base font-semibold text-[var(--text-primary)]">
              {dialog.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">{dialog.message}</p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          {dialog.tone === 'confirm' && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (dialog.tone === 'confirm' && dialog.onConfirm) {
                dialog.onConfirm();
              }
              onClose();
            }}
            className={`rounded-md px-4 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 ${
              dialog.tone === 'confirm'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
            }`}
          >
            {dialog.tone === 'confirm' ? dialog.confirmLabel || 'Confirm' : 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}
