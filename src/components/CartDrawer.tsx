import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Edit3,
  Gift,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import type { CartItem, Coupon, DeliveryZone, Product } from '../types.ts';
import { STORE_INFO } from '../data/seed.ts';
import { useStore } from '../store/useStore.ts';
import { buildCustomizationSummary, formatINR } from '../lib/format.ts';
import { FoodImage } from './VegMark.tsx';
import { BottomSheet } from './BottomSheet.tsx';
import { triggerHaptic } from '../utils/haptics.ts';

interface CartDrawerProps {
  coupons: Coupon[];
  zones: DeliveryZone[];
  products: Product[];
  onEditItem: (product: Product, item: CartItem) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  coupons,
  zones,
  products,
  onEditItem,
}) => {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateQuantity,
    updateCartItemMeta,
    removeFromCart,
    appliedCoupon,
    setAppliedCoupon,
    selectedPincode,
    selectedArea,
    loyaltyPoints,
    setActiveView,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponSheetOpen, setCouponSheetOpen] = useState(false);
  const [couponMsg, setCouponMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);

  const subtotal = useMemo(
    () => cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [cart]
  );
  const giftWrapFee = useMemo(
    () => cart.reduce((sum, i) => sum + (i.giftWrap ? 25 * i.quantity : 0), 0),
    [cart]
  );

  const activeZone = useMemo(
    () => zones.find((z) => z.pincode === selectedPincode.trim() && z.active),
    [zones, selectedPincode]
  );

  const discountAmount = appliedCoupon
    ? Math.min(appliedCoupon.discountAmount, subtotal)
    : 0;
  const freeThreshold = STORE_INFO.freeDeliveryThreshold;
  const remainingForFree = Math.max(0, freeThreshold - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / freeThreshold) * 100));
  const deliveryFee =
    subtotal === 0
      ? 0
      : subtotal >= freeThreshold
      ? 0
      : activeZone?.deliveryFee ?? 30;
  const taxable = Math.max(0, subtotal + giftWrapFee - discountAmount);
  const taxAmount = Math.round(taxable * STORE_INFO.gstRate);
  const totalAmount = taxable + taxAmount + deliveryFee;
  const pointsToEarn = Math.max(10, Math.floor(totalAmount / 25));

  const applyCouponCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    triggerHaptic(10);
    setCouponMsg(null);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponMsg({ type: 'err', text: data.error || 'Could not apply coupon.' });
        return;
      }
      setAppliedCoupon({
        code: data.coupon.code,
        discountAmount: data.discountAmount,
        coupon: data.coupon,
      });
      setCouponInput(data.coupon.code);
      setCouponMsg({
        type: 'ok',
        text: `${data.coupon.code} applied — you saved ${formatINR(data.discountAmount)}.`,
      });
      setCouponSheetOpen(false);
    } catch {
      setCouponMsg({ type: 'err', text: 'Unable to validate coupon right now.' });
    }
  };

  const whatsappSummaryUrl = useMemo(() => {
    const lines = cart.map(
      (i) =>
        `• ${i.quantity}x ${i.name} (${i.variantLabel})${i.giftWrap ? ' [Gift Wrap]' : ''} — ${formatINR(i.unitPrice * i.quantity)}`
    );
    const msg = `Namaste Sri Kothapalli Sweets! I'd like to inquire/order:\n${lines.join('\n')}\nEstimated Total: ${formatINR(totalAmount)}\nArea: ${selectedArea} (${selectedPincode})`;
    return `https://wa.me/${STORE_INFO.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
  }, [cart, totalAmount, selectedArea, selectedPincode]);

  const handleGoCheckout = () => {
    triggerHaptic(12);
    setCartOpen(false);
    setActiveView('checkout');
  };

  const activeCoupons = coupons.filter((c) => c.active);

  return (
    <>
      <BottomSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title="Your Basket"
        subtitle={`${cart.reduce((s, i) => s + i.quantity, 0)} items · ${selectedArea}`}
        desktopVariant="drawer"
        maxHeightClass="max-h-[90vh]"
        footer={
          cart.length > 0 ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleGoCheckout}
                className="w-full h-12 rounded-xl bg-[#D97706] text-sm font-bold text-white hover:bg-[#B45309] active:scale-[0.98] transition-all cursor-pointer tabular-nums select-none shadow-sm"
              >
                Proceed to Checkout · {formatINR(totalAmount)}
              </button>
              <a
                href={whatsappSummaryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full h-11 items-center justify-center gap-2 rounded-xl border border-[#15803D]/30 bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] active:scale-[0.98] transition-all select-none"
              >
                <MessageCircle className="h-4 w-4" />
                Order / Bulk Inquiry on WhatsApp
              </a>
            </div>
          ) : undefined
        }
      >
        {cart.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706]">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h3 className="mt-4 font-display text-xl font-semibold text-[#291B12]">
              Your basket is empty
            </h3>
            <p className="mt-1.5 text-sm text-[#6B5344] max-w-xs">
              Add Bellam Ghee Halwa, freshly baked Kaju Biscuits, or a chilled Badam Milk to get started.
            </p>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setCartOpen(false);
                setActiveView('menu');
              }}
              className="mt-6 min-h-[44px] rounded-xl bg-[#D97706] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] active:scale-95 transition-transform cursor-pointer"
            >
              Browse Full Menu
            </button>
          </div>
        ) : (
          <>
            {/* Free delivery progress */}
            <div className="border-b border-[#291B12]/10 bg-[#F0FDF4] px-5 py-3">
              <div className="flex items-center justify-between text-xs font-medium text-[#291B12]">
                {remainingForFree === 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-[#15803D] font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Free Delivery unlocked in Rajahmundry!
                  </span>
                ) : (
                  <span>
                    Add <strong className="tabular-nums">{formatINR(remainingForFree)}</strong> more for Free Delivery
                  </span>
                )}
                <span className="tabular-nums text-[#15803D] font-semibold">{progressPct}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#15803D]/15">
                <div
                  className="h-full rounded-full bg-[#16A34A] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="px-5 py-4 space-y-4">
              {/* Cart items */}
              <ul className="divide-y divide-[#291B12]/10">
                {cart.map((item) => {
                  const summary = buildCustomizationSummary(
                    item.juiceOptions,
                    item.cakeOptions
                  );
                  const matchedProd = products.find((p) => p.id === item.productId);
                  return (
                    <li key={item.cartKey} className="py-3.5 first:pt-0">
                      <div className="flex gap-3.5">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F7EFE2]">
                          <FoodImage
                            src={item.image}
                            alt={item.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-semibold text-[#291B12] truncate">
                              {item.name}
                            </h4>
                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={() => {
                                triggerHaptic(10);
                                removeFromCart(item.cartKey);
                              }}
                              className="flex h-8 w-8 -mr-1.5 -mt-1 items-center justify-center rounded-full text-[#6B5344] hover:text-red-700 active:scale-90 transition-transform cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-[#6B5344]">
                            {item.variantLabel}
                            {summary ? ` · ${summary}` : ''}
                            {item.cakeOptions?.preferredSlot
                              ? ` · ${item.cakeOptions.preferredSlot}`
                              : ''}
                          </p>
                          {item.giftWrap && (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#BE185D]">
                              <Gift className="h-3 w-3" />
                              Festive Gift Wrap (+₹25 each)
                            </p>
                          )}

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="inline-flex items-center rounded-lg border border-[#291B12]/15 bg-white select-none">
                                <button
                                  type="button"
                                  aria-label={`Decrease ${item.name}`}
                                  onClick={() => {
                                    triggerHaptic(10);
                                    updateQuantity(item.cartKey, -1);
                                  }}
                                  className="flex h-9 w-9 items-center justify-center text-[#291B12] hover:bg-[#F7EFE2] active:scale-90 transition-transform cursor-pointer"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-[22px] text-center text-xs font-bold tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Increase ${item.name}`}
                                  onClick={() => {
                                    triggerHaptic(10);
                                    updateQuantity(item.cartKey, 1);
                                  }}
                                  className="flex h-9 w-9 items-center justify-center text-[#291B12] hover:bg-[#F7EFE2] active:scale-90 transition-transform cursor-pointer"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              {matchedProd && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic(8);
                                    setCartOpen(false);
                                    onEditItem(matchedProd, item);
                                  }}
                                  className="inline-flex items-center gap-1 min-h-[36px] px-1 text-[11px] font-semibold text-[#B45309] hover:underline cursor-pointer"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  Edit
                                </button>
                              )}
                            </div>

                            <span className="text-sm font-bold text-[#291B12] tabular-nums">
                              {formatINR(
                                (item.unitPrice + (item.giftWrap ? 25 : 0)) *
                                  item.quantity
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Item-level kitchen / gift note toggle */}
                      <div className="mt-2 pl-[78px]">
                        {editingNoteKey === item.cartKey ? (
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              maxLength={100}
                              value={item.kitchenNote || ''}
                              onChange={(e) =>
                                updateCartItemMeta(item.cartKey, {
                                  kitchenNote: e.target.value,
                                })
                              }
                              placeholder="Note for kitchen or gift card..."
                              className="flex-1 rounded-md border border-[#291B12]/15 bg-white px-2.5 py-2 text-xs focus:border-[#D97706] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingNoteKey(null)}
                              className="rounded-md bg-[#291B12] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                            >
                              Done
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingNoteKey(item.cartKey)}
                            className="text-[11px] text-[#6B5344] hover:text-[#291B12] underline cursor-pointer"
                          >
                            {item.kitchenNote
                              ? `Note: "${item.kitchenNote}"`
                              : '+ Add kitchen / gift note'}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Coupon section with bottom-sheet browse */}
              <div className="rounded-2xl border border-[#291B12]/10 bg-white p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-[#291B12] mb-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-[#D97706]" />
                    Offers & Promo Code
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#7F1D1D]">
                    <Sparkles className="h-3 w-3 text-[#F59E0B]" />
                    {loyaltyPoints} pts
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="e.g., KOTHAPALLI10"
                    className="flex-1 min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[#291B12] focus:border-[#D97706] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => applyCouponCode(couponInput)}
                    className="min-h-[44px] rounded-xl bg-[#291B12] px-4 py-2 text-xs font-semibold text-[#FFFBF5] hover:bg-[#3B281B] active:scale-95 transition-transform cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {couponMsg && (
                  <p
                    className={`mt-2 text-xs font-medium ${
                      couponMsg.type === 'ok' ? 'text-[#15803D]' : 'text-red-700'
                    }`}
                  >
                    {couponMsg.text}
                  </p>
                )}
                {appliedCoupon && (
                  <div className="mt-2 flex items-center justify-between text-xs text-[#15803D]">
                    <span className="font-semibold">
                      Applied: {appliedCoupon.code} (-{formatINR(discountAmount)})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponMsg(null);
                      }}
                      className="underline text-[#6B5344] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {activeCoupons.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setCouponSheetOpen(true);
                    }}
                    className="mt-3 flex w-full min-h-[40px] items-center justify-between rounded-xl bg-[#FFFBEB] border border-dashed border-[#D97706]/45 px-3 text-xs font-semibold text-[#B45309] active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    <span>View all {activeCoupons.length} available coupons</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Bill details */}
              <div className="space-y-2 border-t border-[#291B12]/10 pt-4 text-sm">
                <div className="flex justify-between text-[#6B5344]">
                  <span>Item Subtotal</span>
                  <span className="tabular-nums text-[#291B12] font-medium">
                    {formatINR(subtotal)}
                  </span>
                </div>
                {giftWrapFee > 0 && (
                  <div className="flex justify-between text-[#6B5344]">
                    <span>Festive Gift Wrap</span>
                    <span className="tabular-nums text-[#291B12] font-medium">
                      {formatINR(giftWrapFee)}
                    </span>
                  </div>
                )}
                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#15803D]">
                    <span>Coupon Discount ({appliedCoupon?.code})</span>
                    <span className="tabular-nums font-medium">
                      -{formatINR(discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#6B5344]">
                  <span>Delivery Fee ({selectedPincode})</span>
                  <span className="tabular-nums text-[#291B12] font-medium">
                    {deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}
                  </span>
                </div>
                <div className="flex justify-between text-[#6B5344]">
                  <span>GST (5%)</span>
                  <span className="tabular-nums text-[#291B12] font-medium">
                    {formatINR(taxAmount)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#291B12]/10 pt-2.5 text-base font-bold text-[#291B12]">
                  <span>Estimated Total</span>
                  <span className="tabular-nums">{formatINR(totalAmount)}</span>
                </div>
                <p className="text-[11px] text-[#15803D] font-medium">
                  Earn +{pointsToEarn} loyalty points on this order · Redeem points at checkout
                </p>
              </div>
            </div>
          </>
        )}
      </BottomSheet>

      {/* Coupon List Bottom Sheet */}
      <BottomSheet
        open={couponSheetOpen}
        onClose={() => setCouponSheetOpen(false)}
        title="Available Coupons"
        subtitle="Tap a code to apply it to your basket"
      >
        <div className="p-4 space-y-3">
          {activeCoupons.map((c) => {
            const applied = appliedCoupon?.code === c.code;
            return (
              <div
                key={c.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border border-dashed p-4 ${
                  applied
                    ? 'border-[#15803D] bg-[#F0FDF4]'
                    : 'border-[#D97706]/50 bg-white'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold tracking-wide text-[#291B12]">
                    {c.code}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B5344]">{c.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => applyCouponCode(c.code)}
                  className={`min-h-[44px] shrink-0 rounded-xl px-4 text-xs font-bold active:scale-95 transition-transform cursor-pointer ${
                    applied
                      ? 'bg-[#15803D] text-white'
                      : 'bg-[#D97706] text-white hover:bg-[#B45309]'
                  }`}
                >
                  {applied ? 'Applied' : 'Apply'}
                </button>
              </div>
            );
          })}
        </div>
      </BottomSheet>
    </>
  );
};
