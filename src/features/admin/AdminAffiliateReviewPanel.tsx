import React, { useMemo, useState } from 'react';
import { resolveApiUrl } from '../../core/apiOrigin';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  AffiliatePostbackLog,
  AffiliatePostbackRecord,
} from '../../models/types';
import {
  AffiliateWebhookStatus,
  settleAffiliatePostbackAdmin,
} from '../../services/shopService';

type PostbackFilter =
  | 'all'
  | 'pending_purchase'
  | 'settled'
  | 'rejected_no_reward'
  | 'failed'
  | 'needs_review'
  | 'ignored_test';

interface AdminAffiliateReviewPanelProps {
  postbacks: AffiliatePostbackRecord[];
  logs: AffiliatePostbackLog[];
  webhookStatus: AffiliateWebhookStatus | null;
  busyActionKey: string | null;
  setBusyActionKey: (key: string | null) => void;
  onRefresh: () => void;
  onNotify?: (msg: string) => void;
}

const FILTER_LABELS: Array<{ id: PostbackFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pending_purchase', label: 'Pending' },
  { id: 'settled', label: 'Approved' },
  { id: 'rejected_no_reward', label: 'Rejected' },
  { id: 'needs_review', label: 'Needs Review' },
  { id: 'failed', label: 'Failed' },
  { id: 'ignored_test', label: 'Test' },
];

function getStatusBadge(status: AffiliatePostbackRecord['settlementStatus']): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'settled':
      return { label: 'Approved & Paid', classes: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' };
    case 'pending_purchase':
      return { label: 'Pending Purchase', classes: 'bg-amber-500/15 text-amber-500 border-amber-500/30' };
    case 'rejected_no_reward':
      return { label: 'Rejected', classes: 'bg-rose-500/15 text-rose-500 border-rose-500/30' };
    case 'duplicate':
      return { label: 'Duplicate Blocked', classes: 'bg-slate-500/15 text-slate-400 border-slate-500/30' };
    case 'needs_review':
      return { label: 'Needs Review', classes: 'bg-violet-500/15 text-violet-400 border-violet-500/30' };
    case 'ignored_test':
      return { label: 'Test (0 pts)', classes: 'bg-sky-500/15 text-sky-400 border-sky-500/30' };
    default:
      return { label: 'Failed', classes: 'bg-rose-500/15 text-rose-500 border-rose-500/30' };
  }
}

export const AdminAffiliateReviewPanel: React.FC<AdminAffiliateReviewPanelProps> = ({
  postbacks,
  logs,
  webhookStatus,
  busyActionKey,
  setBusyActionKey,
  onRefresh,
  onNotify,
}) => {
  const [filter, setFilter] = useState<PostbackFilter>('all');
  const [showLogs, setShowLogs] = useState(true);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: postbacks.length };
    for (const pb of postbacks) {
      map[pb.settlementStatus] = (map[pb.settlementStatus] || 0) + 1;
    }
    return map;
  }, [postbacks]);

  const filtered = useMemo(() => {
    if (filter === 'all') return postbacks;
    return postbacks.filter((pb) => pb.settlementStatus === filter);
  }, [postbacks, filter]);

  const secretReady = Boolean(webhookStatus?.postbackSecretConfigured && webhookStatus?.postbackSecretLengthOk);
  const persistenceReady = webhookStatus?.firestorePersistenceStatus === 'ready';

  return (
    <div className="space-y-4">
      {/* Webhook & Settlement Readiness Card */}
      <div className="zapp-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Postback Webhook &amp; Auto-Settlement Status</h3>
            <p className="text-[11px] text-[var(--zapp-muted)]">
              Raw-body HMAC-SHA256 verification with replay protection. Points only credit after verified approval.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-2.5 rounded-xl bg-[var(--zapp-surface-2)] border border-[var(--zapp-border)] flex items-center gap-2">
            {secretReady ? (
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="font-semibold truncate">HMAC Postback Secret</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                {webhookStatus === null
                  ? 'Unavailable (static host)'
                  : secretReady
                    ? 'Configured'
                    : webhookStatus.postbackSecretConfigured
                      ? 'Too short (<16 chars)'
                      : 'Not configured'}
              </p>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[var(--zapp-surface-2)] border border-[var(--zapp-border)] flex items-center gap-2">
            {persistenceReady ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : webhookStatus?.firestorePersistenceStatus === 'error' ? (
              <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
            ) : (
              <Clock className="w-4 h-4 text-amber-500 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="font-semibold truncate">Server Firestore Writes</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                {persistenceReady
                  ? 'Verified'
                  : webhookStatus?.firestorePersistenceStatus === 'error'
                    ? 'IAM / Auth Required'
                    : 'Not yet verified'}
              </p>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-[var(--zapp-surface-2)] border border-[var(--zapp-border)] min-w-0">
            <p className="font-semibold truncate">Endpoint &amp; Headers</p>
            <p className="text-[10px] text-[var(--zapp-muted)] font-mono truncate">
              POST {resolveApiUrl(webhookStatus?.endpointPath || '/api/affiliate/postback') || 'Requires VITE_API_BASE_URL backend'}
            </p>
            <p className="text-[10px] text-[var(--zapp-muted)] font-mono truncate">
              x-zapp-postback-signature · timestamp
            </p>
          </div>
        </div>

        {webhookStatus?.lastPersistenceError && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-600 dark:text-amber-400 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{webhookStatus.lastPersistenceError}</span>
          </div>
        )}
      </div>

      {/* Persisted Affiliate Postbacks & Transactions Queue */}
      <div className="zapp-card rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--zapp-border)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              Affiliate Transactions &amp; Postbacks ({postbacks.length})
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTER_LABELS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  filter === item.id
                    ? 'zapp-accent-bg text-white border-transparent'
                    : 'bg-[var(--zapp-surface-2)] border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                {item.label} ({counts[item.id] || 0})
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[var(--zapp-border)] max-h-96 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">
              No affiliate postbacks matching this filter yet.
            </p>
          ) : (
            filtered.map((pb) => {
              const badge = getStatusBadge(pb.settlementStatus);
              const canReview =
                !pb.isTest &&
                pb.clickId &&
                (pb.settlementStatus === 'pending_purchase' || pb.settlementStatus === 'needs_review');
              const busyKey = `pb_${pb.id}`;

              return (
                <div key={pb.id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold truncate">
                        {pb.network} · Order {pb.orderReference} ({pb.currency} {pb.amount.toFixed(2)})
                      </p>
                      <p className="text-[11px] text-[var(--zapp-muted)] font-mono truncate">
                        TX: {pb.transactionId} · Sub-ID: {pb.subId}
                      </p>
                      <p className="text-[11px] text-[var(--zapp-muted)]">
                        Partner status: <span className="font-semibold capitalize">{pb.rawStatus}</span>
                        {pb.awardedPoints > 0 ? ` · Awarded ${pb.awardedPoints} pts` : ' · 0 pts'}
                        {pb.source === 'admin_manual' ? ' · Admin action' : ''}
                      </p>
                      {pb.failureReason && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400">
                          {pb.failureReason}
                        </p>
                      )}
                    </div>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${badge.classes}`}>
                      {badge.label}
                    </span>
                  </div>

                  {canReview && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyActionKey === busyKey}
                        onClick={() => {
                          setBusyActionKey(busyKey);
                          void settleAffiliatePostbackAdmin({
                            postback: pb,
                            decision: 'settled',
                          })
                            .then(() => {
                              onNotify?.(`Settled transaction ${pb.transactionId} cleanly.`);
                              onRefresh();
                            })
                            .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Settlement failed.'))
                            .finally(() => setBusyActionKey(null));
                        }}
                        className="zapp-btn-primary h-7 px-3 rounded-lg text-[11px] font-semibold disabled:opacity-50"
                      >
                        Verify &amp; Settle
                      </button>
                      <button
                        type="button"
                        disabled={busyActionKey === busyKey}
                        onClick={() => {
                          setBusyActionKey(busyKey);
                          void settleAffiliatePostbackAdmin({
                            postback: pb,
                            decision: 'rejected_no_reward',
                            adminNote: 'Rejected in Admin Studio review',
                          })
                            .then(() => {
                              onNotify?.(`Rejected transaction ${pb.transactionId}.`);
                              onRefresh();
                            })
                            .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Reject failed.'))
                            .finally(() => setBusyActionKey(null));
                        }}
                        className="zapp-btn-secondary h-7 px-3 rounded-lg text-[11px] disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Tracking & Error Logs */}
      <div className="zapp-card rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowLogs((v) => !v)}
          className="w-full px-4 py-3 border-b border-[var(--zapp-border)] flex items-center justify-between text-left"
        >
          <span className="text-sm font-semibold inline-flex items-center gap-2">
            <ScrollText className="w-4 h-4 zapp-accent-text" />
            Affiliate Tracking &amp; Error Logs ({logs.length + (webhookStatus?.recentAffiliateErrors?.length || 0)})
          </span>
          <span className="text-[11px] text-[var(--zapp-muted)]">{showLogs ? 'Hide' : 'Show'}</span>
        </button>

        {showLogs && (
          <div className="divide-y divide-[var(--zapp-border)] max-h-64 overflow-y-auto text-[11px]">
            {(webhookStatus?.recentAffiliateErrors || []).map((err, idx) => (
              <div key={`srv-${idx}`} className="px-4 py-2.5 flex items-start gap-2 bg-rose-500/5">
                <span className="font-mono font-semibold text-rose-500 shrink-0">HTTP {err.status}</span>
                <span className="flex-1 min-w-0 text-[var(--zapp-text)]">{err.message}</span>
                <span className="text-[var(--zapp-muted)] shrink-0">
                  {new Date(err.ts).toLocaleTimeString()}
                </span>
              </div>
            ))}

            {logs.length === 0 && (webhookStatus?.recentAffiliateErrors?.length || 0) === 0 ? (
              <p className="p-5 text-xs text-[var(--zapp-muted)] text-center">
                No postback tracking events or errors recorded yet.
              </p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="px-4 py-2.5 flex items-start gap-2">
                  <span
                    className={`font-semibold uppercase text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                      log.level === 'error'
                        ? 'bg-rose-500/15 text-rose-500'
                        : log.level === 'warn'
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-emerald-500/15 text-emerald-500'
                    }`}
                  >
                    {log.event}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[var(--zapp-text)]">{log.message}</p>
                    <p className="text-[10px] text-[var(--zapp-muted)] font-mono truncate">
                      TX: {log.transactionId} · Sub-ID: {log.subId}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
