export const API_URL = process.env.NEXT_PUBLIC_API_URL || '';
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || '';

export function isRemoteBackendConfigured(): boolean {
  if (API_URL) return true;
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    return h === 'localhost' || h === '127.0.0.1';
  }
  return false;
}

function getEffectiveApiUrl(): string {
  if (API_URL) return API_URL;
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:4000';
  }
  return '';
}

export function getEffectiveWsUrl(): string {
  if (WS_URL) return WS_URL;
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'ws://localhost:4000/ws';
  }
  return '';
}

export interface Metrics {
  strategyTag: 'NORMAL' | 'REVERSE';
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakEvenTrades: number;
  winRate: number;
  grossProfit: number;
  grossLoss: number;
  netProfit: number;
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  riskRewardRatio: number;
  expectancy: number;
  largestWin: number;
  largestLoss: number;
  maxDrawdown: number;
  maxDrawdownPct: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  totalCommission: number;
  totalSwap: number;
  totalSlippageCost: number;
  totalTradingCosts: number;
  endingBalance: number;
  endingEquity: number;
}

export interface TradeRecord {
  ticket: number;
  strategyTag: 'NORMAL' | 'REVERSE';
  signalId: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  volume: number;
  openPrice: number;
  closePrice: number;
  grossPL: number;
  commission: number;
  swap: number;
  slippageCost: number;
  netPL: number;
  balanceAfter: number;
  closeReason: string;
  runMode: 'FORWARD' | 'BACKTEST';
  closeTime: number;
}

export interface SignalRecord {
  signalId: string;
  strategyTag: 'NORMAL' | 'REVERSE';
  symbol: string;
  timeframe: string;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  reason: string;
  isSample: boolean;
  timestamp: string;
}

export interface ConnectionRecord {
  id: string;
  terminalLabel: string;
  tokenPrefix: string;
  status: 'connected' | 'disconnected' | 'syncing' | 'error';
  lastSymbol: string;
  lastSyncAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface SettingsRecord {
  initialCapital: number;
  accountCurrency: string;
  defaultSymbol: string;
  defaultTimeframe: 'M5' | 'M15' | 'H1';
  defaultStrategyMode: 'NORMAL' | 'REVERSE' | 'BOTH';
  reverseLogicMode: 'DIRECT_REVERSE' | 'STRATEGY_REVERSE';
  lotSize: number;
  riskPercent: number;
  stopLossPoints: number;
  takeProfitPoints: number;
  trailingStopPoints: number;
  spreadPoints: number;
  commissionPerLot: number;
  slippagePoints: number;
  maxDailyLossPercent: number;
  maxDrawdownPercent: number;
  maxOpenPositions: number;
}

export interface OverviewResponse {
  normalMetrics: Metrics;
  reverseMetrics: Metrics;
  latestSession: {
    sessionId: string;
    symbol: string;
    strategyMode: string;
    reverseLogicMode: string;
    runMode: string;
    status: string;
    updatedAt: string;
    normal?: { balance: number; equity: number; netProfit: number; totalTrades: number; winRate: number; profitFactor: number; maxDrawdownPct: number; openPositions: number };
    reverse?: { balance: number; equity: number; netProfit: number; totalTrades: number; winRate: number; profitFactor: number; maxDrawdownPct: number; openPositions: number };
    equityHistory: Array<{ time: string; normalEquity: number; reverseEquity: number }>;
  } | null;
  connections: ConnectionRecord[];
  openPositions: Array<{
    ticket: number;
    strategyTag: 'NORMAL' | 'REVERSE';
    symbol: string;
    direction: 'BUY' | 'SELL';
    volume: number;
    openPrice: number;
    currentPrice: number;
    stopLoss: number;
    takeProfit: number;
    floatingPL: number;
  }>;
  recentTrades: TradeRecord[];
  signals: SignalRecord[];
  syncLogs: Array<{ id: string; sessionId: string; endpoint: string; status: string; message: string; createdAt: string }>;
  settings: SettingsRecord;
}

// ============================================================================
// Standalone Client-Side Virtual Engine Fallback (for Vercel static demo!)
// Used ONLY when no backend API URL is configured (e.g. *.vercel.app preview)
// ============================================================================
const CLOUD_STORE_KEY = 'mt5_rev_sim_cloud_demo_v1';

function buildInitialCloudOverview(): OverviewResponse {
  const nowIso = new Date().toISOString();
  const baseSec = Math.floor(Date.now() / 1000);
  const trades: TradeRecord[] = [
    { ticket: 100001, strategyTag: 'NORMAL', signalId: 'D1', symbol: 'EURUSD', direction: 'BUY', volume: 0.2, openPrice: 1.0612, closePrice: 1.0642, grossPL: 60, commission: 1.4, swap: 0, slippageCost: 0.8, netPL: 58.6, balanceAfter: 10058.6, closeReason: 'TAKE_PROFIT', runMode: 'FORWARD', closeTime: baseSec - 7200 },
    { ticket: 200001, strategyTag: 'REVERSE', signalId: 'D1R', symbol: 'EURUSD', direction: 'SELL', volume: 0.2, openPrice: 1.0612, closePrice: 1.0642, grossPL: -60, commission: 1.4, swap: 0, slippageCost: 0.8, netPL: -61.4, balanceAfter: 9938.6, closeReason: 'STOP_LOSS', runMode: 'FORWARD', closeTime: baseSec - 7200 },
    { ticket: 100002, strategyTag: 'NORMAL', signalId: 'D2', symbol: 'XAUUSD', direction: 'BUY', volume: 0.1, openPrice: 2624.5, closePrice: 2631.2, grossPL: 67, commission: 0.7, swap: 0, slippageCost: 0.4, netPL: 66.3, balanceAfter: 10124.9, closeReason: 'TAKE_PROFIT', runMode: 'FORWARD', closeTime: baseSec - 3600 },
    { ticket: 200002, strategyTag: 'REVERSE', signalId: 'D2R', symbol: 'XAUUSD', direction: 'SELL', volume: 0.1, openPrice: 2624.5, closePrice: 2631.2, grossPL: -67, commission: 0.7, swap: 0, slippageCost: 0.4, netPL: -67.7, balanceAfter: 9870.9, closeReason: 'STOP_LOSS', runMode: 'FORWARD', closeTime: baseSec - 3600 },
  ];
  const settings: SettingsRecord = {
    initialCapital: 10000, accountCurrency: 'USD', defaultSymbol: 'EURUSD', defaultTimeframe: 'H1',
    defaultStrategyMode: 'BOTH', reverseLogicMode: 'DIRECT_REVERSE', lotSize: 0.2, riskPercent: 1,
    stopLossPoints: 250, takeProfitPoints: 500, trailingStopPoints: 0, spreadPoints: 12,
    commissionPerLot: 7, slippagePoints: 4, maxDailyLossPercent: 5, maxDrawdownPercent: 20, maxOpenPositions: 5,
  };
  return recomputeCloud({
    normalMetrics: emptyMetrics('NORMAL'),
    reverseMetrics: emptyMetrics('REVERSE'),
    latestSession: {
      sessionId: 'VERCEL_DEMO_LIVE',
      symbol: 'EURUSD',
      strategyMode: 'BOTH',
      reverseLogicMode: 'DIRECT_REVERSE',
      runMode: 'FORWARD',
      status: 'connected',
      updatedAt: nowIso,
      equityHistory: [
        { time: new Date(Date.now() - 86400000 * 3).toISOString(), normalEquity: 10000, reverseEquity: 10000 },
        { time: new Date(Date.now() - 86400000 * 2).toISOString(), normalEquity: 10058.6, reverseEquity: 9938.6 },
        { time: new Date(Date.now() - 86400000).toISOString(), normalEquity: 10124.9, reverseEquity: 9870.9 },
      ],
    },
    connections: [{
      id: 'cloud-demo-1',
      terminalLabel: 'MT5-Cloud-Demo',
      tokenPrefix: 'mt5cloud_sim',
      status: 'connected',
      lastSymbol: 'EURUSD / XAUUSD / BTCUSD',
      lastSyncAt: nowIso,
      lastError: null,
      createdAt: nowIso,
    }],
    openPositions: [
      { ticket: 400001, strategyTag: 'NORMAL', symbol: 'EURUSD', direction: 'BUY', volume: 0.2, openPrice: 1.0615, currentPrice: 1.0618, stopLoss: 1.059, takeProfit: 1.0665, floatingPL: 6 },
      { ticket: 400002, strategyTag: 'REVERSE', symbol: 'EURUSD', direction: 'SELL', volume: 0.2, openPrice: 1.0615, currentPrice: 1.0618, stopLoss: 1.064, takeProfit: 1.0565, floatingPL: -6 },
    ],
    recentTrades: trades,
    signals: [
      { signalId: 'D2', strategyTag: 'NORMAL', symbol: 'XAUUSD', timeframe: 'H1', direction: 'BUY', entryPrice: 2624.5, reason: '[DEMO] Sample EMA(9/21) bull cross + RSI + HTF', isSample: true, timestamp: nowIso },
      { signalId: 'D2R', strategyTag: 'REVERSE', symbol: 'XAUUSD', timeframe: 'H1', direction: 'SELL', entryPrice: 2624.5, reason: '[DEMO] DIRECT_REVERSE(SELL from Normal BUY)', isSample: true, timestamp: nowIso },
    ],
    syncLogs: [{ id: 'log-1', sessionId: 'VERCEL_DEMO_LIVE', endpoint: 'browser-engine', status: 'ok', message: 'Running standalone virtual engine in browser with live Binance WS ticks', createdAt: nowIso }],
    settings,
  });
}

function emptyMetrics(tag: 'NORMAL' | 'REVERSE'): Metrics {
  return {
    strategyTag: tag, totalTrades: 0, winningTrades: 0, losingTrades: 0, breakEvenTrades: 0,
    winRate: 0, grossProfit: 0, grossLoss: 0, netProfit: 0, profitFactor: 0, avgWin: 0, avgLoss: 0,
    riskRewardRatio: 0, expectancy: 0, largestWin: 0, largestLoss: 0, maxDrawdown: 0, maxDrawdownPct: 0,
    maxConsecutiveWins: 0, maxConsecutiveLosses: 0, totalCommission: 0, totalSwap: 0, totalSlippageCost: 0,
    totalTradingCosts: 0, endingBalance: 10000, endingEquity: 10000,
  };
}

function recomputeCloud(state: OverviewResponse): OverviewResponse {
  const calc = (tag: 'NORMAL' | 'REVERSE'): Metrics => {
    const list = state.recentTrades.filter((t) => t.strategyTag === tag);
    let wins = 0, losses = 0, gp = 0, gl = 0, net = 0, comm = 0, slip = 0;
    let bal = state.settings.initialCapital;
    let peak = bal, maxDD = 0, maxDDPct = 0;
    for (const t of list) {
      net += t.netPL; comm += t.commission; slip += t.slippageCost; bal += t.netPL;
      if (bal > peak) peak = bal;
      const dd = peak - bal;
      if (dd > maxDD) maxDD = dd;
      if (peak > 0 && (dd / peak) * 100 > maxDDPct) maxDDPct = (dd / peak) * 100;
      if (t.netPL > 0) { wins++; gp += t.netPL; } else if (t.netPL < 0) { losses++; gl += Math.abs(t.netPL); }
    }
    const n = list.length;
    return {
      ...emptyMetrics(tag),
      totalTrades: n, winningTrades: wins, losingTrades: losses,
      winRate: n ? Number(((wins / n) * 100).toFixed(2)) : 0,
      grossProfit: Number(gp.toFixed(2)), grossLoss: Number(gl.toFixed(2)), netProfit: Number(net.toFixed(2)),
      profitFactor: gl > 0 ? Number((gp / gl).toFixed(2)) : gp > 0 ? 999.99 : 0,
      maxDrawdown: Number(maxDD.toFixed(2)), maxDrawdownPct: Number(maxDDPct.toFixed(2)),
      totalCommission: Number(comm.toFixed(2)), totalSlippageCost: Number(slip.toFixed(2)),
      totalTradingCosts: Number((comm + slip).toFixed(2)),
      endingBalance: Number(bal.toFixed(2)), endingEquity: Number(bal.toFixed(2)),
    };
  };
  state.normalMetrics = calc('NORMAL');
  state.reverseMetrics = calc('REVERSE');
  if (state.latestSession) {
    state.latestSession.normal = {
      balance: state.normalMetrics.endingBalance, equity: state.normalMetrics.endingEquity,
      netProfit: state.normalMetrics.netProfit, totalTrades: state.normalMetrics.totalTrades,
      winRate: state.normalMetrics.winRate, profitFactor: state.normalMetrics.profitFactor,
      maxDrawdownPct: state.normalMetrics.maxDrawdownPct, openPositions: state.openPositions.filter((p) => p.strategyTag === 'NORMAL').length,
    };
    state.latestSession.reverse = {
      balance: state.reverseMetrics.endingBalance, equity: state.reverseMetrics.endingEquity,
      netProfit: state.reverseMetrics.netProfit, totalTrades: state.reverseMetrics.totalTrades,
      winRate: state.reverseMetrics.winRate, profitFactor: state.reverseMetrics.profitFactor,
      maxDrawdownPct: state.reverseMetrics.maxDrawdownPct, openPositions: state.openPositions.filter((p) => p.strategyTag === 'REVERSE').length,
    };
  }
  return state;
}

function loadCloudStore(): OverviewResponse {
  if (typeof window === 'undefined') return buildInitialCloudOverview();
  try {
    const raw = window.localStorage.getItem(CLOUD_STORE_KEY);
    if (raw) return recomputeCloud(JSON.parse(raw) as OverviewResponse);
  } catch { /* ignore */ }
  const init = buildInitialCloudOverview();
  window.localStorage.setItem(CLOUD_STORE_KEY, JSON.stringify(init));
  return init;
}

function saveCloudStore(s: OverviewResponse): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(CLOUD_STORE_KEY, JSON.stringify(s));
  }
}

function handleCloudFallback<T>(path: string, options: RequestInit): T {
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const state = loadCloudStore();

  if (path === '/api/demo/bootstrap' || path === '/api/auth/login' || path === '/api/auth/register') {
    return { token: 'cloud-demo-token', user: { id: 'cloud-demo-user', email: body.email || 'demo@mt5simulator.local', fullName: body.fullName || 'Client Demo', isDemo: true } } as T;
  }
  if (path === '/api/dashboard/overview') {
    return state as T;
  }
  if (path === '/api/market/quotes') {
    return { quotes: [] } as T;
  }
  if (path === '/api/demo/add-funds') {
    const amt = Number(body.amount || 0);
    state.settings.initialCapital = Number((state.settings.initialCapital + amt).toFixed(2));
    saveCloudStore(recomputeCloud(state));
    return { ok: true, initialCapital: state.settings.initialCapital } as T;
  }
  if (path === '/api/demo/open-position') {
    const sym = String(body.symbol || 'EURUSD');
    const dir = (body.direction === 'SELL' ? 'SELL' : 'BUY') as 'BUY' | 'SELL';
    const vol = Number(body.volume || 0.2);
    const mode = body.mode || 'BOTH';
    const base = sym === 'BTCUSD' ? 94250 : sym === 'ETHUSD' ? 3420 : sym === 'XAUUSD' ? 2631 : sym === 'US30' ? 42350 : 1.0618;
    const tkt = Math.floor(400000 + Math.random() * 90000);
    if (mode === 'NORMAL' || mode === 'BOTH') state.openPositions.unshift({ ticket: tkt, strategyTag: 'NORMAL', symbol: sym, direction: dir, volume: vol, openPrice: base, currentPrice: base, stopLoss: 0, takeProfit: 0, floatingPL: 0 });
    if (mode === 'REVERSE' || mode === 'BOTH') state.openPositions.unshift({ ticket: tkt + 1, strategyTag: 'REVERSE', symbol: sym, direction: dir === 'BUY' ? 'SELL' : 'BUY', volume: vol, openPrice: base, currentPrice: base, stopLoss: 0, takeProfit: 0, floatingPL: 0 });
    saveCloudStore(recomputeCloud(state));
    return { ok: true } as T;
  }
  if (path === '/api/demo/close-position') {
    const idx = state.openPositions.findIndex((p) => p.ticket === Number(body.ticket));
    if (idx >= 0) {
      const p = state.openPositions[idx];
      const comm = Number((7 * p.volume).toFixed(2));
      const net = Number((p.floatingPL - comm).toFixed(2));
      state.recentTrades.unshift({
        ticket: p.ticket, strategyTag: p.strategyTag, signalId: `CL_${p.ticket}`, symbol: p.symbol,
        direction: p.direction, volume: p.volume, openPrice: p.openPrice, closePrice: p.currentPrice,
        grossPL: p.floatingPL, commission: comm, swap: 0, slippageCost: 0, netPL: net,
        balanceAfter: state.settings.initialCapital + net, closeReason: 'MANUAL_CLOSE', runMode: 'FORWARD',
        closeTime: Math.floor(Date.now() / 1000),
      });
      state.openPositions.splice(idx, 1);
      saveCloudStore(recomputeCloud(state));
    }
    return { ok: true } as T;
  }
  if (path === '/api/demo/close-all') {
    for (const p of state.openPositions) {
      const comm = Number((7 * p.volume).toFixed(2));
      const net = Number((p.floatingPL - comm).toFixed(2));
      state.recentTrades.unshift({
        ticket: p.ticket, strategyTag: p.strategyTag, signalId: `CL_${p.ticket}`, symbol: p.symbol,
        direction: p.direction, volume: p.volume, openPrice: p.openPrice, closePrice: p.currentPrice,
        grossPL: p.floatingPL, commission: comm, swap: 0, slippageCost: 0, netPL: net,
        balanceAfter: state.settings.initialCapital + net, closeReason: 'CLOSE_ALL', runMode: 'FORWARD',
        closeTime: Math.floor(Date.now() / 1000),
      });
    }
    state.openPositions = [];
    saveCloudStore(recomputeCloud(state));
    return { ok: true } as T;
  }
  if (path === '/api/demo/reset') {
    const fresh = buildInitialCloudOverview();
    saveCloudStore(fresh);
    return { ok: true } as T;
  }
  if (path === '/api/settings' && options.method === 'PUT') {
    state.settings = { ...state.settings, ...body };
    saveCloudStore(recomputeCloud(state));
    return { settings: state.settings } as T;
  }
  if (path === '/api/mt5/connections' && options.method === 'POST') {
    return { apiToken: `mt5cloud_${Date.now().toString(36)}` } as T;
  }
  return { ok: true } as T;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const base = getEffectiveApiUrl();
  if (!base) {
    return handleCloudFallback<T>(path, options);
  }
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${base}${path}`, { ...options, headers });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(typeof body.error === 'string' ? body.error : `Request failed (${res.status})`);
    }
    return body as T;
  } catch (err) {
    // Graceful cloud fallback if remote backend is offline
    if (!API_URL) return handleCloudFallback<T>(path, options);
    throw err;
  }
}
