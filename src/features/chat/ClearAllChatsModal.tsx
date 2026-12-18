import React, { useState } from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';

interface ClearAllChatsModalProps {
  chatsCount: number;
  onConfirmClear: () => Promise<void>;
  onClose: () => void;
}

export const ClearAllChatsModal: React.FC<ClearAllChatsModalProps> = ({
  chatsCount,
  onConfirmClear,
  onClose,
}) => {
  const [confirmed, setConfirmed] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    if (!confirmed || clearing) return;
    setClearing(true);
    setError('');
    try {
      await onConfirmClear();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clear chat history right now.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Clear all chats confirmation"
      className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 zapp-enter"
      onClick={() => {
        if (!clearing) onClose();
      }}
    >
      <div
        className="zapp-card w-full max-w-md rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h2 className="text-base font-bold truncate">Clear All Chats</h2>
          </div>

          <button
            type="button"
            disabled={clearing}
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {chatsCount === 0 ? (
            <p className="text-sm text-[var(--zapp-muted)] leading-relaxed">
              You do not have any direct chat conversations to clear right now.
            </p>
          ) : (
            <>
              <div className="space-y-2 text-sm leading-relaxed">
                <p className="font-medium">
                  Clear your message history across{' '}
                  <span className="font-bold tabular-nums">{chatsCount}</span>{' '}
                  {chatsCount === 1 ? 'conversation' : 'conversations'}?
                </p>
                <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                  This clears messages strictly from your own view on your account. Other people
                  in your conversations will keep their own copy, and your friends list will remain
                  unchanged.
                </p>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={clearing}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-rose-600 shrink-0"
                />
                <span className="leading-snug">
                  I understand this will hide all existing direct chat messages from my account.
                </span>
              </label>
            </>
          )}

          {error && <p className="text-xs text-rose-500">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={clearing}
              onClick={onClose}
              className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              Cancel
            </button>
            {chatsCount > 0 && (
              <button
                type="button"
                disabled={!confirmed || clearing}
                onClick={() => void handleConfirm()}
                className="h-10 px-4 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center gap-1.5 disabled:opacity-45 transition-colors"
              >
                {clearing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Clearing...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear My Chats
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
