import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  AffiliateClickRecord,
  PointWallet,
  ShopAvailability,
  ShopCategoryId,
  ShopProduct,
} from '../models/types';
import { recordAdminAuditLog } from './adminAuthService';
import { trackAnalyticsEvent } from './analyticsService';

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
 * Logs an outbound affiliate click with a unique Sub-ID.
 * Strictly NEVER awards confirmed points on click!
 */
export async function recordAffiliateClick(
  userUid: string,
  product: ShopProduct,
): Promise<{ clickId: string; subId: string; trackedUrl: string }> {
  const subId = generateAffiliateSubId(userUid);
  const trackedUrl = buildTrackedAffiliateUrl(product.affiliateUrl, product.subIdParam, subId);
  const clickId = `clk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `${COLLECTIONS.AFFILIATE_CLICKS}/${clickId}`;

  try {
    await setDoc(doc(db, COLLECTIONS.AFFILIATE_CLICKS, clickId), {
      userUid,
      productId: product.id,
      productName: product.name.slice(0, 120),
      retailerName: product.retailerName.slice(0, 80),
      affiliateNetwork: (product.affiliateNetwork || '').slice(0, 80),
      subId,
      expectedPoints: product.rewardPoints,
      orderReference: '',
      purchaseAmount: 0,
      status: 'clicked',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void trackAnalyticsEvent('shop_click', product.category);
    return { clickId, subId, trackedUrl };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitAffiliateOrderClaim(
  clickId: string,
  orderReference: string,
): Promise<void> {
  const cleanRef = orderReference.trim().slice(0, 100);
  if (cleanRef.length < 3) {
    throw new Error('Please enter a valid retailer order reference (at least 3 characters).');
  }
  const path = `${COLLECTIONS.AFFILIATE_CLICKS}/${clickId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.AFFILIATE_CLICKS, clickId), {
      orderReference: cleanRef,
      status: 'pending_verification',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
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
 * Admin-only verification of an affiliate purchase.
 * Prevents duplicate awards and atomically credits approved Zapp Points.
 */
export async function reviewAffiliatePurchaseAdmin(params: {
  click: AffiliateClickRecord;
  decision: 'verified' | 'rejected';
  purchaseAmount?: number;
  pointsToAward?: number;
  adminNote?: string;
}): Promise<void> {
  if (params.click.status === 'verified') {
    throw new Error('This affiliate purchase was already verified and rewarded.');
  }

  const now = serverTimestamp();
  const points =
    params.decision === 'verified'
      ? Math.max(0, Math.min(100_000, Math.round(params.pointsToAward ?? params.click.expectedPoints)))
      : 0;
  const amount = Math.max(0, Math.min(1_000_000, Number(params.purchaseAmount ?? 0) || 0));
  const note = (params.adminNote || '').trim().slice(0, 240);

  const batch = writeBatch(db);
  batch.update(doc(db, COLLECTIONS.AFFILIATE_CLICKS, params.click.id), {
    status: params.decision,
    purchaseAmount: amount,
    expectedPoints: points || params.click.expectedPoints,
    adminNote: note,
    updatedAt: now,
  });

  if (params.decision === 'verified' && points > 0) {
    const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, params.click.userUid);
    const walletSnap = await getDoc(walletRef);
    const cur: PointWallet = walletSnap.exists()
      ? (walletSnap.data() as PointWallet)
      : {
          uid: params.click.userUid,
          totalEarned: 0,
          pendingPoints: 0,
          approvedPoints: 0,
          redeemedPoints: 0,
          invitePoints: 0,
          redeemedVrTrials: 0,
        };

    batch.set(walletRef, {
      uid: params.click.userUid,
      totalEarned: cur.totalEarned + points,
      pendingPoints: cur.pendingPoints,
      approvedPoints: cur.approvedPoints + points,
      redeemedPoints: cur.redeemedPoints,
      invitePoints: cur.invitePoints,
      redeemedVrTrials: cur.redeemedVrTrials,
      updatedAt: now,
    });

    const txId = `tx_aff_${params.click.id}`;
    batch.set(doc(db, COLLECTIONS.POINT_TRANSACTIONS, txId), {
      userUid: params.click.userUid,
      sourceType: 'affiliate_purchase',
      sourceId: params.click.id,
      points,
      invitePointsDelta: 0,
      status: 'approved',
      title: `Verified purchase: ${params.click.productName}`.slice(0, 140),
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    if (params.decision === 'verified') {
      void trackAnalyticsEvent('purchase_verified', params.click.retailerName);
    }
    await recordAdminAuditLog({
      action: params.decision === 'verified' ? 'verify_affiliate_purchase' : 'reject_affiliate_purchase',
      targetType: 'affiliate',
      targetId: params.click.id,
      summary:
        params.decision === 'verified'
          ? `Verified affiliate order ${params.click.subId} ($${amount.toFixed(2)}) and awarded ${points} Zapp Points`
          : `Rejected affiliate claim ${params.click.subId}${note ? ` (${note})` : ''}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.AFFILIATE_CLICKS}/${params.click.id}`);
  }
}
