import React, { useEffect } from 'react';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxHeightClass?: string;
  desktopMaxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  showCloseButton?: boolean;
  /** Optional custom desktop alignment: centered modal (default) or right drawer */
  desktopVariant?: 'modal' | 'drawer';
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxHeightClass = 'max-h-[88vh]',
  desktopMaxWidthClass = 'md:max-w-lg',
  children,
  footer,
  showCloseButton = true,
  desktopVariant = 'modal',
}) => {
  const dragControls = useDragControls();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const isDrawer = desktopVariant === 'drawer';

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-50 flex items-end ${
            isDrawer ? 'md:items-stretch md:justify-end' : 'md:items-center md:justify-center md:p-4'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Sheet dialog'}
        >
          {/* Blurred backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#1D120B]/55 backdrop-blur-[3px]"
          />

          {/* Mobile: draggable slide-up sheet; Desktop: modal or right drawer */}
          <motion.div
            initial={isDrawer ? { y: '100%', x: 0 } : { y: '100%', opacity: 0.9 }}
            animate={{ y: 0, x: 0, opacity: 1 }}
            exit={isDrawer ? { y: '100%' } : { y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 32, stiffness: 360 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) {
                onClose();
              }
            }}
            className={`relative z-10 flex w-full flex-col overflow-hidden bg-[#FFFBF5] shadow-2xl border-t md:border border-[#291B12]/10 ${
              isDrawer
                ? `rounded-t-3xl ${maxHeightClass} md:h-full md:max-h-full md:w-full md:max-w-md md:rounded-none md:border-l md:border-t-0`
                : `rounded-t-3xl ${maxHeightClass} ${desktopMaxWidthClass} md:rounded-2xl`
            }`}
          >
            {/* Mobile drag handle (only draggable zone so inner scrolling never fights dismiss) */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="md:hidden flex shrink-0 touch-none flex-col items-center pt-2.5 pb-1.5 bg-white cursor-grab active:cursor-grabbing select-none"
            >
              <div className="h-1.5 w-11 rounded-full bg-[#291B12]/20" />
            </div>

            {(title || showCloseButton) && (
              <div
                onPointerDown={(e) => {
                  if (window.innerWidth < 768) dragControls.start(e);
                }}
                className="flex shrink-0 items-center justify-between gap-3 border-b border-[#291B12]/10 bg-white px-5 py-3.5 md:py-4 select-none touch-none md:touch-auto"
              >
                <div className="min-w-0">
                  {title && (
                    <h2 className="font-display text-lg sm:text-xl font-semibold text-[#291B12] truncate">
                      {title}
                    </h2>
                  )}
                  {subtitle && (
                    <p className="text-xs text-[#6B5344] truncate">{subtitle}</p>
                  )}
                </div>
                {showCloseButton && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#291B12] hover:bg-[#F7EFE2] active:scale-95 transition-transform cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>

            {footer && (
              <div className="shrink-0 border-t border-[#291B12]/10 bg-white px-4 py-3.5 md:px-5 md:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
