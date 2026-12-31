import React, { useState } from 'react';
import { Check, Copy, Gift, Sparkles, Tag, Truck } from 'lucide-react';
import type { CategorySlug, Coupon } from '../types.ts';
import { STORE_INFO } from '../data/seed.ts';
import { formatINR } from '../lib/format.ts';
import { triggerHaptic } from '../utils/haptics.ts';

interface NewYearOffersBannerProps {
  coupons: Coupon[];
  onBrowseCategory: (slug: CategorySlug) => void;
  onNotify: (msg: string) => void;
}

export const NewYearOffersBanner: React.FC<NewYearOffersBannerProps> = ({
  coupons,
  onBrowseCategory,
  onNotify,
}) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const activeCoupons = coupons.filter((c) => c.active);
  const featuredCoupon =
    activeCoupons.find((c) => c.code.toUpperCase() === 'NEWYEAR27') || activeCoupons[0];

  const handleCopyCode = (code: string) => {
    triggerHaptic(10);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(code);
    onNotify(`Coupon ${code} copied — apply at Cart or Checkout!`);
    window.setTimeout(() => {
      setCopiedCode((curr) => (curr === code ? null : curr));
    }, 2200);
  };

  if (!featuredCoupon) return null;

  const isFeaturedCopied = copiedCode === featuredCoupon.code;
  const offerHeadline =
    featuredCoupon.discountType === 'percentage'
      ? `Flat ${featuredCoupon.value}% OFF${
          featuredCoupon.maxDiscount ? ` up to ${formatINR(featuredCoupon.maxDiscount)}` : ''
        }`
      : `Flat ${formatINR(featuredCoupon.value)} OFF`;

  return (
    <section
      aria-label="New Year 2027 Offers"
      className="mx-auto max-w-7xl px-4 pt-5 md:pt-8 md:px-6 lg:px-8"
    >
      {/* Royal Festive New Year Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#F59E0B]/35 bg-gradient-to-br from-[#4A0420] via-[#7F1D1D] to-[#291B12] p-4 sm:p-6 text-[#FFFBF5] shadow-md">
        {/* Subtle decorative golden glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-10 h-40 w-40 rounded-full bg-[#F59E0B]/20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 left-1/3 h-28 w-28 rounded-full bg-[#BE185D]/25 blur-2xl"
        />

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/20 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#FDE68A] ring-1 ring-[#F59E0B]/35">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>Happy New Year 2027</span>
            </div>
            <h2 className="mt-2 font-display text-xl sm:text-3xl font-semibold leading-tight text-white">
              {offerHeadline} on Festive Orders
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#FFFBF5]/85">
              Celebrate with pure ghee Bellam Halwa, hampers & cakes · Min order{' '}
              <span className="font-semibold text-[#FDE68A] tabular-nums">
                {formatINR(featuredCoupon.minOrderValue)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyCode(featuredCoupon.code)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-dashed border-[#FCD34D] bg-white/12 px-4 py-2 text-xs sm:text-sm font-extrabold tracking-wider text-[#FDE68A] hover:bg-white/20 active:scale-95 transition-all cursor-pointer select-none"
            >
              <span>{featuredCoupon.code}</span>
              {isFeaturedCopied ? (
                <Check className="h-4 w-4 text-[#86EFAC]" />
              ) : (
                <Copy className="h-3.5 w-3.5 opacity-90" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onBrowseCategory('assorted-sweets-box');
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F59E0B] px-3.5 py-1.5 text-xs font-bold text-[#291B12] hover:bg-[#FBBF24] active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Gift className="h-3.5 w-3.5" />
              Shop Hampers →
            </button>
          </div>
        </div>
      </div>

      {/* Zomato-style Tappable Offer Chips Strip */}
      <div className="mt-3 -mx-4 flex items-center gap-2.5 overflow-x-auto snap-x snap-mandatory scroll-px-4 px-4 pb-1 no-scrollbar md:mx-0 md:px-0 md:scroll-px-0">
        {activeCoupons.slice(0, 4).map((cpn) => {
          const isCopied = copiedCode === cpn.code;
          const shortDiscount =
            cpn.discountType === 'percentage'
              ? `${cpn.value}% OFF`
              : `${formatINR(cpn.value)} OFF`;
          return (
            <button
              key={cpn.id}
              type="button"
              onClick={() => handleCopyCode(cpn.code)}
              className={`snap-start inline-flex min-h-[54px] shrink-0 items-center gap-2.5 rounded-xl border px-3.5 py-2 text-left transition-all active:scale-95 cursor-pointer select-none ${
                isCopied
                  ? 'border-[#15803D] bg-[#F0FDF4]'
                  : 'border-[#291B12]/10 bg-white hover:border-[#D97706]/50 shadow-2xs'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  isCopied
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#FEF3C7] text-[#B45309]'
                }`}
              >
                {isCopied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Tag className="h-4 w-4" />
                )}
              </span>
              <span className="leading-tight whitespace-nowrap">
                <span className="block text-xs font-extrabold text-[#291B12] tabular-nums">
                  {shortDiscount} · {cpn.code}
                </span>
                <span className="block text-[10px] font-medium text-[#6B5344] tabular-nums">
                  {isCopied
                    ? 'Copied! Apply at checkout'
                    : `Orders above ${formatINR(cpn.minOrderValue)}`}
                </span>
              </span>
            </button>
          );
        })}

        <div className="snap-start inline-flex min-h-[54px] shrink-0 items-center gap-2.5 rounded-xl border border-[#16A34A]/20 bg-[#F0FDF4] px-3.5 py-2 text-left">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#16A34A] text-white">
            <Truck className="h-4 w-4" />
          </span>
          <span className="leading-tight whitespace-nowrap">
            <span className="block text-xs font-extrabold text-[#14532D]">
              FREE Delivery
            </span>
            <span className="block text-[10px] font-medium text-[#166534] tabular-nums">
              Orders above {formatINR(STORE_INFO.freeDeliveryThreshold)}
            </span>
          </span>
        </div>
      </div>
    </section>
  );
};
