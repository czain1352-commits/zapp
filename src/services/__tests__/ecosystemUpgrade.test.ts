import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Timestamp } from 'firebase/firestore';
import { getGamesByCategory, isGamePlayable } from '../../features/gaming/gameRegistry';
import {
  AffiliateClickRecord,
  AnalyticsEventDoc,
  AppUser,
  DirectCall,
  PointWallet,
  ReferralRecord,
  RewardCatalogItem,
} from '../../models/types';
import {
  AdminAnalyticsDataset,
  buildAnalyticsExcelCsv,
  buildPrintablePdfHtml,
  computeAnalyticsReport,
  resolveDateRange,
} from '../analyticsService';
import { EMPTY_POINT_WALLET, evaluateRedemptionEligibility } from '../pointsService';
import {
  buildDeterministicReferralCode,
  normalizeReferralCode,
} from '../referralService';
import {
  buildTrackedAffiliateUrl,
  generateAffiliateSubId,
  isValidHttpsAffiliateUrl,
  SHOP_CATEGORIES,
  STARTER_SHOP_PRODUCTS,
} from '../shopService';
import {
  DEFAULT_VR_PACKAGES,
  DEFAULT_VR_REALITY_CONFIG,
  VR_TIER_SPECS,
} from '../vrConfigService';

function ts(ms: number): Timestamp {
  return Timestamp.fromMillis(ms);
}

describe('Zapp Shopping Store — Affiliate URL & Sub-ID Safety', () => {
  it('preserves existing affiliate parameters and appends Sub-ID safely', () => {
    const raw = 'https://www.amazon.com/dp/B0EXAMPLE?tag=zappstore-20&ref=sr_1_1';
    const tracked = buildTrackedAffiliateUrl(raw, 'ascsubtag', 'zapp_u1_abc123');
    const parsed = new URL(tracked);
    assert.equal(parsed.searchParams.get('tag'), 'zappstore-20');
    assert.equal(parsed.searchParams.get('ref'), 'sr_1_1');
    assert.equal(parsed.searchParams.get('ascsubtag'), 'zapp_u1_abc123');
  });

  it('rejects non-HTTPS, javascript:, and credential-bearing URLs', () => {
    assert.equal(isValidHttpsAffiliateUrl('https://partner.example.com/item?id=1'), true);
    assert.equal(isValidHttpsAffiliateUrl('http://partner.example.com/item'), false);
    assert.equal(isValidHttpsAffiliateUrl('javascript:alert(1)'), false);
    assert.equal(isValidHttpsAffiliateUrl('https://user:pass@partner.example.com/item'), false);
    assert.throws(() =>
      buildTrackedAffiliateUrl('http://insecure.example.com', 'subid', 'abc'),
    );
  });

  it('generates clean Sub-IDs and exposes all 8 required store categories with local imagery', () => {
    const subId = generateAffiliateSubId('uid_987654321');
    assert.match(subId, /^zapp_[a-zA-Z0-9]+_[a-z0-9]+_[a-z0-9]+$/);
    assert.equal(SHOP_CATEGORIES.length, 8);
    assert.ok(STARTER_SHOP_PRODUCTS.length >= 4);
    for (const product of STARTER_SHOP_PRODUCTS) {
      assert.ok(product.imageUrl.startsWith('./src/assets/images/'));
      assert.equal(isValidHttpsAffiliateUrl(product.affiliateUrl), true);
    }
  });
});

describe('Zapp Points & Rewards — Redemption Eligibility Guardrails', () => {
  const vrReward: RewardCatalogItem = {
    id: 'vr_trial',
    title: 'VR Reality Call Trial',
    description: 'Eligible trial once VR launches.',
    category: 'vr_trial',
    costPoints: 200,
    costInvitePoints: 1,
    active: true,
    requiresVrEnabled: true,
    terms: 'Locked until launch.',
    createdAt: ts(1_700_000_000_000),
    updatedAt: ts(1_700_000_000_000),
  };

  it('blocks VR reward redemption while VR Reality Call is locked', () => {
    const wallet: PointWallet = {
      ...EMPTY_POINT_WALLET('u1'),
      approvedPoints: 500,
      invitePoints: 3,
    };
    const res = evaluateRedemptionEligibility({
      wallet,
      reward: vrReward,
      vrEnabled: false,
    });
    assert.equal(res.eligible, false);
    assert.match(res.reason || '', /locked/i);
  });

  it('allows Invite Point redemption for VR trial once Admin unlocks VR', () => {
    const wallet: PointWallet = {
      ...EMPTY_POINT_WALLET('u1'),
      approvedPoints: 0,
      invitePoints: 1,
    };
    const res = evaluateRedemptionEligibility({
      wallet,
      reward: vrReward,
      vrEnabled: true,
    });
    assert.equal(res.eligible, true);
    assert.equal(res.useInvitePoints, true);
  });

  it('blocks redemption when wallet only has pending (unverified) points', () => {
    const badgeReward: RewardCatalogItem = {
      ...vrReward,
      id: 'badge_1',
      category: 'digital_feature',
      costPoints: 100,
      costInvitePoints: 0,
      requiresVrEnabled: false,
    };
    const wallet: PointWallet = {
      ...EMPTY_POINT_WALLET('u2'),
      pendingPoints: 500,
      approvedPoints: 40,
    };
    const res = evaluateRedemptionEligibility({
      wallet,
      reward: badgeReward,
      vrEnabled: false,
    });
    assert.equal(res.eligible, false);
  });
});

describe('Zapp Invite & Earn — Referral Code Generation & Normalization', () => {
  it('generates deterministic, properly formatted codes and sanitizes user input', () => {
    const c1 = buildDeterministicReferralCode('firebaseUidAlpha123');
    const c2 = buildDeterministicReferralCode('firebaseUidAlpha123');
    const c3 = buildDeterministicReferralCode('firebaseUidBeta456');
    assert.equal(c1, c2);
    assert.notEqual(c1, c3);
    assert.match(c1, /^ZAPP-[A-Z0-9]{8}$/);
    assert.equal(normalizeReferralCode('  zapp-ab12!! <script> '), 'ZAPP-AB12SCRIPT');
  });
});

describe('Zapp VR Reality Call — Locked & Honest Defaults', () => {
  it('remains strictly locked and hidden from normal users by default', () => {
    assert.equal(DEFAULT_VR_REALITY_CONFIG.enabled, false);
    assert.equal(DEFAULT_VR_REALITY_CONFIG.showComingSoonPreview, false);
    assert.equal(DEFAULT_VR_REALITY_CONFIG.freeAccessEnabled, false);
    assert.equal(DEFAULT_VR_REALITY_CONFIG.paymentProviderReady, false);
    assert.equal(VR_TIER_SPECS.length, 3);
    assert.equal(DEFAULT_VR_PACKAGES.length, 3);
    assert.ok(
      DEFAULT_VR_PACKAGES[0].features.some((f) => /manual renewal/i.test(f)),
    );
  });
});

describe('Zapp Puzzle World — 10-Title Honest Catalog', () => {
  it('exposes 10 Puzzle World titles with Jigsaw playable and 9 coming soon, without duplicating Picture Reveal', () => {
    const puzzleGames = getGamesByCategory('puzzle');
    assert.equal(puzzleGames.length, 10);
    const playable = puzzleGames.filter((g) => isGamePlayable(g)).map((g) => g.id);
    assert.deepEqual(playable, ['puzzle_jigsaw_battle']);
    const comingSoon = puzzleGames.filter((g) => g.status === 'coming_soon');
    assert.equal(comingSoon.length, 9);
  });
});

describe('Zapp Super Admin Analytics Studio — Metrics, CSV & PDF Export', () => {
  it('computes accurate period metrics, retention, funnel, and safe CSV/PDF reports', () => {
    const now = new Date('2026-12-18T12:00:00Z');
    const nowMs = now.getTime();
    const dayMs = 24 * 60 * 60 * 1000;

    const users: AppUser[] = [
      {
        uid: 'u1',
        displayName: 'Alice',
        username: 'alice',
        photoUrl: '',
        bio: '',
        createdAt: ts(nowMs - 10 * dayMs),
      },
      {
        uid: 'u2',
        displayName: 'Bob',
        username: 'bob',
        photoUrl: '',
        bio: '',
        createdAt: ts(nowMs - 2 * dayMs),
      },
    ];

    const events: AnalyticsEventDoc[] = [
      {
        id: 'e1',
        actorUid: 'u1',
        eventType: 'session_start',
        platform: 'android',
        countryCode: 'PK',
        dayKey: '2026-12-18',
        metaLabel: 'web_app',
        createdAt: ts(nowMs - 30_000),
      },
      {
        id: 'e2',
        actorUid: 'u2',
        eventType: 'video_call',
        platform: 'ios',
        countryCode: 'US',
        dayKey: '2026-12-17',
        metaLabel: 'direct',
        createdAt: ts(nowMs - dayMs),
      },
    ];

    const directCalls: DirectCall[] = [
      {
        id: 'c1',
        chatId: 'chat1',
        callerUid: 'u1',
        calleeUid: 'u2',
        members: ['u1', 'u2'],
        callType: 'video',
        status: 'connected',
        callerMuted: false,
        calleeMuted: false,
        callerVideo: true,
        calleeVideo: true,
        durationSec: 120,
        endedByUid: '',
        createdAt: ts(nowMs - 5 * 60_000),
        updatedAt: ts(nowMs - 60_000),
      },
    ];

    const affiliateClicks: AffiliateClickRecord[] = [
      {
        id: 'cl1',
        userUid: 'u1',
        productId: 'p1',
        productName: 'Quest Headset',
        retailerName: 'Amazon',
        affiliateNetwork: 'Amazon Associates',
        subId: 'zapp_u1_1',
        status: 'verified',
        expectedPoints: 120,
        orderReference: 'ORD-1001',
        purchaseAmount: 299.99,
        adminNote: '',
        createdAt: ts(nowMs - dayMs),
        updatedAt: ts(nowMs - dayMs),
      },
    ];

    const referrals: ReferralRecord[] = [
      {
        id: 'u2',
        inviterUid: 'u1',
        inviteeUid: 'u2',
        inviteeName: 'Bob',
        code: 'ZAPP-ALIC1234',
        status: 'verified',
        invitePointAwarded: true,
        fraudFlags: [],
        createdAt: ts(nowMs - 2 * dayMs),
        updatedAt: ts(nowMs - dayMs),
      },
    ];

    const dataset: AdminAnalyticsDataset = {
      users,
      events,
      directCalls,
      gamingRooms: [],
      affiliateClicks,
      wallets: [{ ...EMPTY_POINT_WALLET('u1'), approvedPoints: 120, invitePoints: 1 }],
      referrals,
      reports: [],
      vrAccessList: [],
      onlineCount: 1,
      serverTelemetry: null,
    };

    const range = resolveDateRange('last_7d', undefined, undefined, now);
    const report = computeAnalyticsReport(dataset, range, nowMs);

    assert.equal(report.users.totalRegistered, 2);
    assert.equal(report.users.onlineNow, 1);
    assert.equal(report.live.ongoingCalls, 1);
    assert.equal(report.premium.verifiedPurchases, 1);
    assert.equal(report.premium.revenueUsd, 299.99);
    assert.equal(report.premium.referralRewardsAwarded, 1);
    assert.equal(report.breakdown.countries.length, 2);
    assert.equal(report.breakdown.dailySeries.length, 14);

    const csv = buildAnalyticsExcelCsv(report);
    assert.ok(csv.includes('"Section","Metric","Value"'));
    assert.ok(csv.includes('"Users","Total Registered","2"'));

    const html = buildPrintablePdfHtml({
      ...report,
      range: { ...report.range, label: '<script>xss</script>' },
    });
    assert.ok(!html.includes('<script>xss</script>'));
    assert.ok(html.includes('&lt;script&gt;xss&lt;/script&gt;'));
  });
});
