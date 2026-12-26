import React, { useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { GlassSurface, NeonPillButton, SheetModalFrame } from '../../components/ui';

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
    <SheetModalFrame
      open
      onClose={() => {
        if (!clearing) onClose();
      }}
      title="Clear All Chats"
      ariaLabel="Clear all chats confirmation"
      maxWidthClass="max-w-md"
      zIndexClass="z-[100]"
      leading={
        <div className="w-9 h-9 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-400 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2">
          <NeonPillButton
            variant="secondary"
            size="sm"
            disabled={clearing}
            onClick={onClose}
          >
            Cancel
          </NeonPillButton>
          {chatsCount > 0 && (
            <NeonPillButton
              variant="danger"
              size="sm"
              disabled={!confirmed || clearing}
              loading={clearing}
              leadingIcon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => void handleConfirm()}
            >
              {clearing ? 'Clearing...' : 'Clear My Chats'}
            </NeonPillButton>
          )}
        </div>
      }
    >
      <div className="space-y-4">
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

            <GlassSurface variant="subtle" radius="2xl" padding="sm">
              <label className="flex items-start gap-2.5 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={clearing}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-rose-500 shrink-0"
                />
                <span className="leading-snug">
                  I understand this will hide all existing direct chat messages from my account.
                </span>
              </label>
            </GlassSurface>
          </>
        )}

        {error && <p className="text-xs text-rose-400">{error}</p>}
      </div>
    </SheetModalFrame>
  );
};
