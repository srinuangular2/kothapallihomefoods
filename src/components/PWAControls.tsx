import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import { BottomSheet } from './BottomSheet.tsx';

export const PWAInstallButton: React.FC<{ variant?: 'inline' | 'banner' }> = ({
  variant = 'inline',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'banner'
            ? 'inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#291B12] px-4 py-2 text-xs font-semibold text-[#FFFBF5] hover:bg-[#3B281B] active:scale-95 transition-transform whitespace-nowrap shrink-0 cursor-pointer select-none'
            : 'inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#291B12]/20 bg-[#FFFBF5] px-3 py-2 text-xs font-semibold text-[#291B12] hover:bg-[#F7EFE2] active:scale-95 transition-transform whitespace-nowrap shrink-0 cursor-pointer select-none'
        }
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#291B12]/20 bg-[#FFFBF5] px-3 py-2 text-xs font-semibold text-[#291B12] hover:bg-[#F7EFE2] active:scale-95 transition-transform whitespace-nowrap shrink-0 cursor-pointer select-none"
        >
          <Download className="h-3.5 w-3.5" />
          Install App
        </button>

        <BottomSheet
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install on iPhone or iPad"
          subtitle="Add Sri Kothapalli Sweets to your Home Screen"
          desktopMaxWidthClass="md:max-w-sm"
        >
          <div className="p-5">
            <p className="text-sm leading-relaxed text-[#6B5344]">
              1. Tap the <strong className="text-[#291B12]">Share</strong> icon in Safari.
              <br />
              2. Scroll down and select{' '}
              <strong className="text-[#291B12]">Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#D97706] py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] active:scale-95 transition-transform cursor-pointer"
            >
              Got it
            </button>
          </div>
        </BottomSheet>
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-16 left-1/2 z-[60] -translate-x-1/2 inline-flex items-center gap-2 rounded-lg bg-[#291B12] px-4 py-2 text-xs font-medium text-[#FFFBF5] shadow-lg">
      <WifiOff className="h-3.5 w-3.5 text-[#FBBF24]" />
      <span>Offline mode — showing cached menu</span>
    </div>
  );
};
