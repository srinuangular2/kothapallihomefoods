import React from 'react';
import {
  Grid3X3,
  Home,
  Package,
  ShoppingBag,
} from 'lucide-react';
import { useStore, type AppView } from '../store/useStore.ts';
import { triggerHaptic } from '../utils/haptics.ts';

export const BottomNav: React.FC = () => {
  const { activeView, setActiveView, cart, setCartOpen } = useStore();
  const itemCount = cart.reduce((s, i) => s + i.quantity, 0);

  const tabs: {
    id: AppView | 'cart';
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'home', label: 'Home', icon: <Home className="h-5 w-5" /> },
    { id: 'menu', label: 'Menu', icon: <Grid3X3 className="h-5 w-5" /> },
    { id: 'orders', label: 'Orders', icon: <Package className="h-5 w-5" /> },
    { id: 'cart', label: 'Cart', icon: <ShoppingBag className="h-5 w-5" /> },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-[#291B12]/10 bg-white/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(41,27,18,0.06)] md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4 h-[60px] items-center px-2">
        {tabs.map((tab) => {
          const isActive = tab.id !== 'cart' && activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                triggerHaptic(10);
                if (tab.id === 'cart') {
                  setCartOpen(true);
                } else {
                  setActiveView(tab.id);
                }
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[44px] active:scale-95 transition-transform duration-100 select-none cursor-pointer ${
                isActive ? 'text-[#B45309]' : 'text-[#6B5344]'
              }`}
            >
              <span
                className={`relative flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150 ${
                  isActive ? 'bg-[#FEF3C7]' : ''
                }`}
              >
                {tab.icon}
                {tab.id === 'cart' && itemCount > 0 && (
                  <span className="absolute -top-1 right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#BE185D] px-1 text-[10px] font-bold text-white tabular-nums shadow-sm">
                    {itemCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] whitespace-nowrap leading-none ${
                  isActive ? 'font-bold text-[#92400E]' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
