import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatIndianNumber } from '../engine/formatters';

export type ShareModalState =
  | { status: 'closed' }
  | { status: 'preparing' }
  | {
      status: 'ready';
      url: string;
      length: number;
      fileName: string;
    }
  | {
      status: 'too-large';
      message: string;
      length: number;
    };

interface ShareReportModalProps {
  state: ShareModalState;
  onClose: () => void;
  onConfirmCopy: (url: string) => void;
  onDownloadHtml?: () => void;
}

export function ShareReportModal({
  state,
  onClose,
  onConfirmCopy,
  onDownloadHtml,
}: ShareReportModalProps) {
  const isOpen = state.status !== 'closed';

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modal = (
    <div
      className="no-print fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-sm animate-fade-in"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        data-testid="share-report-modal"
        className="w-full max-w-[500px] rounded-[24px] bg-[var(--band-bg)] text-[var(--band-fg)] border border-[var(--line-hairline)] shadow-2xl p-6 sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="meta-key">Share Read-Only Link</p>
            <h2
              id="share-modal-title"
              className="mt-2 font-serif-display text-2xl sm:text-3xl leading-tight"
            >
              {state.status === 'too-large' ? 'Report Too Large for a Link' : 'Share This Analysis'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-9 h-9 rounded-full bg-[var(--band-alt)] border border-[var(--line-hairline)] text-[var(--band-secondary)] hover:text-[var(--band-fg)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            ✕
          </button>
        </div>

        {state.status === 'preparing' && (
          <div className="mt-6 py-6 text-sm text-[var(--band-secondary)]">
            Compressing your report summary into a self-contained link…
          </div>
        )}

        {state.status === 'too-large' && (
          <div className="mt-5 space-y-5">
            <div
              role="alert"
              data-testid="share-too-large-message"
              className="rounded-[16px] bg-[var(--band-alt)] border border-[var(--line-hairline)] p-4 sm:p-5 text-sm leading-relaxed text-[var(--band-fg)]"
            >
              <p>{state.message}</p>
              <p className="mt-2 text-xs text-[var(--band-muted)] tabular-nums">
                Encoded link size: {formatIndianNumber(state.length)} characters (maximum 60,000).
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                data-testid="share-cancel-btn"
                className="h-11 px-5 rounded-full btn-invert-subtle text-sm sm:text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              {onDownloadHtml && (
                <button
                  type="button"
                  onClick={() => {
                    onDownloadHtml();
                    onClose();
                  }}
                  data-testid="share-fallback-html-btn"
                  className="h-11 px-6 rounded-full btn-invert-solid text-sm sm:text-xs font-medium cursor-pointer"
                >
                  Download HTML Report ↓
                </button>
              )}
            </div>
          </div>
        )}

        {state.status === 'ready' && (
          <div className="mt-5 space-y-5">
            <div
              data-testid="share-privacy-note"
              className="rounded-[16px] aurora-panel border border-[var(--line-hairline)] p-4 sm:p-5 text-sm leading-relaxed text-[#111114] dark:text-[#F7F3EA]"
            >
              <p>
                Anyone with this link can see this report's numbers and charts. Your raw file is NOT
                included in the link.
              </p>
            </div>

            <div className="rounded-[12px] bg-[var(--band-alt)] border border-[var(--line-hairline)] px-4 py-3 text-xs text-[var(--band-secondary)] flex items-center justify-between gap-3">
              <span className="truncate font-mono" title={state.url}>
                {state.url.slice(0, 64)}…
              </span>
              <span className="tabular-nums shrink-0 text-[var(--band-muted)]">
                {formatIndianNumber(state.length)} chars
              </span>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                data-testid="share-confirm-cancel-btn"
                className="h-11 px-5 rounded-full btn-invert-subtle text-sm sm:text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => onConfirmCopy(state.url)}
                data-testid="share-confirm-copy-btn"
                className="h-11 px-6 rounded-full btn-invert-solid text-sm sm:text-xs font-medium cursor-pointer"
              >
                Copy link
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
