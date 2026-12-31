import React, { useState } from 'react';
import { Heart, Minus, Plus, Star } from 'lucide-react';
import type { Product } from '../types.ts';
import { useStore } from '../store/useStore.ts';
import { formatINR } from '../lib/format.ts';
import { FoodImage, VegMark } from './VegMark.tsx';
import { triggerHaptic } from '../utils/haptics.ts';

interface ProductCardProps {
  product: Product;
  onCustomize: (product: Product) => void;
  onNotify?: (msg: string) => void;
  /** On mobile (<768px): 'list' = Swiggy/Zomato horizontal row, 'rail' = compact snap carousel card. Desktop always renders the original vertical grid card. */
  mobileLayout?: 'list' | 'rail';
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onCustomize,
  onNotify,
  mobileLayout = 'list',
}) => {
  const { cart, addToCart, updateQuantity, wishlistIds, toggleWishlist } = useStore();
  const availableVariants = product.variants.filter((v) => v.inStock !== false);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  const activeVariant =
    availableVariants[selectedVariantIdx] || availableVariants[0] || product.variants[0];

  const isWished = wishlistIds.includes(product.id);
  const needsModal =
    product.customizationKind === 'juice' || product.customizationKind === 'cake';

  const simpleKeyMatch = cart.find(
    (i) => i.productId === product.id && i.variantId === activeVariant?.id && !i.giftWrap
  );
  const totalQty = cart
    .filter((i) => i.productId === product.id)
    .reduce((s, i) => s + i.quantity, 0);

  const savePct =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  const ribbon = product.tags.includes('Gift Box')
    ? {
        label: 'Gift Box',
        cls: 'bg-gradient-to-r from-[#7F1D1D] via-[#BE185D] to-[#7F1D1D] text-white animate-badge-shimmer',
      }
    : savePct >= 10
    ? { label: `Save ${savePct}%`, cls: 'bg-[#BE185D] text-white' }
    : product.tags.includes('Fresh Juice')
    ? { label: 'Freshly Pressed', cls: 'bg-[#16A34A] text-white' }
    : product.tags.includes('Bestseller')
    ? { label: 'Bestseller', cls: 'bg-[#D97706] text-white' }
    : null;

  const handleQuickAdd = () => {
    if (!activeVariant || !product.inStock) return;
    triggerHaptic(10);
    if (needsModal) {
      onCustomize(product);
      return;
    }
    addToCart(product, activeVariant, 1);
    onNotify?.(`Added ${product.name} (${activeVariant.label}) to cart`);
  };

  const handleStep = (delta: number) => {
    if (!simpleKeyMatch) return;
    triggerHaptic(10);
    updateQuantity(simpleKeyMatch.cartKey, delta);
    if (delta > 0) onNotify?.(`Updated ${product.name} quantity`);
  };

  const renderMobileAddControl = () => {
    if (!product.inStock) {
      return (
        <span className="inline-flex h-8 items-center justify-center rounded-xl border border-[#291B12]/15 bg-[#F7EFE2] px-3 text-[10px] font-bold text-[#6B5344] shadow-sm whitespace-nowrap">
          Sold out
        </span>
      );
    }
    if (!needsModal && simpleKeyMatch) {
      return (
        <div className="inline-flex h-9 items-center rounded-xl border border-[#15803D] bg-[#15803D] text-white shadow-md overflow-hidden select-none">
          <button
            type="button"
            aria-label={`Decrease quantity of ${product.name}`}
            onClick={() => handleStep(-1)}
            className="flex h-9 w-9 items-center justify-center hover:bg-[#166534] active:scale-90 transition-transform cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[20px] text-center text-xs font-extrabold tabular-nums">
            {simpleKeyMatch.quantity}
          </span>
          <button
            type="button"
            aria-label={`Increase quantity of ${product.name}`}
            onClick={() => handleStep(1)}
            className="flex h-9 w-9 items-center justify-center hover:bg-[#166534] active:scale-90 transition-transform cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={handleQuickAdd}
        className="inline-flex h-9 min-w-[82px] items-center justify-center rounded-xl border border-[#15803D]/35 bg-white px-4 text-xs font-extrabold tracking-wide text-[#15803D] shadow-md hover:bg-[#F0FDF4] active:scale-95 transition-transform duration-100 select-none cursor-pointer"
      >
        {totalQty > 0 ? `ADD (${totalQty})` : 'ADD'}
      </button>
    );
  };

  return (
    <>
      {/* MOBILE: Compact Snap Carousel Card (Home rails) */}
      {mobileLayout === 'rail' ? (
        <article
          className={`flex md:hidden flex-col w-full h-full overflow-hidden rounded-2xl border border-[#291B12]/10 bg-white shadow-sm ${
            !product.inStock ? 'opacity-70' : ''
          }`}
        >
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F7EFE2]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onCustomize(product);
              }}
              className="block h-full w-full cursor-pointer"
              aria-label={`Customize ${product.name}`}
            >
              <FoodImage
                src={product.image}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            </button>
            {ribbon && product.inStock && (
              <span
                className={`pointer-events-none absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow-sm ${ribbon.cls}`}
              >
                {ribbon.label}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                toggleWishlist(product.id);
                onNotify?.(
                  isWished
                    ? `Removed ${product.name} from favorites`
                    : `Saved ${product.name} to favorites`
                );
              }}
              aria-label={isWished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
              className="absolute top-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-sm active:scale-90 transition-transform cursor-pointer"
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  isWished ? 'fill-[#BE185D] text-[#BE185D]' : 'text-[#6B5344]'
                }`}
              />
            </button>
          </div>
          <div className="flex flex-1 flex-col p-3">
            <div className="flex items-center justify-between gap-1">
              <VegMark size="sm" />
              <span className="inline-flex items-center gap-0.5 rounded-md bg-[#F0FDF4] px-1.5 py-0.5 text-[10px] font-bold text-[#15803D] tabular-nums">
                <Star className="h-2.5 w-2.5 fill-[#15803D] text-[#15803D]" />
                {product.rating.toFixed(1)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onCustomize(product)}
              className="mt-1.5 text-left cursor-pointer"
            >
              <h3 className="font-sans text-[13px] font-bold leading-snug text-[#291B12] line-clamp-1">
                {product.name}
              </h3>
              <p className="text-[11px] text-[#6B5344] truncate">
                {activeVariant?.label}
              </p>
            </button>
            <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
              <span className="text-sm font-extrabold text-[#291B12] tabular-nums">
                {formatINR(activeVariant?.price ?? product.price)}
              </span>
              {renderMobileAddControl()}
            </div>
          </div>
        </article>
      ) : (
        /* MOBILE: Swiggy/Zomato-style Horizontal List Card (Menu & Search) */
        <article
          className={`flex md:hidden items-start justify-between gap-3.5 py-4 border-b border-[#291B12]/10 last:border-b-0 ${
            !product.inStock ? 'opacity-70' : ''
          }`}
        >
          <div className="flex-1 min-w-0 pr-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <VegMark size="sm" />
              {ribbon && (
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${ribbon.cls}`}>
                  {ribbon.label}
                </span>
              )}
              {product.tags.includes('Sugar-Free') && (
                <span className="text-[10px] font-semibold text-[#15803D]">Sugar-Free</span>
              )}
              {product.tags.includes('Eggless') && (
                <span className="text-[10px] font-semibold text-[#15803D]">Eggless</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onCustomize(product);
              }}
              className="mt-1.5 block w-full text-left cursor-pointer"
            >
              <h3 className="font-sans text-[15px] font-bold leading-snug text-[#291B12] line-clamp-2">
                {product.name}
              </h3>

              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <span className="text-[15px] font-extrabold text-[#291B12] tabular-nums">
                  {formatINR(activeVariant?.price ?? product.price)}
                </span>
                {selectedVariantIdx === 0 &&
                  product.originalPrice &&
                  product.originalPrice > product.price && (
                    <span className="text-xs text-[#6B5344] line-through tabular-nums">
                      {formatINR(product.originalPrice)}
                    </span>
                  )}
                <span className="inline-flex items-center gap-0.5 rounded-md bg-[#F0FDF4] px-1.5 py-0.5 text-[11px] font-bold text-[#15803D] tabular-nums">
                  <Star className="h-2.5 w-2.5 fill-[#15803D] text-[#15803D]" />
                  {product.rating.toFixed(1)}
                </span>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-[#6B5344] line-clamp-1">
                {product.description}
              </p>
            </button>

            <div className="mt-2 flex items-center gap-2 flex-wrap">
              {!needsModal && availableVariants.length > 1 ? (
                availableVariants.slice(0, 3).map((v, idx) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setSelectedVariantIdx(idx);
                    }}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap select-none ${
                      idx === selectedVariantIdx
                        ? 'bg-[#291B12] text-[#FFFBF5]'
                        : 'bg-[#F7EFE2] text-[#6B5344]'
                    }`}
                  >
                    {v.weight || v.label}
                  </button>
                ))
              ) : (
                <span className="text-[11px] font-medium text-[#6B5344]">
                  {activeVariant?.label}
                  {needsModal ? ' · Customizable' : ''}
                </span>
              )}
            </div>
          </div>

          {/* Right square image with overlapping ADD / Stepper button */}
          <div className="relative shrink-0 w-28 pb-4">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onCustomize(product);
              }}
              aria-label={`Customize ${product.name}`}
              className="block w-28 h-28 overflow-hidden rounded-2xl bg-[#F7EFE2] border border-[#291B12]/8 shadow-sm cursor-pointer"
            >
              <FoodImage
                src={product.image}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                toggleWishlist(product.id);
                onNotify?.(
                  isWished
                    ? `Removed ${product.name} from favorites`
                    : `Saved ${product.name} to favorites`
                );
              }}
              aria-label={isWished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
              className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 shadow-sm active:scale-90 transition-transform cursor-pointer"
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  isWished ? 'fill-[#BE185D] text-[#BE185D]' : 'text-[#6B5344]'
                }`}
              />
            </button>
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 z-10">
              {renderMobileAddControl()}
            </div>
          </div>
        </article>
      )}

      {/* DESKTOP (>= 768px): Original Vertical Grid Card preserved intact */}
      <article
        className={`hidden md:flex group flex-col overflow-hidden rounded-2xl border border-[#291B12]/10 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#291B12]/8 ${
          !product.inStock ? 'opacity-70' : ''
        }`}
      >
        {/* Image area with subtle ribbon & wishlist button */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F7EFE2]">
          <button
            type="button"
            onClick={() => onCustomize(product)}
            className="block h-full w-full text-left cursor-pointer"
            aria-label={`Customize ${product.name}`}
          >
            <FoodImage
              src={product.image}
              alt={product.name}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            />
          </button>

          {ribbon && product.inStock && (
            <span
              className={`pointer-events-none absolute top-3 left-3 rounded-md px-2 py-0.5 text-[11px] font-semibold shadow-sm ${ribbon.cls}`}
            >
              {ribbon.label}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              toggleWishlist(product.id);
              onNotify?.(
                isWished
                  ? `Removed ${product.name} from favorites`
                  : `Saved ${product.name} to favorites`
              );
            }}
            aria-label={isWished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#291B12] shadow-sm hover:bg-white active:scale-90 transition-all cursor-pointer"
          >
            <Heart
              className={`h-4 w-4 ${
                isWished ? 'fill-[#BE185D] text-[#BE185D]' : 'text-[#6B5344]'
              }`}
            />
          </button>

          {!product.inStock && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#291B12]/60">
              <span className="rounded-md bg-[#291B12] px-3 py-1 text-xs font-semibold text-[#FFFBF5]">
                Currently Out of Stock
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-4">
          {/* Quiet unboxed metadata line */}
          <div className="flex items-center justify-between gap-2 text-xs text-[#6B5344]">
            <div className="flex items-center gap-1.5 min-w-0">
              <VegMark size="sm" />
              <span className="truncate">
                {product.tags.includes('Sugar-Free')
                  ? 'Sugar-Free'
                  : product.tags.includes('Eggless')
                  ? 'Eggless'
                  : product.shelfLife || activeVariant?.label}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-semibold text-[#291B12] tabular-nums shrink-0">
              <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
              {product.rating.toFixed(1)}
              <span className="font-normal text-[#6B5344]">({product.reviewsCount})</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onCustomize(product)}
            className="mt-2 text-left cursor-pointer"
          >
            <h3 className="font-sans text-[15px] font-semibold leading-snug text-[#291B12] group-hover:text-[#B45309] transition-colors line-clamp-1">
              {product.name}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#6B5344] line-clamp-2">
              {product.description}
            </p>
          </button>

          {/* Quick variant pills for multi-weight sweets/biscuits/namkeens */}
          {!needsModal && availableVariants.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {availableVariants.slice(0, 3).map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantIdx(idx)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    idx === selectedVariantIdx
                      ? 'bg-[#291B12] text-[#FFFBF5]'
                      : 'bg-[#F7EFE2] text-[#6B5344] hover:text-[#291B12]'
                  }`}
                >
                  {v.weight || v.label}
                </button>
              ))}
            </div>
          )}

          {/* Baseline-aligned price & ADD / Stepper control */}
          <div className="mt-auto flex items-end justify-between gap-3 pt-4">
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-bold text-[#291B12] tabular-nums">
                  {formatINR(activeVariant?.price ?? product.price)}
                </span>
                {selectedVariantIdx === 0 &&
                  product.originalPrice &&
                  product.originalPrice > product.price && (
                    <span className="text-xs text-[#6B5344] line-through tabular-nums">
                      {formatINR(product.originalPrice)}
                    </span>
                  )}
              </div>
              <p className="text-[11px] text-[#6B5344] truncate">
                {activeVariant?.label}
                {needsModal ? ' · Customizable' : ''}
              </p>
            </div>

            {!product.inStock ? (
              <span className="text-xs font-medium text-[#6B5344] whitespace-nowrap">
                Restocking
              </span>
            ) : !needsModal && simpleKeyMatch ? (
              <div className="inline-flex items-center rounded-lg border-2 border-[#D97706] bg-[#FFFBEB] overflow-hidden shrink-0">
                <button
                  type="button"
                  aria-label={`Decrease quantity of ${product.name}`}
                  onClick={() => updateQuantity(simpleKeyMatch.cartKey, -1)}
                  className="flex h-9 w-8 items-center justify-center text-[#B45309] hover:bg-[#FEF3C7] active:scale-90 transition-transform cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[24px] text-center text-xs font-bold text-[#291B12] tabular-nums">
                  {simpleKeyMatch.quantity}
                </span>
                <button
                  type="button"
                  aria-label={`Increase quantity of ${product.name}`}
                  onClick={() => {
                    updateQuantity(simpleKeyMatch.cartKey, 1);
                    onNotify?.(`Updated ${product.name} quantity`);
                  }}
                  className="flex h-9 w-8 items-center justify-center text-[#B45309] hover:bg-[#FEF3C7] active:scale-90 transition-transform cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleQuickAdd}
                className="inline-flex h-9 items-center gap-1 rounded-lg border-2 border-[#D97706] bg-[#FFFBF5] px-4 text-xs font-bold text-[#B45309] hover:bg-[#D97706] hover:text-white active:scale-[0.95] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{totalQty > 0 ? `ADD (${totalQty})` : 'ADD +'}</span>
              </button>
            )}
          </div>
        </div>
      </article>
    </>
  );
};
