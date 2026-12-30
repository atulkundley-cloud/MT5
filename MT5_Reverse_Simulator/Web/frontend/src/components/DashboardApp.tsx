'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Cable,
  Download,
  FileText,
  GitCompareArrows,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { API_URL, type Metrics, type OverviewResponse, type SettingsRecord, WS_URL, apiFetch } from '@/lib/api';

type NavKey =
  | 'overview'
  | 'connection'
  | 'simulator'
  | 'normal'
  | 'reverse'
  | 'comparison'
  | 'positions'
  | 'history'
  | 'analytics'
  | 'risk'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{ key: NavKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'connection', label: 'MT5 Connection', icon: Cable },
  { key: 'simulator', label: 'Trading Simulator', icon: Activity },
  { key: 'normal', label: 'Normal Strategy', icon: TrendingUp },
  { key: 'reverse', label: 'Reverse Strategy', icon: TrendingDown },
  { key: 'comparison', label: 'Strategy Comparison', icon: GitCompareArrows },
  { key: 'positions', label: 'Open Positions', icon: Layers },
  { key: 'history', label: 'Trade History', icon: History },
  { key: 'analytics', label: 'Performance Analytics', icon: BarChart3 },
  { key: 'risk', label: 'Risk Management', icon: ShieldAlert },
  { key: 'reports', label: 'Reports', icon: FileText },
  { key: 'settings', label: 'Settings', icon: Settings },
];

const fmtMoney = (v: number) =>
  `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function KpiCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'pos' | 'neg' | 'neutral' }) {
  const color = tone === 'pos' ? 'text-green-600' : tone === 'neg' ? 'text-red-600' : 'text-slate-900';
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

function MetricTable({ normal, reverse }: { normal: Metrics; reverse: Metrics }) {
  const rows: Array<{ label: string; n: string; r: string }> = [
    { label: 'Total Trades', n: String(normal.totalTrades), r: String(reverse.totalTrades) },
    { label: 'Winning / Losing', n: `${normal.winningTrades} / ${normal.losingTrades}`, r: `${reverse.winningTrades} / ${reverse.losingTrades}` },
    { label: 'Win Rate', n: `${normal.winRate.toFixed(1)}%`, r: `${reverse.winRate.toFixed(1)}%` },
    { label: 'Gross Profit', n: fmtMoney(normal.grossProfit), r: fmtMoney(reverse.grossProfit) },
    { label: 'Gross Loss', n: fmtMoney(-normal.grossLoss), r: fmtMoney(-reverse.grossLoss) },
    { label: 'Net Profit', n: fmtMoney(normal.netProfit), r: fmtMoney(reverse.netProfit) },
    { label: 'Profit Factor', n: normal.profitFactor.toFixed(2), r: reverse.profitFactor.toFixed(2) },
    { label: 'Avg Win / Avg Loss', n: `${fmtMoney(normal.avgWin)} / ${fmtMoney(normal.avgLoss)}`, r: `${fmtMoney(reverse.avgWin)} / ${fmtMoney(reverse.avgLoss)}` },
    { label: 'Risk / Reward Ratio', n: normal.riskRewardRatio.toFixed(2), r: reverse.riskRewardRatio.toFixed(2) },
    { label: 'Max Drawdown', n: `${normal.maxDrawdownPct.toFixed(2)}% (${fmtMoney(normal.maxDrawdown)})`, r: `${reverse.maxDrawdownPct.toFixed(2)}% (${fmtMoney(reverse.maxDrawdown)})` },
    { label: 'Max Consec. Wins / Losses', n: `${normal.maxConsecutiveWins} / ${normal.maxConsecutiveLosses}`, r: `${reverse.maxConsecutiveWins} / ${reverse.maxConsecutiveLosses}` },
    { label: 'Total Trading Costs', n: fmtMoney(normal.totalTradingCosts), r: fmtMoney(reverse.totalTradingCosts) },
  ];

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
          <tr>
            <th className="px-4 py-3">Metric</th>
            <th className="px-4 py-3 text-right">Normal Strategy</th>
            <th className="px-4 py-3 text-right">Reverse Strategy</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.label} className="hover:bg-slate-50/70">
              <td className="px-4 py-2.5 text-slate-600">{row.label}</td>
              <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-900">{row.n}</td>
              <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-900">{row.r}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DashboardApp() {
  const [token, setToken] = useState<string>('');
  const [userEmail, setUserEmail] = useState<string>('');
  const [userId, setUserId] = useState<string>('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [activeNav, setActiveNav] = useState<NavKey>('overview');
  const [mobileMenu, setMobileMenu] = useState(false);

  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [terminalLabel, setTerminalLabel] = useState('MT5-Terminal-1');
  const [issuedToken, setIssuedToken] = useState('');
  const [settingsDraft, setSettingsDraft] = useState<SettingsRecord | null>(null);
  const [saveMessage, setSaveMessage] = useState('');
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoSymbol, setDemoSymbol] = useState<'EURUSD' | 'XAUUSD' | 'US30'>('EURUSD');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'NORMAL' | 'REVERSE'>('ALL');
  const [simBusy, setSimBusy] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem('mt5_rev_sim_token');
    const savedEmail = window.localStorage.getItem('mt5_rev_sim_email');
    const savedUid = window.localStorage.getItem('mt5_rev_sim_uid');
    const savedDemo = window.localStorage.getItem('mt5_rev_sim_demo');
    if (saved) {
      setToken(saved);
      setUserEmail(savedEmail || '');
      setUserId(savedUid || '');
      setIsDemoMode(savedDemo === '1');
    }
  }, []);

  const loadOverview = useCallback(async (authToken: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<OverviewResponse>('/api/dashboard/overview', {}, authToken);
      setData(res);
      setSettingsDraft((prev) => prev || res.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    loadOverview(token);
  }, [token, loadOverview]);

  useEffect(() => {
    if (!token || !userId) return;
    const ws = new WebSocket(WS_URL);
    ws.onopen = () => ws.send(JSON.stringify({ type: 'subscribe', userId }));
    ws.onmessage = () => {
      loadOverview(token);
    };
    return () => ws.close();
  }, [token, userId, loadOverview]);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload = authMode === 'login' ? { email: emailInput, password: passwordInput } : { email: emailInput, password: passwordInput, fullName: nameInput };
      const res = await apiFetch<{ token: string; user: { id: string; email: string } }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setToken(res.token);
      setUserEmail(res.user.email);
      setUserId(res.user.id);
      window.localStorage.setItem('mt5_rev_sim_token', res.token);
      window.localStorage.setItem('mt5_rev_sim_email', res.user.email);
      window.localStorage.setItem('mt5_rev_sim_uid', res.user.id);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    }
  }

  function handleLogout() {
    window.localStorage.removeItem('mt5_rev_sim_token');
    window.localStorage.removeItem('mt5_rev_sim_email');
    window.localStorage.removeItem('mt5_rev_sim_uid');
    window.localStorage.removeItem('mt5_rev_sim_demo');
    setToken('');
    setData(null);
    setIssuedToken('');
    setIsDemoMode(false);
  }

  async function handleLaunchDemo() {
    setAuthError('');
    setSimBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: { id: string; email: string } }>('/api/demo/bootstrap', {
        method: 'POST',
      });
      setToken(res.token);
      setUserEmail(res.user.email);
      setUserId(res.user.id);
      setIsDemoMode(true);
      window.localStorage.setItem('mt5_rev_sim_token', res.token);
      window.localStorage.setItem('mt5_rev_sim_email', res.user.email);
      window.localStorage.setItem('mt5_rev_sim_uid', res.user.id);
      window.localStorage.setItem('mt5_rev_sim_demo', '1');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to start demo mode');
    } finally {
      setSimBusy(false);
    }
  }

  async function handleSimulateTrade(direction: 'BUY' | 'SELL') {
    if (!token) return;
    setSimBusy(true);
    try {
      await apiFetch('/api/demo/simulate-trade', {
        method: 'POST',
        body: JSON.stringify({ direction, symbol: demoSymbol }),
      }, token);
      await loadOverview(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to simulate trade');
    } finally {
      setSimBusy(false);
    }
  }

  async function handleResetDemo() {
    if (!token) return;
    setSimBusy(true);
    try {
      await apiFetch('/api/demo/reset', { method: 'POST' }, token);
      await loadOverview(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset demo');
    } finally {
      setSimBusy(false);
    }
  }

  async function handleCreateConnection() {
    if (!token) return;
    try {
      const res = await apiFetch<{ apiToken: string }>('/api/mt5/connections', {
        method: 'POST',
        body: JSON.stringify({ terminalLabel }),
      }, token);
      setIssuedToken(res.apiToken);
      loadOverview(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create connection');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !settingsDraft) return;
    setSaveMessage('');
    try {
      await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(settingsDraft) }, token);
      setSaveMessage('Settings saved successfully.');
      loadOverview(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    }
  }

  async function handleExportCsv() {
    const res = await fetch(`${API_URL}/api/trades/export.csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mt5_simulator_trades.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8">
          <div className="mb-6 border-b border-slate-100 pb-4">
            <h1 className="text-lg font-semibold text-slate-900">MT5 Reverse Trading Simulator</h1>
            <p className="mt-1 text-sm text-slate-500">Sign in to connect MT5 terminals and analyze virtual strategy performance.</p>
          </div>
          <div className="mb-5 flex rounded-md border border-slate-200 bg-slate-50 p-1 text-sm">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`flex-1 rounded py-1.5 font-medium ${authMode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={`flex-1 rounded py-1.5 font-medium ${authMode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              Create Account
            </button>
          </div>
          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Full Name</label>
                <input
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  placeholder="Alex Mercer"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Email Address</label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="trader@example.com"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                placeholder="Minimum 8 characters"
              />
            </div>
            {authError && <p className="rounded bg-red-50 px-3 py-2 text-xs text-red-700">{authError}</p>}
            <button
              type="submit"
              className="w-full rounded-md bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              {authMode === 'login' ? 'Sign In to Dashboard' : 'Create Virtual Simulator Account'}
            </button>
          </form>
          <div className="mt-5 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={handleLaunchDemo}
              disabled={simBusy}
              className="w-full rounded-md border border-green-600 bg-green-50 py-2.5 text-sm font-semibold text-green-700 hover:bg-green-100 disabled:opacity-60"
            >
              {simBusy ? 'Starting Demo Engine...' : 'Launch Client Demo (No Database Needed)'}
            </button>
            <p className="mt-2 text-center text-[11px] text-slate-500">
              Runs the real virtual trading engine with paired Normal &amp; Reverse trades across EURUSD, XAUUSD &amp; US30.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const nm = data?.normalMetrics;
  const rm = data?.reverseMetrics;
  const equityData = data?.latestSession?.equityHistory || [];
  const connStatus = data?.connections?.[0]?.status || 'disconnected';
  const compareChartData = nm && rm ? [
    { name: 'Net P/L', Normal: nm.netProfit, Reverse: rm.netProfit },
    { name: 'Gross Profit', Normal: nm.grossProfit, Reverse: rm.grossProfit },
    { name: 'Gross Loss', Normal: nm.grossLoss, Reverse: rm.grossLoss },
    { name: 'Trading Costs', Normal: nm.totalTradingCosts, Reverse: rm.totalTradingCosts },
  ] : [];

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar */}
      <aside className={`${mobileMenu ? 'fixed inset-y-0 left-0 z-40 block' : 'hidden'} w-64 shrink-0 border-r border-slate-200 bg-white lg:block`}>
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <div>
            <div className="text-sm font-semibold text-slate-900">MT5 Reverse Sim</div>
            <div className="text-[11px] text-slate-500">Virtual Trading Analytics</div>
          </div>
          <button onClick={() => setMobileMenu(false)} className="lg:hidden">
            <X className="h-5 w-5 text-slate-500" />
          </button>
        </div>
        <nav className="space-y-0.5 p-3">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => { setActiveNav(key); setMobileMenu(false); }}
              className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                activeNav === key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="mt-4 border-t border-slate-200 p-4">
          <div className="truncate text-xs text-slate-500">{userEmail}</div>
          <button onClick={handleLogout} className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700">
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 overflow-x-hidden">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenu(true)} className="lg:hidden">
              <Menu className="h-5 w-5 text-slate-700" />
            </button>
            <h1 className="text-base font-semibold text-slate-900">
              {NAV_ITEMS.find((i) => i.key === activeNav)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {isDemoMode && (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                DEMO SIMULATION
              </span>
            )}
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              connStatus === 'connected' ? 'border-green-200 bg-green-50 text-green-700' :
              connStatus === 'syncing' ? 'border-amber-200 bg-amber-50 text-amber-700' :
              'border-slate-200 bg-slate-100 text-slate-600'
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connStatus === 'connected' ? 'bg-green-600' : connStatus === 'syncing' ? 'bg-amber-500' : 'bg-slate-400'}`} />
              MT5 {connStatus.toUpperCase()}
            </span>
            <button
              onClick={() => loadOverview(token)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-6 p-4 lg:p-8">
          {error && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          {activeNav === 'overview' && nm && rm && (
            <>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
                <KpiCard label="Normal Balance" value={fmtMoney(nm.endingBalance)} />
                <KpiCard label="Reverse Balance" value={fmtMoney(rm.endingBalance)} />
                <KpiCard label="Normal Net P/L" value={fmtMoney(nm.netProfit)} tone={nm.netProfit >= 0 ? 'pos' : 'neg'} />
                <KpiCard label="Reverse Net P/L" value={fmtMoney(rm.netProfit)} tone={rm.netProfit >= 0 ? 'pos' : 'neg'} />
                <KpiCard label="Total Trades" value={`${nm.totalTrades + rm.totalTrades}`} sub={`N:${nm.totalTrades} / R:${rm.totalTrades}`} />
                <KpiCard label="Open Positions" value={String(data?.openPositions.length || 0)} />
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-sm font-semibold text-slate-900">Equity Curve (Normal vs Reverse)</h2>
                  {equityData.length === 0 ? (
                    <div className="flex h-64 items-center justify-center text-sm text-slate-500">
                      No synced MT5 session data yet. Connect your MT5 EA or run a sync to populate the live equity curve.
                    </div>
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={equityData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="time" hide />
                          <YAxis tick={{ fontSize: 11 }} stroke="#64748b" />
                          <Tooltip />
                          <Legend />
                          <Line type="monotone" dataKey="normalEquity" name="Normal Equity" stroke="#0f172a" strokeWidth={2} dot={false} />
                          <Line type="monotone" dataKey="reverseEquity" name="Reverse Equity" stroke="#16a34a" strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-sm font-semibold text-slate-900">Normal vs Reverse Breakdown</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={compareChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#64748b" />
                        <YAxis tick={{ fontSize: 11 }} stroke="#64748b" />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="Normal" fill="#0f172a" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="Reverse" fill="#16a34a" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <MetricTable normal={nm} reverse={rm} />
            </>
          )}

          {activeNav === 'connection' && (
            <div className="space-y-6">
              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-slate-900">Generate MT5 Terminal API Token</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Use this token in your <code className="rounded bg-slate-100 px-1">ReverseSimulatorEA.mq5</code> inputs. Broker passwords are never stored.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <input
                    value={terminalLabel}
                    onChange={(e) => setTerminalLabel(e.target.value)}
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Terminal Label"
                  />
                  <button
                    onClick={handleCreateConnection}
                    className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                  >
                    Create Connection Token
                  </button>
                </div>
                {issuedToken && (
                  <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs">
                    <div className="font-semibold text-amber-900">Copy this token now (shown once):</div>
                    <code className="mt-1 block break-all font-mono text-slate-900">{issuedToken}</code>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Terminal</th>
                      <th className="px-4 py-3">Token Prefix</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Last Symbol</th>
                      <th className="px-4 py-3">Last Sync</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.connections || []).length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No MT5 terminals registered yet.</td></tr>
                    ) : data!.connections.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-medium">{c.terminalLabel}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600">{c.tokenPrefix}...</td>
                        <td className="px-4 py-2.5 capitalize">{c.status}</td>
                        <td className="px-4 py-2.5">{c.lastSymbol || '--'}</td>
                        <td className="px-4 py-2.5 text-slate-500">{c.lastSyncAt ? new Date(c.lastSyncAt).toLocaleString() : 'Never'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Recent Sync Logs</div>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Timestamp</th>
                      <th className="px-4 py-2.5">Endpoint</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Message</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.syncLogs || []).length === 0 ? (
                      <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No sync events recorded yet.</td></tr>
                    ) : data!.syncLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2 text-xs text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                        <td className="px-4 py-2 font-mono text-xs">{l.endpoint}</td>
                        <td className="px-4 py-2 text-xs font-semibold uppercase text-green-600">{l.status}</td>
                        <td className="px-4 py-2 text-xs text-slate-700">{l.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(activeNav === 'simulator' || activeNav === 'normal' || activeNav === 'reverse') && nm && rm && (
            <div className="space-y-6">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                Active signal engine currently uses the <strong>SAMPLE TEST STRATEGY</strong> (EMA Crossover + RSI + HTF filter). Replace <code className="font-mono">IStrategyRule</code> in <code className="font-mono">SignalEngine.mqh</code> when final client rules are provided.
              </div>
              {activeNav === 'simulator' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Interactive Demo Controls</span>
                    <select
                      value={demoSymbol}
                      onChange={(e) => setDemoSymbol(e.target.value as 'EURUSD' | 'XAUUSD' | 'US30')}
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-900"
                    >
                      <option value="EURUSD">EURUSD (Forex)</option>
                      <option value="XAUUSD">XAUUSD (Gold)</option>
                      <option value="US30">US30 (Index)</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleSimulateTrade('BUY')}
                      disabled={simBusy}
                      className="rounded-md bg-green-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                    >
                      Simulate V-BUY (Paired)
                    </button>
                    <button
                      onClick={() => handleSimulateTrade('SELL')}
                      disabled={simBusy}
                      className="rounded-md bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      Simulate V-SELL (Paired)
                    </button>
                    <button
                      onClick={handleResetDemo}
                      disabled={simBusy}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      Reset Demo
                    </button>
                  </div>
                </div>
              )}
              <div className="grid gap-4 md:grid-cols-3">
                <KpiCard label="Strategy Focus" value={activeNav.toUpperCase()} sub={data?.latestSession?.symbol || settingsDraft?.defaultSymbol || 'EURUSD'} />
                <KpiCard
                  label="Win Rate"
                  value={`${(activeNav === 'reverse' ? rm : nm).winRate.toFixed(1)}%`}
                  sub={`Profit Factor: ${(activeNav === 'reverse' ? rm : nm).profitFactor.toFixed(2)}`}
                />
                <KpiCard
                  label="Net P/L"
                  value={fmtMoney((activeNav === 'reverse' ? rm : nm).netProfit)}
                  tone={(activeNav === 'reverse' ? rm : nm).netProfit >= 0 ? 'pos' : 'neg'}
                />
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Recent Signals</div>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-4 py-2.5">Strategy</th>
                      <th className="px-4 py-2.5">Symbol</th>
                      <th className="px-4 py-2.5">Direction</th>
                      <th className="px-4 py-2.5 text-right">Entry</th>
                      <th className="px-4 py-2.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.signals || []).filter((s) => activeNav === 'simulator' || s.strategyTag.toLowerCase() === activeNav).length === 0 ? (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No signals recorded yet.</td></tr>
                    ) : (data?.signals || [])
                      .filter((s) => activeNav === 'simulator' || s.strategyTag.toLowerCase() === activeNav)
                      .map((s) => (
                        <tr key={s.signalId}>
                          <td className="px-4 py-2 text-xs text-slate-500">{s.timestamp}</td>
                          <td className="px-4 py-2 font-medium">{s.strategyTag}</td>
                          <td className="px-4 py-2">{s.symbol}</td>
                          <td className={`px-4 py-2 font-semibold ${s.direction === 'BUY' ? 'text-green-600' : 'text-red-600'}`}>{s.direction}</td>
                          <td className="px-4 py-2 text-right tabular-nums">{s.entryPrice}</td>
                          <td className="px-4 py-2 text-xs text-slate-600">{s.reason}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(activeNav === 'comparison' || activeNav === 'analytics') && nm && rm && (
            <div className="space-y-6">
              <MetricTable normal={nm} reverse={rm} />
              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <h2 className="mb-4 text-sm font-semibold text-slate-900">Cost-Adjusted Comparison</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={compareChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Normal" fill="#0f172a" />
                      <Bar dataKey="Reverse" fill="#16a34a" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {activeNav === 'positions' && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Ticket</th>
                    <th className="px-4 py-3">Strategy</th>
                    <th className="px-4 py-3">Symbol</th>
                    <th className="px-4 py-3">Direction</th>
                    <th className="px-4 py-3 text-right">Volume</th>
                    <th className="px-4 py-3 text-right">Open</th>
                    <th className="px-4 py-3 text-right">Floating P/L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.openPositions || []).length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No open virtual positions.</td></tr>
                  ) : data!.openPositions.map((p) => (
                    <tr key={p.ticket}>
                      <td className="px-4 py-2.5 tabular-nums">{p.ticket}</td>
                      <td className="px-4 py-2.5 font-medium">{p.strategyTag}</td>
                      <td className="px-4 py-2.5">{p.symbol}</td>
                      <td className={`px-4 py-2.5 font-semibold ${p.direction === 'BUY' ? 'text-green-600' : 'text-red-600'}`}>{p.direction}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{p.volume}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{p.openPrice}</td>
                      <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${p.floatingPL >= 0 ? 'text-green-600' : 'text-red-600'}`}>{fmtMoney(p.floatingPL)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeNav === 'history' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-1 rounded-md border border-slate-200 bg-white p-1 text-xs font-medium">
                  {(['ALL', 'NORMAL', 'REVERSE'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setHistoryFilter(f)}
                      className={`rounded px-3 py-1 ${historyFilter === f ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> Export Trades CSV
                </button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Ticket</th>
                      <th className="px-4 py-3">Strategy</th>
                      <th className="px-4 py-3">Symbol</th>
                      <th className="px-4 py-3">Dir</th>
                      <th className="px-4 py-3 text-right">Lots</th>
                      <th className="px-4 py-3 text-right">Gross</th>
                      <th className="px-4 py-3 text-right">Costs</th>
                      <th className="px-4 py-3 text-right">Net P/L</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3">Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.recentTrades || []).filter((t) => historyFilter === 'ALL' || t.strategyTag === historyFilter).length === 0 ? (
                      <tr><td colSpan={10} className="px-4 py-6 text-center text-slate-500">No closed virtual trades yet.</td></tr>
                    ) : (data?.recentTrades || [])
                      .filter((t) => historyFilter === 'ALL' || t.strategyTag === historyFilter)
                      .map((t) => (
                      <tr key={`${t.ticket}-${t.strategyTag}`}>
                        <td className="px-4 py-2 tabular-nums">{t.ticket}</td>
                        <td className="px-4 py-2 font-medium">{t.strategyTag}</td>
                        <td className="px-4 py-2">{t.symbol}</td>
                        <td className={`px-4 py-2 font-semibold ${t.direction === 'BUY' ? 'text-green-600' : 'text-red-600'}`}>{t.direction}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{t.volume}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{fmtMoney(t.grossPL)}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-slate-500">{fmtMoney(t.commission + t.slippageCost)}</td>
                        <td className={`px-4 py-2 text-right font-semibold tabular-nums ${t.netPL >= 0 ? 'text-green-600' : 'text-red-600'}`}>{fmtMoney(t.netPL)}</td>
                        <td className="px-4 py-2 text-xs text-slate-600">{t.closeReason}</td>
                        <td className="px-4 py-2 text-xs">{t.runMode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeNav === 'reports' && (
            <div className="rounded-lg border border-slate-200 bg-white p-6">
              <h2 className="text-sm font-semibold text-slate-900">Reports & CSV Exports</h2>
              <p className="mt-1 text-sm text-slate-600">Download full virtual execution histories separating Forward Simulation and Strategy Tester Backtests.</p>
              <button
                onClick={handleExportCsv}
                className="mt-4 inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Download className="h-4 w-4" /> Download CSV Report
              </button>
            </div>
          )}

          {(activeNav === 'risk' || activeNav === 'settings') && settingsDraft && (
            <div className="space-y-6">
              {activeNav === 'risk' && nm && rm && (
                <div className="grid gap-4 md:grid-cols-2">
                  {[
                    { label: 'Normal Max Drawdown Utilization', pct: nm.maxDrawdownPct, limit: settingsDraft.maxDrawdownPercent },
                    { label: 'Reverse Max Drawdown Utilization', pct: rm.maxDrawdownPct, limit: settingsDraft.maxDrawdownPercent },
                  ].map((item) => {
                    const ratio = item.limit > 0 ? Math.min(100, (item.pct / item.limit) * 100) : 0;
                    return (
                      <div key={item.label} className="rounded-lg border border-slate-200 bg-white p-4">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                          <span>{item.label}</span>
                          <span className="tabular-nums text-slate-900">{item.pct.toFixed(2)}% / {item.limit.toFixed(1)}%</span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${ratio > 75 ? 'bg-red-600' : ratio > 40 ? 'bg-amber-500' : 'bg-green-600'}`}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            <form onSubmit={handleSaveSettings} className="rounded-lg border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">
                {activeNav === 'risk' ? 'Risk Management Settings' : 'Simulator Configuration & Presets'}
              </h2>
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Initial Capital</label>
                  <input type="number" value={settingsDraft.initialCapital} onChange={(e) => setSettingsDraft({ ...settingsDraft, initialCapital: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Symbol</label>
                  <input value={settingsDraft.defaultSymbol} onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultSymbol: e.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Timeframe</label>
                  <select value={settingsDraft.defaultTimeframe} onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultTimeframe: e.target.value as 'M5' | 'M15' | 'H1' })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
                    <option value="M5">M5</option>
                    <option value="M15">M15</option>
                    <option value="H1">H1</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Lot Size</label>
                  <input type="number" step="0.01" value={settingsDraft.lotSize} onChange={(e) => setSettingsDraft({ ...settingsDraft, lotSize: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Risk % per Trade</label>
                  <input type="number" step="0.1" value={settingsDraft.riskPercent} onChange={(e) => setSettingsDraft({ ...settingsDraft, riskPercent: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Max Open Positions</label>
                  <input type="number" value={settingsDraft.maxOpenPositions} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxOpenPositions: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Stop Loss (Points)</label>
                  <input type="number" value={settingsDraft.stopLossPoints} onChange={(e) => setSettingsDraft({ ...settingsDraft, stopLossPoints: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Take Profit (Points)</label>
                  <input type="number" value={settingsDraft.takeProfitPoints} onChange={(e) => setSettingsDraft({ ...settingsDraft, takeProfitPoints: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Max Daily Loss (%)</label>
                  <input type="number" step="0.1" value={settingsDraft.maxDailyLossPercent} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxDailyLossPercent: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Spread (Points)</label>
                  <input type="number" value={settingsDraft.spreadPoints} onChange={(e) => setSettingsDraft({ ...settingsDraft, spreadPoints: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Commission / Lot RT ($)</label>
                  <input type="number" step="0.1" value={settingsDraft.commissionPerLot} onChange={(e) => setSettingsDraft({ ...settingsDraft, commissionPerLot: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Slippage (Points)</label>
                  <input type="number" step="0.5" value={settingsDraft.slippagePoints} onChange={(e) => setSettingsDraft({ ...settingsDraft, slippagePoints: Number(e.target.value) })} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              {saveMessage && <p className="mt-4 text-xs font-medium text-green-600">{saveMessage}</p>}
              <button type="submit" className="mt-5 rounded-md bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800">
                Save Configuration
              </button>
            </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
