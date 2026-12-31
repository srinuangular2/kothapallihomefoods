import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  CheckCircle2,
  Clock,
  CreditCard,
  Gift,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Navigation,
  RefreshCw,
  ShieldCheck,
  Store,
  Tag,
  Wallet,
} from 'lucide-react';
import type {
  Address,
  Coupon,
  DeliveryQuoteResponse,
  DeliverySlotType,
  DeliveryZone,
  Order,
  PaymentGateway,
  PaymentGatewayConfig,
  PaymentLifecycleStatus,
  PaymentMethod,
  UpiApp,
} from '../types.ts';
import { STORE_INFO } from '../data/seed.ts';
import { useStore } from '../store/useStore.ts';
import { buildCustomizationSummary, formatINR } from '../lib/format.ts';
import { FoodImage } from './VegMark.tsx';
import { triggerHaptic } from '../utils/haptics.ts';

interface CheckoutViewProps {
  coupons: Coupon[];
  zones: DeliveryZone[];
  onOrderPlaced: (order: Order) => void;
}

const SCHEDULE_SLOTS = [
  'Today, 12:30 PM – 1:30 PM',
  'Today, 4:00 PM – 5:00 PM',
  'Today, 6:30 PM – 7:30 PM',
  'Tomorrow, 10:00 AM – 11:00 AM',
  'Tomorrow, 5:00 PM – 6:00 PM',
];

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  coupons,
  zones,
  onOrderPlaced,
}) => {
  const {
    cart,
    clearCart,
    appliedCoupon,
    setAppliedCoupon,
    selectedPincode,
    selectedArea,
    setLocation,
    user,
    loyaltyPoints,
    adjustLoyaltyPoints,
    setActiveView,
    setTrackedOrderId,
  } = useStore();

  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>({
    razorpay: { enabled: true, mode: 'sandbox' },
    secondaryGateway: 'cashfree',
    secondary: { enabled: true, mode: 'sandbox' },
    cod: { enabled: true, maxOrderValue: 2500 },
  });

  const [recipientName, setRecipientName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [addressLabel, setAddressLabel] = useState<'Home' | 'Work' | 'Family' | 'Other'>('Home');
  const [line1, setLine1] = useState(user?.addresses[0]?.line1 || '');
  const [landmark, setLandmark] = useState(user?.addresses[0]?.landmark || '');
  const [pincode, setPincode] = useState(selectedPincode || '533103');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [instructions, setInstructions] = useState('');

  const [deliverySlot, setDeliverySlot] = useState<DeliverySlotType>('Express');
  const [scheduledTime, setScheduledTime] = useState(SCHEDULE_SLOTS[1]);

  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [useLoyalty, setUseLoyalty] = useState(false);

  const [gateway, setGateway] = useState<PaymentGateway>('razorpay');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiApp, setUpiApp] = useState<UpiApp>('PhonePe');
  const [simulateDecline, setSimulateDecline] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [liveQuote, setLiveQuote] = useState<DeliveryQuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  // Payment lifecycle overlay state
  const [payModal, setPayModal] = useState<{
    open: boolean;
    lifecycle: PaymentLifecycleStatus;
    sessionId?: string;
    gatewayOrderId?: string;
    error?: string;
    amount: number;
  } | null>(null);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setGatewayConfig(data as PaymentGatewayConfig);
      })
      .catch(() => {});
  }, []);

  const subtotal = useMemo(
    () => cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0),
    [cart]
  );
  const giftWrapFee = useMemo(
    () => cart.reduce((s, i) => s + (i.giftWrap ? 25 * i.quantity : 0), 0),
    [cart]
  );

  const activeZone = useMemo(
    () => zones.find((z) => z.pincode === pincode.trim() && z.active),
    [zones, pincode]
  );

  const discountAmount = appliedCoupon
    ? Math.min(appliedCoupon.discountAmount, subtotal)
    : 0;
  const maxLoyaltyUsable = Math.min(loyaltyPoints, Math.floor(subtotal * 0.2));
  const loyaltyDiscount = useLoyalty ? maxLoyaltyUsable : 0;

  useEffect(() => {
    const pin = pincode.trim();
    if (deliverySlot === 'Pickup' || pin.length !== 6) {
      setLiveQuote(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3500);
    setQuoteLoading(true);
    const hasBulkOrCake = cart.some(
      (i) => i.categorySlug === 'special-cakes' || i.quantity >= 3
    );
    fetch('/api/delivery/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        pincode: pin,
        area: selectedArea,
        addressLine1: line1,
        lat: coords?.lat,
        lng: coords?.lng,
        subtotal,
        hasBulkOrCake,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setLiveQuote(data as DeliveryQuoteResponse);
      })
      .catch(() => {
        // Keep zone fallback silently so checkout never hangs
      })
      .finally(() => {
        window.clearTimeout(timer);
        setQuoteLoading(false);
      });
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [pincode, deliverySlot, coords, selectedArea, cart, subtotal, line1]);

  const isPickup = deliverySlot === 'Pickup';
  const freeThreshold = STORE_INFO.freeDeliveryThreshold;
  const deliveryFee =
    isPickup || subtotal === 0 || subtotal >= freeThreshold
      ? 0
      : liveQuote?.fee ?? activeZone?.deliveryFee ?? 30;
  const taxable = Math.max(0, subtotal + giftWrapFee - discountAmount - loyaltyDiscount);
  const taxAmount = Math.round(taxable * STORE_INFO.gstRate);
  const totalAmount = taxable + taxAmount + deliveryFee;
  const pointsToEarn = Math.max(10, Math.floor(totalAmount / 25));

  const codAllowed = totalAmount <= gatewayConfig.cod.maxOrderValue;

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS not supported in this browser.');
      return;
    }
    setGpsStatus('Locating your pin in Rajamahendravaram...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setCoords({ lat, lng });
        setPincode('533103');
        setLocation('533103', 'Danavaipeta / Prakasam Nagar');
        setGpsStatus(`GPS pin captured (${lat}, ${lng})`);
      },
      () => {
        setGpsStatus('Location access denied — select your Rajahmundry pincode manually.');
      },
      { timeout: 6000 }
    );
  };

  const applySavedAddress = (addr: Address) => {
    setRecipientName(addr.recipientName);
    setPhone(addr.phone);
    setAddressLabel(addr.label);
    setLine1(addr.line1);
    setLandmark(addr.landmark || '');
    setPincode(addr.pincode);
    setLocation(addr.pincode, addr.area);
    if (addr.lat && addr.lng) setCoords({ lat: addr.lat, lng: addr.lng });
  };

  const applyCouponCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    setCouponMsg(null);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponMsg({ type: 'err', text: data.error || 'Coupon unavailable.' });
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
        text: `Saved ${formatINR(data.discountAmount)} with ${data.coupon.code}`,
      });
    } catch {
      setCouponMsg({ type: 'err', text: 'Unable to validate coupon.' });
    }
  };

  const buildOrderPayload = () => ({
    userId: user?.id,
    customerName: recipientName.trim(),
    customerPhone: phone.trim(),
    items: cart.map((c) => ({
      productId: c.productId,
      name: c.name,
      variantLabel: c.variantLabel,
      unitPrice: c.unitPrice,
      quantity: c.quantity,
      lineTotal: c.unitPrice * c.quantity,
      image: c.image,
      categorySlug: c.categorySlug,
      giftWrap: c.giftWrap,
      kitchenNote: c.kitchenNote,
      customizationSummary: buildCustomizationSummary(c.juiceOptions, c.cakeOptions),
    })),
    couponCode: appliedCoupon?.code,
    loyaltyPointsRedeemed: loyaltyDiscount,
    deliverySlot,
    scheduledTime: deliverySlot === 'Scheduled' ? scheduledTime : undefined,
    paymentMethod: gateway === 'cod' ? 'COD' : paymentMethod,
    paymentGateway: gateway,
    upiApp: gateway !== 'cod' && paymentMethod === 'UPI' ? upiApp : undefined,
    instructions: instructions.trim() || undefined,
    address: isPickup
      ? {
          id: `addr-pickup-${Date.now()}`,
          label: 'Other' as const,
          recipientName: recipientName.trim(),
          phone: phone.trim(),
          line1: 'Store Pickup — 46-14-5C, Gandhi Park Rd',
          area: 'Danavaipeta / Prakasam Nagar',
          city: 'Rajamahendravaram',
          pincode: '533103',
        }
      : {
          id: `addr-${Date.now()}`,
          label: addressLabel,
          recipientName: recipientName.trim(),
          phone: phone.trim(),
          line1: line1.trim(),
          landmark: landmark.trim() || undefined,
          area: activeZone?.areaName || selectedArea,
          city: 'Rajamahendravaram',
          pincode: activeZone?.pincode || pincode,
          lat: coords?.lat,
          lng: coords?.lng,
        },
  });

  const whatsappCheckoutUrl = useMemo(() => {
    const lines = cart.map(
      (i) => `• ${i.quantity}x ${i.name} (${i.variantLabel}) — ${formatINR(i.unitPrice * i.quantity)}`
    );
    const msg = `Namaste Sri Kothapalli Sweets! I want to place an order:\n${lines.join('\n')}\nTotal: ${formatINR(totalAmount)}\nMode: ${deliverySlot}\nName: ${recipientName || 'Customer'}\nPhone: ${phone || ''}\nAddress: ${isPickup ? 'Store Pickup' : `${line1}, ${pincode}`}`;
    return `https://wa.me/${STORE_INFO.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
  }, [cart, totalAmount, deliverySlot, recipientName, phone, isPickup, line1, pincode]);

  const finalizeSuccess = (order: Order) => {
    adjustLoyaltyPoints(-loyaltyDiscount + (order.loyaltyPointsEarned || pointsToEarn));
    if (!isPickup && activeZone) setLocation(activeZone.pincode, activeZone.areaName);
    clearCart();
    setTrackedOrderId(order.id);
    onOrderPlaced(order);
    setPayModal(null);
    setActiveView('orders');
  };

  const runOnlinePaymentVerification = async (
    sessionId: string,
    gatewayOrderId: string,
    forceFail: boolean
  ) => {
    setPayModal({
      open: true,
      lifecycle: 'Verifying Webhook',
      sessionId,
      gatewayOrderId,
      amount: totalAmount,
    });
    await new Promise((r) => window.setTimeout(r, 950));
    try {
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          simulateFailure: forceFail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPayModal({
          open: true,
          lifecycle: 'Failed',
          sessionId,
          gatewayOrderId,
          amount: totalAmount,
          error: data.error || 'Payment verification failed.',
        });
        return;
      }
      setPayModal({
        open: true,
        lifecycle: 'Paid',
        sessionId,
        gatewayOrderId,
        amount: totalAmount,
      });
      await new Promise((r) => window.setTimeout(r, 900));
      finalizeSuccess(data.order as Order);
    } catch {
      setPayModal({
        open: true,
        lifecycle: 'Failed',
        sessionId,
        gatewayOrderId,
        amount: totalAmount,
        error: 'Network interruption while verifying payment.',
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!recipientName.trim() || phone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter your name and a valid 10-digit mobile number.');
      return;
    }
    if (!isPickup) {
      if (!line1.trim()) {
        setErrorMsg('Please enter your flat/house number and street address.');
        return;
      }
      if (!activeZone) {
        setErrorMsg(
          `Pincode ${pincode} is outside our Rajahmundry delivery zones. Try 533103, 533101, 533102, 533104, 533105, 533106, or 533107.`
        );
        return;
      }
      if (subtotal < activeZone.minOrderValue) {
        setErrorMsg(
          `Minimum order for ${activeZone.areaName} (${activeZone.pincode}) is ${formatINR(activeZone.minOrderValue)}.`
        );
        return;
      }
    }

    if (gateway === 'whatsapp') {
      window.open(whatsappCheckoutUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    if (gateway === 'cod') {
      if (!codAllowed) {
        setErrorMsg(
          `Cash on Delivery is available up to ${formatINR(gatewayConfig.cod.maxOrderValue)}. Please choose Razorpay or ${gatewayConfig.secondaryGateway === 'stripe' ? 'Stripe' : 'Cashfree'}.`
        );
        return;
      }
      setPayModal({ open: true, lifecycle: 'Initiated', amount: totalAmount });
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildOrderPayload()),
        });
        const data = await res.json();
        if (!res.ok) {
          setPayModal(null);
          setErrorMsg(data.error || 'Could not place COD order.');
          return;
        }
        finalizeSuccess(data as Order);
      } catch {
        setPayModal(null);
        setErrorMsg('Network error placing order.');
      }
      return;
    }

    // Online Gateway Session Flow (Razorpay / Cashfree / Stripe)
    setPayModal({ open: true, lifecycle: 'Initiated', amount: totalAmount });
    try {
      const sessRes = await fetch('/api/payments/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...buildOrderPayload(), gateway }),
      });
      const sess = await sessRes.json();
      if (!sessRes.ok) {
        setPayModal(null);
        setErrorMsg(sess.error || 'Could not initialize payment session.');
        return;
      }
      await new Promise((r) => window.setTimeout(r, 700));
      await runOnlinePaymentVerification(sess.sessionId, sess.gatewayOrderId, simulateDecline);
    } catch {
      setPayModal(null);
      setErrorMsg('Unable to reach payment gateway right now.');
    }
  };

  if (cart.length === 0) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#291B12]">
          Your cart is empty
        </h1>
        <p className="mt-2 text-sm text-[#6B5344]">
          Add sweets, bakery specials, or fresh juices to proceed to checkout.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('menu')}
          className="mt-6 rounded-xl bg-[#D97706] px-6 py-3 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer"
        >
          Browse Menu
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 pb-[calc(200px+env(safe-area-inset-bottom))] md:pb-12">
      <button
        type="button"
        onClick={() => setActiveView('menu')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] hover:underline cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Continue shopping
      </button>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4 border-b border-[#291B12]/10 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#291B12]">
            Secure Checkout
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#6B5344]">
            Direct from {STORE_INFO.address} · 100% encrypted Indian checkout
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
          <ShieldCheck className="h-4 w-4" />
          SSL & Verified Gateway
        </span>
      </div>

      <form id="checkout-form" onSubmit={handleSubmit} className="mt-6 grid gap-8 lg:grid-cols-12">
        {/* Left column: Fulfillment, Address, Payment */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Delivery Mode */}
          <div className="rounded-2xl border border-[#291B12]/10 bg-white p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#291B12] mb-4">
              <Clock className="h-4.5 w-4.5 text-[#D97706]" />
              1. Delivery Mode
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'Express', title: 'Express Delivery', sub: '30–45 mins' },
                  { id: 'Scheduled', title: 'Scheduled Slot', sub: 'Choose exact window' },
                  { id: 'Pickup', title: 'Store Pickup', sub: 'Free · Gandhi Park Rd' },
                ] as { id: DeliverySlotType; title: string; sub: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDeliverySlot(m.id)}
                  className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                    deliverySlot === m.id
                      ? 'border-[#D97706] bg-[#FEF3C7]/60'
                      : 'border-[#291B12]/12 bg-[#FFFBF5] hover:border-[#291B12]/30'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#291B12] flex items-center gap-1.5">
                    {m.id === 'Pickup' && <Store className="h-3.5 w-3.5 text-[#15803D]" />}
                    {m.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B5344]">{m.sub}</p>
                </button>
              ))}
            </div>
            {deliverySlot === 'Scheduled' && (
              <select
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="mt-3 w-full rounded-lg border border-[#291B12]/15 bg-white px-3.5 py-2.5 text-sm text-[#291B12] focus:border-[#D97706] focus:outline-none"
              >
                {SCHEDULE_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 2. Contact & Address Book */}
          <div className="rounded-2xl border border-[#291B12]/10 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#291B12]">
                <MapPin className="h-4.5 w-4.5 text-[#D97706]" />
                2. {isPickup ? 'Pickup Contact Details' : 'Delivery Address'}
              </h2>
              {!isPickup && (
                <button
                  type="button"
                  onClick={detectLocation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/35 bg-[#F0FDF4] px-3 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Use GPS Pin
                </button>
              )}
            </div>

            {gpsStatus && (
              <p className="text-xs font-medium text-[#15803D] flex items-center justify-between gap-2">
                <span>{gpsStatus}</span>
                {coords && (
                  <a
                    href={`https://www.google.com/maps?q=${coords.lat},${coords.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline shrink-0"
                  >
                    Open Map
                  </a>
                )}
              </p>
            )}

            {!isPickup && user && user.addresses.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-2">
                {user.addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => applySavedAddress(addr)}
                    className="rounded-xl border border-[#291B12]/12 bg-[#FFFBF5] p-3 text-left text-xs hover:border-[#D97706] cursor-pointer"
                  >
                    <p className="font-semibold text-[#291B12]">
                      {addr.label} · {addr.pincode}
                    </p>
                    <p className="mt-0.5 text-[#6B5344] truncate">
                      {addr.line1}, {addr.area}
                    </p>
                  </button>
                ))}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                autoComplete="name"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Full name"
                className="min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm focus:border-[#D97706] focus:outline-none"
              />
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm tabular-nums focus:border-[#D97706] focus:outline-none"
              />
            </div>

            {!isPickup && (
              <>
                <div className="flex gap-2">
                  {(['Home', 'Work', 'Family', 'Other'] as const).map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setAddressLabel(lbl)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        addressLabel === lbl
                          ? 'bg-[#291B12] text-white'
                          : 'bg-[#F7EFE2] text-[#6B5344] hover:text-[#291B12]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  autoComplete="street-address"
                  value={line1}
                  onChange={(e) => setLine1(e.target.value)}
                  placeholder="House / Flat No., Building, Street"
                  className="w-full min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm focus:border-[#D97706] focus:outline-none"
                />
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Landmark (optional)"
                    className="min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm focus:border-[#D97706] focus:outline-none"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    required
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Pin code (e.g., 533103)"
                    className="min-h-[44px] rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm font-medium tabular-nums focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                {pincode.length === 6 && (
                  <div className="space-y-2">
                    <p
                      className={`text-xs font-medium ${
                        activeZone ? 'text-[#15803D]' : 'text-red-700'
                      }`}
                    >
                      {activeZone
                        ? `Serviceable: ${activeZone.areaName} · ETA ${liveQuote?.etaLabel || activeZone.etaMinutes} · Min order ${formatINR(activeZone.minOrderValue)}`
                        : 'Outside our Rajamahendravaram delivery zones. You can still choose Store Pickup!'}
                    </p>
                    {activeZone && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D97706]/25 bg-[#FFFBF5] px-3 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#291B12]">
                          {quoteLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97706]" />
                          ) : (
                            <Bike className="h-3.5 w-3.5 text-[#D97706]" />
                          )}
                          {quoteLoading
                            ? 'Fetching live hyperlocal rate...'
                            : liveQuote
                            ? `${liveQuote.partnerLabel} · ${liveQuote.distanceKm} km`
                            : 'Distance rate ready'}
                        </span>
                        {!quoteLoading && liveQuote && (
                          <span className="font-semibold text-[#15803D] tabular-nums">
                            {subtotal >= freeThreshold
                              ? `FREE (above ₹${freeThreshold})`
                              : formatINR(liveQuote.fee)}
                            {liveQuote.isFallback ? ' · Flat Fallback' : ' · Live Quote'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Delivery instructions or occasion note (optional)"
              className="w-full rounded-lg border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2.5 text-sm focus:border-[#D97706] focus:outline-none"
            />
          </div>

          {/* 3. Payment Gateway Selection */}
          <div className="rounded-2xl border border-[#291B12]/10 bg-white p-5 sm:p-6 space-y-4">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#291B12]">
              <CreditCard className="h-4.5 w-4.5 text-[#D97706]" />
              3. Payment Gateway
            </h2>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setGateway('razorpay')}
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  gateway === 'razorpay'
                    ? 'border-[#D97706] bg-[#FEF3C7]/60'
                    : 'border-[#291B12]/12 bg-[#FFFBF5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#291B12]">Razorpay</span>
                  <span className="text-[10px] font-semibold text-[#15803D]">
                    Primary · {gatewayConfig.razorpay.mode}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6B5344]">
                  UPI (GPay, PhonePe, Paytm, BHIM), Cards, NetBanking, Wallets
                </p>
              </button>

              <button
                type="button"
                onClick={() => setGateway(gatewayConfig.secondaryGateway)}
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  gateway === 'cashfree' || gateway === 'stripe'
                    ? 'border-[#D97706] bg-[#FEF3C7]/60'
                    : 'border-[#291B12]/12 bg-[#FFFBF5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#291B12] capitalize">
                    {gatewayConfig.secondaryGateway}
                  </span>
                  <span className="text-[10px] font-semibold text-[#6B5344]">
                    Secondary · {gatewayConfig.secondary.mode}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6B5344]">
                  Instant backup checkout for UPI, international & domestic cards
                </p>
              </button>

              <button
                type="button"
                onClick={() => setGateway('cod')}
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  gateway === 'cod'
                    ? 'border-[#D97706] bg-[#FEF3C7]/60'
                    : 'border-[#291B12]/12 bg-[#FFFBF5]'
                } ${!codAllowed ? 'opacity-60' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#291B12]">Cash on Delivery</span>
                  <span className="text-[10px] font-semibold text-[#6B5344]">
                    Max {formatINR(gatewayConfig.cod.maxOrderValue)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6B5344]">
                  {codAllowed
                    ? 'Pay cash or UPI scan on doorstep arrival'
                    : `Unavailable above ${formatINR(gatewayConfig.cod.maxOrderValue)}`}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setGateway('whatsapp')}
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  gateway === 'whatsapp'
                    ? 'border-[#15803D] bg-[#F0FDF4]'
                    : 'border-[#291B12]/12 bg-[#FFFBF5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#15803D] inline-flex items-center gap-1">
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp Order
                  </span>
                  <span className="text-[10px] font-semibold text-[#15803D]">Bulk / Custom</span>
                </div>
                <p className="mt-1 text-xs text-[#6B5344]">
                  Pre-filled cart summary directly to our Danavaipeta desk
                </p>
              </button>
            </div>

            {/* Online payment sub-options */}
            {(gateway === 'razorpay' || gateway === 'cashfree' || gateway === 'stripe') && (
              <div className="space-y-3 border-t border-[#291B12]/10 pt-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['UPI', 'Card', 'Net Banking', 'Wallet'] as PaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                        paymentMethod === m
                          ? 'border-[#291B12] bg-[#291B12] text-white'
                          : 'border-[#291B12]/15 bg-white text-[#291B12]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'UPI' && (
                  <div className="flex flex-wrap gap-2">
                    {(['GPay', 'PhonePe', 'Paytm', 'BHIM'] as UpiApp[]).map((app) => (
                      <button
                        key={app}
                        type="button"
                        onClick={() => setUpiApp(app)}
                        className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          upiApp === app
                            ? 'border-[#D97706] bg-[#D97706] text-white'
                            : 'border-[#291B12]/15 bg-[#FFFBF5] text-[#291B12]'
                        }`}
                      >
                        {app}
                      </button>
                    ))}
                  </div>
                )}

                {gatewayConfig.razorpay.mode === 'sandbox' && (
                  <label className="flex items-center gap-2 rounded-lg bg-[#F8FAFC] border border-[#291B12]/10 px-3 py-2 text-[11px] text-[#6B5344] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={simulateDecline}
                      onChange={(e) => setSimulateDecline(e.target.checked)}
                      className="rounded accent-[#BE185D]"
                    />
                    Sandbox mode: simulate bank decline first to test Retry payment flow
                  </label>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Sticky Order Summary */}
        <aside className="lg:col-span-5">
          <div className="lg:sticky lg:top-24 rounded-2xl border border-[#291B12]/10 bg-white p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-xl font-semibold text-[#291B12]">
              Order Summary ({cart.reduce((s, i) => s + i.quantity, 0)})
            </h2>

            <ul className="max-h-60 overflow-y-auto divide-y divide-[#291B12]/8 pr-1">
              {cart.map((item) => (
                <li key={item.cartKey} className="flex items-center gap-3 py-2.5 first:pt-0">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#F7EFE2]">
                    <FoodImage
                      src={item.image}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-[#291B12] truncate">
                      {item.quantity} × {item.name}
                    </p>
                    <p className="text-[11px] text-[#6B5344] truncate">
                      {item.variantLabel}
                      {item.giftWrap ? ' · Gift Wrap' : ''}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#291B12] tabular-nums">
                    {formatINR((item.unitPrice + (item.giftWrap ? 25 : 0)) * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            {/* Coupon & Loyalty */}
            <div className="space-y-3 border-t border-[#291B12]/10 pt-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#D97706]" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Promo code (KOTHAPALLI10)"
                    className="w-full rounded-lg border border-[#291B12]/15 bg-[#FFFBF5] py-2 pr-3 pl-8 text-xs font-semibold uppercase focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => applyCouponCode(couponInput)}
                  className="rounded-lg bg-[#291B12] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {couponMsg && (
                <p
                  className={`text-xs font-medium ${
                    couponMsg.type === 'ok' ? 'text-[#15803D]' : 'text-red-700'
                  }`}
                >
                  {couponMsg.text}
                </p>
              )}
              <div className="flex flex-wrap gap-2 text-[11px]">
                {coupons
                  .filter((c) => c.active)
                  .slice(0, 3)
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => applyCouponCode(c.code)}
                      className="font-semibold text-[#B45309] hover:underline cursor-pointer"
                    >
                      {c.code}
                    </button>
                  ))}
              </div>

              {maxLoyaltyUsable > 0 && (
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[#7F1D1D]/15 bg-[#FFF7ED] px-3.5 py-2.5 text-xs cursor-pointer">
                  <span className="flex items-center gap-2 font-medium text-[#291B12]">
                    <Wallet className="h-4 w-4 text-[#D97706]" />
                    Redeem {maxLoyaltyUsable} Loyalty Points (Save {formatINR(maxLoyaltyUsable)})
                  </span>
                  <input
                    type="checkbox"
                    checked={useLoyalty}
                    onChange={(e) => setUseLoyalty(e.target.checked)}
                    className="h-4 w-4 accent-[#D97706]"
                  />
                </label>
              )}
            </div>

            {/* Totals */}
            <div className="space-y-2 border-t border-[#291B12]/10 pt-4 text-sm">
              <div className="flex justify-between text-[#6B5344]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#291B12]">
                  {formatINR(subtotal)}
                </span>
              </div>
              {giftWrapFee > 0 && (
                <div className="flex justify-between text-[#6B5344]">
                  <span className="inline-flex items-center gap-1">
                    <Gift className="h-3.5 w-3.5 text-[#BE185D]" /> Gift Wrap
                  </span>
                  <span className="tabular-nums font-medium text-[#291B12]">
                    {formatINR(giftWrapFee)}
                  </span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span className="tabular-nums font-medium">-{formatINR(discountAmount)}</span>
                </div>
              )}
              {loyaltyDiscount > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>Loyalty Points</span>
                  <span className="tabular-nums font-medium">-{formatINR(loyaltyDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#6B5344]">
                <span>{isPickup ? 'Store Pickup' : `Delivery (${pincode})`}</span>
                <span className="tabular-nums font-medium text-[#291B12]">
                  {deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-[#6B5344]">
                <span>GST (5%)</span>
                <span className="tabular-nums font-medium text-[#291B12]">
                  {formatINR(taxAmount)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#291B12]/10 pt-2.5 text-lg font-bold text-[#291B12]">
                <span>Total Payable</span>
                <span className="tabular-nums">{formatINR(totalAmount)}</span>
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              className={`flex w-full h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white active:scale-[0.98] transition-all cursor-pointer tabular-nums ${
                gateway === 'whatsapp'
                  ? 'bg-[#15803D] hover:bg-[#166534]'
                  : 'bg-[#D97706] hover:bg-[#B45309]'
              }`}
            >
              {gateway === 'whatsapp' ? (
                <>
                  <MessageCircle className="h-4 w-4" />
                  Send Order on WhatsApp · {formatINR(totalAmount)}
                </>
              ) : gateway === 'cod' ? (
                <>Place Order (Cash on Delivery) · {formatINR(totalAmount)}</>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  Pay {formatINR(totalAmount)} via{' '}
                  {gateway === 'razorpay'
                    ? 'Razorpay'
                    : gateway === 'stripe'
                    ? 'Stripe'
                    : 'Cashfree'}
                </>
              )}
            </button>

            <p className="text-center text-[11px] text-[#6B5344]">
              You will earn +{pointsToEarn} loyalty points on completion.
            </p>
          </div>
        </aside>
      </form>

      {/* Sticky mobile thumb-zone checkout & payment method bar */}
      <div className="md:hidden fixed right-0 left-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-30 border-t border-[#291B12]/12 bg-white/98 backdrop-blur-md px-3.5 py-2.5 shadow-[0_-6px_24px_rgba(41,27,18,0.08)] space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'upi-gpay', label: 'GPay', active: gateway !== 'cod' && gateway !== 'whatsapp' && paymentMethod === 'UPI' && upiApp === 'GPay' },
              { id: 'upi-phonepe', label: 'PhonePe', active: gateway !== 'cod' && gateway !== 'whatsapp' && paymentMethod === 'UPI' && upiApp === 'PhonePe' },
              { id: 'upi-paytm', label: 'Paytm', active: gateway !== 'cod' && gateway !== 'whatsapp' && paymentMethod === 'UPI' && upiApp === 'Paytm' },
              { id: 'card', label: 'Card', active: gateway !== 'cod' && gateway !== 'whatsapp' && paymentMethod === 'Card' },
              { id: 'cod', label: 'COD', active: gateway === 'cod' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={opt.id === 'cod' && !codAllowed}
              onClick={() => {
                triggerHaptic(8);
                if (opt.id === 'cod') {
                  setGateway('cod');
                } else if (opt.id === 'card') {
                  if (gateway === 'cod' || gateway === 'whatsapp') setGateway('razorpay');
                  setPaymentMethod('Card');
                } else {
                  if (gateway === 'cod' || gateway === 'whatsapp') setGateway('razorpay');
                  setPaymentMethod('UPI');
                  setUpiApp(opt.label as UpiApp);
                }
              }}
              className={`min-h-[34px] shrink-0 rounded-full border px-3 text-[11px] font-bold transition-all select-none cursor-pointer disabled:opacity-45 ${
                opt.active
                  ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                  : 'border-[#291B12]/12 bg-[#FFFBF5] text-[#6B5344]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="submit"
          form="checkout-form"
          onClick={() => triggerHaptic(15)}
          className={`flex w-full h-12 items-center justify-between rounded-xl px-4 text-sm font-bold text-white active:scale-[0.98] transition-all cursor-pointer tabular-nums select-none shadow-md ${
            gateway === 'whatsapp'
              ? 'bg-[#15803D]'
              : 'bg-[#D97706]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {gateway === 'whatsapp' ? (
              <MessageCircle className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            <span>
              {gateway === 'whatsapp'
                ? 'WhatsApp Order'
                : gateway === 'cod'
                ? 'Place COD Order'
                : `Pay via ${paymentMethod === 'UPI' ? upiApp : paymentMethod}`}
            </span>
          </span>
          <span>{formatINR(totalAmount)} →</span>
        </button>
      </div>

      {/* Payment Lifecycle Status Modal */}
      <AnimatePresence>
        {payModal?.open && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#1D120B]/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-[#291B12]/10 bg-white p-6 text-center shadow-2xl"
            >
              {payModal.lifecycle === 'Paid' ? (
                <CheckCircle2 className="mx-auto h-12 w-12 text-[#16A34A]" />
              ) : payModal.lifecycle === 'Failed' ? (
                <AlertTriangle className="mx-auto h-12 w-12 text-red-600" />
              ) : (
                <Loader2 className="mx-auto h-12 w-12 animate-spin text-[#D97706]" />
              )}

              <h3 className="mt-4 font-display text-2xl font-semibold text-[#291B12]">
                {payModal.lifecycle === 'Initiated'
                  ? 'Initiating Payment...'
                  : payModal.lifecycle === 'Verifying Webhook'
                  ? 'Verifying Webhook...'
                  : payModal.lifecycle === 'Paid'
                  ? 'Payment Confirmed!'
                  : 'Payment Failed'}
              </h3>

              <p className="mt-1.5 text-sm text-[#6B5344] tabular-nums">
                {formatINR(payModal.amount)}
                {payModal.gatewayOrderId ? ` · ${payModal.gatewayOrderId}` : ''}
              </p>

              {/* Progress steps */}
              <div className="mt-5 flex items-center justify-center gap-2 text-[11px] font-semibold">
                {(['Initiated', 'Verifying Webhook', 'Paid'] as const).map((st, idx) => {
                  const active =
                    payModal.lifecycle === st ||
                    (st === 'Initiated' && payModal.lifecycle !== 'Initiated') ||
                    (st === 'Verifying Webhook' && payModal.lifecycle === 'Paid');
                  return (
                    <React.Fragment key={st}>
                      <span
                        className={
                          payModal.lifecycle === 'Failed' && st === 'Paid'
                            ? 'text-red-600'
                            : active
                            ? 'text-[#15803D]'
                            : 'text-[#6B5344]/60'
                        }
                      >
                        {st === 'Paid' && payModal.lifecycle === 'Failed' ? 'Failed' : st}
                      </span>
                      {idx < 2 && <span className="text-[#291B12]/25">→</span>}
                    </React.Fragment>
                  );
                })}
              </div>

              {payModal.error && (
                <p className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-800">
                  {payModal.error}
                </p>
              )}

              {payModal.lifecycle === 'Failed' && (
                <div className="mt-5 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPayModal(null)}
                    className="flex-1 rounded-xl border border-[#291B12]/20 py-2.5 text-xs font-semibold text-[#291B12] cursor-pointer"
                  >
                    Change Method
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (payModal.sessionId && payModal.gatewayOrderId) {
                        runOnlinePaymentVerification(
                          payModal.sessionId,
                          payModal.gatewayOrderId,
                          false
                        );
                      }
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D97706] py-2.5 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Payment
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
};
