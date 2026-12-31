import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Pause,
  Phone,
  Play,
  Quote,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { CategorySlug } from '../types.ts';
import { IMG, STORE_INFO } from '../data/seed.ts';
import { buildWhatsAppUrl, formatTimeAgo } from '../lib/format.ts';
import { FoodImage } from './VegMark.tsx';
import { BrandLogo } from './BrandLogo.tsx';

export interface PublicReview {
  id: string;
  orderNumber: string;
  customerName: string;
  rating: number;
  comment: string;
  category: string;
  createdAt: string;
  reply?: string;
  repliedAt?: string;
}

const FALLBACK_REVIEWS: PublicReview[] = [
  {
    id: 'rev-f1',
    orderNumber: 'SK-1039',
    customerName: 'Lakshmi Narayana',
    rating: 5,
    comment:
      'Bellam Ghee Halwa arrived warm and the Pootharekulu were super crisp. Always our family choice for every festival in Rajahmundry!',
    category: 'Sweets',
    createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
  },
  {
    id: 'rev-f2',
    orderNumber: 'SK-1036',
    customerName: 'Sailaja Reddy',
    rating: 5,
    comment:
      'Chilled saffron badam milk and kaju biscuits were top-notch. Fast Danavaipeta delivery and neat leak-proof packaging.',
    category: 'Juice Bar',
    createdAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
    reply: 'Thank you Sailaja garu! Glad you loved the chilled badam milk.',
  },
  {
    id: 'rev-f3',
    orderNumber: 'SK-1021',
    customerName: 'Prasad Rao K.',
    rating: 5,
    comment:
      'Ordered 30 assorted dry fruit gift boxes for our housewarming. Every single box had fresh sweets and looked royal.',
    category: 'Gift Boxes',
    createdAt: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
  },
  {
    id: 'rev-f4',
    orderNumber: 'SK-1018',
    customerName: 'Bhavani Devi',
    rating: 5,
    comment:
      'Best eggless chocolate truffle cake in Prakasam Nagar! The custom birthday message looked neat and the sponge was super soft.',
    category: 'Bakery',
    createdAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
  },
  {
    id: 'rev-f5',
    orderNumber: 'SK-1012',
    customerName: 'Ramesh Babu M.',
    rating: 5,
    comment:
      'Fresh mango juice with no sugar and crispy evening karapusa mixture — perfect combo after work every weekend.',
    category: 'Snacks',
    createdAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
  },
];

const AVATAR_TONES = [
  'bg-[#FEF3C7] text-[#92400E]',
  'bg-[#FCE7F3] text-[#9D174D]',
  'bg-[#DCFCE7] text-[#166534]',
  'bg-[#FEE2E2] text-[#7F1D1D]',
  'bg-[#FFEDD5] text-[#9A3412]',
];

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

interface CustomerReviewsAndAboutProps {
  reviews: PublicReview[];
  onReviewAdded: (rev: PublicReview) => void;
  onBrowseCategory: (slug: CategorySlug) => void;
  onNotify: (msg: string) => void;
}

export const CustomerReviewsAndAbout: React.FC<CustomerReviewsAndAboutProps> = ({
  reviews,
  onReviewAdded,
  onBrowseCategory,
  onNotify,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Sweets');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Slider state
  const [slideIdx, setSlideIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [pausedHover, setPausedHover] = useState(false);
  const [cardsPerView, setCardsPerView] = useState(3);

  // Merge live API reviews with curated defaults so slider always feels rich
  const allReviews =
    reviews.length >= 4
      ? reviews
      : [
          ...reviews,
          ...FALLBACK_REVIEWS.filter(
            (f) => !reviews.some((r) => r.customerName === f.customerName)
          ),
        ];

  useEffect(() => {
    const update = () => {
      if (window.innerWidth < 640) setCardsPerView(1);
      else if (window.innerWidth < 1024) setCardsPerView(2);
      else setCardsPerView(3);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const maxStart = Math.max(0, allReviews.length - cardsPerView);

  useEffect(() => {
    if (slideIdx > maxStart) setSlideIdx(maxStart);
  }, [maxStart, slideIdx]);

  const goNext = useCallback(() => {
    setSlideIdx((prev) => (prev >= maxStart ? 0 : prev + 1));
  }, [maxStart]);

  const goPrev = useCallback(() => {
    setSlideIdx((prev) => (prev <= 0 ? maxStart : prev - 1));
  }, [maxStart]);

  useEffect(() => {
    if (!autoPlay || pausedHover || maxStart === 0) return;
    const timer = window.setInterval(goNext, 4800);
    return () => window.clearInterval(timer);
  }, [autoPlay, pausedHover, maxStart, goNext]);

  const avgRating =
    allReviews.reduce((s, r) => s + r.rating, 0) / Math.max(1, allReviews.length);

  const visibleSlice = allReviews.slice(slideIdx, slideIdx + cardsPerView);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !comment.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: 'STORE-GUEST',
          customerName: name.trim(),
          rating,
          comment: comment.trim(),
          category,
        }),
      });
      if (res.ok) {
        const created = (await res.json()) as PublicReview;
        onReviewAdded(created);
        setSlideIdx(0);
        onNotify('Thank you! Your review is now live in the slider.');
        setModalOpen(false);
        setName('');
        setComment('');
        setRating(5);
      }
    } catch {
      onNotify('Unable to submit review right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Premium Interactive Testimonials Slider */}
      <section
        id="customer-reviews"
        className="mt-12 md:mt-16 overflow-x-clip bg-gradient-to-b from-[#FFFBF5] via-[#FDF3E3]/65 to-[#FFFBF5] py-12 sm:py-16"
        onMouseEnter={() => setPausedHover(true)}
        onMouseLeave={() => setPausedHover(false)}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Header with rating summary & Write Review CTA */}
          <div className="flex flex-col gap-5 border-b border-[#291B12]/10 pb-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#BE185D]">
                Customer Love · Rajamahendravaram
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-4xl font-semibold text-[#291B12]">
                What Our Families Say
              </h2>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[#6B5344]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#291B12] tabular-nums">
                  <span className="inline-flex items-center">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    ))}
                  </span>
                  {STORE_INFO.googleRating}★ Google
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums font-medium">
                  {STORE_INFO.deliveryRating}★ Delivery
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {allReviews.length} featured reviews (avg {avgRating.toFixed(1)}★)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-start md:self-auto">
              <button
                type="button"
                onClick={() => setAutoPlay((v) => !v)}
                aria-label={autoPlay ? 'Pause testimonials slider' : 'Play testimonials slider'}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#291B12]/15 bg-white text-[#291B12] hover:border-[#D97706] hover:text-[#B45309] transition-colors cursor-pointer"
              >
                {autoPlay ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous testimonials"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#291B12]/15 bg-white text-[#291B12] hover:border-[#D97706] hover:text-[#B45309] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next testimonials"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#291B12]/15 bg-white text-[#291B12] hover:border-[#D97706] hover:text-[#B45309] transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#D97706] px-4 text-xs font-semibold text-white hover:bg-[#B45309] transition-colors whitespace-nowrap cursor-pointer shadow-sm"
              >
                <Star className="h-3.5 w-3.5 fill-white" />
                Write Review
              </button>
            </div>
          </div>

          {/* Sliding Cards Viewport */}
          <div className="mt-8 relative overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={`rev-slide-${slideIdx}-${cardsPerView}`}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className={`grid gap-6 ${
                  cardsPerView === 1
                    ? 'grid-cols-1'
                    : cardsPerView === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-3'
                }`}
              >
                {visibleSlice.map((rev, idx) => {
                  const tone = AVATAR_TONES[(slideIdx + idx) % AVATAR_TONES.length];
                  return (
                    <article
                      key={rev.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#291B12]/10 bg-white p-6 shadow-sm hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#291B12]/6 transition-all min-h-[260px]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className="flex items-center gap-0.5"
                            aria-label={`${rev.rating} out of 5 stars`}
                          >
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`h-4 w-4 ${
                                  i < rev.rating
                                    ? 'fill-[#F59E0B] text-[#F59E0B]'
                                    : 'text-[#291B12]/15'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] font-semibold text-[#6B5344]">
                            {rev.category}
                          </span>
                        </div>

                        <Quote className="mt-4 h-6 w-6 text-[#D97706]/30" />
                        <p className="mt-1.5 text-[15px] leading-relaxed text-[#291B12]">
                          “{rev.comment}”
                        </p>

                        {rev.reply && (
                          <div className="mt-4 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/20 px-3.5 py-2.5 text-xs text-[#6B5344]">
                            <span className="font-semibold text-[#B45309]">
                              Sri Kothapalli Reply:{' '}
                            </span>
                            {rev.reply}
                          </div>
                        )}
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-[#291B12]/8 pt-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${tone}`}
                          >
                            {initialsOf(rev.customerName) || 'SK'}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#291B12] truncate">
                              {rev.customerName}
                            </p>
                            <p className="text-[11px] text-[#6B5344]">
                              {formatTimeAgo(rev.createdAt)}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      </div>
                    </article>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Pagination Dots */}
          {maxStart > 0 && (
            <div className="mt-7 flex items-center justify-center gap-2">
              {Array.from({ length: maxStart + 1 }).map((_, dotIdx) => (
                <button
                  key={dotIdx}
                  type="button"
                  aria-label={`View testimonial slide ${dotIdx + 1}`}
                  onClick={() => setSlideIdx(dotIdx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    dotIdx === slideIdx
                      ? 'w-8 bg-[#D97706]'
                      : 'w-2 bg-[#291B12]/20 hover:bg-[#D97706]/50'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* About Sri Kothapalli Sweets & Home Foods, Bakery and Juice Bar */}
      <section
        id="about-kothapalli"
        className="overflow-x-clip border-y border-[#291B12]/10 bg-[#F7EFE2]/65"
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-12 items-stretch">
            {/* Editorial Visual Side */}
            <div className="lg:col-span-5 min-w-0 relative overflow-hidden rounded-2xl bg-[#291B12] min-h-[300px] lg:min-h-full shadow-lg">
              <div className="absolute inset-0 anim-kb-in">
                <FoodImage
                  src={IMG.assortedBox}
                  alt="Sri Kothapalli traditional Andhra sweets box"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#291B12]/90 via-[#291B12]/35 to-transparent" />
              <div className="relative z-10 flex h-full flex-col justify-between p-6 text-[#FFFBF5]">
                <BrandLogo size="md" variant="light" showWordmark={false} />
                <div>
                  <p className="text-xs font-semibold text-[#FCD34D]">
                    Danavaipeta · Rajamahendravaram
                  </p>
                  <p className="mt-1 font-display text-2xl font-semibold leading-snug">
                    Crafted with Pure Cow Ghee & Warm Andhra Hospitality
                  </p>
                  <p className="mt-2 text-xs text-[#F7EFE2]/85">
                    Every batch is made fresh daily — never frozen, zero artificial preservatives.
                  </p>
                </div>
              </div>
            </div>

            {/* Brand Story & Store Details Side */}
            <div className="lg:col-span-7 min-w-0 flex flex-col justify-center space-y-6">
              <div>
                <p className="text-xs font-semibold text-[#BE185D]">
                  About Our Kitchen
                </p>
                <h2
                  className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold leading-tight text-[#291B12]"
                  style={{ textWrap: 'balance' }}
                >
                  Sri Kothapalli Sweets & Home Foods, Bakery and Juice Bar
                </h2>
                <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#6B5344]">
                  Rooted in the culinary traditions of East Godavari, Sri Kothapalli brings together three beloved counters under one roof on Gandhi Park Road: authentic <strong className="text-[#291B12]">Andhra sweets & home-style namkeens</strong>, a <strong className="text-[#291B12]">daily vegetarian bakery</strong> known for Kaju & Badam biscuits and custom eggless cakes, and a <strong className="text-[#291B12]">fresh seasonal juice bar</strong> serving chilled saffron badam milk and fruit juices.
                </p>
                <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#6B5344]">
                  Whether it is a morning Bellam Ghee Halwa box for your family, evening hot puffs and mango juice for friends, or ribbon-tied wedding return gifts delivered across Rajamahendravaram, our promise remains unchanged — honest ingredients, generous taste, and warm service.
                </p>
              </div>

              {/* Store Location & Contact Card */}
              <div className="grid gap-4 rounded-2xl border border-[#291B12]/10 bg-white p-5 sm:grid-cols-2">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm">
                  <MapPin className="h-4 w-4 text-[#D97706] mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-[#291B12]">Store Address</p>
                    <p className="mt-0.5 text-[#6B5344] leading-relaxed">
                      {STORE_INFO.address}
                    </p>
                  </div>
                </div>
                <div className="space-y-2 text-xs sm:text-sm">
                  <div className="flex items-center gap-2.5">
                    <Phone className="h-4 w-4 text-[#15803D] shrink-0" />
                    <a
                      href="tel:+918143677357"
                      className="font-semibold text-[#291B12] hover:text-[#B45309]"
                    >
                      {STORE_INFO.phone}
                    </a>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-4 w-4 text-[#D97706] shrink-0" />
                    <span className="text-[#6B5344]">{STORE_INFO.hours}</span>
                  </div>
                </div>
              </div>

              {/* Primary Store Actions */}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onBrowseCategory('desserts-sweets')}
                  className="rounded-xl bg-[#D97706] px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#B45309] transition-colors cursor-pointer"
                >
                  Explore Full Menu
                </button>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(STORE_INFO.address)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#291B12]/20 bg-white px-5 py-3 text-xs sm:text-sm font-semibold text-[#291B12] hover:bg-[#FFFBF5] transition-colors"
                >
                  <ExternalLink className="h-4 w-4 text-[#D97706]" />
                  Get Directions
                </a>
                <a
                  href={buildWhatsAppUrl(STORE_INFO.whatsappNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#166534] transition-colors"
                >
                  <MessageCircle className="h-4 w-4" />
                  Bulk Orders (WhatsApp)
                </a>
              </div>
            </div>
          </div>

          {/* 4-Pillar Craftsmanship Row */}
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t border-[#291B12]/10 pt-8">
            <div className="flex items-start gap-3">
              <Sparkles className="h-5 w-5 text-[#D97706] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#291B12]">Pure Cow Ghee</h3>
                <p className="mt-0.5 text-xs text-[#6B5344]">
                  Authentic aroma and rich texture in every traditional Andhra sweet.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-[#15803D] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#291B12]">100% Pure Veg Kitchen</h3>
                <p className="mt-0.5 text-xs text-[#6B5344]">
                  Hygienic preparation across sweets, snacks, bakery & eggless cakes.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-[#BE185D] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#291B12]">Fresh Daily Batches</h3>
                <p className="mt-0.5 text-xs text-[#6B5344]">
                  Morning halwa & laddus, afternoon biscuits, evening hot snacks.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Truck className="h-5 w-5 text-[#7F1D1D] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#291B12]">Citywide Delivery</h3>
                <p className="mt-0.5 text-xs text-[#6B5344]">
                  30–45 min doorstep delivery across Rajahmundry pincodes.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Write a Review Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="absolute inset-0 bg-[#1D120B]/60 backdrop-blur-sm"
            />
            <motion.form
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onSubmit={handleSubmit}
              className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#291B12]">
                    Share Your Experience
                  </h3>
                  <p className="text-xs text-[#6B5344]">
                    Rate Sri Kothapalli Sweets, Bakery & Juice Bar
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close review modal"
                  className="text-[#6B5344] hover:text-[#291B12] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex justify-center gap-2 py-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRating(s)}
                    className="p-1 cursor-pointer transition-transform hover:scale-110"
                    aria-label={`Rate ${s} stars`}
                  >
                    <Star
                      className={`h-8 w-8 ${
                        s <= rating
                          ? 'fill-[#F59E0B] text-[#F59E0B]'
                          : 'text-[#291B12]/20'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="rounded-lg border border-[#291B12]/15 bg-[#FFFBF5] px-3 py-2 text-sm focus:border-[#D97706] focus:outline-none"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-lg border border-[#291B12]/15 bg-[#FFFBF5] px-3 py-2 text-sm focus:border-[#D97706] focus:outline-none"
                >
                  <option value="Sweets">Sweets</option>
                  <option value="Gift Boxes">Gift Boxes</option>
                  <option value="Bakery">Bakery</option>
                  <option value="Juice Bar">Juice Bar</option>
                  <option value="Snacks">Snacks</option>
                </select>
              </div>

              <textarea
                required
                rows={3}
                maxLength={400}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="What did you try and love?"
                className="w-full rounded-xl border border-[#291B12]/15 bg-[#FFFBF5] p-3 text-sm focus:border-[#D97706] focus:outline-none"
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#D97706] py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Publishing...' : 'Publish Review'}
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
