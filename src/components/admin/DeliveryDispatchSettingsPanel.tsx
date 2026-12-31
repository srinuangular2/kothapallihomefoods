import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bike,
  Check,
  Copy,
  GripVertical,
  KeyRound,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import type {
  AutoDispatchMode,
  DeliveryDispatchSettings,
  DeliveryProviderConfig,
} from '../../types.ts';
import { formatINR } from '../../lib/format.ts';

interface DeliveryDispatchSettingsPanelProps {
  settings: DeliveryDispatchSettings;
  adminToken: string;
  onUpdated: (next: DeliveryDispatchSettings) => void;
}

const MODES: { id: AutoDispatchMode; title: string; desc: string }[] = [
  {
    id: 'auto_on_accept',
    title: 'Automatic on Accept',
    desc: 'Books nearest 3PL rider instantly when kitchen accepts standard orders; holds cakes/scheduled slots until Ready.',
  },
  {
    id: 'manual',
    title: 'Manual Book Button',
    desc: 'Staff reviews each order and clicks "Book Rider" inside the Dispatch Logs tab.',
  },
  {
    id: 'in_house_only',
    title: 'In-House Only',
    desc: 'Disables external APIs during heavy rain or festival surges; uses store delivery staff only.',
  },
];

export const DeliveryDispatchSettingsPanel: React.FC<DeliveryDispatchSettingsPanelProps> = ({
  settings,
  adminToken,
  onUpdated,
}) => {
  const [draft, setDraft] = useState<DeliveryDispatchSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [expandedVaultId, setExpandedVaultId] = useState<string | null>('shiprocket_quick');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const persist = async (next: DeliveryDispatchSettings, label = 'Settings saved') => {
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/admin/delivery/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(next),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not save delivery settings.');
        return;
      }
      setDraft(data as DeliveryDispatchSettings);
      onUpdated(data as DeliveryDispatchSettings);
      setSavedNotice(label);
      window.setTimeout(() => setSavedNotice(null), 2600);
    } catch {
      setErrorMsg('Network error saving delivery settings.');
    } finally {
      setSaving(false);
    }
  };

  const reorderProviders = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= draft.providers.length) return;
    const copy = draft.providers.slice();
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    const reindexed = copy.map((p, i) => ({ ...p, priority: i + 1 }));
    setDraft((prev) => ({ ...prev, providers: reindexed }));
  };

  const updateProvider = (id: string, patch: Partial<DeliveryProviderConfig>) => {
    setDraft((prev) => ({
      ...prev,
      providers: prev.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const lowWalletProviders = draft.providers.filter(
    (p) => p.id !== 'in_house' && p.enabled && p.walletBalance < p.lowWalletThreshold
  );

  const copyWebhook = (path: string) => {
    const full = `${window.location.origin}${path}`;
    navigator.clipboard?.writeText(full).catch(() => {});
    setCopiedKey(path);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">
              Hyperlocal 3PL Auto-Dispatch
            </h1>
            <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FBBF24]">
              /admin/settings/delivery
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#D97706] shrink-0" />
            Pickup Hub: {draft.pickupAddress}
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => persist(draft, 'Delivery dispatch configuration saved!')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-4 py-2 text-xs font-bold text-white hover:bg-[#B45309] disabled:opacity-60 cursor-pointer"
        >
          {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          {saving ? 'Saving...' : 'Save Dispatch Settings'}
        </button>
      </div>

      {savedNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          {savedNotice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Low Wallet Alert Banner */}
      {lowWalletProviders.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-amber-900">
                Low Courier Wallet Balance Alert
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                {lowWalletProviders
                  .map((p) => `${p.name} (${formatINR(p.walletBalance)} left)`)
                  .join(' · ')}{' '}
                — recharge soon to prevent auto-dispatch skips during evening rush.
              </p>
            </div>
          </div>
          <span className="rounded-md bg-amber-200/70 px-2.5 py-1 text-[11px] font-bold text-amber-900">
            Threshold: {formatINR(draft.lowWalletAlertThreshold)}
          </span>
        </div>
      )}

      {/* 1. Auto-Dispatch Mode Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-[#D97706]" />
          <h2 className="text-sm font-bold text-slate-900">Auto-Dispatch Mode</h2>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {MODES.map((m) => {
            const active = draft.autoDispatchMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, autoDispatchMode: m.id }))}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#D97706] bg-amber-50/70 ring-1 ring-[#D97706]/40'
                    : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">{m.title}</span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      active ? 'bg-[#10B981]' : 'bg-slate-300'
                    }`}
                  />
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  {m.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Smart Automation Rules */}
        <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoBookInstantOnPayment}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  autoBookInstantOnPayment: e.target.checked,
                }))
              }
              className="mt-0.5 accent-[#D97706]"
            />
            <span>
              <strong className="block text-slate-900">Book Immediately on Payment</strong>
              <span className="text-slate-500">
                For standard prepaid items (sweets, juices, namkeens).
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={draft.holdCustomOrdersUntilReady}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  holdCustomOrdersUntilReady: e.target.checked,
                }))
              }
              className="mt-0.5 accent-[#D97706]"
            />
            <span>
              <strong className="block text-slate-900">Hold Cakes & Bulk Boxes</strong>
              <span className="text-slate-500">
                Wait until kitchen clicks &ldquo;Ready for Dispatch&rdquo; so riders don&apos;t wait.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={draft.whatsappPushEnabled}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  whatsappPushEnabled: e.target.checked,
                }))
              }
              className="mt-0.5 accent-[#10B981]"
            />
            <span>
              <strong className="block text-slate-900">Push Tracking via WhatsApp/SMS</strong>
              <span className="text-slate-500">
                Auto-send live tracking link & 4-digit OTP on rider assignment.
              </span>
            </span>
          </label>
        </div>

        {/* Numeric thresholds */}
        <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              No-Rider Timeout (mins)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={draft.noRiderTimeoutMinutes}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  noRiderTimeoutMinutes: Math.max(1, Number(e.target.value) || 5),
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold tabular-nums"
            />
            <p className="mt-1 text-[10px] text-slate-400">
              Auto-retries next provider after timeout
            </p>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Scheduled Slot Lead (mins)
            </label>
            <input
              type="number"
              min={10}
              max={180}
              value={draft.scheduledLeadTimeMinutes}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  scheduledLeadTimeMinutes: Math.max(10, Number(e.target.value) || 30),
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Fallback Base Fee (₹)
            </label>
            <input
              type="number"
              min={0}
              value={draft.fallbackBaseFee}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  fallbackBaseFee: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold tabular-nums"
            />
            <p className="mt-1 text-[10px] text-slate-400">Used if quote API exceeds 3s</p>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Fallback Per-Km Rate (₹/km)
            </label>
            <input
              type="number"
              min={0}
              value={draft.fallbackPerKmFee}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  fallbackPerKmFee: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* 2. Drag-and-Drop Provider Priority List & API Credentials Vault */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Bike className="h-4 w-4 text-[#D97706]" />
              Provider Priority Chain (Drag to Reorder)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              When a booking stalls or times out, auto-dispatch cascades down this exact list.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Server-side Env Vault
          </span>
        </div>

        <div className="space-y-3">
          {draft.providers.map((provider, idx) => {
            const isLowWallet =
              provider.id !== 'in_house' &&
              provider.walletBalance < provider.lowWalletThreshold;
            const vaultOpen = expandedVaultId === provider.id;

            return (
              <div
                key={provider.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) {
                    reorderProviders(dragIdx, idx);
                  }
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                className={`rounded-xl border transition-all ${
                  dragIdx === idx
                    ? 'border-[#D97706] bg-amber-50/40 shadow-md'
                    : 'border-slate-200 bg-white'
                } ${!provider.enabled ? 'opacity-70' : ''}`}
              >
                <div className="flex flex-wrap items-center gap-3 p-4">
                  {/* Drag Handle + Priority badge */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      title="Drag to reorder priority"
                      className="cursor-grab text-slate-400 hover:text-slate-700"
                    >
                      <GripVertical className="h-4.5 w-4.5" />
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F172A] font-mono text-xs font-bold text-white tabular-nums">
                      #{idx + 1}
                    </span>
                    <div className="flex flex-col gap-0.5 sm:hidden">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => reorderProviders(idx, idx - 1)}
                        className="p-0.5 text-slate-400 hover:text-slate-900 disabled:opacity-30"
                        aria-label="Move up"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.providers.length - 1}
                        onClick={() => reorderProviders(idx, idx + 1)}
                        className="p-0.5 text-slate-400 hover:text-slate-900 disabled:opacity-30"
                        aria-label="Move down"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Provider Title */}
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">{provider.name}</p>
                      {provider.partnersLabel && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {provider.partnersLabel}
                        </span>
                      )}
                      {provider.id !== 'in_house' && (
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            provider.mode === 'live'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {provider.mode === 'live' ? 'LIVE' : 'SANDBOX'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {provider.description}
                    </p>
                  </div>

                  {/* Wallet Balance indicator */}
                  {provider.id !== 'in_house' && (
                    <div
                      className={`rounded-lg border px-3 py-1.5 text-right shrink-0 ${
                        isLowWallet
                          ? 'border-red-300 bg-red-50 text-red-800'
                          : 'border-slate-200 bg-slate-50 text-slate-800'
                      }`}
                    >
                      <p className="flex items-center justify-end gap-1 text-[10px] font-semibold">
                        <Wallet className="h-3 w-3" />
                        {isLowWallet ? 'LOW WALLET' : 'Wallet'}
                      </p>
                      <p className="font-mono text-xs font-bold tabular-nums">
                        {formatINR(provider.walletBalance)}
                      </p>
                    </div>
                  )}

                  {/* Controls */}
                  <div className="flex items-center gap-2 shrink-0">
                    {provider.id !== 'in_house' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            updateProvider(provider.id, {
                              mode: provider.mode === 'live' ? 'sandbox' : 'live',
                            })
                          }
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {provider.mode === 'live' ? 'Switch Sandbox' : 'Switch Live'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedVaultId(vaultOpen ? null : provider.id)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <KeyRound className="h-3 w-3 text-[#D97706]" />
                          Vault
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        updateProvider(provider.id, { enabled: !provider.enabled })
                      }
                      className={`rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                        provider.enabled
                          ? 'bg-[#10B981] text-white'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {provider.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                </div>

                {/* API Credentials Vault & Webhook Path */}
                {vaultOpen && provider.id !== 'in_house' && (
                  <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-3.5 text-xs space-y-3 rounded-b-xl">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                        <Lock className="h-3.5 w-3.5 text-[#10B981]" />
                        Encrypted Backend Credentials Vault
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          provider.credentialsConfigured
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {provider.credentialsConfigured
                          ? 'Live API Keys Detected in Server Env'
                          : 'Running in Sandbox Mode (Set Env Secrets for Live API)'}
                      </span>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {provider.envKeys.map((key) => (
                        <div
                          key={key}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700 flex items-center justify-between"
                        >
                          <span className="truncate">{key}</span>
                          <span className="text-[10px] font-sans font-semibold text-slate-400">
                            {provider.credentialsConfigured ? 'SET' : 'ENV'}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                          Webhook Callback Endpoint (HMAC-SHA256 Verified)
                        </span>
                        <code className="font-mono text-[11px] text-slate-900 break-all">
                          POST {window.location.origin}
                          {provider.webhookUrlPath}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyWebhook(provider.webhookUrlPath)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                      >
                        {copiedKey === provider.webhookUrlPath ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy URL
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                      <label className="flex items-center gap-1.5 text-slate-600">
                        Sandbox Wallet ₹:
                        <input
                          type="number"
                          min={0}
                          value={provider.walletBalance}
                          onChange={(e) =>
                            updateProvider(provider.id, {
                              walletBalance: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-24 rounded border border-slate-300 bg-white px-2 py-1 font-mono font-bold text-slate-900 tabular-nums"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-600">
                        Alert Below ₹:
                        <input
                          type="number"
                          min={0}
                          value={provider.lowWalletThreshold}
                          onChange={(e) =>
                            updateProvider(provider.id, {
                              lowWalletThreshold: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-20 rounded border border-slate-300 bg-white px-2 py-1 font-mono font-bold text-slate-900 tabular-nums"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
