export type CategorySlug =
  | 'desserts-sweets'
  | 'assorted-sweets-box'
  | 'snacks'
  | 'drinks-juice-bar'
  | 'namkeens'
  | 'biscuits'
  | 'special-cakes'
  | 'combos';

export interface Category {
  id: string;
  slug: CategorySlug;
  name: string;
  shortName: string;
  description: string;
  group: 'Sweets' | 'Juice Bar' | 'Bakery' | 'Snacks & Namkeens' | 'Combos';
  image: string;
  sortOrder: number;
  timingEnabled?: boolean;
  openTime?: string; // "HH:MM"
  closeTime?: string; // "HH:MM"
}

export interface ProductVariant {
  id: string;
  label: string;
  price: number;
  weight?: string;
  inStock?: boolean;
}

export interface ProductAddon {
  id: string;
  label: string;
  price: number;
}

export type CustomizationKind = 'weight' | 'juice' | 'cake' | 'standard';

export type ProductTag =
  | 'Bestseller'
  | 'Fresh Juice'
  | 'Gift Box'
  | 'Sugar-Free'
  | 'Fresh Today'
  | 'Eggless'
  | 'Festive';

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  categorySlug: CategorySlug;
  description: string;
  price: number;
  originalPrice?: number;
  image: string;
  isVeg: boolean;
  rating: number;
  reviewsCount: number;
  inStock: boolean;
  featured?: boolean;
  freshToday?: boolean;
  tags: ProductTag[];
  customizationKind: CustomizationKind;
  variants: ProductVariant[];
  addons?: ProductAddon[];
  shelfLife?: string;
}

export interface JuiceOptions {
  ice: 'No Ice' | 'Less Ice' | 'Regular Ice';
  sugar: 'No Sugar' | 'Less Sugar' | 'Regular Sugar';
}

export interface CakeOptions {
  eggless: boolean;
  message: string;
  flavourNote?: string;
  preferredSlot?: string;
}

export interface CartItem {
  cartKey: string;
  productId: string;
  name: string;
  categorySlug: CategorySlug;
  image: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  giftWrap?: boolean;
  kitchenNote?: string;
  juiceOptions?: JuiceOptions;
  cakeOptions?: CakeOptions;
}

export type OrderStatus =
  | 'Order Placed'
  | 'Preparing Fresh'
  | 'Ready for Pickup'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Rejected';

export type PaymentMethod = 'UPI' | 'Card' | 'Net Banking' | 'Wallet' | 'COD';
export type UpiApp = 'GPay' | 'PhonePe' | 'Paytm' | 'BHIM';
export type PaymentGateway = 'razorpay' | 'cashfree' | 'stripe' | 'cod' | 'whatsapp';
export type PaymentLifecycleStatus =
  | 'Initiated'
  | 'Verifying Webhook'
  | 'Paid'
  | 'Failed'
  | 'Pending COD';
export type DeliverySlotType = 'Express' | 'Scheduled' | 'Pickup';

export interface Address {
  id: string;
  label: 'Home' | 'Work' | 'Family' | 'Other';
  recipientName: string;
  phone: string;
  line1: string;
  landmark?: string;
  area: string;
  city: string;
  pincode: string;
  lat?: number;
  lng?: number;
}

export interface OrderItem {
  id: string;
  productId: string;
  name: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  image: string;
  categorySlug: CategorySlug;
  giftWrap?: boolean;
  kitchenNote?: string;
  customizationSummary?: string;
}

export interface StatusEvent {
  status: OrderStatus;
  timestamp: string;
  note?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  subtotal: number;
  giftWrapFee?: number;
  discountAmount: number;
  loyaltyPointsRedeemed?: number;
  loyaltyPointsEarned?: number;
  couponCode?: string;
  deliveryFee: number;
  taxAmount: number;
  totalAmount: number;
  deliverySlot: DeliverySlotType;
  scheduledTime?: string;
  paymentMethod: PaymentMethod;
  paymentGateway?: PaymentGateway;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  upiApp?: UpiApp;
  paymentStatus: 'Paid' | 'Pending COD' | 'Failed';
  paymentLifecycle?: PaymentLifecycleStatus;
  address: Address;
  instructions?: string;
  status: OrderStatus;
  statusHistory: StatusEvent[];
  prepMinutes?: number;
  acceptedAt?: string;
  readyAt?: string;
  rejectReason?: string;
  assignedRiderId?: string;
  assignedRiderName?: string;
  dispatch?: OrderDispatchInfo;
  customerRating?: number;
  createdAt: string;
  updatedAt: string;
}

export type DeliveryProviderId =
  | 'shiprocket_quick'
  | 'borzo'
  | 'shadowfax'
  | 'porter'
  | 'in_house';

export type AutoDispatchMode =
  | 'auto_on_accept'
  | 'manual'
  | 'in_house_only';

export type DeliveryDispatchStatus =
  | 'Unassigned'
  | 'Held Until Ready'
  | 'Searching Rider'
  | 'Rider Assigned'
  | 'Arrived at Store'
  | 'Picked Up'
  | 'Delivered'
  | 'Cancelled'
  | 'Failed';

export interface DispatchLogEntry {
  id: string;
  timestamp: string;
  provider: DeliveryProviderId;
  event: string;
  status: DeliveryDispatchStatus;
  message: string;
  bookingFee?: number;
  riderName?: string;
  externalRef?: string;
}

export interface OrderDispatchInfo {
  status: DeliveryDispatchStatus;
  provider?: DeliveryProviderId;
  partnerLabel?: string; // e.g., "Shiprocket Quick · Shadowfax"
  providerOrderId?: string;
  shipmentId?: string;
  awbCode?: string;
  riderName?: string;
  riderPhone?: string;
  vehicleNumber?: string;
  liveTrackingUrl?: string;
  deliveryOtp?: string;
  bookingFee?: number;
  customerDeliveryFee?: number;
  etaMinutes?: number;
  etaTargetAt?: string;
  distanceKm?: number;
  searchStartedAt?: string;
  holdReason?: string;
  isCustomOrScheduled?: boolean;
  attemptedProviders: DeliveryProviderId[];
  urgentAlert?: boolean;
  urgentAlertMessage?: string;
  customerNotificationSentAt?: string;
  customerNotificationChannel?: 'in-app' | 'whatsapp' | 'sms';
  trackingPushMessage?: string;
  cancelledAt?: string;
  cancelReason?: string;
  sandbox?: boolean;
  logs: DispatchLogEntry[];
}

export interface DeliveryProviderConfig {
  id: DeliveryProviderId;
  name: string;
  shortName: string;
  description: string;
  partnersLabel?: string;
  enabled: boolean;
  priority: number;
  mode: 'sandbox' | 'live';
  walletBalance: number;
  lowWalletThreshold: number;
  envKeys: string[];
  credentialsConfigured?: boolean;
  webhookConfigured?: boolean;
  webhookUrlPath: string;
}

export interface DeliveryDispatchSettings {
  autoDispatchMode: AutoDispatchMode;
  autoBookInstantOnPayment: boolean;
  holdCustomOrdersUntilReady: boolean;
  scheduledLeadTimeMinutes: number;
  noRiderTimeoutMinutes: number;
  fallbackBaseFee: number;
  fallbackPerKmFee: number;
  lowWalletAlertThreshold: number;
  pickupAddress: string;
  pickupPincode: string;
  pickupPhone: string;
  pickupLat: number;
  pickupLng: number;
  whatsappPushEnabled: boolean;
  smsPushEnabled: boolean;
  providers: DeliveryProviderConfig[];
}

export interface DeliveryQuoteResponse {
  provider: DeliveryProviderId;
  providerName: string;
  partnerLabel: string;
  fee: number;
  etaMinutes: number;
  etaLabel: string;
  distanceKm: number;
  isFallback: boolean;
  fallbackReason?: string;
  sandbox: boolean;
  serviceable: boolean;
  quotedAt: string;
}

export interface PaymentGatewayConfig {
  razorpay: { enabled: boolean; mode: 'live' | 'sandbox' };
  secondaryGateway: 'cashfree' | 'stripe';
  secondary: { enabled: boolean; mode: 'live' | 'sandbox' };
  cod: { enabled: boolean; maxOrderValue: number };
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'percentage' | 'flat';
  value: number;
  maxDiscount?: number;
  minOrderValue: number;
  usageLimit?: number;
  usedCount?: number;
  active: boolean;
  expiresAt?: string;
}

export interface DeliveryZone {
  id: string;
  areaName: string;
  pincode: string;
  deliveryFee: number;
  minOrderValue: number;
  etaMinutes: string;
  active: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  phone: string;
  email?: string;
  addresses: Address[];
  createdAt: string;
}

export type AdminRole = 'owner' | 'kitchen' | 'rider';

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: AdminRole;
  active: boolean;
  vehicleNumber?: string;
  createdAt: string;
}

export interface ReviewItem {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  rating: number;
  comment: string;
  category: string;
  createdAt: string;
  reply?: string;
  repliedAt?: string;
}

export interface DayHour {
  day: string;
  open: boolean;
  from: string;
  to: string;
}

export interface HolidayEntry {
  id: string;
  date: string;
  reason: string;
}

export interface StoreSettings {
  storeStatus: 'OPEN' | 'PAUSED' | 'CLOSED';
  pausedUntil?: string | null;
  rushHourMode: boolean;
  rushExtraMinutes: number;
  freeDeliveryThreshold: number;
  gstRate: number;
  gstNumber: string;
  fssaiNumber: string;
  acceptTimeoutSeconds: number;
  weeklyHours: DayHour[];
  holidays: HolidayEntry[];
  deliveryDispatch?: DeliveryDispatchSettings;
}

export interface CustomerCRMRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  area: string;
  totalOrders: number;
  lifetimeSpend: number;
  lastOrderDate: string;
  lastOrderItems: string;
}

export interface AnalyticsSummary {
  dailyRevenue: number;
  yesterdayRevenue: number;
  revenueDeltaPct: number;
  totalRevenue: number;
  todayOrdersCount: number;
  ordersDeltaPct: number;
  completedOrdersCount: number;
  cancelledOrdersCount: number;
  activeOrdersCount: number;
  averageOrderValue: number;
  aovDeltaPct: number;
  categoryBreakdown: {
    group: string;
    revenue: number;
    orders: number;
    percentage: number;
  }[];
  peakHours: {
    hourLabel: string;
    orders: number;
    revenue: number;
  }[];
  trend7d: { label: string; revenue: number; orders: number }[];
  trend30d: { label: string; revenue: number; orders: number }[];
  trendFestival: { label: string; revenue: number; orders: number }[];
  topProducts: {
    name: string;
    quantity: number;
    revenue: number;
  }[];
  lowRatingAlerts: ReviewItem[];
}

export interface StoreBootstrap {
  store: {
    name: string;
    shortName: string;
    address: string;
    phone: string;
    whatsappNumber: string;
    hours: string;
    tagline: string;
    googleRating: number;
    deliveryRating: number;
    freeDeliveryThreshold: number;
    gstRate: number;
  };
  categories: Category[];
  products: Product[];
  coupons: Coupon[];
  deliveryZones: DeliveryZone[];
  settings?: StoreSettings;
}
