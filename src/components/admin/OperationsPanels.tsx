import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CalendarOff,
  MessageCircle,
  Printer,
  Search,
  Star,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  AdminRole,
  Coupon,
  CustomerCRMRecord,
  DeliveryZone,
  Order,
  ReviewItem,
  StaffMember,
  StoreSettings,
} from '../../types.ts';
import { formatINR, formatTimeAgo } from '../../lib/format.ts';
import { PWAInstallButton } from '../PWAControls.tsx';

/* 1. Order History Table */
export const OrderHistoryPanel: React.FC<{
  orders: Order[];
  role: AdminRole;
  onPrint: (order: Order, mode: 'kot' | 'bill') => void;
}> = ({ orders, role, onPrint }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.includes(q) ||
        o.address.area.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Order History</h1>
          <p className="text-xs text-slate-500">{filteredData.length} orders logged</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID or customer..."
              className="rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs focus:border-[#D97706] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Order Placed">Order Placed</option>
            <option value="Preparing Fresh">Preparing Fresh</option>
            <option value="Ready for Pickup">Ready for Pickup</option>
            <option value="Out for Delivery">Out for Delivery</option>
            <option value="Delivered">Delivered</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
            <tr>
              <th className="px-4 py-3">Order ID</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Payment</th>
              {role === 'owner' && <th className="px-4 py-3 text-right">Amount</th>}
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3 text-right">Print</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredData.length === 0 ? (
              <tr>
                <td
                  colSpan={role === 'owner' ? 7 : 6}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No orders match your search criteria.
                </td>
              </tr>
            ) : (
              filteredData.map((order) => {
                const cls =
                  order.status === 'Delivered'
                    ? 'bg-emerald-100 text-emerald-800'
                    : order.status === 'Rejected'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-800';
                return (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900 tabular-nums">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{order.customerName}</p>
                      <p className="text-[11px] text-slate-500">{order.address.area}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${cls}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {order.paymentMethod}
                      {order.upiApp ? ` (${order.upiApp})` : ''}
                    </td>
                    {role === 'owner' && (
                      <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">
                        {formatINR(order.totalAmount)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-slate-500 tabular-nums">
                      {formatTimeAgo(order.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPrint(order, 'kot')}
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          KOT
                        </button>
                        {role === 'owner' && (
                          <button
                            type="button"
                            onClick={() => onPrint(order, 'bill')}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Printer className="h-3 w-3" /> Bill
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* 2. Customers & CRM */
export const CustomersCRMPanel: React.FC<{ customers: CustomerCRMRecord[] }> = ({
  customers,
}) => {
  const [search, setSearch] = useState('');
  const [sortDesc, setSortDesc] = useState(true);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.area.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      sortDesc ? b.lifetimeSpend - a.lifetimeSpend : a.lifetimeSpend - b.lifetimeSpend
    );
  }, [customers, search, sortDesc]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customers & CRM</h1>
          <p className="text-xs text-slate-500">
            Repeat customers ranked by lifetime spend with 1-click WhatsApp offers.
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or phone..."
            className="rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs focus:border-[#D97706] focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Orders</th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => setSortDesc((v) => !v)}
                  className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900"
                >
                  Lifetime Spend <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3">Last Order</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((c) => {
              const phoneDigits = c.phone.replace(/\D/g, '').slice(-10);
              const msg = encodeURIComponent(
                `Namaskaram ${c.name} garu! Enjoy 10% off your next order at Sri Kothapalli Sweets & Bakery with code KOTHAPALLI10.`
              );
              return (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      +91 {c.phone} · {c.area}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-900 tabular-nums">
                    {c.totalOrders}
                  </td>
                  <td className="px-4 py-3 font-bold text-emerald-700 tabular-nums">
                    {formatINR(c.lifetimeSpend)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-slate-700 tabular-nums">
                      {formatTimeAgo(c.lastOrderDate)}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                      {c.lastOrderItems}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end">
                      <a
                        href={`https://wa.me/91${phoneDigits}?text=${msg}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600 whitespace-nowrap"
                      >
                        <MessageCircle className="h-3 w-3" />
                        Send WhatsApp Offer
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* 3. Offers & Coupons */
export const OffersCouponsPanel: React.FC<{
  coupons: Coupon[];
  onRefresh: () => Promise<void>;
}> = ({ coupons, onRefresh }) => {
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'percentage' | 'flat'>('percentage');
  const [value, setValue] = useState('10');
  const [minOrder, setMinOrder] = useState('300');
  const [maxDiscount, setMaxDiscount] = useState('150');
  const [usageLimit, setUsageLimit] = useState('200');
  const [expiresAt, setExpiresAt] = useState('2027-06-30');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    await fetch('/api/coupons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: code.trim().toUpperCase(),
        title: title.trim() || code.trim().toUpperCase(),
        description: `Save ${type === 'percentage' ? `${value}%` : `₹${value}`} on orders above ₹${minOrder}.`,
        discountType: type,
        value: Number(value) || 10,
        minOrderValue: Number(minOrder) || 0,
        maxDiscount: type === 'percentage' ? Number(maxDiscount) || undefined : undefined,
        usageLimit: Number(usageLimit) || 200,
        expiresAt,
        active: true,
      }),
    });
    setCode('');
    setTitle('');
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Offers & Coupons</h1>
        <p className="text-xs text-slate-500">
          Create promo codes with min order, max discount caps, expiry, and usage limits.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <input
          type="text"
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Coupon Code (e.g. UGADI20)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold uppercase"
        />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Offer Title"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as 'percentage' | 'flat')}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="percentage">Percentage (%)</option>
          <option value="flat">Flat Amount (₹)</option>
        </select>
        <input
          type="number"
          min={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Discount Value"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
        />
        <input
          type="number"
          min={0}
          value={minOrder}
          onChange={(e) => setMinOrder(e.target.value)}
          placeholder="Min Order (₹)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
        />
        <input
          type="number"
          min={0}
          value={maxDiscount}
          onChange={(e) => setMaxDiscount(e.target.value)}
          placeholder="Max Cap (₹)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
        />
        <input
          type="number"
          min={1}
          value={usageLimit}
          onChange={(e) => setUsageLimit(e.target.value)}
          placeholder="Usage Limit"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
        />
        <input
          type="date"
          value={expiresAt}
          onChange={(e) => setExpiresAt(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
        />
        <button
          type="submit"
          className="sm:col-span-2 lg:col-span-4 rounded-lg bg-[#D97706] py-2.5 text-xs font-bold text-white hover:bg-[#B45309] cursor-pointer"
        >
          Create Coupon Code
        </button>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {coupons.map((c) => (
          <div
            key={c.id}
            className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">{c.code}</span>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    c.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {c.active ? 'ACTIVE' : 'PAUSED'}
                </span>
              </div>
              <p className="text-xs text-slate-600">{c.description}</p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                Used {c.usedCount || 0} / {c.usageLimit || 200} · Expires {c.expiresAt || 'N/A'}
                {c.maxDiscount ? ` · Max ₹${c.maxDiscount}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/coupons/${c.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ active: !c.active }),
                  });
                  await onRefresh();
                }}
                className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {c.active ? 'Pause' : 'Enable'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/coupons/${c.id}`, { method: 'DELETE' });
                  await onRefresh();
                }}
                className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* 4. Delivery Zones Panel */
export const DeliveryZonesPanel: React.FC<{
  zones: DeliveryZone[];
  settings: StoreSettings;
  onSaveSettings: (patch: Partial<StoreSettings>) => Promise<void>;
  onRefresh: () => Promise<void>;
}> = ({ zones, settings, onSaveSettings, onRefresh }) => {
  const [area, setArea] = useState('');
  const [pin, setPin] = useState('');
  const [fee, setFee] = useState('30');
  const [minOrd, setMinOrd] = useState('200');
  const [eta, setEta] = useState('35–45 mins');
  const [freeThreshold, setFreeThreshold] = useState(String(settings.freeDeliveryThreshold));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Delivery & Zones</h1>
          <p className="text-xs text-slate-500">
            Manage Rajamahendravaram pincodes, radius fees, and free delivery threshold.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
          <span className="font-semibold text-slate-700">Free Delivery Above ₹</span>
          <input
            type="number"
            value={freeThreshold}
            onChange={(e) => setFreeThreshold(e.target.value)}
            className="w-20 rounded border border-slate-300 px-2 py-1 font-bold tabular-nums"
          />
          <button
            type="button"
            onClick={() => onSaveSettings({ freeDeliveryThreshold: Number(freeThreshold) || 499 })}
            className="rounded bg-[#0F172A] px-2.5 py-1 font-semibold text-white cursor-pointer"
          >
            Save
          </button>
        </div>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!area.trim() || !pin.trim()) return;
          await fetch('/api/zones', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              areaName: area.trim(),
              pincode: pin.trim(),
              deliveryFee: Number(fee) || 0,
              minOrderValue: Number(minOrd) || 0,
              etaMinutes: eta,
              active: true,
            }),
          });
          setArea('');
          setPin('');
          await onRefresh();
        }}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6"
      >
        <input
          type="text"
          required
          value={area}
          onChange={(e) => setArea(e.target.value)}
          placeholder="Area name"
          className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="text"
          required
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          placeholder="Pincode"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
        />
        <input
          type="number"
          value={fee}
          onChange={(e) => setFee(e.target.value)}
          placeholder="Fee ₹"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
        />
        <input
          type="number"
          value={minOrd}
          onChange={(e) => setMinOrd(e.target.value)}
          placeholder="Min ₹"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
        />
        <button
          type="submit"
          className="rounded-lg bg-[#D97706] text-xs font-bold text-white hover:bg-[#B45309] cursor-pointer"
        >
          Add Zone
        </button>
      </form>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {zones.map((z) => (
          <div
            key={z.id}
            className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-sm font-bold text-slate-900">
                {z.pincode} · {z.areaName}
              </p>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                Fee {z.deliveryFee === 0 ? 'Free' : `₹${z.deliveryFee}`} · Min ₹{z.minOrderValue} · {z.etaMinutes}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await fetch(`/api/zones/${z.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ active: !z.active }),
                });
                await onRefresh();
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-bold cursor-pointer ${
                z.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {z.active ? 'Active' : 'Paused'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

/* 5. Reviews & Ratings */
export const ReviewsPanel: React.FC<{
  reviews: ReviewItem[];
  onRefresh: () => Promise<void>;
}> = ({ reviews, onRefresh }) => {
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});

  const avg =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : '4.8';

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reviews & Ratings</h1>
          <p className="text-xs text-slate-500">
            Respond quickly to low ratings to protect customer retention.
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-slate-900 tabular-nums">{avg} ★</p>
          <p className="text-xs text-slate-500">{reviews.length} reviews</p>
        </div>
      </div>

      <div className="space-y-3">
        {reviews.map((r) => (
          <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {r.customerName}{' '}
                  <span className="font-mono text-xs font-normal text-slate-500">
                    ({r.orderNumber})
                  </span>
                </p>
                <p className="text-xs text-slate-500">
                  {r.category} · {formatTimeAgo(r.createdAt)}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                  r.rating <= 3
                    ? 'bg-red-100 text-red-700'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                <Star className="h-3 w-3 fill-current" />
                {r.rating}.0
              </span>
            </div>
            <p className="text-sm text-slate-700">{r.comment}</p>
            {r.reply ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700">
                <strong className="text-slate-900">Store Reply:</strong> {r.reply}
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={replyDraft[r.id] || ''}
                  onChange={(e) =>
                    setReplyDraft((prev) => ({ ...prev, [r.id]: e.target.value }))
                  }
                  placeholder="Write a polite reply to this customer..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const text = replyDraft[r.id]?.trim();
                    if (!text) return;
                    await fetch(`/api/admin/reviews/${r.id}/reply`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ reply: text }),
                    });
                    setReplyDraft((prev) => ({ ...prev, [r.id]: '' }));
                    await onRefresh();
                  }}
                  className="rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Send Reply
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

/* 6. Staff & Roles */
export const StaffRolesPanel: React.FC<{
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}> = ({ staff, onRefresh }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<AdminRole>('rider');
  const [vehicle, setVehicle] = useState('');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Staff & Roles</h1>
        <p className="text-xs text-slate-500">
          Manage RBAC access for Owner, Kitchen Manager, and in-house Delivery Riders.
        </p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !email.trim()) return;
          await fetch('/api/admin/staff', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: name.trim(),
              email: email.trim(),
              phone: phone.trim(),
              role,
              vehicleNumber: vehicle.trim() || undefined,
            }),
          });
          setName('');
          setEmail('');
          setPhone('');
          setVehicle('');
          await onRefresh();
        }}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-6"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="tel"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as AdminRole)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="owner">Owner / Admin</option>
          <option value="kitchen">Kitchen Manager</option>
          <option value="rider">Delivery Rider</option>
        </select>
        <input
          type="text"
          value={vehicle}
          onChange={(e) => setVehicle(e.target.value)}
          placeholder="Bike No. (Rider)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#D97706] text-xs font-bold text-white hover:bg-[#B45309] cursor-pointer"
        >
          <UserPlus className="h-3.5 w-3.5" /> Add
        </button>
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {staff.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-bold text-slate-900">
                {m.name}{' '}
                <span className="ml-1.5 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                  {m.role}
                </span>
              </p>
              <p className="text-xs text-slate-500">
                {m.email} · {m.phone}
                {m.vehicleNumber ? ` · ${m.vehicleNumber}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/admin/staff/${m.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ active: !m.active }),
                  });
                  await onRefresh();
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-bold cursor-pointer ${
                  m.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {m.active ? 'Active' : 'Disabled'}
              </button>
              {m.id !== 'stf-owner' && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/staff/${m.id}`, { method: 'DELETE' });
                    await onRefresh();
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* 7. Settings, Store Hours & Holiday Calendar */
export const SettingsHoursPanel: React.FC<{
  settings: StoreSettings;
  onSave: (patch: Partial<StoreSettings>) => Promise<void>;
}> = ({ settings, onSave }) => {
  const [holDate, setHolDate] = useState('');
  const [holReason, setHolReason] = useState('');
  const [gst, setGst] = useState(settings.gstNumber);
  const [fssai, setFssai] = useState(settings.fssaiNumber);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Settings & Store Hours</h1>
          <p className="text-xs text-slate-500">
            Configure GST/FSSAI bill details, weekly opening hours, holidays, and tablet PWA.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Weekly hours */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Weekly Opening Hours</h2>
          <div className="divide-y divide-slate-100">
            {settings.weeklyHours.map((day, idx) => (
              <div key={day.day} className="flex items-center justify-between py-2.5 text-xs gap-2">
                <label className="flex items-center gap-2 font-semibold text-slate-800 w-28">
                  <input
                    type="checkbox"
                    checked={day.open}
                    onChange={() => {
                      const next = settings.weeklyHours.map((d, i) =>
                        i === idx ? { ...d, open: !d.open } : d
                      );
                      onSave({ weeklyHours: next });
                    }}
                  />
                  {day.day}
                </label>
                {day.open ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={day.from}
                      onChange={(e) => {
                        const next = settings.weeklyHours.map((d, i) =>
                          i === idx ? { ...d, from: e.target.value } : d
                        );
                        onSave({ weeklyHours: next });
                      }}
                      className="rounded border border-slate-300 px-2 py-1 tabular-nums"
                    />
                    <span className="text-slate-400">–</span>
                    <input
                      type="time"
                      value={day.to}
                      onChange={(e) => {
                        const next = settings.weeklyHours.map((d, i) =>
                          i === idx ? { ...d, to: e.target.value } : d
                        );
                        onSave({ weeklyHours: next });
                      }}
                      className="rounded border border-slate-300 px-2 py-1 tabular-nums"
                    />
                  </div>
                ) : (
                  <span className="text-red-600 font-semibold">Closed</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Compliance & Holiday Leave */}
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Thermal Bill & Compliance</h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  GSTIN
                </label>
                <input
                  type="text"
                  value={gst}
                  onChange={(e) => setGst(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  FSSAI License No.
                </label>
                <input
                  type="text"
                  value={fssai}
                  onChange={(e) => setFssai(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSave({ gstNumber: gst, fssaiNumber: fssai })}
              className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save Compliance Details
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <CalendarOff className="h-4 w-4 text-[#D97706]" />
              Schedule Holiday / Leave
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!holDate || !holReason.trim()) return;
                const next = [
                  ...settings.holidays,
                  { id: `hol-${Date.now()}`, date: holDate, reason: holReason.trim() },
                ];
                onSave({ holidays: next });
                setHolDate('');
                setHolReason('');
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="date"
                required
                value={holDate}
                onChange={(e) => setHolDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
              />
              <input
                type="text"
                required
                value={holReason}
                onChange={(e) => setHolReason(e.target.value)}
                placeholder="Reason (e.g. Festival leave)"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#D97706] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Add
              </button>
            </form>
            <div className="divide-y divide-slate-100">
              {settings.holidays.map((h) => (
                <div key={h.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <span className="font-mono font-bold text-slate-900">{h.date}</span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="text-slate-600">{h.reason}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSave({ holidays: settings.holidays.filter((x) => x.id !== h.id) })
                    }
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
