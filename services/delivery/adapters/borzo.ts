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
  if (s.includes('finish') || s.includes('deliver')) return 'Delivered';
  if (s.includes('active') || s.includes('pickup_done') || s.includes('picked')) return 'Picked Up';
  if (s.includes('arrived')) return 'Arrived at Store';
  if (s.includes('courier_assigned') || s.includes('assign')) return 'Rider Assigned';
  if (s.includes('fail')) return 'Failed';
  return 'Searching Rider';
}

export const borzoAdapter: DeliveryProviderAdapter = {
  id: 'borzo',
  name: 'Borzo Direct',

  isConfigured() {
    return Boolean(process.env.BORZO_AUTH_TOKEN);
  },

  isWebhookConfigured() {
    return Boolean(process.env.BORZO_WEBHOOK_SECRET || process.env.DELIVERY_WEBHOOK_SECRET);
  },

  async getQuote(
    req: QuoteRequest,
    config: DeliveryProviderConfig,
    settings: DeliveryDispatchSettings
  ): Promise<DeliveryQuoteResponse> {
    const distanceKm = estimateDistanceKm(req, settings);
    if (config.mode === 'live' && process.env.BORZO_AUTH_TOKEN) {
      const res = await fetch('https://robot-in.borzodelivery.com/api/business/1.4/calculate-order', {
        method: 'POST',
        headers: {
          'X-DV-Auth-Token': process.env.BORZO_AUTH_TOKEN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          matter: 'Sweets & Bakery',
          points: [
            { address: settings.pickupAddress },
            { address: `${req.addressLine1 || req.area || 'Rajamahendravaram'}, ${req.pincode}` },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Borzo rate API HTTP ${res.status}`);
      const data = (await res.json()) as { order?: { payment_amount?: string } };
      const fee = Math.max(25, Math.round(Number(data.order?.payment_amount || 38)));
      const etaMinutes = Math.max(22, Math.round(18 + distanceKm * 4.5));
      return {
        provider: 'borzo',
        providerName: 'Borzo Direct',
        partnerLabel: 'Borzo 2W Courier',
        fee,
        etaMinutes,
        etaLabel: `${etaMinutes}–${etaMinutes + 10} mins`,
        distanceKm,
        isFallback: false,
        sandbox: false,
        serviceable: true,
        quotedAt: new Date().toISOString(),
      };
    }

    const fee = Math.round(30 + distanceKm * 7.2);
    const etaMinutes = Math.max(19, Math.round(15 + distanceKm * 4.4));
    return {
      provider: 'borzo',
      providerName: 'Borzo Direct',
      partnerLabel: 'Borzo 2W Courier',
      fee,
      etaMinutes,
      etaLabel: `${etaMinutes}–${etaMinutes + 10} mins`,
      distanceKm,
      isFallback: false,
      sandbox: true,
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
    const providerOrderId = `BRZ-${order.orderNumber.replace('SK-', '')}-${suffix}`;

    if (config.mode === 'live' && process.env.BORZO_AUTH_TOKEN) {
      try {
        const res = await fetch('https://robot-in.borzodelivery.com/api/business/1.4/create-order', {
          method: 'POST',
          headers: {
            'X-DV-Auth-Token': process.env.BORZO_AUTH_TOKEN,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            matter: `Order ${order.orderNumber} — Sri Kothapalli Sweets`,
            points: [
              { address: settings.pickupAddress, contact_person: { phone: settings.pickupPhone } },
              {
                address: `${order.address.line1}, ${order.address.area}, Rajamahendravaram ${order.address.pincode}`,
                contact_person: { phone: order.customerPhone, name: order.customerName },
              },
            ],
          }),
        });
        if (!res.ok) {
          return {
            success: false,
            provider: 'borzo',
            partnerLabel: 'Borzo Direct',
            status: 'Failed',
            sandbox: false,
            message: `Borzo booking failed (HTTP ${res.status})`,
          };
        }
        const data = (await res.json()) as {
          order?: { order_id?: number | string; payment_amount?: string };
        };
        const liveId = String(data.order?.order_id || providerOrderId);
        return {
          success: true,
          provider: 'borzo',
          partnerLabel: 'Borzo 2W Courier',
          providerOrderId: liveId,
          shipmentId: liveId,
          status: 'Searching Rider',
          deliveryOtp: generateDeliveryOtp(),
          bookingFee: Math.round(Number(data.order?.payment_amount || 34 + distanceKm * 7)),
          etaMinutes: Math.max(20, Math.round(16 + distanceKm * 4.5)),
          distanceKm,
          liveTrackingUrl: safeTrackingUrl(`https://borzodelivery.com/in/track/${liveId}`),
          sandbox: false,
          message: `Booked on Borzo Direct (${liveId}). Searching nearest bike courier.`,
        };
      } catch (err) {
        return {
          success: false,
          provider: 'borzo',
          partnerLabel: 'Borzo Direct',
          status: 'Failed',
          sandbox: false,
          message: err instanceof Error ? err.message : 'Borzo network error',
        };
      }
    }

    const rider = pickSandboxRider(providerOrderId);
    const bookingFee = Math.round(30 + distanceKm * 7.2);
    const etaMinutes = Math.max(19, Math.round(15 + distanceKm * 4.4));

    return {
      success: true,
      provider: 'borzo',
      partnerLabel: 'Borzo 2W Courier',
      providerOrderId,
      shipmentId: `BRZS-${crypto.randomInt(10000, 99999)}`,
      awbCode: providerOrderId,
      status: 'Rider Assigned',
      riderName: rider.name,
      riderPhone: rider.phone,
      vehicleNumber: rider.vehicle,
      liveTrackingUrl: safeTrackingUrl(
        `https://borzodelivery.com/in/track/${encodeURIComponent(providerOrderId)}`
      ),
      deliveryOtp: generateDeliveryOtp(),
      bookingFee,
      etaMinutes,
      distanceKm,
      sandbox: true,
      message: `Sandbox: Dispatched via Borzo Direct — rider ${rider.name} assigned.`,
    };
  },

  async cancelShipment(
    providerOrderId: string,
    reason: string,
    config: DeliveryProviderConfig
  ): Promise<CancelResult> {
    if (config.mode === 'live' && process.env.BORZO_AUTH_TOKEN) {
      try {
        const res = await fetch('https://robot-in.borzodelivery.com/api/business/1.4/cancel-order', {
          method: 'POST',
          headers: {
            'X-DV-Auth-Token': process.env.BORZO_AUTH_TOKEN,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ order_id: providerOrderId }),
        });
        return {
          success: res.ok,
          sandbox: false,
          message: res.ok
            ? `Cancelled ${providerOrderId} on Borzo (${reason}).`
            : `Borzo cancel returned HTTP ${res.status}.`,
        };
      } catch {
        return { success: false, sandbox: false, message: 'Network error cancelling on Borzo.' };
      }
    }
    return {
      success: true,
      sandbox: true,
      message: `Sandbox: Cancelled ${providerOrderId} on Borzo Direct (${reason}).`,
    };
  },

  parseWebhook(payload: Record<string, unknown>): ParsedWebhookEvent | null {
    const order = (payload.order as Record<string, unknown> | undefined) || payload;
    const rawStatus = String(order.status || payload.event_type || '');
    if (!rawStatus) return null;
    const status = mapStatus(rawStatus);
    const courier = order.courier as Record<string, unknown> | undefined;
    return {
      providerOrderId: order.order_id ? String(order.order_id) : undefined,
      status,
      riderName: courier?.name ? String(courier.name) : payload.rider_name ? String(payload.rider_name) : undefined,
      riderPhone: courier?.phone ? String(courier.phone) : payload.rider_phone ? String(payload.rider_phone) : undefined,
      liveTrackingUrl: safeTrackingUrl(
        payload.tracking_url ? String(payload.tracking_url) : undefined
      ),
      message: `Borzo webhook: ${status} (${rawStatus})`,
    };
  },
};
