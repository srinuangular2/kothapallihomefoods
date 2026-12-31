import React from 'react';
import { Clock, MapPin, Phone } from 'lucide-react';
import { STORE_INFO } from '../data/seed.ts';
import { buildWhatsAppUrl } from '../lib/format.ts';
import { useStore } from '../store/useStore.ts';
import { BrandLogo } from './BrandLogo.tsx';

export const Footer: React.FC = () => {
  const { setActiveView, setSelectedCategory } = useStore();

  return (
    <footer className="hidden md:block mt-16 border-t border-[#291B12]/10 bg-[#291B12] text-[#F7EFE2]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-3">
          <div>
            <BrandLogo size="lg" variant="light" showSubtitle />
            <p className="mt-4 text-sm leading-relaxed text-[#F7EFE2]/80 max-w-sm">
              {STORE_INFO.tagline}
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="font-sans text-xs font-semibold tracking-wide text-[#FBBF24]">
              Visit & Order
            </h3>
            <p className="flex items-start gap-2 text-[#F7EFE2]/85 leading-relaxed">
              <MapPin className="h-4 w-4 text-[#FBBF24] mt-0.5 shrink-0" />
              <span>{STORE_INFO.address}</span>
            </p>
            <p className="flex items-center gap-2 text-[#F7EFE2]/85">
              <Phone className="h-4 w-4 text-[#FBBF24] shrink-0" />
              <a href="tel:+918143677357" className="hover:text-white transition-colors">
                {STORE_INFO.phone}
              </a>
            </p>
            <p className="flex items-center gap-2 text-[#F7EFE2]/85">
              <Clock className="h-4 w-4 text-[#FBBF24] shrink-0" />
              <span>{STORE_INFO.hours}</span>
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="font-sans text-xs font-semibold tracking-wide text-[#FBBF24]">
              Quick Links
            </h3>
            <ul className="space-y-2 text-[#F7EFE2]/85">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('desserts-sweets');
                    setActiveView('menu');
                  }}
                  className="hover:text-white cursor-pointer"
                >
                  Traditional Sweets
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('assorted-sweets-box');
                    setActiveView('menu');
                  }}
                  className="hover:text-white cursor-pointer"
                >
                  Assorted Gift Boxes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('drinks-juice-bar');
                    setActiveView('menu');
                  }}
                  className="hover:text-white cursor-pointer"
                >
                  Juice Bar & Badam Milk
                </button>
              </li>
              <li>
                <a
                  href={buildWhatsAppUrl(STORE_INFO.whatsappNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  Wedding & Bulk Party Orders (WhatsApp)
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveView('admin')}
                  className="hover:text-white cursor-pointer"
                >
                  Store Admin Dashboard
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-[#FFFBF5]/10 pt-6 text-xs text-[#F7EFE2]/65 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p>
            © {new Date().getFullYear()} {STORE_INFO.name}. All rights reserved.
          </p>
          <p>Rajamahendravaram, Andhra Pradesh 533103</p>
        </div>
      </div>
    </footer>
  );
};
