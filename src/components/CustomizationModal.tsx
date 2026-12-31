import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { Gift, Minus, Plus, Star, X } from 'lucide-react';
import type { CakeOptions, CartItem, JuiceOptions, Product } from '../types.ts';
import { useStore } from '../store/useStore.ts';
import { formatINR } from '../lib/format.ts';
import { FoodImage, VegMark } from './VegMark.tsx';
import { triggerHaptic } from '../utils/haptics.ts';

const CAKE_SLOTS = [
  'Express (60–90 mins)',
  'Today, 4:00 PM – 6:00 PM',
  'Today, 6:30 PM – 8:30 PM',
  'Tomorrow, 10:00 AM – 12:00 PM',
  'Tomorrow, 5:00 PM – 7:00 PM',
];

interface CustomizationModalProps {
  product: Product | null;
  editingItem?: CartItem | null;
  onClose: () => void;
  onAdded?: (msg: string) => void;
}

export const CustomizationModal: React.FC<CustomizationModalProps> = ({
  product,
  editingItem,
  onClose,
  onAdded,
}) => {
  const dragControls = useDragControls();
  const { addToCart, replaceCartItem, setCartOpen } = useStore();
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [qty, setQty] = useState(1);
  const [ice, setIce] = useState<JuiceOptions['ice']>('Less Ice');
  const [sugar, setSugar] = useState<JuiceOptions['sugar']>('Regular Sugar');
  const [eggless, setEggless] = useState(true);
  const [cakeMessage, setCakeMessage] = useState('');
  const [preferredSlot, setPreferredSlot] = useState(CAKE_SLOTS[0]);
  const [giftWrap, setGiftWrap] = useState(false);
  const [kitchenNote, setKitchenNote] = useState('');

  useEffect(() => {
    if (product) {
      const firstInStock =
        product.variants.find((v) => v.inStock !== false) || product.variants[0];
      setSelectedVariantId(editingItem?.variantId || firstInStock?.id || '');
      setQty(editingItem?.quantity || 1);
      setIce(editingItem?.juiceOptions?.ice || 'Less Ice');
      setSugar(editingItem?.juiceOptions?.sugar || 'Regular Sugar');
      setEggless(editingItem?.cakeOptions?.eggless ?? true);
      setCakeMessage(editingItem?.cakeOptions?.message || '');
      setPreferredSlot(editingItem?.cakeOptions?.preferredSlot || CAKE_SLOTS[0]);
      setGiftWrap(Boolean(editingItem?.giftWrap));
      setKitchenNote(editingItem?.kitchenNote || '');
    }
  }, [product, editingItem]);

  const variant =
    product?.variants.find((v) => v.id === selectedVariantId) ||
    product?.variants[0];

  const showGiftWrap =
    product?.customizationKind === 'weight' ||
    product?.categorySlug === 'assorted-sweets-box';

  const unitTotal = (variant?.price || 0) + (showGiftWrap && giftWrap ? 25 : 0);

  const handleAdd = () => {
    if (!product || !variant) return;
    triggerHaptic(12);
    const juiceOpts: JuiceOptions | undefined =
      product.customizationKind === 'juice' ? { ice, sugar } : undefined;
    const cakeOpts: CakeOptions | undefined =
      product.customizationKind === 'cake'
        ? { eggless, message: cakeMessage.trim(), preferredSlot }
        : undefined;
    const extras = {
      giftWrap: showGiftWrap ? giftWrap : false,
      kitchenNote: kitchenNote.trim() || undefined,
    };

    if (editingItem) {
      replaceCartItem(editingItem.cartKey, product, variant, qty, juiceOpts, cakeOpts, extras);
      onAdded?.(`Updated ${product.name} (${variant.label})`);
    } else {
      addToCart(product, variant, qty, juiceOpts, cakeOpts, extras);
      onAdded?.(`Added ${product.name} (${variant.label}) to cart`);
    }
    onClose();
    setCartOpen(true);
  };

  return (
    <AnimatePresence>
      {product && variant && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#1D120B]/55 backdrop-blur-[3px]"
          />

          <motion.div
            initial={{ y: '100%', opacity: 0.9 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 32, stiffness: 360 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) onClose();
            }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-[#FFFBF5] shadow-2xl border border-[#291B12]/10"
          >
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="sm:hidden flex shrink-0 touch-none items-center justify-center pt-2.5 pb-2 bg-[#FFFBF5] cursor-grab active:cursor-grabbing select-none"
            >
              <div className="h-1.5 w-11 rounded-full bg-[#291B12]/20" />
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close customization"
              className="absolute top-3 right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-[#FFFBF5]/95 text-[#291B12] shadow-md hover:bg-white active:scale-95 transition-transform cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="overflow-y-auto overscroll-contain flex-1">
              <div className="aspect-[16/9] w-full bg-[#F7EFE2]">
                <FoodImage
                  src={product.image}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex items-center gap-2 text-xs text-[#6B5344]">
                  <VegMark size="sm" showLabel />
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#291B12] tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    {product.rating.toFixed(1)} ({product.reviewsCount})
                  </span>
                  {product.shelfLife && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{product.shelfLife}</span>
                    </>
                  )}
                </div>

                <h2 className="mt-2 font-display text-2xl font-semibold text-[#291B12]">
                  {product.name}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#6B5344]">
                  {product.description}
                </p>

                {/* Variant / Weight / Size selector */}
                <div className="mt-5">
                  <h3 className="text-xs font-semibold text-[#291B12] mb-2.5">
                    {product.customizationKind === 'juice'
                      ? 'Choose Glass Size'
                      : product.customizationKind === 'weight'
                      ? 'Choose Weight / Pack'
                      : 'Select Option'}
                  </h3>
                  <div className="grid grid-cols-1 gap-2">
                    {product.variants.map((v) => {
                      const active = v.id === variant.id;
                      const soldOut = v.inStock === false;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={soldOut}
                          onClick={() => setSelectedVariantId(v.id)}
                          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            active
                              ? 'border-[#D97706] bg-[#FEF3C7]/60'
                              : 'border-[#291B12]/12 bg-white hover:border-[#291B12]/30'
                          }`}
                        >
                          <span className="text-sm font-medium text-[#291B12]">
                            {v.label}
                            {soldOut && (
                              <span className="ml-2 text-xs text-red-700 font-semibold">
                                Out of stock
                              </span>
                            )}
                          </span>
                          <span className="text-sm font-bold text-[#291B12] tabular-nums">
                            {formatINR(v.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Gift wrap option for sweets / namkeens / biscuits */}
                {showGiftWrap && (
                  <div className="mt-4 flex items-center justify-between rounded-xl border border-[#BE185D]/20 bg-[#FDF2F8]/70 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Gift className="h-4 w-4 text-[#BE185D] shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-[#291B12]">
                          Festive Gift Wrap & Ribbon
                        </p>
                        <p className="text-xs text-[#6B5344]">
                          Add satin ribbon & greeting card (+₹25 / box)
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={giftWrap}
                      onClick={() => setGiftWrap((v) => !v)}
                      className={`relative h-6 w-11 rounded-full transition-colors cursor-pointer shrink-0 ${
                        giftWrap ? 'bg-[#BE185D]' : 'bg-[#291B12]/25'
                      }`}
                    >
                      <span
                        className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                          giftWrap ? 'translate-x-[22px]' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {/* Juice customization */}
                {product.customizationKind === 'juice' && (
                  <div className="mt-5 space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold text-[#291B12] mb-2">
                        Ice Preference
                      </h3>
                      <div className="grid grid-cols-3 gap-2">
                        {(['No Ice', 'Less Ice', 'Regular Ice'] as const).map(
                          (opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setIce(opt)}
                              className={`rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                ice === opt
                                  ? 'border-[#16A34A] bg-[#16A34A] text-white'
                                  : 'border-[#291B12]/15 bg-white text-[#291B12] hover:bg-[#F7EFE2]'
                              }`}
                            >
                              {opt}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#291B12] mb-2">
                        Sweetness Level
                      </h3>
                      <div className="grid grid-cols-3 gap-2">
                        {(['No Sugar', 'Less Sugar', 'Regular Sugar'] as const).map(
                          (opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setSugar(opt)}
                              className={`rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                sugar === opt
                                  ? 'border-[#16A34A] bg-[#16A34A] text-white'
                                  : 'border-[#291B12]/15 bg-white text-[#291B12] hover:bg-[#F7EFE2]'
                              }`}
                            >
                              {opt}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Cake customization */}
                {product.customizationKind === 'cake' && (
                  <div className="mt-5 space-y-4">
                    <div className="flex items-center justify-between rounded-xl border border-[#291B12]/12 bg-white px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-[#291B12]">
                          100% Eggless Preparation
                        </p>
                        <p className="text-xs text-[#6B5344]">
                          Baked fresh without egg in our vegetarian kitchen
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={eggless}
                        onClick={() => setEggless((v) => !v)}
                        className={`relative h-6 w-11 rounded-full transition-colors cursor-pointer ${
                          eggless ? 'bg-[#15803D]' : 'bg-[#291B12]/25'
                        }`}
                      >
                        <span
                          className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                            eggless ? 'translate-x-[22px]' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>
                    <div>
                      <label
                        htmlFor="cake-message"
                        className="block text-xs font-semibold text-[#291B12] mb-1.5"
                      >
                        Message on Cake (Optional)
                      </label>
                      <input
                        id="cake-message"
                        type="text"
                        maxLength={50}
                        value={cakeMessage}
                        onChange={(e) => setCakeMessage(e.target.value)}
                        placeholder="e.g., Happy Birthday Sravani"
                        className="w-full rounded-lg border border-[#291B12]/15 bg-white px-3.5 py-2.5 text-sm text-[#291B12] placeholder:text-[#6B5344]/70 focus:border-[#D97706] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="cake-slot"
                        className="block text-xs font-semibold text-[#291B12] mb-1.5"
                      >
                        Preferred Delivery Slot
                      </label>
                      <select
                        id="cake-slot"
                        value={preferredSlot}
                        onChange={(e) => setPreferredSlot(e.target.value)}
                        className="w-full rounded-lg border border-[#291B12]/15 bg-white px-3 py-2.5 text-sm text-[#291B12] focus:border-[#D97706] focus:outline-none"
                      >
                        {CAKE_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Item-level kitchen / gift note */}
                <div className="mt-5">
                  <label
                    htmlFor="kitchen-note"
                    className="block text-xs font-semibold text-[#291B12] mb-1.5"
                  >
                    Kitchen or Gift Note (Optional)
                  </label>
                  <input
                    id="kitchen-note"
                    type="text"
                    maxLength={120}
                    value={kitchenNote}
                    onChange={(e) => setKitchenNote(e.target.value)}
                    placeholder="e.g., pack separately, write 'From Family'"
                    className="w-full rounded-lg border border-[#291B12]/15 bg-white px-3.5 py-2 text-xs text-[#291B12] placeholder:text-[#6B5344]/70 focus:border-[#D97706] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Sticky purchase footer */}
            <div className="flex items-center gap-3 border-t border-[#291B12]/10 bg-white px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="inline-flex items-center rounded-xl border border-[#291B12]/20 bg-[#FFFBF5] select-none">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setQty((q) => Math.max(1, q - 1));
                  }}
                  aria-label="Decrease quantity"
                  className="flex h-11 w-11 items-center justify-center text-[#291B12] hover:bg-[#F7EFE2] active:scale-90 transition-transform cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-[28px] text-center text-sm font-bold tabular-nums">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setQty((q) => Math.min(25, q + 1));
                  }}
                  aria-label="Increase quantity"
                  className="flex h-11 w-11 items-center justify-center text-[#291B12] hover:bg-[#F7EFE2] active:scale-90 transition-transform cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                disabled={!product.inStock || variant.inStock === false}
                onClick={handleAdd}
                className="flex-1 h-11 rounded-xl bg-[#D97706] text-sm font-bold text-white hover:bg-[#B45309] disabled:opacity-50 active:scale-[0.98] transition-all tabular-nums cursor-pointer select-none"
              >
                {product.inStock
                  ? `${editingItem ? 'Update Item' : 'Add to Cart'} · ${formatINR(unitTotal * qty)}`
                  : 'Currently Unavailable'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
