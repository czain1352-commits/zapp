import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { SUPER_ADMIN_EMAIL } from '../../core/constants';
import {
  isBootstrappedSuperAdminIdentity,
  verifySuperAdminAgainstFirestoreRest,
} from '../../core/superAdminPolicy';

const ROOT_DIR = path.resolve(__dirname, '../../..');
const FIRESTORE_RULES_SRC = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');
const SERVER_TS_SRC = fs.readFileSync(path.join(ROOT_DIR, 'server.ts'), 'utf8');

// ---------------------------------------------------------------------------
// Deterministic In-Memory Firestore Rule Evaluator mirroring firestore.rules
// ---------------------------------------------------------------------------
interface AuthCtx {
  uid: string;
  email?: string;
  email_verified?: boolean;
}

interface MockDb {
  admins: Record<string, { uid: string; role: string }>;
  users: Record<string, { uid: string }>;
  shopProducts: Record<string, { published: boolean; rewardPoints: number }>;
  rewardCatalog: Record<
    string,
    {
      active: boolean;
      category: string;
      costPoints: number;
      costInvitePoints: number;
      requiresVrEnabled: boolean;
    }
  >;
  appConfig: Record<string, { enabled: boolean }>;
  pointWallets: Record<string, { approvedPoints: number; invitePoints: number }>;
  referralOwners: Record<string, { uid: string; code: string }>;
  referralCodes: Record<string, { uid: string; code: string }>;
  referrals: Record<
    string,
    {
      inviterUid: string;
      inviteeUid: string;
      inviteeName: string;
      code: string;
      status: 'pending' | 'verified' | 'rejected' | 'flagged';
      invitePointAwarded: boolean;
      fraudFlags: string[];
    }
  >;
  affiliateClicks: Record<
    string,
    {
      userUid: string;
      productId: string;
      subId: string;
      expectedPoints: number;
      orderReference: string;
      purchaseAmount: number;
      status: 'clicked' | 'pending_verification' | 'verified' | 'rejected';
      adminNote: string;
    }
  >;
  rewardRedemptions: Record<
    string,
    {
      userUid: string;
      rewardId: string;
      category: string;
      costPoints: number;
      costInvitePoints: number;
      status: 'pending' | 'approved' | 'fulfilled' | 'rejected';
      adminNote: string;
    }
  >;
}

function makeBaseDb(): MockDb {
  return {
    admins: {
      admin_uid_1: { uid: 'admin_uid_1', role: 'super_admin' },
      bad_role_uid: { uid: 'bad_role_uid', role: 'moderator' },
    },
    users: {
      alice_uid: { uid: 'alice_uid' },
      bob_uid: { uid: 'bob_uid' },
      eve_uid: { uid: 'eve_uid' },
    },
    shopProducts: {
      prod_published: { published: true, rewardPoints: 400 },
      prod_draft: { published: false, rewardPoints: 900 },
    },
    rewardCatalog: {
      rew_theme: {
        active: true,
        category: 'premium_theme',
        costPoints: 150,
        costInvitePoints: 0,
        requiresVrEnabled: false,
      },
      rew_inactive: {
        active: false,
        category: 'premium_theme',
        costPoints: 100,
        costInvitePoints: 0,
        requiresVrEnabled: false,
      },
      rew_vr_trial: {
        active: true,
        category: 'vr_trial',
        costPoints: 250,
        costInvitePoints: 1,
        requiresVrEnabled: true,
      },
      rew_vr_misconfigured_flag: {
        active: true,
        category: 'vr_access',
        costPoints: 500,
        costInvitePoints: 0,
        requiresVrEnabled: false,
      },
    },
    appConfig: {
      vrRealityCall: { enabled: false },
    },
    pointWallets: {
      alice_uid: { approvedPoints: 500, invitePoints: 2 },
      broke_uid: { approvedPoints: 10, invitePoints: 0 },
    },
    referralOwners: {
      alice_uid: { uid: 'alice_uid', code: 'ZAPP-ALIC1234' },
    },
    referralCodes: {
      'ZAPP-ALIC1234': { uid: 'alice_uid', code: 'ZAPP-ALIC1234' },
    },
    referrals: {
      already_verified_uid: {
        inviterUid: 'alice_uid',
        inviteeUid: 'already_verified_uid',
        inviteeName: 'Verified Friend',
        code: 'ZAPP-ALIC1234',
        status: 'verified',
        invitePointAwarded: true,
        fraudFlags: [],
      },
      pending_invitee_uid: {
        inviterUid: 'alice_uid',
        inviteeUid: 'pending_invitee_uid',
        inviteeName: 'Pending Friend',
        code: 'ZAPP-ALIC1234',
        status: 'pending',
        invitePointAwarded: false,
        fraudFlags: [],
      },
    },
    affiliateClicks: {
      clk_pending: {
        userUid: 'alice_uid',
        productId: 'prod_published',
        subId: 'zapp_alice_1',
        expectedPoints: 400,
        orderReference: 'ORD-1001',
        purchaseAmount: 0,
        status: 'pending_verification',
        adminNote: '',
      },
      clk_verified: {
        userUid: 'alice_uid',
        productId: 'prod_published',
        subId: 'zapp_alice_2',
        expectedPoints: 400,
        orderReference: 'ORD-1002',
        purchaseAmount: 399.99,
        status: 'verified',
        adminNote: 'ok',
      },
    },
    rewardRedemptions: {
      red_pending: {
        userUid: 'alice_uid',
        rewardId: 'rew_theme',
        category: 'premium_theme',
        costPoints: 150,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      },
      red_fulfilled: {
        userUid: 'alice_uid',
        rewardId: 'rew_theme',
        category: 'premium_theme',
        costPoints: 150,
        costInvitePoints: 0,
        status: 'fulfilled',
        adminNote: 'done',
      },
    },
  };
}

function evalIsAdmin(auth: AuthCtx | null, db: MockDb): boolean {
  if (!auth) return false;
  if (auth.email_verified === true && typeof auth.email === 'string' && auth.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
    return true;
  }
  const doc = db.admins[auth.uid];
  return Boolean(doc && doc.role === 'super_admin');
}

function evalCreateRewardRedemption(
  auth: AuthCtx | null,
  db: MockDb,
  incoming: {
    userUid: string;
    rewardId: string;
    category: string;
    costPoints: number;
    costInvitePoints: number;
    status: string;
    adminNote: string;
  },
): boolean {
  if (!auth) return false;
  if (incoming.userUid !== auth.uid) return false;
  if (incoming.status !== 'pending' || incoming.adminNote !== '') return false;
  const catalog = db.rewardCatalog[incoming.rewardId];
  if (!catalog) return false;
  if (catalog.active !== true) return false;
  if (incoming.category !== catalog.category) return false;
  const isVrReward =
    catalog.requiresVrEnabled === true ||
    catalog.category === 'vr_trial' ||
    catalog.category === 'vr_access';
  const vrEnabled = db.appConfig.vrRealityCall?.enabled === true;
  if (isVrReward && !vrEnabled) return false;
  const costMatches =
    (catalog.costPoints > 0 &&
      incoming.costPoints === catalog.costPoints &&
      incoming.costInvitePoints === 0) ||
    (catalog.costInvitePoints > 0 &&
      incoming.costInvitePoints === catalog.costInvitePoints &&
      incoming.costPoints === 0);
  if (!costMatches) return false;
  const wallet = db.pointWallets[auth.uid];
  if (!wallet) return false;
  if (incoming.costPoints > 0 && wallet.approvedPoints >= incoming.costPoints) return true;
  if (incoming.costInvitePoints > 0 && wallet.invitePoints >= incoming.costInvitePoints) return true;
  return false;
}

function evalUpdateRewardRedemption(
  auth: AuthCtx | null,
  db: MockDb,
  redemptionId: string,
  nextStatus: 'approved' | 'fulfilled' | 'rejected',
): boolean {
  if (!evalIsAdmin(auth, db)) return false;
  const existing = db.rewardRedemptions[redemptionId];
  if (!existing) return false;
  return (
    (existing.status === 'pending' || existing.status === 'approved') &&
    (nextStatus === 'approved' || nextStatus === 'fulfilled' || nextStatus === 'rejected')
  );
}

function evalCreateAffiliateClick(
  auth: AuthCtx | null,
  db: MockDb,
  incoming: {
    userUid: string;
    productId: string;
    expectedPoints: number;
    status: string;
    orderReference: string;
    purchaseAmount: number;
    adminNote: string;
  },
): boolean {
  if (!auth) return false;
  if (incoming.userUid !== auth.uid) return false;
  if (
    incoming.status !== 'clicked' ||
    incoming.orderReference !== '' ||
    incoming.purchaseAmount !== 0 ||
    incoming.adminNote !== ''
  ) {
    return false;
  }
  const product = db.shopProducts[incoming.productId];
  if (!product) return false;
  return product.published === true && incoming.expectedPoints === product.rewardPoints;
}

function evalAdminVerifyAffiliateClick(
  auth: AuthCtx | null,
  db: MockDb,
  clickId: string,
  nextStatus: 'verified' | 'rejected',
): boolean {
  if (!evalIsAdmin(auth, db)) return false;
  const existing = db.affiliateClicks[clickId];
  if (!existing) return false;
  return (
    (existing.status === 'clicked' || existing.status === 'pending_verification') &&
    (nextStatus === 'verified' || nextStatus === 'rejected')
  );
}

function evalCreateReferralCodeBatch(
  auth: AuthCtx | null,
  db: MockDb,
  batch: {
    codeDocs: Array<{ code: string; uid: string }>;
    ownerDoc?: { userId: string; uid: string; code: string };
  },
): boolean {
  if (!auth) return false;
  if (!batch.ownerDoc) return false;
  if (batch.ownerDoc.userId !== auth.uid || batch.ownerDoc.uid !== auth.uid) return false;
  if (db.referralOwners[auth.uid]) return false; // already owns a referral code!
  if (batch.codeDocs.length === 0) return false;

  const afterCodes = new Map<string, { code: string; uid: string }>();
  for (const c of batch.codeDocs) {
    if (db.referralCodes[c.code]) return false;
    afterCodes.set(c.code, c);
  }
  // ownerDoc rule: existsAfter(referralCodes/{owner.code}) with matching uid & code
  const matchedCode = afterCodes.get(batch.ownerDoc.code);
  if (!matchedCode || matchedCode.uid !== auth.uid) return false;
  // Every codeDoc rule: !exists(referralOwners/{uid}) && getAfter(referralOwners/{uid}).code == code
  for (const c of batch.codeDocs) {
    if (c.uid !== auth.uid) return false;
    if (batch.ownerDoc.code !== c.code) return false;
  }
  return true;
}

function evalCreateReferralClaim(
  auth: AuthCtx | null,
  db: MockDb,
  inviteeUid: string,
  incoming: {
    inviterUid: string;
    inviteeUid: string;
    code: string;
    status: string;
    invitePointAwarded: boolean;
    fraudFlags: string[];
  },
): boolean {
  if (!auth) return false;
  if (inviteeUid !== auth.uid || incoming.inviteeUid !== auth.uid) return false;
  if (incoming.inviterUid === auth.uid) return false;
  if (incoming.status !== 'pending' || incoming.invitePointAwarded !== false || incoming.fraudFlags.length !== 0) {
    return false;
  }
  const codeDoc = db.referralCodes[incoming.code];
  if (!codeDoc || codeDoc.uid !== incoming.inviterUid) return false;
  return Boolean(db.users[incoming.inviterUid]);
}

function evalAdminUpdateReferral(
  auth: AuthCtx | null,
  db: MockDb,
  inviteeUid: string,
  incoming: { status: 'verified' | 'rejected' | 'flagged'; invitePointAwarded: boolean },
): boolean {
  if (!evalIsAdmin(auth, db)) return false;
  const existing = db.referrals[inviteeUid];
  if (!existing) return false;
  if (existing.status !== 'pending' && existing.status !== 'flagged') return false;
  if (existing.invitePointAwarded !== false) return false;
  if (incoming.status === 'verified') return incoming.invitePointAwarded === true;
  return incoming.invitePointAwarded === false;
}

// ---------------------------------------------------------------------------
// 1. Static Parity Checks on Actual firestore.rules & server.ts
// ---------------------------------------------------------------------------
describe('Firestore Security Rules & server.ts Structural Hardening', () => {
  it('verifies firestore.rules enforces catalog cost, active state, and VR lock on rewardRedemptions', () => {
    assert.match(FIRESTORE_RULES_SRC, /function isVrRealityCallEnabled\(\)/);
    assert.match(FIRESTORE_RULES_SRC, /function matchesRewardCatalogForRedemption\(data, catalog\)/);
    assert.match(FIRESTORE_RULES_SRC, /catalog\.active == true/);
    assert.match(FIRESTORE_RULES_SRC, /catalog\.requiresVrEnabled == true \|\| catalog\.category in \['vr_trial', 'vr_access'\]/);
    assert.match(FIRESTORE_RULES_SRC, /data\.costPoints == catalog\.costPoints && data\.costInvitePoints == 0/);
    assert.match(FIRESTORE_RULES_SRC, /data\.costInvitePoints == catalog\.costInvitePoints && data\.costPoints == 0/);
    assert.match(FIRESTORE_RULES_SRC, /existing\(\)\.status in \['pending', 'approved'\]/);
  });

  it('verifies firestore.rules enforces published product and exact rewardPoints on affiliateClicks', () => {
    assert.match(FIRESTORE_RULES_SRC, /function matchesPublishedShopProduct\(data, product\)/);
    assert.match(FIRESTORE_RULES_SRC, /product\.published == true\s+&& data\.expectedPoints == product\.rewardPoints/);
    assert.match(FIRESTORE_RULES_SRC, /existing\(\)\.status in \['clicked', 'pending_verification'\]/);
  });

  it('verifies firestore.rules enforces single referral code per user, code->inviter ownership, and immutable pointTransactions', () => {
    assert.match(FIRESTORE_RULES_SRC, /match \/referralOwners\/\{userId\}/);
    assert.match(FIRESTORE_RULES_SRC, /!exists\(\/databases\/\$\(database\)\/documents\/referralOwners\/\$\(request\.auth\.uid\)\)/);
    assert.match(
      FIRESTORE_RULES_SRC,
      /get\(\/databases\/\$\(database\)\/documents\/referralCodes\/\$\(incoming\(\)\.code\)\)\.data\.uid == incoming\(\)\.inviterUid/,
    );
    assert.match(FIRESTORE_RULES_SRC, /existing\(\)\.invitePointAwarded == false/);
    // pointTransactions must be strictly immutable after create
    const txMatch = FIRESTORE_RULES_SRC.match(/match \/pointTransactions\/\{txId\}[\s\S]*?\n    \}/);
    assert.ok(txMatch, 'pointTransactions match block must exist');
    assert.match(txMatch[0], /allow update: if false;/);
  });

  it('verifies server.ts and firestore.rules share one Super Admin source with zero env override and zero 60s cache', () => {
    assert.match(FIRESTORE_RULES_SRC, /request\.auth\.token\.email\.lower\(\) == 'czain1352@gmail\.com'/);
    assert.match(FIRESTORE_RULES_SRC, /get\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)\.data\.role == 'super_admin'/);
    assert.ok(!SERVER_TS_SRC.includes('ZAPP_SUPER_ADMIN_UIDS'), 'ZAPP_SUPER_ADMIN_UIDS divergence must be removed');
    assert.ok(!SERVER_TS_SRC.includes('adminRoleCache'), 'Stale 60-second adminRoleCache must be removed');
    assert.match(SERVER_TS_SRC, /verifySuperAdminAgainstFirestoreRest/);
    assert.match(SERVER_TS_SRC, /Cache-Control', 'no-store'/);
  });
});

// ---------------------------------------------------------------------------
// 2. Unauthorized Access & Forged Reward Points Tests
// ---------------------------------------------------------------------------
describe('Security Policy — Unauthorized Access & Forged Reward Points', () => {
  it('blocks unauthenticated access and cross-user redemption spoofing', () => {
    const db = makeBaseDb();
    assert.equal(
      evalCreateRewardRedemption(null, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_theme',
        category: 'premium_theme',
        costPoints: 150,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      }),
      false,
    );
    assert.equal(
      evalCreateRewardRedemption({ uid: 'eve_uid' }, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_theme',
        category: 'premium_theme',
        costPoints: 150,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      }),
      false,
    );
  });

  it('blocks forged 0-point, discounted-point, dual-charged, inactive, and locked VR redemptions', () => {
    const db = makeBaseDb();
    const alice: AuthCtx = { uid: 'alice_uid' };

    // Forged 0 points
    assert.equal(
      evalCreateRewardRedemption(alice, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_theme',
        category: 'premium_theme',
        costPoints: 0,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      }),
      false,
    );

    // Forged reduced cost (1 instead of 150)
    assert.equal(
      evalCreateRewardRedemption(alice, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_theme',
        category: 'premium_theme',
        costPoints: 1,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      }),
      false,
    );

    // Inactive reward
    assert.equal(
      evalCreateRewardRedemption(alice, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_inactive',
        category: 'premium_theme',
        costPoints: 100,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      }),
      false,
    );

    // Locked VR reward (VR Reality Call enabled: false)
    assert.equal(
      evalCreateRewardRedemption(alice, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_vr_trial',
        category: 'vr_trial',
        costPoints: 0,
        costInvitePoints: 1,
        status: 'pending',
        adminNote: '',
      }),
      false,
    );

    // Locked VR reward even if catalog requiresVrEnabled flag was false (category guard)
    assert.equal(
      evalCreateRewardRedemption(alice, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_vr_misconfigured_flag',
        category: 'vr_access',
        costPoints: 500,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      }),
      false,
    );

    // Insufficient wallet balance
    assert.equal(
      evalCreateRewardRedemption({ uid: 'broke_uid' }, db, {
        userUid: 'broke_uid',
        rewardId: 'rew_theme',
        category: 'premium_theme',
        costPoints: 150,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      }),
      false,
    );

    // Legitimate active non-VR reward with exact cost & sufficient balance -> PASS
    assert.equal(
      evalCreateRewardRedemption(alice, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_theme',
        category: 'premium_theme',
        costPoints: 150,
        costInvitePoints: 0,
        status: 'pending',
        adminNote: '',
      }),
      true,
    );

    // Unlock VR -> exact Invite Point redemption now succeeds, while forged cost still fails
    db.appConfig.vrRealityCall.enabled = true;
    assert.equal(
      evalCreateRewardRedemption(alice, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_vr_trial',
        category: 'vr_trial',
        costPoints: 0,
        costInvitePoints: 1,
        status: 'pending',
        adminNote: '',
      }),
      true,
    );
    assert.equal(
      evalCreateRewardRedemption(alice, db, {
        userUid: 'alice_uid',
        rewardId: 'rew_vr_trial',
        category: 'vr_trial',
        costPoints: 250,
        costInvitePoints: 1, // invalid dual-currency payload
        status: 'pending',
        adminNote: '',
      }),
      false,
    );

    // Duplicate redemption fulfillment blocked even for Super Admin
    const admin: AuthCtx = { uid: 'admin_uid_1' };
    assert.equal(evalUpdateRewardRedemption(admin, db, 'red_pending', 'fulfilled'), true);
    assert.equal(evalUpdateRewardRedemption(admin, db, 'red_fulfilled', 'fulfilled'), false);
    assert.equal(evalUpdateRewardRedemption(alice, db, 'red_pending', 'fulfilled'), false);
  });

  it('blocks forged affiliate expectedPoints, unpublished products, and duplicate click approvals', () => {
    const db = makeBaseDb();
    const alice: AuthCtx = { uid: 'alice_uid' };
    const admin: AuthCtx = { uid: 'admin_uid_1' };

    // Forged expectedPoints (99999 instead of 400)
    assert.equal(
      evalCreateAffiliateClick(alice, db, {
        userUid: 'alice_uid',
        productId: 'prod_published',
        expectedPoints: 99999,
        status: 'clicked',
        orderReference: '',
        purchaseAmount: 0,
        adminNote: '',
      }),
      false,
    );

    // Unpublished draft product
    assert.equal(
      evalCreateAffiliateClick(alice, db, {
        userUid: 'alice_uid',
        productId: 'prod_draft',
        expectedPoints: 900,
        status: 'clicked',
        orderReference: '',
        purchaseAmount: 0,
        adminNote: '',
      }),
      false,
    );

    // Legitimate published product with exact rewardPoints -> PASS
    assert.equal(
      evalCreateAffiliateClick(alice, db, {
        userUid: 'alice_uid',
        productId: 'prod_published',
        expectedPoints: 400,
        status: 'clicked',
        orderReference: '',
        purchaseAmount: 0,
        adminNote: '',
      }),
      true,
    );

    // Duplicate verification blocked
    assert.equal(evalAdminVerifyAffiliateClick(admin, db, 'clk_pending', 'verified'), true);
    assert.equal(evalAdminVerifyAffiliateClick(admin, db, 'clk_verified', 'verified'), false);
    assert.equal(evalAdminVerifyAffiliateClick(alice, db, 'clk_pending', 'verified'), false);
  });
});

// ---------------------------------------------------------------------------
// 3. Fake Referral Claims, Single Code Per User & Duplicate Approvals
// ---------------------------------------------------------------------------
describe('Security Policy — Referral Anti-Fraud & Single Code Enforcement', () => {
  it('enforces exactly one referral code per user atomically', () => {
    const db = makeBaseDb();
    const bob: AuthCtx = { uid: 'bob_uid' };
    const alice: AuthCtx = { uid: 'alice_uid' };

    // Without referralOwners sentinel -> DENIED
    assert.equal(
      evalCreateReferralCodeBatch(bob, db, {
        codeDocs: [{ code: 'ZAPP-BOB00001', uid: 'bob_uid' }],
      }),
      false,
    );

    // Batch-squatting 2 codes at once -> DENIED
    assert.equal(
      evalCreateReferralCodeBatch(bob, db, {
        codeDocs: [
          { code: 'ZAPP-BOB00001', uid: 'bob_uid' },
          { code: 'ZAPP-BOB00002', uid: 'bob_uid' },
        ],
        ownerDoc: { userId: 'bob_uid', uid: 'bob_uid', code: 'ZAPP-BOB00001' },
      }),
      false,
    );

    // Legitimate first atomic code creation -> ALLOWED
    assert.equal(
      evalCreateReferralCodeBatch(bob, db, {
        codeDocs: [{ code: 'ZAPP-BOB00001', uid: 'bob_uid' }],
        ownerDoc: { userId: 'bob_uid', uid: 'bob_uid', code: 'ZAPP-BOB00001' },
      }),
      true,
    );

    // Alice already owns ZAPP-ALIC1234 -> creating a 2nd code -> DENIED
    assert.equal(
      evalCreateReferralCodeBatch(alice, db, {
        codeDocs: [{ code: 'ZAPP-ALIC9999', uid: 'alice_uid' }],
        ownerDoc: { userId: 'alice_uid', uid: 'alice_uid', code: 'ZAPP-ALIC9999' },
      }),
      false,
    );
  });

  it('blocks fake codes, mismatched inviterUid, self-referrals, and duplicate referral approvals', () => {
    const db = makeBaseDb();
    const bob: AuthCtx = { uid: 'bob_uid' };
    const alice: AuthCtx = { uid: 'alice_uid' };
    const admin: AuthCtx = { uid: 'admin_uid_1' };

    // Non-existent referral code -> DENIED
    assert.equal(
      evalCreateReferralClaim(bob, db, 'bob_uid', {
        inviterUid: 'alice_uid',
        inviteeUid: 'bob_uid',
        code: 'ZAPP-FAKE9999',
        status: 'pending',
        invitePointAwarded: false,
        fraudFlags: [],
      }),
      false,
    );

    // Real code belonging to alice_uid, but forged inviterUid: eve_uid -> DENIED
    assert.equal(
      evalCreateReferralClaim(bob, db, 'bob_uid', {
        inviterUid: 'eve_uid',
        inviteeUid: 'bob_uid',
        code: 'ZAPP-ALIC1234',
        status: 'pending',
        invitePointAwarded: false,
        fraudFlags: [],
      }),
      false,
    );

    // Self-referral -> DENIED
    assert.equal(
      evalCreateReferralClaim(alice, db, 'alice_uid', {
        inviterUid: 'alice_uid',
        inviteeUid: 'alice_uid',
        code: 'ZAPP-ALIC1234',
        status: 'pending',
        invitePointAwarded: false,
        fraudFlags: [],
      }),
      false,
    );

    // Legitimate claim matching referralCodes/{code}.uid == inviterUid -> ALLOWED
    assert.equal(
      evalCreateReferralClaim(bob, db, 'bob_uid', {
        inviterUid: 'alice_uid',
        inviteeUid: 'bob_uid',
        code: 'ZAPP-ALIC1234',
        status: 'pending',
        invitePointAwarded: false,
        fraudFlags: [],
      }),
      true,
    );

    // Duplicate approval on already verified referral -> DENIED
    assert.equal(
      evalAdminUpdateReferral(admin, db, 'already_verified_uid', {
        status: 'verified',
        invitePointAwarded: true,
      }),
      false,
    );

    // Non-admin attempting to approve -> DENIED
    assert.equal(
      evalAdminUpdateReferral(alice, db, 'pending_invitee_uid', {
        status: 'verified',
        invitePointAwarded: true,
      }),
      false,
    );

    // Inconsistent verified status without invitePointAwarded: true -> DENIED
    assert.equal(
      evalAdminUpdateReferral(admin, db, 'pending_invitee_uid', {
        status: 'verified',
        invitePointAwarded: false,
      }),
      false,
    );

    // Legitimate single approval by Super Admin -> ALLOWED
    assert.equal(
      evalAdminUpdateReferral(admin, db, 'pending_invitee_uid', {
        status: 'verified',
        invitePointAwarded: true,
      }),
      true,
    );
  });
});

// ---------------------------------------------------------------------------
// 4. Super Admin Authorization Alignment & Zero Stale Cache Tests
// ---------------------------------------------------------------------------
describe('Super Admin Authorization — Single Trusted Source & Instant Revocation', () => {
  it('rejects unverified owner email spoofing and accepts verified owner email (case-insensitive)', () => {
    assert.equal(
      isBootstrappedSuperAdminIdentity({ email: SUPER_ADMIN_EMAIL, emailVerified: false }),
      false,
    );
    assert.equal(
      isBootstrappedSuperAdminIdentity({ email: 'attacker@example.com', emailVerified: true }),
      false,
    );
    assert.equal(
      isBootstrappedSuperAdminIdentity({ email: SUPER_ADMIN_EMAIL.toUpperCase(), emailVerified: true }),
      true,
    );
  });

  it('rejects unauthorized users, bad roles, and env-only UIDs not in Firestore /admins/{uid}', async () => {
    const mock404Fetch = (async () =>
      new Response(JSON.stringify({ error: { code: 404, message: 'NOT_FOUND' } }), {
        status: 404,
      })) as unknown as typeof fetch;

    // Regular user with no /admins/{uid} doc -> DENIED
    const res1 = await verifySuperAdminAgainstFirestoreRest({
      user: { uid: 'regular_user_123', email: 'user@example.com', emailVerified: true },
      idToken: 'valid-token',
      projectId: 'test-project',
      databaseId: 'test-db',
      fetchImpl: mock404Fetch,
    });
    assert.deepEqual(res1, { isAdmin: false, source: 'none' });

    // Spoofed owner email with emailVerified: false -> DENIED
    const res2 = await verifySuperAdminAgainstFirestoreRest({
      user: { uid: 'spoof_uid', email: SUPER_ADMIN_EMAIL, emailVerified: false },
      idToken: 'valid-token',
      projectId: 'test-project',
      databaseId: 'test-db',
      fetchImpl: mock404Fetch,
    });
    assert.deepEqual(res2, { isAdmin: false, source: 'none' });

    // /admins/{uid} exists but role is NOT super_admin -> DENIED
    const mockWrongRoleFetch = (async () =>
      new Response(
        JSON.stringify({
          fields: {
            uid: { stringValue: 'mod_uid' },
            role: { stringValue: 'moderator' },
          },
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const res3 = await verifySuperAdminAgainstFirestoreRest({
      user: { uid: 'mod_uid', email: 'mod@example.com', emailVerified: true },
      idToken: 'valid-token',
      projectId: 'test-project',
      databaseId: 'test-db',
      fetchImpl: mockWrongRoleFetch,
    });
    assert.deepEqual(res3, { isAdmin: false, source: 'none' });

    // Matches Firestore rules isAdmin() evaluator identically
    const db = makeBaseDb();
    assert.equal(evalIsAdmin({ uid: 'bad_role_uid', email: 'mod@example.com', email_verified: true }, db), false);
    assert.equal(evalIsAdmin({ uid: 'spoof_uid', email: SUPER_ADMIN_EMAIL, email_verified: false }, db), false);
  });

  it('allows legitimate owner & delegated Super Admin and revokes access IMMEDIATELY with zero stale cache', async () => {
    // 1. Legitimate bootstrapped owner email (no extra REST call needed)
    let ownerFetchCalls = 0;
    const ownerRes = await verifySuperAdminAgainstFirestoreRest({
      user: { uid: 'owner_runtime_uid', email: SUPER_ADMIN_EMAIL, emailVerified: true },
      idToken: 'owner-token',
      projectId: 'test-project',
      databaseId: 'test-db',
      fetchImpl: (async () => {
        ownerFetchCalls += 1;
        return new Response('{}', { status: 500 });
      }) as unknown as typeof fetch,
    });
    assert.deepEqual(ownerRes, { isAdmin: true, source: 'owner_email' });
    assert.equal(ownerFetchCalls, 0);

    // 2. Legitimate delegated Super Admin -> immediately revoked on next call (0ms cache!)
    let isCurrentlyAdminInFirestore = true;
    let fetchCount = 0;
    let lastCacheMode: string | undefined;

    const liveFirestoreFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      fetchCount += 1;
      lastCacheMode = init?.cache;
      if (isCurrentlyAdminInFirestore) {
        return new Response(
          JSON.stringify({
            fields: {
              uid: { stringValue: 'delegated_admin_uid' },
              role: { stringValue: 'super_admin' },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ error: { code: 404 } }), { status: 404 });
    }) as unknown as typeof fetch;

    const firstCheck = await verifySuperAdminAgainstFirestoreRest({
      user: { uid: 'delegated_admin_uid', email: 'delegate@example.com', emailVerified: true },
      idToken: 'delegate-token',
      projectId: 'test-project',
      databaseId: 'test-db',
      fetchImpl: liveFirestoreFetch,
    });
    assert.deepEqual(firstCheck, { isAdmin: true, source: 'firestore_admins' });
    assert.equal(lastCacheMode, 'no-store');

    // Revoke admin doc in Firestore -> next call MUST fail immediately (no 60s stale window)
    isCurrentlyAdminInFirestore = false;
    const secondCheck = await verifySuperAdminAgainstFirestoreRest({
      user: { uid: 'delegated_admin_uid', email: 'delegate@example.com', emailVerified: true },
      idToken: 'delegate-token',
      projectId: 'test-project',
      databaseId: 'test-db',
      fetchImpl: liveFirestoreFetch,
    });
    assert.deepEqual(secondCheck, { isAdmin: false, source: 'none' });
    assert.equal(fetchCount, 2, 'Every verification must query Firestore live without stale caching');
  });
});
