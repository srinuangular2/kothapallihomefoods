import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import type { AnalyticsSummary } from '../../types.ts';
import { formatINR } from '../../lib/format.ts';

const PIE_COLORS = ['#D97706', '#0F172A', '#10B981', '#6366F1', '#F59E0B'];

export const AnalyticsPanel: React.FC<{ analytics: AnalyticsSummary | null }> = ({
  analytics,
}) => {
  const [range, setRange] = useState<'7d' | '30d' | 'festival'>('7d');

  if (!analytics) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Loading analytics...
      </div>
    );
  }

  const trendData =
    range === '7d'
      ? analytics.trend7d
      : range === '30d'
      ? analytics.trend30d
      : analytics.trendFestival;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Dashboard & Analytics</h1>
        <p className="text-xs text-slate-500">
          Revenue performance, peak kitchen hours, and category breakdown.
        </p>
      </div>

      {/* KPI Strip with % deltas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Today's Revenue</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatINR(analytics.dailyRevenue)}
          </p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#10B981] tabular-nums">
            <TrendingUp className="h-3.5 w-3.5" />
            +{Math.abs(analytics.revenueDeltaPct)}% vs yesterday
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Orders</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {analytics.completedOrdersCount + analytics.activeOrdersCount + analytics.cancelledOrdersCount}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#10B981] tabular-nums">
            +{analytics.ordersDeltaPct}% vs last week
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Average Order Value</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatINR(analytics.averageOrderValue)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#10B981] tabular-nums">
            +{analytics.aovDeltaPct}% vs last week
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Completed / Cancelled</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            <span className="text-[#10B981]">{analytics.completedOrdersCount}</span>
            <span className="text-slate-300 mx-1">/</span>
            <span className="text-[#EF4444]">{analytics.cancelledOrdersCount}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {analytics.activeOrdersCount} active right now
          </p>
        </div>
      </div>

      {/* Revenue Trend (7D / 30D / Festival) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Revenue Trend</h2>
            <p className="text-xs text-slate-500">Store sales across selected window</p>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {([
              { id: '7d', label: '7D' },
              { id: '30d', label: '30D' },
              { id: 'festival', label: 'Festival' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRange(t.id)}
                className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                  range === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D97706" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#D97706" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
              <Tooltip
                formatter={(val) => [formatINR(Number(val)), 'Revenue']}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#D97706"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#revGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Hourly order volume */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Hourly Order Volume</h2>
          <p className="text-xs text-slate-500 mb-4">Peak rush observed 4 PM – 8 PM</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.peakHours}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="hourLabel" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="orders" fill="#0F172A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Sales Breakdown by Category</h2>
          <p className="text-xs text-slate-500 mb-4">Sweets vs. Bakery vs. Juice Bar</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.categoryBreakdown}
                    dataKey="revenue"
                    nameKey="group"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {analytics.categoryBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatINR(Number(val))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5">
              {analytics.categoryBreakdown.map((item, idx) => (
                <div key={item.group} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                    />
                    <span className="truncate font-medium text-slate-700">{item.group}</span>
                  </div>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {item.percentage}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Top selling items */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Top Selling Items</h2>
          <div className="divide-y divide-slate-100">
            {analytics.topProducts.map((p, idx) => (
              <div key={p.name} className="flex items-center justify-between py-2.5 text-sm">
                <span className="font-medium text-slate-800 truncate pr-3">
                  {idx + 1}. {p.name}
                </span>
                <div className="flex items-center gap-5 shrink-0 tabular-nums text-xs">
                  <span className="text-slate-500">{p.quantity} sold</span>
                  <span className="font-bold text-slate-900">{formatINR(p.revenue)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Low Rating Alerts */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 mb-3">
            <AlertTriangle className="h-4 w-4 text-[#EF4444]" />
            Low Rating Alerts
          </h2>
          {analytics.lowRatingAlerts.length === 0 ? (
            <p className="text-xs text-slate-500">All recent orders rated 4★ or higher.</p>
          ) : (
            <div className="space-y-3">
              {analytics.lowRatingAlerts.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-red-200 bg-red-50/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {r.orderNumber} · {r.customerName}
                    </span>
                    <span className="font-bold text-red-700 tabular-nums">
                      {r.rating}.0 ★
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
