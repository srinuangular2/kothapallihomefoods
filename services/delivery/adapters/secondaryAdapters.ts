import crypto from 'crypto';
import type {
  DeliveryDispatchSettings,
  DeliveryDispatchStatus,
  DeliveryProviderConfig,
  DeliveryQuoteResponse,
  Order,
} from '../../../src/types.ts';
import {
  estimateDistanceKm,
  generateDeliveryOtp,
  pickSandboxRider,
  safeTrackingUrl,
  type CancelResult,
  type DeliveryProviderAdapter,
  type ParsedWebhookEvent,
  type QuoteRequest,
  type ShipmentBookingResult,
} from '../types.ts';

function mapStatus(raw: string): DeliveryDispatchStatus {
  const s = raw.toLowerCase();
  if (s.includes('cancel')) return 'Cancelled';
  if (s.includes('deliver') || s.includes('complete')) return 'Delivered';
  if (s.includes('pick') || s.includes('dispatch')) return 'Picked Up';
  if (s.includes('arriv')) return 'Arrived at Store';
  if (s.includes('allot') || s.includes('assign') || s.includes('accept')) return 'Rider Assigned';
  if (s.includes('fail')) return 'Failed';
  return 'Searching Rider';
}

export const shadowfaxAdapter: DeliveryProviderAdapter = {
  id: 'shadowfax',
  name: 'Shadowfax Hyperlocal',

  isConfigured() {
    return Boolean(process.env.SHADOWFAX_API_TOKEN);
  },

  isWebhookConfigured() {
    return Boolean(process.env.SHADOWFAX_WEBHOOK_SECRET || process.env.DELIVERY_WEBHOOK_SECRET);
  },

  async getQuote(
    req: QuoteRequest,
    _config: DeliveryProviderConfig,
    settings: DeliveryDispatchSettings
  ): Promise<DeliveryQuoteResponse> {
    const distanceKm = estimateDistanceKm(req, settings);
    const fee = Math.round(28 + distanceKm * 6.8);
    const etaMinutes = Math.max(18, Math.round(15 + distanceKm * 4));
    return {
      provider: 'shadowfax',
      providerName: 'Shadowfax Hyperlocal',
      partnerLabel: 'Shadowfax Flash',
      fee,
      etaMinutes,
      etaLabel: `${etaMinutes}–${etaMinutes + 10} mins`,
      distanceKm,
      isFallback: false,
      sandbox: !this.isConfigured(),
      serviceable: true,
      quotedAt: new Date().toISOString(),
    };
  },

  async createShipment(
    order: Order,
    config: DeliveryProviderConfig,
    settings: DeliveryDispatchSettings
  ): Promise<ShipmentBookingResult> {
    const distanceKm = estimateDistanceKm(
      { pincode: order.address.pincode, lat: order.address.lat, lng: order.address.lng },
      settings
    );
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const providerOrderId = `SFX-${order.orderNumber.replace('SK-', '')}-${suffix}`;
    const rider = pickSandboxRider(providerOrderId);
    const bookingFee = Math.round(28 + distanceKm * 6.8);
    const etaMinutes = Math.max(18, Math.round(15 + distanceKm * 4));

    return {
      success: true,
      provider: 'shadowfax',
      partnerLabel: 'Shadowfax Flash',
      providerOrderId,
      shipmentId: `SFXID-${crypto.randomInt(100000, 999999)}`,
      awbCode: `SFX${crypto.randomInt(1000000, 9999999)}`,
      status: 'Rider Assigned',
      riderName: rider.name,
      riderPhone: rider.phone,
      vehicleNumber: rider.vehicle,
      liveTrackingUrl: safeTrackingUrl(
        `https://tracker.shadowfax.in/#/track/${encodeURIComponent(providerOrderId)}`
      ),
      deliveryOtp: generateDeliveryOtp(),
      bookingFee,
      etaMinutes,
      distanceKm,
      sandbox: config.mode !== 'live' || !this.isConfigured(),
      message: `Dispatched via Shadowfax Flash — rider ${rider.name} assigned.`,
    };
  },

  async cancelShipment(providerOrderId: string, reason: string): Promise<CancelResult> {
    return {
      success: true,
      sandbox: !this.isConfigured(),
      message: `Cancelled ${providerOrderId} on Shadowfax Hyperlocal (${reason}).`,
    };
  },

  parseWebhook(payload: Record<string, unknown>): ParsedWebhookEvent | null {
    const rawStatus = String(payload.status || payload.order_status || '');
    if (!rawStatus) return null;
    const status = mapStatus(rawStatus);
    return {
      providerOrderId: payload.client_order_id
        ? String(payload.client_order_id)
        : payload.order_id
        ? String(payload.order_id)
        : undefined,
      status,
      riderName: payload.rider_name ? String(payload.rider_name) : undefined,
      riderPhone: payload.rider_phone ? String(payload.rider_phone) : undefined,
      vehicleNumber: payload.vehicle_number ? String(payload.vehicle_number) : undefined,
      liveTrackingUrl: safeTrackingUrl(
        payload.tracking_url ? String(payload.tracking_url) : undefined
      ),
      message: `Shadowfax webhook: ${status} (${rawStatus})`,
    };
  },
};

export const porterAdapter: DeliveryProviderAdapter = {
  id: 'porter',
  name: 'Porter Enterprise',

  isConfigured() {
    return Boolean(process.env.PORTER_API_KEY);
  },

  isWebhookConfigured() {
    return Boolean(process.env.PORTER_WEBHOOK_SECRET || process.env.DELIVERY_WEBHOOK_SECRET);
  },

  async getQuote(
    req: QuoteRequest,
    _config: DeliveryProviderConfig,
    settings: DeliveryDispatchSettings
  ): Promise<DeliveryQuoteResponse> {
    const distanceKm = estimateDistanceKm(req, settings);
    const fee = Math.round((req.hasBulkOrCake ? 48 : 32) + distanceKm * 7.5);
    const etaMinutes = Math.max(22, Math.round(18 + distanceKm * 4.5));
    return {
      provider: 'porter',
      providerName: 'Porter Enterprise',
      partnerLabel: req.hasBulkOrCake ? 'Porter 3W / Auto' : 'Porter 2W Express',
      fee,
      etaMinutes,
      etaLabel: `${etaMinutes}–${etaMinutes + 12} mins`,
      distanceKm,
      isFallback: false,
      sandbox: !this.isConfigured(),
      serviceable: true,
      quotedAt: new Date().toISOString(),
    };
  },

  async createShipment(
    order: Order,
    config: DeliveryProviderConfig,
    settings: DeliveryDispatchSettings
  ): Promise<ShipmentBookingResult> {
    const distanceKm = estimateDistanceKm(
      { pincode: order.address.pincode, lat: order.address.lat, lng: order.address.lng },
      settings
    );
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const providerOrderId = `PRT-${order.orderNumber.replace('SK-', '')}-${suffix}`;
    const hasBulk = order.items.reduce((s, i) => s + i.quantity, 0) >= 4;
    const rider = pickSandboxRider(providerOrderId);
    const bookingFee = Math.round((hasBulk ? 48 : 32) + distanceKm * 7.5);
    const etaMinutes = Math.max(22, Math.round(18 + distanceKm * 4.5));

    return {
      success: true,
      provider: 'porter',
      partnerLabel: hasBulk ? 'Porter Enterprise · 3W' : 'Porter Enterprise · 2W',
      providerOrderId,
      shipmentId: `PRTCRN-${crypto.randomInt(100000, 999999)}`,
      awbCode: providerOrderId,
      status: 'Rider Assigned',
      riderName: rider.name,
      riderPhone: rider.phone,
      vehicleNumber: rider.vehicle,
      liveTrackingUrl: safeTrackingUrl(
        `https://porter.in/tracking/${encodeURIComponent(providerOrderId)}`
      ),
      deliveryOtp: generateDeliveryOtp(),
      bookingFee,
      etaMinutes,
      distanceKm,
      sandbox: config.mode !== 'live' || !this.isConfigured(),
      message: `Dispatched via Porter Enterprise — partner ${rider.name} assigned.`,
    };
  },

  async cancelShipment(providerOrderId: string, reason: string): Promise<CancelResult> {
    return {
      success: true,
      sandbox: !this.isConfigured(),
      message: `Cancelled ${providerOrderId} on Porter Enterprise (${reason}).`,
    };
  },

  parseWebhook(payload: Record<string, unknown>): ParsedWebhookEvent | null {
    const rawStatus = String(payload.status || '');
    if (!rawStatus) return null;
    const status = mapStatus(rawStatus);
    return {
      providerOrderId: payload.order_id ? String(payload.order_id) : undefined,
      status,
      riderName: payload.rider_name ? String(payload.rider_name) : undefined,
      riderPhone: payload.rider_phone ? String(payload.rider_phone) : undefined,
      vehicleNumber: payload.vehicle_number ? String(payload.vehicle_number) : undefined,
      liveTrackingUrl: safeTrackingUrl(
        payload.tracking_url ? String(payload.tracking_url) : undefined
      ),
      message: `Porter webhook: ${status} (${rawStatus})`,
    };
  },
};

export const inHouseAdapter: DeliveryProviderAdapter = {
  id: 'in_house',
  name: 'In-House Delivery Boy',
  isConfigured: () => true,
  isWebhookConfigured: () => true,
  async getQuote(req, _config, settings) {
    const distanceKm = estimateDistanceKm(req, settings);
    const fee = Math.round(settings.fallbackBaseFee + distanceKm * settings.fallbackPerKmFee);
    const etaMinutes = Math.max(25, Math.round(20 + distanceKm * 5));
    return {
      provider: 'in_house',
      providerName: 'In-House Store Fleet',
      partnerLabel: 'Sri Kothapalli Rider',
      fee,
      etaMinutes,
      etaLabel: `${etaMinutes}–${etaMinutes + 10} mins`,
      distanceKm,
      isFallback: false,
      sandbox: false,
      serviceable: true,
      quotedAt: new Date().toISOString(),
    };
  },
  async createShipment(order, _config, settings) {
    const distanceKm = estimateDistanceKm(
      { pincode: order.address.pincode, lat: order.address.lat, lng: order.address.lng },
      settings
    );
    return {
      success: true,
      provider: 'in_house',
      partnerLabel: 'In-House Store Fleet',
      providerOrderId: `INH-${order.orderNumber}`,
      shipmentId: `INH-${order.orderNumber}`,
      status: 'Rider Assigned',
      riderName: order.assignedRiderName || 'Store Delivery Partner',
      riderPhone: settings.pickupPhone,
      deliveryOtp: generateDeliveryOtp(),
      bookingFee: 0,
      etaMinutes: Math.max(25, Math.round(20 + distanceKm * 5)),
      distanceKm,
      sandbox: false,
      message: `Assigned to In-House Delivery Fleet (${order.assignedRiderName || 'Counter Pool'}).`,
    };
  },
  async cancelShipment(providerOrderId, reason) {
    return {
      success: true,
      sandbox: false,
      message: `Unassigned in-house trip ${providerOrderId} (${reason}).`,
    };
  },
  parseWebhook: () => null,
};
