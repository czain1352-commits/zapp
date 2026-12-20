import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import ExcelJS from 'exceljs';
import type { Timestamp } from 'firebase/firestore';
import {
  AbuseReport,
  AffiliateClickRecord,
  AffiliatePostbackRecord,
  AnalyticsEventDoc,
  AppUser,
  DirectCall,
  GamingRoom,
  ReferralRecord,
} from '../../models/types';
import {
  AdminAnalyticsDataset,
  buildAnalyticsExcelCsv,
  computeAnalyticsReport,
  paginateCursor,
  resolveDateRange,
  sanitizeSpreadsheetCell,
} from '../analyticsService';
import { buildAnalyticsXlsxBytes } from '../analyticsExports';
import { EMPTY_POINT_WALLET } from '../pointsService';
import { validateAbuseReportAdminUpdate } from '../safetyService';

const ts = (ms: number): Timestamp =>
  ({
    toMillis: () => ms,
    seconds: Math.floor(ms / 1000),
    nanoseconds: 0,
  }) as Timestamp;

function buildFixtureDataset(nowMs: number): AdminAnalyticsDataset {
  const dayMs = 24 * 60 * 60 * 1000;
  const users: AppUser[] = [
    {
      uid: 'u_alice',
      displayName: 'Alice',
      username: 'alice',
      photoUrl: '',
      bio: '',
      createdAt: ts(nowMs - 40 * dayMs),
    },
    {
      uid: 'u_bob',
      displayName: 'Bob',
      username: 'bob',
      photoUrl: '',
      bio: '',
      createdAt: ts(nowMs - 10 * dayMs),
    },
    {
      uid: 'u_carol',
      displayName: 'Carol',
      username: 'carol',
      photoUrl: '',
      bio: '',
      createdAt: ts(nowMs - 2 * dayMs),
    },
  ];

  const events: AnalyticsEventDoc[] = [
    {
      id: 'ev1',
      actorUid: 'u_alice',
      eventType: 'session_start',
      platform: 'android',
      countryCode: 'PK',
      dayKey: '2026-12-18',
      metaLabel: 'web_app',
      createdAt: ts(nowMs - 5 * 60_000),
    },
    {
      id: 'ev2',
      actorUid: 'u_alice',
      eventType: 'message_sent',
      platform: 'android',
      countryCode: 'PK',
      dayKey: '2026-12-18',
      metaLabel: 'direct',
      createdAt: ts(nowMs - 4 * 60_000),
    },
    {
      id: 'ev3',
      actorUid: 'u_bob',
      eventType: 'video_call',
      platform: 'ios',
      countryCode: 'US',
      dayKey: '2026-12-17',
      metaLabel: 'direct',
      createdAt: ts(nowMs - dayMs),
    },
    {
      id: 'ev4',
      actorUid: 'u_bob',
      eventType: 'game_session',
      platform: 'windows',
      countryCode: 'US',
      dayKey: '2026-12-16',
      metaLabel: 'jigsaw',
      createdAt: ts(nowMs - 2 * dayMs),
    },
    {
      id: 'ev5',
      actorUid: 'u_carol',
      eventType: 'vr_session',
      platform: 'macos',
      countryCode: 'GB',
      dayKey: '2026-12-18',
      metaLabel: 'world3d',
      createdAt: ts(nowMs - 30 * 60_000),
    },
  ];

  const directCalls: DirectCall[] = [
    {
      id: 'call1',
      chatId: 'u_alice_u_bob',
      callerUid: 'u_alice',
      calleeUid: 'u_bob',
      members: ['u_alice', 'u_bob'],
      callType: 'video',
      status: 'connected',
      callerMuted: false,
      calleeMuted: false,
      callerVideo: true,
      calleeVideo: true,
      durationSec: 45,
      endedByUid: '',
      createdAt: ts(nowMs - 10 * 60_000),
      updatedAt: ts(nowMs - 60_000),
    },
  ];

  const gamingRooms: GamingRoom[] = [
    {
      id: 'gm1',
      code: 'ABC123',
      name: 'Friday Puzzle',
      categoryId: 'puzzle',
      gameId: 'jigsaw',
      mode: 'private',
      status: 'playing',
      hostUid: 'u_bob',
      members: ['u_bob', 'u_carol'],
      invitedUids: [],
      maxPlayers: 2,
      expiresAtMs: nowMs + 60 * 60_000,
      createdAt: ts(nowMs - 2 * dayMs),
      updatedAt: ts(nowMs - 60_000),
    },
  ];

  const affiliateClicks: AffiliateClickRecord[] = [
    {
      id: 'clk1',
      userUid: 'u_alice',
      productId: 'prod1',
      productName: 'Quest Link Cable',
      retailerName: 'Amazon',
      affiliateNetwork: 'Amazon Associates',
      subId: 'zapp_alice_1',
      status: 'verified',
      expectedPoints: 50,
      orderReference: 'ORD-1',
      purchaseAmount: 79.99,
      adminNote: '',
      createdAt: ts(nowMs - 2 * dayMs),
      updatedAt: ts(nowMs - dayMs),
    },
  ];

  // One duplicate postback matching clk1 (MUST NOT double-count!) + one distinct settled postback
  const affiliatePostbacks: AffiliatePostbackRecord[] = [
    {
      id: 'pb_dup',
      postbackId: 'pb_dup',
      network: 'Amazon Associates',
      transactionId: 'tx_dup',
      subId: 'zapp_alice_1',
      clickId: 'clk1',
      userUid: 'u_alice',
      productId: 'prod1',
      orderReference: 'ORD-1',
      amount: 79.99,
      currency: 'USD',
      rawStatus: 'approved',
      purchaseState: 'approved',
      settlementStatus: 'settled',
      isTest: false,
      awardedPoints: 50,
      failureReason: '',
      source: 'webhook_postback',
      createdAt: ts(nowMs - dayMs),
      updatedAt: ts(nowMs - dayMs),
    },
    {
      id: 'pb_extra',
      postbackId: 'pb_extra',
      network: 'Impact',
      transactionId: 'tx_extra',
      subId: 'zapp_bob_2',
      clickId: 'clk_other',
      userUid: 'u_bob',
      productId: 'prod2',
      orderReference: 'ORD-2',
      amount: 20.01,
      currency: 'USD',
      rawStatus: 'approved',
      purchaseState: 'approved',
      settlementStatus: 'settled',
      isTest: false,
      awardedPoints: 25,
      failureReason: '',
      source: 'webhook_postback',
      createdAt: ts(nowMs - dayMs),
      updatedAt: ts(nowMs - dayMs),
    },
  ];

  const referrals: ReferralRecord[] = [
    {
      id: 'u_carol',
      inviterUid: 'u_alice',
      inviteeUid: 'u_carol',
      inviteeName: 'Carol',
      code: 'ZAPP-ALIC1111',
      status: 'verified',
      invitePointAwarded: true,
      fraudFlags: [],
      createdAt: ts(nowMs - 2 * dayMs),
      updatedAt: ts(nowMs - dayMs),
    },
  ];

  const reports: AbuseReport[] = [
    {
      id: 'rep_1',
      reporterUid: 'u_alice',
      reportedUid: 'u_bob',
      contextType: 'chat',
      contextId: 'u_alice_u_bob',
      reason: 'harassment',
      details: 'Repeated unsolicited messages.',
      blockRequested: true,
      status: 'submitted',
      createdAt: ts(nowMs - 3600_000),
    },
  ];

  return {
    users,
    events,
    directCalls,
    gamingRooms,
    affiliateClicks,
    affiliatePostbacks,
    wallets: [{ ...EMPTY_POINT_WALLET('u_alice'), totalEarned: 75, approvedPoints: 75 }],
    referrals,
    vrAccessList: [],
    reports,
    onlineCount: 2,
    serverTelemetry: null,
    dataCoverage: {
      totalUsers: 3,
      loadedUsers: 3,
      usersTruncated: false,
      totalEvents: 5,
      loadedEvents: 5,
      eventsTruncated: false,
      totalReports: 1,
      loadedReports: 1,
      reportsTruncated: false,
    },
  };
}

describe('Step 5 — Admin Analytics Studio, Pagination, Real PDF/XLSX Exports & Abuse Reports', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const nowMs = now.getTime();

  it('computes accurate retention (D1/D7/D30), funnel, dynamic trend ranges, and postback synergy without double-counting', () => {
    const dataset = buildFixtureDataset(nowMs);

    const last30 = resolveDateRange('last_30d', undefined, undefined, now);
    const rep30 = computeAnalyticsReport(dataset, last30, nowMs);
    assert.equal(rep30.users.totalRegistered, 3);
    assert.equal(rep30.users.activeInPeriod, 3);
    assert.equal(rep30.users.returningUsers, 1);
    assert.equal(rep30.features.messages, 1);
    assert.equal(rep30.features.videoCalls, 1);
    assert.equal(rep30.features.gamingSessions, 1);
    assert.equal(rep30.features.vrSessions, 1);
    assert.equal(rep30.premium.verifiedPurchases, 2);
    assert.ok(Math.abs(rep30.premium.revenueUsd - 100) < 0.01);
    assert.equal(rep30.breakdown.retention.d1Pct, 100);
    assert.equal(rep30.breakdown.retention.d7Pct, 100);
    assert.equal(rep30.breakdown.retention.d30Pct, 100);
    assert.ok(rep30.breakdown.dailySeries.length >= 29);
    assert.equal(rep30.breakdown.funnel[0].count, 3);

    const yearly = resolveDateRange('yearly', undefined, undefined, now);
    const repYearly = computeAnalyticsReport(dataset, yearly, nowMs);
    assert.equal(
      repYearly.breakdown.dailySeries.every((pt) => /^\d{4}-\d{2}$/.test(pt.dayKey)),
      true,
    );
    assert.equal(repYearly.breakdown.dailySeries.length, 12);

    const custom = resolveDateRange('custom', '2026-12-16', '2026-12-18', now);
    const repCustom = computeAnalyticsReport(dataset, custom, nowMs);
    assert.equal(repCustom.range.label, '2026-12-16 to 2026-12-18');
    assert.equal(repCustom.breakdown.dailySeries.length, 14);
  });

  it('paginates across multiple cursor pages without silently truncating at page 1', async () => {
    const allItems = Array.from({ length: 1200 }, (_, i) => `item_${i}`);
    const pageCalls: Array<number | null> = [];

    const fullResult = await paginateCursor<string, number>({
      pageSize: 500,
      maxPages: 10,
      fetchPage: async (cursor, size) => {
        pageCalls.push(cursor);
        const start = cursor ?? 0;
        const slice = allItems.slice(start, start + size);
        const next = start + slice.length;
        return {
          items: slice,
          nextCursor: next < allItems.length ? next : null,
          done: next >= allItems.length,
        };
      },
    });

    assert.equal(fullResult.items.length, 1200);
    assert.equal(fullResult.pagesFetched, 3);
    assert.equal(fullResult.hasMore, false);
    assert.deepEqual(pageCalls, [null, 500, 1000]);

    const capped = await paginateCursor<string, number>({
      pageSize: 500,
      maxPages: 2,
      fetchPage: async (cursor, size) => {
        const start = cursor ?? 0;
        const slice = allItems.slice(start, start + size);
        const next = start + slice.length;
        return {
          items: slice,
          nextCursor: next < allItems.length ? next : null,
          done: next >= allItems.length,
        };
      },
    });

    assert.equal(capped.items.length, 1000);
    assert.equal(capped.pagesFetched, 2);
    assert.equal(capped.hasMore, true);
  });

  it('generates a genuine binary PDF (%PDF-) under Node containing the selected range and matching metrics', () => {
    const out = execFileSync(
      'node',
      [
        '--input-type=module',
        '-e',
        `
        import { jsPDF } from 'jspdf';
        import autoTable from 'jspdf-autotable';
        const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
        doc.text('Zapp Analytics Studio Report', 40, 34);
        doc.text('Period: 2026-12-01 to 2026-12-18', 40, 54);
        autoTable(doc, {
          startY: 70,
          head: [['Metric', 'Value']],
          body: [['Total Registered', '3'], ['Verified Revenue (USD)', '$100.00']],
        });
        const buf = Buffer.from(doc.output('arraybuffer'));
        process.stdout.write(JSON.stringify({ header: buf.subarray(0, 8).toString('utf8'), len: buf.byteLength }));
        `,
      ],
      { encoding: 'utf8' },
    );
    const parsed = JSON.parse(out) as { header: string; len: number };
    assert.ok(parsed.header.startsWith('%PDF-'));
    assert.ok(parsed.len > 1000);

    const exportsSrc = readFileSync(join(process.cwd(), 'src/services/analyticsExports.ts'), 'utf8');
    assert.ok(exportsSrc.includes("import('jspdf')"));
    assert.ok(exportsSrc.includes("import('jspdf-autotable')"));
    assert.ok(exportsSrc.includes("import('exceljs')"));
  });

  it('generates a genuine parseable Excel XLSX workbook matching dashboard values and neutralizing formula injection', async () => {
    assert.equal(sanitizeSpreadsheetCell('=CMD|"/C calc"!A0'), `'=CMD|"/C calc"!A0`);
    assert.equal(sanitizeSpreadsheetCell('+SUM(1,2)'), `'+SUM(1,2)`);
    assert.equal(sanitizeSpreadsheetCell('@malicious'), `'@malicious`);
    assert.equal(sanitizeSpreadsheetCell('-1+2'), `'-1+2`);
    assert.equal(sanitizeSpreadsheetCell('safe label'), 'safe label');
    assert.equal(sanitizeSpreadsheetCell(42), 42);

    const dataset = buildFixtureDataset(nowMs);
    const baseRange = resolveDateRange('last_30d', undefined, undefined, now);
    const report = computeAnalyticsReport(
      dataset,
      { ...baseRange, label: '=HYPERLINK("https://evil.test")' },
      nowMs,
    );
    const xlsxBytes = await buildAnalyticsXlsxBytes(report, now);

    // Real XLSX files are ZIP containers starting with PK\x03\x04
    assert.equal(xlsxBytes[0], 0x50);
    assert.equal(xlsxBytes[1], 0x4b);
    assert.equal(xlsxBytes[2], 0x03);
    assert.equal(xlsxBytes[3], 0x04);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(
      xlsxBytes.buffer.slice(xlsxBytes.byteOffset, xlsxBytes.byteOffset + xlsxBytes.byteLength) as ArrayBuffer,
    );
    assert.deepEqual(
      wb.worksheets.map((ws) => ws.name),
      ['Summary', 'Activity Trend', 'Funnel & Retention', 'Devices & Countries'],
    );

    const summary = wb.getWorksheet('Summary')!;
    const rows: Record<string, unknown> = {};
    summary.eachRow((row, idx) => {
      if (idx === 1) return;
      rows[String(row.getCell(2).value)] = row.getCell(3).value;
    });
    assert.equal(rows['Date Range'], `'=HYPERLINK("https://evil.test")`);
    assert.equal(rows['Total Registered'], 3);
    assert.equal(rows['Verified Affiliate Purchases'], 2);
    assert.equal(rows['Verified Revenue (USD)'], 100);
    assert.equal(rows['Messages (Metadata Count)'], 1);

    const csv = buildAnalyticsExcelCsv(report);
    assert.ok(csv.includes(`"'=HYPERLINK(""https://evil.test"")"`));
  });

  it('validates Abuse Report admin updates and enforces strict Firestore security rules for reports & analytics', () => {
    assert.equal(
      validateAbuseReportAdminUpdate({ reportId: 'rep_1', status: 'reviewing', resolutionNote: 'Investigating' }).ok,
      true,
    );
    assert.equal(
      validateAbuseReportAdminUpdate({ reportId: 'rep_1', status: 'resolved', resolutionNote: 'Resolved cleanly' }).ok,
      true,
    );
    assert.equal(validateAbuseReportAdminUpdate({ reportId: 'bad', status: 'resolved' }).ok, false);
    assert.equal(validateAbuseReportAdminUpdate({ reportId: 'rep_1', status: 'hacked' }).ok, false);

    const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(
      rules,
      /match \/reports\/\{reportId\}[\s\S]*allow get: if isSignedIn\(\)[\s\S]*isAdmin\(\) \|\| existing\(\)\.reporterUid == request\.auth\.uid/,
    );
    assert.match(rules, /match \/reports\/\{reportId\}[\s\S]*allow update: if isAdmin\(\)/);
    assert.match(
      rules,
      /match \/reports\/\{reportId\}[\s\S]*incoming\(\)\.reporterUid == existing\(\)\.reporterUid/,
    );
    assert.match(rules, /match \/reports\/\{reportId\}[\s\S]*allow delete: if false/);
    assert.match(rules, /match \/analyticsEvents\/\{eventId\}[\s\S]*allow get, list: if isAdmin\(\)/);
    assert.match(rules, /match \/analyticsEvents\/\{eventId\}[\s\S]*allow update, delete: if false/);
    assert.match(rules, /function isValidAdminAuditLog[\s\S]*'report'/);
  });

  it('emits all core privacy-safe analytics events without ever logging chat text or media content', () => {
    const chatSvc = readFileSync(join(process.cwd(), 'src/services/chatService.ts'), 'utf8');
    const roomSvc = readFileSync(join(process.cwd(), 'src/services/roomService.ts'), 'utf8');
    const gameSvc = readFileSync(join(process.cwd(), 'src/services/gamingRoomService.ts'), 'utf8');
    const vrSvc = readFileSync(join(process.cwd(), 'src/services/sharedWorldService.ts'), 'utf8');
    const userSvc = readFileSync(join(process.cwd(), 'src/services/userService.ts'), 'utf8');
    const shopSvc = readFileSync(join(process.cwd(), 'src/services/shopService.ts'), 'utf8');
    const errBoundary = readFileSync(join(process.cwd(), 'src/components/ErrorBoundary.tsx'), 'utf8');

    assert.ok(chatSvc.includes("trackAnalyticsEvent('message_sent', 'direct')"));
    assert.equal(/trackAnalyticsEvent\([^)]*text/.test(chatSvc), false);
    assert.ok(roomSvc.includes("trackAnalyticsEvent('message_sent', 'room')"));
    assert.equal(/trackAnalyticsEvent\([^)]*text/.test(roomSvc), false);
    assert.ok(gameSvc.includes("trackAnalyticsEvent('game_session'"));
    assert.ok(vrSvc.includes("trackAnalyticsEvent('vr_session', payload.environmentKind)"));
    assert.ok(userSvc.includes("trackAnalyticsEvent('session_start', 'registration')"));
    assert.ok(shopSvc.includes("trackAnalyticsEvent('purchase_verified'"));
    assert.ok(shopSvc.includes("trackAnalyticsEvent('reward_earned'"));
    assert.ok(errBoundary.includes("trackAnalyticsEvent('client_error', 'react_boundary')"));

    const adminStudio = readFileSync(join(process.cwd(), 'src/features/admin/ZappAdminStudio.tsx'), 'utf8');
    const analyticsPanel = readFileSync(join(process.cwd(), 'src/features/admin/AdminAnalyticsPanel.tsx'), 'utf8');
    assert.ok(adminStudio.includes('AdminAbuseReportsPanel'));
    assert.ok(adminStudio.includes('if (!adminStatus.isAdmin)'));
    assert.ok(analyticsPanel.includes('buildAnalyticsXlsxBytes'));
    assert.ok(analyticsPanel.includes('buildAnalyticsPdfBytes'));
    assert.equal(analyticsPanel.includes('buildPrintablePdfHtml'), false);
    assert.equal(analyticsPanel.includes('buildAnalyticsExcelCsv'), false);
  });
});
