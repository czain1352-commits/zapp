import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Shield,
} from 'lucide-react';
import {
  AdminAnalyticsDataset,
  AnalyticsDatePreset,
  computeAnalyticsReport,
  resolveDateRange,
  toDayKey,
} from '../../services/analyticsService';
import {
  buildAnalyticsPdfBytes,
  buildAnalyticsXlsxBytes,
  triggerBinaryDownload,
} from '../../services/analyticsExports';
import { recordAdminAuditLog } from '../../services/adminAuthService';

const DATE_PRESETS: Array<{ id: AnalyticsDatePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last_7d', label: 'Last 7d' },
  { id: 'last_30d', label: 'Last 30d' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'custom', label: 'Custom' },
];

function formatDelta(pct: number): string {
  if (pct > 0) return `+${pct}%`;
  return `${pct}%`;
}

export const AdminAnalyticsPanel: React.FC<{
  dataset: AdminAnalyticsDataset | null;
  loading: boolean;
  onRefresh: () => void;
  onNotify?: (msg: string) => void;
}> = ({ dataset, loading, onRefresh, onNotify }) => {
  const [preset, setPreset] = useState<AnalyticsDatePreset>('last_30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    return toDayKey(d);
  });
  const [customEnd, setCustomEnd] = useState(() => toDayKey(new Date()));

  const range = useMemo(
    () => resolveDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd],
  );

  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | null>(null);

  const report = useMemo(
    () => (dataset ? computeAnalyticsReport(dataset, range) : null),
    [dataset, range],
  );

  const handleExportExcel = async () => {
    if (!report || exporting) return;
    setExporting('xlsx');
    try {
      const bytes = await buildAnalyticsXlsxBytes(report);
      triggerBinaryDownload(
        bytes,
        `zapp-analytics-${report.range.preset}-${toDayKey()}.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      void recordAdminAuditLog({
        action: 'export_analytics_xlsx',
        targetType: 'analytics',
        targetId: report.range.preset,
        summary: `Exported Excel (.xlsx) analytics report (${report.range.label})`,
      });
      onNotify?.('Excel (.xlsx) analytics workbook downloaded.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to generate Excel workbook.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    if (!report || exporting) return;
    setExporting('pdf');
    try {
      const bytes = await buildAnalyticsPdfBytes(report);
      triggerBinaryDownload(
        bytes,
        `zapp-analytics-report-${report.range.preset}-${toDayKey()}.pdf`,
        'application/pdf',
      );
      void recordAdminAuditLog({
        action: 'export_analytics_pdf',
        targetType: 'analytics',
        targetId: report.range.preset,
        summary: `Exported PDF analytics report (${report.range.label})`,
      });
      onNotify?.('PDF analytics report downloaded.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    } finally {
      setExporting(null);
    }
  };

  if (!report) {
    return (
      <div className="zapp-card rounded-2xl p-10 text-center space-y-3">
        <Activity className="w-8 h-8 mx-auto text-[var(--zapp-muted)]" />
        <p className="text-sm text-[var(--zapp-muted)]">
          {loading ? 'Loading live analytics dataset...' : 'Click Refresh to load analytics.'}
        </p>
      </div>
    );
  }

  const maxSeriesVal = Math.max(
    1,
    ...report.breakdown.dailySeries.map((d) => Math.max(d.events, d.signups)),
  );

  const systemAlerts: Array<{ level: 'warn' | 'info'; text: string }> = [];
  if (report.live.serverErrors > 0) {
    systemAlerts.push({
      level: 'warn',
      text: `${report.live.serverErrors} server API error(s) logged in current runtime.`,
    });
  }
  if (report.live.clientFirebaseErrors > 0) {
    systemAlerts.push({
      level: 'warn',
      text: `${report.live.clientFirebaseErrors} client/Firebase error event(s) reported.`,
    });
  }
  const openReportsCount = (dataset?.reports || []).filter(
    (r) => r.status === 'submitted' || r.status === 'reviewing',
  ).length;
  if (openReportsCount > 0) {
    systemAlerts.push({
      level: 'info',
      text: `${openReportsCount} open abuse report(s) awaiting review in Security tab.`,
    });
  }
  if (
    report.dataCoverage &&
    (report.dataCoverage.usersTruncated ||
      report.dataCoverage.eventsTruncated ||
      report.dataCoverage.reportsTruncated)
  ) {
    systemAlerts.push({
      level: 'warn',
      text: `Pagination safety cap reached: loaded ${report.dataCoverage.loadedUsers}/${report.dataCoverage.totalUsers} users and ${report.dataCoverage.loadedEvents}/${report.dataCoverage.totalEvents} events.`,
    });
  }
  if (systemAlerts.length === 0) {
    systemAlerts.push({
      level: 'info',
      text: 'All core Zapp services are operating normally with zero recorded runtime errors.',
    });
  }

  return (
    <div className="space-y-6">
      {/* Privacy Banner & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                preset === p.id
                  ? 'zapp-btn-primary'
                  : 'bg-[var(--zapp-surface)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              {p.label}
            </button>
          ))}
          {preset === 'custom' && (
            <div className="flex items-center gap-1.5 ml-1">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="zapp-input h-8 px-2 rounded-lg text-xs"
              />
              <span className="text-xs text-[var(--zapp-muted)]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="zapp-input h-8 px-2 rounded-lg text-xs"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExportExcel()}
            className="zapp-btn-secondary h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{exporting === 'xlsx' ? 'Exporting...' : 'Excel (.xlsx)'}</span>
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExportPdf()}
            className="zapp-btn-secondary h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{exporting === 'pdf' ? 'Generating...' : 'PDF (.pdf)'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="zapp-btn-primary h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Privacy & Coverage Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--zapp-muted)] px-3.5 py-2.5 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 shrink-0 zapp-icon-accent" />
          <span>
            Privacy-protected aggregate analytics: tracks usage counts and platform metadata only.
            Private chat text and call media are never accessed or stored.
          </span>
        </div>
        {report.dataCoverage && (
          <span className="text-[11px] font-mono tabular-nums">
            Coverage: {report.dataCoverage.loadedUsers}/{report.dataCoverage.totalUsers} users ·{' '}
            {report.dataCoverage.loadedEvents}/{report.dataCoverage.totalEvents} events
          </span>
        )}
      </div>

      {/* A. User Analytics */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">User Analytics ({report.range.label})</h2>
          <span className="text-xs text-[var(--zapp-muted)] tabular-nums">
            Period comparison: New Users {formatDelta(report.comparison.newUsersDeltaPct)} · Events{' '}
            {formatDelta(report.comparison.eventsDeltaPct)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Online Now', value: report.users.onlineNow, sub: 'Live active' },
            { label: 'Active Users', value: report.users.activeInPeriod, sub: report.range.label },
            { label: 'Total Registered', value: report.users.totalRegistered, sub: 'All accounts' },
            { label: 'New Today', value: report.users.newToday, sub: `Daily ${formatDelta(report.users.dailyGrowthPct)}` },
            { label: 'Returning Users', value: report.users.returningUsers, sub: `Weekly ${formatDelta(report.users.weeklyGrowthPct)}` },
            { label: 'Inactive (30d)', value: report.users.inactiveAccounts, sub: `Monthly ${formatDelta(report.users.monthlyGrowthPct)} · Yearly ${formatDelta(report.users.yearlyGrowthPct)}` },
          ].map((card) => (
            <div key={card.label} className="zapp-card rounded-2xl p-4 space-y-1">
              <p className="text-xs text-[var(--zapp-muted)]">{card.label}</p>
              <p className="text-2xl font-bold tabular-nums">{card.value.toLocaleString()}</p>
              <p className="text-[11px] text-[var(--zapp-muted)] truncate">{card.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* C & D: Feature Analytics + Premium & Commerce Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="zapp-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold">Feature Analytics</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Messages', value: report.features.messages },
              { label: 'Voice Calls', value: report.features.voiceCalls },
              { label: 'Video Calls', value: report.features.videoCalls },
              { label: 'Gaming Sessions', value: report.features.gamingSessions },
              { label: 'VR Sessions', value: report.features.vrSessions },
              { label: 'Invitations', value: report.features.invitations },
              { label: 'Points Issued', value: report.features.rewardPointsIssued },
              { label: 'Shop Clicks', value: report.features.shoppingClicks },
            ].map((item) => (
              <div key={item.label} className="p-3 rounded-xl bg-[var(--zapp-surface)] space-y-0.5">
                <p className="text-[11px] text-[var(--zapp-muted)]">{item.label}</p>
                <p className="text-lg font-bold tabular-nums">{item.value.toLocaleString()}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="zapp-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold">Premium, Affiliate &amp; Referral Analytics</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Premium Users', value: String(report.premium.premiumUsers) },
              { label: 'Free Trials', value: String(report.premium.freeTrials) },
              { label: 'Active Subs', value: String(report.premium.activeSubscriptions) },
              { label: 'Expired Subs', value: String(report.premium.expiredSubscriptions) },
              { label: 'Verified Orders', value: String(report.premium.verifiedPurchases) },
              { label: 'Revenue (USD)', value: `$${report.premium.revenueUsd.toFixed(2)}` },
              { label: 'Referral Rewards', value: String(report.premium.referralRewardsAwarded) },
              { label: 'Push Devices', value: String(dataset?.serverTelemetry?.registeredPushDevices ?? 0) },
            ].map((item) => (
              <div key={item.label} className="p-3 rounded-xl bg-[var(--zapp-surface)] space-y-0.5">
                <p className="text-[11px] text-[var(--zapp-muted)]">{item.label}</p>
                <p className="text-lg font-bold tabular-nums">{item.value}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* E. Live Activity Monitor + System Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 zapp-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold">Live Activity Monitor</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Active Users', value: report.live.activeUsers },
              { label: 'Ongoing Calls', value: report.live.ongoingCalls },
              { label: 'Active Games', value: report.live.activeGames },
              { label: 'Active Chats (1h)', value: report.live.activeChatsRecent },
              { label: 'VR Activity', value: report.live.vrActivity },
              { label: 'Server Errors', value: report.live.serverErrors },
              { label: 'Firebase / Client Errors', value: report.live.clientFirebaseErrors },
              {
                label: 'Postback Webhook',
                value: dataset?.serverTelemetry?.postbackWebhookConfigured ? 'Active' : 'Manual',
              },
            ].map((m) => (
              <div key={m.label} className="p-3 rounded-xl bg-[var(--zapp-surface)] space-y-0.5">
                <p className="text-[11px] text-[var(--zapp-muted)]">{m.label}</p>
                <p className="text-lg font-bold tabular-nums">{m.value}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="zapp-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">System Alerts</h3>
          <div className="space-y-2">
            {systemAlerts.map((a, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-xs flex items-start gap-2"
              >
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    a.level === 'warn' ? 'text-amber-500' : 'text-[var(--zapp-muted)]'
                  }`}
                />
                <span>{a.text}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* F. Growth Graph, Funnel, Retention, Country & Device Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dynamic Growth & Activity Chart */}
        <section className="zapp-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              Activity &amp; Growth Trend ({report.breakdown.dailySeries.length}{' '}
              {report.breakdown.dailySeries[0]?.dayKey.length === 7 ? 'months' : 'days'})
            </h3>
            <span className="text-[11px] text-[var(--zapp-muted)]">Events vs Signups</span>
          </div>
          <div className="w-full h-44 flex items-end gap-1 pt-4 overflow-x-auto">
            {report.breakdown.dailySeries.map((day) => {
              const evPct = Math.max(4, Math.round((day.events / maxSeriesVal) * 100));
              const suPct = Math.max(day.signups > 0 ? 8 : 0, Math.round((day.signups / maxSeriesVal) * 100));
              const label = day.dayKey.length === 7 ? day.dayKey.slice(5) : day.dayKey.slice(8);
              return (
                <div key={day.dayKey} className="flex-1 min-w-[10px] flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-0.5 flex-1">
                    <div
                      title={`${day.dayKey}: ${day.events} events`}
                      className="w-2/3 rounded-t bg-[var(--zapp-primary)]/75 transition-all"
                      style={{ height: `${evPct}%` }}
                    />
                    {suPct > 0 && (
                      <div
                        title={`${day.dayKey}: ${day.signups} signups`}
                        className="w-1/3 rounded-t bg-emerald-500 transition-all"
                        style={{ height: `${suPct}%` }}
                      />
                    )}
                  </div>
                  <span className="text-[9px] text-[var(--zapp-muted)] tabular-nums">{label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Retention + Funnel */}
        <section className="zapp-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Retention &amp; Activity Funnel</h3>
            <span className="text-xs font-semibold tabular-nums">
              D1 {report.breakdown.retention.d1Pct}% · D7 {report.breakdown.retention.d7Pct}% · D30{' '}
              {report.breakdown.retention.d30Pct}%
            </span>
          </div>

          <div className="space-y-2.5">
            {report.breakdown.funnel.map((stage) => (
              <div key={stage.step} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span>{stage.step}</span>
                  <span className="font-semibold tabular-nums">
                    {stage.count} ({stage.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--zapp-surface)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--zapp-primary)]"
                    style={{ width: `${Math.max(2, stage.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Country & Device Analytics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="zapp-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Device &amp; OS Breakdown</h3>
          {report.breakdown.devices.length === 0 ? (
            <p className="text-xs text-[var(--zapp-muted)]">No device sessions in selected range.</p>
          ) : (
            <div className="space-y-2">
              {report.breakdown.devices.map((d) => (
                <div key={d.platform} className="flex items-center justify-between text-xs">
                  <span className="capitalize font-medium">{d.platform}</span>
                  <span className="tabular-nums text-[var(--zapp-muted)]">
                    {d.count} events ({d.pct}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="zapp-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Country Distribution</h3>
          {report.breakdown.countries.length === 0 ? (
            <p className="text-xs text-[var(--zapp-muted)]">No country metadata in selected range.</p>
          ) : (
            <div className="space-y-2">
              {report.breakdown.countries.map((c) => (
                <div key={c.code} className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold">{c.code}</span>
                  <span className="tabular-nums text-[var(--zapp-muted)]">
                    {c.count} events ({c.pct}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Quick Excel Download Footnote */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          disabled={exporting !== null}
          onClick={() => void handleExportExcel()}
          className="text-xs font-semibold text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download Excel (.xlsx) period snapshot</span>
        </button>
      </div>
    </div>
  );
};
