import React, { useState } from 'react';
import { BellRing, Clock, VolumeX, XCircle } from 'lucide-react';
import type { Order } from '../../types.ts';
import { formatINR } from '../../lib/format.ts';

interface NewOrderAlertModalProps {
  order: Order | null;
  rushExtraMinutes: number;
  rushHourMode: boolean;
  onAccept: (orderId: string, prepMinutes: number) => void;
  onReject: (orderId: string, reason: string) => void;
  onMute: () => void;
}

const REJECT_REASONS = [
  'Item out of stock',
  'Kitchen overloaded / high rush',
  'Delivery rider unavailable',
  'Closing soon',
  'Unserviceable address',
];

export const NewOrderAlertModal: React.FC<NewOrderAlertModalProps> = ({
  order,
  rushExtraMinutes,
  rushHourMode,
  onAccept,
  onReject,
  onMute,
}) => {
  const [selectedPrep, setSelectedPrep] = useState(25);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0]);

  if (!order) return null;

  const extra = rushHourMode ? rushExtraMinutes : 0;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border-2 border-[#EF4444] overflow-hidden animate-urgent-border">
        <div className="flex items-center justify-between bg-[#EF4444] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <BellRing className="h-5 w-5" />
            <div>
              <p className="text-xs font-medium opacity-90">Incoming Order Alert</p>
              <h2 className="text-lg font-bold tracking-tight">
                {order.orderNumber} · {formatINR(order.totalAmount)}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onMute}
            className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/30 cursor-pointer"
          >
            <VolumeX className="h-3.5 w-3.5" />
            Silence
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm border-b border-slate-200 pb-3">
            <div>
              <p className="font-bold text-slate-900">{order.customerName}</p>
              <p className="text-xs text-slate-500">
                {order.address.area} ({order.address.pincode}) · {order.customerPhone}
              </p>
            </div>
            <span
              className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                order.paymentMethod === 'COD'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {order.paymentMethod === 'COD'
                ? 'CASH ON DELIVERY'
                : `PAID · ${order.paymentMethod}${order.upiApp ? ` (${order.upiApp})` : ''}`}
            </span>
          </div>

          <ul className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {item.quantity} × {item.name}
                  </p>
                  <p className="text-xs text-slate-500">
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
            <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
              <strong>Customer Note:</strong> {order.instructions}
            </p>
          )}

          {!rejectMode ? (
            <>
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2">
                  <Clock className="h-3.5 w-3.5 text-[#D97706]" />
                  Select Kitchen Prep Time
                  {rushHourMode && (
                    <span className="text-[#D97706] font-bold">
                      (Rush Hour +{extra}m applied)
                    </span>
                  )}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[15, 25, 40].map((mins) => {
                    const total = mins + extra;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setSelectedPrep(mins)}
                        className={`rounded-lg border py-2.5 text-sm font-bold tabular-nums cursor-pointer transition-colors ${
                          selectedPrep === mins
                            ? 'border-[#10B981] bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {total} mins
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setRejectMode(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <XCircle className="h-4 w-4" />
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => onAccept(order.id, selectedPrep + extra)}
                  className="flex-1 rounded-xl bg-[#10B981] py-3 text-sm font-bold text-white hover:bg-emerald-600 active:scale-[0.98] transition-all cursor-pointer"
                >
                  Accept Order ({selectedPrep + extra}m Prep)
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Select Rejection Reason
              </label>
              <select
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
              >
                {REJECT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setRejectMode(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => onReject(order.id, rejectReason)}
                  className="flex-1 rounded-xl bg-[#EF4444] py-2.5 text-sm font-bold text-white hover:bg-red-600 cursor-pointer"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
