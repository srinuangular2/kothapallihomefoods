import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import type { CategorySlug, DeliveryZone } from '../types.ts';
import { STORE_INFO } from '../data/seed.ts';
import { useStore } from '../store/useStore.ts';
import { buildWhatsAppUrl, formatINR } from '../lib/format.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { BottomSheet } from './BottomSheet.tsx';
import { triggerHaptic } from '../utils/haptics.ts';

const ANNOUNCEMENTS = [
  'New Year 2027 Special: Use code NEWYEAR27 for Flat 20% OFF up to ₹150 (min ₹399)',
  'Free Delivery above ₹499 in Rajahmundry · Fresh Daily Batches from Danavaipeta',
  'Bulk Wedding & Corporate Return Gifts — order directly on WhatsApp',
];

const QUICK_SEARCHES = [
  'Bellam Ghee Halwa',
  'Kaju Biscuits',
  'Mango Juice',
  'Gift Boxes',
];

interface HeaderProps {
  zones: DeliveryZone[];
  onBrowseCategory: (slug: CategorySlug) => void;
  onSearchSubmit: (query: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export const Header: React.FC<HeaderProps> = ({
  zones,
  onBrowseCategory,
  onSearchSubmit,
  searchInputRef,
}) => {
  const {
    activeView,
    setActiveView,
    cart,
    setCartOpen,
    selectedPincode,
    selectedArea,
    setLocation,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    user,
  } = useStore();

  const [tickerIdx, setTickerIdx] = useState(0);
  const [tickerVisible, setTickerVisible] = useState(true);
  const [locOpen, setLocOpen] = useState(false);
  const [mobileLocSheetOpen, setMobileLocSheetOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const locRef = useRef<HTMLDivElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const shortArea = selectedArea.split('/')[0]?.trim() || 'Danavaipeta';
  const itemCount = cart.reduce((s, i) => s + i.quantity, 0);
  const subtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

  // Sync external resets
  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  // Debounced live search update
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (localSearch !== searchQuery) {
        setSearchQuery(localSearch);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [localSearch, searchQuery, setSearchQuery]);

  // Rotating festive ticker
  useEffect(() => {
    if (!tickerVisible) return;
    const timer = window.setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % ANNOUNCEMENTS.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [tickerVisible]);

  // Close popovers on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (locRef.current && !locRef.current.contains(e.target as Node)) {
        setLocOpen(false);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const triggerQuickSearch = (term: string) => {
    setLocalSearch(term);
    setSearchQuery(term);
    setSearchFocused(false);
    onSearchSubmit(term);
  };

  const quickLinks: { label: string; active: boolean; onClick: () => void }[] = [
    {
      label: 'Sweets',
      active: activeView === 'menu' && selectedCategory === 'desserts-sweets',
      onClick: () => onBrowseCategory('desserts-sweets'),
    },
    {
      label: 'Bakery',
      active: activeView === 'menu' && selectedCategory === 'biscuits',
      onClick: () => onBrowseCategory('biscuits'),
    },
    {
      label: 'Juice Bar',
      active: activeView === 'menu' && selectedCategory === 'drinks-juice-bar',
      onClick: () => onBrowseCategory('drinks-juice-bar'),
    },
    {
      label: 'Combos',
      active: activeView === 'menu' && selectedCategory === 'combos',
      onClick: () => onBrowseCategory('combos'),
    },
    {
      label: 'Track Order',
      active: activeView === 'orders',
      onClick: () => setActiveView('orders'),
    },
    {
      label: 'Account',
      active: activeView === 'profile',
      onClick: () => setActiveView('profile'),
    },
  ];

  return (
    <>
      {/* Slim rotating announcement ticker (Desktop only) */}
      {tickerVisible && (
        <div className="hidden md:block bg-[#7F1D1D] text-[#FFFBF5]">
          <div className="mx-auto flex h-8 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 text-[11px] sm:text-xs font-medium">
            <div className="flex-1 overflow-hidden text-center">
              <AnimatePresence mode="wait">
                <motion.span
                  key={tickerIdx}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25 }}
                  className="inline-block truncate max-w-full"
                >
                  {ANNOUNCEMENTS[tickerIdx]}
                </motion.span>
              </AnimatePresence>
            </div>
            <div className="hidden sm:flex items-center gap-3.5 shrink-0">
              <a
                href={buildWhatsAppUrl(STORE_INFO.whatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#FCD34D] hover:underline whitespace-nowrap"
              >
                <MessageCircle className="h-3 w-3" />
                WhatsApp
              </a>
              <span className="text-white/30" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="inline-flex items-center gap-1 text-[#FFFBF5]/90 hover:text-[#FCD34D] transition-colors whitespace-nowrap cursor-pointer"
              >
                <ShieldCheck className="h-3 w-3" />
                Partner Admin
              </button>
              <button
                type="button"
                aria-label="Dismiss announcement"
                onClick={() => setTickerVisible(false)}
                className="opacity-75 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zomato-style Fixed Mobile App Header (safe-area aware, < 768px only) */}
      <header className="fixed top-0 right-0 left-0 z-40 border-b border-[#291B12]/10 bg-white shadow-[0_2px_12px_rgba(41,27,18,0.06)] md:hidden pt-[env(safe-area-inset-top)]">
        {/* Top Row: Location Pin + Brand + Profile */}
        <div className="flex h-[54px] items-center justify-between gap-2 px-4">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setMobileLocSheetOpen(true);
            }}
            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl pr-1 text-left active:scale-[0.98] transition-transform duration-100 select-none cursor-pointer"
            aria-label="Select delivery location"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309] ring-1 ring-[#D97706]/25">
              <MapPin className="h-4.5 w-4.5 fill-[#D97706]/20" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="flex items-center gap-1 text-[14px] font-extrabold text-[#291B12]">
                <span className="truncate max-w-[205px]">{shortArea}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-[#D97706]" />
              </span>
              <span className="block truncate text-[11px] font-medium text-[#6B5344]">
                Sri Kothapalli · {selectedPincode}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setActiveView('profile');
            }}
            aria-label="My account"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border active:scale-95 transition-transform select-none cursor-pointer ${
              activeView === 'profile'
                ? 'border-[#D97706] bg-[#FEF3C7] text-[#B45309]'
                : 'border-[#291B12]/10 bg-[#FFFBF5] text-[#291B12]'
            }`}
          >
            {user ? (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#7F1D1D] text-[11px] font-bold text-[#FCD34D]">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
            ) : (
              <User className="h-4.5 w-4.5" />
            )}
          </button>
        </div>

        {/* Bottom Row: Zomato-style rounded Search Bar + 100% Veg badge */}
        <div className="flex items-center gap-2 px-4 pb-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              triggerHaptic(8);
              setSearchQuery(localSearch);
              onSearchSubmit(localSearch);
            }}
            className="relative flex-1"
          >
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#D97706]" />
            <input
              id="mobile-header-search"
              type="search"
              enterKeyHint="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              onFocus={() => {
                if (activeView !== 'menu') {
                  setActiveView('menu');
                }
              }}
              placeholder='Search "Bellam Halwa", juices...'
              className="w-full h-10 rounded-xl border border-[#291B12]/12 bg-[#F8F5F0] pr-8 pl-9 text-[13px] font-medium text-[#291B12] placeholder:text-[#6B5344]/80 focus:border-[#D97706] focus:bg-white focus:outline-none shadow-inner"
            />
            {localSearch && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setLocalSearch('');
                  setSearchQuery('');
                }}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-[#291B12]/10 text-[#291B12]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </form>

          <span className="inline-flex h-10 shrink-0 flex-col items-center justify-center rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-2 leading-none select-none">
            <span className="text-[9px] font-extrabold tracking-tight text-[#15803D]">
              100%
            </span>
            <span className="text-[10px] font-extrabold text-[#166534]">
              VEG
            </span>
          </span>
        </div>
      </header>

      {/* Mobile Location Picker Bottom Sheet */}
      <BottomSheet
        open={mobileLocSheetOpen}
        onClose={() => setMobileLocSheetOpen(false)}
        title="Select Delivery Location"
        subtitle="Rajamahendravaram hyperlocal zones · Fresh from Danavaipeta"
      >
        <div className="p-4 space-y-2">
          {zones
            .filter((z) => z.active)
            .map((z) => {
              const active = z.pincode === selectedPincode;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setLocation(z.pincode, z.areaName);
                    setMobileLocSheetOpen(false);
                  }}
                  className={`flex w-full min-h-[56px] items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left active:scale-[0.98] transition-all cursor-pointer select-none ${
                    active
                      ? 'border-[#D97706] bg-[#FEF3C7]/60'
                      : 'border-[#291B12]/10 bg-white'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        active ? 'bg-[#D97706] text-white' : 'bg-[#F7EFE2] text-[#6B5344]'
                      }`}
                    >
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#291B12] truncate">
                        {z.areaName}
                      </p>
                      <p className="text-xs text-[#6B5344] tabular-nums">
                        {z.pincode} · ETA {z.etaMinutes} · Min {formatINR(z.minOrderValue)}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-bold text-[#15803D] tabular-nums">
                    {z.deliveryFee === 0 ? 'FREE' : formatINR(z.deliveryFee)}
                  </span>
                </button>
              );
            })}

          <div className="pt-2 border-t border-[#291B12]/10">
            <button
              type="button"
              onClick={() => {
                setMobileLocSheetOpen(false);
                setActiveView('admin');
              }}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#7F1D1D] hover:bg-[#FEF2F2] active:scale-95 transition-transform cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              Open Store Partner Admin
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Sticky main header (Desktop >= 768px only) */}
      <header className="hidden md:block sticky top-0 z-40 border-b border-[#291B12]/10 bg-[#FFFBF5]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-5 px-4 sm:px-6 lg:px-8">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Sri Kothapalli Home"
          >
            <BrandLogo size="md" variant="dark" showSubtitle />
          </button>

          {/* Interactive pin-code / area picker (desktop) */}
          <div ref={locRef} className="relative hidden lg:block shrink-0">
            <button
              type="button"
              onClick={() => setLocOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#291B12]/12 bg-white px-3 py-1.5 text-xs hover:border-[#D97706] transition-colors whitespace-nowrap cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 text-[#D97706] shrink-0" />
              <span className="text-[#6B5344]">Rajahmundry</span>
              <span className="font-semibold text-[#291B12] tabular-nums">
                ({selectedPincode})
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#6B5344]" />
            </button>

            <AnimatePresence>
              {locOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.15 }}
                  className="absolute left-0 top-full mt-2 w-72 rounded-xl border border-[#291B12]/12 bg-white p-2 shadow-xl z-50"
                >
                  <p className="px-2.5 pt-1 pb-2 text-[11px] font-semibold text-[#6B5344] border-b border-[#291B12]/8">
                    Select Delivery Area in Rajamahendravaram
                  </p>
                  <div className="mt-1 max-h-64 overflow-y-auto">
                    {zones
                      .filter((z) => z.active)
                      .map((z) => {
                        const active = z.pincode === selectedPincode;
                        return (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => {
                              setLocation(z.pincode, z.areaName);
                              setLocOpen(false);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#FEF3C7] text-[#291B12] font-semibold'
                                : 'text-[#291B12] hover:bg-[#FFFBF5]'
                            }`}
                          >
                            <span className="truncate">{z.areaName}</span>
                            <span className="ml-2 shrink-0 tabular-nums text-[#6B5344]">
                              {z.pincode} · {z.etaMinutes}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Live debounced search with quick chips */}
          <div ref={searchWrapRef} className="relative flex-1 max-w-sm hidden md:block">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSearchQuery(localSearch);
                setSearchFocused(false);
                onSearchSubmit(localSearch);
              }}
              className="relative"
            >
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B5344]" />
              <input
                ref={searchInputRef}
                type="search"
                value={localSearch}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search halwa, biscuits, juices..."
                className="w-full rounded-lg border border-[#291B12]/12 bg-white py-2 pr-3 pl-9 text-xs text-[#291B12] placeholder:text-[#6B5344]/75 focus:border-[#D97706] focus:outline-none"
              />
            </form>

            <AnimatePresence>
              {searchFocused && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.14 }}
                  className="absolute left-0 right-0 top-full mt-2 rounded-xl border border-[#291B12]/12 bg-white p-3 shadow-xl z-50"
                >
                  <p className="text-[11px] font-semibold text-[#6B5344] mb-2">
                    Popular searches
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_SEARCHES.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => triggerQuickSearch(term)}
                        className="rounded-md bg-[#F7EFE2] px-2.5 py-1 text-xs font-medium text-[#291B12] hover:bg-[#D97706] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Clean single-line quick links */}
          <nav
            aria-label="Primary navigation"
            className="hidden xl:flex items-center gap-5 text-[13px] font-medium text-[#6B5344]"
          >
            {quickLinks.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  item.active ? 'text-[#291B12] font-semibold' : 'hover:text-[#291B12]'
                }`}
              >
                {item.label}
                {item.active && (
                  <span className="absolute right-0 -bottom-[1px] left-0 h-[2px] bg-[#D97706]" />
                )}
              </button>
            ))}
          </nav>

          {/* Right action: Cart */}
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#B45309] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Cart</span>
            {itemCount > 0 && (
              <span className="tabular-nums opacity-95">
                · {itemCount} ({formatINR(subtotal)})
              </span>
            )}
          </button>
        </div>
      </header>
    </>
  );
};
