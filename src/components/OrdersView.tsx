import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  KeyRound,
  Package,
  PackageCheck,
  Phone,
  RotateCcw,
  Star,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import type { Order, OrderStatus, Product } from '../types.ts';
import { STORE_INFO } from '../data/seed.ts';
import { useStore } from '../store/useStore.ts';
import { formatClockTime, formatINR, formatTimeAgo } from '../lib/format.ts';
import { FoodImage } from './VegMark.tsx';

const STEPS: { status: OrderStatus; label: string; icon: React.ReactNode }[] = [
  { status: 'Order Placed', label: 'Confirmed', icon: <CheckCircle2 className="h-4 w-4" /> },
  {
    status: 'Preparing Fresh',
    label: 'Preparing Fresh',
    icon: <Package className="h-4 w-4" />,
  },
  {
    status: 'Ready for Pickup',
    label: 'Packed',
    icon: <PackageCheck className="h-4 w-4" />,
  },
  {
    status: 'Out for Delivery',
    label: 'Out for Delivery',
    icon: <Truck className="h-4 w-4" />,
  },
  { status: 'Delivered', label: 'Delivered', icon: <Check className="h-4 w-4" /> },
];

interface OrdersViewProps {
  orders: Order[];
  products: Product[];
  onOrderRated?: (orderId: string, rating: number) => void;
  onNotify?: (msg: string) => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  products,
  onOrderRated,
  onNotify,
}) => {
  const { user, trackedOrderId, setTrackedOrderId, reorderItems, setActiveView } =
    useStore();

  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [ratingOrder, setRatingOrder] = useState<Order | null>(null);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const safeTrackingUrl = (raw?: string): string | null => {
    if (!raw) return null;
    try {
      const u = new URL(raw);
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
    } catch {
      return null;
    }
  };

  const handleCancelOrder = async (order: Order) => {
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Customer cancelled before pickup' }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify?.(data.error || 'Could not cancel order right now.');
        return;
      }
      onNotify?.(
        `Order ${order.orderNumber} cancelled${order.dispatch?.providerOrderId ? ' and rider trip released.' : '.'}`
      );
    } catch {
      onNotify?.('Network error cancelling order.');
    } finally {
      setCancelling(false);
    }
  };

  const relevantOrders = user
    ? orders.filter(
        (o) =>
          o.userId === user.id ||
          o.customerPhone.replace(/\D/g, '').endsWith(user.phone.slice(-10)) ||
          o.id === trackedOrderId
      )
    : orders.filter((o) => o.id === trackedOrderId || o.orderNumber === 'SK-1042');

  const displayOrders = relevantOrders.length > 0 ? relevantOrders : orders.slice(0, 5);
  const activeOrder =
    displayOrders.find((o) => o.id === trackedOrderId) ||
    displayOrders.find((o) => o.status !== 'Delivered' && o.status !== 'Rejected') ||
    displayOrders[0];

  const handlePrintInvoice = () => {
    document.body.classList.add('printing-invoice');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => document.body.classList.remove('printing-invoice'), 300);
    }, 100);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingOrder) return;
    setSubmittingReview(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: ratingOrder.id,
          orderNumber: ratingOrder.orderNumber,
          customerName: ratingOrder.customerName,
          customerPhone: ratingOrder.customerPhone,
          rating: stars,
          comment: comment.trim() || 'Fresh sweets and prompt Rajahmundry delivery!',
          category: ratingOrder.items[0]?.categorySlug || 'Sweets',
        }),
      });
      if (res.ok) {
        onOrderRated?.(ratingOrder.id, stars);
        onNotify?.(`Thank you for rating ${ratingOrder.orderNumber} (${stars}★)!`);
        setRatingOrder(null);
        setComment('');
        setStars(5);
      }
    } catch {
      onNotify?.('Unable to submit review right now.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (!activeOrder) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h2 className="font-display text-2xl font-semibold text-[#291B12]">
          No orders yet
        </h2>
        <p className="mt-2 text-sm text-[#6B5344]">
          Once you place an order, you can track it live right here.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('menu')}
          className="mt-6 rounded-lg bg-[#D97706] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer"
        >
          Browse Menu
        </button>
      </div>
    );
  }

  const currentIdx = STEPS.findIndex((s) => s.status === activeOrder.status);

  return (
    <section className="mx-auto max-w-6xl overflow-x-clip px-4 py-6 md:py-8 sm:px-6 lg:px-8 pb-8 md:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#291B12]/10 pb-5">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#291B12]">
            Orders & Live Tracking
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#6B5344]">
            Real-time kitchen status from {STORE_INFO.address}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveView('menu')}
          className="text-sm font-semibold text-[#B45309] hover:underline cursor-pointer shrink-0"
        >
          + Order More Sweets
        </button>
      </div>

      {/* Live tracker card */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-[#291B12]/10 bg-white p-4 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#6B5344]">
              Order {activeOrder.orderNumber} · Placed {formatTimeAgo(activeOrder.createdAt)} ·{' '}
              {activeOrder.deliverySlot === 'Scheduled'
                ? activeOrder.scheduledTime || 'Scheduled Slot'
                : activeOrder.deliverySlot === 'Pickup'
                ? 'Store Pickup (Gandhi Park Rd)'
                : 'Express (30–45 mins)'}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#291B12]">
              {activeOrder.status === 'Rejected'
                ? 'Order could not be accepted'
                : activeOrder.status === 'Ready for Pickup'
                ? 'Packed & Ready'
                : activeOrder.status === 'Order Placed'
                ? 'Order Confirmed'
                : activeOrder.status}
            </h2>
            {activeOrder.assignedRiderName && (
              <p className="mt-1 text-xs font-medium text-[#15803D]">
                Delivery Partner: {activeOrder.assignedRiderName}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xl font-bold text-[#291B12] tabular-nums">
              {formatINR(activeOrder.totalAmount)}
            </p>
            <p className="text-xs text-[#6B5344]">
              {activeOrder.paymentMethod}
              {activeOrder.upiApp ? ` (${activeOrder.upiApp})` : ''}
              {activeOrder.paymentGateway ? ` · ${activeOrder.paymentGateway}` : ''} ·{' '}
              {activeOrder.paymentStatus}
            </p>
          </div>
        </div>

        {/* 5-step tracker */}
        {activeOrder.status !== 'Rejected' && (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-5">
            {STEPS.map((step, i) => {
              const reached = i <= currentIdx;
              const event = activeOrder.statusHistory.find(
                (h) => h.status === step.status
              );
              return (
                <div key={step.status} className="relative">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        reached
                          ? 'border-[#16A34A] bg-[#16A34A] text-white'
                          : 'border-[#291B12]/15 bg-[#F7EFE2] text-[#6B5344]'
                      }`}
                    >
                      {step.icon}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`text-xs sm:text-sm font-semibold truncate ${
                          reached ? 'text-[#291B12]' : 'text-[#6B5344]'
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="text-[11px] text-[#6B5344]">
                        {event ? formatClockTime(event.timestamp) : 'Pending'}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Live Rider Tracking Card (shown once assigned / searching / held) */}
        {activeOrder.deliverySlot !== 'Pickup' &&
          activeOrder.status !== 'Rejected' &&
          (activeOrder.dispatch || activeOrder.assignedRiderName) && (() => {
            const d = activeOrder.dispatch;
            const trackUrl = safeTrackingUrl(d?.liveTrackingUrl);
            const etaTarget = d?.etaTargetAt
              ? new Date(d.etaTargetAt).getTime()
              : null;
            const remSec = etaTarget ? Math.max(0, Math.floor((etaTarget - nowMs) / 1000)) : null;
            const etaText =
              activeOrder.status === 'Delivered'
                ? 'Delivered'
                : remSec !== null
                ? remSec === 0
                  ? 'Arriving now'
                  : `${Math.floor(remSec / 60)}m ${String(remSec % 60).padStart(2, '0')}s`
                : d?.etaMinutes
                ? `${d.etaMinutes} mins`
                : 'Updating...';

            return (
              <div className="mt-6 rounded-2xl border border-[#16A34A]/25 bg-gradient-to-r from-[#F0FDF4] via-white to-[#FFFBF5] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white shadow-sm">
                      <Bike className="h-5 w-5" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#15803D]">
                          {d?.status || 'Rider Assigned'}
                        </span>
                        {d?.partnerLabel && (
                          <span className="rounded bg-[#291B12]/6 px-2 py-0.5 text-[10px] font-semibold text-[#291B12]">
                            {d.partnerLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-base font-bold text-[#291B12]">
                        {d?.riderName || activeOrder.assignedRiderName || 'Assigning nearby rider...'}
                      </p>
                      <p className="text-xs text-[#6B5344]">
                        {d?.vehicleNumber
                          ? `Vehicle: ${d.vehicleNumber}`
                          : d?.holdReason || 'Live updates pushed directly from our Gandhi Park Rd hub'}
                      </p>
                      {d?.customerNotificationSentAt && (
                        <p className="text-[10px] font-medium text-[#15803D]">
                          Tracking link & OTP shared via {d.customerNotificationChannel || 'in-app'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* ETA Countdown + Delivery OTP */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="rounded-xl border border-[#291B12]/10 bg-white px-3.5 py-2 text-center">
                      <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-[#6B5344]">
                        <Clock className="h-3 w-3 text-[#D97706]" /> ETA
                      </p>
                      <p className="font-mono text-sm font-bold text-[#291B12] tabular-nums">
                        {etaText}
                      </p>
                    </div>
                    {d?.deliveryOtp && (
                      <div className="rounded-xl border-2 border-[#15803D]/35 bg-[#F0FDF4] px-3.5 py-2 text-center">
                        <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#15803D]">
                          <KeyRound className="h-3 w-3" /> Delivery OTP
                        </p>
                        <p className="font-mono text-base font-extrabold tracking-widest text-[#14532D] tabular-nums">
                          {d.deliveryOtp}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rider quick action row */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {d?.riderPhone && (
                    <a
                      href={`tel:${d.riderPhone}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call Rider
                    </a>
                  )}
                  {trackUrl && (
                    <a
                      href={trackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D97706]/40 bg-white px-3.5 py-2 text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7]/40"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Live Map Tracking Link
                    </a>
                  )}
                </div>
              </div>
            );
          })()}

        {/* Quick actions: Call store/rider, Download invoice, 1-click Reorder, Cancel before pickup, Rate */}
        <div className="mt-6 flex flex-wrap gap-2.5 border-t border-[#291B12]/10 pt-5">
          <a
            href="tel:+918143677357"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2 text-xs font-semibold text-[#291B12] hover:bg-[#F7EFE2]"
          >
            <Phone className="h-3.5 w-3.5 text-[#15803D]" />
            Call Store
          </a>
          <button
            type="button"
            onClick={() => setInvoiceOrder(activeOrder)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#291B12]/15 bg-[#FFFBF5] px-3.5 py-2 text-xs font-semibold text-[#291B12] hover:bg-[#F7EFE2] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#D97706]" />
            Download Invoice
          </button>
          <button
            type="button"
            onClick={() => reorderItems(activeOrder, products)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#291B12] px-3.5 py-2 text-xs font-semibold text-[#FFFBF5] hover:bg-[#3B281B] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            1-Click Reorder
          </button>
          {(activeOrder.status === 'Order Placed' ||
            activeOrder.status === 'Preparing Fresh' ||
            activeOrder.status === 'Ready for Pickup') &&
            activeOrder.dispatch?.status !== 'Picked Up' && (
              <button
                type="button"
                disabled={cancelling}
                onClick={() => handleCancelOrder(activeOrder)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60 cursor-pointer"
              >
                <XCircle className="h-3.5 w-3.5" />
                {cancelling ? 'Cancelling...' : 'Cancel Order'}
              </button>
            )}
          {activeOrder.status === 'Delivered' && !activeOrder.customerRating && (
            <button
              type="button"
              onClick={() => {
                setRatingOrder(activeOrder);
                setStars(5);
                setComment('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
            >
              <Star className="h-3.5 w-3.5" />
              Rate Order
            </button>
          )}
          {activeOrder.customerRating && (
            <span className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#15803D]">
              <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
              Rated {activeOrder.customerRating}/5
            </span>
          )}
        </div>

        {/* Active order items summary */}
        <div className="mt-6 grid gap-6 border-t border-[#291B12]/10 pt-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-[#291B12]">Items Ordered</h3>
            {activeOrder.items.map((item) => (
              <div key={item.id} className="flex items-center gap-3">
                <div className="h-12 w-12 overflow-hidden rounded-lg bg-[#F7EFE2] shrink-0">
                  <FoodImage
                    src={item.image}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#291B12] truncate">
                    {item.quantity} × {item.name}
                  </p>
                  <p className="text-xs text-[#6B5344] truncate">
                    {item.variantLabel}
                    {item.giftWrap ? ' · Gift Wrap' : ''}
                    {item.customizationSummary ? ` · ${item.customizationSummary}` : ''}
                  </p>
                </div>
                <span className="text-sm font-semibold text-[#291B12] tabular-nums">
                  {formatINR(item.lineTotal)}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-[#F7EFE2]/60 p-4 text-xs space-y-1.5">
            <p className="font-semibold text-[#291B12]">
              {activeOrder.deliverySlot === 'Pickup' ? 'Pickup Counter' : 'Delivery Address'}
            </p>
            <p className="text-[#291B12]">{activeOrder.address.recipientName}</p>
            <p className="text-[#6B5344] leading-relaxed">
              {activeOrder.address.line1}
              {activeOrder.address.landmark ? `, ${activeOrder.address.landmark}` : ''}
              <br />
              {activeOrder.address.area}, Rajamahendravaram – {activeOrder.address.pincode}
            </p>
            <p className="text-[#6B5344] pt-1">Phone: {activeOrder.customerPhone}</p>
            {activeOrder.loyaltyPointsEarned ? (
              <p className="pt-1 font-semibold text-[#15803D]">
                +{activeOrder.loyaltyPointsEarned} loyalty points earned
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* History list */}
      <div className="mt-10">
        <h3 className="font-display text-xl font-semibold text-[#291B12] mb-4">
          Order History
        </h3>
        <div className="divide-y divide-[#291B12]/10 rounded-2xl border border-[#291B12]/10 bg-white">
          {displayOrders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#FFFBF5]/70 transition-colors"
            >
              <button
                type="button"
                onClick={() => setTrackedOrderId(order.id)}
                className="text-left min-w-0 cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-bold text-[#291B12] tabular-nums">
                    {order.orderNumber}
                  </span>
                  <span aria-hidden="true" className="text-[#6B5344]">·</span>
                  <span className="font-medium text-[#15803D]">{order.status}</span>
                  <span aria-hidden="true" className="text-[#6B5344]">·</span>
                  <span className="text-xs text-[#6B5344]">
                    {formatTimeAgo(order.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#6B5344] truncate">
                  {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                </p>
              </button>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-sm font-bold text-[#291B12] tabular-nums">
                  {formatINR(order.totalAmount)}
                </span>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(order)}
                  className="rounded-lg border border-[#291B12]/15 px-2.5 py-1.5 text-xs font-medium text-[#291B12] hover:bg-[#F7EFE2] cursor-pointer"
                >
                  Receipt
                </button>
                <button
                  type="button"
                  onClick={() => reorderItems(order, products)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D97706] px-3 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-[#D97706] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reorder
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Invoice / Receipt Modal */}
      <AnimatePresence>
        {invoiceOrder && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInvoiceOrder(null)}
              className="absolute inset-0 bg-[#1D120B]/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative z-10 w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                aria-label="Close invoice"
                className="absolute top-4 right-4 text-[#6B5344] hover:text-[#291B12] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>

              <div id="customer-invoice-area" className="space-y-4">
                <div className="border-b border-[#291B12]/12 pb-3">
                  <h3 className="font-display text-xl font-bold text-[#291B12]">
                    {STORE_INFO.name}
                  </h3>
                  <p className="text-xs text-[#6B5344]">{STORE_INFO.address}</p>
                  <p className="text-xs text-[#6B5344]">Phone: {STORE_INFO.phone} · Tax Invoice</p>
                </div>

                <div className="flex justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#291B12]">
                      Order {invoiceOrder.orderNumber}
                    </p>
                    <p className="text-[#6B5344]">{invoiceOrder.customerName}</p>
                    <p className="text-[#6B5344]">{invoiceOrder.customerPhone}</p>
                  </div>
                  <div className="text-right text-[#6B5344]">
                    <p>{new Date(invoiceOrder.createdAt).toLocaleString('en-IN')}</p>
                    <p>{invoiceOrder.paymentMethod} · {invoiceOrder.paymentStatus}</p>
                    {invoiceOrder.gatewayPaymentId && (
                      <p className="font-mono text-[10px]">{invoiceOrder.gatewayPaymentId}</p>
                    )}
                  </div>
                </div>

                <table className="w-full text-xs border-y border-[#291B12]/10">
                  <thead>
                    <tr className="text-left text-[#6B5344]">
                      <th className="py-2">Item</th>
                      <th className="py-2 text-center">Qty</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#291B12]/6">
                    {invoiceOrder.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2">
                          <span className="font-medium text-[#291B12]">{item.name}</span>
                          <span className="block text-[10px] text-[#6B5344]">
                            {item.variantLabel}
                          </span>
                        </td>
                        <td className="py-2 text-center tabular-nums">{item.quantity}</td>
                        <td className="py-2 text-right tabular-nums font-medium">
                          {formatINR(item.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-[#6B5344]">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatINR(invoiceOrder.subtotal)}</span>
                  </div>
                  {invoiceOrder.discountAmount > 0 && (
                    <div className="flex justify-between text-[#15803D]">
                      <span>Discount</span>
                      <span className="tabular-nums">-{formatINR(invoiceOrder.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#6B5344]">
                    <span>Delivery Fee</span>
                    <span className="tabular-nums">
                      {invoiceOrder.deliveryFee === 0 ? 'FREE' : formatINR(invoiceOrder.deliveryFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#6B5344]">
                    <span>GST (5%)</span>
                    <span className="tabular-nums">{formatINR(invoiceOrder.taxAmount)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#291B12]/10 text-sm font-bold text-[#291B12]">
                    <span>Total Paid / Due</span>
                    <span className="tabular-nums">{formatINR(invoiceOrder.totalAmount)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="rounded-lg border border-[#291B12]/15 px-4 py-2 text-xs font-semibold text-[#291B12] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handlePrintInvoice}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Rate & Review Modal */}
      <AnimatePresence>
        {ratingOrder && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRatingOrder(null)}
              className="absolute inset-0 bg-[#1D120B]/60 backdrop-blur-sm"
            />
            <motion.form
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onSubmit={handleSubmitReview}
              className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#291B12]">
                    Rate Order {ratingOrder.orderNumber}
                  </h3>
                  <p className="text-xs text-[#6B5344]">
                    Share how your sweets & delivery tasted
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRatingOrder(null)}
                  className="text-[#6B5344] hover:text-[#291B12] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex justify-center gap-2 py-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStars(s)}
                    className="p-1 cursor-pointer transition-transform hover:scale-110"
                    aria-label={`Rate ${s} stars`}
                  >
                    <Star
                      className={`h-8 w-8 ${
                        s <= stars
                          ? 'fill-[#F59E0B] text-[#F59E0B]'
                          : 'text-[#291B12]/20'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                maxLength={400}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell us what you loved (freshness, packaging, delivery time)..."
                className="w-full rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] p-3 text-sm focus:border-[#D97706] focus:outline-none"
              />

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full rounded-xl bg-[#D97706] py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] disabled:opacity-60 cursor-pointer"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
};
