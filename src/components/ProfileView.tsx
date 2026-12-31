import React, { useState } from 'react';
import {
  Copy,
  Heart,
  LogOut,
  MapPin,
  Phone,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  User,
  Wallet,
} from 'lucide-react';
import type { Coupon, DeliveryZone, Product } from '../types.ts';
import { STORE_INFO } from '../data/seed.ts';
import { useStore } from '../store/useStore.ts';
import { formatINR } from '../lib/format.ts';
import { PWAInstallButton } from './PWAControls.tsx';
import { FoodImage } from './VegMark.tsx';

interface ProfileViewProps {
  zones: DeliveryZone[];
  coupons: Coupon[];
  products: Product[];
  onNotify?: (msg: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  zones,
  coupons,
  products,
  onNotify,
}) => {
  const {
    user,
    setUser,
    setLocation,
    loyaltyPoints,
    wishlistIds,
    toggleWishlist,
    addToCart,
    setCartOpen,
  } = useStore();

  const [phoneInput, setPhoneInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addrLabel, setAddrLabel] = useState<'Home' | 'Work' | 'Family' | 'Other'>('Home');
  const [addrLine, setAddrLine] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrPincode, setAddrPincode] = useState('533103');

  const wishedProducts = products.filter((p) => wishlistIds.includes(p.id));
  const tier =
    loyaltyPoints >= 500 ? 'Royal Gold' : loyaltyPoints >= 200 ? 'Silver Mithai' : 'Member';

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not send OTP.');
        return;
      }
      setOtpSent(true);
      setOtpHint(data.verificationHint || '');
    } catch {
      setAuthError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneInput,
          code: otpCode,
          name: nameInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid OTP.');
        return;
      }
      setUser(data.user);
      setOtpSent(false);
      setOtpCode('');
    } catch {
      setAuthError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !addrLine.trim()) return;
    const zone = zones.find((z) => z.pincode === addrPincode.trim());
    const res = await fetch(`/api/users/${user.id}/addresses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: addrLabel,
        recipientName: user.name,
        phone: user.phone,
        line1: addrLine.trim(),
        landmark: addrLandmark.trim() || undefined,
        area: zone?.areaName || 'Rajamahendravaram',
        pincode: addrPincode.trim(),
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      setUser(updated);
      setAddrLine('');
      setAddrLandmark('');
      setShowAddAddress(false);
      onNotify?.('Address saved to your account.');
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!user) return;
    const res = await fetch(`/api/users/${user.id}/addresses/${addressId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const updated = await res.json();
      setUser(updated);
    }
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 md:py-8 sm:px-6 lg:px-8 pb-8 md:pb-12 space-y-6">
      <div className="border-b border-[#291B12]/10 pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#291B12]">
            My Account Hub
          </h1>
          <p className="mt-1 text-sm text-[#6B5344]">
            Loyalty rewards, saved addresses, active coupons & wishlist.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Loyalty Wallet & Active Coupons */}
      <div className="grid gap-4 md:grid-cols-5">
        <div className="md:col-span-2 rounded-2xl bg-gradient-to-br from-[#7F1D1D] via-[#9A3412] to-[#D97706] p-6 text-[#FFFBF5] shadow-md">
          <div className="flex items-center justify-between text-xs text-[#FCD34D] font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="h-4 w-4" />
              Mithai Rewards Wallet
            </span>
            <span>{tier}</span>
          </div>
          <p className="mt-3 font-display text-4xl font-bold tabular-nums">
            {loyaltyPoints}
            <span className="ml-1.5 font-sans text-sm font-medium opacity-90">pts</span>
          </p>
          <p className="mt-1 text-xs text-[#FFFBF5]/85">
            Worth {formatINR(loyaltyPoints)} off future orders (redeem up to 20% at checkout)
          </p>
        </div>

        <div className="md:col-span-3 rounded-2xl border border-[#291B12]/10 bg-white p-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#291B12] mb-3">
            <Tag className="h-3.5 w-3.5 text-[#BE185D]" />
            Your Active Coupons
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {coupons
              .filter((c) => c.active)
              .slice(0, 4)
              .map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#D97706]/45 bg-[#FFFBEB] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#291B12] tracking-wide">
                      {c.code}
                    </p>
                    <p className="text-[11px] text-[#6B5344] truncate">
                      {c.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(c.code);
                      onNotify?.(`Copied coupon code ${c.code}`);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-[#B45309] border border-[#D97706]/25 cursor-pointer shrink-0"
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </button>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* Sign in / Profile Card */}
      {!user ? (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[#291B12]/10 bg-white p-6">
            <h2 className="font-display text-xl font-semibold text-[#291B12]">
              Sign in with Mobile OTP
            </h2>
            <p className="mt-1 text-xs text-[#6B5344]">
              Save addresses and quickly reorder your favorite sweets and snacks.
            </p>

            {!otpSent ? (
              <form onSubmit={requestOtp} className="mt-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#291B12] mb-1">
                    Full Name (optional for returning users)
                  </label>
                  <input
                    type="text"
                    autoComplete="name"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g., Padmavathi Devi"
                    className="w-full min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#291B12] mb-1">
                    Mobile Number (+91)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="98480 12345"
                    className="w-full min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm tabular-nums focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                {authError && (
                  <p className="text-xs font-medium text-red-700">{authError}</p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#D97706] py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer"
                >
                  {busy ? 'Sending...' : 'Request OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={verifyOtp} className="mt-5 space-y-3.5">
                <p className="rounded-lg bg-[#F7EFE2] px-3 py-2 text-xs text-[#291B12]">
                  Demo OTP generated for +91 {phoneInput}:{' '}
                  <strong className="font-mono text-sm">{otpHint}</strong>
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={4}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 4-digit OTP"
                  className="w-full min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm tracking-widest tabular-nums focus:border-[#D97706] focus:outline-none"
                />
                {authError && (
                  <p className="text-xs font-medium text-red-700">{authError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpSent(false)}
                    className="rounded-lg border border-[#291B12]/20 px-4 py-2.5 text-sm font-medium text-[#291B12] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 rounded-lg bg-[#D97706] py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer"
                  >
                    Verify & Sign In
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="rounded-2xl border border-[#291B12]/10 bg-[#F7EFE2]/60 p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#291B12]">
              Visit Our Store
            </h2>
            <p className="text-sm leading-relaxed text-[#6B5344]">
              {STORE_INFO.address}
            </p>
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#291B12]">
              <Phone className="h-4 w-4 text-[#D97706]" />
              {STORE_INFO.phone}
            </p>
            <p className="text-xs text-[#6B5344]">{STORE_INFO.hours}</p>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
              <Sparkles className="h-3.5 w-3.5" />
              Earn 1 loyalty point for every ₹25 spent
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#291B12]/10 bg-white p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF3C7] text-[#B45309]">
                <User className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-[#291B12]">{user.name}</h2>
                <p className="text-sm text-[#6B5344] tabular-nums">+91 {user.phone}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUser(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#291B12]/15 px-3.5 py-2 text-xs font-semibold text-[#291B12] hover:bg-[#F7EFE2] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>

          <div className="rounded-2xl border border-[#291B12]/10 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-xl font-semibold text-[#291B12]">
                Saved Addresses
              </h3>
              <button
                type="button"
                onClick={() => setShowAddAddress((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Address
              </button>
            </div>

            {showAddAddress && (
              <form
                onSubmit={handleAddAddress}
                className="mb-5 grid gap-3 rounded-xl bg-[#F7EFE2]/60 p-4 sm:grid-cols-2"
              >
                <select
                  value={addrLabel}
                  onChange={(e) =>
                    setAddrLabel(e.target.value as 'Home' | 'Work' | 'Family' | 'Other')
                  }
                  className="rounded-lg border border-[#291B12]/15 bg-white px-3 py-2 text-sm"
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Family">Family</option>
                  <option value="Other">Other</option>
                </select>
                <select
                  value={addrPincode}
                  onChange={(e) => setAddrPincode(e.target.value)}
                  className="rounded-lg border border-[#291B12]/15 bg-white px-3 py-2 text-sm"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.pincode}>
                      {z.areaName} ({z.pincode})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  autoComplete="street-address"
                  required
                  value={addrLine}
                  onChange={(e) => setAddrLine(e.target.value)}
                  placeholder="House/Flat No., Street"
                  className="sm:col-span-2 min-h-[44px] rounded-xl border border-[#291B12]/15 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={addrLandmark}
                  onChange={(e) => setAddrLandmark(e.target.value)}
                  placeholder="Landmark (optional)"
                  className="rounded-lg border border-[#291B12]/15 bg-white px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#D97706] py-2 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer"
                >
                  Save Address
                </button>
              </form>
            )}

            {user.addresses.length === 0 ? (
              <p className="text-sm text-[#6B5344]">No saved addresses yet.</p>
            ) : (
              <div className="divide-y divide-[#291B12]/10">
                {user.addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setLocation(addr.pincode, addr.area);
                        onNotify?.(`Delivery area set to ${addr.area} (${addr.pincode})`);
                      }}
                      className="flex items-start gap-2.5 text-left cursor-pointer"
                    >
                      <MapPin className="h-4 w-4 text-[#D97706] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-[#291B12]">
                          {addr.label} · {addr.pincode}
                        </p>
                        <p className="text-xs text-[#6B5344]">
                          {addr.line1}
                          {addr.landmark ? `, ${addr.landmark}` : ''}, {addr.area},{' '}
                          {addr.city}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      aria-label="Delete address"
                      className="p-1 text-[#6B5344] hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Saved Favorites / Wishlist */}
      <div className="rounded-2xl border border-[#291B12]/10 bg-white p-6">
        <h3 className="flex items-center gap-2 font-display text-xl font-semibold text-[#291B12] mb-4">
          <Heart className="h-5 w-5 fill-[#BE185D] text-[#BE185D]" />
          Saved Favorites ({wishedProducts.length})
        </h3>
        {wishedProducts.length === 0 ? (
          <p className="text-sm text-[#6B5344]">
            Tap the heart icon on any sweet, biscuit, or juice to save it here.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {wishedProducts.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-xl border border-[#291B12]/10 bg-[#FFFBF5] p-3"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#F7EFE2]">
                  <FoodImage src={p.image} alt={p.name} className="h-full w-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[#291B12] truncate">{p.name}</p>
                  <p className="text-xs font-bold text-[#B45309] tabular-nums">
                    {formatINR(p.price)}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const v = p.variants[0];
                        if (v) {
                          addToCart(p, v, 1);
                          setCartOpen(true);
                        }
                      }}
                      className="text-[11px] font-semibold text-[#15803D] hover:underline cursor-pointer"
                    >
                      Add to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(p.id)}
                      className="text-[11px] text-[#6B5344] hover:text-red-700 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
