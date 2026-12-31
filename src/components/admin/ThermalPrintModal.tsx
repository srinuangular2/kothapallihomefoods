import React from 'react';
import { Printer, X } from 'lucide-react';
import type { Order, StoreSettings } from '../../types.ts';
import { STORE_INFO } from '../../data/seed.ts';
import { formatINR } from '../../lib/format.ts';

interface ThermalPrintModalProps {
  order: Order | null;
  mode: 'kot' | 'bill';
  settings: StoreSettings;
  onClose: () => void;
}

export const ThermalPrintModal: React.FC<ThermalPrintModalProps> = ({
  order,
  mode,
  settings,
  onClose,
}) => {
  if (!order) return null;

  const handlePrint = () => {
    document.body.classList.add('printing-thermal');
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove('printing-thermal');
    }, 300);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <h3 className="text-sm font-bold text-slate-900">
            {mode === 'kot' ? '80mm Kitchen Order Ticket (KOT)' : '80mm Thermal Customer Bill'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="p-5 max-h-[70vh] overflow-y-auto flex justify-center bg-slate-100">
          <div
            id="thermal-print-area"
            className="w-[302px] bg-white p-4 font-mono text-[11px] leading-snug text-black shadow-sm border border-dashed border-slate-300"
          >
            <div className="text-center border-b border-dashed border-black pb-2 mb-2">
              <p className="text-sm font-bold uppercase tracking-tight">
                Sri Kothapalli Sweets
              </p>
              {mode === 'bill' ? (
                <>
                  <p className="text-[10px]">Home Foods, Bakery & Juice Bar</p>
                  <p className="text-[9px] mt-0.5">
                    46-14-5C, Gandhi Park Rd, Danavaipeta
                    <br />
                    Rajamahendravaram, AP 533103
                  </p>
                  <p className="text-[9px]">Ph: +91 81436 77357</p>
                  <p className="text-[9px]">
                    GSTIN: {settings.gstNumber} | FSSAI: {settings.fssaiNumber}
                  </p>
                </>
              ) : (
                <p className="text-xs font-bold mt-1 bg-black text-white py-0.5">
                  *** KITCHEN ORDER TICKET ***
                </p>
              )}
            </div>

            <div className="space-y-0.5 border-b border-dashed border-black pb-2 mb-2">
              <div className="flex justify-between font-bold text-xs">
                <span>ORDER: {order.orderNumber}</span>
                <span>{order.deliverySlot.toUpperCase()}</span>
              </div>
              <div className="flex justify-between">
                <span>Date: {new Date(order.createdAt).toLocaleDateString('en-IN')}</span>
                <span>
                  {new Date(order.createdAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p>Customer: {order.customerName}</p>
              {mode === 'bill' && (
                <>
                  <p>Phone: {order.customerPhone}</p>
                  <p className="text-[10px]">
                    Addr: {order.address.line1}, {order.address.area} - {order.address.pincode}
                  </p>
                </>
              )}
            </div>

            {/* Items */}
            <div className="border-b border-dashed border-black pb-2 mb-2">
              <div className="flex justify-between font-bold border-b border-black pb-1 mb-1">
                <span>QTY  ITEM</span>
                {mode === 'bill' && <span>AMT</span>}
              </div>
              <div className="space-y-1.5">
                {order.items.map((item) => (
                  <div key={item.id}>
                    <div className="flex justify-between gap-2">
                      <span className={mode === 'kot' ? 'font-bold text-xs' : ''}>
                        {item.quantity}x {item.name}
                      </span>
                      {mode === 'bill' && (
                        <span className="tabular-nums shrink-0">
                          {formatINR(item.lineTotal)}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] pl-4">
                      [{item.variantLabel}]
                      {item.customizationSummary ? ` ${item.customizationSummary}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {order.instructions && (
              <div className="border-b border-dashed border-black pb-2 mb-2">
                <p className="font-bold">NOTE:</p>
                <p>{order.instructions}</p>
              </div>
            )}

            {mode === 'bill' ? (
              <div className="space-y-0.5 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatINR(order.subtotal)}</span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount ({order.couponCode})</span>
                    <span className="tabular-nums">-{formatINR(order.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span className="tabular-nums">
                    {order.deliveryFee === 0 ? 'FREE' : formatINR(order.deliveryFee)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>GST ({Math.round(settings.gstRate * 100)}%)</span>
                  <span className="tabular-nums">{formatINR(order.taxAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-black pt-1 mt-1 font-bold text-xs">
                  <span>TOTAL</span>
                  <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
                </div>
                <p className="text-center text-[10px] pt-2 border-t border-dashed border-black mt-2">
                  Payment: {order.paymentMethod}
                  {order.upiApp ? ` (${order.upiApp})` : ''} · {order.paymentStatus}
                </p>
                <p className="text-center text-[10px] mt-1">
                  Thank you! Visit {STORE_INFO.shortName} again.
                </p>
              </div>
            ) : (
              <div className="text-center text-[10px] font-bold">
                <p>PREP TIME: {order.prepMinutes || 25} MINS</p>
                <p className="mt-1">Check Eggless / Sugar / Gift Pack notes</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-slate-200 bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print 80mm {mode === 'kot' ? 'KOT' : 'Bill'}
          </button>
        </div>
      </div>
    </div>
  );
};
