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
  if (s.includes('deliver')) return 'Delivered';
  if (s.includes('pick') || s.includes('transit') || s.includes('out_for')) return 'Picked Up';
  if (s.includes('reach') || s.includes('arriv')) return 'Arrived at Store';
  if (s.includes('assign') || s.includes('accept')) return 'Rider Assigned';
  if (s.includes('fail')) return 'Failed';
  return 'Searching Rider';
}

export const shiprocketQuickAdapter: DeliveryProviderAdapter = {
  id: 'shiprocket_quick',
  name: 'Shiprocket Quick',

  isConfigured() {
    return Boolean(
      process.env.SHIPROCKET_QUICK_TOKEN ||
        (process.env.SHIPROCKET_QUICK_EMAIL && process.env.SHIPROCKET_QUICK_PASSWORD)
    );
  },

  isWebhookConfigured() {
    return Boolean(
      process.env.SHIPROCKET_QUICK_WEBHOOK_SECRET || process.env.DELIVERY_WEBHOOK_SECRET
    );
  },

  async getQuote(
    req: QuoteRequest,
    config: DeliveryProviderConfig,
    settings: DeliveryDispatchSettings
  ): Promise<DeliveryQuoteResponse> {
    const distanceKm = estimateDistanceKm(req, settings);
    const useLive = config.mode === 'live' && this.isConfigured();

    if (useLive && process.env.SHIPROCKET_QUICK_TOKEN) {
      const url = new URL('https://apiv2.shiprocket.in/v1/external/courier/serviceability/');
      url.searchParams.set('pickup_postcode', settings.pickupPincode);
      url.searchParams.set('delivery_postcode', req.pincode);
      url.searchParams.set('weight', req.hasBulkOrCake ? '1.5' : '0.6');
      url.searchParams.set('cod', '0');

      const res = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${process.env.SHIPROCKET_QUICK_TOKEN}`,
          'Content-Type': 'application/json',
        },
      });
      if (!res.ok) {
        throw new Error(`Shiprocket Quick rate API returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        data?: { available_courier_companies?: { rate?: number; courier_name?: string; etd?: string }[] };
      };
      const best = data.data?.available_courier_companies?.[0];
      if (!best) throw new Error('No Shiprocket Quick courier serviceable for this pin code.');
      const fee = Math.max(20, Math.round(Number(best.rate || 32)));
      const etaMinutes = Math.max(20, Math.round(18 + distanceKm * 4));
      return {
        provider: 'shiprocket_quick',
        providerName: 'Shiprocket Quick',
        partnerLabel: `Shiprocket Quick · ${best.courier_name || 'Hyperlocal'}`,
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

    // Realistic sandbox rate calculation aggregating Shadowfax / Borzo / Ola
    const subPartners = ['Shadowfax', 'Borzo', 'Ola Hyperlocal'];
    const chosen = subPartners[Math.floor(distanceKm * 10) % subPartners.length];
    const baseFee = req.hasBulkOrCake ? 38 : 26;
    const fee = Math.round(baseFee + distanceKm * 6.5);
    const etaMinutes = Math.max(20, Math.round(16 + distanceKm * 4.2));

    return {
      provider: 'shiprocket_quick',
      providerName: 'Shiprocket Quick',
      partnerLabel: `Shiprocket Quick · ${chosen}`,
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
    const useLive = config.mode === 'live' && this.isConfigured();

    if (useLive && process.env.SHIPROCKET_QUICK_TOKEN) {
      try {
        const res = await fetch('https://apiv2.shiprocket.in/v1/external/orders/create/adhoc', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.SHIPROCKET_QUICK_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            order_id: order.orderNumber,
            order_date: new Date().toISOString().slice(0, 16).replace('T', ' '),
            pickup_location: 'GandhiParkStore',
            billing_customer_name: order.customerName,
            billing_address: order.address.line1,
            billing_city: order.address.city,
            billing_pincode: order.address.pincode,
            billing_state: 'Andhra Pradesh',
            billing_country: 'India',
            billing_phone: order.customerPhone.replace(/\D/g, '').slice(-10),
            shipping_is_billing: true,
            order_items: order.items.map((i) => ({
              name: i.name,
              sku: i.productId,
              units: i.quantity,
              selling_price: i.unitPrice,
            })),
            payment_method: order.paymentMethod === 'COD' ? 'COD' : 'Prepaid',
            sub_total: order.subtotal,
          }),
        });
        if (!res.ok) {
          return {
            success: false,
            provider: 'shiprocket_quick',
            partnerLabel: 'Shiprocket Quick',
            status: 'Failed',
            sandbox: false,
            message: `Shiprocket Quick booking failed (HTTP ${res.status})`,
            error: `HTTP_${res.status}`,
          };
        }
        const data = (await res.json()) as {
          order_id?: string | number;
          shipment_id?: string | number;
          awb_code?: string;
        };
        const providerOrderId = String(data.order_id || `SRQ-${order.orderNumber}`);
        const shipmentId = String(data.shipment_id || `SHP-${crypto.randomInt(100000, 999999)}`);
        const awbCode = data.awb_code || `SRQ${crypto.randomInt(1000000, 9999999)}`;
        return {
          success: true,
          provider: 'shiprocket_quick',
          partnerLabel: 'Shiprocket Quick · Auto-Assigned',
          providerOrderId,
          shipmentId,
          awbCode,
          status: 'Searching Rider',
          deliveryOtp: generateDeliveryOtp(),
          bookingFee: Math.round(28 + distanceKm * 6.5),
          etaMinutes: Math.max(22, Math.round(18 + distanceKm * 4.5)),
          distanceKm,
          liveTrackingUrl: safeTrackingUrl(`https://shiprocket.co/tracking/${awbCode}`),
          sandbox: false,
          message: `Booked on Shiprocket Quick (${providerOrderId}). Searching nearest rider.`,
        };
      } catch (err) {
        return {
          success: false,
          provider: 'shiprocket_quick',
          partnerLabel: 'Shiprocket Quick',
          status: 'Failed',
          sandbox: false,
          message: err instanceof Error ? err.message : 'Shiprocket Quick network error',
          error: 'NETWORK_ERROR',
        };
      }
    }

    // Sandbox booking with realistic aggregator response
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const providerOrderId = `SRQ-${order.orderNumber.replace('SK-', '')}-${suffix}`;
    const shipmentId = `SHP-${crypto.randomInt(100000, 999999)}`;
    const awbCode = `SRQ${crypto.randomInt(1000000, 9999999)}`;
    const subPartner = order.items.some((i) => i.categorySlug === 'special-cakes')
      ? 'Ola 2W (Cake Care)'
      : 'Shadowfax';
    const rider = pickSandboxRider(providerOrderId);
    const hasBulk = order.items.reduce((s, i) => s + i.quantity, 0) >= 4;
    const bookingFee = Math.round((hasBulk ? 38 : 26) + distanceKm * 6.5);
    const etaMinutes = Math.max(20, Math.round(16 + distanceKm * 4.2));

    return {
      success: true,
      provider: 'shiprocket_quick',
      partnerLabel: `Shiprocket Quick · ${subPartner}`,
      providerOrderId,
      shipmentId,
      awbCode,
      status: 'Rider Assigned',
      riderName: rider.name,
      riderPhone: rider.phone,
      vehicleNumber: rider.vehicle,
      liveTrackingUrl: safeTrackingUrl(
        `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`
      ),
      deliveryOtp: generateDeliveryOtp(),
      bookingFee,
      etaMinutes,
      distanceKm,
      sandbox: true,
      message: `Sandbox: Assigned ${rider.name} via Shiprocket Quick (${subPartner}).`,
    };
  },

  async cancelShipment(
    providerOrderId: string,
    reason: string,
    config: DeliveryProviderConfig
  ): Promise<CancelResult> {
    if (config.mode === 'live' && process.env.SHIPROCKET_QUICK_TOKEN) {
      try {
        const res = await fetch('https://apiv2.shiprocket.in/v1/external/orders/cancel', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.SHIPROCKET_QUICK_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ids: [providerOrderId] }),
        });
        return {
          success: res.ok,
          sandbox: false,
          message: res.ok
            ? `Cancelled ${providerOrderId} on Shiprocket Quick (${reason}).`
            : `Shiprocket Quick cancel returned HTTP ${res.status}.`,
        };
      } catch {
        return {
          success: false,
          sandbox: false,
          message: 'Network error while cancelling on Shiprocket Quick.',
        };
      }
    }
    return {
      success: true,
      sandbox: true,
      message: `Sandbox: Cancelled ${providerOrderId} on Shiprocket Quick (${reason}). No trip fee billed.`,
    };
  },

  parseWebhook(payload: Record<string, unknown>): ParsedWebhookEvent | null {
    const rawStatus = String(payload.current_status || payload.status || '');
    if (!rawStatus) return null;
    const providerOrderId = payload.order_id ? String(payload.order_id) : undefined;
    const shipmentId = payload.shipment_id ? String(payload.shipment_id) : undefined;
    const status = mapStatus(rawStatus);
    return {
      providerOrderId,
      shipmentId,
      status,
      riderName: payload.rider_name ? String(payload.rider_name) : undefined,
      riderPhone: payload.rider_phone ? String(payload.rider_phone) : undefined,
      vehicleNumber: payload.vehicle_number ? String(payload.vehicle_number) : undefined,
      liveTrackingUrl: safeTrackingUrl(
        payload.tracking_url ? String(payload.tracking_url) : undefined
      ),
      etaMinutes:
        typeof payload.eta_minutes === 'number' ? payload.eta_minutes : undefined,
      message: `Shiprocket Quick webhook: ${status} (${rawStatus})`,
    };
  },
};
