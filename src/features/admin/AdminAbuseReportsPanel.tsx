import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, ShieldAlert } from 'lucide-react';
import { AbuseReport, AbuseReportStatus } from '../../models/types';
import { updateAbuseReportAdmin } from '../../services/safetyService';

const STATUS_OPTIONS: Array<{ value: AbuseReportStatus; label: string }> = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'reviewing', label: 'Reviewing' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

const FILTER_TABS: Array<{ id: 'all' | AbuseReportStatus; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'submitted', label: 'Open' },
  { id: 'reviewing', label: 'Reviewing' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'dismissed', label: 'Dismissed' },
];

const REASON_LABELS: Record<AbuseReport['reason'], string> = {
  harassment: 'Harassment',
  spam_calls: 'Spam Calls',
  inappropriate_media: 'Inappropriate Media',
  impersonation: 'Impersonation',
  other: 'Other',
};

const CONTEXT_LABELS: Record<AbuseReport['contextType'], string> = {
  direct_call: 'Direct Call',
  group_call: 'Group Call',
  chat: 'Chat',
  profile: 'Profile',
};

function statusToneClass(status: AbuseReportStatus): string {
  switch (status) {
    case 'submitted':
      return 'text-amber-600 dark:text-amber-400';
    case 'reviewing':
      return 'text-sky-600 dark:text-sky-400';
    case 'resolved':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'dismissed':
      return 'text-[var(--zapp-muted)]';
  }
}

export const AdminAbuseReportsPanel: React.FC<{
  reports: AbuseReport[];
  busyActionKey: string | null;
  setBusyActionKey: (k: string | null) => void;
  onRefresh: () => void;
  onNotify?: (msg: string) => void;
}> = ({ reports, busyActionKey, setBusyActionKey, onRefresh, onNotify }) => {
  const [filter, setFilter] = useState<'all' | AbuseReportStatus>('all');
  const [draftStatus, setDraftStatus] = useState<Record<string, AbuseReportStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});

  const counts = useMemo(() => {
    const map: Record<'all' | AbuseReportStatus, number> = {
      all: reports.length,
      submitted: 0,
      reviewing: 0,
      resolved: 0,
      dismissed: 0,
    };
    for (const r of reports) {
      if (r.status in map) {
        map[r.status] += 1;
      }
    }
    return map;
  }, [reports]);

  const filtered = useMemo(
    () => (filter === 'all' ? reports : reports.filter((r) => r.status === filter)),
    [reports, filter],
  );

  const handleSave = async (report: AbuseReport) => {
    const nextStatus = draftStatus[report.id] ?? report.status;
    const nextNote = draftNotes[report.id] ?? report.resolutionNote ?? '';
    const key = `rep_${report.id}`;
    if (busyActionKey === key) return;
    setBusyActionKey(key);
    try {
      await updateAbuseReportAdmin({
        reportId: report.id,
        status: nextStatus,
        resolutionNote: nextNote,
      });
      onNotify?.(`Abuse report marked as ${nextStatus}.`);
      onRefresh();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update abuse report.');
    } finally {
      setBusyActionKey(null);
    }
  };

  return (
    <section className="zapp-card rounded-2xl overflow-hidden lg:col-span-2">
      <div className="px-5 py-4 border-b border-[var(--zapp-border)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <span>Safety &amp; Abuse Reports ({reports.length})</span>
          </h3>
          <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
            Restricted strictly to verified Super Admins. Original reporter submissions remain immutable;
            only review status and resolution notes are updated.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="px-5 py-3 border-b border-[var(--zapp-border)] flex flex-wrap items-center gap-1.5 bg-[var(--zapp-surface)]/50">
        {FILTER_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              filter === t.id
                ? 'zapp-btn-primary'
                : 'bg-[var(--zapp-surface)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            {t.label} ({counts[t.id]})
          </button>
        ))}
      </div>

      <div className="divide-y divide-[var(--zapp-border)] max-h-[34rem] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-8 text-center space-y-1">
            <CheckCircle2 className="w-6 h-6 mx-auto text-[var(--zapp-muted)]" />
            <p className="text-xs text-[var(--zapp-muted)]">
              No abuse reports match the selected filter.
            </p>
          </div>
        ) : (
          filtered.map((report) => {
            const currentStatus = draftStatus[report.id] ?? report.status;
            const currentNote = draftNotes[report.id] ?? report.resolutionNote ?? '';
            const createdLabel = report.createdAt?.toMillis?.()
              ? new Date(report.createdAt.toMillis()).toLocaleString()
              : 'Pending timestamp';
            const isSaving = busyActionKey === `rep_${report.id}`;
            const hasChanges =
              currentStatus !== report.status ||
              currentNote.trim() !== (report.resolutionNote ?? '').trim();

            return (
              <div key={report.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold">
                        {REASON_LABELS[report.reason] || report.reason}
                      </span>
                      <span className="text-[var(--zapp-muted)]">·</span>
                      <span className="text-[var(--zapp-muted)]">
                        {CONTEXT_LABELS[report.contextType] || report.contextType}
                      </span>
                      <span className="text-[var(--zapp-muted)]">·</span>
                      <span className={`font-semibold capitalize ${statusToneClass(report.status)}`}>
                        {report.status}
                      </span>
                      {report.blockRequested && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-500">
                          <AlertTriangle className="w-3 h-3" />
                          Block requested
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--zapp-muted)] font-mono break-all">
                      Report: {report.id} · Reporter: {report.reporterUid} · Reported:{' '}
                      {report.reportedUid}
                    </p>
                    <p className="text-[11px] text-[var(--zapp-muted)] inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{createdLabel}</span>
                      {report.contextId ? (
                        <span className="font-mono ml-1">· Context: {report.contextId}</span>
                      ) : null}
                    </p>
                  </div>
                </div>

                {report.details ? (
                  <p className="text-xs p-3 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] whitespace-pre-wrap break-words">
                    {report.details}
                  </p>
                ) : (
                  <p className="text-xs italic text-[var(--zapp-muted)]">
                    No additional details submitted by reporter.
                  </p>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                  <select
                    aria-label={`Status for report ${report.id}`}
                    value={currentStatus}
                    onChange={(e) =>
                      setDraftStatus((prev) => ({
                        ...prev,
                        [report.id]: e.target.value as AbuseReportStatus,
                      }))
                    }
                    className="zapp-input h-9 px-2.5 rounded-lg text-xs sm:w-40"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={500}
                    placeholder="Admin resolution note (required for audit clarity)"
                    value={currentNote}
                    onChange={(e) =>
                      setDraftNotes((prev) => ({ ...prev, [report.id]: e.target.value }))
                    }
                    className="zapp-input flex-1 h-9 px-3 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    disabled={isSaving || !hasChanges}
                    onClick={() => void handleSave(report)}
                    className="zapp-btn-primary h-9 px-4 rounded-lg text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    {isSaving ? 'Saving...' : 'Save Review'}
                  </button>
                </div>

                {report.reviewedByUid && (
                  <p className="text-[11px] text-[var(--zapp-muted)] font-mono">
                    Last reviewed by {report.reviewedByUid}
                    {report.updatedAt?.toMillis?.()
                      ? ` · ${new Date(report.updatedAt.toMillis()).toLocaleString()}`
                      : ''}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
