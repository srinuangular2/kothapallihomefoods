import React, { useState } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import type { StaffMember } from '../../types.ts';
import { BrandLogo } from '../BrandLogo.tsx';

interface AdminLoginProps {
  onSuccess: (staff: StaffMember, token: string) => void;
  onBackToStore: () => void;
}

const DEMO_ACCOUNTS = [
  {
    label: 'Owner / Super Admin',
    identifier: 'owner@srikothapalli.in',
    pass: 'admin123',
    desc: 'Full financials, analytics, pricing, offers & staff',
  },
  {
    label: 'Kitchen / Store Manager',
    identifier: 'kitchen@srikothapalli.in',
    pass: 'kitchen123',
    desc: 'Live orders, history & stock toggles only',
  },
  {
    label: 'Delivery Dispatcher / Rider',
    identifier: 'rider@srikothapalli.in',
    pass: 'rider123',
    desc: 'Ready pickups, Maps link & delivery updates',
  },
];

export const AdminLogin: React.FC<AdminLoginProps> = ({
  onSuccess,
  onBackToStore,
}) => {
  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [identifier, setIdentifier] = useState('owner@srikothapalli.in');
  const [password, setPassword] = useState('admin123');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login failed.');
        return;
      }
      onSuccess(data.staff as StaffMember, String(data.token || ''));
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send OTP.');
        return;
      }
      setOtpSent(true);
      setOtpHint(data.verificationHint || '');
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid OTP.');
        return;
      }
      onSuccess(data.staff as StaffMember, String(data.token || ''));
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F172A] flex flex-col justify-center px-4 py-10 text-slate-900">
      <div className="mx-auto w-full max-w-4xl grid overflow-hidden rounded-2xl bg-white shadow-2xl md:grid-cols-12">
        {/* Left brand panel */}
        <div className="md:col-span-5 bg-[#0F172A] border-r border-slate-800 p-8 text-white flex flex-col justify-between">
          <div>
            <BrandLogo size="lg" variant="light" showSubtitle />
            <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-[#FBBF24]">
              <ShieldCheck className="h-4 w-4" />
              Partner Operations Console
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
              Danavaipeta, Rajamahendravaram · Manage live orders, KOT thermal printing, inventory, delivery riders, and store analytics.
            </p>
          </div>

          <div className="mt-8 space-y-2.5">
            <p className="text-xs font-semibold text-slate-400">
              Quick Demo Role Sign-In
            </p>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.identifier}
                type="button"
                onClick={() => {
                  setMode('password');
                  setIdentifier(acc.identifier);
                  setPassword(acc.pass);
                  setError('');
                }}
                className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  identifier === acc.identifier
                    ? 'border-[#D97706] bg-[#D97706]/15'
                    : 'border-slate-700 bg-slate-800/60 hover:border-slate-500'
                }`}
              >
                <p className="text-xs font-semibold text-white">{acc.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-300">{acc.desc}</p>
                <p className="mt-1 font-mono text-[10px] text-[#FBBF24]">
                  {acc.identifier} / {acc.pass}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Right login form */}
        <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <button
            type="button"
            onClick={onBackToStore}
            className="mb-6 inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Customer Storefront
          </button>

          <h2 className="text-2xl font-bold text-slate-900">Sign in to Partner Panel</h2>
          <p className="mt-1 text-sm text-slate-500">
            Role-based access controls restrict views to your assigned station.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setOtpSent(false);
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold cursor-pointer ${
                mode === 'password'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" /> Password
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('otp');
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold cursor-pointer ${
                mode === 'otp'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" /> Mobile / Email OTP
            </button>
          </div>

          {mode === 'password' ? (
            <form onSubmit={handlePasswordLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Staff Email or Mobile Number
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="owner@srikothapalli.in"
                  className="w-full rounded-lg border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#D97706] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-lg border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#D97706] focus:bg-white focus:outline-none"
                />
              </div>
              {error && (
                <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-[#D97706] text-sm font-semibold text-white hover:bg-[#B45309] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Sign In to Dashboard'}
              </button>
            </form>
          ) : (
            <form
              onSubmit={otpSent ? handleVerifyOtp : (e) => { e.preventDefault(); handleRequestOtp(); }}
              className="mt-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Registered Email or Mobile
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#D97706] focus:outline-none"
                />
              </div>
              {otpSent && (
                <>
                  <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                    Verification OTP for demo login:{' '}
                    <strong className="font-mono text-sm">{otpHint}</strong>
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={4}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 4-digit OTP"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tracking-widest focus:border-[#D97706] focus:outline-none"
                  />
                </>
              )}
              {error && (
                <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-[#D97706] text-sm font-semibold text-white hover:bg-[#B45309] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? 'Please wait...' : otpSent ? 'Verify OTP & Sign In' : 'Send OTP'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
