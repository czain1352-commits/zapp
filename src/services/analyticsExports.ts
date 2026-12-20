import { sanitizeSpreadsheetCell, type ComputedAnalyticsReport } from './analyticsService';

export { sanitizeSpreadsheetCell };

function safePdfText(value: unknown): string {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

export function triggerBinaryDownload(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string,
): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates a genuine multi-sheet Excel (.xlsx) workbook using ExcelJS.
 * Dynamically imported so ordinary users never pay the bundle cost.
 */
export async function buildAnalyticsXlsxBytes(
  report: ComputedAnalyticsReport,
  generatedAt = new Date(),
): Promise<Uint8Array> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Zapp Admin Studio';
  wb.created = generatedAt;

  // Sheet 1: Summary
  const summary = wb.addWorksheet('Summary');
  summary.columns = [
    { header: 'Section', key: 'section', width: 22 },
    { header: 'Metric', key: 'metric', width: 34 },
    { header: 'Value', key: 'value', width: 28 },
  ];
  summary.getRow(1).font = { bold: true };

  const summaryRows: Array<[string, string, string | number]> = [
    ['Report Metadata', 'Date Range', report.range.label],
    ['Report Metadata', 'Preset', report.range.preset],
    ['Report Metadata', 'Generated At (UTC)', generatedAt.toISOString()],
    ['Report Metadata', 'Privacy Scope', 'Aggregate metadata only (no chat text or call media)'],
    ['Users', 'Online Now', report.users.onlineNow],
    ['Users', 'Active Users (Period)', report.users.activeInPeriod],
    ['Users', 'Total Registered', report.users.totalRegistered],
    ['Users', 'New Today', report.users.newToday],
    ['Users', 'New in Selected Period', report.users.newInPeriod],
    ['Users', 'Returning Users', report.users.returningUsers],
    ['Users', 'Inactive Accounts (30d)', report.users.inactiveAccounts],
    ['Growth', 'Daily Growth %', report.users.dailyGrowthPct],
    ['Growth', 'Weekly Growth %', report.users.weeklyGrowthPct],
    ['Growth', 'Monthly Growth %', report.users.monthlyGrowthPct],
    ['Growth', 'Yearly Growth %', report.users.yearlyGrowthPct],
    ['Comparison', 'Previous Period New Users', report.comparison.prevNewUsers],
    ['Comparison', 'New Users Delta %', report.comparison.newUsersDeltaPct],
    ['Comparison', 'Previous Period Events', report.comparison.prevActiveEvents],
    ['Comparison', 'Events Delta %', report.comparison.eventsDeltaPct],
    ['Features', 'Messages (Metadata Count)', report.features.messages],
    ['Features', 'Voice Calls', report.features.voiceCalls],
    ['Features', 'Video Calls', report.features.videoCalls],
    ['Features', 'Gaming Sessions', report.features.gamingSessions],
    ['Features', 'VR Sessions', report.features.vrSessions],
    ['Features', 'Invitations', report.features.invitations],
    ['Features', 'Reward Points Issued', report.features.rewardPointsIssued],
    ['Features', 'Shopping Clicks', report.features.shoppingClicks],
    ['Commerce & Premium', 'Premium Users', report.premium.premiumUsers],
    ['Commerce & Premium', 'Free Trials', report.premium.freeTrials],
    ['Commerce & Premium', 'Active Subscriptions', report.premium.activeSubscriptions],
    ['Commerce & Premium', 'Expired Subscriptions', report.premium.expiredSubscriptions],
    ['Commerce & Premium', 'Verified Affiliate Purchases', report.premium.verifiedPurchases],
    ['Commerce & Premium', 'Verified Revenue (USD)', Number(report.premium.revenueUsd.toFixed(2))],
    ['Commerce & Premium', 'Referral Rewards Awarded', report.premium.referralRewardsAwarded],
    ['Live Monitor', 'Ongoing Calls', report.live.ongoingCalls],
    ['Live Monitor', 'Active Games', report.live.activeGames],
    ['Live Monitor', 'Active Chats (1h)', report.live.activeChatsRecent],
    ['Live Monitor', 'VR Activity (1h)', report.live.vrActivity],
    ['Live Monitor', 'Server Errors', report.live.serverErrors],
    ['Live Monitor', 'Client / Firebase Errors', report.live.clientFirebaseErrors],
  ];

  for (const [section, metric, value] of summaryRows) {
    summary.addRow({
      section: sanitizeSpreadsheetCell(section),
      metric: sanitizeSpreadsheetCell(metric),
      value: sanitizeSpreadsheetCell(value),
    });
  }

  if (report.dataCoverage) {
    summary.addRow({
      section: 'Data Coverage',
      metric: 'Users Loaded / Server Total',
      value: sanitizeSpreadsheetCell(
        `${report.dataCoverage.loadedUsers} / ${report.dataCoverage.totalUsers}${report.dataCoverage.usersTruncated ? ' (truncated)' : ''}`,
      ),
    });
    summary.addRow({
      section: 'Data Coverage',
      metric: 'Events Loaded / Server Total',
      value: sanitizeSpreadsheetCell(
        `${report.dataCoverage.loadedEvents} / ${report.dataCoverage.totalEvents}${report.dataCoverage.eventsTruncated ? ' (truncated)' : ''}`,
      ),
    });
  }

  // Sheet 2: Trend
  const trendSheet = wb.addWorksheet('Activity Trend');
  trendSheet.columns = [
    { header: 'Period', key: 'dayKey', width: 16 },
    { header: 'Signups', key: 'signups', width: 14 },
    { header: 'Events', key: 'events', width: 14 },
  ];
  trendSheet.getRow(1).font = { bold: true };
  for (const point of report.breakdown.dailySeries) {
    trendSheet.addRow({
      dayKey: sanitizeSpreadsheetCell(point.dayKey),
      signups: point.signups,
      events: point.events,
    });
  }

  // Sheet 3: Funnel & Retention
  const funnelSheet = wb.addWorksheet('Funnel & Retention');
  funnelSheet.columns = [
    { header: 'Metric / Stage', key: 'name', width: 32 },
    { header: 'Count', key: 'count', width: 14 },
    { header: 'Percent (%)', key: 'pct', width: 14 },
  ];
  funnelSheet.getRow(1).font = { bold: true };
  funnelSheet.addRow({ name: 'D1 Retention', count: '', pct: report.breakdown.retention.d1Pct });
  funnelSheet.addRow({ name: 'D7 Retention', count: '', pct: report.breakdown.retention.d7Pct });
  funnelSheet.addRow({ name: 'D30 Retention', count: '', pct: report.breakdown.retention.d30Pct });
  funnelSheet.addRow({ name: '', count: '', pct: '' });
  for (const stage of report.breakdown.funnel) {
    funnelSheet.addRow({
      name: sanitizeSpreadsheetCell(stage.step),
      count: stage.count,
      pct: stage.pct,
    });
  }

  // Sheet 4: Devices & Countries
  const breakdownSheet = wb.addWorksheet('Devices & Countries');
  breakdownSheet.columns = [
    { header: 'Dimension', key: 'dimension', width: 16 },
    { header: 'Label', key: 'label', width: 18 },
    { header: 'Events', key: 'count', width: 14 },
    { header: 'Share (%)', key: 'pct', width: 14 },
  ];
  breakdownSheet.getRow(1).font = { bold: true };
  for (const d of report.breakdown.devices) {
    breakdownSheet.addRow({
      dimension: 'Platform',
      label: sanitizeSpreadsheetCell(d.platform),
      count: d.count,
      pct: d.pct,
    });
  }
  for (const c of report.breakdown.countries) {
    breakdownSheet.addRow({
      dimension: 'Country',
      label: sanitizeSpreadsheetCell(c.code),
      count: c.count,
      pct: c.pct,
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

/**
 * Generates a genuine binary PDF (.pdf) report using jsPDF + jspdf-autotable.
 * Dynamically imported so ordinary users never pay the bundle cost.
 */
export async function buildAnalyticsPdfBytes(
  report: ComputedAnalyticsReport,
  generatedAt = new Date(),
): Promise<Uint8Array> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const primary: [number, number, number] = [26, 31, 107]; // #1a1f6b Zapp navy

  // Header
  doc.setFillColor(...primary);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('Zapp Analytics Studio Report', 40, 34);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Period: ${safePdfText(report.range.label)}  |  Generated: ${safePdfText(generatedAt.toISOString().slice(0, 19).replace('T', ' '))} UTC`,
    40,
    54,
  );

  doc.setTextColor(30, 41, 59);
  let y = 92;

  doc.setFontSize(9);
  doc.text('Privacy-safe aggregate metrics only. Private chat content and call media are never included.', 40, y);
  y += 18;

  // Section 1: User & Growth Summary
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('User & Growth Summary', 40, y);
  autoTable(doc, {
    startY: y + 8,
    head: [['Metric', 'Value', 'Metric', 'Value']],
    body: [
      ['Total Registered', String(report.users.totalRegistered), 'Online Now', String(report.users.onlineNow)],
      ['Active in Period', String(report.users.activeInPeriod), 'New Today', String(report.users.newToday)],
      ['New in Period', String(report.users.newInPeriod), 'Returning Users', String(report.users.returningUsers)],
      ['Inactive (30d)', String(report.users.inactiveAccounts), 'Daily Growth', `${report.users.dailyGrowthPct}%`],
      ['Weekly Growth', `${report.users.weeklyGrowthPct}%`, 'Monthly Growth', `${report.users.monthlyGrowthPct}%`],
      ['Yearly Growth', `${report.users.yearlyGrowthPct}%`, 'Period Event Delta', `${report.comparison.eventsDeltaPct}%`],
    ],
    headStyles: { fillColor: primary },
    styles: { fontSize: 9, cellPadding: 5 },
    margin: { left: 40, right: 40 },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 120;
  y += 22;

  // Section 2: Features & Commerce
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Feature Usage & Commerce', 40, y);
  autoTable(doc, {
    startY: y + 8,
    head: [['Feature', 'Count', 'Commerce / Premium', 'Value']],
    body: [
      ['Messages (Metadata)', String(report.features.messages), 'Verified Purchases', String(report.premium.verifiedPurchases)],
      ['Voice Calls', String(report.features.voiceCalls), 'Affiliate Revenue (USD)', `$${report.premium.revenueUsd.toFixed(2)}`],
      ['Video Calls', String(report.features.videoCalls), 'Referral Rewards', String(report.premium.referralRewardsAwarded)],
      ['Gaming Sessions', String(report.features.gamingSessions), 'Active / Expired Subs', `${report.premium.activeSubscriptions} / ${report.premium.expiredSubscriptions}`],
      ['VR Sessions', String(report.features.vrSessions), 'Free Trials', String(report.premium.freeTrials)],
      ['Invitations', String(report.features.invitations), 'Reward Points Issued', String(report.features.rewardPointsIssued)],
      ['Shopping Clicks', String(report.features.shoppingClicks), 'Server / Client Errors', `${report.live.serverErrors} / ${report.live.clientFirebaseErrors}`],
    ],
    headStyles: { fillColor: primary },
    styles: { fontSize: 9, cellPadding: 5 },
    margin: { left: 40, right: 40 },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 140;
  y += 22;

  // Section 3: Retention & Funnel
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Retention (D1 ${report.breakdown.retention.d1Pct}% / D7 ${report.breakdown.retention.d7Pct}% / D30 ${report.breakdown.retention.d30Pct}%) & Conversion Funnel`,
    40,
    y,
  );
  autoTable(doc, {
    startY: y + 8,
    head: [['Funnel Stage', 'Users', 'Share']],
    body: report.breakdown.funnel.map((s) => [safePdfText(s.step), String(s.count), `${s.pct}%`]),
    headStyles: { fillColor: primary },
    styles: { fontSize: 9, cellPadding: 5 },
    margin: { left: 40, right: 40 },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 90;
  y += 22;

  // Section 4: Devices & Countries
  const maxRows = Math.max(report.breakdown.devices.length, report.breakdown.countries.length, 1);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Platform & Country Breakdown', 40, y);
  autoTable(doc, {
    startY: y + 8,
    head: [['Platform', 'Events (%)', 'Country', 'Events (%)']],
    body: Array.from({ length: maxRows }, (_, i) => {
      const dev = report.breakdown.devices[i];
      const ctr = report.breakdown.countries[i];
      return [
        dev ? safePdfText(dev.platform) : i === 0 ? 'No data' : '',
        dev ? `${dev.count} (${dev.pct}%)` : '',
        ctr ? safePdfText(ctr.code) : i === 0 ? 'No data' : '',
        ctr ? `${ctr.count} (${ctr.pct}%)` : '',
      ];
    }),
    headStyles: { fillColor: primary },
    styles: { fontSize: 9, cellPadding: 5 },
    margin: { left: 40, right: 40 },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 80;
  y += 22;

  // Section 5: Activity Trend
  if (report.breakdown.dailySeries.length > 0) {
    if (y > 680) {
      doc.addPage();
      y = 48;
    }
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Activity & Growth Trend', 40, y);
    autoTable(doc, {
      startY: y + 8,
      head: [['Period', 'Signups', 'Events']],
      body: report.breakdown.dailySeries.map((pt) => [
        safePdfText(pt.dayKey),
        String(pt.signups),
        String(pt.events),
      ]),
      headStyles: { fillColor: primary },
      styles: { fontSize: 8.5, cellPadding: 4 },
      margin: { left: 40, right: 40 },
    });
  }

  // Coverage footer
  if (report.dataCoverage) {
    const pageCount = doc.getNumberOfPages();
    doc.setPage(pageCount);
    const h = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Dataset coverage: ${report.dataCoverage.loadedUsers}/${report.dataCoverage.totalUsers} users, ${report.dataCoverage.loadedEvents}/${report.dataCoverage.totalEvents} events${report.dataCoverage.eventsTruncated || report.dataCoverage.usersTruncated ? ' (paginated safety cap reached)' : ' (complete)'}`,
      40,
      h - 24,
    );
  }

  const out = doc.output('arraybuffer');
  return new Uint8Array(out);
}
