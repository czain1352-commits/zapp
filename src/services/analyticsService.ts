import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  QueryConstraint,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
} from 'firebase/firestore';
import { resolveApiUrl } from '../core/apiOrigin';
import { COLLECTIONS } from '../core/constants';
import { auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  AbuseReport,
  AffiliateClickRecord,
  AffiliatePostbackRecord,
  AnalyticsEventDoc,
  AnalyticsEventType,
  AnalyticsPlatform,
  AppUser,
  DirectCall,
  GamingRoom,
  PointWallet,
  ReferralRecord,
  VrUserAccess,
} from '../models/types';

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) for any string cell
 * beginning with formula trigger characters.
 */
export function sanitizeSpreadsheetCell(value: string | number | boolean): string | number | boolean {
  if (typeof value !== 'string') return value;
  const trimmedStart = value.replace(/^ +/, '');
  if (
    value.startsWith('=') ||
    value.startsWith('+') ||
    value.startsWith('-') ||
    value.startsWith('@') ||
    value.startsWith('\t') ||
    value.startsWith('\r') ||
    (trimmedStart.length > 0 && /^[=+\-@\t\r]/.test(trimmedStart))
  ) {
    return `'${value}`;
  }
  return value;
}

export type AnalyticsDatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7d'
  | 'last_30d'
  | 'monthly'
  | 'yearly'
  | 'custom';

export interface AnalyticsDateRange {
  preset: AnalyticsDatePreset;
  startMs: number;
  endMs: number;
  label: string;
}

export function detectAnalyticsPlatform(): AnalyticsPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = (navigator.userAgent || '').toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/windows/.test(ua)) return 'windows';
  if (/macintosh|mac os x/.test(ua)) return 'macos';
  if (/linux/.test(ua)) return 'linux';
  return 'other';
}

export function detectCountryCode(): string {
  if (typeof navigator === 'undefined') return 'UN';
  const locale = navigator.language || '';
  const parts = locale.split('-');
  if (parts.length >= 2 && /^[a-zA-Z]{2}$/.test(parts[1])) {
    return parts[1].toUpperCase();
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Karachi')) return 'PK';
    if (tz.includes('London')) return 'GB';
    if (tz.includes('New_York') || tz.includes('Los_Angeles') || tz.includes('Chicago')) return 'US';
    if (tz.includes('Dubai')) return 'AE';
    if (tz.includes('Riyadh')) return 'SA';
    if (tz.includes('Kolkata')) return 'IN';
    if (tz.includes('Tokyo')) return 'JP';
  } catch {
    // Fallback
  }
  return 'UN';
}

export function toDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function resolveDateRange(
  preset: AnalyticsDatePreset,
  customStart?: string,
  customEnd?: string,
  now = new Date(),
): AnalyticsDateRange {
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  switch (preset) {
    case 'today':
      return { preset, startMs: startOfToday, endMs: endOfToday, label: 'Today' };
    case 'yesterday':
      return {
        preset,
        startMs: startOfToday - dayMs,
        endMs: startOfToday - 1,
        label: 'Yesterday',
      };
    case 'last_7d':
      return { preset, startMs: startOfToday - 6 * dayMs, endMs: endOfToday, label: 'Last 7 Days' };
    case 'last_30d':
      return { preset, startMs: startOfToday - 29 * dayMs, endMs: endOfToday, label: 'Last 30 Days' };
    case 'monthly': {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
      return { preset, startMs: monthStart, endMs: endOfToday, label: 'This Month' };
    }
    case 'yearly': {
      const yearStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0).getTime();
      return { preset, startMs: yearStart, endMs: endOfToday, label: 'This Year' };
    }
    case 'custom': {
      const s = customStart ? new Date(`${customStart}T00:00:00`).getTime() : startOfToday - 6 * dayMs;
      const e = customEnd ? new Date(`${customEnd}T23:59:59.999`).getTime() : endOfToday;
      const validStart = Number.isFinite(s) ? s : startOfToday - 6 * dayMs;
      const validEnd = Number.isFinite(e) && e >= validStart ? e : endOfToday;
      return {
        preset,
        startMs: validStart,
        endMs: validEnd,
        label: `${customStart || toDayKey(new Date(validStart))} to ${customEnd || toDayKey(new Date(validEnd))}`,
      };
    }
  }
}

const lastEventThrottle = new Map<string, number>();

/**
 * Records privacy-safe aggregate metadata only.
 * Never logs message content, private conversation details, or call audio/video.
 */
export async function trackAnalyticsEvent(
  eventType: AnalyticsEventType,
  metaLabel = '',
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const throttleKey = `${user.uid}:${eventType}`;
  const now = Date.now();
  const minGapMs =
    eventType === 'session_start'
      ? 10 * 60_000
      : eventType === 'message_sent'
        ? 5_000
        : eventType === 'client_error'
          ? 30_000
          : 0;
  if (minGapMs > 0) {
    const prev = lastEventThrottle.get(throttleKey) || 0;
    if (now - prev < minGapMs) return;
    lastEventThrottle.set(throttleKey, now);
  }

  const eventId = `ev_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, COLLECTIONS.ANALYTICS_EVENTS, eventId), {
      actorUid: user.uid,
      eventType,
      platform: detectAnalyticsPlatform(),
      countryCode: detectCountryCode(),
      dayKey: toDayKey(new Date(now)),
      metaLabel: metaLabel.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 60),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Analytics must never interrupt primary user workflows
  }
}

export interface ServerTelemetrySnapshot {
  uptimeSec: number;
  registeredPushUsers: number;
  registeredPushDevices: number;
  postbackWebhookConfigured: boolean;
  recentErrors: Array<{ ts: number; path: string; status: number; message: string }>;
  recentPostbacks: Array<{
    ts: number;
    subId: string;
    network: string;
    orderRef: string;
    amount: number;
    status: string;
  }>;
}

export interface PaginatedResult<T> {
  items: T[];
  pagesFetched: number;
  hasMore: boolean;
}

/**
 * Pure cursor-pagination driver used by Firestore loaders and unit tests.
 * Never silently stops at page 1 when more pages exist up to maxPages.
 */
export async function paginateCursor<T, C>(params: {
  fetchPage: (cursor: C | null, pageSize: number) => Promise<{ items: T[]; nextCursor: C | null; done: boolean }>;
  pageSize?: number;
  maxPages?: number;
}): Promise<PaginatedResult<T>> {
  const pageSize = Math.max(1, Math.min(params.pageSize ?? 500, 1000));
  const maxPages = Math.max(1, Math.min(params.maxPages ?? 25, 100));
  const all: T[] = [];
  let cursor: C | null = null;
  let pagesFetched = 0;
  let hasMore = false;

  while (pagesFetched < maxPages) {
    const page = await params.fetchPage(cursor, pageSize);
    pagesFetched += 1;
    all.push(...page.items);
    if (page.done || page.nextCursor === null || page.items.length < pageSize) {
      hasMore = false;
      break;
    }
    cursor = page.nextCursor;
    if (pagesFetched === maxPages) {
      hasMore = true;
    }
  }

  return { items: all, pagesFetched, hasMore };
}

async function fetchCollectionPaginated<T>(
  collectionName: string,
  baseConstraints: QueryConstraint[],
  mapDoc: (snap: QueryDocumentSnapshot) => T,
  opts?: { pageSize?: number; maxPages?: number; useDocIdTieBreaker?: boolean },
): Promise<PaginatedResult<T>> {
  const pageSize = opts?.pageSize ?? 500;
  const maxPages = opts?.maxPages ?? 20;
  const colRef = collection(db, collectionName);

  return paginateCursor<T, QueryDocumentSnapshot>({
    pageSize,
    maxPages,
    fetchPage: async (cursor, size) => {
      const constraints: QueryConstraint[] = [...baseConstraints];
      if (opts?.useDocIdTieBreaker !== false) {
        constraints.push(orderBy(documentId(), 'asc'));
      }
      if (cursor) {
        constraints.push(startAfter(cursor));
      }
      constraints.push(limit(size));
      const snap = await getDocs(query(colRef, ...constraints));
      const items = snap.docs.map(mapDoc);
      const nextCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      return {
        items,
        nextCursor,
        done: snap.docs.length < size,
      };
    },
  });
}

async function fetchExactCount(collectionName: string, fallback: number): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, collectionName));
    const n = snap.data().count;
    return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

export interface AnalyticsDataCoverage {
  totalUsers: number;
  loadedUsers: number;
  usersTruncated: boolean;
  totalEvents: number;
  loadedEvents: number;
  eventsTruncated: boolean;
  totalReports: number;
  loadedReports: number;
  reportsTruncated: boolean;
}

export interface AdminAnalyticsDataset {
  users: AppUser[];
  events: AnalyticsEventDoc[];
  directCalls: DirectCall[];
  gamingRooms: GamingRoom[];
  affiliateClicks: AffiliateClickRecord[];
  affiliatePostbacks?: AffiliatePostbackRecord[];
  wallets: PointWallet[];
  referrals: ReferralRecord[];
  vrAccessList: VrUserAccess[];
  reports: AbuseReport[];
  onlineCount: number;
  serverTelemetry: ServerTelemetrySnapshot | null;
  dataCoverage?: AnalyticsDataCoverage;
}

export async function loadAdminAnalyticsDataset(): Promise<AdminAnalyticsDataset> {
  const safeGet = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  };

  const emptyPage = <T,>(): PaginatedResult<T> => ({ items: [], pagesFetched: 0, hasMore: false });

  const [
    usersPage,
    eventsPage,
    directCallsPage,
    gamingRoomsPage,
    affiliateClicksPage,
    affiliatePostbacksPage,
    walletsPage,
    referralsPage,
    vrAccessPage,
    reportsPage,
    serverTelemetry,
  ] = await Promise.all([
    safeGet(
      () =>
        fetchCollectionPaginated<AppUser>(COLLECTIONS.USERS, [], (d) => d.data() as AppUser, {
          pageSize: 500,
          maxPages: 20,
        }),
      emptyPage<AppUser>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<AnalyticsEventDoc>(
          COLLECTIONS.ANALYTICS_EVENTS,
          [orderBy('createdAt', 'desc')],
          (d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsEventDoc, 'id'>) }),
          { pageSize: 500, maxPages: 20, useDocIdTieBreaker: false },
        ),
      emptyPage<AnalyticsEventDoc>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<DirectCall>(
          COLLECTIONS.DIRECT_CALLS,
          [orderBy('updatedAt', 'desc')],
          (d) => ({ id: d.id, ...(d.data() as Omit<DirectCall, 'id'>) }),
          { pageSize: 250, maxPages: 12, useDocIdTieBreaker: false },
        ),
      emptyPage<DirectCall>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<GamingRoom>(
          COLLECTIONS.GAMING_ROOMS,
          [],
          (d) => ({ id: d.id, ...(d.data() as Omit<GamingRoom, 'id'>) }),
          { pageSize: 250, maxPages: 10 },
        ),
      emptyPage<GamingRoom>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<AffiliateClickRecord>(
          COLLECTIONS.AFFILIATE_CLICKS,
          [orderBy('createdAt', 'desc')],
          (d) => ({ id: d.id, ...(d.data() as Omit<AffiliateClickRecord, 'id'>) }),
          { pageSize: 400, maxPages: 15, useDocIdTieBreaker: false },
        ),
      emptyPage<AffiliateClickRecord>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<AffiliatePostbackRecord>(
          COLLECTIONS.AFFILIATE_POSTBACKS,
          [orderBy('createdAt', 'desc')],
          (d) => ({ id: d.id, ...(d.data() as Omit<AffiliatePostbackRecord, 'id'>) }),
          { pageSize: 400, maxPages: 15, useDocIdTieBreaker: false },
        ),
      emptyPage<AffiliatePostbackRecord>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<PointWallet>(
          COLLECTIONS.POINT_WALLETS,
          [],
          (d) => d.data() as PointWallet,
          { pageSize: 400, maxPages: 15 },
        ),
      emptyPage<PointWallet>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<ReferralRecord>(
          COLLECTIONS.REFERRALS,
          [orderBy('createdAt', 'desc')],
          (d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) }),
          { pageSize: 400, maxPages: 15, useDocIdTieBreaker: false },
        ),
      emptyPage<ReferralRecord>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<VrUserAccess>(
          COLLECTIONS.VR_ACCESS,
          [],
          (d) => d.data() as VrUserAccess,
          { pageSize: 400, maxPages: 15 },
        ),
      emptyPage<VrUserAccess>(),
    ),
    safeGet(
      () =>
        fetchCollectionPaginated<AbuseReport>(
          COLLECTIONS.REPORTS,
          [orderBy('createdAt', 'desc')],
          (d) => ({ id: d.id, ...(d.data() as Omit<AbuseReport, 'id'>) }),
          { pageSize: 250, maxPages: 10, useDocIdTieBreaker: false },
        ),
      emptyPage<AbuseReport>(),
    ),
    safeGet(async () => {
      const user = auth.currentUser;
      const telemetryUrl = resolveApiUrl('/api/admin/telemetry');
      if (!user || !telemetryUrl) return null;
      const token = await user.getIdToken();
      const res = await fetch(telemetryUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      return (await res.json()) as ServerTelemetrySnapshot;
    }, null),
  ]);

  const users = usersPage.items;
  const events = eventsPage.items;
  const directCalls = directCallsPage.items;
  const gamingRooms = gamingRoomsPage.items;
  const affiliateClicks = affiliateClicksPage.items;
  const affiliatePostbacks = affiliatePostbacksPage.items;
  const wallets = walletsPage.items;
  const referrals = referralsPage.items;
  const vrAccessList = vrAccessPage.items;
  const reports = reportsPage.items;

  // Fetch exact server-side totals via Firestore count aggregation so large datasets are never misreported
  const [totalUsers, totalEvents, totalReports] = await Promise.all([
    fetchExactCount(COLLECTIONS.USERS, users.length),
    fetchExactCount(COLLECTIONS.ANALYTICS_EVENTS, events.length),
    fetchExactCount(COLLECTIONS.REPORTS, reports.length),
  ]);

  // Estimate currently online users from recent events (<15m) + active calls/rooms (zero per-user presence fanout)
  const fifteenMinAgo = Date.now() - 15 * 60_000;
  const activeUids = new Set<string>();
  for (const ev of events) {
    const ms = ev.createdAt?.toMillis?.() || 0;
    if (ms >= fifteenMinAgo) activeUids.add(ev.actorUid);
  }
  for (const c of directCalls) {
    if (c.status === 'ringing' || c.status === 'accepted' || c.status === 'connected') {
      c.members.forEach((m) => activeUids.add(m));
    }
  }
  for (const r of gamingRooms) {
    if (r.status === 'lobby' || r.status === 'playing') {
      r.members.forEach((m) => activeUids.add(m));
    }
  }

  return {
    users,
    events,
    directCalls,
    gamingRooms,
    affiliateClicks,
    affiliatePostbacks,
    wallets,
    referrals,
    vrAccessList,
    reports,
    onlineCount: Math.max(activeUids.size, auth.currentUser ? 1 : 0),
    serverTelemetry,
    dataCoverage: {
      totalUsers,
      loadedUsers: users.length,
      usersTruncated: usersPage.hasMore || totalUsers > users.length,
      totalEvents,
      loadedEvents: events.length,
      eventsTruncated: eventsPage.hasMore || totalEvents > events.length,
      totalReports,
      loadedReports: reports.length,
      reportsTruncated: reportsPage.hasMore || totalReports > reports.length,
    },
  };
}

export interface ComputedAnalyticsReport {
  range: AnalyticsDateRange;
  users: {
    onlineNow: number;
    activeInPeriod: number;
    totalRegistered: number;
    newToday: number;
    newInPeriod: number;
    returningUsers: number;
    inactiveAccounts: number;
    dailyGrowthPct: number;
    weeklyGrowthPct: number;
    monthlyGrowthPct: number;
    yearlyGrowthPct: number;
  };
  features: {
    messages: number;
    voiceCalls: number;
    videoCalls: number;
    gamingSessions: number;
    vrSessions: number;
    invitations: number;
    rewardPointsIssued: number;
    shoppingClicks: number;
  };
  premium: {
    premiumUsers: number;
    freeTrials: number;
    activeSubscriptions: number;
    expiredSubscriptions: number;
    verifiedPurchases: number;
    revenueUsd: number;
    referralRewardsAwarded: number;
  };
  live: {
    activeUsers: number;
    ongoingCalls: number;
    activeGames: number;
    activeChatsRecent: number;
    vrActivity: number;
    serverErrors: number;
    clientFirebaseErrors: number;
  };
  breakdown: {
    countries: Array<{ code: string; count: number; pct: number }>;
    devices: Array<{ platform: string; count: number; pct: number }>;
    retention: { d1Pct: number; d7Pct: number; d30Pct: number };
    funnel: Array<{ step: string; count: number; pct: number }>;
    dailySeries: Array<{ dayKey: string; signups: number; events: number }>;
  };
  comparison: {
    prevNewUsers: number;
    prevActiveEvents: number;
    newUsersDeltaPct: number;
    eventsDeltaPct: number;
  };
  dataCoverage?: AnalyticsDataCoverage;
}

function pctDelta(curr: number, prev: number): number {
  if (prev <= 0) return curr > 0 ? 100 : 0;
  return Math.round(((curr - prev) / prev) * 100);
}

export function computeAnalyticsReport(
  dataset: AdminAnalyticsDataset,
  range: AnalyticsDateRange,
  nowMs = Date.now(),
): ComputedAnalyticsReport {
  const dayMs = 24 * 60 * 60 * 1000;
  const periodSpan = Math.max(dayMs, range.endMs - range.startMs);
  const prevStartMs = range.startMs - periodSpan;
  const prevEndMs = range.startMs - 1;

  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();

  const eventsInPeriod = dataset.events.filter((e) => {
    const t = e.createdAt?.toMillis?.() || 0;
    return t >= range.startMs && t <= range.endMs;
  });

  const eventsInPrev = dataset.events.filter((e) => {
    const t = e.createdAt?.toMillis?.() || 0;
    return t >= prevStartMs && t <= prevEndMs;
  });

  const userCreatedMs = (u: AppUser) => u.createdAt?.toMillis?.() || 0;
  const totalRegistered = Math.max(dataset.users.length, dataset.dataCoverage?.totalUsers ?? 0);
  const newToday = dataset.users.filter((u) => userCreatedMs(u) >= todayMs).length;
  const newYesterday = dataset.users.filter((u) => {
    const t = userCreatedMs(u);
    return t >= todayMs - dayMs && t < todayMs;
  }).length;
  const newLast7 = dataset.users.filter((u) => userCreatedMs(u) >= nowMs - 7 * dayMs).length;
  const newPrev7 = dataset.users.filter((u) => {
    const t = userCreatedMs(u);
    return t >= nowMs - 14 * dayMs && t < nowMs - 7 * dayMs;
  }).length;
  const newLast30 = dataset.users.filter((u) => userCreatedMs(u) >= nowMs - 30 * dayMs).length;
  const newPrev30 = dataset.users.filter((u) => {
    const t = userCreatedMs(u);
    return t >= nowMs - 60 * dayMs && t < nowMs - 30 * dayMs;
  }).length;
  const newLast365 = dataset.users.filter((u) => userCreatedMs(u) >= nowMs - 365 * dayMs).length;
  const newPrev365 = dataset.users.filter((u) => {
    const t = userCreatedMs(u);
    return t >= nowMs - 730 * dayMs && t < nowMs - 365 * dayMs;
  }).length;

  const newInPeriod = dataset.users.filter((u) => {
    const t = userCreatedMs(u);
    return t >= range.startMs && t <= range.endMs;
  }).length;
  const prevNewUsers = dataset.users.filter((u) => {
    const t = userCreatedMs(u);
    return t >= prevStartMs && t <= prevEndMs;
  }).length;

  const activeUidsInPeriod = new Set(eventsInPeriod.map((e) => e.actorUid));
  const returningUsers = Array.from(activeUidsInPeriod).filter((uid) => {
    const u = dataset.users.find((x) => x.uid === uid);
    if (!u) return false;
    const created = userCreatedMs(u);
    return created > 0 && created < range.startMs;
  }).length;

  const activeLast30Uids = new Set(
    dataset.events
      .filter((e) => (e.createdAt?.toMillis?.() || 0) >= nowMs - 30 * dayMs)
      .map((e) => e.actorUid),
  );
  const inactiveAccounts = Math.max(0, totalRegistered - activeLast30Uids.size);

  // Feature metrics
  const countEv = (type: AnalyticsEventType) => eventsInPeriod.filter((e) => e.eventType === type).length;
  const callsInPeriod = dataset.directCalls.filter((c) => {
    const t = c.createdAt?.toMillis?.() || 0;
    return t >= range.startMs && t <= range.endMs;
  });
  const voiceCalls = Math.max(
    countEv('voice_call'),
    callsInPeriod.filter((c) => c.callType === 'voice').length,
  );
  const videoCalls = Math.max(
    countEv('video_call'),
    callsInPeriod.filter((c) => c.callType === 'video').length,
  );
  const gamingSessions = Math.max(
    countEv('game_session'),
    dataset.gamingRooms.filter((r) => {
      const t = r.createdAt?.toMillis?.() || 0;
      return t >= range.startMs && t <= range.endMs;
    }).length,
  );
  const invitations = Math.max(
    countEv('invite_sent'),
    dataset.referrals.filter((r) => {
      const t = r.createdAt?.toMillis?.() || 0;
      return t >= range.startMs && t <= range.endMs;
    }).length,
  );
  const shoppingClicks = Math.max(
    countEv('shop_click'),
    dataset.affiliateClicks.filter((c) => {
      const t = c.createdAt?.toMillis?.() || 0;
      return t >= range.startMs && t <= range.endMs;
    }).length,
  );
  const rewardPointsIssued = dataset.wallets.reduce((sum, w) => sum + (w.totalEarned || 0), 0);

  // Premium & affiliate revenue (include settled Step 4 postbacks not already tied to a verified click)
  const verifiedClicks = dataset.affiliateClicks.filter((c) => c.status === 'verified');
  const verifiedClickIds = new Set(verifiedClicks.map((c) => c.id));
  const extraSettledPostbacks = (dataset.affiliatePostbacks || []).filter(
    (pb) => !pb.isTest && pb.settlementStatus === 'settled' && (!pb.clickId || !verifiedClickIds.has(pb.clickId)),
  );
  const verifiedPurchases = verifiedClicks.length + extraSettledPostbacks.length;
  const revenueUsd =
    verifiedClicks.reduce((sum, c) => sum + (c.purchaseAmount || 0), 0) +
    extraSettledPostbacks.reduce((sum, pb) => sum + (pb.amount || 0), 0);
  const referralRewardsAwarded = dataset.referrals.filter((r) => r.invitePointAwarded).length;
  const activeSubscriptions = dataset.vrAccessList.filter(
    (v) => v.activePackageId && v.expiresAtMs > nowMs,
  ).length;
  const expiredSubscriptions = dataset.vrAccessList.filter(
    (v) => v.activePackageId && v.expiresAtMs > 0 && v.expiresAtMs <= nowMs,
  ).length;
  const freeTrials = dataset.vrAccessList.filter((v) => v.trialStatus === 'active' || v.trialStatus === 'used').length;

  // Live activity
  const ongoingCalls = dataset.directCalls.filter(
    (c) => c.status === 'ringing' || c.status === 'accepted' || c.status === 'connected',
  ).length;
  const activeGames = dataset.gamingRooms.filter(
    (r) => r.status === 'lobby' || r.status === 'playing',
  ).length;
  const recentHour = nowMs - 60 * 60_000;
  const activeChatsRecent = new Set(
    dataset.events
      .filter((e) => e.eventType === 'message_sent' && (e.createdAt?.toMillis?.() || 0) >= recentHour)
      .map((e) => e.actorUid),
  ).size;
  const vrActivity = dataset.events.filter(
    (e) => e.eventType === 'vr_session' && (e.createdAt?.toMillis?.() || 0) >= recentHour,
  ).length;
  const clientFirebaseErrors = dataset.events.filter((e) => e.eventType === 'client_error').length;
  const serverErrors = dataset.serverTelemetry?.recentErrors?.length || 0;

  // Country & device breakdowns
  const countryMap = new Map<string, number>();
  const deviceMap = new Map<string, number>();
  for (const ev of eventsInPeriod) {
    countryMap.set(ev.countryCode || 'UN', (countryMap.get(ev.countryCode || 'UN') || 0) + 1);
    deviceMap.set(ev.platform || 'other', (deviceMap.get(ev.platform || 'other') || 0) + 1);
  }
  const evTotal = Math.max(1, eventsInPeriod.length);
  const countries = Array.from(countryMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([code, count]) => ({ code, count, pct: Math.round((count / evTotal) * 100) }));
  const devices = Array.from(deviceMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([platform, count]) => ({ platform, count, pct: Math.round((count / evTotal) * 100) }));

  // Retention D1, D7, D30
  const eventsByUser = new Map<string, number[]>();
  for (const ev of dataset.events) {
    const t = ev.createdAt?.toMillis?.() || 0;
    if (!t) continue;
    const arr = eventsByUser.get(ev.actorUid) || [];
    arr.push(t);
    eventsByUser.set(ev.actorUid, arr);
  }
  const computeRetention = (daysOffset: number): number => {
    const eligible = dataset.users.filter((u) => {
      const c = userCreatedMs(u);
      return c > 0 && nowMs - c >= daysOffset * dayMs;
    });
    if (eligible.length === 0) return 0;
    const retained = eligible.filter((u) => {
      const c = userCreatedMs(u);
      const userEvs = eventsByUser.get(u.uid) || [];
      return userEvs.some((t) => t >= c + daysOffset * dayMs);
    }).length;
    return Math.round((retained / eligible.length) * 100);
  };

  // Funnel: Registered -> Active -> Social/Game -> Shop/Reward
  const socialOrGameUids = new Set(
    dataset.events
      .filter((e) =>
        ['message_sent', 'voice_call', 'video_call', 'game_session'].includes(e.eventType),
      )
      .map((e) => e.actorUid),
  );
  const rewardOrShopUids = new Set([
    ...dataset.affiliateClicks.map((c) => c.userUid),
    ...dataset.referrals.map((r) => r.inviterUid),
  ]);
  const funnelBase = Math.max(1, totalRegistered);
  const funnel = [
    { step: 'Registered Accounts', count: totalRegistered, pct: 100 },
    {
      step: 'Active Sessions',
      count: activeLast30Uids.size,
      pct: Math.round((activeLast30Uids.size / funnelBase) * 100),
    },
    {
      step: 'Chat, Call & Gaming Users',
      count: socialOrGameUids.size,
      pct: Math.round((socialOrGameUids.size / funnelBase) * 100),
    },
    {
      step: 'Store & Rewards Participants',
      count: rewardOrShopUids.size,
      pct: Math.round((rewardOrShopUids.size / funnelBase) * 100),
    },
  ];

  // Dynamic trend series:
  // - <= 14d range: trailing 14 days (consistent short-window chart)
  // - 15..62d range: daily buckets across the exact selected range
  // - > 62d range: monthly buckets (YYYY-MM) across the exact selected range
  const rangeDays = Math.max(1, Math.round((range.endMs - range.startMs) / dayMs) + 1);
  const dailySeries: Array<{ dayKey: string; signups: number; events: number }> = [];
  if (rangeDays <= 14) {
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(nowMs - i * dayMs);
      const key = toDayKey(d);
      const signups = dataset.users.filter((u) => {
        const t = userCreatedMs(u);
        return t > 0 && toDayKey(new Date(t)) === key;
      }).length;
      const evCount = dataset.events.filter((e) => e.dayKey === key).length;
      dailySeries.push({ dayKey: key, signups, events: evCount });
    }
  } else if (rangeDays <= 62) {
    const startDate = new Date(range.startMs);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(range.endMs);
    endDate.setHours(0, 0, 0, 0);
    const cursor = new Date(startDate.getTime());
    while (cursor.getTime() <= endDate.getTime()) {
      const key = toDayKey(cursor);
      const signups = dataset.users.filter((u) => {
        const t = userCreatedMs(u);
        return t > 0 && toDayKey(new Date(t)) === key;
      }).length;
      const evCount = dataset.events.filter((e) => e.dayKey === key).length;
      dailySeries.push({ dayKey: key, signups, events: evCount });
      cursor.setDate(cursor.getDate() + 1);
    }
  } else {
    const monthBuckets = new Map<string, { signups: number; events: number }>();
    const cursor = new Date(range.startMs);
    cursor.setDate(1);
    cursor.setHours(0, 0, 0, 0);
    const endD = new Date(range.endMs);
    while (cursor.getTime() <= endD.getTime()) {
      const mKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      monthBuckets.set(mKey, { signups: 0, events: 0 });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    for (const u of dataset.users) {
      const t = userCreatedMs(u);
      if (t >= range.startMs && t <= range.endMs) {
        const mKey = toDayKey(new Date(t)).slice(0, 7);
        const bucket = monthBuckets.get(mKey);
        if (bucket) bucket.signups += 1;
      }
    }
    for (const ev of eventsInPeriod) {
      const mKey = (ev.dayKey || '').slice(0, 7);
      const bucket = monthBuckets.get(mKey);
      if (bucket) bucket.events += 1;
    }
    for (const [dayKey, vals] of monthBuckets.entries()) {
      dailySeries.push({ dayKey, signups: vals.signups, events: vals.events });
    }
  }

  return {
    range,
    users: {
      onlineNow: dataset.onlineCount,
      activeInPeriod: activeUidsInPeriod.size,
      totalRegistered,
      newToday,
      newInPeriod,
      returningUsers,
      inactiveAccounts,
      dailyGrowthPct: pctDelta(newToday, newYesterday),
      weeklyGrowthPct: pctDelta(newLast7, newPrev7),
      monthlyGrowthPct: pctDelta(newLast30, newPrev30),
      yearlyGrowthPct: pctDelta(newLast365, newPrev365),
    },
    features: {
      messages: countEv('message_sent'),
      voiceCalls,
      videoCalls,
      gamingSessions,
      vrSessions: countEv('vr_session'),
      invitations,
      rewardPointsIssued,
      shoppingClicks,
    },
    premium: {
      premiumUsers: activeSubscriptions,
      freeTrials,
      activeSubscriptions,
      expiredSubscriptions,
      verifiedPurchases,
      revenueUsd,
      referralRewardsAwarded,
    },
    live: {
      activeUsers: dataset.onlineCount,
      ongoingCalls,
      activeGames,
      activeChatsRecent,
      vrActivity,
      serverErrors,
      clientFirebaseErrors,
    },
    breakdown: {
      countries,
      devices,
      retention: {
        d1Pct: computeRetention(1),
        d7Pct: computeRetention(7),
        d30Pct: computeRetention(30),
      },
      funnel,
      dailySeries,
    },
    comparison: {
      prevNewUsers,
      prevActiveEvents: eventsInPrev.length,
      newUsersDeltaPct: pctDelta(newInPeriod, prevNewUsers),
      eventsDeltaPct: pctDelta(eventsInPeriod.length, eventsInPrev.length),
    },
    dataCoverage: dataset.dataCoverage,
  };
}

export function buildAnalyticsExcelCsv(report: ComputedAnalyticsReport): string {
  const rows: Array<[string, string, string]> = [
    ['Section', 'Metric', 'Value'],
    ['Report Period', 'Range', report.range.label],
    ['Users', 'Online Now', String(report.users.onlineNow)],
    ['Users', 'Active Users (Period)', String(report.users.activeInPeriod)],
    ['Users', 'Total Registered', String(report.users.totalRegistered)],
    ['Users', 'New Today', String(report.users.newToday)],
    ['Users', 'Returning Users', String(report.users.returningUsers)],
    ['Users', 'Inactive Accounts (30d)', String(report.users.inactiveAccounts)],
    ['Growth', 'Daily Growth %', `${report.users.dailyGrowthPct}%`],
    ['Growth', 'Weekly Growth %', `${report.users.weeklyGrowthPct}%`],
    ['Growth', 'Monthly Growth %', `${report.users.monthlyGrowthPct}%`],
    ['Growth', 'Yearly Growth %', `${report.users.yearlyGrowthPct}%`],
    ['Features', 'Messages (Metadata Count)', String(report.features.messages)],
    ['Features', 'Voice Calls', String(report.features.voiceCalls)],
    ['Features', 'Video Calls', String(report.features.videoCalls)],
    ['Features', 'Gaming Sessions', String(report.features.gamingSessions)],
    ['Features', 'VR Sessions', String(report.features.vrSessions)],
    ['Features', 'Invitations', String(report.features.invitations)],
    ['Features', 'Reward Points Issued', String(report.features.rewardPointsIssued)],
    ['Features', 'Shopping Clicks', String(report.features.shoppingClicks)],
    ['Premium', 'Verified Affiliate Purchases', String(report.premium.verifiedPurchases)],
    ['Premium', 'Verified Affiliate Revenue (USD)', report.premium.revenueUsd.toFixed(2)],
    ['Premium', 'Referral Rewards Awarded', String(report.premium.referralRewardsAwarded)],
    ['Retention', 'D1 Retention %', `${report.breakdown.retention.d1Pct}%`],
    ['Retention', 'D7 Retention %', `${report.breakdown.retention.d7Pct}%`],
    ['Retention', 'D30 Retention %', `${report.breakdown.retention.d30Pct}%`],
  ];
  return rows
    .map((r) =>
      r
        .map((cell) => {
          const safe = String(sanitizeSpreadsheetCell(String(cell)));
          return `"${safe.replace(/"/g, '""')}"`;
        })
        .join(','),
    )
    .join('\r\n');
}

export function triggerDownloadFile(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildPrintablePdfHtml(report: ComputedAnalyticsReport): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Zapp Analytics Report — ${esc(report.range.label)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 32px; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  p.sub { margin: 0 0 24px; color: #475569; font-size: 13px; }
  h2 { font-size: 15px; margin: 22px 0 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
  th { background: #f8fafc; font-weight: 600; }
</style>
</head>
<body>
  <h1>Zapp Analytics Studio — Executive Report</h1>
  <p class="sub">Period: ${esc(report.range.label)} · Generated: ${esc(new Date().toLocaleString())} · Privacy-Safe Aggregate Metrics Only</p>
  <h2>User & Growth Summary</h2>
  <table>
    <tr><th>Metric</th><th>Value</th><th>Metric</th><th>Value</th></tr>
    <tr><td>Total Registered</td><td>${report.users.totalRegistered}</td><td>Online Now</td><td>${report.users.onlineNow}</td></tr>
    <tr><td>Active in Period</td><td>${report.users.activeInPeriod}</td><td>New Today</td><td>${report.users.newToday}</td></tr>
    <tr><td>Returning Users</td><td>${report.users.returningUsers}</td><td>Inactive (30d)</td><td>${report.users.inactiveAccounts}</td></tr>
    <tr><td>Weekly Growth</td><td>${report.users.weeklyGrowthPct}%</td><td>Monthly Growth</td><td>${report.users.monthlyGrowthPct}%</td></tr>
  </table>
  <h2>Feature & Commerce Activity</h2>
  <table>
    <tr><th>Feature</th><th>Count</th><th>Commerce / Premium</th><th>Value</th></tr>
    <tr><td>Messages (Metadata)</td><td>${report.features.messages}</td><td>Verified Purchases</td><td>${report.premium.verifiedPurchases}</td></tr>
    <tr><td>Voice / Video Calls</td><td>${report.features.voiceCalls} / ${report.features.videoCalls}</td><td>Affiliate Revenue</td><td>$${report.premium.revenueUsd.toFixed(2)}</td></tr>
    <tr><td>Gaming Sessions</td><td>${report.features.gamingSessions}</td><td>Referral Rewards</td><td>${report.premium.referralRewardsAwarded}</td></tr>
    <tr><td>Shopping Clicks</td><td>${report.features.shoppingClicks}</td><td>D1 / D7 / D30 Retention</td><td>${report.breakdown.retention.d1Pct}% / ${report.breakdown.retention.d7Pct}% / ${report.breakdown.retention.d30Pct}%</td></tr>
  </table>
</body>
</html>`;
}

export async function fetchAnalyticsByDayRange(startDayKey: string, endDayKey: string): Promise<AnalyticsEventDoc[]> {
  const path = COLLECTIONS.ANALYTICS_EVENTS;
  try {
    const result = await fetchCollectionPaginated<AnalyticsEventDoc>(
      COLLECTIONS.ANALYTICS_EVENTS,
      [where('dayKey', '>=', startDayKey), where('dayKey', '<=', endDayKey), orderBy('dayKey', 'asc')],
      (d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsEventDoc, 'id'>) }),
      { pageSize: 500, maxPages: 25, useDocIdTieBreaker: false },
    );
    return result.items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
