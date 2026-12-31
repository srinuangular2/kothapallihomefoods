import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CakeSlice,
  Citrus,
  Cookie,
  Flame,
  Gift,
  Heart,
  MessageCircle,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  CartItem,
  Category,
  CategorySlug,
  Coupon,
  DeliveryZone,
  Order,
  Product,
  ProductTag,
} from './types.ts';
import {
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_ZONES,
  STORE_INFO,
} from './data/seed.ts';
import { useStore } from './store/useStore.ts';
import { buildWhatsAppUrl, formatINR } from './lib/format.ts';
import { Header } from './components/Header.tsx';
import { BottomNav } from './components/BottomNav.tsx';
import { BottomSheet } from './components/BottomSheet.tsx';
import { HeroCarousel } from './components/HeroCarousel.tsx';
import { NewYearOffersBanner } from './components/NewYearOffersBanner.tsx';
import { ProductCard } from './components/ProductCard.tsx';
import { CustomizationModal } from './components/CustomizationModal.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { OrdersView } from './components/OrdersView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { AdminPartnerApp } from './components/admin/AdminPartnerApp.tsx';
import {
  CustomerReviewsAndAbout,
  type PublicReview,
} from './components/CustomerReviewsAndAbout.tsx';
import { Footer } from './components/Footer.tsx';
import { WhatsAppFab } from './components/WhatsAppFab.tsx';
import { OfflineIndicator } from './components/PWAControls.tsx';
import { triggerHaptic } from './utils/haptics.ts';

const FILTER_TAGS: ProductTag[] = [
  'Bestseller',
  'Fresh Juice',
  'Gift Box',
  'Sugar-Free',
  'Fresh Today',
  'Eggless',
];

function getCategoryMeta(slug: CategorySlug) {
  switch (slug) {
    case 'desserts-sweets':
      return { icon: Sparkles, color: 'text-[#D97706]', bg: 'bg-[#FEF3C7]' };
    case 'assorted-sweets-box':
      return { icon: Gift, color: 'text-[#BE185D]', bg: 'bg-[#FCE7F3]' };
    case 'snacks':
      return { icon: Flame, color: 'text-[#C2410C]', bg: 'bg-[#FFEDD5]' };
    case 'drinks-juice-bar':
      return { icon: Citrus, color: 'text-[#16A34A]', bg: 'bg-[#DCFCE7]' };
    case 'namkeens':
      return { icon: UtensilsCrossed, color: 'text-[#92400E]', bg: 'bg-[#FEF3C7]' };
    case 'biscuits':
      return { icon: Cookie, color: 'text-[#7F1D1D]', bg: 'bg-[#FEE2E2]' };
    case 'special-cakes':
      return { icon: CakeSlice, color: 'text-[#BE185D]', bg: 'bg-[#FDF2F8]' };
    case 'combos':
      return { icon: Heart, color: 'text-[#65A30D]', bg: 'bg-[#ECFCCB]' };
    default:
      return { icon: Sparkles, color: 'text-[#D97706]', bg: 'bg-[#FEF3C7]' };
  }
}

export default function App() {
  const {
    activeView,
    setActiveView,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    cart,
    setCartOpen,
  } = useStore();

  const [categories, setCategories] = useState<Category[]>(SEED_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [coupons, setCoupons] = useState<Coupon[]>(SEED_COUPONS);
  const [zones, setZones] = useState<DeliveryZone[]>(SEED_ZONES);
  const [orders, setOrders] = useState<Order[]>(SEED_ORDERS);
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [customizing, setCustomizing] = useState<Product | null>(null);
  const [editingCartItem, setEditingCartItem] = useState<CartItem | null>(null);
  const [selectedTag, setSelectedTag] = useState<ProductTag | 'all'>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc'>('popular');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [bootRes, ordRes, revRes] = await Promise.all([
        fetch('/api/bootstrap'),
        fetch('/api/orders'),
        fetch('/api/reviews'),
      ]);
      if (bootRes.ok) {
        const boot = await bootRes.json();
        setCategories(boot.categories);
        setProducts(boot.products);
        setCoupons(boot.coupons);
        setZones(boot.deliveryZones);
      }
      if (ordRes.ok) {
        setOrders(await ordRes.json());
      }
      if (revRes.ok) {
        setReviews(await revRes.json());
      }
    } catch {
      // Retain cached / bundled seed data seamlessly offline
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Browser back/forward sync
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname.startsWith('/admin')) {
        setActiveView('admin');
      } else if (window.location.pathname === '/checkout') {
        setActiveView('checkout');
      } else {
        setActiveView('home');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [setActiveView]);

  // Live SSE updates
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/events');
      es.addEventListener('order_created', (e) => {
        const created = JSON.parse((e as MessageEvent).data) as Order;
        setOrders((prev) =>
          prev.some((o) => o.id === created.id) ? prev : [created, ...prev]
        );
      });
      es.addEventListener('order_updated', (e) => {
        const updated = JSON.parse((e as MessageEvent).data) as Order;
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      });
      es.addEventListener('catalog_updated', () => {
        loadAll();
      });
      es.addEventListener('coupons_updated', (e) => {
        setCoupons(JSON.parse((e as MessageEvent).data) as Coupon[]);
      });
      es.addEventListener('zones_updated', (e) => {
        setZones(JSON.parse((e as MessageEvent).data) as DeliveryZone[]);
      });
    } catch {
      // SSE unsupported or offline
    }
    return () => es?.close();
  }, [loadAll]);

  const bestsellers = useMemo(
    () => products.filter((p) => p.featured || p.tags.includes('Bestseller')).slice(0, 6),
    [products]
  );

  const freshJuices = useMemo(
    () => products.filter((p) => p.categorySlug === 'drinks-juice-bar').slice(0, 6),
    [products]
  );

  const filteredMenu = useMemo(() => {
    let list = products;
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.categorySlug === selectedCategory);
    }
    if (selectedTag !== 'all') {
      list = list.filter((p) => p.tags.includes(selectedTag));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    } else {
      list = [...list].sort((a, b) => b.rating - a.rating);
    }
    return list;
  }, [products, selectedCategory, selectedTag, searchQuery, sortBy]);

  const handleBrowseCategory = (slug: CategorySlug) => {
    triggerHaptic(8);
    setSelectedCategory(slug);
    setSelectedTag('all');
    setActiveView('menu');
  };

  const handleSearchSubmit = () => {
    setSelectedCategory('all');
    setSelectedTag('all');
    setActiveView('menu');
  };

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const cartSubtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const activeFilterCount =
    (selectedTag !== 'all' ? 1 : 0) + (sortBy !== 'popular' ? 1 : 0);

  if (activeView === 'admin') {
    return (
      <AdminPartnerApp
        onBackToStore={() => {
          loadAll();
          setActiveView('home');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#FFFBF5] text-[#291B12]">
      <OfflineIndicator />
      <Header
        zones={zones}
        onBrowseCategory={handleBrowseCategory}
        onSearchSubmit={handleSearchSubmit}
        searchInputRef={searchInputRef}
      />

      {/* Desktop horizontal category pill bar (hidden on mobile Home where circular carousel shines; shown on Menu) */}
      {(activeView === 'home' || activeView === 'menu') && (
        <div
          className={`${
            activeView === 'home'
              ? 'hidden md:block'
              : 'block pt-[calc(104px+env(safe-area-inset-top))] md:pt-0'
          } border-b border-[#291B12]/8 bg-white/85 backdrop-blur-sm`}
        >
          <div className="mx-auto max-w-7xl px-4 py-2.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory scroll-px-4 no-scrollbar">
              {categories.map((cat) => {
                const { icon: Icon, color, bg } = getCategoryMeta(cat.slug);
                const active = activeView === 'menu' && selectedCategory === cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleBrowseCategory(cat.slug)}
                    className={`snap-start inline-flex min-h-[38px] items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-95 select-none ${
                      active
                        ? 'border-[#D97706] bg-[#FEF3C7] text-[#291B12] shadow-sm'
                        : 'border-[#291B12]/10 bg-white text-[#291B12] hover:border-[#D97706]/50 hover:bg-[#FFFBF5]'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full ${bg} ${color}`}
                    >
                      <Icon className="h-3 w-3" />
                    </span>
                    {cat.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <main
        className={`flex-1 w-full overflow-x-clip pb-[calc(80px+env(safe-area-inset-bottom))] md:pb-0 ${
          activeView === 'menu' ? 'pt-0' : 'pt-[calc(104px+env(safe-area-inset-top))] md:pt-0'
        }`}
      >
        <AnimatePresence mode="wait">
          {activeView === 'home' && (
            <motion.div
              key="view-home"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
            >
              <HeroCarousel onBrowseCategory={handleBrowseCategory} />

              <NewYearOffersBanner
                coupons={coupons}
                onBrowseCategory={handleBrowseCategory}
                onNotify={showToast}
              />

              {/* Mobile: Circular Category Momentum Snap Carousel (< md only) */}
              <section className="md:hidden pt-4 pb-1" aria-label="Shop by category">
                <div className="flex items-center justify-between px-4 mb-2.5">
                  <h2 className="font-sans text-[15px] font-extrabold tracking-tight text-[#291B12]">
                    What's on your mind?
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setSelectedCategory('all');
                      setActiveView('menu');
                    }}
                    className="text-xs font-bold text-[#B45309] min-h-[32px] px-1 cursor-pointer"
                  >
                    See all
                  </button>
                </div>
                <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 no-scrollbar px-4 pb-2">
                  {categories.map((cat) => {
                    const { icon: Icon, color, bg } = getCategoryMeta(cat.slug);
                    return (
                      <button
                        key={`circle-${cat.id}`}
                        type="button"
                        onClick={() => handleBrowseCategory(cat.slug)}
                        className="snap-start flex flex-col items-center gap-1.5 w-[72px] shrink-0 active:scale-95 transition-transform duration-100 select-none cursor-pointer"
                      >
                        <span
                          className={`flex h-16 w-16 items-center justify-center rounded-full ${bg} ${color} ring-2 ring-white shadow-sm`}
                        >
                          <Icon className="h-7 w-7" />
                        </span>
                        <span className="text-[11px] font-semibold text-[#291B12] text-center leading-tight line-clamp-2">
                          {cat.shortName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Bestsellers: Mobile Horizontal Snap Carousel / Desktop 3-Col Grid */}
              <section className="mx-auto max-w-7xl pt-6 md:pt-10 md:px-6 lg:px-8">
                <div className="flex items-end justify-between gap-4 px-4 md:px-0 mb-4 md:mb-6">
                  <div>
                    <h2 className="font-display text-xl sm:text-3xl font-semibold text-[#291B12]">
                      Bestsellers in Rajahmundry
                    </h2>
                    <p className="mt-0.5 md:mt-1 text-xs md:text-sm text-[#6B5344]">
                      Pure cow ghee, fresh nuts & real seasonal fruit.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setSelectedCategory('all');
                      setSelectedTag('all');
                      setActiveView('menu');
                    }}
                    className="text-xs md:text-sm font-bold text-[#B45309] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    View all →
                  </button>
                </div>

                {loadingCatalog ? (
                  <>
                    {/* Mobile shimmer rail skeleton */}
                    <div className="flex md:hidden gap-3 overflow-hidden px-4 pb-2">
                      {Array.from({ length: 3 }).map((_, idx) => (
                        <div
                          key={`mob-skel-${idx}`}
                          className="w-[176px] shrink-0 rounded-2xl border border-[#291B12]/8 bg-white overflow-hidden"
                        >
                          <div className="aspect-[4/3] animate-shimmer" />
                          <div className="p-3 space-y-2">
                            <div className="h-3 w-12 rounded animate-shimmer" />
                            <div className="h-3.5 w-4/5 rounded animate-shimmer" />
                            <div className="h-8 w-full rounded-xl animate-shimmer mt-2" />
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* Desktop shimmer grid skeleton */}
                    <div className="hidden md:grid grid-cols-2 gap-6 lg:grid-cols-3">
                      {Array.from({ length: 6 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-[#291B12]/8 bg-white overflow-hidden"
                        >
                          <div className="aspect-[4/3] animate-shimmer" />
                          <div className="p-4 space-y-2.5">
                            <div className="h-3 w-20 rounded animate-shimmer" />
                            <div className="h-4 w-3/4 rounded animate-shimmer" />
                            <div className="h-3 w-full rounded animate-shimmer" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Mobile snap carousel with peek card */}
                    <div className="flex md:hidden gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 no-scrollbar px-4 pb-2">
                      {bestsellers.map((product) => (
                        <div key={`rail-${product.id}`} className="snap-start w-[176px] shrink-0 flex">
                          <ProductCard
                            product={product}
                            mobileLayout="rail"
                            onCustomize={(p) => {
                              setEditingCartItem(null);
                              setCustomizing(p);
                            }}
                            onNotify={showToast}
                          />
                        </div>
                      ))}
                    </div>
                    {/* Desktop grid intact */}
                    <div className="hidden md:grid grid-cols-2 gap-6 lg:grid-cols-3">
                      {bestsellers.map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          onCustomize={(p) => {
                            setEditingCartItem(null);
                            setCustomizing(p);
                          }}
                          onNotify={showToast}
                        />
                      ))}
                    </div>
                  </>
                )}
              </section>

              {/* Mobile-only Fresh Juices Horizontal Snap Carousel */}
              {freshJuices.length > 0 && (
                <section className="md:hidden pt-7" aria-label="Fresh Juices">
                  <div className="flex items-end justify-between gap-4 px-4 mb-3">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[#291B12]">
                        Fresh Juice Bar
                      </h2>
                      <p className="text-xs text-[#6B5344]">
                        Chilled seasonal fruit juices & badam milk.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBrowseCategory('drinks-juice-bar')}
                      className="text-xs font-bold text-[#15803D] whitespace-nowrap cursor-pointer"
                    >
                      Explore →
                    </button>
                  </div>
                  <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 no-scrollbar px-4 pb-2">
                    {freshJuices.map((product) => (
                      <div key={`juice-${product.id}`} className="snap-start w-[176px] shrink-0 flex">
                        <ProductCard
                          product={product}
                          mobileLayout="rail"
                          onCustomize={(p) => {
                            setEditingCartItem(null);
                            setCustomizing(p);
                          }}
                          onNotify={showToast}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Mid-Page Colorful Bento Promo Cards (cleanly stacked on mobile, 3-col grid on desktop) */}
              <section className="mx-auto max-w-7xl px-4 pt-8 md:pt-12 md:px-6 lg:px-8">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
                  <button
                    type="button"
                    onClick={() => handleBrowseCategory('combos')}
                    className="w-full min-w-0 group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#14532D] via-[#16A34A] to-[#65A30D] p-5 md:p-6 text-left text-white shadow-sm md:hover:-translate-y-0.5 md:hover:shadow-lg active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <p className="text-[11px] font-semibold text-[#ECFCCB]">
                      Value Party Packs
                    </p>
                    <h3 className="mt-1.5 font-display text-xl md:text-2xl font-semibold leading-snug">
                      Evening Snack + Juice Combos
                    </h3>
                    <p className="mt-1.5 md:mt-2 text-xs text-white/85">
                      Save up to 15% on crispy mixtures paired with chilled fruit juices.
                    </p>
                    <span className="mt-3 md:mt-4 inline-block text-xs font-bold underline">
                      Explore Combos →
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedTag('Sugar-Free');
                      setActiveView('menu');
                    }}
                    className="w-full min-w-0 group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#D97706] p-5 md:p-6 text-left text-white shadow-sm md:hover:-translate-y-0.5 md:hover:shadow-lg active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <p className="text-[11px] font-semibold text-[#FDE68A]">
                      Thoughtful Indulgence
                    </p>
                    <h3 className="mt-1.5 font-display text-xl md:text-2xl font-semibold leading-snug">
                      Sugar-Free & Dry Fruit Specials
                    </h3>
                    <p className="mt-1.5 md:mt-2 text-xs text-white/85">
                      Pure nut & date confections tailored for wellness gifting.
                    </p>
                    <span className="mt-3 md:mt-4 inline-block text-xs font-bold underline">
                      Shop Specials →
                    </span>
                  </button>

                  <a
                    href={buildWhatsAppUrl(STORE_INFO.whatsappNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full min-w-0 group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#831843] via-[#BE185D] to-[#E11D48] p-5 md:p-6 text-left text-white shadow-sm md:hover:-translate-y-0.5 md:hover:shadow-lg active:scale-[0.98] transition-all"
                  >
                    <p className="text-[11px] font-semibold text-[#FCE7F3]">
                      Gifting Made Easy
                    </p>
                    <h3 className="mt-1.5 font-display text-xl md:text-2xl font-semibold leading-snug">
                      Send Mithai to Family
                    </h3>
                    <p className="mt-1.5 md:mt-2 text-xs text-white/85">
                      Ribbon-wrapped wedding return gifts & custom boxes via WhatsApp.
                    </p>
                    <span className="mt-3 md:mt-4 inline-flex items-center gap-1.5 text-xs font-bold underline">
                      <MessageCircle className="h-3.5 w-3.5" />
                      Order on WhatsApp →
                    </span>
                  </a>
                </div>
              </section>

              <CustomerReviewsAndAbout
                reviews={reviews}
                onReviewAdded={(rev) => setReviews((prev) => [rev, ...prev])}
                onBrowseCategory={handleBrowseCategory}
                onNotify={showToast}
              />
            </motion.div>
          )}

          {activeView === 'menu' && (
            <motion.section
              key="view-menu"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.2 }}
              className="mx-auto max-w-7xl px-4 py-5 md:py-8 sm:px-6 lg:px-8 pb-6 md:pb-12"
            >
              <div className="flex items-end justify-between gap-3 md:gap-4 border-b border-[#291B12]/10 pb-3.5 md:pb-6">
                <div className="min-w-0">
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#291B12] truncate">
                    {selectedCategory === 'all'
                      ? 'Complete Menu'
                      : categories.find((c) => c.slug === selectedCategory)?.name || 'Menu'}
                  </h1>
                  <p className="mt-0.5 md:mt-1 text-xs md:text-sm text-[#6B5344]">
                    {filteredMenu.length} items · 100% pure vegetarian
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="hidden md:block relative w-64">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B5344]" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      enterKeyHint="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search sweets, juices, snacks..."
                      className="w-full min-h-[44px] rounded-xl border border-[#291B12]/15 bg-white py-2 pr-3 pl-9 text-sm focus:border-[#D97706] focus:outline-none"
                    />
                  </div>

                  {/* Mobile Filter & Sort Bottom Sheet Trigger */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setFilterSheetOpen(true);
                    }}
                    className={`md:hidden inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold active:scale-95 transition-transform select-none cursor-pointer ${
                      activeFilterCount > 0
                        ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                        : 'border-[#291B12]/15 bg-white text-[#291B12]'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  </button>

                  {/* Desktop sort dropdown */}
                  <div className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#291B12]/15 bg-white px-3 py-2.5 text-xs font-medium">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#6B5344]" />
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as 'popular' | 'price-asc' | 'price-desc')
                      }
                      aria-label="Sort products"
                      className="bg-transparent text-xs font-semibold text-[#291B12] focus:outline-none cursor-pointer"
                    >
                      <option value="popular">Top Rated</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* All Categories + Tag filters */}
              <div className="mt-3 md:mt-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setSelectedCategory('all');
                    setSelectedTag('all');
                  }}
                  className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap select-none active:scale-95 transition-transform ${
                    selectedCategory === 'all' && selectedTag === 'all'
                      ? 'bg-[#291B12] text-white'
                      : 'bg-[#F7EFE2] text-[#6B5344] hover:text-[#291B12]'
                  }`}
                >
                  All Items
                </button>
                {FILTER_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      setSelectedTag((prev) => (prev === tag ? 'all' : tag));
                    }}
                    className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap select-none active:scale-95 transition-transform ${
                      selectedTag === tag
                        ? 'bg-[#BE185D] text-white'
                        : 'bg-[#F7EFE2] text-[#6B5344] hover:text-[#291B12]'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              {loadingCatalog ? (
                <>
                  {/* Mobile shimmer horizontal list cards */}
                  <div className="mt-3 md:hidden divide-y divide-[#291B12]/10">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <div key={`ml-skel-${idx}`} className="flex items-start justify-between gap-4 py-4">
                        <div className="flex-1 space-y-2">
                          <div className="h-3.5 w-16 rounded animate-shimmer" />
                          <div className="h-4 w-3/4 rounded animate-shimmer" />
                          <div className="h-4 w-24 rounded animate-shimmer" />
                          <div className="h-3 w-full rounded animate-shimmer" />
                        </div>
                        <div className="h-28 w-28 shrink-0 rounded-2xl animate-shimmer" />
                      </div>
                    ))}
                  </div>
                  {/* Desktop shimmer grid */}
                  <div className="hidden md:grid mt-6 grid-cols-2 gap-6 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={`dg-skel-${idx}`}
                        className="rounded-2xl border border-[#291B12]/8 bg-white overflow-hidden"
                      >
                        <div className="aspect-[4/3] animate-shimmer" />
                        <div className="p-4 space-y-2.5">
                          <div className="h-3 w-20 rounded animate-shimmer" />
                          <div className="h-4 w-3/4 rounded animate-shimmer" />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : filteredMenu.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="font-display text-xl font-semibold text-[#291B12]">
                    No items match your filters
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedTag('all');
                      setSearchQuery('');
                    }}
                    className="mt-4 min-h-[44px] rounded-xl bg-[#D97706] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="mt-2 md:mt-6 flex flex-col md:grid md:grid-cols-2 md:gap-6 lg:grid-cols-3">
                  {filteredMenu.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      mobileLayout="list"
                      onCustomize={(p) => {
                        setEditingCartItem(null);
                        setCustomizing(p);
                      }}
                      onNotify={showToast}
                    />
                  ))}
                </div>
              )}
            </motion.section>
          )}

          {activeView === 'checkout' && (
            <motion.div
              key="view-checkout"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.2 }}
            >
              <CheckoutView
                coupons={coupons}
                zones={zones}
                onOrderPlaced={(order) => {
                  triggerHaptic(18);
                  setOrders((prev) =>
                    prev.some((o) => o.id === order.id) ? prev : [order, ...prev]
                  );
                  showToast(`Order ${order.orderNumber} confirmed — preparing fresh!`);
                }}
              />
            </motion.div>
          )}

          {activeView === 'orders' && (
            <motion.div
              key="view-orders"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.2 }}
            >
              <OrdersView
                orders={orders}
                products={products}
                onOrderRated={(orderId, rating) =>
                  setOrders((prev) =>
                    prev.map((o) => (o.id === orderId ? { ...o, customerRating: rating } : o))
                  )
                }
                onNotify={showToast}
              />
            </motion.div>
          )}

          {activeView === 'profile' && (
            <motion.div
              key="view-profile"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.2 }}
            >
              <ProfileView
                zones={zones}
                coupons={coupons}
                products={products}
                onNotify={showToast}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Footer />

      {/* Mobile floating sticky cart pill directly above 4-tab BottomNav */}
      <AnimatePresence>
        {cartCount > 0 && activeView !== 'checkout' && (
          <motion.div
            initial={{ y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 28, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 360 }}
            className="fixed right-4 left-4 bottom-above-nav z-40 md:hidden"
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setCartOpen(true);
              }}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-[#15803D] px-4 py-3 text-sm font-bold text-white shadow-xl shadow-[#15803D]/30 active:scale-[0.98] transition-transform select-none cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 tabular-nums">
                <ShoppingBag className="h-4.5 w-4.5 shrink-0" />
                <span>
                  {cartCount} {cartCount === 1 ? 'item' : 'items'} | {formatINR(cartSubtotal)}
                </span>
              </span>
              <span className="text-[#FDE68A] whitespace-nowrap">View Cart →</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <WhatsAppFab
        whatsappNumber={STORE_INFO.whatsappNumber}
        hideOnMobile={cartCount > 0 || activeView === 'checkout'}
      />

      <BottomNav />

      {/* Mobile Filter & Sort Bottom Sheet */}
      <BottomSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter & Sort Menu"
        subtitle="Personalize Sri Kothapalli sweets, snacks & juices"
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setSelectedTag('all');
                setSortBy('popular');
              }}
              className="min-h-[46px] rounded-xl border border-[#291B12]/20 bg-white px-5 text-sm font-semibold text-[#291B12] active:scale-95 transition-transform cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setFilterSheetOpen(false);
              }}
              className="flex-1 min-h-[46px] rounded-xl bg-[#D97706] text-sm font-bold text-white active:scale-[0.98] transition-transform cursor-pointer"
            >
              Show {filteredMenu.length} Items
            </button>
          </div>
        }
      >
        <div className="p-5 space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#6B5344] mb-2.5">
              Sort By
            </p>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'popular', label: 'Top Rated & Popular' },
                  { id: 'price-asc', label: 'Price: Low to High' },
                  { id: 'price-desc', label: 'Price: High to Low' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setSortBy(opt.id);
                  }}
                  className={`flex min-h-[46px] items-center justify-between rounded-xl border px-4 text-sm font-semibold active:scale-[0.99] transition-all cursor-pointer ${
                    sortBy === opt.id
                      ? 'border-[#D97706] bg-[#FEF3C7]/60 text-[#291B12]'
                      : 'border-[#291B12]/10 bg-white text-[#6B5344]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {sortBy === opt.id && (
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#6B5344] mb-2.5">
              Highlights & Tags
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  setSelectedTag('all');
                }}
                className={`min-h-[40px] rounded-xl border px-4 text-xs font-bold cursor-pointer ${
                  selectedTag === 'all'
                    ? 'border-[#291B12] bg-[#291B12] text-white'
                    : 'border-[#291B12]/12 bg-white text-[#291B12]'
                }`}
              >
                All
              </button>
              {FILTER_TAGS.map((tag) => (
                <button
                  key={`fs-${tag}`}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setSelectedTag((prev) => (prev === tag ? 'all' : tag));
                  }}
                  className={`min-h-[40px] rounded-xl border px-4 text-xs font-bold cursor-pointer ${
                    selectedTag === tag
                      ? 'border-[#BE185D] bg-[#BE185D] text-white'
                      : 'border-[#291B12]/12 bg-white text-[#291B12]'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </div>
      </BottomSheet>

      <CustomizationModal
        product={customizing}
        editingItem={editingCartItem}
        onClose={() => {
          setCustomizing(null);
          setEditingCartItem(null);
        }}
        onAdded={showToast}
      />

      <CartDrawer
        coupons={coupons}
        zones={zones}
        products={products}
        onEditItem={(prod, item) => {
          setCustomizing(prod);
          setEditingCartItem(item);
        }}
      />

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-[calc(126px+env(safe-area-inset-bottom))] md:bottom-8 left-1/2 z-[80] -translate-x-1/2 rounded-xl bg-[#291B12] px-4 py-2.5 text-xs font-semibold text-[#FFFBF5] shadow-xl whitespace-nowrap max-w-[92vw] truncate"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

