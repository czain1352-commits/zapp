import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  ExternalLink,
  Gift,
  Glasses,
  Info,
  Lock,
  Share2,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
} from 'lucide-react';
import {
  AuroraHeroBanner,
  GlassSurface,
  NeonPillButton,
  SearchPillInput,
  SegmentedPillTabs,
  SheetModalFrame,
} from '../../components/ui';
import {
  AffiliateClickRecord,
  AppUser,
  PointTransaction,
  PointWallet,
  ReferralRecord,
  RewardCatalogItem,
  RewardRedemption,
  ShopCategoryId,
  ShopProduct,
  VrRealityConfig,
  VrUserAccess,
} from '../../models/types';
import {
  EMPTY_POINT_WALLET,
  evaluateRedemptionEligibility,
  requestRewardRedemption,
  subscribeActiveRewardCatalog,
  subscribeMyPointTransactions,
  subscribeMyRewardRedemptions,
  subscribePointWallet,
} from '../../services/pointsService';
import {
  buildReferralShareUrl,
  ensureUserReferralCode,
  subscribeMyReferrals,
} from '../../services/referralService';
import {
  recordAffiliateClick,
  SHOP_CATEGORIES,
  submitAffiliateOrderClaim,
  subscribeMyAffiliateClicks,
  subscribePublishedShopProducts,
} from '../../services/shopService';
import {
  EMPTY_VR_USER_ACCESS,
  subscribeMyVrAccess,
  VR_TIER_SPECS,
} from '../../services/vrConfigService';
import { computeDisplayedPendingPoints } from '../../services/walletLedger';

type HubTab = 'store' | 'rewards' | 'invite' | 'vr_preview';

function formatMoney(price: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(price);
  } catch {
    return `${currency || 'USD'} ${price.toFixed(2)}`;
  }
}

function formatAvailabilityLabel(avail: ShopProduct['availability']): string {
  if (avail === 'in_stock') return 'In Stock';
  if (avail === 'limited') return 'Limited Stock';
  return 'Currently Unavailable';
}

function formatDateShort(ts?: { toMillis?: () => number }): string {
  const ms = ts?.toMillis?.();
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const ZappStoreRewardsHub: React.FC<{
  currentUser: AppUser;
  vrConfig: VrRealityConfig;
  isSuperAdmin: boolean;
  onOpenAdminStudio?: () => void;
  onNotify?: (msg: string) => void;
}> = ({ currentUser, vrConfig, isSuperAdmin, onOpenAdminStudio, onNotify }) => {
  const showVrTab = vrConfig.showComingSoonPreview || vrConfig.enabled;
  const [activeTab, setActiveTab] = useState<HubTab>('store');

  // Shopping Store state
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<'all' | ShopCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [myClicks, setMyClicks] = useState<AffiliateClickRecord[]>([]);
  const [checkoutModal, setCheckoutModal] = useState<{
    product: ShopProduct;
    clickId: string;
    subId: string;
    trackedUrl: string;
  } | null>(null);
  const [buyingProductId, setBuyingProductId] = useState<string | null>(null);
  const [claimingClickId, setClaimingClickId] = useState<string | null>(null);
  const [orderRefInput, setOrderRefInput] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);

  // Points & Rewards state
  const [wallet, setWallet] = useState<PointWallet>(() => EMPTY_POINT_WALLET(currentUser.uid));
  const [transactions, setTransactions] = useState<PointTransaction[]>([]);
  const [rewards, setRewards] = useState<RewardCatalogItem[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  // Invite & Earn state
  const [referralCode, setReferralCode] = useState('');
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);

  // VR Access state (only active when VR tab is shown)
  const [vrAccess, setVrAccess] = useState<VrUserAccess>(() => EMPTY_VR_USER_ACCESS(currentUser.uid));

  useEffect(() => {
    if (!showVrTab && activeTab === 'vr_preview') {
      setActiveTab('store');
    }
  }, [showVrTab, activeTab]);

  useEffect(() => {
    const unsubs = [
      subscribePublishedShopProducts(setProducts),
      subscribeMyAffiliateClicks(currentUser.uid, setMyClicks),
      subscribePointWallet(currentUser.uid, setWallet),
      subscribeMyPointTransactions(currentUser.uid, setTransactions),
      subscribeActiveRewardCatalog(setRewards),
      subscribeMyRewardRedemptions(currentUser.uid, setRedemptions),
      subscribeMyReferrals(currentUser.uid, setReferrals),
    ];
    if (showVrTab) {
      unsubs.push(subscribeMyVrAccess(currentUser.uid, setVrAccess));
    }
    void ensureUserReferralCode(currentUser.uid).then(setReferralCode);
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [currentUser.uid, showVrTab]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.retailerName.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, searchQuery]);

  const pendingAffiliatePoints = useMemo(
    () =>
      myClicks
        .filter((c) => c.status === 'pending_verification')
        .reduce((sum, c) => sum + (c.expectedPoints || 0), 0),
    [myClicks],
  );

  const shareUrl = useMemo(
    () => (referralCode ? buildReferralShareUrl(referralCode) : ''),
    [referralCode],
  );

  const inviteStats = useMemo(() => {
    const total = referrals.length;
    const verified = referrals.filter((r) => r.status === 'verified').length;
    const pending = referrals.filter((r) => r.status === 'pending').length;
    return { total, verified, pending };
  }, [referrals]);

  const handleBuyNow = async (product: ShopProduct) => {
    if (product.availability === 'out_of_stock') return;
    setBuyingProductId(product.id);
    try {
      const tracked = await recordAffiliateClick(currentUser.uid, product);
      setCheckoutModal({
        product,
        clickId: tracked.clickId,
        subId: tracked.subId,
        trackedUrl: tracked.trackedUrl,
      });
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not prepare affiliate link.');
    } finally {
      setBuyingProductId(null);
    }
  };

  const handleSubmitOrderClaim = async (clickId: string) => {
    setClaimSubmitting(true);
    try {
      await submitAffiliateOrderClaim(clickId, orderRefInput);
      setClaimingClickId(null);
      setOrderRefInput('');
      onNotify?.('Order reference submitted. Zapp Points will remain Pending until verified.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not submit order reference.');
    } finally {
      setClaimSubmitting(false);
    }
  };

  const handleRedeem = async (reward: RewardCatalogItem) => {
    setRedeemingId(reward.id);
    try {
      await requestRewardRedemption({
        uid: currentUser.uid,
        wallet,
        reward,
        vrEnabled: vrConfig.enabled,
        vrAccess,
        pendingRedemptions: redemptions,
      });
      onNotify?.(`Redemption requested for "${reward.title}".`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not redeem reward.');
    } finally {
      setRedeemingId(null);
    }
  };

  const handleCopy = async (text: string, key: 'code' | 'link') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.(key === 'link' ? 'Invitation link copied.' : 'Referral code copied.');
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify?.('Could not access clipboard.');
    }
  };

  const handleShareInvite = async () => {
    if (!shareUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Join me on Zapp',
          text: `Join Zapp with my invite code ${referralCode} to chat, call, and play together.`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fallback to copy
      }
    }
    await handleCopy(shareUrl, 'link');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10 space-y-6 zapp-enter">
      {/* Hero Header & Segmented Switcher */}
      <AuroraHeroBanner ribbons bordered radius="3xl" padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-display zapp-title-glow">
              Zapp Store &amp; Rewards
            </h1>
            <p className="text-sm text-[var(--zapp-muted)]">
              Curated partner gear, verified Zapp Points, and friend invitation rewards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedPillTabs
              ariaLabel="Store and rewards sections"
              value={activeTab}
              onChange={setActiveTab}
              size="sm"
              items={[
                { id: 'store', label: 'Store', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
                { id: 'rewards', label: 'My Rewards', icon: <Gift className="w-3.5 h-3.5" /> },
                { id: 'invite', label: 'Invite & Earn', icon: <UserPlus className="w-3.5 h-3.5" /> },
                ...(showVrTab
                  ? [{ id: 'vr_preview' as const, label: 'VR Preview', icon: <Glasses className="w-3.5 h-3.5" /> }]
                  : []),
              ]}
            />

            {isSuperAdmin && onOpenAdminStudio && (
              <NeonPillButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenAdminStudio}
                leadingIcon={<ShieldCheck className="w-4 h-4 text-cyan-300" />}
                className="whitespace-nowrap"
              >
                Admin Studio
              </NeonPillButton>
            )}
          </div>
        </div>
      </AuroraHeroBanner>

      {/* ================================================================= */}
      {/* TAB 1: ZAPP SHOPPING STORE                                        */}
      {/* ================================================================= */}
      {activeTab === 'store' && (
        <div className="space-y-6">
          {/* Search & Category Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <SearchPillInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              aria-label="Search store products"
              placeholder="Search gear, VR headsets, accessories..."
              containerClassName="flex-1 max-w-md"
            />

            <div className="flex items-center gap-2 overflow-x-auto pb-1 zapp-no-scrollbar">
              <NeonPillButton
                type="button"
                variant={selectedCategory === 'all' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setSelectedCategory('all')}
                className="whitespace-nowrap shrink-0"
              >
                All Categories
              </NeonPillButton>
              {SHOP_CATEGORIES.map((cat) => (
                <NeonPillButton
                  key={cat.id}
                  type="button"
                  variant={selectedCategory === cat.id ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setSelectedCategory(cat.id)}
                  className="whitespace-nowrap shrink-0"
                >
                  {cat.label}
                </NeonPillButton>
              ))}
            </div>
          </div>

          {/* Transparent Affiliate Disclosure Line */}
          <GlassSurface variant="subtle" radius="2xl" padding="sm" className="flex items-start gap-2.5 text-xs text-[var(--zapp-muted)]">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-300" />
            <span>
              Zapp Shopping Store connects you to verified partner retailers. Payment, order fulfillment,
              and delivery are handled directly by the retailer. Zapp Points remain pending until your
              purchase is confirmed — clicking Buy Now alone does not award points.
            </span>
          </GlassSurface>

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <GlassSurface variant="base" radius="3xl" padding="lg" className="py-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-cyan-400/12 border border-cyan-300/25 flex items-center justify-center mx-auto">
                <ShoppingBag className="w-6 h-6 text-cyan-300" />
              </div>
              <h2 className="text-base font-semibold">No products available in this category yet</h2>
              <p className="text-xs text-[var(--zapp-muted)] max-w-md mx-auto">
                {products.length === 0
                  ? 'Partner catalog items are published by the Zapp Store administrator.'
                  : 'Try another category or clear your search filter.'}
              </p>
              {isSuperAdmin && onOpenAdminStudio && (
                <NeonPillButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={onOpenAdminStudio}
                >
                  Open Admin Shopping Studio
                </NeonPillButton>
              )}
            </GlassSurface>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((product) => {
                const catLabel =
                  SHOP_CATEGORIES.find((c) => c.id === product.category)?.label || 'Partner Gear';
                return (
                  <GlassSurface
                    as="article"
                    key={product.id}
                    variant="elevated"
                    radius="3xl"
                    padding="none"
                    interactive
                    className="overflow-hidden flex flex-col hover:border-cyan-300/45 transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="aspect-[4/3] w-full bg-white/5 overflow-hidden relative">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-[var(--zapp-muted)] gap-2 p-4">
                          <ShoppingBag className="w-8 h-8 opacity-60" />
                          <span className="text-xs font-medium text-center">{product.name}</span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-[var(--zapp-muted)]">
                          <span>{catLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatAvailabilityLabel(product.availability)}</span>
                        </div>
                        <h3 className="text-base font-semibold leading-snug">{product.name}</h3>
                        <p className="text-xs text-[var(--zapp-muted)] line-clamp-2 leading-relaxed">
                          {product.description}
                        </p>
                        {product.deliveryInfo && (
                          <p className="text-[11px] text-[var(--zapp-muted)] pt-1">
                            {product.deliveryInfo}
                          </p>
                        )}
                      </div>

                      <div className="space-y-3 pt-3 border-t border-[var(--zapp-border)]">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-lg font-bold tabular-nums">
                            {formatMoney(product.price, product.currency)}
                          </span>
                          <span className="text-xs font-semibold text-cyan-300 tabular-nums">
                            +{product.rewardPoints} Zapp Points
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--zapp-muted)]">
                          <span className="truncate">Sold by {product.retailerName}</span>
                          {product.affiliateNetwork && (
                            <span className="shrink-0">{product.affiliateNetwork}</span>
                          )}
                        </div>

                        <NeonPillButton
                          type="button"
                          variant="primary"
                          size="md"
                          fullWidth
                          loading={buyingProductId === product.id}
                          disabled={product.availability === 'out_of_stock'}
                          onClick={() => void handleBuyNow(product)}
                          trailingIcon={<ExternalLink className="w-4 h-4" />}
                        >
                          {product.availability === 'out_of_stock'
                            ? 'Out of Stock'
                            : buyingProductId === product.id
                              ? 'Preparing Link...'
                              : 'Buy Now'}
                        </NeonPillButton>
                      </div>
                    </div>
                  </GlassSurface>
                );
              })}
            </div>
          )}

          {/* Recent Outbound Affiliate Purchases & Verification Claims */}
          {myClicks.length > 0 && (
            <section className="space-y-3 pt-2">
              <h2 className="text-base font-semibold">Your Retailer Visits &amp; Purchase Claims</h2>
              <GlassSurface variant="base" radius="3xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
                {myClicks.slice(0, 8).map((click) => (
                  <div
                    key={click.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold truncate">{click.productName}</p>
                      <p className="text-xs text-[var(--zapp-muted)]">
                        {click.retailerName} · Sub-ID: <span className="font-mono">{click.subId}</span> ·{' '}
                        {formatDateShort(click.createdAt)}
                      </p>
                      {click.orderReference && (
                        <p className="text-xs text-[var(--zapp-muted)]">
                          Order Ref: <span className="font-mono">{click.orderReference}</span>
                        </p>
                      )}
                      {click.adminNote && (
                        <p className="text-xs text-[var(--zapp-muted)]">Note: {click.adminNote}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          click.status === 'verified'
                            ? 'text-cyan-300'
                            : click.status === 'rejected'
                              ? 'text-rose-400'
                              : ''
                        }`}
                      >
                        {click.status === 'verified'
                          ? `Verified · +${click.expectedPoints} pts`
                          : click.status === 'pending_verification'
                            ? `Pending Review · ${click.expectedPoints} pts`
                            : click.status === 'rejected'
                              ? 'Rejected'
                              : 'Visited Retailer'}
                      </span>

                      {click.status === 'clicked' && claimingClickId !== click.id && (
                        <NeonPillButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setClaimingClickId(click.id);
                            setOrderRefInput('');
                          }}
                          className="whitespace-nowrap"
                        >
                          Submit Order Ref
                        </NeonPillButton>
                      )}
                    </div>

                    {claimingClickId === click.id && (
                      <div className="w-full sm:w-auto flex items-center gap-2 pt-2 sm:pt-0">
                        <input
                          type="text"
                          value={orderRefInput}
                          onChange={(e) => setOrderRefInput(e.target.value)}
                          placeholder="Retailer Order ID"
                          maxLength={100}
                          className="zapp-input h-9 px-3.5 rounded-full text-xs w-44"
                        />
                        <NeonPillButton
                          type="button"
                          variant="primary"
                          size="sm"
                          loading={claimSubmitting}
                          onClick={() => void handleSubmitOrderClaim(click.id)}
                        >
                          {claimSubmitting ? 'Sending...' : 'Submit'}
                        </NeonPillButton>
                        <NeonPillButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setClaimingClickId(null)}
                        >
                          Cancel
                        </NeonPillButton>
                      </div>
                    )}
                  </div>
                ))}
              </GlassSurface>
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: MY REWARDS (ZAPP POINTS)                                   */}
      {/* ================================================================= */}
      {activeTab === 'rewards' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'Total Earned', value: wallet.totalEarned, suffix: 'pts', featured: true },
              {
                label: 'Pending Points',
                value: computeDisplayedPendingPoints(wallet.pendingPoints, pendingAffiliatePoints),
                suffix: 'pts',
                featured: false,
              },
              { label: 'Approved Points', value: wallet.approvedPoints, suffix: 'pts', featured: false },
              { label: 'Redeemed Points', value: wallet.redeemedPoints, suffix: 'pts', featured: false },
              { label: 'Invite Points', value: wallet.invitePoints, suffix: 'VR trials', featured: false },
            ].map((stat) => (
              <GlassSurface
                key={stat.label}
                variant={stat.featured ? 'elevated' : 'base'}
                featured={stat.featured}
                radius="2xl"
                padding="md"
                className="space-y-1"
              >
                <p className="text-xs text-[var(--zapp-muted)]">{stat.label}</p>
                <p
                  className={`text-2xl font-extrabold tabular-nums ${
                    stat.featured ? 'text-cyan-200 zapp-title-glow' : ''
                  }`}
                >
                  {stat.value.toLocaleString()}
                </p>
                <p className="text-[11px] text-[var(--zapp-muted)]">{stat.suffix}</p>
              </GlassSurface>
            ))}
          </div>

          {/* Available Rewards Catalog */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Available Rewards</h2>
              <span className="text-xs text-[var(--zapp-muted)]">
                Balances are verified server-side
              </span>
            </div>

            {rewards.length === 0 ? (
              <GlassSurface variant="base" radius="3xl" padding="lg" className="text-center text-sm text-[var(--zapp-muted)]">
                No redeemable rewards are published yet. Check back soon as new Zapp perks launch.
              </GlassSurface>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {rewards.map((reward) => {
                  const eligibility = evaluateRedemptionEligibility({
                    wallet,
                    reward,
                    vrEnabled: vrConfig.enabled,
                    vrRewardAccessEnabled: vrConfig.rewardAccessEnabled === true,
                    vrTrialEnabled: vrConfig.trialEnabled === true,
                    vrAccess,
                    pendingRedemptions: redemptions,
                  });
                  return (
                    <GlassSurface
                      key={reward.id}
                      variant="elevated"
                      radius="3xl"
                      padding="md"
                      className="flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-base font-semibold">{reward.title}</h3>
                          <span className="text-xs font-semibold tabular-nums text-cyan-300 whitespace-nowrap">
                            {reward.costInvitePoints > 0 && reward.costPoints > 0
                              ? `${reward.costInvitePoints} Invite Pt or ${reward.costPoints} pts`
                              : reward.costInvitePoints > 0
                                ? `${reward.costInvitePoints} Invite Pt`
                                : `${reward.costPoints} Zapp Points`}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                          {reward.description}
                        </p>
                        {reward.terms && (
                          <p className="text-[11px] text-[var(--zapp-muted)] pt-1">
                            Terms: {reward.terms}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--zapp-border)]">
                        <span className="text-xs text-[var(--zapp-muted)]">
                          {eligibility.eligible ? 'Eligible to redeem' : eligibility.reason}
                        </span>
                        <NeonPillButton
                          type="button"
                          variant="primary"
                          size="sm"
                          loading={redeemingId === reward.id}
                          disabled={!eligibility.eligible}
                          onClick={() => void handleRedeem(reward)}
                          className="whitespace-nowrap shrink-0"
                        >
                          {redeemingId === reward.id ? 'Requesting...' : 'Redeem'}
                        </NeonPillButton>
                      </div>
                    </GlassSurface>
                  );
                })}
              </div>
            )}
          </section>

          {/* Reward & Purchase History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="space-y-3">
              <h2 className="text-base font-semibold">Reward Point History</h2>
              <GlassSurface variant="base" radius="3xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
                {transactions.length === 0 ? (
                  <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">
                    No verified point activity yet. Earn Zapp Points from verified partner purchases or invitations.
                  </p>
                ) : (
                  transactions.slice(0, 15).map((tx) => (
                    <div key={tx.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{tx.title}</p>
                        <p className="text-xs text-[var(--zapp-muted)]">
                          {tx.status} · {formatDateShort(tx.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-semibold tabular-nums whitespace-nowrap ${
                          tx.status === 'rejected'
                            ? 'text-[var(--zapp-muted)]'
                            : tx.points < 0 || tx.invitePointsDelta < 0
                              ? 'text-amber-400'
                              : 'text-cyan-300'
                        }`}
                      >
                        {tx.status === 'rejected'
                          ? '0 pts'
                          : tx.invitePointsDelta !== 0
                            ? `${tx.invitePointsDelta > 0 ? '+' : ''}${tx.invitePointsDelta} Invite Pt`
                            : `${tx.points > 0 ? '+' : ''}${tx.points} pts`}
                      </span>
                    </div>
                  ))
                )}
              </GlassSurface>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-semibold">Redemption Requests</h2>
              <GlassSurface variant="base" radius="3xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
                {redemptions.length === 0 ? (
                  <p className="p-6 text-xs text-[var(--zapp-muted)] text-center">
                    You have not redeemed any rewards yet.
                  </p>
                ) : (
                  redemptions.slice(0, 15).map((red) => (
                    <div key={red.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{red.rewardTitle}</p>
                        <p className="text-xs text-[var(--zapp-muted)]">
                          {red.status} · {formatDateShort(red.createdAt)}
                          {red.adminNote ? ` · ${red.adminNote}` : ''}
                        </p>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-cyan-300 whitespace-nowrap">
                        {red.costInvitePoints > 0
                          ? `${red.costInvitePoints} Invite Pt`
                          : `${red.costPoints} pts`}
                      </span>
                    </div>
                  ))
                )}
              </GlassSurface>
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: ZAPP INVITE & EARN                                         */}
      {/* ================================================================= */}
      {activeTab === 'invite' && (
        <div className="space-y-6">
          <AuroraHeroBanner ribbons bordered radius="3xl" padding="lg" className="space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-xl">
                <h2 className="text-xl font-extrabold font-display zapp-title-glow">
                  Invite Friends, Earn Invite Points
                </h2>
                <p className="text-sm text-[var(--zapp-muted)]">
                  1 genuine verified friend registration = 1 Invite Point. Redeem 1 Invite Point for
                  1 eligible VR Reality Call trial when VR launches. Self-referrals and unverified
                  accounts are never rewarded.
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <NeonPillButton
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => void handleCopy(shareUrl, 'link')}
                  leadingIcon={copiedKey === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  className="whitespace-nowrap"
                >
                  {copiedKey === 'link' ? 'Copied Link' : 'Copy Link'}
                </NeonPillButton>
                <NeonPillButton
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => void handleShareInvite()}
                  leadingIcon={<Share2 className="w-4 h-4" />}
                  className="whitespace-nowrap"
                >
                  Share Invite
                </NeonPillButton>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              <div className="p-3.5 rounded-2xl zapp-glass border border-white/12 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--zapp-muted)]">Your Unique Referral Code</p>
                  <p className="text-base font-bold font-mono tracking-wide truncate text-cyan-200">
                    {referralCode || 'Generating...'}
                  </p>
                </div>
                <NeonPillButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopy(referralCode, 'code')}
                  className="shrink-0"
                >
                  {copiedKey === 'code' ? 'Copied' : 'Copy Code'}
                </NeonPillButton>
              </div>

              <div className="p-3.5 rounded-2xl zapp-glass border border-white/12 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--zapp-muted)]">Your Referral Link</p>
                  <p className="text-xs font-mono truncate">{shareUrl || 'Generating...'}</p>
                </div>
                <NeonPillButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopy(shareUrl, 'link')}
                  className="shrink-0"
                >
                  Copy
                </NeonPillButton>
              </div>
            </div>
          </AuroraHeroBanner>

          {/* My Invites Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Total Invitations', value: inviteStats.total },
              { label: 'Successful (Verified)', value: inviteStats.verified },
              { label: 'Pending Review', value: inviteStats.pending },
              { label: 'Invite Points', value: wallet.invitePoints },
              { label: 'Redeemed VR Trials', value: wallet.redeemedVrTrials },
            ].map((s) => (
              <GlassSurface key={s.label} variant="base" radius="2xl" padding="md" className="space-y-1">
                <p className="text-xs text-[var(--zapp-muted)]">{s.label}</p>
                <p className="text-2xl font-extrabold tabular-nums">{s.value}</p>
              </GlassSurface>
            ))}
          </div>

          {/* Referral History */}
          <section className="space-y-3">
            <h3 className="text-base font-semibold">Referral History</h3>
            <GlassSurface variant="base" radius="3xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
              {referrals.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <Award className="w-8 h-8 mx-auto text-cyan-300/70" />
                  <p className="text-sm font-medium">No referrals recorded yet</p>
                  <p className="text-xs text-[var(--zapp-muted)] max-w-md mx-auto">
                    Share your unique link with friends. Once they sign up and pass verification,
                    your Invite Point is credited automatically after review.
                  </p>
                </div>
              ) : (
                referrals.map((ref) => (
                  <div key={ref.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{ref.inviteeName}</p>
                      <p className="text-xs text-[var(--zapp-muted)]">
                        Code {ref.code} · {formatDateShort(ref.createdAt)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold capitalize text-cyan-300">{ref.status}</p>
                      <p className="text-[11px] text-[var(--zapp-muted)]">
                        {ref.invitePointAwarded ? '+1 Invite Point awarded' : 'Awaiting verification'}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </GlassSurface>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: VR REALITY CALL — CONTROLLED COMING SOON PREVIEW           */}
      {/* (Strictly hidden when locked & preview disabled in Admin Studio)  */}
      {/* ================================================================= */}
      {activeTab === 'vr_preview' && showVrTab && (
        <div className="space-y-6">
          <AuroraHeroBanner ribbons bordered radius="3xl" padding="lg" className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-cyan-400/15 border border-cyan-300/30 flex items-center justify-center">
                  <Glasses className="w-5 h-5 text-cyan-300" />
                </span>
                <h2 className="text-xl font-extrabold font-display zapp-title-glow">
                  Zapp VR Reality Call
                </h2>
              </div>
              <span className="rounded-full bg-white/8 border border-white/15 px-3 py-1 text-xs font-semibold text-[var(--zapp-muted)] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                {vrConfig.enabled ? 'Early Access Configured' : 'Coming Soon · Locked'}
              </span>
            </div>
            <p className="text-sm text-[var(--zapp-muted)] max-w-3xl leading-relaxed">
              Wear a compatible VR headset during a Zapp video call to place your friend life-size
              inside immersive environments ({vrConfig.availableEnvironments.join(', ')}) using our
              existing WebRTC calling engine, background segmentation where supported, and spatial
              audio on capable headsets.
            </p>
            <p className="text-xs text-[var(--zapp-muted)] zapp-glass border border-white/10 rounded-2xl p-3">
              Technical note: A standard single smartphone camera produces a 2D live video feed with
              optional background segmentation rather than a true volumetric 3D human model. True
              volumetric capture requires specialized multi-camera or depth-sensing hardware.
            </p>
          </AuroraHeroBanner>

          {/* 3 Honest Technical Tiers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {VR_TIER_SPECS.filter((t) => vrConfig.enabledTiers.includes(t.id)).map((tier) => (
              <GlassSurface key={tier.id} variant="elevated" radius="3xl" padding="md" className="flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-xs text-cyan-300/85">{tier.hardwareClass}</p>
                  <h3 className="text-lg font-bold font-display">{tier.name}</h3>
                  <ul className="space-y-1.5 text-xs text-[var(--zapp-muted)] pt-1">
                    {tier.capabilities.map((cap) => (
                      <li key={cap}>· {cap}</li>
                    ))}
                  </ul>
                </div>
                <p className="text-[11px] text-[var(--zapp-muted)] pt-3 border-t border-[var(--zapp-border)]">
                  {tier.honestLimitation}
                </p>
              </GlassSurface>
            ))}
          </div>

          {/* Trial & Manual-Only Packages Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <GlassSurface variant="base" radius="3xl" padding="md" className="space-y-2">
              <h3 className="text-base font-semibold">Your Future VR Access</h3>
              <p className="text-xs text-[var(--zapp-muted)]">
                Trial Status: <span className="font-semibold capitalize">{vrAccess.trialStatus}</span>
              </p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Active Package: {vrAccess.activePackageName || 'None yet'}
              </p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Trial Length: {vrConfig.trialDurationDays} days ({vrConfig.invitePointsForTrial} Invite Point or {vrConfig.zappPointsForTrial} Zapp Points)
              </p>
              <p className="text-[11px] text-[var(--zapp-muted)] pt-2 border-t border-[var(--zapp-border)]">
                Trials never auto-charge. After a trial ends, you explicitly choose whether to purchase a package once payment integration is live.
              </p>
            </GlassSurface>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {vrConfig.packages.filter((p) => p.active).map((pkg) => (
                <GlassSurface key={pkg.id} variant="elevated" radius="2xl" padding="md" className="flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold">{pkg.name}</h4>
                    <p className="text-xl font-extrabold tabular-nums text-cyan-200">
                      ${pkg.priceUsd.toFixed(2)}
                      <span className="text-xs font-normal text-[var(--zapp-muted)]">
                        {' '}
                        / {pkg.durationDays}d
                      </span>
                    </p>
                    <ul className="space-y-1 text-[11px] text-[var(--zapp-muted)] pt-1">
                      {pkg.features.map((f) => (
                        <li key={f}>· {f}</li>
                      ))}
                    </ul>
                  </div>
                  <NeonPillButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    fullWidth
                    disabled
                  >
                    {vrConfig.paymentProviderReady ? 'Available at Launch' : 'Coming Soon'}
                  </NeonPillButton>
                </GlassSurface>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* EXTERNAL AFFILIATE CHECKOUT DISCLOSURE MODAL                      */}
      {/* ================================================================= */}
      <SheetModalFrame
        open={Boolean(checkoutModal)}
        onClose={() => setCheckoutModal(null)}
        title={checkoutModal ? `Continue to ${checkoutModal.product.retailerName}` : undefined}
        subtitle={checkoutModal?.product.name}
        leading={<ExternalLink className="w-5 h-5 text-cyan-300" />}
        ariaLabel="Partner Retailer Checkout"
        maxWidthClass="max-w-md"
        zIndexClass="z-[80]"
        footer={
          checkoutModal ? (
            <div className="flex items-center justify-end gap-2">
              <NeonPillButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setCheckoutModal(null)}
              >
                Cancel
              </NeonPillButton>
              <a
                href={checkoutModal.trackedUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setCheckoutModal(null)}
                className="zapp-pill-primary h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <span>Open {checkoutModal.product.retailerName}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : null
        }
      >
        {checkoutModal && (
          <div className="space-y-2.5 text-xs text-[var(--zapp-muted)] zapp-glass border border-white/10 rounded-2xl p-4 leading-relaxed">
            <p>
              <strong className="text-[var(--zapp-text)]">External Checkout:</strong> Payment,
              order processing, and delivery happen directly on {checkoutModal.product.retailerName}.
            </p>
            <p>
              <strong className="text-[var(--zapp-text)]">Tracking Sub-ID:</strong>{' '}
              <span className="font-mono text-cyan-300">{checkoutModal.subId}</span>
            </p>
            <p>
              <strong className="text-[var(--zapp-text)]">Pending Zapp Points:</strong> Eligible
              for +{checkoutModal.product.rewardPoints} Zapp Points only after the purchase is
              verified via affiliate reporting or order review.
            </p>
          </div>
        )}
      </SheetModalFrame>
    </div>
  );
};
