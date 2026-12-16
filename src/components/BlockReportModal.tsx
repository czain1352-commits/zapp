import React, { useState } from 'react';
import { Ban, Flag, ShieldAlert, X } from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import { AbuseReportContext, AppUser, ReportReason } from '../models/types';
import { blockUser, submitAbuseReport } from '../services/safetyService';

const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'spam_calls', label: 'Repeated or unwanted spam calls' },
  { id: 'harassment', label: 'Harassment or abusive behavior' },
  { id: 'inappropriate_media', label: 'Inappropriate audio or video' },
  { id: 'impersonation', label: 'Fake account or impersonation' },
  { id: 'other', label: 'Other safety concern' },
];

export const BlockReportModal: React.FC<{
  myUid: string;
  targetUser?: AppUser;
  targetUid: string;
  contextType: AbuseReportContext;
  contextId: string;
  isAlreadyBlocked?: boolean;
  onClose: () => void;
  onCompleted?: (result: { blocked: boolean; reported: boolean }) => void;
}> = ({
  myUid,
  targetUser,
  targetUid,
  contextType,
  contextId,
  isAlreadyBlocked,
  onClose,
  onCompleted,
}) => {
  const [mode, setMode] = useState<'report' | 'block'>('report');
  const [reason, setReason] = useState<ReportReason>('spam_calls');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleBlockOnly = async () => {
    setSubmitting(true);
    setError('');
    try {
      await blockUser(myUid, targetUid, 'Blocked by user');
      onCompleted?.({ blocked: true, reported: false });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to block user.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await submitAbuseReport({
        reporterUid: myUid,
        reportedUid: targetUid,
        contextType,
        contextId,
        reason,
        details,
        blockRequested: alsoBlock,
      });
      onCompleted?.({ blocked: alsoBlock, reported: true });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Block or report user"
      className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 zapp-enter"
    >
      <div className="zapp-card w-full max-w-md rounded-3xl overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
            <h2 className="text-base font-bold truncate">Safety &amp; Moderation</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close safety dialog"
            className="zapp-btn-secondary w-8 h-8 rounded-xl flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
            <UserAvatar
              photoUrl={targetUser?.photoUrl}
              name={targetUser?.displayName || 'User'}
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{targetUser?.displayName || 'Zapp User'}</p>
              <p className="text-xs text-[var(--zapp-muted)] truncate">
                @{targetUser?.username || targetUid.slice(0, 8)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
            <button
              type="button"
              onClick={() => setMode('report')}
              className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                mode === 'report' ? 'zapp-btn-primary' : 'text-[var(--zapp-muted)]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              Report Abuse
            </button>
            <button
              type="button"
              onClick={() => setMode('block')}
              className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                mode === 'block' ? 'bg-rose-600 text-white' : 'text-[var(--zapp-muted)]'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              Block User
            </button>
          </div>

          {mode === 'block' ? (
            <div className="space-y-4">
              <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                Blocking {targetUser?.displayName || 'this user'} immediately prevents them from
                calling you, sending chat messages, sending friend requests, or joining calls you
                host.
              </p>
              {error && <p className="text-xs text-rose-400">{error}</p>}
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting || isAlreadyBlocked}
                  onClick={() => void handleBlockOnly()}
                  className="h-10 px-4 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
                >
                  {isAlreadyBlocked ? 'Already Blocked' : submitting ? 'Blocking...' : 'Confirm Block'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitReport} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--zapp-muted)]">
                  Reason for report
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as ReportReason)}
                  className="zapp-input w-full h-11 px-3 rounded-xl text-sm"
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--zapp-muted)]">
                  Incident details (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Describe what happened..."
                  className="zapp-input w-full p-3 rounded-xl text-sm resize-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                  className="w-4 h-4 accent-[var(--zapp-primary)]"
                />
                <span>Also block this user from calling or messaging me</span>
              </label>

              {error && <p className="text-xs text-rose-400">{error}</p>}

              <div className="flex gap-2 justify-end pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-4 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
