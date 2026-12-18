import React, { useMemo, useState } from 'react';
import { Ban, Flag, ShieldAlert, X } from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import { AbuseReport, AbuseReportContext, AppUser, ReportReason } from '../models/types';
import {
  blockUser,
  evaluateReportSubmissionGuard,
  submitAbuseReport,
} from '../services/safetyService';

const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'harassment', label: 'Harassment or abusive behavior' },
  { id: 'spam_calls', label: 'Spam messages or unwanted calls' },
  { id: 'inappropriate_media', label: 'Inappropriate messages, audio, or media' },
  { id: 'impersonation', label: 'Fake account or impersonation' },
  { id: 'other', label: 'Other safety concern' },
];

export interface ReportTargetOption {
  uid: string;
  user?: AppUser;
  contextId: string;
  subtitle?: string;
}

export const BlockReportModal: React.FC<{
  myUid: string;
  targetUser?: AppUser;
  targetUid: string;
  contextType: AbuseReportContext;
  contextId: string;
  isAlreadyBlocked?: boolean;
  existingReports?: AbuseReport[];
  selectableTargets?: ReportTargetOption[];
  onClose: () => void;
  onCompleted?: (result: { blocked: boolean; reported: boolean }) => void;
}> = ({
  myUid,
  targetUser,
  targetUid,
  contextType,
  contextId,
  isAlreadyBlocked,
  existingReports,
  selectableTargets,
  onClose,
  onCompleted,
}) => {
  const [selectedUid, setSelectedUid] = useState<string>(
    targetUid || selectableTargets?.[0]?.uid || '',
  );
  const [mode, setMode] = useState<'report' | 'block'>('report');
  const [reason, setReason] = useState<ReportReason>(
    contextType === 'chat' ? 'harassment' : 'spam_calls',
  );
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(contextType !== 'chat');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const activeSelection = useMemo(() => {
    if (selectableTargets && selectableTargets.length > 0) {
      return (
        selectableTargets.find((t) => t.uid === selectedUid) || selectableTargets[0]
      );
    }
    return {
      uid: targetUid,
      user: targetUser,
      contextId,
    };
  }, [selectableTargets, selectedUid, targetUid, targetUser, contextId]);

  const effectiveTargetUid = activeSelection?.uid || '';
  const effectiveTargetUser = activeSelection?.user;
  const effectiveContextId = activeSelection?.contextId || contextId;

  const duplicateCheck = useMemo(() => {
    if (!effectiveTargetUid) return { allowed: false, message: 'Select a conversation to report.' };
    return evaluateReportSubmissionGuard({
      reporterUid: myUid,
      reportedUid: effectiveTargetUid,
      contextId: effectiveContextId,
      reason,
      existingReports,
    });
  }, [myUid, effectiveTargetUid, effectiveContextId, reason, existingReports]);

  const handleBlockOnly = async () => {
    if (!effectiveTargetUid) return;
    setSubmitting(true);
    setError('');
    try {
      await blockUser(myUid, effectiveTargetUid, 'Blocked by user');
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
    if (!effectiveTargetUid) {
      setError('Please select a conversation or contact to report.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await submitAbuseReport({
        reporterUid: myUid,
        reportedUid: effectiveTargetUid,
        contextType,
        contextId: effectiveContextId,
        reason,
        details,
        blockRequested: alsoBlock,
        existingReports,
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
      onClick={onClose}
    >
      <div
        className="zapp-card w-full max-w-md rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
            <h2 className="text-base font-bold truncate">Safety &amp; Report</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close safety dialog"
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {selectableTargets && selectableTargets.length > 0 ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--zapp-muted)]">
                Conversation or user
              </label>
              <select
                value={effectiveTargetUid}
                onChange={(e) => {
                  setSelectedUid(e.target.value);
                  setError('');
                }}
                className="zapp-input w-full h-11 px-3 rounded-xl text-sm"
              >
                {selectableTargets.map((opt) => (
                  <option key={opt.uid} value={opt.uid}>
                    {opt.user?.displayName || 'Zapp User'}
                    {opt.user?.username ? ` (@${opt.user.username})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : effectiveTargetUid ? (
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
              <UserAvatar
                photoUrl={effectiveTargetUser?.photoUrl}
                name={effectiveTargetUser?.displayName || 'User'}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">
                  {effectiveTargetUser?.displayName || 'Zapp User'}
                </p>
                <p className="text-xs text-[var(--zapp-muted)] truncate">
                  @{effectiveTargetUser?.username || effectiveTargetUid.slice(0, 8)}
                </p>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-center text-xs text-[var(--zapp-muted)]">
              Start a conversation first before submitting a conversation report.
            </div>
          )}

          {effectiveTargetUid && (
            <>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('report');
                    setError('');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'report' ? 'zapp-btn-primary' : 'text-[var(--zapp-muted)]'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('block');
                    setError('');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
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
                    Blocking {effectiveTargetUser?.displayName || 'this user'} immediately prevents
                    them from calling you, sending chat messages, sending friend requests, or
                    joining calls you host.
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
                      {isAlreadyBlocked
                        ? 'Already Blocked'
                        : submitting
                          ? 'Blocking...'
                          : 'Confirm Block'}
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
                      onChange={(e) => {
                        setReason(e.target.value as ReportReason);
                        setError('');
                      }}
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
                      Details (optional)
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

                  {!duplicateCheck.allowed && duplicateCheck.message && !error && (
                    <p className="text-xs text-amber-500 dark:text-amber-400">
                      {duplicateCheck.message}
                    </p>
                  )}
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
                      disabled={submitting || !duplicateCheck.allowed}
                      className="h-10 px-4 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
                    >
                      {submitting ? 'Submitting...' : 'Submit Report'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
