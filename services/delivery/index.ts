import crypto from 'crypto';
import type {
  DeliveryDispatchSettings,
  DeliveryDispatchStatus,
  DeliveryProviderConfig,
  DeliveryProviderId,
  DeliveryQuoteResponse,
  DispatchLogEntry,
  Order,
  OrderDispatchInfo,
} from '../../src/types.ts';
import { shiprocketQuickAdapter } from './adapters/shiprocketQuick.ts';
import { borzoAdapter } from './adapters/borzo.ts';
import {
  inHouseAdapter,
  porterAdapter,
  shadowfaxAdapter,
} from './adapters/secondaryAdapters.ts';
import {
  DEFAULT_DELIVERY_SETTINGS,
  estimateDistanceKm,
  safeTrackingUrl,
  type DeliveryProviderAdapter,
  type QuoteRequest,
} from './types.ts';

export { DEFAULT_DELIVERY_SETTINGS, STORE_PICKUP, safeTrackingUrl } from './types.ts';

const ADAPTER_MAP: Record<DeliveryProviderId, DeliveryProviderAdapter> = {
  shiprocket_quick: shiprocketQuickAdapter,
  borzo: borzoAdapter,
  shadowfax: shadowfaxAdapter,
  porter: porterAdapter,
  in_house: inHouseAdapter,
};

export function getAdapter(id: DeliveryProviderId): DeliveryProviderAdapter | undefined {
  return ADAPTER_MAP[id];
}

export function normalizeDeliverySettings(
  raw?: Partial<DeliveryDispatchSettings>
): DeliveryDispatchSettings {
  const base = DEFAULT_DELIVERY_SETTINGS;
  if (!raw) return structuredClone(base);

  const mergedProviders: DeliveryProviderConfig[] = base.providers.map((def) => {
    const found = raw.providers?.find((p) => p.id === def.id);
    return found
      ? {
          ...def,
          enabled: Boolean(found.enabled),
          priority: Number.isFinite(Number(found.priority)) ? Number(found.priority) : def.priority,
          mode: found.mode === 'live' ? 'live' : 'sandbox',
          walletBalance: Number.isFinite(Number(found.walletBalance))
            ? Math.max(0, Number(found.walletBalance))
            : def.walletBalance,
          lowWalletThreshold: Number.isFinite(Number(found.lowWalletThreshold))
            ? Math.max(0, Number(found.lowWalletThreshold))
            : def.lowWalletThreshold,
        }
      : { ...def };
  });
  mergedProviders.sort((a, b) => a.priority - b.priority);

  return {
    ...base,
    ...raw,
    scheduledLeadTimeMinutes: Math.max(
      10,
      Math.min(180, Number(raw.scheduledLeadTimeMinutes ?? base.scheduledLeadTimeMinutes))
    ),
    noRiderTimeoutMinutes: Math.max(
      1,
      Math.min(30, Number(raw.noRiderTimeoutMinutes ?? base.noRiderTimeoutMinutes))
    ),
    fallbackBaseFee: Math.max(0, Number(raw.fallbackBaseFee ?? base.fallbackBaseFee)),
    fallbackPerKmFee: Math.max(0, Number(raw.fallbackPerKmFee ?? base.fallbackPerKmFee)),
    lowWalletAlertThreshold: Math.max(
      0,
      Number(raw.lowWalletAlertThreshold ?? base.lowWalletAlertThreshold)
    ),
    providers: mergedProviders.map((p, idx) => ({ ...p, priority: idx + 1 })),
  };
}

export function enrichDeliverySettingsForClient(
  settings: DeliveryDispatchSettings
): DeliveryDispatchSettings {
  return {
    ...settings,
    providers: settings.providers
      .slice()
      .sort((a, b) => a.priority - b.priority)
      .map((p) => {
        const adapter = ADAPTER_MAP[p.id];
        return {
          ...p,
          credentialsConfigured: adapter ? adapter.isConfigured() : false,
          webhookConfigured: adapter ? adapter.isWebhookConfigured() : false,
        };
      }),
  };
}

export function isCustomOrScheduledOrder(order: Order): boolean {
  if (order.deliverySlot === 'Scheduled') return true;
  const hasCake = order.items.some((i) => i.categorySlug === 'special-cakes');
  if (hasCake) return true;
  const giftBoxQty = order.items
    .filter((i) => i.categorySlug === 'assorted-sweets-box')
    .reduce((sum, i) => sum + i.quantity, 0);
  if (giftBoxQty >= 3) return true;
  return false;
}

function makeLog(
  provider: DeliveryProviderId,
  event: string,
  status: DeliveryDispatchStatus,
  message: string,
  extra?: { bookingFee?: number; riderName?: string; externalRef?: string }
): DispatchLogEntry {
  return {
    id: `dl-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    provider,
    event,
    status,
    message,
    ...extra,
  };
}

function ensureDispatch(order: Order): OrderDispatchInfo {
  if (!order.dispatch) {
    order.dispatch = {
      status: 'Unassigned',
      attemptedProviders: [],
      customerDeliveryFee: order.deliveryFee,
      isCustomOrScheduled: isCustomOrScheduledOrder(order),
      logs: [],
    };
  }
  return order.dispatch;
}

export async function getLiveDeliveryQuote(
  req: QuoteRequest,
  settings: DeliveryDispatchSettings,
  timeoutMs = 3000
): Promise<DeliveryQuoteResponse> {
  const distanceKm = estimateDistanceKm(req, settings);
  const flatFallback = (reason: string): DeliveryQuoteResponse => {
    const fee = Math.round(settings.fallbackBaseFee + distanceKm * settings.fallbackPerKmFee);
    const etaMinutes = Math.max(25, Math.round(20 + distanceKm * 5));
    return {
      provider: 'in_house',
      providerName: 'Flat Distance Rate (Fallback)',
      partnerLabel: 'Standard Rajahmundry Delivery',
      fee,
      etaMinutes,
      etaLabel: `${etaMinutes}–${etaMinutes + 10} mins`,
      distanceKm,
      isFallback: true,
      fallbackReason: reason,
      sandbox: false,
      serviceable: true,
      quotedAt: new Date().toISOString(),
    };
  };

  if (settings.autoDispatchMode === 'in_house_only') {
    return flatFallback('In-House Only mode is enabled in Admin Settings.');
  }

  const ordered = settings.providers
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .filter((p) => p.enabled && p.id !== 'in_house');

  const activeProvider = ordered[0];
  if (!activeProvider) {
    return flatFallback('No external hyperlocal provider enabled.');
  }

  const adapter = ADAPTER_MAP[activeProvider.id];
  if (!adapter) {
    return flatFallback('Provider adapter unavailable.');
  }

  let timer: NodeJS.Timeout | null = null;
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Provider quote timed out after ${timeoutMs}ms`)),
        timeoutMs
      );
    });
    const quote = await Promise.race([
      adapter.getQuote(req, activeProvider, settings),
      timeoutPromise,
    ]);
    return quote;
  } catch (err) {
    return flatFallback(
      err instanceof Error ? err.message : 'Live provider rate lookup failed.'
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function dispatchOrder(
  order: Order,
  settings: DeliveryDispatchSettings,
  options?: {
    trigger?: string;
    preferredProviderId?: DeliveryProviderId;
    excludeProviders?: DeliveryProviderId[];
    inHouseRider?: { id: string; name: string; phone?: string; vehicleNumber?: string };
  }
): Promise<OrderDispatchInfo> {
  const dispatch = ensureDispatch(order);
  dispatch.customerDeliveryFee = order.deliveryFee;
  dispatch.isCustomOrScheduled = isCustomOrScheduledOrder(order);

  // Store pickup orders never book riders
  if (order.deliverySlot === 'Pickup') {
    dispatch.status = 'Cancelled';
    dispatch.logs.unshift(
      makeLog('in_house', 'SKIP_PICKUP', 'Cancelled', 'Customer chose Store Pickup — no rider needed.')
    );
    return dispatch;
  }

  // Explicit In-House Rider assignment
  if (options?.inHouseRider || options?.preferredProviderId === 'in_house') {
    const riderName = options?.inHouseRider?.name || order.assignedRiderName || 'Store Delivery Partner';
    const riderPhone = options?.inHouseRider?.phone || settings.pickupPhone;
    const vehicleNumber = options?.inHouseRider?.vehicleNumber;
    const distanceKm = estimateDistanceKm(
      { pincode: order.address.pincode, lat: order.address.lat, lng: order.address.lng },
      settings
    );
    const etaMinutes = Math.max(22, Math.round(18 + distanceKm * 4.8));
    dispatch.provider = 'in_house';
    dispatch.partnerLabel = 'In-House Store Fleet';
    dispatch.providerOrderId = `INH-${order.orderNumber}`;
    dispatch.shipmentId = `INH-${order.orderNumber}`;
    dispatch.riderName = riderName;
    dispatch.riderPhone = riderPhone;
    dispatch.vehicleNumber = vehicleNumber;
    dispatch.bookingFee = 0;
    dispatch.etaMinutes = etaMinutes;
    dispatch.etaTargetAt = new Date(Date.now() + etaMinutes * 60000).toISOString();
    dispatch.distanceKm = distanceKm;
    dispatch.status = 'Rider Assigned';
    dispatch.urgentAlert = false;
    dispatch.urgentAlertMessage = undefined;
    dispatch.deliveryOtp = dispatch.deliveryOtp || String(crypto.randomInt(1000, 9999));
    dispatch.sandbox = false;
    dispatch.customerNotificationSentAt = new Date().toISOString();
    dispatch.customerNotificationChannel = settings.whatsappPushEnabled ? 'whatsapp' : 'in-app';
    dispatch.trackingPushMessage = `Namaskaram ${order.customerName}! Your Sri Kothapalli Sweets order ${order.orderNumber} is assigned to ${riderName} (${riderPhone}). Delivery OTP: ${dispatch.deliveryOtp}.`;
    order.assignedRiderId = options?.inHouseRider?.id || order.assignedRiderId;
    order.assignedRiderName = riderName;
    dispatch.logs.unshift(
      makeLog(
        'in_house',
        options?.trigger || 'IN_HOUSE_ASSIGNED',
        'Rider Assigned',
        `Assigned to in-house rider ${riderName}${vehicleNumber ? ` (${vehicleNumber})` : ''}.`,
        { bookingFee: 0, riderName, externalRef: dispatch.providerOrderId }
      )
    );
    return dispatch;
  }

  // Filter eligible external providers in priority order
  const excluded = new Set(options?.excludeProviders || []);
  const sorted = settings.providers
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .filter((p) => p.enabled && p.id !== 'in_house' && !excluded.has(p.id));

  let candidates = sorted;
  if (options?.preferredProviderId) {
    const preferred = settings.providers.find(
      (p) => p.id === options.preferredProviderId && p.id !== 'in_house'
    );
    if (preferred) {
      candidates = [preferred, ...sorted.filter((p) => p.id !== preferred.id)];
    }
  }

  // No external providers left -> Urgent Red Alert
  if (candidates.length === 0) {
    dispatch.status = 'Failed';
    dispatch.urgentAlert = true;
    dispatch.urgentAlertMessage =
      'All external 3PL delivery providers failed or timed out. Assign an In-House Rider immediately!';
    dispatch.logs.unshift(
      makeLog(
        'in_house',
        'ALL_PROVIDERS_EXHAUSTED',
        'Failed',
        dispatch.urgentAlertMessage
      )
    );
    return dispatch;
  }

  for (const cfg of candidates) {
    const adapter = ADAPTER_MAP[cfg.id];
    if (!adapter) continue;
    if (!dispatch.attemptedProviders.includes(cfg.id)) {
      dispatch.attemptedProviders.push(cfg.id);
    }
    const result = await adapter.createShipment(order, cfg, settings);
    if (result.success) {
      dispatch.provider = cfg.id;
      dispatch.partnerLabel = result.partnerLabel;
      dispatch.providerOrderId = result.providerOrderId;
      dispatch.shipmentId = result.shipmentId;
      dispatch.awbCode = result.awbCode;
      dispatch.status = result.status;
      dispatch.riderName = result.riderName;
      dispatch.riderPhone = result.riderPhone;
      dispatch.vehicleNumber = result.vehicleNumber;
      dispatch.liveTrackingUrl = safeTrackingUrl(result.liveTrackingUrl);
      dispatch.deliveryOtp = result.deliveryOtp || dispatch.deliveryOtp || String(crypto.randomInt(1000, 9999));
      dispatch.bookingFee = result.bookingFee;
      dispatch.etaMinutes = result.etaMinutes;
      dispatch.etaTargetAt = result.etaMinutes
        ? new Date(Date.now() + result.etaMinutes * 60000).toISOString()
        : undefined;
      dispatch.distanceKm = result.distanceKm;
      dispatch.searchStartedAt = new Date().toISOString();
      dispatch.holdReason = undefined;
      dispatch.urgentAlert = false;
      dispatch.urgentAlertMessage = undefined;
      dispatch.sandbox = result.sandbox;

      // Deduct simulated wallet balance on sandbox bookings for realistic low-wallet alert testing
      if (result.bookingFee && cfg.walletBalance > 0) {
        cfg.walletBalance = Math.max(0, Math.round(cfg.walletBalance - result.bookingFee));
      }

      if (result.status === 'Rider Assigned') {
        order.assignedRiderName = result.riderName
          ? `${result.riderName} (${cfg.shortName})`
          : cfg.name;
        dispatch.customerNotificationSentAt = new Date().toISOString();
        dispatch.customerNotificationChannel = settings.whatsappPushEnabled
          ? 'whatsapp'
          : settings.smsPushEnabled
          ? 'sms'
          : 'in-app';
        dispatch.trackingPushMessage = `Namaskaram ${order.customerName}! Rider ${result.riderName || 'partner'} (${result.partnerLabel}) is assigned for order ${order.orderNumber}. Track live: ${result.liveTrackingUrl || 'In-App Tracker'} · Delivery OTP: ${dispatch.deliveryOtp}`;
      }

      dispatch.logs.unshift(
        makeLog(cfg.id, options?.trigger || 'BOOK_RIDER', result.status, result.message, {
          bookingFee: result.bookingFee,
          riderName: result.riderName,
          externalRef: result.providerOrderId,
        })
      );
      return dispatch;
    }

    dispatch.logs.unshift(
      makeLog(
        cfg.id,
        'BOOK_FAILED_FALLBACK',
        'Failed',
        `${cfg.name} failed (${result.message}). Trying next priority provider...`
      )
    );
  }

  dispatch.status = 'Failed';
  dispatch.urgentAlert = true;
  dispatch.urgentAlertMessage =
    'Every configured delivery provider rejected the booking. Assign an In-House Rider now.';
  dispatch.logs.unshift(
    makeLog('in_house', 'ALL_PROVIDERS_FAILED', 'Failed', dispatch.urgentAlertMessage)
  );
  return dispatch;
}

export async function cancelOrderDispatch(
  order: Order,
  settings: DeliveryDispatchSettings,
  reason: string
): Promise<OrderDispatchInfo | undefined> {
  if (!order.dispatch) return undefined;
  const dispatch = order.dispatch;
  if (dispatch.status === 'Cancelled' || dispatch.status === 'Delivered') return dispatch;

  const providerId = dispatch.provider;
  if (providerId && dispatch.providerOrderId) {
    const adapter = ADAPTER_MAP[providerId];
    const cfg = settings.providers.find((p) => p.id === providerId);
    if (adapter && cfg) {
      const cancelRes = await adapter.cancelShipment(dispatch.providerOrderId, reason, cfg);
      dispatch.logs.unshift(
        makeLog(providerId, 'CANCEL_SYNC', 'Cancelled', cancelRes.message, {
          externalRef: dispatch.providerOrderId,
        })
      );
    }
  } else {
    dispatch.logs.unshift(
      makeLog(providerId || 'in_house', 'CANCEL_SYNC', 'Cancelled', `Dispatch cancelled (${reason}).`)
    );
  }

  dispatch.status = 'Cancelled';
  dispatch.cancelledAt = new Date().toISOString();
  dispatch.cancelReason = reason;
  dispatch.urgentAlert = false;
  dispatch.urgentAlertMessage = undefined;
  return dispatch;
}

export async function failoverNextProvider(
  order: Order,
  settings: DeliveryDispatchSettings,
  reason = 'No rider accepted within timeout window'
): Promise<OrderDispatchInfo> {
  const dispatch = ensureDispatch(order);
  const currentProvider = dispatch.provider;
  const prevExcluded = [...dispatch.attemptedProviders];
  if (currentProvider && !prevExcluded.includes(currentProvider)) {
    prevExcluded.push(currentProvider);
  }

  if (currentProvider && dispatch.providerOrderId) {
    const adapter = ADAPTER_MAP[currentProvider];
    const cfg = settings.providers.find((p) => p.id === currentProvider);
    if (adapter && cfg) {
      const cRes = await adapter.cancelShipment(dispatch.providerOrderId, reason, cfg);
      dispatch.logs.unshift(
        makeLog(
          currentProvider,
          'TIMEOUT_CANCEL',
          'Cancelled',
          `Auto-cancelled stalled search: ${cRes.message}`,
          { externalRef: dispatch.providerOrderId }
        )
      );
    }
  }

  dispatch.provider = undefined;
  dispatch.providerOrderId = undefined;
  dispatch.riderName = undefined;
  dispatch.riderPhone = undefined;
  dispatch.vehicleNumber = undefined;

  return dispatchOrder(order, settings, {
    trigger: 'AUTO_FAILOVER_RETRY',
    excludeProviders: prevExcluded,
  });
}

export function getWebhookSecretForProvider(provider: DeliveryProviderId): string | undefined {
  switch (provider) {
    case 'shiprocket_quick':
      return process.env.SHIPROCKET_QUICK_WEBHOOK_SECRET || process.env.DELIVERY_WEBHOOK_SECRET;
    case 'borzo':
      return process.env.BORZO_WEBHOOK_SECRET || process.env.DELIVERY_WEBHOOK_SECRET;
    case 'shadowfax':
      return process.env.SHADOWFAX_WEBHOOK_SECRET || process.env.DELIVERY_WEBHOOK_SECRET;
    case 'porter':
      return process.env.PORTER_WEBHOOK_SECRET || process.env.DELIVERY_WEBHOOK_SECRET;
    default:
      return undefined;
  }
}

export function verifyProviderWebhookSignature(
  provider: DeliveryProviderId,
  rawBody: string,
  signatureHeader: string
): { ok: boolean; status: number; error?: string } {
  const secret = getWebhookSecretForProvider(provider);
  if (!secret) {
    return {
      ok: false,
      status: 503,
      error: `Webhook secret not configured for ${provider}. Set the env var in Settings -> Secrets.`,
    };
  }
  if (!signatureHeader) {
    return { ok: false, status: 401, error: 'Missing webhook signature header.' };
  }
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    const cleanSig = signatureHeader.replace(/^sha256=/i, '').trim();
    const ok =
      cleanSig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(cleanSig, 'hex'));
    if (!ok) {
      return { ok: false, status: 401, error: 'Invalid webhook signature.' };
    }
    return { ok: true, status: 200 };
  } catch {
    return { ok: false, status: 401, error: 'Malformed webhook signature.' };
  }
}

export function applyDispatchStatusEvent(
  order: Order,
  settings: DeliveryDispatchSettings,
  update: {
    status: DeliveryDispatchStatus;
    provider?: DeliveryProviderId;
    riderName?: string;
    riderPhone?: string;
    vehicleNumber?: string;
    liveTrackingUrl?: string;
    etaMinutes?: number;
    message?: string;
    event?: string;
  }
): Order {
  const dispatch = ensureDispatch(order);
  const nowIso = new Date().toISOString();
  dispatch.status = update.status;
  if (update.riderName) dispatch.riderName = update.riderName;
  if (update.riderPhone) dispatch.riderPhone = update.riderPhone;
  if (update.vehicleNumber) dispatch.vehicleNumber = update.vehicleNumber;
  if (update.liveTrackingUrl) {
    dispatch.liveTrackingUrl = safeTrackingUrl(update.liveTrackingUrl);
  }
  if (typeof update.etaMinutes === 'number') {
    dispatch.etaMinutes = update.etaMinutes;
    dispatch.etaTargetAt = new Date(Date.now() + update.etaMinutes * 60000).toISOString();
  }
  if (update.status === 'Rider Assigned') {
    dispatch.urgentAlert = false;
    dispatch.urgentAlertMessage = undefined;
    dispatch.customerNotificationSentAt = nowIso;
    dispatch.customerNotificationChannel = settings.whatsappPushEnabled ? 'whatsapp' : 'in-app';
    dispatch.trackingPushMessage = `Rider ${dispatch.riderName || 'partner'} assigned for ${order.orderNumber}. Track: ${dispatch.liveTrackingUrl || 'In-app tracker'} · OTP: ${dispatch.deliveryOtp || '----'}`;
    if (dispatch.riderName) {
      order.assignedRiderName = dispatch.riderName;
    }
  }
  if (update.status === 'Picked Up' && order.status !== 'Delivered') {
    order.status = 'Out for Delivery';
    order.statusHistory.push({
      status: 'Out for Delivery',
      timestamp: nowIso,
      note: `Picked up by ${dispatch.riderName || dispatch.partnerLabel || 'delivery partner'}`,
    });
  }
  if (update.status === 'Delivered') {
    order.status = 'Delivered';
    order.statusHistory.push({
      status: 'Delivered',
      timestamp: nowIso,
      note: `Delivered safely via ${dispatch.partnerLabel || 'delivery partner'}`,
    });
  }
  if (update.status === 'Searching Rider') {
    dispatch.searchStartedAt = nowIso;
  }

  dispatch.logs.unshift(
    makeLog(
      update.provider || dispatch.provider || 'shiprocket_quick',
      update.event || 'WEBHOOK_UPDATE',
      update.status,
      update.message || `Status updated to ${update.status}`,
      { riderName: update.riderName, externalRef: dispatch.providerOrderId }
    )
  );
  order.updatedAt = nowIso;
  return order;
}
