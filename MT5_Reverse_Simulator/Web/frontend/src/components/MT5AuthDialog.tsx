'use client';

import React, { useState } from 'react';
import { Link2, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface MT5AuthDialogProps {
  onAuthenticated: (payload: { token: string; userId: string; email: string; isDemo: boolean }) => void;
}

const ACCOUNT_TYPES = [
  'Forex Hedged USD',
  'Forex Hedged EUR',
  'Forex Hedged GBP',
  'Forex Hedged JPY',
  'Forex Hedged CHF',
  'Forex Hedged USD, Floating Leverage',
];

const LEVERAGES = ['100', '200', '500', '50', '33', '25', '15', '10', '5', '3', '1'];

export default function MT5AuthDialog({ onAuthenticated }: MT5AuthDialogProps) {
  const [tab, setTab] = useState<'connect' | 'demo'>('connect');

  // Connect to account state
  const [loginInput, setLoginInput] = useState('');
  const [password, setPassword] = useState('');
  const [savePassword, setSavePassword] = useState(true);

  // Open Demo account state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [useHedge, setUseHedge] = useState(true);
  const [accountType, setAccountType] = useState(ACCOUNT_TYPES[0]);
  const [deposit, setDeposit] = useState(100000);
  const [leverage, setLeverage] = useState('100');
  const [agreeTerms, setAgreeTerms] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      // Allow demo quick login when blank or "demo", or real registered email/password
      if (!loginInput.trim() || loginInput.trim().toLowerCase() === 'demo' || loginInput.trim() === '5061000586') {
        const res = await apiFetch<{ token: string; user: { id: string; email: string } }>('/api/demo/bootstrap', {
          method: 'POST',
        });
        onAuthenticated({ token: res.token, userId: res.user.id, email: res.user.email, isDemo: true });
        return;
      }

      const res = await apiFetch<{ token: string; user: { id: string; email: string } }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginInput.trim(), password }),
      });
      if (savePassword) {
        window.localStorage.setItem('mt5_rev_sim_saved_login', loginInput.trim());
      }
      onAuthenticated({ token: res.token, userId: res.user.id, email: res.user.email, isDemo: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to account.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenDemo(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!agreeTerms) {
      setError('Please agree to the terms and conditions to open a demo account.');
      return;
    }
    setBusy(true);
    try {
      // If user provided email, register a real simulator account (fallback to demo bootstrap)
      const trimmedEmail = email.trim();
      if (trimmedEmail) {
        const genPassword = `DemoSim#${Date.now().toString().slice(-6)}`;
        try {
          const reg = await apiFetch<{ token: string; user: { id: string; email: string } }>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({
              email: trimmedEmail,
              password: genPassword,
              fullName: `${firstName} ${lastName}`.trim() || 'Demo Trader',
            }),
          });
          // Save chosen initial deposit & leverage as settings
          await apiFetch('/api/settings', {
            method: 'PUT',
            body: JSON.stringify({
              initialCapital: Math.max(100, Number(deposit) || 10000),
              accountCurrency: accountType.includes('EUR') ? 'EUR' : accountType.includes('GBP') ? 'GBP' : 'USD',
            }),
          }, reg.token);
          // Seed demo trades into the new account so charts are immediately rich for presentation
          await apiFetch('/api/demo/reset', { method: 'POST' }, reg.token);
          onAuthenticated({ token: reg.token, userId: reg.user.id, email: reg.user.email, isDemo: true });
          return;
        } catch {
          // If email already exists, seamlessly boot demo session
        }
      }
      const res = await apiFetch<{ token: string; user: { id: string; email: string } }>('/api/demo/bootstrap', {
        method: 'POST',
      });
      onAuthenticated({ token: res.token, userId: res.user.id, email: res.user.email, isDemo: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open demo account.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-white p-4 font-sans text-[#1A1A1A]">
      {/* Exact MT5 Web Terminal Centered Floating Dialog Card */}
      <div
        className="w-full max-w-[740px] overflow-hidden rounded-[2px] bg-white"
        style={{ boxShadow: '0 10px 42px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.08)' }}
      >
        {/* Solid Bright Blue Header Banner (~42px) */}
        <div className="flex h-[42px] items-center bg-[#2678F2] px-5 text-[14px] font-medium text-white">
          Trading accounts: MT5 Reverse Simulator
        </div>

        {/* Two-Column Split Body */}
        <div className="flex flex-col sm:flex-row">
          {/* Left Navigation Sidebar (~34% / ~248px) */}
          <div className="flex w-full shrink-0 flex-col justify-between border-b border-[#E0E0E0] bg-white sm:w-[248px] sm:border-b-0 sm:border-r">
            <div>
              <button
                type="button"
                onClick={() => { setTab('connect'); setError(''); }}
                className={`flex h-[48px] w-full items-center gap-3 border-b border-[#E0E0E0] px-4 text-left text-[13px] transition-colors ${
                  tab === 'connect'
                    ? 'bg-[#EEF6FF] text-[#2678F2] font-medium'
                    : 'bg-white text-[#1A1A1A] hover:bg-[#F7F9FC]'
                }`}
              >
                <Link2 className={`h-4 w-4 shrink-0 ${tab === 'connect' ? 'text-[#2678F2]' : 'text-[#222222]'}`} />
                <span>Connect to account</span>
              </button>

              <button
                type="button"
                onClick={() => { setTab('demo'); setError(''); }}
                className={`flex h-[48px] w-full items-center gap-3 border-b border-[#E0E0E0] px-4 text-left text-[13px] transition-colors ${
                  tab === 'demo'
                    ? 'bg-[#EEF6FF] text-[#2678F2] font-medium'
                    : 'bg-white text-[#1A1A1A] hover:bg-[#F7F9FC]'
                }`}
              >
                <Users className="h-4 w-4 shrink-0 text-[#36B357]" />
                <span>Open Demo account</span>
              </button>
            </div>

            {/* Bottom-Left Footer / Copyright */}
            <div className="hidden px-4 pb-4 pt-12 text-[11px] leading-relaxed text-[#777777] sm:block">
              <div>© 2026, MT5 Reverse Simulator.</div>
              <a
                href="#license"
                onClick={(e) => e.preventDefault()}
                className="text-[#2678F2] underline hover:text-[#1D63CE]"
              >
                End-User License Agreement
              </a>
            </div>
          </div>

          {/* Right Form Pane (~66%) */}
          <div className="flex flex-1 flex-col justify-between bg-white px-7 py-6">
            {tab === 'connect' ? (
              <form onSubmit={handleConnect} className="flex min-h-[228px] flex-col justify-between">
                <div>
                  <h1 className="mb-5 text-[15px] font-medium text-[#1A1A1A]">Connect to account</h1>

                  <div className="space-y-4 text-[13px]">
                    {/* Login */}
                    <div className="grid grid-cols-[92px_1fr] items-center gap-3">
                      <label htmlFor="mt5-login" className="text-[#333333]">Login</label>
                      <input
                        id="mt5-login"
                        type="text"
                        value={loginInput}
                        onChange={(e) => setLoginInput(e.target.value)}
                        placeholder="Enter Login (or leave blank for Demo)"
                        className="h-[32px] w-full rounded-[2px] border border-[#DCDCDC] bg-white px-2.5 text-[13px] text-[#1A1A1A] placeholder-[#888888] focus:border-[#2678F2] focus:outline-none"
                      />
                    </div>

                    {/* Password + inline Save password */}
                    <div className="grid grid-cols-[92px_1fr] items-start gap-3">
                      <label htmlFor="mt5-pass" className="pt-1.5 text-[#333333]">Password</label>
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            id="mt5-pass"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter Password"
                            className="h-[32px] flex-1 min-w-[160px] rounded-[2px] border border-[#DCDCDC] bg-white px-2.5 text-[13px] text-[#1A1A1A] placeholder-[#888888] focus:border-[#2678F2] focus:outline-none"
                          />
                          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[12px] text-[#333333]">
                            <input
                              type="checkbox"
                              checked={savePassword}
                              onChange={(e) => setSavePassword(e.target.checked)}
                              className="h-3.5 w-3.5 accent-[#2678F2]"
                            />
                            Save password
                          </label>
                        </div>
                        <div className="mt-1.5 text-[11px] text-[#777777]">
                          Forgot Password?{' '}
                          <button
                            type="button"
                            onClick={() => setTab('demo')}
                            className="text-[#2678F2] hover:underline"
                          >
                            Contact company
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Server */}
                    <div className="grid grid-cols-[92px_1fr] items-center gap-3">
                      <span className="text-[#333333]">Server</span>
                      <span className="text-[13px] text-[#1A1A1A]">MT5RevSim-Demo</span>
                    </div>
                  </div>

                  {error && (
                    <div className="mt-3 rounded-[2px] border border-red-200 bg-red-50 px-3 py-1.5 text-[12px] text-red-700">
                      {error}
                    </div>
                  )}
                </div>

                {/* Bottom-Right Solid Green Primary Button */}
                <div className="mt-7 flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-[34px] rounded-[2px] bg-[#36B357] px-5 text-[13px] font-medium text-white transition-colors hover:bg-[#2F9E4C] disabled:opacity-60"
                  >
                    {busy ? 'Connecting...' : 'Connect to account'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleOpenDemo} className="flex flex-col justify-between">
                <div>
                  <h1 className="mb-5 text-[15px] font-medium text-[#1A1A1A]">Open Demo account</h1>

                  <div className="space-y-3.5 text-[13px]">
                    {/* Company */}
                    <div className="grid grid-cols-[100px_1fr] items-center gap-3">
                      <span className="text-[#333333]">Company</span>
                      <span className="text-[#2678F2]">MT5 Reverse Simulator Ltd.</span>
                    </div>

                    {/* Your Name */}
                    <div className="grid grid-cols-[100px_1fr] items-center gap-3">
                      <span className="text-[#333333]">Your Name</span>
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Name"
                          className="h-[32px] w-full rounded-[2px] border border-[#DCDCDC] bg-white px-2.5 text-[13px] placeholder-[#888888] focus:border-[#2678F2] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Surname"
                          className="h-[32px] w-full rounded-[2px] border border-[#DCDCDC] bg-white px-2.5 text-[13px] placeholder-[#888888] focus:border-[#2678F2] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Email */}
                    <div className="grid grid-cols-[100px_1fr] items-center gap-3">
                      <label htmlFor="demo-email" className="text-[#333333]">Email</label>
                      <input
                        id="demo-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email"
                        className="h-[32px] w-full rounded-[2px] border border-[#DCDCDC] bg-white px-2.5 text-[13px] placeholder-[#888888] focus:border-[#2678F2] focus:outline-none"
                      />
                    </div>

                    {/* Mobile phone */}
                    <div className="grid grid-cols-[100px_1fr] items-center gap-3">
                      <label htmlFor="demo-phone" className="text-[#333333]">Mobile phone</label>
                      <input
                        id="demo-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Phone number"
                        className="h-[32px] w-full rounded-[2px] border border-[#DCDCDC] bg-white px-2.5 text-[13px] placeholder-[#888888] focus:border-[#2678F2] focus:outline-none"
                      />
                    </div>

                    {/* Use hedge */}
                    <div className="grid grid-cols-[100px_1fr] items-center gap-3">
                      <span />
                      <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#333333]">
                        <input
                          type="checkbox"
                          checked={useHedge}
                          onChange={(e) => setUseHedge(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[#2678F2]"
                        />
                        Use hedge in trading
                      </label>
                    </div>

                    {/* Account type */}
                    <div className="grid grid-cols-[100px_1fr] items-center gap-3">
                      <label htmlFor="demo-type" className="text-[#333333]">Account type</label>
                      <select
                        id="demo-type"
                        value={accountType}
                        onChange={(e) => setAccountType(e.target.value)}
                        className="h-[32px] w-full rounded-[2px] border border-[#DCDCDC] bg-white px-2 text-[13px] text-[#1A1A1A] focus:border-[#2678F2] focus:outline-none"
                      >
                        {ACCOUNT_TYPES.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>

                    {/* Deposit + Leverage */}
                    <div className="grid grid-cols-[100px_1fr] items-center gap-3">
                      <label htmlFor="demo-deposit" className="text-[#333333]">Deposit</label>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <input
                          id="demo-deposit"
                          type="number"
                          min={100}
                          step={1000}
                          value={deposit}
                          onChange={(e) => setDeposit(Number(e.target.value))}
                          className="h-[32px] w-[112px] rounded-[2px] border border-[#DCDCDC] bg-white px-2.5 text-[13px] tabular-nums focus:border-[#2678F2] focus:outline-none"
                        />
                        <span className="text-[12px] text-[#333333]">USD</span>
                        <span className="ml-2 text-[12px] text-[#333333]">Leverage</span>
                        <select
                          value={leverage}
                          onChange={(e) => setLeverage(e.target.value)}
                          className="h-[32px] w-[72px] rounded-[2px] border border-[#DCDCDC] bg-white px-2 text-[13px] focus:border-[#2678F2] focus:outline-none"
                        >
                          {LEVERAGES.map((l) => (
                            <option key={l} value={l}>{l}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Terms checkbox */}
                    <div className="grid grid-cols-[100px_1fr] items-start gap-3 pt-1">
                      <span />
                      <div>
                        <label className="flex cursor-pointer items-start gap-2 text-[12px] leading-snug text-[#333333]">
                          <input
                            type="checkbox"
                            checked={agreeTerms}
                            onChange={(e) => setAgreeTerms(e.target.checked)}
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#2678F2]"
                          />
                          <span>
                            I agree with the terms and conditions for opening an account and the data protection policy
                          </span>
                        </label>
                        <div className="mt-1.5 pl-5 text-[11px] text-[#2678F2]">
                          Virtual simulation environment — no real broker orders
                        </div>
                      </div>
                    </div>
                  </div>

                  {error && (
                    <div className="mt-3 rounded-[2px] border border-red-200 bg-red-50 px-3 py-1.5 text-[12px] text-red-700">
                      {error}
                    </div>
                  )}
                </div>

                {/* Bottom-Right Solid Green Primary Button */}
                <div className="mt-6 flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-[34px] rounded-[2px] bg-[#36B357] px-5 text-[13px] font-medium text-white transition-colors hover:bg-[#2F9E4C] disabled:opacity-60"
                  >
                    {busy ? 'Opening...' : 'Open Demo account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
