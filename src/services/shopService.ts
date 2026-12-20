import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { resolveApiUrl } from '../core/apiOrigin';
import { COLLECTIONS } from '../core/constants';
import { auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  AffiliateClickRecord,
  AffiliatePostbackLog,
  AffiliatePostbackRecord,
  PointWallet,
  ShopAvailability,
  ShopCategoryId,
  ShopProduct,
} from '../models/types';
import { evaluateAffiliateSettlementEligibility } from '../core/affiliatePostback';
import { recordAdminAuditLog } from './adminAuthService';
import { trackAnalyticsEvent } from './analyticsService';
import {
  applyAffiliateDecisionToWallet,
  applyPendingAffiliateClaimToWallet,
  assertValidPointAmount,
  buildAffiliateApprovedTxId,
  buildAffiliateRejectedTxId,
  normalizeWallet,
} from './walletLedger';

export const SHOP_CATEGORIES: ReadonlyArray<{ id: ShopCategoryId; label: string }> = [
  { id: 'mobile_accessories', label: 'Mobile Accessories' },
  { id: 'vr_headsets', label: 'VR Headsets' },
  { id: 'technology', label: 'Technology' },
  { id: 'computer_accessories', label: 'Computer Accessories' },
  { id: 'gaming_accessories', label: 'Gaming Accessories' },
  { id: 'smart_devices', label: 'Smart Devices' },
  { id: 'everyday', label: 'Everyday Products' },
  { id: 'other', label: 'Other' },
];

export const STARTER_SHOP_PRODUCTS: Array<
  Omit<ShopProduct, 'id' | 'createdByUid' | 'createdAt' | 'updatedAt'>
> = [
  {
    name: 'Aether Standalone VR Headset',
    description:
      'Lightweight standalone wireless VR headset with pancake optics, ergonomic strap, and WebXR compatibility.',
    category: 'vr_headsets',
    price: 399.99,
    currency: 'USD',
    availability: 'in_stock',
    deliveryInfo: 'Fulfilled & shipped by official partner retailer (2–5 business days)',
    imageUrl: './src/assets/images/shop_vr_headset_1797590785634.jpg',
    retailerName: 'Amazon Partner Store',
    affiliateNetwork: 'Amazon Associates',
    affiliateUrl: 'https://www.amazon.com/s?k=standalone+vr+headset',
    subIdParam: 'ascsubtag',
    rewardPoints: 400,
    published: true,
    featured: true,
  },
  {
    name: 'Studio ANC Wireless Earbuds',
    description:
      'Low-latency noise-canceling earbuds tuned for clear voice calls, mobile gaming, and all-day comfort.',
    category: 'mobile_accessories',
    price: 129.0,
    currency: 'USD',
    availability: 'in_stock',
    deliveryInfo: 'Standard & express delivery handled directly by retailer',
    imageUrl: './src/assets/images/shop_wireless_earbuds_1797590785205.jpg',
    retailerName: 'Best Buy Affiliate',
    affiliateNetwork: 'Impact',
    affiliateUrl: 'https://www.bestbuy.com/site/searchpage.jsp?st=wireless+anc+earbuds',
    subIdParam: 'subId1',
    rewardPoints: 130,
    published: true,
    featured: true,
  },
  {
    name: 'Arcade Pro Wireless Controller',
    description:
      'Multi-platform Hall-effect wireless gamepad with tactile triggers for Android, tablets, and desktop gaming.',
    category: 'gaming_accessories',
    price: 79.99,
    currency: 'USD',
    availability: 'in_stock',
    deliveryInfo: 'Direct retailer warranty & tracked shipping',
    imageUrl: './src/assets/images/shop_gaming_controller_1797590787604.jpg',
    retailerName: 'Amazon Partner Store',
    affiliateNetwork: 'Amazon Associates',
    affiliateUrl: 'https://www.amazon.com/s?k=wireless+pro+gaming+controller',
    subIdParam: 'ascsubtag',
    rewardPoints: 80,
    published: true,
    featured: true,
  },
  {
    name: 'Machined USB-C Hub & Magnetic Stand',
    description:
      'Anodized aluminum 100W PD USB-C workstation hub with magnetic phone dock for clean desk call setups.',
    category: 'computer_accessories',
    price: 64.5,
    currency: 'USD',
    availability: 'limited',
    deliveryInfo: 'Retailer checkout & global shipping options available',
    imageUrl: './src/assets/images/shop_usb_hub_stand_1797590785700.jpg',
    retailerName: 'Partner Tech Store',
    affiliateNetwork: 'CJ Affiliate',
    affiliateUrl: 'https://www.amazon.com/s?k=usb+c+hub+magnetic+phone+stand',
    subIdParam: 'sid',
    rewardPoints: 65,
    published: true,
    featured: false,
  },
];

export function isValidHttpsAffiliateUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    return u.protocol === 'https:' && Boolean(u.hostname) && !u.username && !u.password;
  } catch {
    return false;
  }
}

/**
 * Safely appends Sub-ID tracking to an affiliate URL while preserving ALL existing
 * retailer/network query parameters and rejecting non-HTTPS schemes.
 */
export function buildTrackedAffiliateUrl(
  rawAffiliateUrl: string,
  subIdParam: string,
  subId: string,
): string {
  const trimmed = rawAffiliateUrl.trim();
  if (!isValidHttpsAffiliateUrl(trimmed)) {
    throw new Error('Affiliate destination must be a valid HTTPS URL.');
  }
  const parsed = new URL(trimmed);
  const cleanParam = subIdParam.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (cleanParam && subId) {
    parsed.searchParams.set(cleanParam, subId);
  }
  return parsed.toString();
}

export function generateAffiliateSubId(uid: string): string {
  const shortUid = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'user';
  const rand = Math.random().toString(36).slice(2, 8);
  return `zapp_${shortUid}_${Date.now().toString(36)}_${rand}`;
}

export function subscribePublishedShopProducts(
  onData: (products: ShopProduct[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.SHOP_PRODUCTS;
  const q = query(
    collection(db, COLLECTIONS.SHOP_PRODUCTS),
    where('published', '==', true),
    limit(120),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ShopProduct, 'id'>),
      }));
      items.sort((a, b) => {
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        return (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0);
      });
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeAllShopProductsAdmin(
  onData: (products: ShopProduct[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.SHOP_PRODUCTS;
  const q = query(collection(db, COLLECTIONS.SHOP_PRODUCTS), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ShopProduct, 'id'>),
      }));
      items.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function saveShopProductAdmin(params: {
  id?: string;
  name: string;
  description: string;
  category: ShopCategoryId;
  price: number;
  currency: string;
  availability: ShopAvailability;
  deliveryInfo: string;
  imageUrl: string;
  retailerName: string;
  affiliateNetwork: string;
  affiliateUrl: string;
  subIdParam: string;
  rewardPoints: number;
  published: boolean;
  featured: boolean;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  if (!isValidHttpsAffiliateUrl(params.affiliateUrl)) {
    throw new Error('Affiliate link must start with https://');
  }

  const productId =
    params.id || `prod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const ref = doc(db, COLLECTIONS.SHOP_PRODUCTS, productId);
  const path = `${COLLECTIONS.SHOP_PRODUCTS}/${productId}`;

  const payload = {
    name: params.name.trim().slice(0, 120),
    description: params.description.trim().slice(0, 600),
    category: params.category,
    price: Math.max(0, Math.min(1_000_000, Number(params.price) || 0)),
    currency: (params.currency.trim().toUpperCase() || 'USD').slice(0, 8),
    availability: params.availability,
    deliveryInfo: params.deliveryInfo.trim().slice(0, 160),
    imageUrl: params.imageUrl.trim().slice(0, 180_000),
    retailerName: params.retailerName.trim().slice(0, 80) || 'Partner Retailer',
    affiliateNetwork: params.affiliateNetwork.trim().slice(0, 80),
    affiliateUrl: params.affiliateUrl.trim().slice(0, 1200),
    subIdParam: params.subIdParam.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
    rewardPoints: Math.max(0, Math.min(100_000, Math.round(Number(params.rewardPoints) || 0))),
    published: Boolean(params.published),
    featured: Boolean(params.featured),
  };

  try {
    if (params.id) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAuditLog({
        action: 'update_shop_product',
        targetType: 'product',
        targetId: productId,
        summary: `Updated product "${payload.name}" (published=${payload.published}, points=${payload.rewardPoints})`,
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAdminAuditLog({
        action: 'create_shop_product',
        targetType: 'product',
        targetId: productId,
        summary: `Added product "${payload.name}" (${payload.retailerName})`,
      });
    }
    return productId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteShopProductAdmin(productId: string, name: string): Promise<void> {
  const path = `${COLLECTIONS.SHOP_PRODUCTS}/${productId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.SHOP_PRODUCTS, productId));
    await recordAdminAuditLog({
      action: 'delete_shop_product',
      targetType: 'product',
      targetId: productId,
      summary: `Removed product "${name}"`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterShopProductsAdmin(): Promise<number> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const existing = await getDocs(query(collection(db, COLLECTIONS.SHOP_PRODUCTS), limit(1)));
  if (!existing.empty) return 0;

  let count = 0;
  for (let i = 0; i < STARTER_SHOP_PRODUCTS.length; i += 1) {
    const item = STARTER_SHOP_PRODUCTS[i];
    const id = `starter_prod_${i + 1}`;
    await setDoc(doc(db, COLLECTIONS.SHOP_PRODUCTS, id), {
      ...item,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    count += 1;
  }
  await recordAdminAuditLog({
    action: 'seed_starter_products',
    targetType: 'product',
    targetId: 'starter_catalog',
    summary: `Published ${count} curated starter affiliate products`,
  });
  return count;
}

/**
 * Logs an outbound affiliate click with a unique Sub-ID using runTransaction so
 * expectedPoints and product metadata always match the live published product doc.
 * Strictly NEVER awards confirmed or pending points on click!
 */
export async function recordAffiliateClick(
  userUid: string,
  product: ShopProduct,
): Promise<{ clickId: string; subId: string; trackedUrl: string }> {
  const subId = generateAffiliateSubId(userUid);
  const clickId = `clk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const productRef = doc(db, COLLECTIONS.SHOP_PRODUCTS, product.id);
  const clickRef = doc(db, COLLECTIONS.AFFILIATE_CLICKS, clickId);
  const path = `${COLLECTIONS.AFFILIATE_CLICKS}/${clickId}`;

  try {
    const result = await runTransaction(db, async (tx) => {
      const productSnap = await tx.get(productRef);
      if (!productSnap.exists()) {
        throw new Error('This product is no longer available.');
      }
      const liveProduct = {
        id: productSnap.id,
        ...(productSnap.data() as Omit<ShopProduct, 'id'>),
      };
      if (!liveProduct.published) {
        throw new Error('This product is not currently published.');
      }
      const trackedUrl = buildTrackedAffiliateUrl(
        liveProduct.affiliateUrl,
        liveProduct.subIdParam,
        subId,
      );
      const expectedPoints = assertValidPointAmount(liveProduct.rewardPoints, 'rewardPoints');

      tx.set(clickRef, {
        userUid,
        productId: liveProduct.id,
        productName: liveProduct.name.slice(0, 120),
        retailerName: liveProduct.retailerName.slice(0, 80),
        affiliateNetwork: (liveProduct.affiliateNetwork || '').slice(0, 80),
        subId,
        expectedPoints,
        orderReference: '',
        purchaseAmount: 0,
        status: 'clicked',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return { category: liveProduct.category, trackedUrl };
    });

    void trackAnalyticsEvent('shop_click', result.category);
    return { clickId, subId, trackedUrl: result.trackedUrl };
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.includes('permission') &&
      !error.message.includes('PERMISSION_DENIED') &&
      !error.message.includes('Missing or insufficient')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Atomically moves a clicked affiliate visit to `pending_verification` and
 * increments `pointWallets/{uid}.pendingPoints` by the click's server-locked
 * `expectedPoints` inside a single Firestore transaction (enforced by rules via getAfter).
 */
export async function submitAffiliateOrderClaim(
  clickId: string,
  orderReference: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const cleanRef = orderReference.trim().slice(0, 100);
  if (cleanRef.length < 3) {
    throw new Error('Please enter a valid retailer order reference (at least 3 characters).');
  }
  const clickRef = doc(db, COLLECTIONS.AFFILIATE_CLICKS, clickId);
  const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, user.uid);
  const path = `${COLLECTIONS.AFFILIATE_CLICKS}/${clickId}`;

  try {
    await runTransaction(db, async (tx) => {
      const [clickSnap, walletSnap] = await Promise.all([tx.get(clickRef), tx.get(walletRef)]);
      if (!clickSnap.exists()) {
        throw new Error('Affiliate click record was not found.');
      }
      const clickData = clickSnap.data() as Omit<AffiliateClickRecord, 'id'>;
      if (clickData.userUid !== user.uid) {
        throw new Error('You can only submit an order reference for your own visit.');
      }
      if (clickData.status !== 'clicked') {
        throw new Error('An order reference has already been submitted or reviewed for this visit.');
      }

      const now = serverTimestamp();
      const curWallet = normalizeWallet(
        user.uid,
        walletSnap.exists() ? (walletSnap.data() as PointWallet) : null,
      );
      const nextWallet = applyPendingAffiliateClaimToWallet(
        curWallet,
        clickData.expectedPoints,
        clickId,
      );

      tx.update(clickRef, {
        orderReference: cleanRef,
        status: 'pending_verification',
        updatedAt: now,
      });

      if (walletSnap.exists()) {
        tx.update(walletRef, {
          pendingPoints: nextWallet.pendingPoints,
          lastPendingClickId: clickId,
          updatedAt: now,
        });
      } else {
        tx.set(walletRef, {
          uid: user.uid,
          totalEarned: 0,
          pendingPoints: nextWallet.pendingPoints,
          approvedPoints: 0,
          redeemedPoints: 0,
          invitePoints: 0,
          redeemedVrTrials: 0,
          lastPendingClickId: clickId,
          updatedAt: now,
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.includes('permission') &&
      !error.message.includes('PERMISSION_DENIED') &&
      !error.message.includes('Missing or insufficient')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeMyAffiliateClicks(
  uid: string,
  onData: (clicks: AffiliateClickRecord[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.AFFILIATE_CLICKS;
  const q = query(
    collection(db, COLLECTIONS.AFFILIATE_CLICKS),
    where('userUid', '==', uid),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AffiliateClickRecord, 'id'>),
      }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function fetchAllAffiliateClicksAdmin(): Promise<AffiliateClickRecord[]> {
  const path = COLLECTIONS.AFFILIATE_CLICKS;
  try {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.AFFILIATE_CLICKS), orderBy('createdAt', 'desc'), limit(200)),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AffiliateClickRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Admin-only atomic verification of an affiliate purchase using runTransaction.
 * - Re-reads click, product, wallet, and idempotent ledger tx docs inside the transaction.
 * - Releases pendingPoints (when prior status was pending_verification).
 * - Credits approvedPoints & totalEarned exactly once.
 * - Prevents duplicate approvals and concurrent balance overwrites.
 */
export async function reviewAffiliatePurchaseAdmin(params: {
  click: AffiliateClickRecord;
  decision: 'verified' | 'rejected';
  purchaseAmount?: number;
  pointsToAward?: number;
  adminNote?: string;
}): Promise<void> {
  const clickId = params.click.id;
  const clickRef = doc(db, COLLECTIONS.AFFILIATE_CLICKS, clickId);
  const approvedTxRef = doc(db, COLLECTIONS.POINT_TRANSACTIONS, buildAffiliateApprovedTxId(clickId));
  const rejectedTxRef = doc(db, COLLECTIONS.POINT_TRANSACTIONS, buildAffiliateRejectedTxId(clickId));
  const amount = Math.max(0, Math.min(1_000_000, Number(params.purchaseAmount ?? 0) || 0));
  const note = (params.adminNote || '').trim().slice(0, 240);

  let awardedPoints = 0;
  let retailerName = params.click.retailerName;
  let subId = params.click.subId;

  try {
    await runTransaction(db, async (tx) => {
      const [clickSnap, approvedTxSnap, rejectedTxSnap] = await Promise.all([
        tx.get(clickRef),
        tx.get(approvedTxRef),
        tx.get(rejectedTxRef),
      ]);

      if (!clickSnap.exists()) {
        throw new Error('Affiliate click record was not found.');
      }
      const liveClick = {
        id: clickSnap.id,
        ...(clickSnap.data() as Omit<AffiliateClickRecord, 'id'>),
      };
      retailerName = liveClick.retailerName;
      subId = liveClick.subId;

      if (liveClick.status === 'verified' || approvedTxSnap.exists()) {
        throw new Error('This affiliate purchase was already verified and rewarded.');
      }
      if (liveClick.status === 'rejected' || rejectedTxSnap.exists()) {
        throw new Error('This affiliate purchase claim was already finalized as rejected.');
      }

      const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, liveClick.userUid);
      const walletSnap = await tx.get(walletRef);

      const rawAward =
        params.decision === 'verified'
          ? Math.round(params.pointsToAward ?? liveClick.expectedPoints)
          : 0;
      awardedPoints =
        params.decision === 'verified' ? assertValidPointAmount(rawAward, 'pointsToAward') : 0;

      const curWallet = normalizeWallet(
        liveClick.userUid,
        walletSnap.exists() ? (walletSnap.data() as PointWallet) : null,
      );
      const nextWallet = applyAffiliateDecisionToWallet(curWallet, {
        previousStatus: liveClick.status,
        expectedPoints: liveClick.expectedPoints,
        decision: params.decision,
        pointsToAward: awardedPoints,
      });

      const now = serverTimestamp();

      tx.update(clickRef, {
        status: params.decision,
        purchaseAmount: amount,
        expectedPoints: params.decision === 'verified' ? awardedPoints : liveClick.expectedPoints,
        adminNote: note,
        updatedAt: now,
      });

      const shouldTouchWallet =
        params.decision === 'verified' ||
        (params.decision === 'rejected' && liveClick.status === 'pending_verification' && walletSnap.exists());

      if (shouldTouchWallet) {
        if (walletSnap.exists()) {
          tx.update(walletRef, {
            totalEarned: nextWallet.totalEarned,
            pendingPoints: nextWallet.pendingPoints,
            approvedPoints: nextWallet.approvedPoints,
            redeemedPoints: nextWallet.redeemedPoints,
            invitePoints: nextWallet.invitePoints,
            redeemedVrTrials: nextWallet.redeemedVrTrials,
            updatedAt: now,
          });
        } else {
          tx.set(walletRef, {
            uid: liveClick.userUid,
            totalEarned: nextWallet.totalEarned,
            pendingPoints: nextWallet.pendingPoints,
            approvedPoints: nextWallet.approvedPoints,
            redeemedPoints: nextWallet.redeemedPoints,
            invitePoints: nextWallet.invitePoints,
            redeemedVrTrials: nextWallet.redeemedVrTrials,
            updatedAt: now,
          });
        }
      }

      if (params.decision === 'verified' && awardedPoints > 0) {
        tx.set(approvedTxRef, {
          userUid: liveClick.userUid,
          sourceType: 'affiliate_purchase',
          sourceId: liveClick.id,
          points: awardedPoints,
          invitePointsDelta: 0,
          status: 'approved',
          title: `Verified purchase: ${liveClick.productName}`.slice(0, 140),
          createdAt: now,
          updatedAt: now,
        });
      } else if (params.decision === 'rejected') {
        tx.set(rejectedTxRef, {
          userUid: liveClick.userUid,
          sourceType: 'affiliate_purchase',
          sourceId: liveClick.id,
          points: 0,
          invitePointsDelta: 0,
          status: 'rejected',
          title: `Rejected claim: ${liveClick.productName}`.slice(0, 140),
          createdAt: now,
          updatedAt: now,
        });
      }
    });

    if (params.decision === 'verified') {
      void trackAnalyticsEvent('purchase_verified', retailerName);
      if (awardedPoints > 0) {
        void trackAnalyticsEvent('reward_earned', 'affiliate_verified');
      }
    }
    await recordAdminAuditLog({
      action: params.decision === 'verified' ? 'verify_affiliate_purchase' : 'reject_affiliate_purchase',
      targetType: 'affiliate',
      targetId: clickId,
      summary:
        params.decision === 'verified'
          ? `Verified affiliate order ${subId} ($${amount.toFixed(2)}) and awarded ${awardedPoints} Zapp Points`
          : `Rejected affiliate claim ${subId}${note ? ` (${note})` : ''}`,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.includes('permission') &&
      !error.message.includes('PERMISSION_DENIED') &&
      !error.message.includes('Missing or insufficient')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.AFFILIATE_CLICKS}/${clickId}`);
  }
}

// ---------------------------------------------------------------------------
// Persisted Affiliate Postbacks, Uniqueness Locks & Tracking Logs (Admin)
// ---------------------------------------------------------------------------
export interface AffiliateWebhookStatus {
  postbackSecretConfigured: boolean;
  postbackSecretLengthOk: boolean;
  firestorePersistenceStatus: 'ready' | 'error' | 'unverified';
  lastPersistenceError: string;
  endpointPath: string;
  requiredHeaders: string[];
  optionalHeaders: string[];
  recentAffiliateErrors: Array<{ ts: number; path: string; status: number; message: string }>;
}

async function computeSharedAffiliateTxLockId(
  network: string,
  transactionId: string,
): Promise<string> {
  const input = `${network.trim().toLowerCase()}:${transactionId.trim()}`;
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `atx_${hex.slice(0, 32)}`;
}

export async function fetchAffiliateWebhookStatusAdmin(): Promise<AffiliateWebhookStatus | null> {
  const user = auth.currentUser;
  const statusUrl = resolveApiUrl('/api/admin/affiliate/status');
  if (!user || !statusUrl) return null;
  try {
    const token = await user.getIdToken();
    const res = await fetch(statusUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as AffiliateWebhookStatus;
  } catch {
    return null;
  }
}

export async function fetchAllAffiliatePostbacksAdmin(): Promise<AffiliatePostbackRecord[]> {
  const path = COLLECTIONS.AFFILIATE_POSTBACKS;
  try {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.AFFILIATE_POSTBACKS), orderBy('updatedAt', 'desc'), limit(200)),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AffiliatePostbackRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAffiliatePostbackLogsAdmin(): Promise<AffiliatePostbackLog[]> {
  const path = COLLECTIONS.AFFILIATE_POSTBACK_LOGS;
  try {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.AFFILIATE_POSTBACK_LOGS), orderBy('createdAt', 'desc'), limit(120)),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AffiliatePostbackLog, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Super Admin atomic review & settlement of a persisted affiliate postback.
 * Uses runTransaction + shared SHA-256 transaction lock ID matching the server
 * webhook so a transaction can never be rewarded twice from either path.
 */
export async function settleAffiliatePostbackAdmin(params: {
  postback: AffiliatePostbackRecord;
  decision: 'settled' | 'rejected_no_reward';
  adminNote?: string;
}): Promise<void> {
  const { postback, decision } = params;
  if (postback.isTest) {
    throw new Error('Test/sandbox postbacks can never award real Zapp Points.');
  }

  const txLockId = await computeSharedAffiliateTxLockId(postback.network, postback.transactionId);
  const postbackRef = doc(db, COLLECTIONS.AFFILIATE_POSTBACKS, postback.id);
  const txLockRef = doc(db, COLLECTIONS.AFFILIATE_TRANSACTIONS, txLockId);
  const logId = `alog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const logRef = doc(db, COLLECTIONS.AFFILIATE_POSTBACK_LOGS, logId);
  const note = (params.adminNote || '').trim().slice(0, 200);

  let awardedPoints = 0;

  try {
    await runTransaction(db, async (tx) => {
      const [pbSnap, lockSnap] = await Promise.all([tx.get(postbackRef), tx.get(txLockRef)]);
      if (!pbSnap.exists()) {
        throw new Error('Affiliate postback record was not found.');
      }
      const livePb = {
        id: pbSnap.id,
        ...(pbSnap.data() as Omit<AffiliatePostbackRecord, 'id'>),
      };
      if (livePb.isTest) {
        throw new Error('Test/sandbox postbacks cannot be settled for points.');
      }
      if (livePb.settlementStatus === 'settled' || livePb.settlementStatus === 'rejected_no_reward' || lockSnap.exists()) {
        throw new Error('This affiliate transaction has already been finalized.');
      }
      if (!livePb.clickId) {
        throw new Error('No matching affiliate click is linked to this postback.');
      }

      const clickRef = doc(db, COLLECTIONS.AFFILIATE_CLICKS, livePb.clickId);
      const approvedTxRef = doc(db, COLLECTIONS.POINT_TRANSACTIONS, buildAffiliateApprovedTxId(livePb.clickId));
      const rejectedTxRef = doc(db, COLLECTIONS.POINT_TRANSACTIONS, buildAffiliateRejectedTxId(livePb.clickId));
      const [clickSnap, approvedTxSnap, rejectedTxSnap] = await Promise.all([
        tx.get(clickRef),
        tx.get(approvedTxRef),
        tx.get(rejectedTxRef),
      ]);

      if (!clickSnap.exists()) {
        throw new Error('Linked affiliate click record was not found.');
      }
      const liveClick = {
        id: clickSnap.id,
        ...(clickSnap.data() as Omit<AffiliateClickRecord, 'id'>),
      };

      const productRef = doc(db, COLLECTIONS.SHOP_PRODUCTS, liveClick.productId);
      const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, liveClick.userUid);
      const [productSnap, walletSnap] = await Promise.all([tx.get(productRef), tx.get(walletRef)]);

      const eligibility = evaluateAffiliateSettlementEligibility({
        postback: {
          isTest: livePb.isTest,
          purchaseState: decision === 'settled' ? 'approved' : 'rejected',
          subId: livePb.subId,
          productId: livePb.productId,
          userUid: livePb.userUid,
          network: livePb.network,
          transactionId: livePb.transactionId,
        },
        click: {
          id: liveClick.id,
          userUid: liveClick.userUid,
          productId: liveClick.productId,
          subId: liveClick.subId,
          expectedPoints: liveClick.expectedPoints,
          status: liveClick.status,
        },
        product: productSnap.exists()
          ? {
              id: productSnap.id,
              published: Boolean(productSnap.data()?.published),
              rewardPoints: Number(productSnap.data()?.rewardPoints || 0),
            }
          : null,
        txLockExists: lockSnap.exists(),
        approvedTxExists: approvedTxSnap.exists(),
        rejectedTxExists: rejectedTxSnap.exists(),
      });

      if (!eligibility.eligible) {
        throw new Error(eligibility.reason);
      }

      awardedPoints = eligibility.awardPoints;
      const curWallet = normalizeWallet(
        liveClick.userUid,
        walletSnap.exists() ? (walletSnap.data() as PointWallet) : null,
      );
      const nextWallet = applyAffiliateDecisionToWallet(curWallet, {
        previousStatus: liveClick.status,
        expectedPoints: liveClick.expectedPoints,
        decision: decision === 'settled' ? 'verified' : 'rejected',
        pointsToAward: awardedPoints,
      });

      const now = serverTimestamp();

      tx.set(txLockRef, {
        txLockId,
        postbackId: livePb.id,
        transactionId: livePb.transactionId,
        network: livePb.network,
        clickId: liveClick.id,
        userUid: liveClick.userUid,
        outcome: decision,
        awardedPoints: decision === 'settled' ? awardedPoints : 0,
        createdAt: now,
      });

      tx.update(postbackRef, {
        settlementStatus: decision,
        awardedPoints: decision === 'settled' ? awardedPoints : 0,
        failureReason: decision === 'settled' ? '' : note || 'Rejected by Super Admin review',
        updatedAt: now,
      });

      tx.update(clickRef, {
        status: decision === 'settled' ? 'verified' : 'rejected',
        orderReference: livePb.orderReference || liveClick.orderReference,
        purchaseAmount: livePb.amount,
        expectedPoints: decision === 'settled' ? awardedPoints : liveClick.expectedPoints,
        adminNote: (note || `Admin ${decision === 'settled' ? 'settled' : 'rejected'} postback ${livePb.transactionId}`).slice(0, 240),
        updatedAt: now,
      });

      if (decision === 'settled' || (liveClick.status === 'pending_verification' && walletSnap.exists())) {
        if (walletSnap.exists()) {
          tx.update(walletRef, {
            totalEarned: nextWallet.totalEarned,
            pendingPoints: nextWallet.pendingPoints,
            approvedPoints: nextWallet.approvedPoints,
            redeemedPoints: nextWallet.redeemedPoints,
            invitePoints: nextWallet.invitePoints,
            redeemedVrTrials: nextWallet.redeemedVrTrials,
            updatedAt: now,
          });
        } else {
          tx.set(walletRef, {
            uid: liveClick.userUid,
            totalEarned: nextWallet.totalEarned,
            pendingPoints: nextWallet.pendingPoints,
            approvedPoints: nextWallet.approvedPoints,
            redeemedPoints: nextWallet.redeemedPoints,
            invitePoints: nextWallet.invitePoints,
            redeemedVrTrials: nextWallet.redeemedVrTrials,
            updatedAt: now,
          });
        }
      }

      if (decision === 'settled' && awardedPoints > 0) {
        tx.set(approvedTxRef, {
          userUid: liveClick.userUid,
          sourceType: 'affiliate_purchase',
          sourceId: liveClick.id,
          points: awardedPoints,
          invitePointsDelta: 0,
          status: 'approved',
          title: `Verified purchase: ${liveClick.productName}`.slice(0, 140),
          createdAt: now,
          updatedAt: now,
        });
      } else if (decision === 'rejected_no_reward') {
        tx.set(rejectedTxRef, {
          userUid: liveClick.userUid,
          sourceType: 'affiliate_purchase',
          sourceId: liveClick.id,
          points: 0,
          invitePointsDelta: 0,
          status: 'rejected',
          title: `Rejected purchase: ${liveClick.productName}`.slice(0, 140),
          createdAt: now,
          updatedAt: now,
        });
      }

      tx.set(logRef, {
        postbackId: livePb.id,
        transactionId: livePb.transactionId,
        network: livePb.network,
        subId: livePb.subId,
        level: decision === 'settled' ? 'info' : 'warn',
        event: decision === 'settled' ? 'admin_settled' : 'admin_rejected',
        message:
          decision === 'settled'
            ? `Admin settled postback ${livePb.transactionId} and awarded ${awardedPoints} pts.`
            : `Admin rejected postback ${livePb.transactionId}${note ? ` (${note})` : ''}.`.slice(0, 240),
        createdAt: now,
      });
    });

    await recordAdminAuditLog({
      action: decision === 'settled' ? 'settle_affiliate_postback' : 'reject_affiliate_postback',
      targetType: 'affiliate',
      targetId: postback.id,
      summary:
        decision === 'settled'
          ? `Settled postback ${postback.transactionId} (${postback.network}) for ${awardedPoints} pts`
          : `Rejected postback ${postback.transactionId} (${postback.network})`,
    });
    if (decision === 'settled') {
      void trackAnalyticsEvent('purchase_verified', postback.network || 'affiliate');
      if (awardedPoints > 0) {
        void trackAnalyticsEvent('reward_earned', 'affiliate_postback');
      }
    }
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.includes('permission') &&
      !error.message.includes('PERMISSION_DENIED') &&
      !error.message.includes('Missing or insufficient')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.AFFILIATE_POSTBACKS}/${postback.id}`);
  }
}
