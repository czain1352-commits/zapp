export const POSTBACK_SIGNATURE_HEADER = 'x-zapp-postback-signature';
export const POSTBACK_TIMESTAMP_HEADER = 'x-zapp-postback-timestamp';
export const POSTBACK_NONCE_HEADER = 'x-zapp-postback-nonce';

export const MIN_POSTBACK_SECRET_LENGTH = 16;
export const POSTBACK_MAX_CLOCK_SKEW_SEC = 300; // 5 minutes
export const VALID_SUB_ID_RE = /^[a-zA-Z0-9_-]{6,80}$/;
export const VALID_TX_ID_RE = /^[a-zA-Z0-9_.:-]{4,120}$/;
export const VALID_NONCE_RE = /^[a-zA-Z0-9_.:-]{8,128}$/;
export const VALID_ENTITY_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
export const VALID_CURRENCY_RE = /^[A-Z]{3,8}$/;
export const MAX_POSTBACK_AMOUNT = 1_000_000;

export type AffiliatePurchaseState = 'pending' | 'approved' | 'rejected' | 'failed';

export type AffiliateSettlementStatus =
  | 'pending_purchase'
  | 'settled'
  | 'rejected_no_reward'
  | 'duplicate'
  | 'needs_review'
  | 'failed'
  | 'ignored_test';

export interface NormalizedAffiliatePostback {
  transactionId: string;
  subId: string;
  network: string;
  orderRef: string;
  amount: number;
  currency: string;
  rawStatus: string;
  purchaseState: AffiliatePurchaseState;
  productId: string;
  userUid: string;
  isTest: boolean;
  eventTimeMs: number;
  nonce: string;
}

export interface ParsedTimestampResult {
  valid: boolean;
  timestampMs?: number;
  error?: string;
}

export interface ParsedPostbackResult {
  valid: boolean;
  data?: NormalizedAffiliatePostback;
  error?: string;
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

/**
 * Normalizes an affiliate network conversion status into a strict canonical state.
 * Unknown or missing statuses NEVER default to 'approved'.
 */
export function normalizePurchaseStatus(rawStatus: unknown): AffiliatePurchaseState {
  const s = cleanText(rawStatus, 40).toLowerCase();
  if (!s) return 'failed';
  if (['pending', 'on_hold', 'hold', 'processing', 'open', 'tracked', 'awaiting_verification'].includes(s)) {
    return 'pending';
  }
  if (['approved', 'confirmed', 'verified', 'completed', 'paid', 'settled'].includes(s)) {
    return 'approved';
  }
  if (['rejected', 'cancelled', 'canceled', 'refunded', 'reversed', 'chargeback', 'declined', 'void'].includes(s)) {
    return 'rejected';
  }
  return 'failed';
}

export function isTestPostbackPayload(payload: Record<string, unknown>): boolean {
  if (payload.isTest === true || payload.test === true) return true;
  if (typeof payload.isTest === 'string' && payload.isTest.trim().toLowerCase() === 'true') return true;
  if (typeof payload.test === 'string' && payload.test.trim().toLowerCase() === 'true') return true;
  const mode = cleanText(payload.mode, 24).toLowerCase();
  const env = cleanText(payload.environment, 24).toLowerCase();
  const status = cleanText(payload.status, 24).toLowerCase();
  return (
    mode === 'test' ||
    mode === 'sandbox' ||
    env === 'test' ||
    env === 'sandbox' ||
    status === 'test' ||
    status === 'sandbox'
  );
}

/**
 * Parses and validates the signed webhook timestamp header (Unix seconds or ms)
 * against the server clock within +/- POSTBACK_MAX_CLOCK_SKEW_SEC.
 */
export function parsePostbackTimestampHeader(
  rawHeader: unknown,
  nowMs = Date.now(),
  maxSkewSec = POSTBACK_MAX_CLOCK_SKEW_SEC,
): ParsedTimestampResult {
  const raw = typeof rawHeader === 'string' ? rawHeader.trim() : '';
  if (!raw || !/^\d{10,13}$/.test(raw)) {
    return { valid: false, error: 'Missing or invalid postback timestamp header.' };
  }
  const num = Number(raw);
  if (!Number.isSafeInteger(num) || num <= 0) {
    return { valid: false, error: 'Invalid postback timestamp value.' };
  }
  const timestampMs = raw.length === 10 ? num * 1000 : num;
  const skewMs = Math.abs(nowMs - timestampMs);
  if (skewMs > maxSkewSec * 1000) {
    return { valid: false, error: 'Postback timestamp is outside the allowed replay window.' };
  }
  return { valid: true, timestampMs };
}

/**
 * Validates and normalizes an incoming affiliate postback payload.
 * Never invents missing transactionId, never treats missing status as confirmed,
 * and flags test/sandbox payloads so they can never award real points.
 */
export function parseAndValidatePostbackPayload(
  rawInput: unknown,
  headerNonce?: string,
  eventTimeMs = Date.now(),
): ParsedPostbackResult {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return { valid: false, error: 'Postback payload must be a JSON object.' };
  }
  const body = rawInput as Record<string, unknown>;

  const transactionId = cleanText(body.transactionId ?? body.txId ?? body.conversionId, 120);
  if (!transactionId || !VALID_TX_ID_RE.test(transactionId)) {
    return { valid: false, error: 'A valid unique transactionId (4-120 chars) is required.' };
  }

  const subId = cleanText(body.subId ?? body.sub_id ?? body.clickRef, 80);
  if (!subId || !VALID_SUB_ID_RE.test(subId)) {
    return { valid: false, error: 'A valid subId (6-80 alphanumeric/_/- chars) is required.' };
  }

  const network = cleanText(body.network ?? body.affiliateNetwork, 60);
  if (!network) {
    return { valid: false, error: 'Affiliate network name is required.' };
  }

  const orderRef = cleanText(body.orderRef ?? body.orderReference ?? body.orderId, 100) || transactionId;

  const amountNum = Number(body.amount ?? body.orderAmount ?? body.purchaseAmount ?? 0);
  if (!Number.isFinite(amountNum) || amountNum < 0 || amountNum > MAX_POSTBACK_AMOUNT) {
    return { valid: false, error: 'Purchase amount must be a number between 0 and 1,000,000.' };
  }
  const amount = Math.round(amountNum * 100) / 100;

  const currency = cleanText(body.currency ?? 'USD', 8).toUpperCase() || 'USD';
  if (!VALID_CURRENCY_RE.test(currency)) {
    return { valid: false, error: 'Currency must be a valid 3-8 letter ISO code.' };
  }

  const rawStatus = cleanText(body.status ?? body.conversionStatus, 40);
  if (!rawStatus) {
    return { valid: false, error: 'Conversion status is required.' };
  }

  const isTest = isTestPostbackPayload(body);
  const purchaseState: AffiliatePurchaseState = isTest ? 'pending' : normalizePurchaseStatus(rawStatus);

  const productId = cleanText(body.productId, 128);
  if (productId && !VALID_ENTITY_ID_RE.test(productId)) {
    return { valid: false, error: 'Invalid productId format.' };
  }

  const userUid = cleanText(body.userUid, 128);
  if (userUid && !VALID_ENTITY_ID_RE.test(userUid)) {
    return { valid: false, error: 'Invalid userUid format.' };
  }

  const nonce = cleanText(headerNonce ?? body.nonce, 128);
  if (nonce && !VALID_NONCE_RE.test(nonce)) {
    return { valid: false, error: 'Invalid postback nonce format.' };
  }

  return {
    valid: true,
    data: {
      transactionId,
      subId,
      network,
      orderRef,
      amount,
      currency,
      rawStatus: rawStatus.toLowerCase(),
      purchaseState,
      productId,
      userUid,
      isTest,
      eventTimeMs,
      nonce,
    },
  };
}

export interface SettlementEligibilityInput {
  postback: Pick<
    NormalizedAffiliatePostback,
    'isTest' | 'purchaseState' | 'subId' | 'productId' | 'userUid' | 'network' | 'transactionId'
  >;
  click: {
    id: string;
    userUid: string;
    productId: string;
    subId: string;
    expectedPoints: number;
    status: string;
  } | null;
  product: {
    id: string;
    published: boolean;
    rewardPoints: number;
  } | null;
  txLockExists: boolean;
  approvedTxExists: boolean;
  rejectedTxExists: boolean;
}

export interface SettlementEligibilityResult {
  eligible: boolean;
  outcome: AffiliateSettlementStatus;
  awardPoints: number;
  reason: string;
}

/**
 * Pure verification gate ensuring points are ONLY awarded after a genuine,
 * non-duplicate, approved purchase matching click, user, and published product.
 */
export function evaluateAffiliateSettlementEligibility(
  input: SettlementEligibilityInput,
): SettlementEligibilityResult {
  const { postback, click, product, txLockExists, approvedTxExists, rejectedTxExists } = input;

  if (postback.isTest) {
    return {
      eligible: false,
      outcome: 'ignored_test',
      awardPoints: 0,
      reason: 'Test/sandbox postback recorded for visibility only; no points awarded.',
    };
  }

  if (txLockExists) {
    return {
      eligible: false,
      outcome: 'duplicate',
      awardPoints: 0,
      reason: 'Duplicate transactionId already processed.',
    };
  }

  if (postback.purchaseState === 'failed') {
    return {
      eligible: false,
      outcome: 'failed',
      awardPoints: 0,
      reason: 'Postback reported a failed or unrecognized conversion status.',
    };
  }

  if (!click) {
    return {
      eligible: false,
      outcome: 'needs_review',
      awardPoints: 0,
      reason: 'No matching affiliate click record found for subId.',
    };
  }

  if (click.subId !== postback.subId) {
    return {
      eligible: false,
      outcome: 'needs_review',
      awardPoints: 0,
      reason: 'Postback subId does not match the affiliate click record.',
    };
  }

  if (postback.userUid && postback.userUid !== click.userUid) {
    return {
      eligible: false,
      outcome: 'needs_review',
      awardPoints: 0,
      reason: 'Postback userUid does not match the click owner.',
    };
  }

  if (postback.productId && postback.productId !== click.productId) {
    return {
      eligible: false,
      outcome: 'needs_review',
      awardPoints: 0,
      reason: 'Postback productId does not match the clicked product.',
    };
  }

  if (click.status === 'verified' || approvedTxExists) {
    return {
      eligible: false,
      outcome: 'duplicate',
      awardPoints: 0,
      reason: 'Click was already verified and rewarded.',
    };
  }

  if (click.status === 'rejected' || rejectedTxExists) {
    return {
      eligible: false,
      outcome: 'duplicate',
      awardPoints: 0,
      reason: 'Click was already finalized as rejected.',
    };
  }

  if (postback.purchaseState === 'pending') {
    return {
      eligible: false,
      outcome: 'pending_purchase',
      awardPoints: 0,
      reason: 'Purchase is still pending partner confirmation; no points credited yet.',
    };
  }

  if (postback.purchaseState === 'rejected') {
    return {
      eligible: true,
      outcome: 'rejected_no_reward',
      awardPoints: 0,
      reason: 'Partner rejected/cancelled/refunded the purchase; releasing any pending balance.',
    };
  }

  // Approved purchase — verify product & trusted rewardPoints before awarding
  if (!product) {
    return {
      eligible: false,
      outcome: 'needs_review',
      awardPoints: 0,
      reason: 'Referenced Shopping Store product could not be found.',
    };
  }

  if (!product.published) {
    return {
      eligible: false,
      outcome: 'needs_review',
      awardPoints: 0,
      reason: 'Referenced Shopping Store product is currently unpublished.',
    };
  }

  const clickExpected = Number.isInteger(click.expectedPoints) ? click.expectedPoints : Math.round(click.expectedPoints);
  const catalogPoints = Number.isInteger(product.rewardPoints) ? product.rewardPoints : Math.round(product.rewardPoints);
  if (clickExpected <= 0 || catalogPoints <= 0) {
    return {
      eligible: false,
      outcome: 'needs_review',
      awardPoints: 0,
      reason: 'Product or click has zero eligible rewardPoints configured.',
    };
  }

  const awardPoints = Math.min(clickExpected, catalogPoints);
  return {
    eligible: true,
    outcome: 'settled',
    awardPoints,
    reason: `Verified approved purchase for ${postback.subId}; eligible for ${awardPoints} Zapp Points.`,
  };
}

/**
 * Bounded in-memory TTL replay guard to block rapid duplicate webhook bursts.
 * Durable cross-restart deduplication is enforced in Firestore via deterministic
 * affiliatePostbacks and affiliateTransactions lock documents.
 */
export function createReplayGuard(options?: { maxEntries?: number; ttlMs?: number }) {
  const maxEntries = options?.maxEntries ?? 5000;
  const ttlMs = options?.ttlMs ?? 10 * 60 * 1000;
  const seen = new Map<string, number>();

  const prune = (nowMs: number) => {
    for (const [k, exp] of seen.entries()) {
      if (exp <= nowMs) seen.delete(k);
    }
    while (seen.size > maxEntries) {
      const oldest = seen.keys().next().value;
      if (!oldest) break;
      seen.delete(oldest);
    }
  };

  return {
    /** Returns true if this key was already seen within TTL (replay detected). */
    hasOrRecord(key: string, nowMs = Date.now()): boolean {
      prune(nowMs);
      const exp = seen.get(key);
      if (exp !== undefined && exp > nowMs) {
        return true;
      }
      seen.set(key, nowMs + ttlMs);
      return false;
    },
    size(): number {
      return seen.size;
    },
  };
}
