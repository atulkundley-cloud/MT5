// ============================================================================
// MT5 Reverse Simulator — Core Virtual Trading & Reverse Strategy Engine (TS)
// Mirrors the exact MQL5 math in VirtualTrading.mqh, ReverseEngine.mqh,
// MarketDataManager.mqh, RiskManager.mqh, and PerformanceEngine.mqh.
// ZERO real broker orders are ever placed.
// ============================================================================

export type StrategyTag = 'NORMAL' | 'REVERSE';
export type SignalDirection = 'BUY' | 'SELL' | 'NONE';
export type ReverseLogicMode = 'DIRECT_REVERSE' | 'STRATEGY_REVERSE';
export type StrategyExecutionMode = 'NORMAL' | 'REVERSE' | 'BOTH';
export type LotMode = 'FIXED' | 'RISK_PERCENT';
export type RunMode = 'FORWARD' | 'BACKTEST';

export interface SymbolSpec {
  symbol: string;
  digits: number;
  point: number;
  tickSize: number;
  tickValueProfit: number;
  tickValueLoss: number;
  contractSize: number;
  volumeMin: number;
  volumeMax: number;
  volumeStep: number;
  stopsLevelPoints: number;
  swapLong: number;
  swapShort: number;
}

export const INSTRUMENT_SPECS: Record<string, SymbolSpec> = {
  EURUSD: {
    symbol: 'EURUSD',
    digits: 5,
    point: 0.00001,
    tickSize: 0.00001,
    tickValueProfit: 1.0,
    tickValueLoss: 1.0,
    contractSize: 100000,
    volumeMin: 0.01,
    volumeMax: 100,
    volumeStep: 0.01,
    stopsLevelPoints: 10,
    swapLong: -6.5,
    swapShort: 1.2,
  },
  XAUUSD: {
    symbol: 'XAUUSD',
    digits: 2,
    point: 0.01,
    tickSize: 0.01,
    tickValueProfit: 1.0,
    tickValueLoss: 1.0,
    contractSize: 100,
    volumeMin: 0.01,
    volumeMax: 50,
    volumeStep: 0.01,
    stopsLevelPoints: 50,
    swapLong: -18.0,
    swapShort: 8.5,
  },
  US30: {
    symbol: 'US30',
    digits: 1,
    point: 0.1,
    tickSize: 0.1,
    tickValueProfit: 0.1,
    tickValueLoss: 0.1,
    contractSize: 1,
    volumeMin: 0.1,
    volumeMax: 100,
    volumeStep: 0.1,
    stopsLevelPoints: 50,
    swapLong: -4.2,
    swapShort: -1.5,
  },
};

export interface CostConfig {
  fixedSpreadPoints: number;
  commissionPerLotRoundTurn: number;
  slippagePoints: number;
  simulateSwap: boolean;
}

export interface RiskConfig {
  lotMode: LotMode;
  fixedLotSize: number;
  riskPercentPerTrade: number;
  stopLossPoints: number;
  takeProfitPoints: number;
  useTrailingStop: boolean;
  trailingStopPoints: number;
  trailingStepPoints: number;
  useBreakEven: boolean;
  breakEvenTriggerPoints: number;
  breakEvenOffsetPoints: number;
  maxOpenPositions: number;
  maxDailyLossPercent: number;
  maxDrawdownPercent: number;
}

export interface StrategySignal {
  signalId: string;
  barTime: number;
  timestamp: string;
  symbol: string;
  timeframe: 'M5' | 'M15' | 'H1';
  direction: SignalDirection;
  strategyTag: StrategyTag;
  entryPrice: number;
  suggestedSL?: number;
  suggestedTP?: number;
  confirmed: boolean;
  isSample: boolean;
  reason: string;
}

export interface VirtualPosition {
  ticket: number;
  strategyTag: StrategyTag;
  signalId: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  volume: number;
  openPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  openTime: number;
  lastSwapDay: number;
  commissionPaid: number;
  swapAccumulated: number;
  slippageCost: number;
  usedMargin: number;
  floatingPL: number;
  comment: string;
  runMode: RunMode;
}

export interface VirtualTradeRecord {
  ticket: number;
  strategyTag: StrategyTag;
  signalId: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  volume: number;
  openPrice: number;
  closePrice: number;
  stopLoss: number;
  takeProfit: number;
  openTime: number;
  closeTime: number;
  grossPL: number;
  commission: number;
  swap: number;
  slippageCost: number;
  netPL: number;
  balanceAfter: number;
  closeReason: string;
  runMode: RunMode;
}

export interface PerformanceMetrics {
  strategyTag: StrategyTag;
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

export interface EquityPoint {
  time: number;
  balance: number;
  equity: number;
  drawdownPct: number;
}

export function normalizePrice(spec: SymbolSpec, price: number): number {
  const rounded = Math.round(price / spec.tickSize) * spec.tickSize;
  return Number(rounded.toFixed(spec.digits));
}

export function normalizeVolume(spec: SymbolSpec, rawVolume: number): number {
  const vol = Math.floor((rawVolume + 1e-12) / spec.volumeStep) * spec.volumeStep;
  if (vol < spec.volumeMin) return 0;
  const clamped = Math.min(vol, spec.volumeMax);
  const volDigits = spec.volumeStep >= 1 ? 0 : spec.volumeStep >= 0.1 ? 1 : 2;
  return Number(clamped.toFixed(volDigits));
}

export function getPointValuePerLot(spec: SymbolSpec): number {
  return (spec.point / spec.tickSize) * spec.tickValueLoss;
}

export function calculateProfitCurrency(
  spec: SymbolSpec,
  dir: 'BUY' | 'SELL',
  volume: number,
  openPrice: number,
  closePrice: number
): number {
  if (volume <= 0 || openPrice <= 0 || closePrice <= 0) return 0;
  const diff = dir === 'BUY' ? closePrice - openPrice : openPrice - closePrice;
  const ticks = diff / spec.tickSize;
  const tickVal = diff >= 0 ? spec.tickValueProfit : spec.tickValueLoss;
  return Number((ticks * tickVal * volume).toFixed(4));
}

export function calculateLotSize(
  spec: SymbolSpec,
  risk: RiskConfig,
  balance: number,
  slPointsOverride?: number
): number {
  if (risk.lotMode === 'FIXED') {
    return normalizeVolume(spec, risk.fixedLotSize);
  }
  const slPts = slPointsOverride && slPointsOverride > 0 ? slPointsOverride : risk.stopLossPoints;
  if (slPts <= 0) return normalizeVolume(spec, risk.fixedLotSize);
  const riskAmount = balance * (risk.riskPercentPerTrade / 100);
  const pointVal = getPointValuePerLot(spec);
  if (pointVal <= 0) return 0;
  return normalizeVolume(spec, riskAmount / (slPts * pointVal));
}

export function deriveDirectReverse(normal: StrategySignal): StrategySignal | null {
  if (normal.direction === 'NONE') return null;
  const revDir: 'BUY' | 'SELL' = normal.direction === 'BUY' ? 'SELL' : 'BUY';
  return {
    signalId: `REV_D_${normal.symbol}_${normal.timeframe}_${normal.barTime}_${revDir}`,
    barTime: normal.barTime,
    timestamp: normal.timestamp,
    symbol: normal.symbol,
    timeframe: normal.timeframe,
    direction: revDir,
    strategyTag: 'REVERSE',
    entryPrice: normal.entryPrice,
    suggestedSL: normal.suggestedTP,
    suggestedTP: normal.suggestedSL,
    confirmed: normal.confirmed,
    isSample: normal.isSample,
    reason: `DIRECT_REVERSE(${revDir} from Normal ${normal.direction}): ${normal.reason}`,
  };
}

export class SignalDeduplicator {
  private lastBarTime = 0;
  private lastSignalId = '';

  accept(signal: StrategySignal): boolean {
    if (signal.direction === 'NONE') return false;
    if (signal.barTime !== 0 && signal.barTime === this.lastBarTime) return false;
    if (signal.signalId && signal.signalId === this.lastSignalId) return false;
    this.lastBarTime = signal.barTime;
    this.lastSignalId = signal.signalId;
    return true;
  }

  reset(): void {
    this.lastBarTime = 0;
    this.lastSignalId = '';
  }
}

export class VirtualAccount {
  public readonly strategyTag: StrategyTag;
  public readonly runMode: RunMode;
  public readonly initialBalance: number;
  public balance: number;
  public equity: number;
  public usedMargin = 0;
  public freeMargin: number;
  public floatingPL = 0;
  public realizedPL = 0;
  public totalCommission = 0;
  public totalSwap = 0;
  public totalSlippageCost = 0;
  public peakEquity: number;
  public maxDrawdown = 0;
  public maxDrawdownPct = 0;
  public dailyStartBalance: number;
  public dailyLossLocked = false;
  public maxDDLocked = false;
  public positions: VirtualPosition[] = [];
  public history: VirtualTradeRecord[] = [];
  public equityCurve: EquityPoint[] = [];

  private nextTicket: number;
  private leverage: number;

  constructor(initialBalance: number, leverage: number, tag: StrategyTag, runMode: RunMode = 'FORWARD') {
    this.strategyTag = tag;
    this.runMode = runMode;
    this.initialBalance = initialBalance;
    this.balance = initialBalance;
    this.equity = initialBalance;
    this.freeMargin = initialBalance;
    this.peakEquity = initialBalance;
    this.dailyStartBalance = initialBalance;
    this.leverage = leverage;
    this.nextTicket = tag === 'NORMAL' ? 100001 : 200001;
    this.equityCurve.push({ time: Math.floor(Date.now() / 1000), balance: initialBalance, equity: initialBalance, drawdownPct: 0 });
  }

  private recalcTotals(ts: number): void {
    this.floatingPL = 0;
    this.usedMargin = 0;
    for (const p of this.positions) {
      this.floatingPL += p.floatingPL + p.swapAccumulated;
      this.usedMargin += p.usedMargin;
    }
    this.equity = Number((this.balance + this.floatingPL).toFixed(2));
    this.freeMargin = Number((this.equity - this.usedMargin).toFixed(2));
    if (this.equity > this.peakEquity) this.peakEquity = this.equity;
    const dd = this.peakEquity - this.equity;
    if (dd > this.maxDrawdown) this.maxDrawdown = Number(dd.toFixed(2));
    const ddPct = this.peakEquity > 0 ? (dd / this.peakEquity) * 100 : 0;
    if (ddPct > this.maxDrawdownPct) this.maxDrawdownPct = Number(ddPct.toFixed(4));
    this.equityCurve.push({ time: ts, balance: Number(this.balance.toFixed(2)), equity: this.equity, drawdownPct: Number(ddPct.toFixed(2)) });
  }

  openMarketOrder(
    spec: SymbolSpec,
    risk: RiskConfig,
    costs: CostConfig,
    dir: 'BUY' | 'SELL',
    bid: number,
    timestampSec: number,
    signalId: string,
    comment = '',
    volumeOverride?: number
  ): { ok: boolean; ticket?: number; reason?: string } {
    if (this.dailyLossLocked) return { ok: false, reason: 'Daily loss protection triggered' };
    if (this.maxDDLocked) return { ok: false, reason: 'Max drawdown protection triggered' };
    if (this.positions.length >= risk.maxOpenPositions) {
      return { ok: false, reason: `Max open positions (${risk.maxOpenPositions}) reached` };
    }

    const volume = volumeOverride ? normalizeVolume(spec, volumeOverride) : calculateLotSize(spec, risk, this.balance);
    if (volume <= 0) return { ok: false, reason: 'Lot size below minimum volume' };

    const ask = normalizePrice(spec, bid + costs.fixedSpreadPoints * spec.point);
    const slipPrice = costs.slippagePoints * spec.point;
    const execPrice = dir === 'BUY' ? normalizePrice(spec, ask + slipPrice) : normalizePrice(spec, bid - slipPrice);
    const slippageCost = Math.abs(calculateProfitCurrency(spec, 'BUY', volume, bid, bid + slipPrice));
    const reqMargin = (spec.contractSize * volume * execPrice) / this.leverage;

    if (reqMargin > this.freeMargin) return { ok: false, reason: 'Insufficient free margin' };

    const slDist = Math.max(risk.stopLossPoints * spec.point, risk.stopLossPoints > 0 ? spec.stopsLevelPoints * spec.point : 0);
    const tpDist = Math.max(risk.takeProfitPoints * spec.point, risk.takeProfitPoints > 0 ? spec.stopsLevelPoints * spec.point : 0);
    const stopLoss = slDist > 0 ? normalizePrice(spec, dir === 'BUY' ? execPrice - slDist : execPrice + slDist) : 0;
    const takeProfit = tpDist > 0 ? normalizePrice(spec, dir === 'BUY' ? execPrice + tpDist : execPrice - tpDist) : 0;

    const entryComm = Number(((costs.commissionPerLotRoundTurn * 0.5) * volume).toFixed(4));
    this.balance = Number((this.balance - entryComm).toFixed(4));
    this.totalCommission = Number((this.totalCommission + entryComm).toFixed(4));
    this.totalSlippageCost = Number((this.totalSlippageCost + slippageCost).toFixed(4));

    const currPrice = dir === 'BUY' ? bid : ask;
    const pos: VirtualPosition = {
      ticket: this.nextTicket++,
      strategyTag: this.strategyTag,
      signalId,
      symbol: spec.symbol,
      direction: dir,
      volume,
      openPrice: execPrice,
      currentPrice: currPrice,
      stopLoss,
      takeProfit,
      openTime: timestampSec,
      lastSwapDay: Math.floor(timestampSec / 86400),
      commissionPaid: entryComm,
      swapAccumulated: 0,
      slippageCost,
      usedMargin: Number(reqMargin.toFixed(2)),
      floatingPL: calculateProfitCurrency(spec, dir, volume, execPrice, currPrice),
      comment,
      runMode: this.runMode,
    };

    this.positions.push(pos);
    this.recalcTotals(timestampSec);
    return { ok: true, ticket: pos.ticket };
  }

  closePosition(
    ticket: number,
    spec: SymbolSpec,
    costs: CostConfig,
    bid: number,
    timestampSec: number,
    reason: string,
    forcedPrice?: number
  ): VirtualTradeRecord | null {
    const idx = this.positions.findIndex((p) => p.ticket === ticket);
    if (idx < 0) return null;
    const pos = this.positions[idx];
    const ask = normalizePrice(spec, bid + costs.fixedSpreadPoints * spec.point);
    const slipPrice = costs.slippagePoints * spec.point;
    const baseClose = forcedPrice && forcedPrice > 0 ? forcedPrice : pos.direction === 'BUY' ? bid : ask;
    const execClose = pos.direction === 'BUY' ? normalizePrice(spec, baseClose - slipPrice) : normalizePrice(spec, baseClose + slipPrice);
    const exitSlipCost = Math.abs(calculateProfitCurrency(spec, 'BUY', pos.volume, bid, bid + slipPrice));

    const grossPL = calculateProfitCurrency(spec, pos.direction, pos.volume, pos.openPrice, execClose);
    const exitComm = Number(((costs.commissionPerLotRoundTurn * 0.5) * pos.volume).toFixed(4));
    const totalComm = Number((pos.commissionPaid + exitComm).toFixed(4));

    this.balance = Number((this.balance + grossPL + pos.swapAccumulated - exitComm).toFixed(2));
    this.totalCommission = Number((this.totalCommission + exitComm).toFixed(2));
    this.totalSlippageCost = Number((this.totalSlippageCost + exitSlipCost).toFixed(2));
    const netPL = Number((grossPL + pos.swapAccumulated - totalComm).toFixed(2));
    this.realizedPL = Number((this.realizedPL + netPL).toFixed(2));

    const record: VirtualTradeRecord = {
      ticket: pos.ticket,
      strategyTag: pos.strategyTag,
      signalId: pos.signalId,
      symbol: pos.symbol,
      direction: pos.direction,
      volume: pos.volume,
      openPrice: pos.openPrice,
      closePrice: execClose,
      stopLoss: pos.stopLoss,
      takeProfit: pos.takeProfit,
      openTime: pos.openTime,
      closeTime: timestampSec,
      grossPL: Number(grossPL.toFixed(2)),
      commission: Number(totalComm.toFixed(2)),
      swap: Number(pos.swapAccumulated.toFixed(2)),
      slippageCost: Number((pos.slippageCost + exitSlipCost).toFixed(2)),
      netPL,
      balanceAfter: this.balance,
      closeReason: reason,
      runMode: pos.runMode,
    };

    this.history.push(record);
    this.positions.splice(idx, 1);
    this.recalcTotals(timestampSec);
    return record;
  }

  onTick(spec: SymbolSpec, risk: RiskConfig, costs: CostConfig, bid: number, timestampSec: number): VirtualTradeRecord[] {
    const closed: VirtualTradeRecord[] = [];
    const ask = normalizePrice(spec, bid + costs.fixedSpreadPoints * spec.point);
    const currentDay = Math.floor(timestampSec / 86400);

    for (let i = this.positions.length - 1; i >= 0; i--) {
      const p = this.positions[i];

      // Swap simulation on day rollover
      if (costs.simulateSwap && currentDay > p.lastSwapDay) {
        const swapPts = p.direction === 'BUY' ? spec.swapLong : spec.swapShort;
        const swapDelta = swapPts * getPointValuePerLot(spec) * p.volume * (currentDay - p.lastSwapDay);
        p.swapAccumulated = Number((p.swapAccumulated + swapDelta).toFixed(2));
        this.totalSwap = Number((this.totalSwap + swapDelta).toFixed(2));
        p.lastSwapDay = currentDay;
      }

      p.currentPrice = p.direction === 'BUY' ? bid : ask;
      p.floatingPL = calculateProfitCurrency(spec, p.direction, p.volume, p.openPrice, p.currentPrice);

      // Break-Even
      if (risk.useBreakEven && risk.breakEvenTriggerPoints > 0) {
        const trig = risk.breakEvenTriggerPoints * spec.point;
        const off = risk.breakEvenOffsetPoints * spec.point;
        if (p.direction === 'BUY' && bid - p.openPrice >= trig) {
          const cand = normalizePrice(spec, p.openPrice + off);
          if (p.stopLoss === 0 || cand > p.stopLoss) p.stopLoss = cand;
        } else if (p.direction === 'SELL' && p.openPrice - ask >= trig) {
          const cand = normalizePrice(spec, p.openPrice - off);
          if (p.stopLoss === 0 || cand < p.stopLoss) p.stopLoss = cand;
        }
      }

      // Trailing Stop
      if (risk.useTrailingStop && risk.trailingStopPoints > 0) {
        const trDist = risk.trailingStopPoints * spec.point;
        const step = Math.max(risk.trailingStepPoints * spec.point, spec.point);
        if (p.direction === 'BUY') {
          const cand = normalizePrice(spec, bid - trDist);
          if (cand > p.openPrice && (p.stopLoss === 0 || cand >= p.stopLoss + step)) {
            p.stopLoss = cand;
          }
        } else {
          const cand = normalizePrice(spec, ask + trDist);
          if (cand < p.openPrice && (p.stopLoss === 0 || cand <= p.stopLoss - step)) {
            p.stopLoss = cand;
          }
        }
      }

      // SL / TP Check
      if (p.direction === 'BUY') {
        if (p.stopLoss > 0 && bid <= p.stopLoss) {
          const rec = this.closePosition(p.ticket, spec, costs, bid, timestampSec, 'STOP_LOSS', p.stopLoss);
          if (rec) closed.push(rec);
        } else if (p.takeProfit > 0 && bid >= p.takeProfit) {
          const rec = this.closePosition(p.ticket, spec, costs, bid, timestampSec, 'TAKE_PROFIT', p.takeProfit);
          if (rec) closed.push(rec);
        }
      } else {
        if (p.stopLoss > 0 && ask >= p.stopLoss) {
          const rec = this.closePosition(p.ticket, spec, costs, bid, timestampSec, 'STOP_LOSS', p.stopLoss);
          if (rec) closed.push(rec);
        } else if (p.takeProfit > 0 && ask <= p.takeProfit) {
          const rec = this.closePosition(p.ticket, spec, costs, bid, timestampSec, 'TAKE_PROFIT', p.takeProfit);
          if (rec) closed.push(rec);
        }
      }
    }

    this.recalcTotals(timestampSec);

    if (risk.maxDailyLossPercent > 0 && this.dailyStartBalance > 0) {
      const lossPct = ((this.dailyStartBalance - this.equity) / this.dailyStartBalance) * 100;
      if (lossPct >= risk.maxDailyLossPercent) this.dailyLossLocked = true;
    }
    if (risk.maxDrawdownPercent > 0 && this.peakEquity > 0) {
      const ddPct = ((this.peakEquity - this.equity) / this.peakEquity) * 100;
      if (ddPct >= risk.maxDrawdownPercent) this.maxDDLocked = true;
    }

    return closed;
  }

  getMetrics(): PerformanceMetrics {
    const total = this.history.length;
    let wins = 0;
    let losses = 0;
    let be = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let netProfit = 0;
    let largestWin = 0;
    let largestLoss = 0;
    let cWins = 0;
    let cLoss = 0;
    let maxCW = 0;
    let maxCL = 0;

    for (const tr of this.history) {
      netProfit += tr.netPL;
      if (tr.netPL > 0.0001) {
        wins++;
        grossProfit += tr.netPL;
        if (tr.netPL > largestWin) largestWin = tr.netPL;
        cWins++;
        cLoss = 0;
        if (cWins > maxCW) maxCW = cWins;
      } else if (tr.netPL < -0.0001) {
        losses++;
        grossLoss += Math.abs(tr.netPL);
        if (tr.netPL < largestLoss) largestLoss = tr.netPL;
        cLoss++;
        cWins = 0;
        if (cLoss > maxCL) maxCL = cLoss;
      } else {
        be++;
        cWins = 0;
        cLoss = 0;
      }
    }

    const avgWin = wins > 0 ? grossProfit / wins : 0;
    const avgLoss = losses > 0 ? grossLoss / losses : 0;

    return {
      strategyTag: this.strategyTag,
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
      maxDrawdown: Number(this.maxDrawdown.toFixed(2)),
      maxDrawdownPct: Number(this.maxDrawdownPct.toFixed(2)),
      maxConsecutiveWins: maxCW,
      maxConsecutiveLosses: maxCL,
      totalCommission: Number(this.totalCommission.toFixed(2)),
      totalSwap: Number(this.totalSwap.toFixed(2)),
      totalSlippageCost: Number(this.totalSlippageCost.toFixed(2)),
      totalTradingCosts: Number((this.totalCommission + this.totalSlippageCost + Math.max(0, -this.totalSwap)).toFixed(2)),
      endingBalance: Number(this.balance.toFixed(2)),
      endingEquity: Number(this.equity.toFixed(2)),
    };
  }
}
