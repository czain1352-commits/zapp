import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  createReplayGuard,
  evaluateAffiliateSettlementEligibility,
  normalizePurchaseStatus,
  parseAndValidatePostbackPayload,
  parsePostbackTimestampHeader,
} from '../../core/affiliatePostback';
import {
  buildAffiliatePostbackDocId,
  buildAffiliateTxLockDocId,
  computeAffiliatePostbackSignature,
  processAndPersistAffiliatePostback,
  verifyAffiliatePostbackSignature,
} from '../../core/affiliateServerSettlement';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const TEST_SECRET = 'test_only_affiliate_secret_32bytes_hex_0123456789';

describe('Step 4: Affiliate Postback HMAC, Replay Protection & Settlement', () => {
  describe('Exact raw-body HMAC-SHA256 verification', () => {
    it('verifies valid signature over raw non-canonical JSON bytes (whitespace & key order preserved)', () => {
      const nowMs = 1_750_000_000_000;
      const tsSec = String(Math.floor(nowMs / 1000));
      // Deliberately non-canonical whitespace & key order that JSON.stringify(JSON.parse(...)) would alter!
      const rawBody = Buffer.from('{  "status": "approved",\n  "subId": "zapp_user1_abc",  "transactionId": "tx_99001" }', 'utf8');
      const sig = computeAffiliatePostbackSignature({
        secret: TEST_SECRET,
        rawBody,
        timestamp: tsSec,
      });

      const ok = verifyAffiliatePostbackSignature({
        secret: TEST_SECRET,
        rawBody,
        signatureHeader: sig,
        timestampHeader: tsSec,
        nowMs,
      });
      assert.equal(ok.valid, true);

      // Prefix format `sha256=<hex>` also accepted
      const prefixed = verifyAffiliatePostbackSignature({
        secret: TEST_SECRET,
        rawBody,
        signatureHeader: `sha256=${sig}`,
        timestampHeader: tsSec,
        nowMs,
      });
      assert.equal(prefixed.valid, true);

      // Re-serialized JSON must NOT verify against the raw-body signature
      const reserialized = Buffer.from(JSON.stringify(JSON.parse(rawBody.toString('utf8'))), 'utf8');
      const mismatch = verifyAffiliatePostbackSignature({
        secret: TEST_SECRET,
        rawBody: reserialized,
        signatureHeader: sig,
        timestampHeader: tsSec,
        nowMs,
      });
      assert.equal(mismatch.valid, false);
    });

    it('fails closed when secret is missing/too short, timestamp is stale, or signature is tampered', () => {
      const nowMs = 1_750_000_000_000;
      const tsSec = String(Math.floor(nowMs / 1000));
      const rawBody = Buffer.from('{"subId":"zapp_u1_abc","transactionId":"tx_1001"}', 'utf8');
      const sig = computeAffiliatePostbackSignature({ secret: TEST_SECRET, rawBody, timestamp: tsSec });

      assert.equal(
        verifyAffiliatePostbackSignature({
          secret: '',
          rawBody,
          signatureHeader: sig,
          timestampHeader: tsSec,
          nowMs,
        }).valid,
        false,
      );
      assert.equal(
        verifyAffiliatePostbackSignature({
          secret: 'short_secret',
          rawBody,
          signatureHeader: sig,
          timestampHeader: tsSec,
          nowMs,
        }).valid,
        false,
      );
      // Stale timestamp (10 minutes old)
      const staleTs = String(Math.floor(nowMs / 1000) - 600);
      assert.equal(
        verifyAffiliatePostbackSignature({
          secret: TEST_SECRET,
          rawBody,
          signatureHeader: computeAffiliatePostbackSignature({ secret: TEST_SECRET, rawBody, timestamp: staleTs }),
          timestampHeader: staleTs,
          nowMs,
        }).valid,
        false,
      );
      // Tampered payload byte
      const tampered = Buffer.from('{"subId":"zapp_u1_abd","transactionId":"tx_1001"}', 'utf8');
      assert.equal(
        verifyAffiliatePostbackSignature({
          secret: TEST_SECRET,
          rawBody: tampered,
          signatureHeader: sig,
          timestampHeader: tsSec,
          nowMs,
        }).valid,
        false,
      );
      assert.equal(parsePostbackTimestampHeader('invalid', nowMs).valid, false);
    });

    it('blocks replayed nonces and duplicate burst signatures within TTL', () => {
      const guard = createReplayGuard({ maxEntries: 10, ttlMs: 5000 });
      assert.equal(guard.hasOrRecord('nonce:abc', 1000), false);
      assert.equal(guard.hasOrRecord('nonce:abc', 2000), true);
      assert.equal(guard.hasOrRecord('nonce:abc', 6500), false);
    });
  });

  describe('Payload validation, test flagging & status separation', () => {
    it('rejects missing transactionId, missing status, invalid subId, or negative amount', () => {
      assert.equal(
        parseAndValidatePostbackPayload({ subId: 'zapp_u1_abc', network: 'Impact', status: 'approved', amount: 50 }).valid,
        false,
      );
      assert.equal(
        parseAndValidatePostbackPayload({ transactionId: 'tx_1', subId: 'zapp_u1_abc', network: 'Impact', amount: 50 }).valid,
        false,
      );
      assert.equal(
        parseAndValidatePostbackPayload({ transactionId: 'tx_1', subId: 'bad', network: 'Impact', status: 'approved', amount: 50 }).valid,
        false,
      );
      assert.equal(
        parseAndValidatePostbackPayload({ transactionId: 'tx_1', subId: 'zapp_u1_abc', network: 'Impact', status: 'approved', amount: -5 }).valid,
        false,
      );
    });

    it('maps pending, approved, rejected, and unknown statuses strictly without defaulting to approved', () => {
      assert.equal(normalizePurchaseStatus('pending'), 'pending');
      assert.equal(normalizePurchaseStatus('on_hold'), 'pending');
      assert.equal(normalizePurchaseStatus('approved'), 'approved');
      assert.equal(normalizePurchaseStatus('confirmed'), 'approved');
      assert.equal(normalizePurchaseStatus('refunded'), 'rejected');
      assert.equal(normalizePurchaseStatus('chargeback'), 'rejected');
      assert.equal(normalizePurchaseStatus('mystery_status'), 'failed');
      assert.equal(normalizePurchaseStatus(''), 'failed');
    });

    it('flags test/sandbox payloads so they can never be marked as genuine purchases', () => {
      const parsed = parseAndValidatePostbackPayload({
        transactionId: 'tx_test_999',
        subId: 'zapp_u1_abc',
        network: 'Impact',
        status: 'approved',
        amount: 99.99,
        mode: 'sandbox',
      });
      assert.equal(parsed.valid, true);
      assert.equal(parsed.data?.isTest, true);
      assert.equal(parsed.data?.purchaseState, 'pending');
    });

    it('creates deterministic cross-case Firestore doc IDs immune to special chars', () => {
      const a = buildAffiliatePostbackDocId('Impact', 'TX/123:456');
      const b = buildAffiliatePostbackDocId('impact', 'TX/123:456');
      assert.equal(a, b);
      assert.match(a, /^pb_[a-f0-9]{32}$/);
      assert.equal(
        buildAffiliateTxLockDocId('Impact', 'TX/123:456'),
        buildAffiliateTxLockDocId('impact', 'TX/123:456'),
      );
    });
  });

  describe('Settlement eligibility gate & duplicate prevention', () => {
    const baseClick = {
      id: 'clk_1',
      userUid: 'uid_alice',
      productId: 'prod_vr',
      subId: 'zapp_alice_123',
      expectedPoints: 400,
      status: 'pending_verification',
    };
    const baseProduct = {
      id: 'prod_vr',
      published: true,
      rewardPoints: 400,
    };

    it('settles genuine approved purchase matching click, user, and published product', () => {
      const res = evaluateAffiliateSettlementEligibility({
        postback: {
          isTest: false,
          purchaseState: 'approved',
          subId: 'zapp_alice_123',
          productId: 'prod_vr',
          userUid: 'uid_alice',
          network: 'Impact',
          transactionId: 'tx_real_1',
        },
        click: baseClick,
        product: baseProduct,
        txLockExists: false,
        approvedTxExists: false,
        rejectedTxExists: false,
      });
      assert.equal(res.eligible, true);
      assert.equal(res.outcome, 'settled');
      assert.equal(res.awardPoints, 400);
    });

    it('keeps pending purchases separate, blocks test/duplicates/mismatches/unpublished products', () => {
      // Pending stays pending, 0 pts
      assert.equal(
        evaluateAffiliateSettlementEligibility({
          postback: { isTest: false, purchaseState: 'pending', subId: 'zapp_alice_123', productId: '', userUid: '', network: 'Impact', transactionId: 'tx_p1' },
          click: baseClick,
          product: baseProduct,
          txLockExists: false,
          approvedTxExists: false,
          rejectedTxExists: false,
        }).outcome,
        'pending_purchase',
      );
      // Test ignored, 0 pts
      const testRes = evaluateAffiliateSettlementEligibility({
        postback: { isTest: true, purchaseState: 'approved', subId: 'zapp_alice_123', productId: '', userUid: '', network: 'Impact', transactionId: 'tx_t1' },
        click: baseClick,
        product: baseProduct,
        txLockExists: false,
        approvedTxExists: false,
        rejectedTxExists: false,
      });
      assert.equal(testRes.outcome, 'ignored_test');
      assert.equal(testRes.awardPoints, 0);
      // Duplicate transaction lock blocked
      assert.equal(
        evaluateAffiliateSettlementEligibility({
          postback: { isTest: false, purchaseState: 'approved', subId: 'zapp_alice_123', productId: '', userUid: '', network: 'Impact', transactionId: 'tx_dup' },
          click: baseClick,
          product: baseProduct,
          txLockExists: true,
          approvedTxExists: false,
          rejectedTxExists: false,
        }).outcome,
        'duplicate',
      );
      // User mismatch flagged needs_review
      assert.equal(
        evaluateAffiliateSettlementEligibility({
          postback: { isTest: false, purchaseState: 'approved', subId: 'zapp_alice_123', productId: '', userUid: 'uid_mallory', network: 'Impact', transactionId: 'tx_m1' },
          click: baseClick,
          product: baseProduct,
          txLockExists: false,
          approvedTxExists: false,
          rejectedTxExists: false,
        }).outcome,
        'needs_review',
      );
      // Unpublished product blocked from auto-award
      assert.equal(
        evaluateAffiliateSettlementEligibility({
          postback: { isTest: false, purchaseState: 'approved', subId: 'zapp_alice_123', productId: '', userUid: '', network: 'Impact', transactionId: 'tx_u1' },
          click: baseClick,
          product: { ...baseProduct, published: false },
          txLockExists: false,
          approvedTxExists: false,
          rejectedTxExists: false,
        }).outcome,
        'needs_review',
      );
      // Cap award at min(click.expectedPoints, product.rewardPoints)
      const capped = evaluateAffiliateSettlementEligibility({
        postback: { isTest: false, purchaseState: 'approved', subId: 'zapp_alice_123', productId: '', userUid: '', network: 'Impact', transactionId: 'tx_cap' },
        click: { ...baseClick, expectedPoints: 999 },
        product: { ...baseProduct, rewardPoints: 250 },
        txLockExists: false,
        approvedTxExists: false,
        rejectedTxExists: false,
      });
      assert.equal(capped.awardPoints, 250);
    });
  });

  describe('Firestore REST transactional persistence (mocked fetch)', () => {
    it('commits postback, unique tx lock, click update, wallet credit, ledger tx, and audit log atomically', async () => {
      const committedBodies: Array<{ writes?: Array<{ update?: { name?: string } }> }> = [];
      const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        if (u.includes(':beginTransaction')) {
          return new Response(JSON.stringify({ transaction: 'tx_handle_1' }), { status: 200 });
        }
        if (u.includes('/affiliatePostbacks/') || u.includes('/affiliateTransactions/') || u.includes('/pointTransactions/')) {
          return new Response('', { status: 404 });
        }
        if (u.includes(':runQuery')) {
          return new Response(
            JSON.stringify([
              {
                document: {
                  name: 'projects/p/databases/d/documents/affiliateClicks/clk_42',
                  fields: {
                    userUid: { stringValue: 'uid_alice' },
                    productId: { stringValue: 'prod_earbuds' },
                    productName: { stringValue: 'ANC Earbuds' },
                    retailerName: { stringValue: 'Partner Store' },
                    affiliateNetwork: { stringValue: 'Impact' },
                    subId: { stringValue: 'zapp_alice_42' },
                    expectedPoints: { integerValue: '130' },
                    orderReference: { stringValue: '' },
                    purchaseAmount: { doubleValue: 0 },
                    status: { stringValue: 'pending_verification' },
                    adminNote: { stringValue: '' },
                  },
                },
              },
            ]),
            { status: 200 },
          );
        }
        if (u.includes('/shopProducts/prod_earbuds')) {
          return new Response(
            JSON.stringify({
              fields: {
                published: { booleanValue: true },
                rewardPoints: { integerValue: '130' },
              },
            }),
            { status: 200 },
          );
        }
        if (u.includes('/pointWallets/uid_alice')) {
          return new Response(
            JSON.stringify({
              fields: {
                uid: { stringValue: 'uid_alice' },
                totalEarned: { integerValue: '50' },
                pendingPoints: { integerValue: '130' },
                approvedPoints: { integerValue: '50' },
                redeemedPoints: { integerValue: '0' },
                invitePoints: { integerValue: '0' },
                redeemedVrTrials: { integerValue: '0' },
              },
            }),
            { status: 200 },
          );
        }
        if (u.includes(':commit')) {
          committedBodies.push(JSON.parse(String(init?.body || '{}')));
          return new Response(JSON.stringify({ writeResults: [] }), { status: 200 });
        }
        return new Response('', { status: 404 });
      }) as typeof fetch;

      const parsed = parseAndValidatePostbackPayload({
        transactionId: 'tx_live_9001',
        subId: 'zapp_alice_42',
        network: 'Impact',
        orderRef: 'ORD-9001',
        amount: 129.0,
        currency: 'USD',
        status: 'approved',
      });
      assert.equal(parsed.valid, true);

      const res = await processAndPersistAffiliatePostback({
        postback: parsed.data!,
        projectId: 'p',
        databaseId: 'd',
        fetchImpl: mockFetch,
        accessTokenOverride: 'mock-token',
      });

      assert.equal(res.httpStatus, 200);
      assert.equal(res.persisted, true);
      assert.equal(res.settled, true);
      assert.equal(res.awardedPoints, 130);
      assert.equal(committedBodies.length, 1);

      const writeNames = (committedBodies[0].writes || []).map((w) => w.update?.name || '');
      assert.equal(writeNames.some((n) => n.includes('/affiliatePostbacks/pb_')), true);
      assert.equal(writeNames.some((n) => n.includes('/affiliateTransactions/atx_')), true);
      assert.equal(writeNames.some((n) => n.includes('/affiliateClicks/clk_42')), true);
      assert.equal(writeNames.some((n) => n.includes('/pointWallets/uid_alice')), true);
      assert.equal(writeNames.some((n) => n.includes('/pointTransactions/tx_aff_clk_42')), true);
      assert.equal(writeNames.some((n) => n.includes('/affiliatePostbackLogs/alog_')), true);
    });

    it('returns HTTP 503 honestly on PERMISSION_DENIED instead of pretending postback persisted', async () => {
      const deniedFetch = (async () => new Response('Forbidden', { status: 403 })) as typeof fetch;
      const parsed = parseAndValidatePostbackPayload({
        transactionId: 'tx_live_9002',
        subId: 'zapp_alice_42',
        network: 'Impact',
        status: 'approved',
        amount: 50,
      });

      const res = await processAndPersistAffiliatePostback({
        postback: parsed.data!,
        projectId: 'p',
        databaseId: 'd',
        fetchImpl: deniedFetch,
        accessTokenOverride: 'mock-token',
      });

      assert.equal(res.httpStatus, 503);
      assert.equal(res.persisted, false);
      assert.equal(res.settled, false);
      assert.match(res.message, /PERMISSION_DENIED/i);
    });
  });

  describe('Wiring & security contract checks', () => {
    it('server.ts mounts express.raw on /api/affiliate/postback before express.json', () => {
      const srv = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
      assert.match(srv, /express\.raw\(\{\s*type:\s*\(\)\s*=>\s*true,\s*limit:\s*'32kb'\s*\}\)/);
      assert.equal(srv.includes("app.use('/api/affiliate', express.json"), false);
      assert.match(srv, /\/api\/admin\/affiliate\/status/);
      assert.match(srv, /verifyAffiliatePostbackSignature/);
      assert.match(srv, /processAndPersistAffiliatePostback/);
    });

    it('firestore.rules protects affiliatePostbacks, immutable locks, and append-only logs strictly for admins', () => {
      const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
      assert.match(rules, /match \/affiliatePostbacks\/\{postbackId\}/);
      assert.match(rules, /match \/affiliateTransactions\/\{txLockId\}/);
      assert.match(rules, /match \/affiliatePostbackLogs\/\{logId\}/);
      assert.match(rules, /allow update, delete: if false;/);
    });
  });
});
