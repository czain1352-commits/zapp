import crypto from 'node:crypto';
import {
  applyAffiliateDecisionToWallet,
  buildAffiliateApprovedTxId,
  buildAffiliateRejectedTxId,
  normalizeWallet,
} from '../services/walletLedger.ts';
import {
  type AffiliateSettlementStatus,
  evaluateAffiliateSettlementEligibility,
  MIN_POSTBACK_SECRET_LENGTH,
  type NormalizedAffiliatePostback,
  parsePostbackTimestampHeader,
  POSTBACK_MAX_CLOCK_SKEW_SEC,
} from './affiliatePostback.ts';

export interface SignatureVerificationResult {
  valid: boolean;
  error?: string;
  timestampMs?: number;
  normalizedSignature?: string;
}

/**
 * Computes the canonical HMAC-SHA256 signature over `${timestamp}.${rawBodyBytes}`
 * using the exact raw bytes received on the wire (never re-serialized JSON).
 */
export function computeAffiliatePostbackSignature(params: {
  secret: string;
  rawBody: Buffer;
  timestamp: string;
}): string {
  const prefix = Buffer.from(`${params.timestamp.trim()}.`, 'utf8');
  return crypto
    .createHmac('sha256', params.secret)
    .update(Buffer.concat([prefix, params.rawBody]))
    .digest('hex');
}

/**
 * Verifies an affiliate conversion postback signature in constant time over
 * exact raw request bytes + signed timestamp header (replay protection).
 */
export function verifyAffiliatePostbackSignature(params: {
  secret: string;
  rawBody: Buffer;
  signatureHeader: unknown;
  timestampHeader: unknown;
  nowMs?: number;
  maxSkewSec?: number;
}): SignatureVerificationResult {
  const secret = (params.secret || '').trim();
  if (secret.length < MIN_POSTBACK_SECRET_LENGTH) {
    return { valid: false, error: 'Affiliate postback secret is not configured.' };
  }

  if (!Buffer.isBuffer(params.rawBody) || params.rawBody.length === 0) {
    return { valid: false, error: 'Raw postback request body is missing.' };
  }

  const tsCheck = parsePostbackTimestampHeader(
    params.timestampHeader,
    params.nowMs ?? Date.now(),
    params.maxSkewSec ?? POSTBACK_MAX_CLOCK_SKEW_SEC,
  );
  if (!tsCheck.valid) {
    return { valid: false, error: tsCheck.error };
  }

  const rawSig = typeof params.signatureHeader === 'string' ? params.signatureHeader.trim() : '';
  const strippedSig = rawSig.toLowerCase().startsWith('sha256=')
    ? rawSig.slice(7).trim().toLowerCase()
    : rawSig.toLowerCase();

  if (!/^[a-f0-9]{64}$/.test(strippedSig)) {
    return { valid: false, error: 'Missing or malformed postback signature header.' };
  }

  const expectedHex = computeAffiliatePostbackSignature({
    secret,
    rawBody: params.rawBody,
    timestamp: String(params.timestampHeader).trim(),
  });

  const providedBuf = Buffer.from(strippedSig, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { valid: false, error: 'Invalid postback signature.' };
  }

  return {
    valid: true,
    timestampMs: tsCheck.timestampMs,
    normalizedSignature: strippedSig,
  };
}

/**
 * Deterministic safe Firestore document ID for a postback deduplicated by
 * (network, transactionId). Immune to path traversal and special characters.
 */
export function buildAffiliatePostbackDocId(network: string, transactionId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${network.trim().toLowerCase()}:${transactionId.trim()}`)
    .digest('hex')
    .slice(0, 32);
  return `pb_${hash}`;
}

/**
 * Deterministic global transaction lock document ID ensuring no two clicks
 * or retries can ever credit points twice for the same network transaction ID.
 */
export function buildAffiliateTxLockDocId(network: string, transactionId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${network.trim().toLowerCase()}:${transactionId.trim()}`)
    .digest('hex')
    .slice(0, 32);
  return `atx_${hash}`;
}

export function buildAffiliateLogDocId(): string {
  return `alog_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

// ---------------------------------------------------------------------------
// Minimal Firestore v1 REST Encoding / Decoding & Atomic Transaction Settlement
// ---------------------------------------------------------------------------
type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null };

interface FirestoreDoc {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

function encodeFsValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return { integerValue: String(value) };
    return { doubleValue: value };
  }
  return { stringValue: String(value) };
}

function encodeFsFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const out: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = encodeFsValue(v);
    }
  }
  return out;
}

function decodeFsValue(val?: FirestoreValue): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  return undefined;
}

function decodeFsDoc(doc?: FirestoreDoc | null): Record<string, unknown> | null {
  if (!doc || !doc.fields) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    out[k] = decodeFsValue(v);
  }
  return out;
}

function extractDocId(fullName?: string): string {
  if (!fullName) return '';
  const idx = fullName.lastIndexOf('/');
  return idx >= 0 ? fullName.slice(idx + 1) : fullName;
}

let cachedServerToken: { token: string; expiresAtMs: number } | null = null;

/**
 * Obtains a server-side Google Cloud OAuth2 access token strictly for internal
 * Firestore REST calls when running in a Cloud Run environment with IAM access.
 * Never logs, prints, or returns the token.
 */
async function getInternalServerAccessToken(fetchImpl: typeof fetch): Promise<string | null> {
  const envToken = (process.env.GOOGLE_OAUTH_ACCESS_TOKEN || '').trim();
  if (envToken) return envToken;

  const now = Date.now();
  if (cachedServerToken && cachedServerToken.expiresAtMs - 60_000 > now) {
    return cachedServerToken.token;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const resp = await fetchImpl(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      },
    );
    clearTimeout(timer);
    if (!resp.ok) return null;
    const json = (await resp.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) return null;
    cachedServerToken = {
      token: json.access_token,
      expiresAtMs: now + Math.max(60, Number(json.expires_in || 300)) * 1000,
    };
    return json.access_token;
  } catch {
    return null;
  }
}

export interface SettlementProcessResult {
  httpStatus: number;
  ok: boolean;
  persisted: boolean;
  duplicate: boolean;
  isTest: boolean;
  settled: boolean;
  postbackId: string;
  settlementStatus: AffiliateSettlementStatus;
  awardedPoints: number;
  message: string;
}

export async function processAndPersistAffiliatePostback(params: {
  postback: NormalizedAffiliatePostback;
  projectId: string;
  databaseId: string;
  fetchImpl?: typeof fetch;
  accessTokenOverride?: string;
}): Promise<SettlementProcessResult> {
  const fetchFn = params.fetchImpl ?? fetch;
  const { postback, projectId, databaseId } = params;
  const postbackId = buildAffiliatePostbackDocId(postback.network, postback.transactionId);
  const txLockId = buildAffiliateTxLockDocId(postback.network, postback.transactionId);
  const logId = buildAffiliateLogDocId();

  const token =
    params.accessTokenOverride || (await getInternalServerAccessToken(fetchFn));
  if (!token) {
    return {
      httpStatus: 503,
      ok: false,
      persisted: false,
      duplicate: false,
      isTest: postback.isTest,
      settled: false,
      postbackId,
      settlementStatus: 'failed',
      awardedPoints: 0,
      message:
        'Server Firestore persistence is not authorized yet. Grant Cloud Run IAM roles/datastore.user on a user-owned project or review in Admin Studio.',
    };
  }

  const dbId = databaseId || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId,
  )}/databases/${encodeURIComponent(dbId)}/documents`;
  const docPrefix = `projects/${projectId}/databases/${dbId}/documents`;
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  let transactionId: string | null = null;
  try {
    // 1. Begin Firestore transaction
    const beginResp = await fetchFn(`${baseUrl}:beginTransaction`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ options: { readWrite: {} } }),
    });
    if (beginResp.status === 401 || beginResp.status === 403) {
      return {
        httpStatus: 503,
        ok: false,
        persisted: false,
        duplicate: false,
        isTest: postback.isTest,
        settled: false,
        postbackId,
        settlementStatus: 'failed',
        awardedPoints: 0,
        message:
          'Server does not have Firestore write permission (PERMISSION_DENIED). Confirm IAM role roles/datastore.user is granted on this project.',
      };
    }
    if (!beginResp.ok) {
      throw new Error(`beginTransaction failed (${beginResp.status})`);
    }
    const beginJson = (await beginResp.json()) as { transaction?: string };
    transactionId = beginJson.transaction || null;
    if (!transactionId) {
      throw new Error('Missing Firestore transaction handle.');
    }

    const getDocInTx = async (relPath: string): Promise<Record<string, unknown> | null> => {
      const resp = await fetchFn(
        `${baseUrl}/${relPath}?transaction=${encodeURIComponent(transactionId!)}`,
        { method: 'GET', headers: authHeaders },
      );
      if (resp.status === 404) return null;
      if (!resp.ok) {
        throw new Error(`Failed reading ${relPath} (${resp.status})`);
      }
      const json = (await resp.json()) as FirestoreDoc;
      return decodeFsDoc(json);
    };

    const queryClickBySubId = async (subId: string): Promise<{ id: string; data: Record<string, unknown> } | null> => {
      const resp = await fetchFn(`${baseUrl}:runQuery`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          transaction: transactionId,
          structuredQuery: {
            from: [{ collectionId: 'affiliateClicks' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'subId' },
                op: 'EQUAL',
                value: { stringValue: subId },
              },
            },
            limit: 2,
          },
        }),
      });
      if (!resp.ok) {
        throw new Error(`runQuery affiliateClicks failed (${resp.status})`);
      }
      const rows = (await resp.json()) as Array<{ document?: FirestoreDoc }>;
      const match = rows.find((r) => r.document && r.document.fields);
      if (!match?.document) return null;
      const decoded = decodeFsDoc(match.document);
      if (!decoded) return null;
      return { id: extractDocId(match.document.name), data: decoded };
    };

    // 2. Read existing postback, tx lock, and click inside the transaction
    const [existingPostback, existingTxLock, clickMatch] = await Promise.all([
      getDocInTx(`affiliatePostbacks/${postbackId}`),
      getDocInTx(`affiliateTransactions/${txLockId}`),
      queryClickBySubId(postback.subId),
    ]);

    const nowDate = new Date();
    const writes: Array<Record<string, unknown>> = [];

    // Already settled or rejected for this exact (network, transactionId)
    if (
      existingPostback &&
      (existingPostback.settlementStatus === 'settled' ||
        existingPostback.settlementStatus === 'rejected_no_reward' ||
        existingPostback.settlementStatus === 'ignored_test')
    ) {
      writes.push({
        update: {
          name: `${docPrefix}/affiliatePostbackLogs/${logId}`,
          fields: encodeFsFields({
            postbackId,
            transactionId: postback.transactionId,
            network: postback.network,
            subId: postback.subId,
            level: 'info',
            event: 'duplicate_ignored',
            message: 'Duplicate postback ignored; transaction was already processed.',
            createdAt: nowDate,
          }),
        },
        currentDocument: { exists: false },
      });

      await fetchFn(`${baseUrl}:commit`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ transaction: transactionId, writes }),
      });

      return {
        httpStatus: 200,
        ok: true,
        persisted: true,
        duplicate: true,
        isTest: Boolean(existingPostback.isTest),
        settled: false,
        postbackId,
        settlementStatus: 'duplicate',
        awardedPoints: 0,
        message: 'Duplicate transaction already processed; no duplicate reward issued.',
      };
    }

    const clickId = clickMatch?.id || '';
    const clickObj = clickMatch
      ? {
          id: clickMatch.id,
          userUid: String(clickMatch.data.userUid || ''),
          productId: String(clickMatch.data.productId || ''),
          subId: String(clickMatch.data.subId || ''),
          expectedPoints: Number(clickMatch.data.expectedPoints || 0),
          status: String(clickMatch.data.status || ''),
        }
      : null;

    const [productDoc, walletDoc, approvedTxDoc, rejectedTxDoc] = clickObj
      ? await Promise.all([
          getDocInTx(`shopProducts/${clickObj.productId}`),
          getDocInTx(`pointWallets/${clickObj.userUid}`),
          getDocInTx(`pointTransactions/${buildAffiliateApprovedTxId(clickObj.id)}`),
          getDocInTx(`pointTransactions/${buildAffiliateRejectedTxId(clickObj.id)}`),
        ])
      : [null, null, null, null];

    const productObj = productDoc
      ? {
          id: clickObj!.productId,
          published: productDoc.published === true,
          rewardPoints: Number(productDoc.rewardPoints || 0),
        }
      : null;

    const decision = evaluateAffiliateSettlementEligibility({
      postback,
      click: clickObj,
      product: productObj,
      txLockExists: Boolean(existingTxLock),
      approvedTxExists: Boolean(approvedTxDoc),
      rejectedTxExists: Boolean(rejectedTxDoc),
    });

    // 3. Persist the postback document in Firestore
    const postbackDocData: Record<string, unknown> = {
      postbackId,
      transactionId: postback.transactionId,
      network: postback.network,
      subId: postback.subId,
      orderReference: postback.orderRef,
      amount: postback.amount,
      currency: postback.currency,
      rawStatus: postback.rawStatus,
      purchaseState: postback.purchaseState,
      settlementStatus: decision.outcome,
      clickId: clickObj?.id || '',
      userUid: clickObj?.userUid || postback.userUid || '',
      productId: clickObj?.productId || postback.productId || '',
      awardedPoints: decision.outcome === 'settled' ? decision.awardPoints : 0,
      isTest: postback.isTest,
      failureReason: decision.outcome === 'settled' ? '' : decision.reason.slice(0, 240),
      source: 'webhook_postback',
      receivedAt: nowDate,
      createdAt: existingPostback?.createdAt ? new Date(String(existingPostback.createdAt)) : nowDate,
      updatedAt: nowDate,
    };

    writes.push({
      update: {
        name: `${docPrefix}/affiliatePostbacks/${postbackId}`,
        fields: encodeFsFields(postbackDocData),
      },
    });

    // 4. Atomic reward settlement or rejection inside the same transaction
    if (decision.eligible && clickObj && decision.outcome === 'settled') {
      const curWallet = normalizeWallet(
        clickObj.userUid,
        walletDoc as Partial<import('../models/types.ts').PointWallet> | null,
      );
      const nextWallet = applyAffiliateDecisionToWallet(curWallet, {
        previousStatus: clickObj.status as import('../models/types.ts').AffiliateClickStatus,
        expectedPoints: clickObj.expectedPoints,
        decision: 'verified',
        pointsToAward: decision.awardPoints,
      });

      writes.push({
        update: {
          name: `${docPrefix}/affiliateTransactions/${txLockId}`,
          fields: encodeFsFields({
            txLockId,
            postbackId,
            transactionId: postback.transactionId,
            network: postback.network,
            clickId: clickObj.id,
            userUid: clickObj.userUid,
            outcome: 'settled',
            awardedPoints: decision.awardPoints,
            createdAt: nowDate,
          }),
        },
        currentDocument: { exists: false },
      });

      writes.push({
        update: {
          name: `${docPrefix}/affiliateClicks/${clickObj.id}`,
          fields: encodeFsFields({
            ...clickMatch!.data,
            status: 'verified',
            orderReference: postback.orderRef,
            purchaseAmount: postback.amount,
            expectedPoints: decision.awardPoints,
            adminNote: `Auto-settled via ${postback.network} postback (${postback.transactionId})`.slice(0, 240),
            updatedAt: nowDate,
          }),
        },
      });

      writes.push({
        update: {
          name: `${docPrefix}/pointWallets/${clickObj.userUid}`,
          fields: encodeFsFields({
            uid: clickObj.userUid,
            totalEarned: nextWallet.totalEarned,
            pendingPoints: nextWallet.pendingPoints,
            approvedPoints: nextWallet.approvedPoints,
            redeemedPoints: nextWallet.redeemedPoints,
            invitePoints: nextWallet.invitePoints,
            redeemedVrTrials: nextWallet.redeemedVrTrials,
            ...(nextWallet.lastPendingClickId ? { lastPendingClickId: nextWallet.lastPendingClickId } : {}),
            updatedAt: nowDate,
          }),
        },
      });

      writes.push({
        update: {
          name: `${docPrefix}/pointTransactions/${buildAffiliateApprovedTxId(clickObj.id)}`,
          fields: encodeFsFields({
            userUid: clickObj.userUid,
            sourceType: 'affiliate_purchase',
            sourceId: clickObj.id,
            points: decision.awardPoints,
            invitePointsDelta: 0,
            status: 'approved',
            title: `Verified purchase: ${String(clickMatch!.data.productName || 'Partner order')}`.slice(0, 140),
            createdAt: nowDate,
            updatedAt: nowDate,
          }),
        },
        currentDocument: { exists: false },
      });
    } else if (decision.eligible && clickObj && decision.outcome === 'rejected_no_reward') {
      const curWallet = normalizeWallet(
        clickObj.userUid,
        walletDoc as Partial<import('../models/types.ts').PointWallet> | null,
      );
      const nextWallet = applyAffiliateDecisionToWallet(curWallet, {
        previousStatus: clickObj.status as import('../models/types.ts').AffiliateClickStatus,
        expectedPoints: clickObj.expectedPoints,
        decision: 'rejected',
        pointsToAward: 0,
      });

      writes.push({
        update: {
          name: `${docPrefix}/affiliateTransactions/${txLockId}`,
          fields: encodeFsFields({
            txLockId,
            postbackId,
            transactionId: postback.transactionId,
            network: postback.network,
            clickId: clickObj.id,
            userUid: clickObj.userUid,
            outcome: 'rejected_no_reward',
            awardedPoints: 0,
            createdAt: nowDate,
          }),
        },
        currentDocument: { exists: false },
      });

      writes.push({
        update: {
          name: `${docPrefix}/affiliateClicks/${clickObj.id}`,
          fields: encodeFsFields({
            ...clickMatch!.data,
            status: 'rejected',
            orderReference: postback.orderRef,
            purchaseAmount: postback.amount,
            adminNote: `Rejected via ${postback.network} postback (${postback.rawStatus})`.slice(0, 240),
            updatedAt: nowDate,
          }),
        },
      });

      if (clickObj.status === 'pending_verification' && walletDoc) {
        writes.push({
          update: {
            name: `${docPrefix}/pointWallets/${clickObj.userUid}`,
            fields: encodeFsFields({
              uid: clickObj.userUid,
              totalEarned: nextWallet.totalEarned,
              pendingPoints: nextWallet.pendingPoints,
              approvedPoints: nextWallet.approvedPoints,
              redeemedPoints: nextWallet.redeemedPoints,
              invitePoints: nextWallet.invitePoints,
              redeemedVrTrials: nextWallet.redeemedVrTrials,
              ...(nextWallet.lastPendingClickId ? { lastPendingClickId: nextWallet.lastPendingClickId } : {}),
              updatedAt: nowDate,
            }),
          },
        });
      }

      writes.push({
        update: {
          name: `${docPrefix}/pointTransactions/${buildAffiliateRejectedTxId(clickObj.id)}`,
          fields: encodeFsFields({
            userUid: clickObj.userUid,
            sourceType: 'affiliate_purchase',
            sourceId: clickObj.id,
            points: 0,
            invitePointsDelta: 0,
            status: 'rejected',
            title: `Rejected purchase: ${String(clickMatch!.data.productName || 'Partner order')}`.slice(0, 140),
            createdAt: nowDate,
            updatedAt: nowDate,
          }),
        },
        currentDocument: { exists: false },
      });
    }

    // 5. Append immutable audit log entry
    writes.push({
      update: {
        name: `${docPrefix}/affiliatePostbackLogs/${logId}`,
        fields: encodeFsFields({
          postbackId,
          transactionId: postback.transactionId,
          network: postback.network,
          subId: postback.subId,
          level:
            decision.outcome === 'failed'
              ? 'error'
              : decision.outcome === 'needs_review' || decision.outcome === 'ignored_test'
                ? 'warn'
                : 'info',
          event: decision.outcome,
          message: decision.reason.slice(0, 240),
          createdAt: nowDate,
        }),
      },
      currentDocument: { exists: false },
    });

    const commitResp = await fetchFn(`${baseUrl}:commit`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ transaction: transactionId, writes }),
    });
    if (!commitResp.ok) {
      throw new Error(`Firestore commit failed (${commitResp.status})`);
    }
    transactionId = null;

    return {
      httpStatus: 200,
      ok: true,
      persisted: true,
      duplicate: decision.outcome === 'duplicate',
      isTest: postback.isTest,
      settled: decision.outcome === 'settled',
      postbackId,
      settlementStatus: decision.outcome,
      awardedPoints: decision.outcome === 'settled' ? decision.awardPoints : 0,
      message: decision.reason,
    };
  } catch (err) {
    if (transactionId) {
      await fetchFn(`${baseUrl}:rollback`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ transaction: transactionId }),
      }).catch(() => {});
    }
    return {
      httpStatus: 503,
      ok: false,
      persisted: false,
      duplicate: false,
      isTest: postback.isTest,
      settled: false,
      postbackId,
      settlementStatus: 'failed',
      awardedPoints: 0,
      message:
        err instanceof Error
          ? `Affiliate settlement temporarily failed: ${err.message}`.slice(0, 200)
          : 'Affiliate settlement temporarily failed.',
    };
  }
}
