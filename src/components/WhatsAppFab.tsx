import React from 'react';
import { MessageCircle } from 'lucide-react';
import { buildWhatsAppUrl } from '../lib/format.ts';

export const WhatsAppFab: React.FC<{
  whatsappNumber: string;
  hideOnMobile?: boolean;
}> = ({ whatsappNumber, hideOnMobile = false }) => {
  return (
    <a
      href={buildWhatsAppUrl(whatsappNumber)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Order bulk or custom sweets on WhatsApp"
      className={`${
        hideOnMobile ? 'hidden md:inline-flex' : 'inline-flex'
      } fixed right-4 bottom-[calc(60px+env(safe-area-inset-bottom)+14px)] md:right-6 md:bottom-6 z-30 md:z-40 items-center justify-center gap-2 rounded-full bg-[#15803D] h-11 w-11 md:h-auto md:w-auto md:px-4 md:py-3 text-sm font-semibold text-white shadow-lg shadow-[#15803D]/25 hover:bg-[#166534] active:scale-95 transition-transform duration-100 select-none whitespace-nowrap shrink-0`}
    >
      <MessageCircle className="h-5 w-5 md:h-4.5 md:w-4.5" />
      <span className="hidden md:inline">Order on WhatsApp</span>
    </a>
  );
};
