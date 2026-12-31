import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import type {
  AdminRole,
  DeliveryDispatchStatus,
  DeliveryProviderId,
  Order,
  StaffMember,
  StoreSettings,
} from '../../types.ts';
import { formatClockTime, formatINR } from '../../lib/format.ts';

interface LiveOrdersBoardProps {
  orders: Order[];
  riders: StaffMember[];
  settings: StoreSettings;
  role: AdminRole;
  onAccept: (orderId: string, prepMinutes: number) => Promise<void>;
  onReject: (orderId: string, reason: string) => Promise<void>;
  onStatusChange: (
    orderId: string,
    status: Order['status'],
    extra?: { assignedRiderId?: string }
  ) => Promise<void>;
  onBookRider: (
    orderId: string,
    opts?: { providerId?: DeliveryProviderId; inHouseRiderId?: string; retry?: boolean }
  ) => Promise<void>;
  onCancelRider: (orderId: string) => Promise<void>;
  onFailoverRider: (orderId: string) => Promise<void>;
  onSimulateWebhook: (orderId: string, status: DeliveryDispatchStatus) => Promise<void>;
  onPrint: (order: Order, mode: 'kot' | 'bill') => void;
  onSimulateOrder: () => Promise<void>;
}

const REJECT_REASONS = [
  'Item out of stock',
  'Kitchen overloaded / high rush',
  'Delivery rider unavailable',
  'Closing soon',
  'Unserviceable address',
];

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function useNowTick() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function formatMMSS(remainingSec: number): string {
  const abs = Math.max(0, Math.floor(remainingSec));
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function dispatchBadgeClass(status?: DeliveryDispatchStatus): string {
  switch (status) {
    case 'Rider Assigned':
    case 'Arrived at Store':
      return 'bg-emerald-100 text-emerald-800';
    case 'Picked Up':
    case 'Delivered':
      return 'bg-sky-100 text-sky-800';
    case 'Searching Rider':
      return 'bg-amber-100 text-amber-800';
    case 'Held Until Ready':
      return 'bg-purple-100 text-purple-800';
    case 'Failed':
    case 'Cancelled':
      return 'bg-red-100 text-red-700';
    default:
      return 'bg-slate-100 text-slate-600';
  }
}

export const LiveOrdersBoard: React.FC<LiveOrdersBoardProps> = ({
  orders,
  riders,
  settings,
  role,
  onAccept,
  onReject,
  onStatusChange,
  onBookRider,
  onCancelRider,
  onFailoverRider,
  onSimulateWebhook,
  onPrint,
  onSimulateOrder,
}) => {
  const now = useNowTick();
  const [prepChoice, setPrepChoice] = useState<Record<string, number>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0]);
  const [riderChoice, setRiderChoice] = useState<Record<string, string>>({});
  const [cardTab, setCardTab] = useState<Record<string, 'order' | 'dispatch'>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'new' | 'preparing' | 'ready'>(
    role === 'rider' ? 'ready' : 'new'
  );
  const [simulating, setSimulating] = useState(false);

  const newOrders = orders.filter((o) => o.status === 'Order Placed');
  const preparingOrders = orders.filter((o) => o.status === 'Preparing Fresh');
  const readyOrders = orders.filter(
    (o) => o.status === 'Ready for Pickup' || o.status === 'Out for Delivery'
  );

  const rushExtra = settings.rushHourMode ? settings.rushExtraMinutes : 0;

  const runAction = async (orderId: string, fn: () => Promise<void>) => {
    setBusyOrderId(orderId);
    try {
      await fn();
    } finally {
      setBusyOrderId(null);
    }
  };

  const renderCardTabs = (order: Order) => {
    const active = cardTab[order.id] || 'order';
    const dStatus = order.dispatch?.status;
    return (
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
        <button
          type="button"
          onClick={() => setCardTab((prev) => ({ ...prev, [order.id]: 'order' }))}
          className={`rounded-md py-1.5 cursor-pointer transition-colors ${
            active === 'order'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Order Details
        </button>
        <button
          type="button"
          onClick={() => setCardTab((prev) => ({ ...prev, [order.id]: 'dispatch' }))}
          className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 cursor-pointer transition-colors ${
            active === 'dispatch'
              ? 'bg-white text-slate-900 shadow-xs'
              : order.dispatch?.urgentAlert
              ? 'text-red-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Bike className="h-3 w-3" />
          Dispatch Logs
          {dStatus && dStatus !== 'Unassigned' && (
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                order.dispatch?.urgentAlert
                  ? 'bg-red-500 animate-ping'
                  : dStatus === 'Rider Assigned' || dStatus === 'Picked Up'
                  ? 'bg-emerald-500'
                  : 'bg-amber-500'
              }`}
            />
          )}
        </button>
      </div>
    );
  };

  const renderDispatchTab = (order: Order) => {
    const d = order.dispatch;
    const isBusy = busyOrderId === order.id;
    const selectedRider = riderChoice[order.id] || order.assignedRiderId || riders[0]?.id || '';
    const customerFee = d?.customerDeliveryFee ?? order.deliveryFee;
    const bookingFee = d?.bookingFee;
    const delta =
      typeof bookingFee === 'number' ? customerFee - bookingFee : null;
    const trackUrl = safeExternalUrl(d?.liveTrackingUrl);

    if (order.deliverySlot === 'Pickup') {
      return (
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
          Customer selected <strong>Store Pickup</strong> at Gandhi Park Rd. No courier dispatch required.
        </div>
      );
    }

    return (
      <div className="space-y-3 text-xs">
        {/* Urgent Alert Banner inside card */}
        {d?.urgentAlert && (
          <div className="rounded-lg border border-red-300 bg-red-50 p-2.5 text-red-800 space-y-2">
            <div className="flex items-start gap-1.5 font-bold">
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
              <span>{d.urgentAlertMessage || 'All external riders failed!'}</span>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                runAction(order.id, () =>
                  onBookRider(order.id, {
                    providerId: 'in_house',
                    inHouseRiderId: selectedRider || undefined,
                  })
                )
              }
              className="w-full rounded-md bg-[#EF4444] py-1.5 text-[11px] font-bold text-white hover:bg-red-600 cursor-pointer"
            >
              1-Click Assign In-House Rider
            </button>
          </div>
        )}

        {/* Status & Provider header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`rounded px-2 py-0.5 text-[10px] font-bold ${dispatchBadgeClass(
              d?.status
            )}`}
          >
            {d?.status || 'Unassigned'}
          </span>
          {d?.partnerLabel && (
            <span className="font-semibold text-slate-800">{d.partnerLabel}</span>
          )}
        </div>

        {/* Hold notice for custom/scheduled */}
        {d?.status === 'Held Until Ready' && d.holdReason && (
          <p className="rounded-lg bg-purple-50 border border-purple-200 px-2.5 py-2 text-[11px] text-purple-900">
            {d.holdReason}
          </p>
        )}

        {/* Tracking IDs & Fees Comparison */}
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-[11px]">
          <div>
            <p className="text-slate-400">Customer Fee</p>
            <p className="font-bold text-slate-900 tabular-nums">
              {customerFee === 0 ? 'FREE' : formatINR(customerFee)}
            </p>
          </div>
          <div>
            <p className="text-slate-400">3PL Booking Fee</p>
            <p className="font-bold text-slate-900 tabular-nums">
              {typeof bookingFee === 'number' ? formatINR(bookingFee) : '—'}
              {delta !== null && role === 'owner' && (
                <span
                  className={`ml-1 text-[10px] font-semibold ${
                    delta >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  ({delta >= 0 ? `+${delta}` : delta})
                </span>
              )}
            </p>
          </div>
          {d?.providerOrderId && (
            <div className="col-span-2 flex flex-wrap justify-between gap-1 border-t border-slate-200/80 pt-1.5 font-mono text-[10px] text-slate-600">
              <span>ID: {d.providerOrderId}</span>
              {d.awbCode && <span>AWB: {d.awbCode}</span>}
            </div>
          )}
        </div>

        {/* Assigned Rider Info */}
        {(d?.riderName || d?.deliveryOtp) && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-slate-900 truncate">
                  {d.riderName || 'Awaiting Rider'}
                </p>
                {d.vehicleNumber && (
                  <p className="font-mono text-[10px] text-slate-600">{d.vehicleNumber}</p>
                )}
              </div>
              {d.deliveryOtp && (
                <span className="inline-flex items-center gap-1 rounded bg-white border border-emerald-300 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-900">
                  <KeyRound className="h-3 w-3" /> OTP {d.deliveryOtp}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {d.riderPhone && (
                <a
                  href={`tel:${d.riderPhone}`}
                  className="inline-flex items-center gap-1 rounded bg-white border border-emerald-300 px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <Phone className="h-3 w-3" /> Call Rider
                </a>
              )}
              {trackUrl && (
                <a
                  href={trackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded bg-white border border-slate-300 px-2 py-1 text-[10px] font-bold text-slate-800 hover:bg-slate-100"
                >
                  <ExternalLink className="h-3 w-3 text-[#D97706]" /> Live Tracking
                </a>
              )}
            </div>
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap gap-1.5">
          {(!d ||
            d.status === 'Unassigned' ||
            d.status === 'Held Until Ready' ||
            d.status === 'Cancelled' ||
            d.status === 'Failed') && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => runAction(order.id, () => onBookRider(order.id))}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#D97706] py-1.5 px-2.5 text-[11px] font-bold text-white hover:bg-[#B45309] disabled:opacity-50 cursor-pointer"
            >
              <Bike className="h-3 w-3" />
              {d?.providerOrderId ? 'Rebook Rider' : 'Book Rider Now'}
            </button>
          )}
          {d?.providerOrderId &&
            d.status !== 'Delivered' &&
            d.status !== 'Cancelled' && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    runAction(order.id, () => onBookRider(order.id, { retry: true }))
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white py-1.5 px-2 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${isBusy ? 'animate-spin' : ''}`} />
                  Retry / Rebook
                </button>
                {role !== 'rider' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runAction(order.id, () => onCancelRider(order.id))}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 py-1.5 px-2 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    <XCircle className="h-3 w-3" />
                    Cancel Rider
                  </button>
                )}
              </>
            )}
        </div>

        {/* Sandbox Webhook & Failover Test Bar */}
        {role !== 'rider' && d?.status !== 'Delivered' && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2 space-y-1.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">
              Simulate Live Status / Timeout Failover
            </p>
            <div className="flex flex-wrap gap-1">
              {(['Searching Rider', 'Arrived at Store', 'Picked Up', 'Delivered'] as DeliveryDispatchStatus[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={isBusy}
                    onClick={() => runAction(order.id, () => onSimulateWebhook(order.id, st))}
                    className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {st === 'Searching Rider'
                      ? 'Searching'
                      : st === 'Arrived at Store'
                      ? 'Arrived'
                      : st}
                  </button>
                )
              )}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => runAction(order.id, () => onFailoverRider(order.id))}
                className="inline-flex items-center gap-0.5 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
              >
                <AlertTriangle className="h-2.5 w-2.5" />
                Next Provider
              </button>
            </div>
          </div>
        )}

        {/* Chronological Dispatch Logs */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase text-slate-500">
            Attempt & Webhook Logs ({d?.logs?.length || 0})
          </p>
          {!d?.logs || d.logs.length === 0 ? (
            <p className="text-[11px] text-slate-400 italic">
              No dispatch events yet. Accepts auto-book based on Admin Settings.
            </p>
          ) : (
            <ul className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
              {d.logs.map((log) => (
                <li
                  key={log.id}
                  className="rounded-md border border-slate-100 bg-slate-50 px-2 py-1.5 text-[10px] leading-snug"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-slate-800">
                    <span className="uppercase">{log.provider.replace('_', ' ')} · {log.status}</span>
                    <span className="font-mono text-slate-400">
                      {formatClockTime(log.timestamp)}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-0.5">{log.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  };

  const handleSim = async () => {
    setSimulating(true);
    try {
      await onSimulateOrder();
    } finally {
      setSimulating(false);
    }
  };

  const renderNewCard = (order: Order) => {
    const elapsedSec = (now - new Date(order.createdAt).getTime()) / 1000;
    const remainingSec = settings.acceptTimeoutSeconds - elapsedSec;
    const basePrep = prepChoice[order.id] ?? 25;
    const finalPrep = basePrep + rushExtra;
    const tab = cardTab[order.id] || 'order';

    return (
      <article
        key={order.id}
        className="rounded-xl border-2 border-[#EF4444]/60 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {order.orderNumber}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  order.paymentMethod === 'COD'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {order.paymentMethod === 'COD' ? 'COD' : `PAID · ${order.paymentMethod}`}
              </span>
            </div>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {order.customerName}
            </p>
            <p className="text-xs text-slate-500">
              {order.address.area} ({order.address.pincode})
            </p>
          </div>

          <div
            className={`rounded-md px-2 py-1 text-xs font-mono font-bold tabular-nums shrink-0 ${
              remainingSec < 45
                ? 'bg-red-100 text-red-700'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {remainingSec > 0 ? `${formatMMSS(remainingSec)}` : 'OVERDUE'}
          </div>
        </div>

        {renderCardTabs(order)}

        {tab === 'dispatch' ? (
          renderDispatchTab(order)
        ) : (
          <>
            <ul className="space-y-1.5 border-y border-slate-100 py-2.5 text-xs">
              {order.items.map((item) => (
                <li key={item.id} className="flex justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900">{item.quantity}×</span>{' '}
                    <span className="text-slate-800 font-medium">{item.name}</span>
                    <p className="text-[11px] text-slate-500 pl-4">
                      {item.variantLabel}
                      {item.customizationSummary ? ` · ${item.customizationSummary}` : ''}
                    </p>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                    {formatINR(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>

            {order.instructions && (
              <p className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900">
                Note: {order.instructions}
              </p>
            )}

            <div className="flex items-center justify-between text-sm font-bold text-slate-900">
              <span>Order Total</span>
              <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
            </div>

            {rejectingId === order.id ? (
              <div className="space-y-2 pt-1">
                <select
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                >
                  {REJECT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectingId(null)}
                    className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onReject(order.id, rejectReason);
                      setRejectingId(null);
                    }}
                    className="flex-1 rounded-lg bg-[#EF4444] py-2 text-xs font-bold text-white hover:bg-red-600 cursor-pointer"
                  >
                    Confirm Reject
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <p className="text-[11px] font-medium text-slate-500 mb-1.5">
                    Prep Time {rushExtra > 0 ? `(+${rushExtra}m Rush Hour)` : ''}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[15, 25, 40].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPrepChoice((prev) => ({ ...prev, [order.id]: m }))}
                        className={`rounded-md border py-1.5 text-xs font-bold tabular-nums cursor-pointer ${
                          basePrep === m
                            ? 'border-[#10B981] bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {m + rushExtra}m
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRejectingId(order.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => onAccept(order.id, finalPrep)}
                    className="flex-1 rounded-lg bg-[#10B981] py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    Accept ({finalPrep}m)
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </article>
    );
  };

  const renderPreparingCard = (order: Order) => {
    const startMs = new Date(order.acceptedAt || order.updatedAt).getTime();
    const targetMs = startMs + (order.prepMinutes || 25) * 60 * 1000;
    const remainingSec = (targetMs - now) / 1000;
    const tab = cardTab[order.id] || 'order';

    return (
      <article
        key={order.id}
        className={`rounded-xl border bg-white p-4 shadow-xs space-y-3 ${
          order.dispatch?.urgentAlert ? 'border-red-400 ring-1 ring-red-200' : 'border-amber-300'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {order.orderNumber}
              </span>
              {order.dispatch?.status && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${dispatchBadgeClass(
                    order.dispatch.status
                  )}`}
                >
                  {order.dispatch.status}
                </span>
              )}
            </div>
            <p className="text-sm font-semibold text-slate-900">{order.customerName}</p>
            <p className="text-xs text-slate-500">
              {order.items.length} items · {order.deliverySlot}
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-mono font-bold tabular-nums shrink-0 ${
              remainingSec < 0
                ? 'bg-red-100 text-red-700'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            <Clock className="h-3 w-3" />
            {remainingSec >= 0 ? formatMMSS(remainingSec) : `-${formatMMSS(-remainingSec)}`}
          </div>
        </div>

        {renderCardTabs(order)}

        {tab === 'dispatch' ? (
          renderDispatchTab(order)
        ) : (
          <>
            <ul className="space-y-1.5 border-y border-slate-100 py-2.5 text-xs">
              {order.items.map((item) => (
                <li key={item.id}>
                  <span className="font-bold text-slate-900">{item.quantity}×</span>{' '}
                  <span className="font-medium text-slate-800">{item.name}</span>
                  <span className="text-slate-500"> ({item.variantLabel})</span>
                  {item.customizationSummary && (
                    <p className="pl-4 text-[11px] font-medium text-[#B45309]">
                      {item.customizationSummary}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onPrint(order, 'kot')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print KOT
              </button>
              <button
                type="button"
                onClick={() => onStatusChange(order.id, 'Ready for Pickup')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D97706] py-2 text-xs font-bold text-white hover:bg-[#B45309] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Ready for Dispatch
              </button>
            </div>
          </>
        )}
      </article>
    );
  };

  const renderReadyCard = (order: Order) => {
    const selectedRider = riderChoice[order.id] || order.assignedRiderId || riders[0]?.id || '';
    const mapsQuery = encodeURIComponent(
      `${order.address.line1}, ${order.address.area}, Rajamahendravaram ${order.address.pincode}`
    );
    const tab = cardTab[order.id] || 'order';

    return (
      <article
        key={order.id}
        className={`rounded-xl border bg-white p-4 shadow-xs space-y-3 ${
          order.dispatch?.urgentAlert
            ? 'border-red-400 ring-1 ring-red-200'
            : order.status === 'Out for Delivery'
            ? 'border-emerald-300'
            : 'border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {order.orderNumber}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  order.status === 'Out for Delivery'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-sky-100 text-sky-800'
                }`}
              >
                {order.status === 'Out for Delivery' ? 'ON THE WAY' : 'READY FOR PICKUP'}
              </span>
            </div>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {order.customerName}
            </p>
            <p className="text-xs text-slate-500">
              {order.address.line1}, {order.address.area} ({order.address.pincode})
            </p>
          </div>
          <span className="text-sm font-bold text-slate-900 tabular-nums">
            {formatINR(order.totalAmount)}
          </span>
        </div>

        {renderCardTabs(order)}

        {tab === 'dispatch' ? (
          renderDispatchTab(order)
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <a
                href={`tel:${order.customerPhone}`}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Phone className="h-3 w-3 text-[#10B981]" />
                Call {order.customerPhone}
              </a>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-100"
              >
                <ExternalLink className="h-3 w-3 text-[#D97706]" />
                Google Maps
              </a>
              {role !== 'rider' && (
                <button
                  type="button"
                  onClick={() => onPrint(order, 'bill')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  <Printer className="h-3 w-3" />
                  Bill
                </button>
              )}
            </div>

            {order.status === 'Ready for Pickup' && (
              <div className="space-y-2 pt-1">
                {riders.length > 0 && (
                  <select
                    value={selectedRider}
                    onChange={(e) =>
                      setRiderChoice((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    {riders.map((r) => (
                      <option key={r.id} value={r.id}>
                        In-House: {r.name} {r.vehicleNumber ? `(${r.vehicleNumber})` : ''}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onStatusChange(order.id, 'Out for Delivery', {
                      assignedRiderId: selectedRider,
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Truck className="h-3.5 w-3.5" />
                  Mark Out for Delivery
                </button>
              </div>
            )}

            {order.status === 'Out for Delivery' && (
              <div className="space-y-2 pt-1">
                {order.assignedRiderName && (
                  <p className="text-xs text-slate-600">
                    Rider:{' '}
                    <strong className="text-slate-900">{order.assignedRiderName}</strong>
                    {order.dispatch?.deliveryOtp && (
                      <span className="ml-2 font-mono text-[11px] font-bold text-emerald-700">
                        OTP: {order.dispatch.deliveryOtp}
                      </span>
                    )}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => onStatusChange(order.id, 'Delivered')}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#10B981] py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Delivered
                </button>
              </div>
            )}
          </>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {role === 'rider' ? 'Dispatch & Rider Queue' : 'Live Orders Queue'}
          </h1>
          <p className="text-xs text-slate-500">
            Real-time SSE stream active · {newOrders.length} pending ·{' '}
            {preparingOrders.length} preparing · {readyOrders.length} ready/dispatch
          </p>
        </div>

        {role !== 'rider' && (
          <button
            type="button"
            disabled={simulating}
            onClick={handleSim}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B45309] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {simulating ? 'Triggering...' : 'Simulate Incoming Order'}
          </button>
        )}
      </div>

      {/* Mobile / Tablet compact tab switcher */}
      {role !== 'rider' && (
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab('new')}
            className={`rounded-md py-2 text-xs font-bold cursor-pointer ${
              mobileTab === 'new' ? 'bg-white text-red-600 shadow-xs' : 'text-slate-600'
            }`}
          >
            New ({newOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('preparing')}
            className={`rounded-md py-2 text-xs font-bold cursor-pointer ${
              mobileTab === 'preparing' ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            Preparing ({preparingOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('ready')}
            className={`rounded-md py-2 text-xs font-bold cursor-pointer ${
              mobileTab === 'ready' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            Ready ({readyOrders.length})
          </button>
        </div>
      )}

      {role === 'rider' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {readyOrders.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
              No orders waiting for pickup right now.
            </div>
          ) : (
            readyOrders.map(renderReadyCard)
          )}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Column 1: New / Pending */}
          <div className={`${mobileTab === 'new' ? 'block' : 'hidden'} lg:block space-y-3`}>
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">New / Pending</h2>
              <span className="font-mono text-xs font-bold text-[#EF4444] tabular-nums">
                {newOrders.length}
              </span>
            </div>
            {newOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                No incoming orders pending.
              </div>
            ) : (
              newOrders.map(renderNewCard)
            )}
          </div>

          {/* Column 2: Preparing */}
          <div className={`${mobileTab === 'preparing' ? 'block' : 'hidden'} lg:block space-y-3`}>
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">Preparing in Kitchen</h2>
              <span className="font-mono text-xs font-bold text-[#D97706] tabular-nums">
                {preparingOrders.length}
              </span>
            </div>
            {preparingOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                Kitchen queue is clear.
              </div>
            ) : (
              preparingOrders.map(renderPreparingCard)
            )}
          </div>

          {/* Column 3: Ready / Out for Delivery */}
          <div className={`${mobileTab === 'ready' ? 'block' : 'hidden'} lg:block space-y-3`}>
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-sm font-bold text-slate-900">
                Ready / Out for Delivery
              </h2>
              <span className="font-mono text-xs font-bold text-[#10B981] tabular-nums">
                {readyOrders.length}
              </span>
            </div>
            {readyOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                No orders awaiting dispatch.
              </div>
            ) : (
              readyOrders.map(renderReadyCard)
            )}
          </div>
        </div>
      )}
    </div>
  );
};
