export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:4000/ws';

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

export async function apiFetch<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof body.error === 'string' ? body.error : `Request failed (${res.status})`);
  }
  return body as T;
}
