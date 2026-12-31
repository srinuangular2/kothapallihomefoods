import crypto from 'crypto';
import type {
  DeliveryDispatchSettings,
  DeliveryDispatchStatus,
  DeliveryProviderConfig,
  DeliveryProviderId,
  DeliveryQuoteResponse,
  Order,
} from '../../src/types.ts';

export const STORE_PICKUP = {
  name: 'Sri Kothapalli Sweets & Home Foods, Bakery and Juice Bar',
  address:
    '46-14-5C, Gandhi Park Rd, Prakasam Nagar, Danavaipeta, Rajamahendravaram, Andhra Pradesh 533103',
  pincode: '533103',
  phone: '+918143677357',
  lat: 17.0005,
  lng: 81.804,
};

// Approximate coordinates for Rajamahendravaram pincodes for instant distance calculation
export const RJY_PINCODE_COORDS: Record<string, { lat: number; lng: number; area: string }> = {
  '533103': { lat: 17.0005, lng: 81.804, area: 'Danavaipeta / Prakasam Nagar' },
  '533101': { lat: 17.0055, lng: 81.7782, area: 'Main Road / Kotipalli Bus Stand' },
  '533102': { lat: 16.9936, lng: 81.7878, area: 'Kambala Cheruvu / Innespeta' },
  '533104': { lat: 17.0182, lng: 81.7924, area: 'Morampudi / Lalacheruvu' },
  '533105': { lat: 17.0268, lng: 81.8124, area: 'Aryapuram / Quarry Market' },
  '533106': { lat: 17.0078, lng: 81.8256, area: 'Ava Road / Hukumpeta' },
  '533107': { lat: 16.9794, lng: 81.8091, area: 'Bommuru / Diwancheruvu' },
};

export const DEFAULT_PROVIDERS: DeliveryProviderConfig[] = [
  {
    id: 'shiprocket_quick',
    name: 'Shiprocket Quick',
    shortName: 'SR Quick',
    description: 'Primary hyperlocal aggregator dispatching across Shadowfax, Borzo, and Ola 2W/3W riders.',
    partnersLabel: 'Shadowfax · Borzo · Ola',
    enabled: true,
    priority: 1,
    mode: 'sandbox',
    walletBalance: 1840,
    lowWalletThreshold: 500,
    envKeys: ['SHIPROCKET_QUICK_TOKEN', 'SHIPROCKET_QUICK_EMAIL', 'SHIPROCKET_QUICK_PASSWORD'],
    webhookUrlPath: '/api/webhooks/delivery/shiprocket_quick',
  },
  {
    id: 'borzo',
    name: 'Borzo Direct',
    shortName: 'Borzo',
    description: 'Direct point-to-point hyperlocal bike couriers with live GPS link and instant OTP handover.',
    partnersLabel: 'Borzo 2W Fleet',
    enabled: true,
    priority: 2,
    mode: 'sandbox',
    walletBalance: 620,
    lowWalletThreshold: 400,
    envKeys: ['BORZO_AUTH_TOKEN'],
    webhookUrlPath: '/api/webhooks/delivery/borzo',
  },
  {
    id: 'shadowfax',
    name: 'Shadowfax Hyperlocal',
    shortName: 'Shadowfax',
    description: 'Dedicated food & confectionery quick-delivery fleet optimized for Rajamahendravaram zones.',
    partnersLabel: 'Shadowfax Flash',
    enabled: true,
    priority: 3,
    mode: 'sandbox',
    walletBalance: 310,
    lowWalletThreshold: 500,
    envKeys: ['SHADOWFAX_API_TOKEN'],
    webhookUrlPath: '/api/webhooks/delivery/shadowfax',
  },
  {
    id: 'porter',
    name: 'Porter Enterprise',
    shortName: 'Porter',
    description: 'Ideal for 2-wheeler express parcels and 3-wheeler bulk wedding/gift box hampers.',
    partnersLabel: 'Porter 2W / 3W',
    enabled: true,
    priority: 4,
    mode: 'sandbox',
    walletBalance: 950,
    lowWalletThreshold: 500,
    envKeys: ['PORTER_API_KEY'],
    webhookUrlPath: '/api/webhooks/delivery/porter',
  },
  {
    id: 'in_house',
    name: 'In-House Delivery Boy',
    shortName: 'In-House',
    description: 'Store fallback fleet for heavy rain, festival surges, or when all external riders decline.',
    partnersLabel: 'Store Fleet',
    enabled: true,
    priority: 5,
    mode: 'live',
    walletBalance: 0,
    lowWalletThreshold: 0,
    envKeys: [],
    webhookUrlPath: '',
  },
];

export const DEFAULT_DELIVERY_SETTINGS: DeliveryDispatchSettings = {
  autoDispatchMode: 'auto_on_accept',
  autoBookInstantOnPayment: false,
  holdCustomOrdersUntilReady: true,
  scheduledLeadTimeMinutes: 30,
  noRiderTimeoutMinutes: 5,
  fallbackBaseFee: 25,
  fallbackPerKmFee: 8,
  lowWalletAlertThreshold: 500,
  pickupAddress: STORE_PICKUP.address,
  pickupPincode: STORE_PICKUP.pincode,
  pickupPhone: STORE_PICKUP.phone,
  pickupLat: STORE_PICKUP.lat,
  pickupLng: STORE_PICKUP.lng,
  whatsappPushEnabled: true,
  smsPushEnabled: false,
  providers: DEFAULT_PROVIDERS,
};

export interface QuoteRequest {
  pincode: string;
  area?: string;
  addressLine1?: string;
  lat?: number;
  lng?: number;
  subtotal?: number;
  hasBulkOrCake?: boolean;
}

export interface ShipmentBookingResult {
  success: boolean;
  provider: DeliveryProviderId;
  partnerLabel: string;
  providerOrderId?: string;
  shipmentId?: string;
  awbCode?: string;
  status: DeliveryDispatchStatus;
  riderName?: string;
  riderPhone?: string;
  vehicleNumber?: string;
  liveTrackingUrl?: string;
  deliveryOtp?: string;
  bookingFee?: number;
  etaMinutes?: number;
  distanceKm?: number;
  sandbox: boolean;
  message: string;
  error?: string;
}

export interface CancelResult {
  success: boolean;
  message: string;
  sandbox: boolean;
}

export interface ParsedWebhookEvent {
  providerOrderId?: string;
  shipmentId?: string;
  status: DeliveryDispatchStatus;
  riderName?: string;
  riderPhone?: string;
  vehicleNumber?: string;
  liveTrackingUrl?: string;
  etaMinutes?: number;
  message: string;
}

export interface DeliveryProviderAdapter {
  id: DeliveryProviderId;
  name: string;
  isConfigured(): boolean;
  isWebhookConfigured(): boolean;
  getQuote(
    req: QuoteRequest,
    config: DeliveryProviderConfig,
    settings: DeliveryDispatchSettings
  ): Promise<DeliveryQuoteResponse>;
  createShipment(
    order: Order,
    config: DeliveryProviderConfig,
    settings: DeliveryDispatchSettings
  ): Promise<ShipmentBookingResult>;
  cancelShipment(
    providerOrderId: string,
    reason: string,
    config: DeliveryProviderConfig
  ): Promise<CancelResult>;
  parseWebhook(payload: Record<string, unknown>): ParsedWebhookEvent | null;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.8, Number((R * c * 1.28).toFixed(1))); // 1.28x city road factor
}

export function estimateDistanceKm(req: {
  pincode: string;
  lat?: number;
  lng?: number;
}, settings: DeliveryDispatchSettings): number {
  if (
    typeof req.lat === 'number' &&
    typeof req.lng === 'number' &&
    Number.isFinite(req.lat) &&
    Number.isFinite(req.lng)
  ) {
    return haversineKm(settings.pickupLat, settings.pickupLng, req.lat, req.lng);
  }
  const match = RJY_PINCODE_COORDS[req.pincode.trim()];
  if (match) {
    return haversineKm(settings.pickupLat, settings.pickupLng, match.lat, match.lng);
  }
  return 4.2;
}

export function safeTrackingUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function generateDeliveryOtp(): string {
  return String(crypto.randomInt(1000, 9999));
}

export const SANDBOX_RIDERS = [
  { name: 'Prasad Babu K.', phone: '+919848221041', vehicle: 'AP 39 B 2914' },
  { name: 'Suresh Kumar M.', phone: '+919440881235', vehicle: 'AP 39 K 6108' },
  { name: 'Naresh G.', phone: '+919701554390', vehicle: 'AP 39 T 4482' },
  { name: 'Ramesh Rao P.', phone: '+919010339912', vehicle: 'AP 39 M 7731' },
];

export function pickSandboxRider(seed: string) {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
  return SANDBOX_RIDERS[sum % SANDBOX_RIDERS.length];
}
