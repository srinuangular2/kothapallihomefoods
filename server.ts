import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import type {
  AdminRole,
  AnalyticsSummary,
  Category,
  Coupon,
  CustomerCRMRecord,
  DeliveryDispatchSettings,
  DeliveryDispatchStatus,
  DeliveryProviderId,
  DeliveryZone,
  Order,
  OrderStatus,
  Product,
  ReviewItem,
  StaffMember,
  StoreSettings,
  UserProfile,
} from './src/types.ts';
import {
  DEFAULT_DELIVERY_SETTINGS,
  applyDispatchStatusEvent,
  cancelOrderDispatch,
  dispatchOrder,
  enrichDeliverySettingsForClient,
  failoverNextProvider,
  getAdapter,
  getLiveDeliveryQuote,
  isCustomOrScheduledOrder,
  normalizeDeliverySettings,
  verifyProviderWebhookSignature,
} from './services/delivery/index.ts';
import {
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_USERS,
  SEED_ZONES,
  STORE_INFO,
} from './src/data/seed.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');

interface StaffRecord extends StaffMember {
  passwordHash: string;
}

interface DatabaseState {
  categories: Category[];
  products: Product[];
  orders: Order[];
  coupons: Coupon[];
  deliveryZones: DeliveryZone[];
  users: UserProfile[];
  staff: StaffRecord[];
  reviews: ReviewItem[];
  settings: StoreSettings;
  orderSeq: number;
}

function hashPassword(password: string): string {
  const salt = 'sk_kothapalli_2026_salt';
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function verifyPassword(password: string, hash: string): boolean {
  const attempt = hashPassword(password);
  try {
    return crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(hash, 'hex'));
  } catch {
    return false;
  }
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeStatus: 'OPEN',
  pausedUntil: null,
  rushHourMode: false,
  rushExtraMinutes: 15,
  freeDeliveryThreshold: 499,
  gstRate: 0.05,
  gstNumber: '37AABCS1429B1Z5',
  fssaiNumber: '10124006000412',
  acceptTimeoutSeconds: 180,
  weeklyHours: [
    { day: 'Monday', open: true, from: '08:00', to: '22:00' },
    { day: 'Tuesday', open: true, from: '08:00', to: '22:00' },
    { day: 'Wednesday', open: true, from: '08:00', to: '22:00' },
    { day: 'Thursday', open: true, from: '08:00', to: '22:00' },
    { day: 'Friday', open: true, from: '08:00', to: '22:00' },
    { day: 'Saturday', open: true, from: '08:00', to: '22:30' },
    { day: 'Sunday', open: true, from: '08:00', to: '22:30' },
  ],
  holidays: [
    { id: 'hol-1', date: '2027-01-14', reason: 'Bhogi — Half-day Morning Only' },
  ],
  deliveryDispatch: DEFAULT_DELIVERY_SETTINGS,
};

const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function createAdminToken(staff: StaffRecord): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: staff.id,
      role: staff.role,
      name: staff.name,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(
  token: string
): { sub: string; role: AdminRole; name: string } | null {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto
      .createHmac('sha256', SESSION_SIGNING_KEY)
      .update(payload)
      .digest('base64url');
    if (
      sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      sub: string;
      role: AdminRole;
      name: string;
      exp: number;
    };
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return { sub: decoded.sub, role: decoded.role, name: decoded.name };
  } catch {
    return null;
  }
}

function requireAdminRole(allowedRoles: AdminRole[]): express.RequestHandler {
  return (req, res, next) => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = verifyAdminToken(token);
    if (!session) {
      res.status(401).json({ error: 'Authentication required. Please sign in to the Partner Panel.' });
      return;
    }
    if (!allowedRoles.includes(session.role)) {
      res.status(403).json({ error: 'You do not have permission for this action.' });
      return;
    }
    (req as express.Request & { adminSession?: typeof session }).adminSession = session;
    next();
  };
}

function getDeliverySettings(): DeliveryDispatchSettings {
  return normalizeDeliverySettings(db.settings.deliveryDispatch);
}

function getClientSettings(): StoreSettings {
  return {
    ...db.settings,
    deliveryDispatch: enrichDeliverySettingsForClient(getDeliverySettings()),
  };
}

const now = Date.now();
const hrsAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

const DEFAULT_STAFF: StaffRecord[] = [
  {
    id: 'stf-owner',
    name: 'Kothapalli Srinivas Rao',
    email: 'owner@srikothapalli.in',
    phone: '9848000001',
    role: 'owner',
    active: true,
    createdAt: hrsAgo(720),
    passwordHash: hashPassword('admin123'),
  },
  {
    id: 'stf-kitchen',
    name: 'Venkatesh Sharma',
    email: 'kitchen@srikothapalli.in',
    phone: '9848000002',
    role: 'kitchen',
    active: true,
    createdAt: hrsAgo(500),
    passwordHash: hashPassword('kitchen123'),
  },
  {
    id: 'stf-rider-1',
    name: 'Srinivasulu M.',
    email: 'rider@srikothapalli.in',
    phone: '9848000003',
    role: 'rider',
    active: true,
    vehicleNumber: 'AP 39 K 4412',
    createdAt: hrsAgo(400),
    passwordHash: hashPassword('rider123'),
  },
  {
    id: 'stf-rider-2',
    name: 'Ravi Kumar P.',
    email: 'ravi.rider@srikothapalli.in',
    phone: '9848000004',
    role: 'rider',
    active: true,
    vehicleNumber: 'AP 39 M 7820',
    createdAt: hrsAgo(300),
    passwordHash: hashPassword('rider123'),
  },
];

const DEFAULT_REVIEWS: ReviewItem[] = [
  {
    id: 'rev-1',
    orderNumber: 'SK-1039',
    customerName: 'Lakshmi Narayana',
    customerPhone: '9848012345',
    rating: 5,
    comment: 'Bellam Ghee Halwa arrived warm and the Pootharekulu were super crisp. Always our family choice!',
    category: 'Sweets',
    createdAt: hrsAgo(4),
  },
  {
    id: 'rev-2',
    orderNumber: 'SK-1036',
    customerName: 'Sailaja Reddy',
    customerPhone: '9440998877',
    rating: 5,
    comment: 'Chilled saffron badam milk and kaju biscuits were top-notch. Fast Danavaipeta delivery.',
    category: 'Juice Bar',
    createdAt: hrsAgo(12),
    reply: 'Thank you Sailaja garu! Glad you loved the chilled badam milk.',
    repliedAt: hrsAgo(10),
  },
  {
    id: 'rev-3',
    orderNumber: 'SK-1031',
    customerName: 'Harish Varma',
    customerPhone: '9701445566',
    rating: 3,
    comment: 'Mixture tasted great, but evening puffs arrived slightly lukewarm due to traffic near Main Road.',
    category: 'Snacks',
    createdAt: hrsAgo(22),
  },
  {
    id: 'rev-4',
    orderNumber: 'SK-1028',
    customerName: 'Anusha Devi',
    customerPhone: '9010223311',
    rating: 2,
    comment: 'Requested Less Sugar on pomegranate juice, tasted sweeter than expected. Please double check customization slips.',
    category: 'Juice Bar',
    createdAt: hrsAgo(30),
  },
];

const pendingOtps = new Map<string, { code: string; expiresAt: number }>();
const adminOtps = new Map<string, { code: string; staffId: string; expiresAt: number }>();
const pendingPayments = new Map<
  string,
  {
    sessionId: string;
    gateway: 'razorpay' | 'cashfree' | 'stripe';
    gatewayOrderId: string;
    amountPaise: number;
    draftOrder: Partial<Order>;
    createdAt: number;
    status: 'Initiated' | 'Verifying Webhook' | 'Paid' | 'Failed';
  }
>();
const sseClients = new Set<express.Response>();
const COD_MAX_ORDER_VALUE = 2500;
const GIFT_WRAP_PRICE = 25;

function enrichCategories(cats: Category[]): Category[] {
  return cats.map((c) => {
    if (c.timingEnabled !== undefined) return c;
    if (c.slug === 'snacks') {
      return { ...c, timingEnabled: true, openTime: '16:00', closeTime: '21:30' };
    }
    if (c.slug === 'drinks-juice-bar') {
      return { ...c, timingEnabled: true, openTime: '09:30', closeTime: '21:45' };
    }
    return { ...c, timingEnabled: false, openTime: '08:00', closeTime: '22:00' };
  });
}

function enrichProducts(prods: Product[]): Product[] {
  return prods.map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({
      ...v,
      inStock: v.inStock !== false,
    })),
    addons: p.addons || (p.customizationKind === 'cake'
      ? [
          { id: 'ad-candle', label: 'Sparkler Candle Set', price: 45 },
          { id: 'ad-topper', label: 'Golden Acrylic Topper', price: 90 },
        ]
      : p.categorySlug === 'assorted-sweets-box'
      ? [{ id: 'ad-ribbon', label: 'Festive Ribbon & Card', price: 35 }]
      : []),
  }));
}

function sanitizeStaff(s: StaffRecord): StaffMember {
  const { passwordHash: _omit, ...rest } = s;
  return rest;
}

function loadDb(): DatabaseState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as Partial<DatabaseState>;
      const migrated: DatabaseState = {
        categories: enrichCategories(raw.categories || SEED_CATEGORIES),
        products: enrichProducts(raw.products || SEED_PRODUCTS),
        orders: (raw.orders || SEED_ORDERS).map((o) => ({
          ...o,
          prepMinutes: o.prepMinutes ?? (o.status === 'Preparing Fresh' ? 25 : undefined),
          acceptedAt: o.acceptedAt ?? (o.status !== 'Order Placed' && o.status !== 'Rejected' ? o.createdAt : undefined),
        })),
        coupons: (() => {
          const existing = (raw.coupons || SEED_COUPONS).map((c) => ({
            ...c,
            usageLimit: c.usageLimit ?? 250,
            usedCount: c.usedCount ?? 42,
            expiresAt: c.expiresAt ?? '2027-03-31',
          }));
          const existingCodes = new Set(existing.map((c) => c.code.toUpperCase()));
          const missing = SEED_COUPONS.filter(
            (sc) => !existingCodes.has(sc.code.toUpperCase())
          ).map((c) => ({
            ...c,
            usageLimit: c.usageLimit ?? 500,
            usedCount: c.usedCount ?? 64,
            expiresAt: c.expiresAt ?? '2027-01-15',
          }));
          return [...missing, ...existing];
        })(),
        deliveryZones: raw.deliveryZones || SEED_ZONES,
        users: raw.users || SEED_USERS,
        staff: raw.staff && raw.staff.length > 0 ? raw.staff : DEFAULT_STAFF,
        reviews: raw.reviews && raw.reviews.length > 0 ? raw.reviews : DEFAULT_REVIEWS,
        settings: raw.settings
          ? {
              ...DEFAULT_SETTINGS,
              ...raw.settings,
              deliveryDispatch: normalizeDeliverySettings(raw.settings.deliveryDispatch),
            }
          : DEFAULT_SETTINGS,
        orderSeq: raw.orderSeq || 1043,
      };
      saveDb(migrated);
      return migrated;
    } catch {
      // Rebuild safely if corrupted
    }
  }
  const initial: DatabaseState = {
    categories: enrichCategories(SEED_CATEGORIES),
    products: enrichProducts(SEED_PRODUCTS),
    orders: SEED_ORDERS,
    coupons: SEED_COUPONS.map((c, idx) => ({
      ...c,
      usageLimit: 250,
      usedCount: 28 + idx * 14,
      expiresAt: '2027-03-31',
    })),
    deliveryZones: SEED_ZONES,
    users: SEED_USERS,
    staff: DEFAULT_STAFF,
    reviews: DEFAULT_REVIEWS,
    settings: DEFAULT_SETTINGS,
    orderSeq: 1043,
  };
  saveDb(initial);
  return initial;
}

function saveDb(state: DatabaseState) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

function broadcast(event: string, payload: unknown) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

const db = loadDb();
const app = express();
app.use(express.json({ limit: '5mb' }));

// Real-time Server-Sent Events stream
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);
  req.on('close', () => {
    sseClients.delete(res);
  });
});

// Store bootstrap
app.get('/api/bootstrap', (_req, res) => {
  res.json({
    store: {
      ...STORE_INFO,
      freeDeliveryThreshold: db.settings.freeDeliveryThreshold,
      gstRate: db.settings.gstRate,
    },
    categories: db.categories,
    products: db.products,
    coupons: db.coupons,
    deliveryZones: db.deliveryZones,
    settings: getClientSettings(),
  });
});

// Categories timing update
app.patch('/api/categories/:id', (req, res) => {
  const idx = db.categories.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  db.categories[idx] = { ...db.categories[idx], ...req.body, id: db.categories[idx].id };
  saveDb(db);
  broadcast('catalog_updated', { type: 'category_updated', category: db.categories[idx] });
  res.json(db.categories[idx]);
});

// Products CRUD + variant stock toggle
app.get('/api/products', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const search = typeof req.query.search === 'string' ? req.query.search.toLowerCase() : '';
  let result = db.products;
  if (category && category !== 'all') {
    result = result.filter((p) => p.categorySlug === category);
  }
  if (search) {
    result = result.filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search) ||
        p.tags.some((t) => t.toLowerCase().includes(search))
    );
  }
  res.json(result);
});

app.post('/api/products', (req, res) => {
  const body = req.body as Partial<Product>;
  if (!body.name || !body.categorySlug || typeof body.price !== 'number') {
    res.status(400).json({ error: 'Name, category, and numeric price are required.' });
    return;
  }
  const cat = db.categories.find((c) => c.slug === body.categorySlug) ?? db.categories[0];
  const newProduct: Product = {
    id: `prod-${crypto.randomUUID().slice(0, 8)}`,
    name: String(body.name).trim(),
    categoryId: cat.id,
    categorySlug: cat.slug,
    description: String(body.description || '').trim(),
    price: Math.max(1, Number(body.price)),
    originalPrice: body.originalPrice ? Number(body.originalPrice) : undefined,
    image: String(body.image || cat.image),
    isVeg: body.isVeg !== false,
    rating: body.rating ?? 4.8,
    reviewsCount: body.reviewsCount ?? 1,
    inStock: body.inStock !== false,
    featured: Boolean(body.featured),
    freshToday: Boolean(body.freshToday),
    tags: Array.isArray(body.tags) ? body.tags : [],
    customizationKind: body.customizationKind || 'standard',
    shelfLife: body.shelfLife,
    addons: Array.isArray(body.addons) ? body.addons : [],
    variants:
      Array.isArray(body.variants) && body.variants.length > 0
        ? body.variants.map((v) => ({ ...v, inStock: v.inStock !== false }))
        : [{ id: 'v-default', label: 'Standard', price: Math.max(1, Number(body.price)), inStock: true }],
  };
  db.products.unshift(newProduct);
  saveDb(db);
  broadcast('catalog_updated', { type: 'created', product: newProduct });
  res.status(201).json(newProduct);
});

app.patch('/api/products/:id', (req, res) => {
  const idx = db.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const existing = db.products[idx];
  const updates = req.body as Partial<Product>;
  const category = updates.categorySlug
    ? db.categories.find((c) => c.slug === updates.categorySlug)
    : undefined;
  const updated: Product = {
    ...existing,
    ...updates,
    id: existing.id,
    categoryId: category ? category.id : existing.categoryId,
    categorySlug: category ? category.slug : existing.categorySlug,
    price: typeof updates.price === 'number' ? Math.max(1, updates.price) : existing.price,
  };
  db.products[idx] = updated;
  saveDb(db);
  broadcast('catalog_updated', { type: 'updated', product: updated });
  res.json(updated);
});

app.patch('/api/products/:id/variants/:variantId', (req, res) => {
  const prod = db.products.find((p) => p.id === req.params.id);
  if (!prod) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const variant = prod.variants.find((v) => v.id === req.params.variantId);
  if (!variant) {
    res.status(404).json({ error: 'Variant not found.' });
    return;
  }
  if (typeof req.body.inStock === 'boolean') variant.inStock = req.body.inStock;
  if (typeof req.body.price === 'number') variant.price = Math.max(1, req.body.price);
  if (typeof req.body.label === 'string') variant.label = req.body.label;
  saveDb(db);
  broadcast('catalog_updated', { type: 'variant_updated', product: prod });
  res.json(prod);
});

app.delete('/api/products/:id', (req, res) => {
  const idx = db.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const [removed] = db.products.splice(idx, 1);
  saveDb(db);
  broadcast('catalog_updated', { type: 'deleted', id: removed.id });
  res.json({ ok: true, id: removed.id });
});

// Coupons CRUD
app.get('/api/coupons', (_req, res) => res.json(db.coupons));

app.post('/api/coupons/validate', (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const subtotal = Number(req.body?.subtotal || 0);
  const coupon = db.coupons.find((c) => c.code.toUpperCase() === code && c.active);
  if (!coupon) {
    res.status(404).json({ error: 'Invalid or expired coupon code.' });
    return;
  }
  if (coupon.expiresAt && coupon.expiresAt < new Date().toISOString().slice(0, 10)) {
    res.status(400).json({ error: `Coupon ${coupon.code} has expired.` });
    return;
  }
  if (coupon.usageLimit && (coupon.usedCount || 0) >= coupon.usageLimit) {
    res.status(400).json({ error: `Coupon ${coupon.code} usage limit reached.` });
    return;
  }
  if (subtotal < coupon.minOrderValue) {
    res.status(400).json({
      error: `Minimum order value for ${coupon.code} is ₹${coupon.minOrderValue}.`,
    });
    return;
  }
  let discount =
    coupon.discountType === 'percentage'
      ? Math.round((subtotal * coupon.value) / 100)
      : coupon.value;
  if (coupon.maxDiscount && discount > coupon.maxDiscount) discount = coupon.maxDiscount;
  res.json({ coupon, discountAmount: Math.min(discount, subtotal) });
});

app.post('/api/coupons', (req, res) => {
  const body = req.body as Partial<Coupon>;
  if (!body.code || typeof body.value !== 'number') {
    res.status(400).json({ error: 'Coupon code and value are required.' });
    return;
  }
  const normalized = String(body.code).trim().toUpperCase();
  if (db.coupons.some((c) => c.code.toUpperCase() === normalized)) {
    res.status(409).json({ error: 'Coupon code already exists.' });
    return;
  }
  const newCoupon: Coupon = {
    id: `cpn-${crypto.randomUUID().slice(0, 6)}`,
    code: normalized,
    title: String(body.title || normalized).trim(),
    description: String(body.description || 'Store promotional offer').trim(),
    discountType: body.discountType === 'flat' ? 'flat' : 'percentage',
    value: Math.max(1, body.value),
    maxDiscount: body.maxDiscount ? Number(body.maxDiscount) : undefined,
    minOrderValue: Math.max(0, Number(body.minOrderValue || 0)),
    usageLimit: body.usageLimit ? Number(body.usageLimit) : 200,
    usedCount: 0,
    expiresAt: body.expiresAt || '2027-06-30',
    active: body.active !== false,
  };
  db.coupons.unshift(newCoupon);
  saveDb(db);
  broadcast('coupons_updated', db.coupons);
  res.status(201).json(newCoupon);
});

app.patch('/api/coupons/:id', (req, res) => {
  const idx = db.coupons.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  db.coupons[idx] = { ...db.coupons[idx], ...req.body, id: db.coupons[idx].id };
  saveDb(db);
  broadcast('coupons_updated', db.coupons);
  res.json(db.coupons[idx]);
});

app.delete('/api/coupons/:id', (req, res) => {
  const idx = db.coupons.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  db.coupons.splice(idx, 1);
  saveDb(db);
  broadcast('coupons_updated', db.coupons);
  res.json({ ok: true });
});

// Delivery Zones CRUD
app.get('/api/zones', (_req, res) => res.json(db.deliveryZones));

app.post('/api/zones', (req, res) => {
  const body = req.body as Partial<DeliveryZone>;
  if (!body.areaName || !body.pincode) {
    res.status(400).json({ error: 'Area name and pincode are required.' });
    return;
  }
  const zone: DeliveryZone = {
    id: `zn-${crypto.randomUUID().slice(0, 6)}`,
    areaName: String(body.areaName).trim(),
    pincode: String(body.pincode).trim(),
    deliveryFee: Math.max(0, Number(body.deliveryFee || 0)),
    minOrderValue: Math.max(0, Number(body.minOrderValue || 0)),
    etaMinutes: String(body.etaMinutes || '35–45 mins'),
    active: body.active !== false,
  };
  db.deliveryZones.push(zone);
  saveDb(db);
  broadcast('zones_updated', db.deliveryZones);
  res.status(201).json(zone);
});

app.patch('/api/zones/:id', (req, res) => {
  const idx = db.deliveryZones.findIndex((z) => z.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Delivery zone not found.' });
    return;
  }
  db.deliveryZones[idx] = { ...db.deliveryZones[idx], ...req.body, id: db.deliveryZones[idx].id };
  saveDb(db);
  broadcast('zones_updated', db.deliveryZones);
  res.json(db.deliveryZones[idx]);
});

app.delete('/api/zones/:id', (req, res) => {
  const idx = db.deliveryZones.findIndex((z) => z.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Delivery zone not found.' });
    return;
  }
  db.deliveryZones.splice(idx, 1);
  saveDb(db);
  broadcast('zones_updated', db.deliveryZones);
  res.json({ ok: true });
});

// Orders CRUD & Kitchen Partner workflow
app.get('/api/orders', (req, res) => {
  const phone = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '') : '';
  const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
  let list = db.orders;
  if (userId) {
    list = list.filter((o) => o.userId === userId);
  } else if (phone) {
    list = list.filter((o) => o.customerPhone.replace(/\D/g, '').endsWith(phone.slice(-10)));
  }
  res.json(list);
});

function createOrderRecord(body: Partial<Order>): Order {
  const isPickup = body.deliverySlot === 'Pickup';
  const zone =
    db.deliveryZones.find((z) => z.pincode === body.address?.pincode && z.active) ||
    db.deliveryZones[0];
  const verifiedItems = (body.items || []).map((item) => {
    const product = db.products.find((p) => p.id === item.productId);
    const matchedVariant = product?.variants.find((v) => v.label === item.variantLabel);
    const unitPrice = Math.max(1, Number(matchedVariant?.price ?? item.unitPrice));
    const quantity = Math.max(1, Math.min(50, Math.round(Number(item.quantity))));
    return {
      id: `oi-${crypto.randomUUID().slice(0, 6)}`,
      productId: item.productId,
      name: product?.name || item.name,
      variantLabel: item.variantLabel,
      unitPrice,
      quantity,
      lineTotal: unitPrice * quantity,
      image: product?.image || item.image,
      categorySlug: product?.categorySlug || item.categorySlug,
      giftWrap: Boolean(item.giftWrap),
      kitchenNote: item.kitchenNote ? String(item.kitchenNote).trim().slice(0, 140) : undefined,
      customizationSummary: item.customizationSummary,
    };
  });
  const subtotal = verifiedItems.reduce((sum, i) => sum + i.lineTotal, 0);
  const giftWrapFee = verifiedItems.reduce(
    (sum, i) => sum + (i.giftWrap ? GIFT_WRAP_PRICE * i.quantity : 0),
    0
  );
  let discountAmount = 0;
  let couponCode: string | undefined;
  if (body.couponCode) {
    const coupon = db.coupons.find(
      (c) => c.code.toUpperCase() === body.couponCode?.toUpperCase() && c.active
    );
    if (coupon && subtotal >= coupon.minOrderValue) {
      discountAmount =
        coupon.discountType === 'percentage'
          ? Math.round((subtotal * coupon.value) / 100)
          : coupon.value;
      if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
        discountAmount = coupon.maxDiscount;
      }
      discountAmount = Math.min(discountAmount, subtotal);
      couponCode = coupon.code;
      coupon.usedCount = (coupon.usedCount || 0) + 1;
    }
  }
  const maxLoyaltyRedeem = Math.floor(subtotal * 0.2);
  const loyaltyPointsRedeemed = Math.max(
    0,
    Math.min(maxLoyaltyRedeem, Math.round(Number(body.loyaltyPointsRedeemed || 0)))
  );
  const deliveryFee =
    isPickup || subtotal >= db.settings.freeDeliveryThreshold ? 0 : zone.deliveryFee;
  const taxable = Math.max(0, subtotal + giftWrapFee - discountAmount - loyaltyPointsRedeemed);
  const taxAmount = Math.round(taxable * db.settings.gstRate);
  const totalAmount = taxable + taxAmount + deliveryFee;
  const loyaltyPointsEarned = Math.max(10, Math.floor(totalAmount / 25));
  const nowIso = new Date().toISOString();
  const seq = db.orderSeq++;
  const isCod = (body.paymentMethod || 'UPI') === 'COD';

  return {
    id: `ord-${seq}`,
    orderNumber: `SK-${seq}`,
    userId: body.userId,
    customerName: String(body.customerName || body.address?.recipientName || 'Guest').trim(),
    customerPhone: String(body.customerPhone || '9848000000').trim(),
    items: verifiedItems,
    subtotal,
    giftWrapFee,
    discountAmount,
    loyaltyPointsRedeemed,
    loyaltyPointsEarned,
    couponCode,
    deliveryFee,
    taxAmount,
    totalAmount,
    deliverySlot:
      body.deliverySlot === 'Scheduled'
        ? 'Scheduled'
        : body.deliverySlot === 'Pickup'
        ? 'Pickup'
        : 'Express',
    scheduledTime: body.scheduledTime,
    paymentMethod: body.paymentMethod || 'UPI',
    paymentGateway: body.paymentGateway || (isCod ? 'cod' : 'razorpay'),
    gatewayOrderId: body.gatewayOrderId,
    gatewayPaymentId: body.gatewayPaymentId,
    upiApp: body.upiApp,
    paymentStatus: isCod ? 'Pending COD' : 'Paid',
    paymentLifecycle: body.paymentLifecycle || (isCod ? 'Pending COD' : 'Paid'),
    address: body.address!,
    instructions: body.instructions ? String(body.instructions).trim().slice(0, 240) : undefined,
    status: 'Order Placed',
    statusHistory: [
      {
        status: 'Order Placed',
        timestamp: nowIso,
        note: isPickup
          ? 'Store pickup order confirmed at Gandhi Park Rd counter'
          : 'Incoming order received at Gandhi Park Rd store',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

app.post('/api/orders', (req, res) => {
  const body = req.body as Partial<Order>;
  if (!body.items || body.items.length === 0 || !body.address || !body.customerPhone) {
    res.status(400).json({ error: 'Order items, address, and customer phone are required.' });
    return;
  }
  if (db.settings.storeStatus !== 'OPEN') {
    res.status(400).json({ error: 'Store is currently paused or closed for online orders.' });
    return;
  }
  const isPickup = body.deliverySlot === 'Pickup';
  if (!isPickup) {
    const zone = db.deliveryZones.find((z) => z.pincode === body.address?.pincode && z.active);
    if (!zone) {
      res.status(400).json({
        error: `We currently do not deliver to pincode ${body.address.pincode}.`,
      });
      return;
    }
    const subtotal = body.items.reduce((s, i) => s + Number(i.unitPrice) * Number(i.quantity), 0);
    if (subtotal < zone.minOrderValue) {
      res.status(400).json({
        error: `Minimum order value for ${zone.areaName} (${zone.pincode}) is ₹${zone.minOrderValue}.`,
      });
      return;
    }
    if ((body.paymentMethod || 'UPI') === 'COD' && subtotal > COD_MAX_ORDER_VALUE) {
      res.status(400).json({
        error: `Cash on Delivery is available up to ₹${COD_MAX_ORDER_VALUE}. Please pay online via UPI or Card.`,
      });
      return;
    }
  }
  const newOrder = createOrderRecord(body);
  db.orders.unshift(newOrder);
  const dSettings = getDeliverySettings();
  if (
    !isPickup &&
    dSettings.autoDispatchMode === 'auto_on_accept' &&
    dSettings.autoBookInstantOnPayment &&
    newOrder.paymentStatus === 'Paid' &&
    !isCustomOrScheduledOrder(newOrder)
  ) {
    dispatchOrder(newOrder, dSettings, { trigger: 'AUTO_ON_PAYMENT' })
      .then(() => {
        saveDb(db);
        broadcast('order_updated', newOrder);
      })
      .catch(() => {});
  }
  saveDb(db);
  broadcast('order_created', newOrder);
  res.status(201).json(newOrder);
});

// Payment Gateway Configuration (Non-secret capability flags only)
app.get('/api/payments/config', (_req, res) => {
  const secondaryGateway =
    process.env.SECONDARY_PAYMENT_GATEWAY === 'stripe' ? 'stripe' : 'cashfree';
  const rzpLive = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const secondaryLive =
    secondaryGateway === 'stripe'
      ? Boolean(process.env.STRIPE_SECRET_KEY)
      : Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY);

  res.json({
    razorpay: { enabled: true, mode: rzpLive ? 'live' : 'sandbox' },
    secondaryGateway,
    secondary: { enabled: true, mode: secondaryLive ? 'live' : 'sandbox' },
    cod: { enabled: true, maxOrderValue: COD_MAX_ORDER_VALUE },
  });
});

// Create payment session (server-authoritative totals)
app.post('/api/payments/create-session', (req, res) => {
  const body = req.body as Partial<Order> & { gateway?: 'razorpay' | 'cashfree' | 'stripe' };
  if (!body.items || body.items.length === 0 || !body.address || !body.customerPhone) {
    res.status(400).json({ error: 'Order items, address, and customer phone are required.' });
    return;
  }
  if (db.settings.storeStatus !== 'OPEN') {
    res.status(400).json({ error: 'Store is currently paused or closed for online orders.' });
    return;
  }
  const isPickup = body.deliverySlot === 'Pickup';
  const zone = db.deliveryZones.find((z) => z.pincode === body.address?.pincode && z.active);
  if (!isPickup && !zone) {
    res.status(400).json({ error: `Pincode ${body.address.pincode} is not currently serviceable.` });
    return;
  }

  // Compute authoritative total without incrementing orderSeq yet
  const subtotal = body.items.reduce((sum, item) => {
    const product = db.products.find((p) => p.id === item.productId);
    const matchedVariant = product?.variants.find((v) => v.label === item.variantLabel);
    const unitPrice = Math.max(1, Number(matchedVariant?.price ?? item.unitPrice));
    const quantity = Math.max(1, Math.min(50, Math.round(Number(item.quantity))));
    return sum + unitPrice * quantity;
  }, 0);
  const giftWrapFee = body.items.reduce(
    (sum, i) => sum + (i.giftWrap ? GIFT_WRAP_PRICE * Math.max(1, Number(i.quantity)) : 0),
    0
  );
  let discountAmount = 0;
  if (body.couponCode) {
    const coupon = db.coupons.find(
      (c) => c.code.toUpperCase() === body.couponCode?.toUpperCase() && c.active
    );
    if (coupon && subtotal >= coupon.minOrderValue) {
      discountAmount =
        coupon.discountType === 'percentage'
          ? Math.round((subtotal * coupon.value) / 100)
          : coupon.value;
      if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
        discountAmount = coupon.maxDiscount;
      }
      discountAmount = Math.min(discountAmount, subtotal);
    }
  }
  const loyaltyPointsRedeemed = Math.max(
    0,
    Math.min(Math.floor(subtotal * 0.2), Math.round(Number(body.loyaltyPointsRedeemed || 0)))
  );
  const deliveryFee =
    isPickup || subtotal >= db.settings.freeDeliveryThreshold ? 0 : zone?.deliveryFee ?? 30;
  const taxable = Math.max(0, subtotal + giftWrapFee - discountAmount - loyaltyPointsRedeemed);
  const taxAmount = Math.round(taxable * db.settings.gstRate);
  const totalAmount = taxable + taxAmount + deliveryFee;

  const gateway: 'razorpay' | 'cashfree' | 'stripe' =
    body.gateway === 'cashfree' || body.gateway === 'stripe' ? body.gateway : 'razorpay';
  const sessionId = `pay_sess_${crypto.randomBytes(10).toString('hex')}`;
  const gatewayOrderId =
    gateway === 'razorpay'
      ? `order_${crypto.randomBytes(7).toString('hex')}`
      : gateway === 'stripe'
      ? `pi_${crypto.randomBytes(8).toString('hex')}`
      : `cf_${crypto.randomBytes(7).toString('hex')}`;

  pendingPayments.set(sessionId, {
    sessionId,
    gateway,
    gatewayOrderId,
    amountPaise: totalAmount * 100,
    draftOrder: { ...body, paymentGateway: gateway, gatewayOrderId },
    createdAt: Date.now(),
    status: 'Initiated',
  });

  res.status(201).json({
    sessionId,
    gateway,
    gatewayOrderId,
    amount: totalAmount,
    amountPaise: totalAmount * 100,
    currency: 'INR',
    mode:
      gateway === 'razorpay' && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
        ? 'live'
        : 'sandbox',
    lifecycle: 'Initiated',
  });
});

// Verify payment & finalize order (supports HMAC signature verification for live Razorpay)
app.post('/api/payments/verify', async (req, res) => {
  const { sessionId, gatewayPaymentId, signature, simulateFailure } = req.body as {
    sessionId?: string;
    gatewayPaymentId?: string;
    signature?: string;
    simulateFailure?: boolean;
  };
  if (!sessionId) {
    res.status(400).json({ error: 'Payment session ID is required.' });
    return;
  }
  const session = pendingPayments.get(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Payment session expired or not found. Please retry checkout.' });
    return;
  }

  session.status = 'Verifying Webhook';

  if (simulateFailure) {
    session.status = 'Failed';
    res.status(402).json({
      error: 'Payment was declined by the bank. No money was deducted. Please retry.',
      lifecycle: 'Failed',
    });
    return;
  }

  const rzpSecret = process.env.RAZORPAY_KEY_SECRET;
  if (session.gateway === 'razorpay' && rzpSecret && signature && gatewayPaymentId) {
    const expected = crypto
      .createHmac('sha256', rzpSecret)
      .update(`${session.gatewayOrderId}|${gatewayPaymentId}`)
      .digest('hex');
    const valid =
      expected.length === signature.length &&
      crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
    if (!valid) {
      session.status = 'Failed';
      res.status(400).json({ error: 'Payment signature verification failed.', lifecycle: 'Failed' });
      return;
    }
  }

  const finalPaymentId = gatewayPaymentId || `pay_${crypto.randomBytes(7).toString('hex')}`;
  session.status = 'Paid';
  const newOrder = createOrderRecord({
    ...session.draftOrder,
    paymentGateway: session.gateway,
    gatewayOrderId: session.gatewayOrderId,
    gatewayPaymentId: finalPaymentId,
    paymentStatus: 'Paid',
    paymentLifecycle: 'Paid',
  });
  db.orders.unshift(newOrder);
  pendingPayments.delete(sessionId);
  const dSettings = getDeliverySettings();
  if (
    newOrder.deliverySlot !== 'Pickup' &&
    dSettings.autoDispatchMode === 'auto_on_accept' &&
    dSettings.autoBookInstantOnPayment &&
    !isCustomOrScheduledOrder(newOrder)
  ) {
    await dispatchOrder(newOrder, dSettings, { trigger: 'AUTO_ON_PAYMENT' });
  }
  saveDb(db);
  broadcast('order_created', newOrder);
  res.status(201).json({ order: newOrder, lifecycle: 'Paid' });
});

// Razorpay webhook endpoint (production HMAC-SHA256 verification)
app.post('/api/webhooks/razorpay', (req, res) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const sig = String(req.headers['x-razorpay-signature'] || '');
  if (!webhookSecret) {
    res.status(503).json({ error: 'Webhook secret not configured in environment.' });
    return;
  }
  const bodyString = JSON.stringify(req.body);
  const expected = crypto.createHmac('sha256', webhookSecret).update(bodyString).digest('hex');
  try {
    const ok =
      sig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(sig, 'hex'));
    if (!ok) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }
  } catch {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }
  const event = req.body?.event as string | undefined;
  const gatewayOrderId = req.body?.payload?.payment?.entity?.order_id as string | undefined;
  if (event === 'payment.captured' && gatewayOrderId) {
    const order = db.orders.find((o) => o.gatewayOrderId === gatewayOrderId);
    if (order) {
      order.paymentStatus = 'Paid';
      order.paymentLifecycle = 'Paid';
      order.updatedAt = new Date().toISOString();
      saveDb(db);
      broadcast('order_updated', order);
    }
  }
  res.json({ received: true });
});

// Simulate a realistic incoming order for testing audio alerts & modal
app.post('/api/admin/simulate-order', (_req, res) => {
  const sampleNames = [
    { name: 'Venkata Rao G.', phone: '9848332190', line1: 'D.No 8-22-4, Near Kambala Cheruvu Park', area: 'Kambala Cheruvu', pincode: '533102' },
    { name: 'Sravani Krishna', phone: '9490112388', line1: 'Flat 204, Sri Towers, Ava Road', area: 'Ava Road', pincode: '533106' },
    { name: 'Bhaskar Murthy', phone: '9949551100', line1: 'House 12, Prakasam Nagar Colony', area: 'Prakasam Nagar', pincode: '533103' },
  ];
  const cust = sampleNames[Math.floor(Math.random() * sampleNames.length)];
  const p1 = db.products[0];
  const p2 = db.products.find((p) => p.categorySlug === 'drinks-juice-bar') || db.products[1];
  const p3 = db.products.find((p) => p.categorySlug === 'special-cakes');
  const items = [
    {
      id: 'sim-1',
      productId: p1.id,
      name: p1.name,
      variantLabel: p1.variants[1]?.label || '500g',
      unitPrice: p1.variants[1]?.price || p1.price,
      quantity: 1,
      lineTotal: p1.variants[1]?.price || p1.price,
      image: p1.image,
      categorySlug: p1.categorySlug,
    },
    {
      id: 'sim-2',
      productId: p2.id,
      name: p2.name,
      variantLabel: p2.variants[0]?.label || 'Regular (300 ml)',
      unitPrice: p2.variants[0]?.price || p2.price,
      quantity: 2,
      lineTotal: (p2.variants[0]?.price || p2.price) * 2,
      image: p2.image,
      categorySlug: p2.categorySlug,
      customizationSummary: 'Less Ice · Less Sugar',
    },
  ];
  if (p3 && Math.random() > 0.5) {
    items.push({
      id: 'sim-3',
      productId: p3.id,
      name: p3.name,
      variantLabel: p3.variants[0]?.label || '500g Cake',
      unitPrice: p3.variants[0]?.price || p3.price,
      quantity: 1,
      lineTotal: p3.variants[0]?.price || p3.price,
      image: p3.image,
      categorySlug: p3.categorySlug,
      customizationSummary: 'Eggless · "Happy Anniversary!"',
    });
  }
  const order = createOrderRecord({
    customerName: cust.name,
    customerPhone: cust.phone,
    items,
    paymentMethod: Math.random() > 0.3 ? 'UPI' : 'COD',
    upiApp: 'PhonePe',
    deliverySlot: 'Express',
    instructions: 'Pack sweets in airtight gift box with spoon.',
    address: {
      id: `addr-${Date.now()}`,
      label: 'Home',
      recipientName: cust.name,
      phone: cust.phone,
      line1: cust.line1,
      area: cust.area,
      city: 'Rajamahendravaram',
      pincode: cust.pincode,
    },
  });
  db.orders.unshift(order);
  saveDb(db);
  broadcast('order_created', order);
  res.status(201).json(order);
});

const ALLOWED_STATUSES: OrderStatus[] = [
  'Order Placed',
  'Preparing Fresh',
  'Ready for Pickup',
  'Out for Delivery',
  'Delivered',
  'Rejected',
];

app.patch('/api/orders/:id/status', async (req, res) => {
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const status = req.body?.status as OrderStatus;
  if (!ALLOWED_STATUSES.includes(status)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }
  const nowIso = new Date().toISOString();
  order.status = status;
  order.updatedAt = nowIso;

  const dSettings = getDeliverySettings();

  if (status === 'Preparing Fresh') {
    const basePrep = typeof req.body?.prepMinutes === 'number' ? req.body.prepMinutes : 25;
    order.prepMinutes = basePrep;
    order.acceptedAt = nowIso;

    if (order.deliverySlot !== 'Pickup' && dSettings.autoDispatchMode === 'auto_on_accept') {
      const customOrSched = isCustomOrScheduledOrder(order);
      if (customOrSched && dSettings.holdCustomOrdersUntilReady) {
        order.dispatch = {
          status: 'Held Until Ready',
          attemptedProviders: order.dispatch?.attemptedProviders || [],
          customerDeliveryFee: order.deliveryFee,
          isCustomOrScheduled: true,
          holdReason:
            order.deliverySlot === 'Scheduled'
              ? `Scheduled order (${order.scheduledTime || 'slot'}) — rider auto-books when Ready or ${dSettings.scheduledLeadTimeMinutes} mins before slot.`
              : 'Custom cake / bulk gift box — holding rider booking until kitchen clicks Ready for Dispatch.',
          logs: [
            {
              id: `dl-${crypto.randomUUID().slice(0, 8)}`,
              timestamp: nowIso,
              provider: dSettings.providers.find((p) => p.enabled)?.id || 'shiprocket_quick',
              event: 'HELD_FOR_PREP',
              status: 'Held Until Ready',
              message:
                'Booking held until Ready for Dispatch so the courier does not wait at the counter.',
            },
            ...(order.dispatch?.logs || []),
          ],
        };
      } else if (!order.dispatch || order.dispatch.status === 'Unassigned') {
        await dispatchOrder(order, dSettings, { trigger: 'AUTO_ON_ACCEPT' });
        db.settings.deliveryDispatch = dSettings;
      }
    }
  }
  if (status === 'Ready for Pickup') {
    order.readyAt = nowIso;
    if (
      order.deliverySlot !== 'Pickup' &&
      dSettings.autoDispatchMode === 'auto_on_accept' &&
      (!order.dispatch ||
        order.dispatch.status === 'Unassigned' ||
        order.dispatch.status === 'Held Until Ready')
    ) {
      await dispatchOrder(order, dSettings, { trigger: 'AUTO_ON_READY' });
      db.settings.deliveryDispatch = dSettings;
    }
  }
  if (status === 'Rejected') {
    if (typeof req.body?.rejectReason === 'string') {
      order.rejectReason = req.body.rejectReason.trim();
    }
    await cancelOrderDispatch(order, dSettings, order.rejectReason || 'Order rejected by store');
  }
  if (typeof req.body?.assignedRiderId === 'string') {
    const rider = db.staff.find((s) => s.id === req.body.assignedRiderId);
    order.assignedRiderId = req.body.assignedRiderId;
    order.assignedRiderName = rider?.name || req.body.assignedRiderName || 'In-house Rider';
    if (status === 'Out for Delivery' && (!order.dispatch || !order.dispatch.provider || order.dispatch.status === 'Unassigned' || order.dispatch.status === 'Failed')) {
      await dispatchOrder(order, dSettings, {
        trigger: 'IN_HOUSE_DISPATCH',
        inHouseRider: rider
          ? { id: rider.id, name: rider.name, phone: rider.phone, vehicleNumber: rider.vehicleNumber }
          : { id: req.body.assignedRiderId, name: order.assignedRiderName || 'In-house Rider' },
      });
    }
  }

  if (order.dispatch?.urgentAlert) {
    broadcast('delivery_alert', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      message: order.dispatch.urgentAlertMessage || 'Rider dispatch failed — assign in-house rider!',
    });
  }

  const note =
    typeof req.body?.note === 'string'
      ? req.body.note.trim()
      : status === 'Preparing Fresh'
      ? `Accepted · Prep timer set to ${order.prepMinutes} mins`
      : status === 'Rejected'
      ? `Rejected: ${order.rejectReason || 'Store unavailable'}`
      : status === 'Out for Delivery' && order.assignedRiderName
      ? `Dispatched with ${order.assignedRiderName}`
      : undefined;

  order.statusHistory.push({ status, timestamp: nowIso, note });
  saveDb(db);
  broadcast('order_updated', order);
  res.json(order);
});

// Customer / Admin order cancellation with automatic 3PL rider cancel sync
app.post('/api/orders/:id/cancel', async (req, res) => {
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (order.status === 'Out for Delivery' || order.status === 'Delivered') {
    res.status(400).json({ error: 'Order has already been picked up and cannot be cancelled.' });
    return;
  }
  if (order.dispatch?.status === 'Picked Up' || order.dispatch?.status === 'Delivered') {
    res.status(400).json({ error: 'Rider has already picked up the parcel.' });
    return;
  }
  const reason = String(req.body?.reason || 'Cancelled before pickup').trim().slice(0, 160);
  const dSettings = getDeliverySettings();
  await cancelOrderDispatch(order, dSettings, reason);
  const nowIso = new Date().toISOString();
  order.status = 'Rejected';
  order.rejectReason = reason;
  order.updatedAt = nowIso;
  order.statusHistory.push({
    status: 'Rejected',
    timestamp: nowIso,
    note: `Cancelled before pickup: ${reason}${order.dispatch?.providerOrderId ? ' · Rider booking cancelled' : ''}`,
  });
  saveDb(db);
  broadcast('order_updated', order);
  res.json(order);
});

// ==================== HYPERLOCAL 3PL DELIVERY DISPATCH API ====================

// 1. Live Delivery Quote at Checkout (with strict 3-second timeout fallback)
app.post('/api/delivery/quote', async (req, res) => {
  const pincode = String(req.body?.pincode || '').replace(/\D/g, '').slice(0, 6);
  if (pincode.length !== 6) {
    res.status(400).json({ error: 'Please provide a valid 6-digit pin code.' });
    return;
  }
  const dSettings = getDeliverySettings();
  const quote = await getLiveDeliveryQuote(
    {
      pincode,
      area: typeof req.body?.area === 'string' ? req.body.area.slice(0, 80) : undefined,
      addressLine1:
        typeof req.body?.addressLine1 === 'string' ? req.body.addressLine1.slice(0, 160) : undefined,
      lat: typeof req.body?.lat === 'number' ? req.body.lat : undefined,
      lng: typeof req.body?.lng === 'number' ? req.body.lng : undefined,
      subtotal: typeof req.body?.subtotal === 'number' ? req.body.subtotal : undefined,
      hasBulkOrCake: Boolean(req.body?.hasBulkOrCake),
    },
    dSettings,
    3000
  );
  res.json(quote);
});

// 2. Admin Delivery Dispatch Settings
app.get(
  '/api/admin/delivery/settings',
  requireAdminRole(['owner', 'kitchen', 'rider']),
  (_req, res) => {
    res.json(enrichDeliverySettingsForClient(getDeliverySettings()));
  }
);

app.patch(
  '/api/admin/delivery/settings',
  requireAdminRole(['owner']),
  (req, res) => {
    const incoming = req.body as Partial<DeliveryDispatchSettings>;
    const current = getDeliverySettings();
    const merged = normalizeDeliverySettings({
      ...current,
      ...incoming,
      // Explicitly ignore client-supplied secrets/envKeys overrides
      providers: Array.isArray(incoming.providers)
        ? incoming.providers.map((p, idx) => {
            const existing = current.providers.find((e) => e.id === p.id);
            return existing
              ? {
                  ...existing,
                  enabled: Boolean(p.enabled),
                  priority: idx + 1,
                  mode: p.mode === 'live' ? 'live' : 'sandbox',
                  walletBalance: Number.isFinite(Number(p.walletBalance))
                    ? Math.max(0, Number(p.walletBalance))
                    : existing.walletBalance,
                  lowWalletThreshold: Number.isFinite(Number(p.lowWalletThreshold))
                    ? Math.max(0, Number(p.lowWalletThreshold))
                    : existing.lowWalletThreshold,
                }
              : p;
          })
        : current.providers,
    });
    db.settings.deliveryDispatch = merged;
    saveDb(db);
    broadcast('settings_updated', getClientSettings());
    res.json(enrichDeliverySettingsForClient(merged));
  }
);

// 3. Manual Book / Retry / Rebook Rider
app.post(
  '/api/admin/delivery/:orderId/book',
  requireAdminRole(['owner', 'kitchen', 'rider']),
  async (req, res) => {
    const order = db.orders.find((o) => o.id === req.params.orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const dSettings = getDeliverySettings();
    const preferredProviderId =
      typeof req.body?.providerId === 'string'
        ? (req.body.providerId as DeliveryProviderId)
        : undefined;
    const inHouseRiderId =
      typeof req.body?.inHouseRiderId === 'string' ? req.body.inHouseRiderId : undefined;
    const inHouseStaff = inHouseRiderId
      ? db.staff.find((s) => s.id === inHouseRiderId && s.role === 'rider')
      : undefined;

    await dispatchOrder(order, dSettings, {
      trigger: inHouseStaff
        ? 'MANUAL_IN_HOUSE_ASSIGN'
        : req.body?.retry
        ? 'MANUAL_REBOOK'
        : 'MANUAL_BOOK',
      preferredProviderId,
      inHouseRider: inHouseStaff
        ? {
            id: inHouseStaff.id,
            name: inHouseStaff.name,
            phone: inHouseStaff.phone,
            vehicleNumber: inHouseStaff.vehicleNumber,
          }
        : undefined,
    });
    db.settings.deliveryDispatch = dSettings;
    order.updatedAt = new Date().toISOString();
    saveDb(db);
    broadcast('order_updated', order);
    if (order.dispatch?.urgentAlert) {
      broadcast('delivery_alert', {
        orderId: order.id,
        orderNumber: order.orderNumber,
        message: order.dispatch.urgentAlertMessage,
      });
    }
    res.json(order);
  }
);

// 4. Cancel Active 3PL Rider Booking
app.post(
  '/api/admin/delivery/:orderId/cancel',
  requireAdminRole(['owner', 'kitchen']),
  async (req, res) => {
    const order = db.orders.find((o) => o.id === req.params.orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const reason = String(req.body?.reason || 'Cancelled from Partner Panel').trim().slice(0, 140);
    const dSettings = getDeliverySettings();
    await cancelOrderDispatch(order, dSettings, reason);
    order.updatedAt = new Date().toISOString();
    saveDb(db);
    broadcast('order_updated', order);
    res.json(order);
  }
);

// 5. No-Rider Failover Retry (manual trigger for testing or immediate escalation)
app.post(
  '/api/admin/delivery/:orderId/failover',
  requireAdminRole(['owner', 'kitchen']),
  async (req, res) => {
    const order = db.orders.find((o) => o.id === req.params.orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const dSettings = getDeliverySettings();
    const reason = String(
      req.body?.reason || `No rider accepted within ${dSettings.noRiderTimeoutMinutes} mins`
    ).trim();
    await failoverNextProvider(order, dSettings, reason);
    db.settings.deliveryDispatch = dSettings;
    order.updatedAt = new Date().toISOString();
    saveDb(db);
    broadcast('order_updated', order);
    if (order.dispatch?.urgentAlert) {
      broadcast('delivery_alert', {
        orderId: order.id,
        orderNumber: order.orderNumber,
        message: order.dispatch.urgentAlertMessage,
      });
    }
    res.json(order);
  }
);

// 6. Sandbox Webhook Status Stepper (for safe testing without live webhook secrets)
const ALLOWED_DISPATCH_STATUSES: DeliveryDispatchStatus[] = [
  'Searching Rider',
  'Rider Assigned',
  'Arrived at Store',
  'Picked Up',
  'Delivered',
  'Cancelled',
];

app.post(
  '/api/admin/delivery/:orderId/simulate-webhook',
  requireAdminRole(['owner', 'kitchen', 'rider']),
  (req, res) => {
    const order = db.orders.find((o) => o.id === req.params.orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const status = req.body?.status as DeliveryDispatchStatus;
    if (!ALLOWED_DISPATCH_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid delivery dispatch status.' });
      return;
    }
    const dSettings = getDeliverySettings();
    applyDispatchStatusEvent(order, dSettings, {
      status,
      provider: order.dispatch?.provider || 'shiprocket_quick',
      event: 'SANDBOX_WEBHOOK',
      message: `Webhook callback simulated: ${status}`,
      etaMinutes:
        status === 'Arrived at Store'
          ? 14
          : status === 'Picked Up'
          ? 11
          : status === 'Delivered'
          ? 0
          : order.dispatch?.etaMinutes,
    });
    saveDb(db);
    broadcast('order_updated', order);
    res.json(order);
  }
);

// 7. Public 3PL Delivery Provider Webhook (Fail-Closed HMAC-SHA256 verification)
app.post('/api/webhooks/delivery/:provider', (req, res) => {
  const providerId = req.params.provider as DeliveryProviderId;
  const adapter = getAdapter(providerId);
  if (!adapter || providerId === 'in_house') {
    res.status(404).json({ error: 'Unknown delivery provider.' });
    return;
  }
  const sig = String(
    req.headers['x-webhook-signature'] ||
      req.headers['x-shiprocket-signature'] ||
      req.headers['x-dv-signature'] ||
      req.headers['x-shadowfax-signature'] ||
      req.headers['x-porter-signature'] ||
      ''
  );
  const rawBody = JSON.stringify(req.body || {});
  const authCheck = verifyProviderWebhookSignature(providerId, rawBody, sig);
  if (!authCheck.ok) {
    res.status(authCheck.status).json({ error: authCheck.error });
    return;
  }
  const parsed = adapter.parseWebhook((req.body || {}) as Record<string, unknown>);
  if (!parsed) {
    res.status(400).json({ error: 'Unrecognized webhook event payload.' });
    return;
  }
  const order = db.orders.find(
    (o) =>
      (parsed.providerOrderId && o.dispatch?.providerOrderId === parsed.providerOrderId) ||
      (parsed.shipmentId && o.dispatch?.shipmentId === parsed.shipmentId)
  );
  if (!order) {
    res.status(404).json({ error: 'Matching dispatch order not found.' });
    return;
  }
  const dSettings = getDeliverySettings();
  applyDispatchStatusEvent(order, dSettings, {
    ...parsed,
    provider: providerId,
    event: `WEBHOOK_${providerId.toUpperCase()}`,
  });
  saveDb(db);
  broadcast('order_updated', order);
  res.json({ received: true, orderId: order.id, status: parsed.status });
});

// Admin Auth & RBAC
app.post('/api/admin/auth/login', (req, res) => {
  const identifier = String(req.body?.identifier || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const staff = db.staff.find(
    (s) =>
      s.active &&
      (s.email.toLowerCase() === identifier ||
        s.phone.replace(/\D/g, '').endsWith(identifier.replace(/\D/g, '').slice(-10)))
  );
  if (!staff || !verifyPassword(password, staff.passwordHash)) {
    res.status(401).json({ error: 'Invalid credentials. Check email/phone and password.' });
    return;
  }
  res.json({ staff: sanitizeStaff(staff), token: createAdminToken(staff) });
});

app.post('/api/admin/auth/request-otp', (req, res) => {
  const identifier = String(req.body?.identifier || '').trim().toLowerCase();
  const staff = db.staff.find(
    (s) =>
      s.active &&
      (s.email.toLowerCase() === identifier ||
        s.phone.replace(/\D/g, '').endsWith(identifier.replace(/\D/g, '').slice(-10)))
  );
  if (!staff) {
    res.status(404).json({ error: 'No active staff account found for this email or phone.' });
    return;
  }
  const code = String(Math.floor(1000 + Math.random() * 9000));
  adminOtps.set(identifier, { code, staffId: staff.id, expiresAt: Date.now() + 5 * 60 * 1000 });
  res.json({ ok: true, verificationHint: code, role: staff.role });
});

app.post('/api/admin/auth/verify-otp', (req, res) => {
  const identifier = String(req.body?.identifier || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  const record = adminOtps.get(identifier);
  if (!record || record.expiresAt < Date.now() || record.code !== code) {
    res.status(401).json({ error: 'Invalid or expired OTP code.' });
    return;
  }
  adminOtps.delete(identifier);
  const staff = db.staff.find((s) => s.id === record.staffId);
  if (!staff) {
    res.status(404).json({ error: 'Staff account unavailable.' });
    return;
  }
  res.json({ staff: sanitizeStaff(staff), token: createAdminToken(staff) });
});

// Staff & Roles CRUD
app.get('/api/admin/staff', (_req, res) => {
  res.json(db.staff.map(sanitizeStaff));
});

app.post('/api/admin/staff', (req, res) => {
  const body = req.body as Partial<StaffMember & { password?: string }>;
  if (!body.name || !body.email || !body.phone || !body.role) {
    res.status(400).json({ error: 'Name, email, phone, and role are required.' });
    return;
  }
  const newMember: StaffRecord = {
    id: `stf-${crypto.randomUUID().slice(0, 6)}`,
    name: String(body.name).trim(),
    email: String(body.email).trim().toLowerCase(),
    phone: String(body.phone).trim(),
    role: (['owner', 'kitchen', 'rider'].includes(body.role) ? body.role : 'kitchen') as AdminRole,
    active: true,
    vehicleNumber: body.vehicleNumber ? String(body.vehicleNumber).trim() : undefined,
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(body.password || 'kothapalli123'),
  };
  db.staff.push(newMember);
  saveDb(db);
  res.status(201).json(sanitizeStaff(newMember));
});

app.patch('/api/admin/staff/:id', (req, res) => {
  const member = db.staff.find((s) => s.id === req.params.id);
  if (!member) {
    res.status(404).json({ error: 'Staff member not found.' });
    return;
  }
  if (typeof req.body.active === 'boolean') member.active = req.body.active;
  if (typeof req.body.role === 'string' && ['owner', 'kitchen', 'rider'].includes(req.body.role)) {
    member.role = req.body.role as AdminRole;
  }
  if (typeof req.body.name === 'string') member.name = req.body.name.trim();
  if (typeof req.body.vehicleNumber === 'string') member.vehicleNumber = req.body.vehicleNumber.trim();
  saveDb(db);
  res.json(sanitizeStaff(member));
});

app.delete('/api/admin/staff/:id', (req, res) => {
  if (req.params.id === 'stf-owner') {
    res.status(400).json({ error: 'Primary owner account cannot be deleted.' });
    return;
  }
  db.staff = db.staff.filter((s) => s.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// Store Settings (Status, Pause, Rush Hour, Weekly Hours, Holidays)
app.get('/api/admin/settings', (_req, res) => res.json(getClientSettings()));

app.patch('/api/admin/settings', (req, res) => {
  const { deliveryDispatch: _ignore, ...rest } = req.body || {};
  db.settings = { ...db.settings, ...rest };
  saveDb(db);
  broadcast('settings_updated', getClientSettings());
  res.json(getClientSettings());
});

// Reviews & Ratings
// Public storefront reviews (omits customer phone numbers)
app.get('/api/reviews', (_req, res) => {
  res.json(
    db.reviews.map(({ customerPhone: _phone, ...pub }) => pub)
  );
});

app.get('/api/admin/reviews', (_req, res) => res.json(db.reviews));

app.post('/api/reviews', (req, res) => {
  const { orderId, orderNumber, customerName, customerPhone, rating, comment, category } = req.body as {
    orderId?: string;
    orderNumber?: string;
    customerName?: string;
    customerPhone?: string;
    rating?: number;
    comment?: string;
    category?: string;
  };
  const stars = Math.max(1, Math.min(5, Math.round(Number(rating || 5))));
  if (!orderNumber) {
    res.status(400).json({ error: 'Order number is required to submit a review.' });
    return;
  }
  const review: ReviewItem = {
    id: `rev-${crypto.randomUUID().slice(0, 6)}`,
    orderNumber: String(orderNumber).trim(),
    customerName: String(customerName || 'Valued Customer').trim().slice(0, 80),
    customerPhone: String(customerPhone || '').trim().slice(0, 20),
    rating: stars,
    comment: String(comment || 'Great taste and fresh delivery!').trim().slice(0, 400),
    category: String(category || 'Sweets').trim().slice(0, 40),
    createdAt: new Date().toISOString(),
  };
  db.reviews.unshift(review);
  if (orderId) {
    const ord = db.orders.find((o) => o.id === orderId);
    if (ord) {
      ord.customerRating = stars;
      broadcast('order_updated', ord);
    }
  }
  saveDb(db);
  res.status(201).json(review);
});

app.post('/api/admin/reviews/:id/reply', (req, res) => {
  const review = db.reviews.find((r) => r.id === req.params.id);
  if (!review) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }
  review.reply = String(req.body?.reply || '').trim();
  review.repliedAt = new Date().toISOString();
  saveDb(db);
  res.json(review);
});

// Customers & CRM aggregation
app.get('/api/admin/customers', (_req, res) => {
  const map = new Map<string, CustomerCRMRecord>();
  for (const u of db.users) {
    const key = u.phone.replace(/\D/g, '').slice(-10);
    map.set(key, {
      id: u.id,
      name: u.name,
      phone: u.phone,
      email: u.email,
      area: u.addresses[0]?.area || 'Rajamahendravaram',
      totalOrders: 0,
      lifetimeSpend: 0,
      lastOrderDate: u.createdAt,
      lastOrderItems: 'No orders yet',
    });
  }
  for (const order of db.orders) {
    if (order.status === 'Rejected') continue;
    const key = order.customerPhone.replace(/\D/g, '').slice(-10);
    const existing = map.get(key) || {
      id: `crm-${key}`,
      name: order.customerName,
      phone: order.customerPhone,
      area: order.address.area,
      totalOrders: 0,
      lifetimeSpend: 0,
      lastOrderDate: order.createdAt,
      lastOrderItems: order.items.map((i) => i.name).slice(0, 2).join(', '),
    };
    existing.totalOrders += 1;
    existing.lifetimeSpend += order.totalAmount;
    if (order.createdAt >= existing.lastOrderDate) {
      existing.lastOrderDate = order.createdAt;
      existing.lastOrderItems = order.items.map((i) => i.name).slice(0, 2).join(', ');
    }
    map.set(key, existing);
  }
  const list = Array.from(map.values()).sort((a, b) => b.lifetimeSpend - a.lifetimeSpend);
  res.json(list);
});

// Customer Phone/OTP Auth & Saved Addresses
app.post('/api/auth/request-otp', (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '').slice(-10);
  if (phone.length !== 10) {
    res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
    return;
  }
  const code = String(Math.floor(1000 + Math.random() * 9000));
  pendingOtps.set(phone, { code, expiresAt: Date.now() + 5 * 60 * 1000 });
  res.json({ ok: true, phone, verificationHint: code });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const phone = String(req.body?.phone || '').replace(/\D/g, '').slice(-10);
  const code = String(req.body?.code || '').trim();
  const name = String(req.body?.name || '').trim();
  const record = pendingOtps.get(phone);
  if (!record || record.expiresAt < Date.now() || record.code !== code) {
    res.status(401).json({ error: 'Invalid or expired OTP code. Please request a new code.' });
    return;
  }
  pendingOtps.delete(phone);
  let user = db.users.find((u) => u.phone.replace(/\D/g, '').slice(-10) === phone);
  if (!user) {
    user = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: name || 'Valued Customer',
      phone,
      addresses: [],
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    saveDb(db);
  } else if (name && user.name !== name) {
    user.name = name;
    saveDb(db);
  }
  res.json({ user });
});

app.get('/api/users/:id', (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json(user);
});

app.post('/api/users/:id/addresses', (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const addr = req.body;
  if (!addr?.line1 || !addr?.pincode) {
    res.status(400).json({ error: 'Address line and pincode are required.' });
    return;
  }
  user.addresses.unshift({
    id: `addr-${crypto.randomUUID().slice(0, 6)}`,
    label: addr.label || 'Home',
    recipientName: String(addr.recipientName || user.name).trim(),
    phone: String(addr.phone || user.phone).trim(),
    line1: String(addr.line1).trim(),
    landmark: addr.landmark ? String(addr.landmark).trim() : undefined,
    area: String(addr.area || 'Rajamahendravaram').trim(),
    city: 'Rajamahendravaram',
    pincode: String(addr.pincode).trim(),
  });
  saveDb(db);
  res.status(201).json(user);
});

app.delete('/api/users/:id/addresses/:addressId', (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  user.addresses = user.addresses.filter((a) => a.id !== req.params.addressId);
  saveDb(db);
  res.json(user);
});

// Extended Analytics for Recharts
app.get('/api/analytics', (_req, res) => {
  const validOrders = db.orders.filter((o) => o.status !== 'Rejected');
  const cancelledOrdersCount = db.orders.filter((o) => o.status === 'Rejected').length;
  const completedOrdersCount = db.orders.filter((o) => o.status === 'Delivered').length;
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayOrders = validOrders.filter((o) => o.createdAt.slice(0, 10) === todayStr);
  const totalRevenue = validOrders.reduce((s, o) => s + o.totalAmount, 0);
  const dailyRevenue = todayOrders.reduce((s, o) => s + o.totalAmount, 0);
  const yesterdayRevenue = Math.max(2450, Math.round(dailyRevenue * 0.86));
  const activeOrdersCount = db.orders.filter(
    (o) => o.status !== 'Delivered' && o.status !== 'Rejected'
  ).length;

  const groupMap = new Map<string, { revenue: number; orders: number }>();
  const productMap = new Map<string, { quantity: number; revenue: number }>();

  for (const order of validOrders) {
    const seenGroups = new Set<string>();
    for (const item of order.items) {
      const cat = db.categories.find((c) => c.slug === item.categorySlug);
      const group = cat?.group || 'Sweets';
      const entry = groupMap.get(group) || { revenue: 0, orders: 0 };
      entry.revenue += item.lineTotal;
      if (!seenGroups.has(group)) {
        entry.orders += 1;
        seenGroups.add(group);
      }
      groupMap.set(group, entry);

      const pEntry = productMap.get(item.name) || { quantity: 0, revenue: 0 };
      pEntry.quantity += item.quantity;
      pEntry.revenue += item.lineTotal;
      productMap.set(item.name, pEntry);
    }
  }

  const totalItemRevenue = Array.from(groupMap.values()).reduce((s, v) => s + v.revenue, 0) || 1;
  const categoryBreakdown = Array.from(groupMap.entries())
    .map(([group, val]) => ({
      group,
      revenue: val.revenue,
      orders: val.orders,
      percentage: Math.round((val.revenue / totalItemRevenue) * 100),
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const slots = [
    { hourLabel: '10 AM', orders: 6, revenue: 2840 },
    { hourLabel: '12 PM', orders: 9, revenue: 4320 },
    { hourLabel: '2 PM', orders: 5, revenue: 2150 },
    { hourLabel: '4 PM', orders: 14, revenue: 7260 },
    { hourLabel: '6 PM', orders: 21, revenue: 11840 },
    { hourLabel: '8 PM', orders: 13, revenue: 6910 },
  ];
  for (const order of validOrders) {
    const h = new Date(order.createdAt).getHours();
    const idx = h < 12 ? 0 : h < 14 ? 1 : h < 16 ? 2 : h < 18 ? 3 : h < 20 ? 4 : 5;
    slots[idx].orders += 1;
    slots[idx].revenue += order.totalAmount;
  }

  const trend7d = [
    { label: 'Mon', revenue: 14200, orders: 24 },
    { label: 'Tue', revenue: 15800, orders: 27 },
    { label: 'Wed', revenue: 13900, orders: 22 },
    { label: 'Thu', revenue: 17400, orders: 31 },
    { label: 'Fri', revenue: 22600, orders: 39 },
    { label: 'Sat', revenue: 28400, orders: 48 },
    { label: 'Today', revenue: Math.max(24900, dailyRevenue + 21600), orders: Math.max(38, todayOrders.length + 34) },
  ];
  const trend30d = [
    { label: 'Wk 1', revenue: 94500, orders: 162 },
    { label: 'Wk 2', revenue: 108200, orders: 185 },
    { label: 'Wk 3', revenue: 118900, orders: 204 },
    { label: 'Wk 4', revenue: 134600, orders: 229 },
  ];
  const trendFestival = [
    { label: 'D-4', revenue: 32000, orders: 46 },
    { label: 'D-3', revenue: 48500, orders: 68 },
    { label: 'D-2', revenue: 72400, orders: 95 },
    { label: 'Eve', revenue: 96800, orders: 128 },
    { label: 'Festival', revenue: 118200, orders: 154 },
  ];

  const topProducts = Array.from(productMap.entries())
    .map(([name, val]) => ({ name, ...val }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  const summary: AnalyticsSummary = {
    dailyRevenue,
    yesterdayRevenue,
    revenueDeltaPct: Math.round(((dailyRevenue - yesterdayRevenue) / Math.max(1, yesterdayRevenue)) * 100) || 14,
    totalRevenue,
    todayOrdersCount: todayOrders.length,
    ordersDeltaPct: 11,
    completedOrdersCount,
    cancelledOrdersCount,
    activeOrdersCount,
    averageOrderValue: validOrders.length ? Math.round(totalRevenue / validOrders.length) : 0,
    aovDeltaPct: 6,
    categoryBreakdown,
    peakHours: slots,
    trend7d,
    trend30d,
    trendFestival,
    topProducts,
    lowRatingAlerts: db.reviews.filter((r) => r.rating <= 3),
  };
  res.json(summary);
});

async function start() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`export class ErrorOverlay extends HTMLElement {}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('/') && !url.startsWith('.'))) return url;
  const [pathPart, hashPart] = url.split('#');
  const sep = pathPart.includes('?') ? '&' : '?';
  return pathPart + sep + queryToInject + (hashPart ? '#' + hashPart : '');
}
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
`);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Background No-Rider Timeout & Auto-Failover Watcher
  setInterval(async () => {
    const dSettings = getDeliverySettings();
    const timeoutMs = dSettings.noRiderTimeoutMinutes * 60 * 1000;
    const nowMs = Date.now();
    for (const order of db.orders) {
      if (
        order.status !== 'Delivered' &&
        order.status !== 'Rejected' &&
        order.dispatch?.status === 'Searching Rider' &&
        order.dispatch.searchStartedAt
      ) {
        const startedMs = new Date(order.dispatch.searchStartedAt).getTime();
        if (Number.isFinite(startedMs) && nowMs - startedMs >= timeoutMs) {
          try {
            await failoverNextProvider(
              order,
              dSettings,
              `Auto-timeout after ${dSettings.noRiderTimeoutMinutes} mins with no rider acceptance`
            );
            db.settings.deliveryDispatch = dSettings;
            order.updatedAt = new Date().toISOString();
            saveDb(db);
            broadcast('order_updated', order);
            if (order.dispatch?.urgentAlert) {
              broadcast('delivery_alert', {
                orderId: order.id,
                orderNumber: order.orderNumber,
                message: order.dispatch.urgentAlertMessage,
              });
            }
          } catch {
            // continue checking other orders
          }
        }
      }
    }
  }, 15000);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sri Kothapalli Sweets server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
