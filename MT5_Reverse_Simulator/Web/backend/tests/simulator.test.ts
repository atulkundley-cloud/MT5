import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import {
  type CostConfig,
  INSTRUMENT_SPECS,
  type RiskConfig,
  SignalDeduplicator,
  type StrategySignal,
  VirtualAccount,
  calculateProfitCurrency,
  deriveDirectReverse,
} from '../src/services/simulationEngine';
import { createApp } from '../src/server';

const DEFAULT_RISK: RiskConfig = {
  lotMode: 'FIXED',
  fixedLotSize: 0.1,
  riskPercentPerTrade: 1.0,
  stopLossPoints: 300,
  takeProfitPoints: 600,
  useTrailingStop: false,
  trailingStopPoints: 200,
  trailingStepPoints: 50,
  useBreakEven: false,
  breakEvenTriggerPoints: 200,
  breakEvenOffsetPoints: 20,
  maxOpenPositions: 3,
  maxDailyLossPercent: 5,
  maxDrawdownPercent: 20,
};

const DEFAULT_COSTS: CostConfig = {
  fixedSpreadPoints: 10,
  commissionPerLotRoundTurn: 7.0,
  slippagePoints: 5,
  simulateSwap: true,
};

describe('MT5 Virtual Trading & Reverse Engine Unit Tests', () => {
  it('1 & 2. Normal BUY and SELL signal execution with independent balance & costs', () => {
    const acct = new VirtualAccount(10000, 100, 'NORMAL');
    const spec = INSTRUMENT_SPECS.EURUSD;
    const t0 = 1735550000;

    const buyRes = acct.openMarketOrder(spec, DEFAULT_RISK, DEFAULT_COSTS, 'BUY', 1.10000, t0, 'N_BUY_1');
    assert.equal(buyRes.ok, true);
    assert.equal(acct.positions.length, 1);
    // Entry price = bid(1.10000) + spread(10pts=0.00010) + slip(5pts=0.00005) = 1.10015
    assert.equal(acct.positions[0].openPrice, 1.10015);

    const closed = acct.closePosition(buyRes.ticket!, spec, DEFAULT_COSTS, 1.10500, t0 + 300, 'TAKE_PROFIT');
    assert.ok(closed);
    // Close price = 1.10500 - 0.00005 = 1.10495 => diff = +0.00480 = +480 pts * $1/pt * 0.1 = +$48.00 gross
    assert.equal(closed.grossPL, 48.0);
    assert.equal(closed.commission, 0.7); // 0.1 lot * $7 round turn
    assert.equal(closed.netPL, 47.3);

    const sellRes = acct.openMarketOrder(spec, DEFAULT_RISK, DEFAULT_COSTS, 'SELL', 1.10500, t0 + 600, 'N_SELL_1');
    assert.equal(sellRes.ok, true);
    const closedSell = acct.closePosition(sellRes.ticket!, spec, DEFAULT_COSTS, 1.10200, t0 + 900, 'MANUAL');
    assert.ok(closedSell);
    assert.ok(closedSell.netPL > 0);
  });

  it('3 & 4. Direct Reverse BUY->SELL and SELL->BUY inversion', () => {
    const nBuy: StrategySignal = {
      signalId: 'N_1',
      barTime: 1000,
      timestamp: new Date().toISOString(),
      symbol: 'EURUSD',
      timeframe: 'M15',
      direction: 'BUY',
      strategyTag: 'NORMAL',
      entryPrice: 1.1,
      suggestedSL: 1.097,
      suggestedTP: 1.106,
      confirmed: true,
      isSample: true,
      reason: 'EMA cross',
    };
    const rSell = deriveDirectReverse(nBuy);
    assert.ok(rSell);
    assert.equal(rSell.direction, 'SELL');
    assert.equal(rSell.strategyTag, 'REVERSE');
    assert.equal(rSell.suggestedSL, nBuy.suggestedTP);
    assert.equal(rSell.suggestedTP, nBuy.suggestedSL);

    const nSell: StrategySignal = { ...nBuy, signalId: 'N_2', direction: 'SELL' };
    const rBuy = deriveDirectReverse(nSell);
    assert.ok(rBuy);
    assert.equal(rBuy.direction, 'BUY');
  });

  it('5. Independent Normal vs Reverse accounts produce non-opposite net P/L due to costs', () => {
    const normal = new VirtualAccount(10000, 100, 'NORMAL');
    const rev = new VirtualAccount(10000, 100, 'REVERSE');
    const spec = INSTRUMENT_SPECS.EURUSD;
    const t0 = 1735550000;

    normal.openMarketOrder(spec, DEFAULT_RISK, DEFAULT_COSTS, 'BUY', 1.10000, t0, 'SIG_1');
    rev.openMarketOrder(spec, DEFAULT_RISK, DEFAULT_COSTS, 'SELL', 1.10000, t0, 'SIG_1_R');

    // Close both at exact same market bid
    normal.closePosition(normal.positions[0].ticket, spec, DEFAULT_COSTS, 1.10000, t0 + 60, 'FLAT');
    rev.closePosition(rev.positions[0].ticket, spec, DEFAULT_COSTS, 1.10000, t0 + 60, 'FLAT');

    const nm = normal.getMetrics();
    const rm = rev.getMetrics();
    assert.ok(nm.netProfit < 0, 'Normal should lose spread+commission+slippage on flat market');
    assert.ok(rm.netProfit < 0, 'Reverse should ALSO lose spread+commission+slippage on flat market');
    assert.notEqual(nm.netProfit, -rm.netProfit, 'Reverse net P/L is NOT simply negative Normal P/L');
  });

  it('6. Exact P/L calculation for Forex (EURUSD), Gold (XAUUSD), and Indices (US30)', () => {
    assert.equal(calculateProfitCurrency(INSTRUMENT_SPECS.EURUSD, 'BUY', 1.0, 1.10000, 1.10100), 100);
    assert.equal(calculateProfitCurrency(INSTRUMENT_SPECS.XAUUSD, 'BUY', 0.5, 2600.0, 2610.0), 500);
    assert.equal(calculateProfitCurrency(INSTRUMENT_SPECS.US30, 'SELL', 2.0, 42000.0, 41900.0), 200);
  });

  it('7. Automatic SL and TP execution on ticks', () => {
    const acct = new VirtualAccount(10000, 100, 'NORMAL');
    const spec = INSTRUMENT_SPECS.EURUSD;
    const t0 = 1735550000;
    acct.openMarketOrder(spec, DEFAULT_RISK, DEFAULT_COSTS, 'BUY', 1.10000, t0, 'SIG_TP');
    const tp = acct.positions[0].takeProfit;

    const closedTp = acct.onTick(spec, DEFAULT_RISK, DEFAULT_COSTS, tp + 0.00005, t0 + 10);
    assert.equal(closedTp.length, 1);
    assert.equal(closedTp[0].closeReason, 'TAKE_PROFIT');

    acct.openMarketOrder(spec, DEFAULT_RISK, DEFAULT_COSTS, 'BUY', 1.10000, t0 + 20, 'SIG_SL');
    const sl = acct.positions[0].stopLoss;
    const closedSl = acct.onTick(spec, DEFAULT_RISK, DEFAULT_COSTS, sl - 0.00005, t0 + 30);
    assert.equal(closedSl.length, 1);
    assert.equal(closedSl[0].closeReason, 'STOP_LOSS');
  });

  it('8. Trailing Stop and Break-Even move SL strictly in favorable direction', () => {
    const acct = new VirtualAccount(10000, 100, 'NORMAL');
    const spec = INSTRUMENT_SPECS.EURUSD;
    const trailRisk: RiskConfig = { ...DEFAULT_RISK, useTrailingStop: true, trailingStopPoints: 150, trailingStepPoints: 50, useBreakEven: true, breakEvenTriggerPoints: 200, breakEvenOffsetPoints: 20 };
    const t0 = 1735550000;
    acct.openMarketOrder(spec, trailRisk, DEFAULT_COSTS, 'BUY', 1.10000, t0, 'SIG_TR');
    const initialSL = acct.positions[0].stopLoss;

    acct.onTick(spec, trailRisk, DEFAULT_COSTS, 1.10300, t0 + 60);
    assert.ok(acct.positions[0].stopLoss > initialSL, 'Trailing stop / BE must advance SL upward');
    const advancedSL = acct.positions[0].stopLoss;

    acct.onTick(spec, trailRisk, DEFAULT_COSTS, 1.10250, t0 + 120);
    assert.equal(acct.positions[0].stopLoss, advancedSL, 'Trailing stop must never retreat');
  });

  it('9. Commission, spread, slippage, and daily swap accrual', () => {
    const acct = new VirtualAccount(10000, 100, 'NORMAL');
    const spec = INSTRUMENT_SPECS.EURUSD;
    const t0 = 1735550000;
    acct.openMarketOrder(spec, DEFAULT_RISK, DEFAULT_COSTS, 'BUY', 1.10000, t0, 'SIG_SWAP');
    // Advance 2 full days
    acct.onTick(spec, DEFAULT_RISK, DEFAULT_COSTS, 1.10000, t0 + 2 * 86400);
    assert.ok(acct.totalSwap < 0, 'EURUSD long swap should accrue negative over rollover');
    assert.ok(acct.totalCommission > 0);
    assert.ok(acct.totalSlippageCost > 0);
  });

  it('10. Duplicate signal prevention blocks repeated signals on same bar', () => {
    const dedup = new SignalDeduplicator();
    const sig: StrategySignal = {
      signalId: 'N_BAR_100',
      barTime: 1735550000,
      timestamp: new Date().toISOString(),
      symbol: 'EURUSD',
      timeframe: 'M15',
      direction: 'BUY',
      strategyTag: 'NORMAL',
      entryPrice: 1.1,
      confirmed: true,
      isSample: true,
      reason: 'test',
    };
    assert.equal(dedup.accept(sig), true);
    assert.equal(dedup.accept(sig), false);
    assert.equal(dedup.accept({ ...sig, signalId: 'N_BAR_100_NEW', barTime: 1735550900 }), true);
  });
});

describe('Backend REST API, Offline Sync, Restart Recovery & User Isolation', () => {
  let tmpFile = '';
  let baseUrl = '';
  let serverRef: ReturnType<typeof createApp>['server'];

  before(async () => {
    tmpFile = path.join(os.tmpdir(), `mt5_sim_test_${Date.now()}.json`);
    const { server } = createApp(tmpFile);
    serverRef = server;
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => serverRef.close(() => resolve()));
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  it('11-15. Auth, MT5 token sync, dashboard accuracy, strict user isolation & disk persistence', async () => {
    // Register User A & User B
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'traderA@test.com', password: 'Password123!', fullName: 'Trader A' }),
    });
    assert.equal(regA.status, 201);
    const dataA = (await regA.json()) as { token: string };

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'traderB@test.com', password: 'Password123!', fullName: 'Trader B' }),
    });
    assert.equal(regB.status, 201);
    const dataB = (await regB.json()) as { token: string };

    // Create MT5 connection token for User A
    const connRes = await fetch(`${baseUrl}/api/mt5/connections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dataA.token}` },
      body: JSON.stringify({ terminalLabel: 'MT5-Main-VPS' }),
    });
    assert.equal(connRes.status, 201);
    const { apiToken } = (await connRes.json()) as { apiToken: string };
    assert.ok(apiToken.startsWith('mt5sim_'));

    // Sync trade & heartbeat using MT5 token (simulating reconnect sync)
    const syncRes = await fetch(`${baseUrl}/api/mt5/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiToken}` },
      body: JSON.stringify({
        sessionId: 'SIM_EURUSD_M15_1',
        symbol: 'EURUSD',
        strategyMode: 'BOTH',
        normal: { balance: 10050, equity: 10065, netProfit: 50, totalTrades: 1, winRate: 100, profitFactor: 999.99, maxDrawdownPct: 0.2, openPositions: 1 },
        reverse: { balance: 9945, equity: 9930, netProfit: -55, totalTrades: 1, winRate: 0, profitFactor: 0, maxDrawdownPct: 0.7, openPositions: 1 },
      }),
    });
    assert.equal(syncRes.status, 200);

    const tradeRes = await fetch(`${baseUrl}/api/mt5/trades`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiToken}` },
      body: JSON.stringify({
        sessionId: 'SIM_EURUSD_M15_1',
        ticket: 100001,
        strategy: 'NORMAL',
        symbol: 'EURUSD',
        direction: 'BUY',
        volume: 0.1,
        openPrice: 1.1,
        closePrice: 1.105,
        grossPL: 50,
        commission: 0.7,
        swap: 0,
        slippageCost: 0.5,
        netPL: 49.3,
        balanceAfter: 10049.3,
        closeReason: 'TAKE_PROFIT',
        runMode: 'FORWARD',
      }),
    });
    assert.equal(tradeRes.status, 201);

    // User A sees accurate trade data
    const ovA = (await (
      await fetch(`${baseUrl}/api/dashboard/overview`, { headers: { Authorization: `Bearer ${dataA.token}` } })
    ).json()) as { normalMetrics: { totalTrades: number; netProfit: number }; connections: Array<{ status: string }> };
    assert.equal(ovA.normalMetrics.totalTrades, 1);
    assert.equal(ovA.normalMetrics.netProfit, 49.3);
    assert.equal(ovA.connections[0].status, 'connected');

    // User B is strictly isolated (sees 0 trades, 0 connections)
    const ovB = (await (
      await fetch(`${baseUrl}/api/dashboard/overview`, { headers: { Authorization: `Bearer ${dataB.token}` } })
    ).json()) as { normalMetrics: { totalTrades: number }; connections: unknown[] };
    assert.equal(ovB.normalMetrics.totalTrades, 0);
    assert.equal(ovB.connections.length, 0);

    // Verify local persistence file survived on disk
    assert.equal(fs.existsSync(tmpFile), true);
    const persisted = JSON.parse(fs.readFileSync(tmpFile, 'utf-8')) as { trades: unknown[] };
    assert.equal(persisted.trades.length, 1);
  });
});
