import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { PerformanceMetrics, StrategySignal, VirtualPosition, VirtualTradeRecord } from '../services/simulationEngine';

export interface UserRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  createdAt: string;
}

export interface Mt5ConnectionRecord {
  id: string;
  userId: string;
  terminalLabel: string;
  tokenHash: string;
  tokenPrefix: string;
  status: 'connected' | 'disconnected' | 'syncing' | 'error';
  lastSymbol: string;
  lastSyncAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface SessionSnapshot {
  sessionId: string;
  userId: string;
  symbol: string;
  strategyMode: 'NORMAL' | 'REVERSE' | 'BOTH';
  reverseLogicMode: 'DIRECT_REVERSE' | 'STRATEGY_REVERSE';
  runMode: 'FORWARD' | 'BACKTEST';
  status: string;
  updatedAt: string;
  normal: {
    balance: number;
    equity: number;
    netProfit: number;
    totalTrades: number;
    winRate: number;
    profitFactor: number;
    maxDrawdownPct: number;
    openPositions: number;
  };
  reverse: {
    balance: number;
    equity: number;
    netProfit: number;
    totalTrades: number;
    winRate: number;
    profitFactor: number;
    maxDrawdownPct: number;
    openPositions: number;
  };
  equityHistory: Array<{ time: string; normalEquity: number; reverseEquity: number }>;
}

export interface SyncLogRecord {
  id: string;
  userId: string;
  sessionId: string;
  endpoint: string;
  status: 'ok' | 'retry' | 'error';
  message: string;
  createdAt: string;
}

export interface UserSettingsRecord {
  userId: string;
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
  updatedAt: string;
}

export interface StoreSchema {
  users: UserRecord[];
  connections: Mt5ConnectionRecord[];
  sessions: SessionSnapshot[];
  signals: Array<StrategySignal & { userId: string; sessionId: string }>;
  positions: Array<VirtualPosition & { userId: string; sessionId: string }>;
  trades: Array<VirtualTradeRecord & { userId: string; sessionId: string }>;
  syncLogs: SyncLogRecord[];
  settings: UserSettingsRecord[];
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export class LocalStore {
  private readonly filePath: string;
  public data: StoreSchema;

  constructor(customPath?: string) {
    this.filePath = customPath || process.env.DATA_STORE_PATH || path.join(process.cwd(), 'data', 'simulator_store.json');
    this.data = this.emptyState();
    this.load();
  }

  private emptyState(): StoreSchema {
    return {
      users: [],
      connections: [],
      sessions: [],
      signals: [],
      positions: [],
      trades: [],
      syncLogs: [],
      settings: [],
    };
  }

  load(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this.data = { ...this.emptyState(), ...JSON.parse(raw) };
      }
    } catch {
      this.data = this.emptyState();
    }
  }

  save(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }

  getOrCreateSettings(userId: string): UserSettingsRecord {
    let s = this.data.settings.find((item) => item.userId === userId);
    if (!s) {
      s = {
        userId,
        initialCapital: 10000,
        accountCurrency: 'USD',
        defaultSymbol: 'EURUSD',
        defaultTimeframe: 'M15',
        defaultStrategyMode: 'BOTH',
        reverseLogicMode: 'DIRECT_REVERSE',
        lotSize: 0.1,
        riskPercent: 1.0,
        stopLossPoints: 300,
        takeProfitPoints: 600,
        trailingStopPoints: 0,
        spreadPoints: 15,
        commissionPerLot: 7.0,
        slippagePoints: 5.0,
        maxDailyLossPercent: 5.0,
        maxDrawdownPercent: 20.0,
        maxOpenPositions: 3,
        updatedAt: new Date().toISOString(),
      };
      this.data.settings.push(s);
      this.save();
    }
    return s;
  }

  computeMetricsFromTrades(userId: string, strategy: 'NORMAL' | 'REVERSE'): PerformanceMetrics {
    const trades = this.data.trades.filter((t) => t.userId === userId && t.strategyTag === strategy);
    const settings = this.getOrCreateSettings(userId);
    let wins = 0;
    let losses = 0;
    let be = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let netProfit = 0;
    let largestWin = 0;
    let largestLoss = 0;
    let comm = 0;
    let swap = 0;
    let slip = 0;
    let cw = 0;
    let cl = 0;
    let maxCW = 0;
    let maxCL = 0;
    let equity = settings.initialCapital;
    let peak = settings.initialCapital;
    let maxDD = 0;
    let maxDDPct = 0;

    for (const tr of trades) {
      netProfit += tr.netPL;
      comm += tr.commission;
      swap += tr.swap;
      slip += tr.slippageCost;
      equity += tr.netPL;
      if (equity > peak) peak = equity;
      const dd = peak - equity;
      if (dd > maxDD) maxDD = dd;
      if (peak > 0 && (dd / peak) * 100 > maxDDPct) maxDDPct = (dd / peak) * 100;

      if (tr.netPL > 0.0001) {
        wins++;
        grossProfit += tr.netPL;
        if (tr.netPL > largestWin) largestWin = tr.netPL;
        cw++;
        cl = 0;
        if (cw > maxCW) maxCW = cw;
      } else if (tr.netPL < -0.0001) {
        losses++;
        grossLoss += Math.abs(tr.netPL);
        if (tr.netPL < largestLoss) largestLoss = tr.netPL;
        cl++;
        cw = 0;
        if (cl > maxCL) maxCL = cl;
      } else {
        be++;
        cw = 0;
        cl = 0;
      }
    }

    const total = trades.length;
    const avgWin = wins > 0 ? grossProfit / wins : 0;
    const avgLoss = losses > 0 ? grossLoss / losses : 0;

    return {
      strategyTag: strategy,
      totalTrades: total,
      winningTrades: wins,
      losingTrades: losses,
      breakEvenTrades: be,
      winRate: total > 0 ? Number(((wins / total) * 100).toFixed(2)) : 0,
      grossProfit: Number(grossProfit.toFixed(2)),
      grossLoss: Number(grossLoss.toFixed(2)),
      netProfit: Number(netProfit.toFixed(2)),
      profitFactor: grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 999.99 : 0,
      avgWin: Number(avgWin.toFixed(2)),
      avgLoss: Number(avgLoss.toFixed(2)),
      riskRewardRatio: avgLoss > 0 ? Number((avgWin / avgLoss).toFixed(2)) : 0,
      expectancy: total > 0 ? Number((netProfit / total).toFixed(2)) : 0,
      largestWin: Number(largestWin.toFixed(2)),
      largestLoss: Number(largestLoss.toFixed(2)),
      maxDrawdown: Number(maxDD.toFixed(2)),
      maxDrawdownPct: Number(maxDDPct.toFixed(2)),
      maxConsecutiveWins: maxCW,
      maxConsecutiveLosses: maxCL,
      totalCommission: Number(comm.toFixed(2)),
      totalSwap: Number(swap.toFixed(2)),
      totalSlippageCost: Number(slip.toFixed(2)),
      totalTradingCosts: Number((comm + slip + Math.max(0, -swap)).toFixed(2)),
      endingBalance: Number(equity.toFixed(2)),
      endingEquity: Number(equity.toFixed(2)),
    };
  }
}
