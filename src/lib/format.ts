import type { CakeOptions, JuiceOptions } from '../types.ts';

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatClockTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export function buildCustomizationSummary(
  juice?: JuiceOptions,
  cake?: CakeOptions
): string | undefined {
  if (juice) {
    return `${juice.ice} · ${juice.sugar}`;
  }
  if (cake) {
    const parts: string[] = [cake.eggless ? 'Eggless' : 'With Egg'];
    if (cake.message.trim()) parts.push(`"${cake.message.trim()}"`);
    return parts.join(' · ');
  }
  return undefined;
}

export function buildWhatsAppUrl(number: string, message?: string): string {
  const text = encodeURIComponent(
    message ||
      'Namaskaram! I would like to enquire about bulk / custom party orders at Sri Kothapalli Sweets & Bakery, Rajamahendravaram.'
  );
  return `https://wa.me/${number}?text=${text}`;
}
