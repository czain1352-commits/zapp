import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Eye,
  EyeOff,
  Gift,
  Glasses,
  Lock,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AdminAuditLog,
  AffiliateClickRecord,
  AppUser,
  ReferralRecord,
  RewardCatalogItem,
  RewardCategoryId,
  RewardRedemption,
  ShopAvailability,
  ShopCategoryId,
  ShopProduct,
  VrHeadsetTierId,
  VrRealityConfig,
} from '../../models/types';
import {
  AdminVerifyResult,
  fetchAdminAuditLogs,
  fetchDelegatedAdmins,
  grantSuperAdminByUid,
  revokeSuperAdminByUid,
} from '../../services/adminAuthService';
import {
  AdminAnalyticsDataset,
  loadAdminAnalyticsDataset,
} from '../../services/analyticsService';
import {
  awardPromotionalPointsAdmin,
  deleteRewardCatalogItemAdmin,
  fetchAllRedemptionsAdmin,
  fetchAllRewardsAdmin,
  reviewRedemptionAdmin,
  saveRewardCatalogItemAdmin,
  seedStarterRewardsAdmin,
} from '../../services/pointsService';
import {
  fetchAllReferralsAdmin,
  reviewReferralAdmin,
} from '../../services/referralService';
import {
  deleteShopProductAdmin,
  fetchAllAffiliateClicksAdmin,
  reviewAffiliatePurchaseAdmin,
  saveShopProductAdmin,
  seedStarterShopProductsAdmin,
  SHOP_CATEGORIES,
  subscribeAllShopProductsAdmin,
} from '../../services/shopService';
import {
  saveVrRealityConfigAdmin,
  VR_TIER_SPECS,
} from '../../services/vrConfigService';
import { compressAvatarImage } from '../../core/utils';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel';

type AdminTab = 'analytics' | 'shopping' | 'rewards' | 'referrals' | 'vr_control' | 'security';

export const ZappAdminStudio: React.FC<{
  currentUser: AppUser;
  adminStatus: AdminVerifyResult;
  vrConfig: VrRealityConfig;
  onNotify?: (msg: string) => void;
}> = ({ adminStatus, vrConfig, onNotify }) => {
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [analyticsData, setAnalyticsData] = useState<AdminAnalyticsDataset | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  // Shopping Studio state
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [affiliateClicks, setAffiliateClicks] = useState<AffiliateClickRecord[]>([]);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pCategory, setPCategory] = useState<ShopCategoryId>('mobile_accessories');
  const [pPrice, setPPrice] = useState('49.99');
  const [pCurrency, setPCurrency] = useState('USD');
  const [pAvail, setPAvail] = useState<ShopAvailability>('in_stock');
  const [pDelivery, setPDelivery] = useState('Fulfilled and delivered by partner retailer');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pRetailer, setPRetailer] = useState('');
  const [pNetwork, setPNetwork] = useState('Amazon Associates');
  const [pAffiliateUrl, setPAffiliateUrl] = useState('');
  const [pSubIdParam, setPSubIdParam] = useState('ascsubtag');
  const [pPoints, setPPoints] = useState('50');
  const [pPublished, setPPublished] = useState(true);
  const [pFeatured, setPFeatured] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [verifyAmounts, setVerifyAmounts] = useState<Record<string, string>>({});

  // Rewards & Points state
  const [rewards, setRewards] = useState<RewardCatalogItem[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [rTitle, setRTitle] = useState('');
  const [rDesc, setRDesc] = useState('');
  const [rCategory, setRCategory] = useState<RewardCategoryId>('digital_feature');
  const [rCostPts, setRCostPts] = useState('150');
  const [rCostInv, setRCostInv] = useState('0');
  const [rRequiresVr, setRRequiresVr] = useState(false);
  const [rTerms, setRTerms] = useState('Subject to account verification.');
  const [promoUid, setPromoUid] = useState('');
  const [promoPts, setPromoPts] = useState('100');
  const [promoTitle, setPromoTitle] = useState('Community Milestone Bonus');

  // Referrals state
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);

  // VR Config draft state
  const [vrDraft, setVrDraft] = useState<Omit<VrRealityConfig, 'updatedByUid' | 'updatedAt'>>({
    enabled: vrConfig.enabled,
    showComingSoonPreview: vrConfig.showComingSoonPreview,
    freeAccessEnabled: vrConfig.freeAccessEnabled,
    trialDurationDays: vrConfig.trialDurationDays,
    invitePointsForTrial: vrConfig.invitePointsForTrial,
    zappPointsForTrial: vrConfig.zappPointsForTrial,
    enabledTiers: vrConfig.enabledTiers,
    availableEnvironments: vrConfig.availableEnvironments,
    packages: vrConfig.packages,
    paymentProviderReady: vrConfig.paymentProviderReady,
  });
  const [vrEnvInput, setVrEnvInput] = useState(vrConfig.availableEnvironments.join(', '));
  const [savingVr, setSavingVr] = useState(false);

  // Security & Audit state
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [delegatedAdmins, setDelegatedAdmins] = useState<
    Array<{ uid: string; role: string; grantedByUid: string }>
  >([]);
  const [newAdminUid, setNewAdminUid] = useState('');

  useEffect(() => {
    setVrDraft({
      enabled: vrConfig.enabled,
      showComingSoonPreview: vrConfig.showComingSoonPreview,
      freeAccessEnabled: vrConfig.freeAccessEnabled,
      trialDurationDays: vrConfig.trialDurationDays,
      invitePointsForTrial: vrConfig.invitePointsForTrial,
      zappPointsForTrial: vrConfig.zappPointsForTrial,
      enabledTiers: vrConfig.enabledTiers,
      availableEnvironments: vrConfig.availableEnvironments,
      packages: vrConfig.packages,
      paymentProviderReady: vrConfig.paymentProviderReady,
    });
    setVrEnvInput(vrConfig.availableEnvironments.join(', '));
  }, [vrConfig]);

  const refreshAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const data = await loadAdminAnalyticsDataset();
      setAnalyticsData(data);
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  const refreshAdminLists = useCallback(async () => {
    const [clicks, rews, reds, refs, logs, admins] = await Promise.all([
      fetchAllAffiliateClicksAdmin().catch(() => []),
      fetchAllRewardsAdmin().catch(() => []),
      fetchAllRedemptionsAdmin().catch(() => []),
      fetchAllReferralsAdmin().catch(() => []),
      fetchAdminAuditLogs(60).catch(() => []),
      fetchDelegatedAdmins().catch(() => []),
    ]);
    setAffiliateClicks(clicks);
    setRewards(rews);
    setRedemptions(reds);
    setReferrals(refs);
    setAuditLogs(logs);
    setDelegatedAdmins(admins);
  }, []);

  useEffect(() => {
    if (!adminStatus.isAdmin) return;
    void refreshAnalytics();
    void refreshAdminLists();
    const unsubProducts = subscribeAllShopProductsAdmin(setProducts);
    return () => unsubProducts();
  }, [adminStatus.isAdmin, refreshAnalytics, refreshAdminLists]);

  // Strict client-side guard (primary security lives in Firestore Rules + Express API)
  if (!adminStatus.isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-12 zapp-card rounded-2xl p-8 text-center space-y-3">
        <Lock className="w-8 h-8 mx-auto text-[var(--zapp-muted)]" />
        <h2 className="text-lg font-bold">Authorized Super Admin Access Only</h2>
        <p className="text-xs text-[var(--zapp-muted)]">
          This administrative workspace is restricted to verified Zapp Super Administrators.
        </p>
      </div>
    );
  }

  const resetProductForm = () => {
    setEditingProductId(null);
    setPName('');
    setPDesc('');
    setPCategory('mobile_accessories');
    setPPrice('49.99');
    setPCurrency('USD');
    setPAvail('in_stock');
    setPDelivery('Fulfilled and delivered by partner retailer');
    setPImageUrl('');
    setPRetailer('');
    setPNetwork('Amazon Associates');
    setPAffiliateUrl('');
    setPSubIdParam('ascsubtag');
    setPPoints('50');
    setPPublished(true);
    setPFeatured(false);
  };

  const handleEditProduct = (p: ShopProduct) => {
    setEditingProductId(p.id);
    setPName(p.name);
    setPDesc(p.description);
    setPCategory(p.category);
    setPPrice(String(p.price));
    setPCurrency(p.currency);
    setPAvail(p.availability);
    setPDelivery(p.deliveryInfo);
    setPImageUrl(p.imageUrl);
    setPRetailer(p.retailerName);
    setPNetwork(p.affiliateNetwork);
    setPAffiliateUrl(p.affiliateUrl);
    setPSubIdParam(p.subIdParam);
    setPPoints(String(p.rewardPoints));
    setPPublished(p.published);
    setPFeatured(p.featured);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      await saveShopProductAdmin({
        id: editingProductId || undefined,
        name: pName,
        description: pDesc,
        category: pCategory,
        price: Number(pPrice),
        currency: pCurrency,
        availability: pAvail,
        deliveryInfo: pDelivery,
        imageUrl: pImageUrl,
        retailerName: pRetailer,
        affiliateNetwork: pNetwork,
        affiliateUrl: pAffiliateUrl,
        subIdParam: pSubIdParam,
        rewardPoints: Number(pPoints),
        published: pPublished,
        featured: pFeatured,
      });
      onNotify?.(editingProductId ? 'Product updated.' : 'Product added to Shopping Store.');
      resetProductForm();
      void refreshAdminLists();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleUploadProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAvatarImage(file);
      setPImageUrl(dataUrl);
    } catch {
      onNotify?.('Could not process uploaded image.');
    }
  };

  const handleSaveVrConfig = async () => {
    setSavingVr(true);
    try {
      const cleanEnvs = vrEnvInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
      await saveVrRealityConfigAdmin({
        ...vrDraft,
        availableEnvironments: cleanEnvs.length > 0 ? cleanEnvs : ['Forest', 'Beach', 'Mountains', 'Modern Room'],
      });
      onNotify?.('VR Reality Call configuration saved.');
      void refreshAdminLists();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to save VR configuration.');
    } finally {
      setSavingVr(false);
    }
  };

  const toggleTier = (tierId: VrHeadsetTierId) => {
    setVrDraft((prev) => {
      const has = prev.enabledTiers.includes(tierId);
      const next = has ? prev.enabledTiers.filter((t) => t !== tierId) : [...prev.enabledTiers, tierId];
      return { ...prev, enabledTiers: next.length > 0 ? next : ['vr_lite'] };
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10 space-y-6 zapp-enter">
      {/* Admin Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--zapp-border)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 zapp-icon-accent" />
            <h1 className="text-2xl font-bold tracking-tight font-display">
              Zapp Super Admin Studio
            </h1>
          </div>
          <p className="text-xs text-[var(--zapp-muted)] mt-1">
            Verified via {adminStatus.verifiedBy} · {adminStatus.email} · UID{' '}
            <span className="font-mono">{adminStatus.uid}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
          {(
            [
              { id: 'analytics', label: 'Analytics', icon: BarChart3 },
              { id: 'shopping', label: 'Shopping Studio', icon: ShoppingBag },
              { id: 'rewards', label: 'Points & Rewards', icon: Gift },
              { id: 'referrals', label: 'Referrals', icon: UserPlus },
              { id: 'vr_control', label: 'VR Control', icon: Glasses },
              { id: 'security', label: 'Audit & Admin', icon: ShieldCheck },
            ] as Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'zapp-btn-primary'
                    : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: ANALYTICS STUDIO */}
      {tab === 'analytics' && (
        <AdminAnalyticsPanel
          dataset={analyticsData}
          loading={analyticsLoading}
          onRefresh={() => void refreshAnalytics()}
          onNotify={onNotify}
        />
      )}

      {/* TAB 2: ADMIN SHOPPING STUDIO */}
      {tab === 'shopping' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Admin Shopping Studio</h2>
              <p className="text-xs text-[var(--zapp-muted)]">
                Manage partner affiliate listings, Sub-ID tracking, and purchase verification.
              </p>
            </div>
            {products.length === 0 && (
              <button
                type="button"
                onClick={() =>
                  void seedStarterShopProductsAdmin()
                    .then((n) => onNotify?.(`Published ${n} curated starter products.`))
                    .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Seed failed.'))
                }
                className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Seed 4 Starter Products</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Add/Edit Product Form */}
            <form onSubmit={(e) => void handleSaveProduct(e)} className="lg:col-span-2 zapp-card rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  {editingProductId ? 'Edit Product' : 'Add Affiliate Product'}
                </h3>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    className="text-xs text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] inline-flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Cancel
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                placeholder="Product name"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
              />
              <textarea
                rows={2}
                placeholder="Concise product description"
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                className="zapp-input w-full p-3 rounded-xl text-xs resize-none"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value as ShopCategoryId)}
                  className="zapp-input h-10 px-2.5 rounded-xl text-xs"
                >
                  {SHOP_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  value={pAvail}
                  onChange={(e) => setPAvail(e.target.value as ShopAvailability)}
                  className="zapp-input h-10 px-2.5 rounded-xl text-xs"
                >
                  <option value="in_stock">In Stock</option>
                  <option value="limited">Limited Stock</option>
                  <option value="out_of_stock">Out of Stock</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="Price"
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
                <input
                  type="text"
                  maxLength={8}
                  placeholder="USD"
                  value={pCurrency}
                  onChange={(e) => setPCurrency(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Zapp Pts"
                  value={pPoints}
                  onChange={(e) => setPPoints(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Retailer (e.g. Amazon)"
                  value={pRetailer}
                  onChange={(e) => setPRetailer(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
                <input
                  type="text"
                  placeholder="Affiliate Network"
                  value={pNetwork}
                  onChange={(e) => setPNetwork(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
              </div>

              <input
                type="url"
                required
                placeholder="Affiliate URL (https://...)"
                value={pAffiliateUrl}
                onChange={(e) => setPAffiliateUrl(e.target.value)}
                className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Sub-ID param (e.g. ascsubtag)"
                  value={pSubIdParam}
                  onChange={(e) => setPSubIdParam(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
                <input
                  type="text"
                  placeholder="Delivery info"
                  value={pDelivery}
                  onChange={(e) => setPDelivery(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Image URL or upload"
                  value={pImageUrl}
                  onChange={(e) => setPImageUrl(e.target.value)}
                  className="zapp-input flex-1 h-10 px-3 rounded-xl text-xs"
                />
                <label className="zapp-btn-secondary h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center cursor-pointer whitespace-nowrap">
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleUploadProductImage(e)}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex items-center gap-5 text-xs pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pPublished}
                    onChange={(e) => setPPublished(e.target.checked)}
                  />
                  <span>Published</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pFeatured}
                    onChange={(e) => setPFeatured(e.target.checked)}
                  />
                  <span>Featured</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingProduct}
                className="zapp-btn-primary w-full h-10 rounded-xl text-xs font-semibold disabled:opacity-50"
              >
                {savingProduct ? 'Saving...' : editingProductId ? 'Update Product' : 'Publish Product'}
              </button>
            </form>

            {/* Product List + Affiliate Verification */}
            <div className="lg:col-span-3 space-y-6">
              <div className="zapp-card rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--zapp-border)] flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Catalog ({products.length})</h3>
                </div>
                <div className="divide-y divide-[var(--zapp-border)] max-h-80 overflow-y-auto">
                  {products.length === 0 ? (
                    <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">
                      No products added yet.
                    </p>
                  ) : (
                    products.map((p) => (
                      <div key={p.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{p.name}</p>
                          <p className="text-xs text-[var(--zapp-muted)] tabular-nums">
                            {p.currency} {p.price.toFixed(2)} · +{p.rewardPoints} pts · {p.retailerName} ·{' '}
                            {p.published ? 'Published' : 'Hidden'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditProduct(p)}
                            className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-xs"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void saveShopProductAdmin({ ...p, published: !p.published })
                                .then(() => onNotify?.(p.published ? 'Product hidden.' : 'Product published.'))
                            }
                            aria-label={p.published ? 'Hide product' : 'Publish product'}
                            className="zapp-btn-secondary h-8 w-8 rounded-lg inline-flex items-center justify-center"
                          >
                            {p.published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void deleteShopProductAdmin(p.id, p.name).then(() =>
                                onNotify?.('Product removed.'),
                              )
                            }
                            aria-label="Delete product"
                            className="zapp-btn-secondary h-8 w-8 rounded-lg inline-flex items-center justify-center text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Affiliate Performance & Purchase Verification Queue */}
              <div className="zapp-card rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--zapp-border)] flex items-center justify-between">
                  <h3 className="text-sm font-semibold">
                    Affiliate Clicks &amp; Purchase Verification ({affiliateClicks.length})
                  </h3>
                </div>
                <div className="divide-y divide-[var(--zapp-border)] max-h-96 overflow-y-auto">
                  {affiliateClicks.length === 0 ? (
                    <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">
                      No affiliate clicks recorded yet.
                    </p>
                  ) : (
                    affiliateClicks.map((click) => (
                      <div key={click.id} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{click.productName}</p>
                            <p className="text-[11px] text-[var(--zapp-muted)] font-mono truncate">
                              Sub-ID: {click.subId} · User: {click.userUid.slice(0, 10)}
                            </p>
                            {click.orderReference && (
                              <p className="text-[11px] text-[var(--zapp-muted)]">
                                Order Ref: <span className="font-mono">{click.orderReference}</span>
                              </p>
                            )}
                          </div>
                          <span className="text-[11px] font-semibold capitalize shrink-0">
                            {click.status.replace('_', ' ')}
                          </span>
                        </div>

                        {click.status !== 'verified' && click.status !== 'rejected' && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="Order $ amount"
                              value={verifyAmounts[click.id] || ''}
                              onChange={(e) =>
                                setVerifyAmounts((prev) => ({ ...prev, [click.id]: e.target.value }))
                              }
                              className="zapp-input h-8 px-2.5 rounded-lg text-xs w-32"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void reviewAffiliatePurchaseAdmin({
                                  click,
                                  decision: 'verified',
                                  purchaseAmount: Number(verifyAmounts[click.id] || 0),
                                })
                                  .then(() => {
                                    onNotify?.('Purchase verified & Zapp Points awarded.');
                                    void refreshAdminLists();
                                  })
                                  .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Failed.'))
                              }
                              className="zapp-btn-primary h-8 px-3 rounded-lg text-xs font-semibold"
                            >
                              Verify &amp; Award {click.expectedPoints} pts
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void reviewAffiliatePurchaseAdmin({
                                  click,
                                  decision: 'rejected',
                                  adminNote: 'Not confirmed in affiliate report',
                                }).then(() => {
                                  onNotify?.('Claim rejected.');
                                  void refreshAdminLists();
                                })
                              }
                              className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: POINTS & REWARDS MANAGER */}
      {tab === 'rewards' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Zapp Points &amp; Rewards Manager</h2>
              <p className="text-xs text-[var(--zapp-muted)]">
                Control reward eligibility, approve redemptions, and issue verified promotional points.
              </p>
            </div>
            {rewards.length === 0 && (
              <button
                type="button"
                onClick={() =>
                  void seedStarterRewardsAdmin().then((n) => {
                    onNotify?.(`Created ${n} starter rewards.`);
                    void refreshAdminLists();
                  })
                }
                className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold"
              >
                Seed Starter Rewards
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Create Reward */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveRewardCatalogItemAdmin({
                  title: rTitle,
                  description: rDesc,
                  category: rCategory,
                  costPoints: Number(rCostPts),
                  costInvitePoints: Number(rCostInv),
                  requiresVrEnabled: rRequiresVr,
                  active: true,
                  terms: rTerms,
                }).then(() => {
                  setRTitle('');
                  setRDesc('');
                  onNotify?.('Reward added.');
                  void refreshAdminLists();
                });
              }}
              className="zapp-card rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold">Add Redeemable Reward</h3>
              <input
                type="text"
                required
                placeholder="Reward title"
                value={rTitle}
                onChange={(e) => setRTitle(e.target.value)}
                className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
              />
              <textarea
                rows={2}
                placeholder="Reward description"
                value={rDesc}
                onChange={(e) => setRDesc(e.target.value)}
                className="zapp-input w-full p-3 rounded-xl text-xs resize-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={rCategory}
                  onChange={(e) => setRCategory(e.target.value as RewardCategoryId)}
                  className="zapp-input h-10 px-2 rounded-xl text-xs"
                >
                  <option value="vr_trial">VR Trial</option>
                  <option value="vr_access">VR Access</option>
                  <option value="premium_theme">Premium Theme</option>
                  <option value="digital_feature">Digital Feature</option>
                  <option value="gaming_reward">Gaming Reward</option>
                  <option value="zapp_benefit">Zapp Benefit</option>
                </select>
                <input
                  type="number"
                  min="0"
                  placeholder="Zapp Pts"
                  value={rCostPts}
                  onChange={(e) => setRCostPts(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Invite Pts"
                  value={rCostInv}
                  onChange={(e) => setRCostInv(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
              </div>
              <input
                type="text"
                placeholder="Transparent terms"
                value={rTerms}
                onChange={(e) => setRTerms(e.target.value)}
                className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
              />
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={rRequiresVr}
                  onChange={(e) => setRRequiresVr(e.target.checked)}
                />
                <span>Requires VR Reality Call to be enabled</span>
              </label>
              <button type="submit" className="zapp-btn-primary w-full h-10 rounded-xl text-xs font-semibold">
                Save Reward
              </button>
            </form>

            {/* Award Promotional Points */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void awardPromotionalPointsAdmin({
                  targetUid: promoUid,
                  points: Number(promoPts),
                  title: promoTitle,
                })
                  .then(() => {
                    setPromoUid('');
                    onNotify?.('Promotional points awarded.');
                    void refreshAdminLists();
                  })
                  .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Failed.'));
              }}
              className="zapp-card rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold">Award Promotional Zapp Points</h3>
              <p className="text-xs text-[var(--zapp-muted)]">
                Directly credit approved points to a verified user UID (recorded in immutable audit log).
              </p>
              <input
                type="text"
                required
                placeholder="Target Firebase User UID"
                value={promoUid}
                onChange={(e) => setPromoUid(e.target.value)}
                className="zapp-input w-full h-10 px-3 rounded-xl text-xs font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="Points"
                  value={promoPts}
                  onChange={(e) => setPromoPts(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Reason / Campaign title"
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  className="zapp-input h-10 px-3 rounded-xl text-xs"
                />
              </div>
              <button type="submit" className="zapp-btn-primary w-full h-10 rounded-xl text-xs font-semibold">
                Credit Points
              </button>
            </form>
          </div>

          {/* Pending Redemptions */}
          <div className="zapp-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--zapp-border)]">
              <h3 className="text-sm font-semibold">Redemption Requests ({redemptions.length})</h3>
            </div>
            <div className="divide-y divide-[var(--zapp-border)]">
              {redemptions.length === 0 ? (
                <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">No redemptions yet.</p>
              ) : (
                redemptions.map((red) => (
                  <div key={red.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{red.rewardTitle}</p>
                      <p className="text-xs text-[var(--zapp-muted)] font-mono">
                        User {red.userUid.slice(0, 12)} · {red.costPoints} pts / {red.costInvitePoints} invite pts · {red.status}
                      </p>
                    </div>
                    {red.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void reviewRedemptionAdmin({ redemption: red, decision: 'fulfilled' })
                              .then(() => {
                                onNotify?.('Redemption fulfilled & wallet updated.');
                                void refreshAdminLists();
                              })
                              .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Failed.'))
                          }
                          className="zapp-btn-primary h-8 px-3 rounded-lg text-xs font-semibold"
                        >
                          Approve &amp; Deduct
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void reviewRedemptionAdmin({
                              redemption: red,
                              decision: 'rejected',
                              adminNote: 'Ineligible or cancelled',
                            }).then(() => {
                              onNotify?.('Redemption rejected.');
                              void refreshAdminLists();
                            })
                          }
                          className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Existing Reward Catalog */}
          {rewards.length > 0 && (
            <div className="zapp-card rounded-2xl divide-y divide-[var(--zapp-border)] overflow-hidden">
              {rewards.map((rew) => (
                <div key={rew.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{rew.title}</p>
                    <p className="text-xs text-[var(--zapp-muted)]">
                      {rew.costPoints} pts · {rew.costInvitePoints} invite pts · {rew.active ? 'Active' : 'Hidden'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteRewardCatalogItemAdmin(rew.id, rew.title).then(() => {
                        onNotify?.('Reward deleted.');
                        void refreshAdminLists();
                      })
                    }
                    className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-xs text-rose-500"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: REFERRAL ANTI-FRAUD REVIEW */}
      {tab === 'referrals' && (
        <div className="zapp-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--zapp-border)]">
            <h2 className="text-base font-semibold">Invite &amp; Earn Referral Verification ({referrals.length})</h2>
            <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
              1 verified genuine registration awards 1 Invite Point (redeemable for 1 eligible VR Trial).
            </p>
          </div>
          <div className="divide-y divide-[var(--zapp-border)]">
            {referrals.length === 0 ? (
              <p className="p-8 text-xs text-[var(--zapp-muted)] text-center">
                No referral registrations submitted yet.
              </p>
            ) : (
              referrals.map((ref) => (
                <div key={ref.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold">
                      {ref.inviteeName} <span className="text-xs font-mono text-[var(--zapp-muted)]">({ref.code})</span>
                    </p>
                    <p className="text-xs text-[var(--zapp-muted)] font-mono">
                      Inviter: {ref.inviterUid.slice(0, 12)} → Invitee: {ref.inviteeUid.slice(0, 12)} · Status: {ref.status}
                    </p>
                  </div>
                  {!ref.invitePointAwarded && ref.status !== 'rejected' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void reviewReferralAdmin({ referral: ref, decision: 'verified' })
                            .then(() => {
                              onNotify?.('Referral verified (+1 Invite Point awarded).');
                              void refreshAdminLists();
                            })
                            .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Failed.'))
                        }
                        className="zapp-btn-primary h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Verify (+1 Pt)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void reviewReferralAdmin({
                            referral: ref,
                            decision: 'flagged',
                            fraudFlag: 'manual_review_flag',
                          }).then(() => {
                            onNotify?.('Referral flagged.');
                            void refreshAdminLists();
                          })
                        }
                        className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs"
                      >
                        Flag
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void reviewReferralAdmin({ referral: ref, decision: 'rejected' }).then(() => {
                            onNotify?.('Referral rejected.');
                            void refreshAdminLists();
                          })
                        }
                        className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs text-rose-500"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 5: VR REALITY CALL ACCESS CONTROL (LOCKED & HIDDEN BY DEFAULT) */}
      {tab === 'vr_control' && (
        <div className="space-y-6">
          <div className="zapp-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Zapp VR Reality Call — Feature Governance</h2>
                <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                  Locked and hidden from ordinary users by default. Enable Coming Soon preview or live access only when ready.
                </p>
              </div>
              <button
                type="button"
                disabled={savingVr}
                onClick={() => void handleSaveVrConfig()}
                className="zapp-btn-primary h-10 px-5 rounded-xl text-xs font-semibold disabled:opacity-50"
              >
                {savingVr ? 'Saving...' : 'Save VR Controls'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  label: 'Enable VR Reality Call (Live Access)',
                  desc: 'Keep OFF until live headset calling & server validation are ready.',
                  checked: vrDraft.enabled,
                  onChange: (v: boolean) => setVrDraft((p) => ({ ...p, enabled: v })),
                },
                {
                  label: 'Show "Coming Soon" Preview to Users',
                  desc: 'When OFF, ordinary users see zero VR tabs or menus anywhere in Zapp.',
                  checked: vrDraft.showComingSoonPreview,
                  onChange: (v: boolean) => setVrDraft((p) => ({ ...p, showComingSoonPreview: v })),
                },
                {
                  label: 'Free Access Override',
                  desc: 'Allow eligible accounts to test VR without paid package when enabled.',
                  checked: vrDraft.freeAccessEnabled,
                  onChange: (v: boolean) => setVrDraft((p) => ({ ...p, freeAccessEnabled: v })),
                },
                {
                  label: 'Payment Integration Ready',
                  desc: 'Paid packages remain non-purchasable until a verified payment provider is live.',
                  checked: vrDraft.paymentProviderReady,
                  onChange: (v: boolean) => setVrDraft((p) => ({ ...p, paymentProviderReady: v })),
                },
              ].map((toggle) => (
                <label
                  key={toggle.label}
                  className="p-4 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold">{toggle.label}</p>
                    <p className="text-xs text-[var(--zapp-muted)] mt-0.5">{toggle.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(e) => toggle.onChange(e.target.checked)}
                    className="mt-1 h-4 w-4"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium">Trial Duration (days)</label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={vrDraft.trialDurationDays}
                  onChange={(e) =>
                    setVrDraft((p) => ({ ...p, trialDurationDays: Number(e.target.value) || 7 }))
                  }
                  className="zapp-input w-full h-10 px-3 rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Invite Points per Trial</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={vrDraft.invitePointsForTrial}
                  onChange={(e) =>
                    setVrDraft((p) => ({ ...p, invitePointsForTrial: Number(e.target.value) || 1 }))
                  }
                  className="zapp-input w-full h-10 px-3 rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Zapp Points per Trial</label>
                <input
                  type="number"
                  min="0"
                  max="100000"
                  value={vrDraft.zappPointsForTrial}
                  onChange={(e) =>
                    setVrDraft((p) => ({ ...p, zappPointsForTrial: Number(e.target.value) || 0 }))
                  }
                  className="zapp-input w-full h-10 px-3 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">Supported Headset Tiers</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {VR_TIER_SPECS.map((tier) => {
                  const selected = vrDraft.enabledTiers.includes(tier.id);
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => toggleTier(tier.id)}
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                          : 'border-[var(--zapp-border)] opacity-60'
                      }`}
                    >
                      <p className="text-sm font-bold">{tier.name}</p>
                      <p className="text-[11px] text-[var(--zapp-muted)] mt-0.5">{tier.hardwareClass}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Available Environments (comma-separated)</label>
              <input
                type="text"
                value={vrEnvInput}
                onChange={(e) => setVrEnvInput(e.target.value)}
                className="zapp-input w-full h-10 px-3 rounded-xl text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: SUPER ADMIN SECURITY & AUDIT LOG */}
      {tab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="zapp-card rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold">Delegated Super Admin UIDs</h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              Owner account ({adminStatus.email}) is bootstrapped via verified Firebase Auth email
              and enforced in Firestore Security Rules &amp; server RS256 token verification.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Firebase User UID to grant Super Admin"
                value={newAdminUid}
                onChange={(e) => setNewAdminUid(e.target.value)}
                className="zapp-input flex-1 h-10 px-3 rounded-xl text-xs font-mono"
              />
              <button
                type="button"
                onClick={() =>
                  void grantSuperAdminByUid(newAdminUid)
                    .then(() => {
                      setNewAdminUid('');
                      onNotify?.('Super Admin UID added.');
                      void refreshAdminLists();
                    })
                    .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Failed.'))
                }
                className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold"
              >
                Grant
              </button>
            </div>
            <div className="divide-y divide-[var(--zapp-border)] border border-[var(--zapp-border)] rounded-xl overflow-hidden">
              {delegatedAdmins.length === 0 ? (
                <p className="p-3.5 text-xs text-[var(--zapp-muted)]">
                  No additional delegated admin UIDs configured.
                </p>
              ) : (
                delegatedAdmins.map((a) => (
                  <div key={a.uid} className="p-3 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono truncate">{a.uid}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void revokeSuperAdminByUid(a.uid).then(() => {
                          onNotify?.('Admin UID revoked.');
                          void refreshAdminLists();
                        })
                      }
                      className="text-rose-500 font-semibold"
                    >
                      Revoke
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="zapp-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--zapp-border)]">
              <h3 className="text-sm font-semibold">Immutable Admin Audit Log ({auditLogs.length})</h3>
            </div>
            <div className="divide-y divide-[var(--zapp-border)] max-h-96 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">
                  No admin actions recorded yet.
                </p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 space-y-0.5">
                    <p className="text-xs font-semibold">{log.action}</p>
                    <p className="text-xs text-[var(--zapp-muted)]">{log.summary}</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] font-mono">
                      {log.adminEmail || log.adminUid} ·{' '}
                      {log.createdAt?.toMillis?.()
                        ? new Date(log.createdAt.toMillis()).toLocaleString()
                        : 'Now'}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
