import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  Bike,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  History,
  LogOut,
  MapPin,
  Menu,
  Power,
  Settings,
  Shield,
  ShieldAlert,
  Star,
  Store,
  Tag,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AdminRole,
  AnalyticsSummary,
  Category,
  Coupon,
  CustomerCRMRecord,
  DeliveryDispatchStatus,
  DeliveryProviderId,
  DeliveryZone,
  Order,
  Product,
  ReviewItem,
  StaffMember,
  StoreSettings,
} from '../../types.ts';
import { alertAudio } from '../../utils/sound.ts';
import { AdminLogin } from './AdminLogin.tsx';
import { LiveOrdersBoard } from './LiveOrdersBoard.tsx';
import { MenuManager } from './MenuManager.tsx';
import { AnalyticsPanel } from './AnalyticsPanel.tsx';
import {
  CustomersCRMPanel,
  DeliveryZonesPanel,
  OffersCouponsPanel,
  OrderHistoryPanel,
  ReviewsPanel,
  SettingsHoursPanel,
  StaffRolesPanel,
} from './OperationsPanels.tsx';
import { NewOrderAlertModal } from './NewOrderAlertModal.tsx';
import { ThermalPrintModal } from './ThermalPrintModal.tsx';
import { DeliveryDispatchSettingsPanel } from './DeliveryDispatchSettingsPanel.tsx';

type AdminRoute =
  | 'live-orders'
  | 'analytics'
  | 'menu'
  | 'history'
  | 'crm'
  | 'offers'
  | 'zones'
  | 'delivery-settings'
  | 'reviews'
  | 'staff'
  | 'settings';

const STAFF_SESSION_KEY = 'sk_partner_staff_session';

interface NavDef {
  id: AdminRoute;
  label: string;
  icon: React.ReactNode;
  roles: AdminRole[];
}

const NAV_ITEMS: NavDef[] = [
  { id: 'live-orders', label: 'Live Orders', icon: <BellRing className="h-4.5 w-4.5" />, roles: ['owner', 'kitchen', 'rider'] },
  { id: 'analytics', label: 'Dashboard & Analytics', icon: <BarChart3 className="h-4.5 w-4.5" />, roles: ['owner'] },
  { id: 'menu', label: 'Menu & Inventory', icon: <UtensilsCrossed className="h-4.5 w-4.5" />, roles: ['owner', 'kitchen'] },
  { id: 'history', label: 'Order History', icon: <History className="h-4.5 w-4.5" />, roles: ['owner', 'kitchen'] },
  { id: 'crm', label: 'Customers & CRM', icon: <Users className="h-4.5 w-4.5" />, roles: ['owner'] },
  { id: 'offers', label: 'Offers & Coupons', icon: <Tag className="h-4.5 w-4.5" />, roles: ['owner'] },
  { id: 'zones', label: 'Delivery & Zones', icon: <MapPin className="h-4.5 w-4.5" />, roles: ['owner'] },
  { id: 'delivery-settings', label: 'Auto-Dispatch & 3PL', icon: <Bike className="h-4.5 w-4.5" />, roles: ['owner'] },
  { id: 'reviews', label: 'Reviews & Ratings', icon: <Star className="h-4.5 w-4.5" />, roles: ['owner'] },
  { id: 'staff', label: 'Staff & Roles', icon: <Shield className="h-4.5 w-4.5" />, roles: ['owner'] },
  { id: 'settings', label: 'Settings & Store Hours', icon: <Settings className="h-4.5 w-4.5" />, roles: ['owner'] },
];

const FALLBACK_SETTINGS: StoreSettings = {
  storeStatus: 'OPEN',
  pausedUntil: null,
  rushHourMode: false,
  rushExtraMinutes: 15,
  freeDeliveryThreshold: 499,
  gstRate: 0.05,
  gstNumber: '37AABCS1429B1Z5',
  fssaiNumber: '10124006000412',
  acceptTimeoutSeconds: 180,
  weeklyHours: [],
  holidays: [],
};

export const AdminPartnerApp: React.FC<{ onBackToStore: () => void }> = ({
  onBackToStore,
}) => {
  const [staff, setStaff] = useState<StaffMember | null>(null);
  const [adminToken, setAdminToken] = useState<string>('');

  const [route, setRoute] = useState<AdminRoute>(() =>
    window.location.pathname.includes('/settings/delivery')
      ? 'delivery-settings'
      : 'live-orders'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [notifications, setNotifications] = useState<
    { id: string; text: string; time: string; read: boolean }[]
  >([]);
  const [urgentDispatchAlert, setUrgentDispatchAlert] = useState<{
    orderId: string;
    orderNumber: string;
    message: string;
  } | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [customers, setCustomers] = useState<CustomerCRMRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [settings, setSettings] = useState<StoreSettings>(FALLBACK_SETTINGS);

  const [incomingAlertOrder, setIncomingAlertOrder] = useState<Order | null>(null);
  const [printState, setPrintState] = useState<{ order: Order | null; mode: 'kot' | 'bill' }>({
    order: null,
    mode: 'kot',
  });

  // Switch manifest to standalone tablet partner manifest while inside /admin
  useEffect(() => {
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prevHref = manifestLink?.getAttribute('href');
    if (manifestLink) {
      manifestLink.setAttribute('href', '/admin-manifest.webmanifest');
    }
    return () => {
      if (manifestLink && prevHref) {
        manifestLink.setAttribute('href', prevHref);
      }
      alertAudio.stopLoop();
    };
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [bootRes, ordRes, staffRes, revRes, crmRes, anRes] = await Promise.all([
        fetch('/api/bootstrap'),
        fetch('/api/orders'),
        fetch('/api/admin/staff'),
        fetch('/api/admin/reviews'),
        fetch('/api/admin/customers'),
        fetch('/api/analytics'),
      ]);
      if (bootRes.ok) {
        const b = await bootRes.json();
        setCategories(b.categories);
        setProducts(b.products);
        setCoupons(b.coupons);
        setZones(b.deliveryZones);
        if (b.settings) setSettings(b.settings);
      }
      if (ordRes.ok) setOrders(await ordRes.json());
      if (staffRes.ok) setStaffList(await staffRes.json());
      if (revRes.ok) setReviews(await revRes.json());
      if (crmRes.ok) setCustomers(await crmRes.json());
      if (anRes.ok) setAnalytics(await anRes.json());
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time SSE listener with looping audio chime + browser notification + modal alert
  useEffect(() => {
    if (!staff) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/events');
      es.addEventListener('order_created', (e) => {
        const created = JSON.parse((e as MessageEvent).data) as Order;
        setOrders((prev) =>
          prev.some((o) => o.id === created.id) ? prev : [created, ...prev]
        );
        setNotifications((prev) => [
          {
            id: `ntf-${Date.now()}`,
            text: `New Order ${created.orderNumber} · ${created.customerName} (₹${created.totalAmount})`,
            time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
            read: false,
          },
          ...prev.slice(0, 15),
        ]);
        if (staff.role !== 'rider') {
          setIncomingAlertOrder(created);
          alertAudio.startLoop();
          alertAudio.sendBrowserNotification(
            `New Order ${created.orderNumber}`,
            `${created.customerName} — ₹${created.totalAmount}`
          );
        }
        fetch('/api/analytics')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => d && setAnalytics(d))
          .catch(() => {});
      });
      es.addEventListener('order_updated', (e) => {
        const updated = JSON.parse((e as MessageEvent).data) as Order;
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        setIncomingAlertOrder((curr) =>
          curr && curr.id === updated.id && updated.status !== 'Order Placed'
            ? null
            : curr
        );
        if (updated.status !== 'Order Placed') {
          alertAudio.stopLoop();
        }
      });
      es.addEventListener('settings_updated', (e) => {
        setSettings(JSON.parse((e as MessageEvent).data) as StoreSettings);
      });
      es.addEventListener('delivery_alert', (e) => {
        const alert = JSON.parse((e as MessageEvent).data) as {
          orderId: string;
          orderNumber: string;
          message: string;
        };
        setUrgentDispatchAlert(alert);
        alertAudio.startLoop();
        setNotifications((prev) => [
          {
            id: `dlv-${Date.now()}`,
            text: `URGENT DISPATCH (${alert.orderNumber}): ${alert.message}`,
            time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
            read: false,
          },
          ...prev.slice(0, 15),
        ]);
      });
      es.addEventListener('catalog_updated', () => {
        loadAll();
      });
    } catch {
      // ignore SSE unsupported
    }
    return () => es?.close();
  }, [staff, loadAll]);

  useEffect(() => {
    alertAudio.setMuted(muted);
  }, [muted]);

  const navigateAdmin = (next: AdminRoute) => {
    setRoute(next);
    if (next === 'delivery-settings') {
      window.history.pushState({}, '', '/admin/settings/delivery');
    } else {
      window.history.pushState({}, '', '/admin');
    }
  };

  const handleLogin = (member: StaffMember, token: string) => {
    setStaff(member);
    setAdminToken(token);
    localStorage.removeItem(STAFF_SESSION_KEY);
    if (window.location.pathname.includes('/settings/delivery') && member.role === 'owner') {
      setRoute('delivery-settings');
    } else {
      window.history.pushState({}, '', '/admin');
      setRoute('live-orders');
    }
  };

  const handleLogout = () => {
    alertAudio.stopLoop();
    setStaff(null);
    setAdminToken('');
    localStorage.removeItem(STAFF_SESSION_KEY);
    window.history.pushState({}, '', '/admin/login');
  };

  const saveSettings = async (patch: Partial<StoreSettings>) => {
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) setSettings(await res.json());
  };

  const handleAcceptOrder = async (orderId: string, prepMinutes: number) => {
    alertAudio.stopLoop();
    setIncomingAlertOrder((curr) => (curr?.id === orderId ? null : curr));
    await fetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Preparing Fresh', prepMinutes }),
    });
    await loadAll();
  };

  const handleRejectOrder = async (orderId: string, reason: string) => {
    alertAudio.stopLoop();
    setIncomingAlertOrder((curr) => (curr?.id === orderId ? null : curr));
    await fetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Rejected', rejectReason: reason }),
    });
    await loadAll();
  };

  const handleStatusChange = async (
    orderId: string,
    status: Order['status'],
    extra?: { assignedRiderId?: string }
  ) => {
    await fetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, ...extra }),
    });
    await loadAll();
  };

  const handleBookRider = async (
    orderId: string,
    opts?: { providerId?: DeliveryProviderId; inHouseRiderId?: string; retry?: boolean }
  ) => {
    await fetch(`/api/admin/delivery/${orderId}/book`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(opts || {}),
    });
    if (urgentDispatchAlert?.orderId === orderId) {
      setUrgentDispatchAlert(null);
      alertAudio.stopLoop();
    }
    await loadAll();
  };

  const handleCancelRider = async (orderId: string) => {
    await fetch(`/api/admin/delivery/${orderId}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ reason: 'Cancelled from Partner Panel Dispatch Tab' }),
    });
    await loadAll();
  };

  const handleFailoverRider = async (orderId: string) => {
    await fetch(`/api/admin/delivery/${orderId}/failover`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({}),
    });
    await loadAll();
  };

  const handleSimulateWebhook = async (
    orderId: string,
    status: DeliveryDispatchStatus
  ) => {
    await fetch(`/api/admin/delivery/${orderId}/simulate-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status }),
    });
    await loadAll();
  };

  const handleSimulateOrder = async () => {
    await fetch('/api/admin/simulate-order', { method: 'POST' });
  };

  const visibleNav = useMemo(
    () => (staff ? NAV_ITEMS.filter((n) => n.roles.includes(staff.role)) : []),
    [staff]
  );

  const riders = useMemo(
    () => staffList.filter((s) => s.role === 'rider' && s.active),
    [staffList]
  );

  const liveBadgeCount = orders.filter(
    (o) =>
      o.status === 'Order Placed' ||
      o.status === 'Preparing Fresh' ||
      o.status === 'Ready for Pickup'
  ).length;
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  if (!staff) {
    return (
      <AdminLogin
        onSuccess={handleLogin}
        onBackToStore={() => {
          onBackToStore();
        }}
      />
    );
  }

  const effectiveRoute = visibleNav.some((n) => n.id === route)
    ? route
    : 'live-orders';

  const statusColor =
    settings.storeStatus === 'OPEN'
      ? 'bg-[#10B981] text-white'
      : 'bg-[#EF4444] text-white';

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Desktop Deep Slate Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-[#0F172A] text-slate-300 transition-all duration-200 border-r border-slate-800 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800">
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="font-bold text-white text-sm truncate">Sri Kothapalli</p>
              <p className="text-[11px] text-[#FBBF24] truncate">Partner Console</p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label="Toggle sidebar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {visibleNav.map((item) => {
            const active = effectiveRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateAdmin(item.id)}
                title={item.label}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D97706] text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                {!sidebarCollapsed && (
                  <>
                    <span className="flex-1 truncate text-left">{item.label}</span>
                    {item.id === 'live-orders' && liveBadgeCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          active ? 'bg-white text-[#D97706]' : 'bg-[#EF4444] text-white'
                        }`}
                      >
                        {liveBadgeCount}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3 space-y-1.5">
          <button
            type="button"
            onClick={onBackToStore}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <Store className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">View Storefront</span>}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="absolute inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-[#0F172A] text-slate-200 p-3">
            <div className="flex items-center justify-between px-2 pb-3 border-b border-slate-800">
              <span className="font-bold text-white text-sm">SK Partner Console</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 py-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigateAdmin(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold ${
                    effectiveRoute === item.id
                      ? 'bg-[#D97706] text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {item.icon}
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.id === 'live-orders' && liveBadgeCount > 0 && (
                    <span className="rounded-full bg-[#EF4444] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {liveBadgeCount}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold text-red-300 border-t border-slate-800"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </aside>
        </div>
      )}

      {/* Main workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Persistent Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Live Store Status Toggle */}
            <div className="relative">
              <button
                type="button"
                onClick={() => staff.role === 'owner' && setStatusMenuOpen((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${statusColor}`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>
                  {settings.storeStatus === 'OPEN'
                    ? 'ACCEPTING ORDERS'
                    : settings.storeStatus === 'PAUSED'
                    ? 'PAUSED'
                    : 'CLOSED'}
                </span>
              </button>

              {statusMenuOpen && (
                <div className="absolute left-0 top-full mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-40">
                  <button
                    type="button"
                    onClick={() => {
                      saveSettings({ storeStatus: 'OPEN', pausedUntil: null });
                      setStatusMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  >
                    Accepting Orders (Live)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const until = new Date(Date.now() + 30 * 60000).toISOString();
                      saveSettings({ storeStatus: 'PAUSED', pausedUntil: until });
                      setStatusMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                    Pause for 30 mins
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const until = new Date(Date.now() + 60 * 60000).toISOString();
                      saveSettings({ storeStatus: 'PAUSED', pausedUntil: until });
                      setStatusMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                    Pause for 1 hour
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveSettings({ storeStatus: 'CLOSED', pausedUntil: null });
                      setStatusMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    Close Store for Today
                  </button>
                </div>
              )}
            </div>

            {/* Rush Hour Mode Toggle */}
            {staff.role !== 'rider' && (
              <button
                type="button"
                onClick={() =>
                  saveSettings({ rushHourMode: !settings.rushHourMode })
                }
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  settings.rushHourMode
                    ? 'border-[#D97706] bg-amber-50 text-[#B45309]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Rush Hour {settings.rushHourMode ? '(+15m ON)' : 'Off'}</span>
              </button>
            )}
          </div>

          {/* Right tools */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                if (!next) alertAudio.playChimeOnce();
              }}
              aria-label={muted ? 'Unmute order alerts' : 'Mute order alerts'}
              title={muted ? 'Unmute chimes (click to test)' : 'Mute chimes'}
              className={`rounded-lg border p-2 cursor-pointer ${
                muted
                  ? 'border-red-200 bg-red-50 text-red-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                }}
                aria-label="Notifications"
                className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadNotifs}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl z-40">
                  <p className="text-xs font-bold text-slate-900 mb-2">Recent Alerts</p>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500">No new alerts yet.</p>
                  ) : (
                    <ul className="space-y-2 max-h-56 overflow-y-auto">
                      {notifications.map((n) => (
                        <li
                          key={n.id}
                          className="rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-700"
                        >
                          <p className="font-medium text-slate-900">{n.text}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{n.time}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F172A] text-xs font-bold text-white uppercase">
                {staff.name.slice(0, 2)}
              </div>
              <div className="hidden lg:block leading-tight">
                <p className="text-xs font-bold text-slate-900">{staff.name}</p>
                <p className="text-[10px] font-medium uppercase text-slate-500">
                  {staff.role}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Active route content */}
        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden space-y-5">
          {/* Urgent Red Alert Banner when all external 3PL providers fail */}
          {urgentDispatchAlert && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#EF4444] bg-red-600 px-4 py-3 text-white shadow-lg animate-pulse">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-5 w-5 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide">
                    Urgent Dispatch Alert · Order {urgentDispatchAlert.orderNumber}
                  </p>
                  <p className="text-xs text-red-50">{urgentDispatchAlert.message}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleBookRider(urgentDispatchAlert.orderId, {
                      providerId: 'in_house',
                      inHouseRiderId: riders[0]?.id,
                    })
                  }
                  className="rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  Assign In-House Rider
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUrgentDispatchAlert(null);
                    alertAudio.stopLoop();
                  }}
                  className="rounded-lg border border-white/40 px-2.5 py-2 text-xs font-semibold hover:bg-red-700 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {effectiveRoute === 'live-orders' && (
            <LiveOrdersBoard
              orders={orders}
              riders={riders}
              settings={settings}
              role={staff.role}
              onAccept={handleAcceptOrder}
              onReject={handleRejectOrder}
              onStatusChange={handleStatusChange}
              onBookRider={handleBookRider}
              onCancelRider={handleCancelRider}
              onFailoverRider={handleFailoverRider}
              onSimulateWebhook={handleSimulateWebhook}
              onPrint={(order, mode) => setPrintState({ order, mode })}
              onSimulateOrder={handleSimulateOrder}
            />
          )}

          {effectiveRoute === 'analytics' && staff.role === 'owner' && (
            <AnalyticsPanel analytics={analytics} />
          )}

          {effectiveRoute === 'menu' && (staff.role === 'owner' || staff.role === 'kitchen') && (
            <MenuManager
              categories={categories}
              products={products}
              role={staff.role}
              onRefresh={loadAll}
            />
          )}

          {effectiveRoute === 'history' && (staff.role === 'owner' || staff.role === 'kitchen') && (
            <OrderHistoryPanel
              orders={orders}
              role={staff.role}
              onPrint={(order, mode) => setPrintState({ order, mode })}
            />
          )}

          {effectiveRoute === 'crm' && staff.role === 'owner' && (
            <CustomersCRMPanel customers={customers} />
          )}

          {effectiveRoute === 'offers' && staff.role === 'owner' && (
            <OffersCouponsPanel coupons={coupons} onRefresh={loadAll} />
          )}

          {effectiveRoute === 'zones' && staff.role === 'owner' && (
            <DeliveryZonesPanel
              zones={zones}
              settings={settings}
              onSaveSettings={saveSettings}
              onRefresh={loadAll}
            />
          )}

          {effectiveRoute === 'delivery-settings' &&
            staff.role === 'owner' &&
            settings.deliveryDispatch && (
              <DeliveryDispatchSettingsPanel
                settings={settings.deliveryDispatch}
                adminToken={adminToken}
                onUpdated={(next) =>
                  setSettings((prev) => ({ ...prev, deliveryDispatch: next }))
                }
              />
            )}

          {effectiveRoute === 'reviews' && staff.role === 'owner' && (
            <ReviewsPanel reviews={reviews} onRefresh={loadAll} />
          )}

          {effectiveRoute === 'staff' && staff.role === 'owner' && (
            <StaffRolesPanel staff={staffList} onRefresh={loadAll} />
          )}

          {effectiveRoute === 'settings' && staff.role === 'owner' && (
            <SettingsHoursPanel settings={settings} onSave={saveSettings} />
          )}
        </main>
      </div>

      {/* Urgent flashing incoming order alert modal */}
      <NewOrderAlertModal
        order={incomingAlertOrder}
        rushHourMode={settings.rushHourMode}
        rushExtraMinutes={settings.rushExtraMinutes}
        onAccept={handleAcceptOrder}
        onReject={handleRejectOrder}
        onMute={() => {
          alertAudio.stopLoop();
          setMuted(true);
        }}
      />

      {/* 80mm thermal bill / KOT preview & print modal */}
      <ThermalPrintModal
        order={printState.order}
        mode={printState.mode}
        settings={settings}
        onClose={() => setPrintState({ order: null, mode: 'kot' })}
      />
    </div>
  );
};
