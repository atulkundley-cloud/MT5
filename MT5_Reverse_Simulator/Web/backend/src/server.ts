import crypto from 'crypto';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { LocalStore, hashToken } from './db/localStore';
import { createAuthMiddleware, hashPassword, signJwt, verifyPassword } from './middleware/auth';
import {
  type CostConfig,
  INSTRUMENT_SPECS,
  type RiskConfig,
  VirtualAccount,
  deriveDirectReverse,
} from './services/simulationEngine';

dotenv.config();

export function createApp(customStorePath?: string) {
  const store = new LocalStore(customStorePath);
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const clients = new Map<WebSocket, string>(); // ws -> userId

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; userId?: string };
        if (msg.type === 'subscribe' && msg.userId) {
          clients.set(ws, msg.userId);
        }
      } catch {
        // ignore malformed frames
      }
    });
    ws.on('close', () => clients.delete(ws));
  });

  function broadcastToUser(userId: string, event: string, payload: unknown): void {
    const data = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
    for (const [ws, uid] of clients.entries()) {
      if (uid === userId && ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }

  function broadcastToAll(event: string, payload: unknown): void {
    const data = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
    for (const [ws] of clients.entries()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }

  // Real-time live market feed relay (Binance Public Spot WebSocket — zero API key required)
  const liveQuotes = new Map<string, { symbol: string; category: string; desc: string; bid: number; ask: number; changePct: number; up: boolean; source: 'live' | 'sim'; digits: number; point: number }>();
  const seedSymbols = [
    // Forex
    { symbol: 'EURUSD', category: 'Forex', desc: 'Euro vs US Dollar', bid: 1.09215, spread: 0.00012, digits: 5, point: 0.00001 },
    { symbol: 'GBPUSD', category: 'Forex', desc: 'British Pound vs US Dollar', bid: 1.25840, spread: 0.00012, digits: 5, point: 0.00001 },
    { symbol: 'USDJPY', category: 'Forex', desc: 'US Dollar vs Japanese Yen', bid: 156.420, spread: 0.012, digits: 3, point: 0.001 },
    { symbol: 'USDCHF', category: 'Forex', desc: 'US Dollar vs Swiss Franc', bid: 0.89640, spread: 0.00014, digits: 5, point: 0.00001 },
    { symbol: 'USDCAD', category: 'Forex', desc: 'US Dollar vs Canadian Dollar', bid: 1.43820, spread: 0.00015, digits: 5, point: 0.00001 },
    { symbol: 'AUDCAD', category: 'Forex', desc: 'Australian Dollar vs Canadian Dollar', bid: 0.93520, spread: 0.00005, digits: 5, point: 0.00001 },
    { symbol: 'AUDJPY', category: 'Forex', desc: 'Australian Dollar vs Japanese Yen', bid: 105.270, spread: 0.006, digits: 3, point: 0.001 },
    { symbol: 'EURGBP', category: 'Forex', desc: 'Euro vs British Pound', bid: 0.86788, spread: 0.00008, digits: 5, point: 0.00001 },
    // Metals
    { symbol: 'XAUUSD', category: 'Metals', desc: 'Gold vs US Dollar (PAXG Live)', bid: 2631.20, spread: 0.28, digits: 2, point: 0.01 },
    { symbol: 'XAGUSD', category: 'Metals', desc: 'Silver vs US Dollar', bid: 29.85, spread: 0.03, digits: 2, point: 0.01 },
    // Crypto (All Live WS)
    { symbol: 'BTCUSD', category: 'Crypto', desc: 'Bitcoin vs US Dollar (Live)', bid: 94250.0, spread: 8.0, digits: 2, point: 0.01 },
    { symbol: 'ETHUSD', category: 'Crypto', desc: 'Ethereum vs US Dollar (Live)', bid: 3420.5, spread: 0.6, digits: 2, point: 0.01 },
    { symbol: 'SOLUSD', category: 'Crypto', desc: 'Solana vs US Dollar (Live)', bid: 192.40, spread: 0.05, digits: 2, point: 0.01 },
    { symbol: 'BNBUSD', category: 'Crypto', desc: 'BNB vs US Dollar (Live)', bid: 702.80, spread: 0.20, digits: 2, point: 0.01 },
    // Indices
    { symbol: 'US30', category: 'Indices', desc: 'Dow Jones Industrial 30', bid: 42350.5, spread: 2.5, digits: 1, point: 0.1 },
    { symbol: 'NAS100', category: 'Indices', desc: 'Nasdaq 100 Index', bid: 21480.2, spread: 1.8, digits: 1, point: 0.1 },
    { symbol: 'SPX500', category: 'Indices', desc: 'S&P 500 Index', bid: 5975.4, spread: 0.6, digits: 1, point: 0.1 },
    { symbol: 'GER40', category: 'Indices', desc: 'Germany DAX 40 Index', bid: 19920.8, spread: 1.4, digits: 1, point: 0.1 },
    // Energy / Commodities
    { symbol: 'WTIUSD', category: 'Energy', desc: 'WTI Crude Oil Spot', bid: 70.65, spread: 0.04, digits: 2, point: 0.01 },
    { symbol: 'BRENT', category: 'Energy', desc: 'Brent Crude Oil Spot', bid: 73.92, spread: 0.04, digits: 2, point: 0.01 },
  ];
  for (const s of seedSymbols) {
    liveQuotes.set(s.symbol, { symbol: s.symbol, category: s.category, desc: s.desc, bid: s.bid, ask: Number((s.bid + s.spread).toFixed(s.digits)), changePct: 0, up: true, source: 'sim', digits: s.digits, point: s.point });
  }

  let binanceWs: WebSocket | null = null;
  let closed = false;
  let retryTimer: NodeJS.Timeout | null = null;

  function connectBinanceFeed() {
    if (closed) return;
    try {
      // Live millisecond trade/bookTicker stream for BTC, ETH, SOL, BNB, EUR, GBP, Gold (PAXG)
      const streamUrl = 'wss://stream.binance.com:9443/stream?streams=btcusdt@bookTicker/ethusdt@bookTicker/solusdt@bookTicker/bnbusdt@bookTicker/eurusdt@bookTicker/gbpusdt@bookTicker/paxgusdt@bookTicker';
      binanceWs = new WebSocket(streamUrl);
      const mapSym: Record<string, string> = {
        BTCUSDT: 'BTCUSD',
        ETHUSDT: 'ETHUSD',
        SOLUSDT: 'SOLUSD',
        BNBUSDT: 'BNBUSD',
        EURUSDT: 'EURUSD',
        GBPUSDT: 'GBPUSD',
        PAXGUSDT: 'XAUUSD',
      };
      binanceWs.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as { data?: { s?: string; b?: string; a?: string } };
          const d = msg.data;
          if (!d?.s || !d.b || !d.a) return;
          const mapped = mapSym[d.s];
          if (!mapped) return;
          const prev = liveQuotes.get(mapped);
          if (!prev) return;
          const bid = Number(Number(d.b).toFixed(prev.digits));
          const ask = Number(Number(d.a).toFixed(prev.digits));
          const up = bid >= prev.bid;
          const pct = prev.bid > 0 ? Number((prev.changePct + ((bid - prev.bid) / prev.bid) * 100).toFixed(3)) : 0;
          const updated = { ...prev, bid, ask, up, changePct: pct, source: 'live' as const };
          liveQuotes.set(mapped, updated);
          broadcastToAll('market_tick', updated);
        } catch {
          // ignore malformed tick
        }
      });
      binanceWs.on('error', () => {
        // Fallback tick timer handles unavailable network gracefully
      });
      binanceWs.on('close', () => {
        binanceWs = null;
        if (!closed) {
          retryTimer = setTimeout(connectBinanceFeed, 5000);
          retryTimer.unref();
        }
      });
    } catch {
      // ignore if outbound WS blocked
    }
  }
  connectBinanceFeed();

  // High-frequency fallback tick generator (every 350ms) for symbols without free Binance WS
  const simTickTimer = setInterval(() => {
    for (const [sym, q] of liveQuotes.entries()) {
      if (q.source === 'live') continue;
      const spread = q.ask - q.bid;
      const step = (Math.random() - 0.495) * 2 * q.point * (sym === 'US30' || sym === 'NAS100' || sym === 'SPX500' || sym === 'GER40' ? 4 : 2);
      const nextBid = Number((q.bid + step).toFixed(q.digits));
      const updated = {
        ...q,
        bid: nextBid,
        ask: Number((nextBid + spread).toFixed(q.digits)),
        up: step >= 0,
        changePct: Number((q.changePct + (step >= 0 ? 0.01 : -0.01)).toFixed(2)),
      };
      liveQuotes.set(sym, updated);
      broadcastToAll('market_tick', updated);
    }
  }, 350);
  simTickTimer.unref();

  server.on('close', () => {
    closed = true;
    clearInterval(simTickTimer);
    if (retryTimer) clearTimeout(retryTimer);
    if (binanceWs) {
      try { binanceWs.close(); } catch { /* ignore */ }
    }
  });

  app.get('/api/market/quotes', (_req, res) => {
    res.json({ quotes: Array.from(liveQuotes.values()), timestamp: Date.now() });
  });

  app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
  app.use(express.json({ limit: '2mb' }));

  const requireAuth = createAuthMiddleware(store);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'mt5-reverse-simulator-backend',
      supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  // ---------------- AUTH ----------------
  const registerSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
    fullName: z.string().min(1).max(80).optional(),
  });

  app.post('/api/auth/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    if (store.data.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }
    const user = {
      id: crypto.randomUUID(),
      email,
      fullName: parsed.data.fullName || email.split('@')[0],
      passwordHash: hashPassword(parsed.data.password),
      createdAt: new Date().toISOString(),
    };
    store.data.users.push(user);
    store.getOrCreateSettings(user.id);
    store.save();
    const token = signJwt({ userId: user.id, email: user.email });
    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, fullName: user.fullName, createdAt: user.createdAt },
    });
  });

  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  app.post('/api/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const user = store.data.users.find((u) => u.email === email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    const token = signJwt({ userId: user.id, email: user.email });
    res.json({
      token,
      user: { id: user.id, email: user.email, fullName: user.fullName, createdAt: user.createdAt },
    });
  });

  // ---------------- MT5 CONNECTIONS ----------------
  app.get('/api/mt5/connections', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const list = store.data.connections
      .filter((c) => c.userId === userId)
      .map(({ tokenHash: _hash, ...safe }) => safe);
    res.json({ connections: list });
  });

  app.post('/api/mt5/connections', requireAuth, (req, res) => {
    const schema = z.object({ terminalLabel: z.string().min(2).max(60) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const rawToken = `mt5sim_${crypto.randomBytes(24).toString('hex')}`;
    const conn = {
      id: crypto.randomUUID(),
      userId: req.auth!.userId,
      terminalLabel: parsed.data.terminalLabel,
      tokenHash: hashToken(rawToken),
      tokenPrefix: rawToken.slice(0, 12),
      status: 'disconnected' as const,
      lastSymbol: '',
      lastSyncAt: null,
      lastError: null,
      createdAt: new Date().toISOString(),
    };
    store.data.connections.push(conn);
    store.save();
    const { tokenHash: _hash, ...safe } = conn;
    // Plain token returned ONCE upon creation so user can configure MT5 EA
    res.status(201).json({ connection: safe, apiToken: rawToken });
  });

  // ---------------- MT5 INGESTION (Authenticated via Bearer MT5 Token or JWT) ----------------
  const syncSchema = z.object({
    sessionId: z.string().min(1),
    symbol: z.string().min(1),
    strategyMode: z.enum(['NORMAL', 'REVERSE', 'BOTH']).default('BOTH'),
    reverseLogicMode: z.enum(['DIRECT_REVERSE', 'STRATEGY_REVERSE']).default('DIRECT_REVERSE'),
    runMode: z.enum(['FORWARD', 'BACKTEST']).default('FORWARD'),
    status: z.string().default('connected'),
    normal: z.object({
      balance: z.number(),
      equity: z.number(),
      netProfit: z.number(),
      totalTrades: z.number(),
      winRate: z.number(),
      profitFactor: z.number(),
      maxDrawdownPct: z.number(),
      openPositions: z.number().default(0),
    }),
    reverse: z.object({
      balance: z.number(),
      equity: z.number(),
      netProfit: z.number(),
      totalTrades: z.number(),
      winRate: z.number(),
      profitFactor: z.number(),
      maxDrawdownPct: z.number(),
      openPositions: z.number().default(0),
    }),
  });

  app.post('/api/mt5/sync', requireAuth, (req, res) => {
    const parsed = syncSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const userId = req.auth!.userId;
    const now = new Date().toISOString();
    const body = parsed.data;

    let session = store.data.sessions.find((s) => s.sessionId === body.sessionId && s.userId === userId);
    if (!session) {
      session = {
        sessionId: body.sessionId,
        userId,
        symbol: body.symbol,
        strategyMode: body.strategyMode,
        reverseLogicMode: body.reverseLogicMode,
        runMode: body.runMode,
        status: 'connected',
        updatedAt: now,
        normal: body.normal,
        reverse: body.reverse,
        equityHistory: [],
      };
      store.data.sessions.push(session);
    } else {
      session.symbol = body.symbol;
      session.strategyMode = body.strategyMode;
      session.reverseLogicMode = body.reverseLogicMode;
      session.status = 'connected';
      session.updatedAt = now;
      session.normal = body.normal;
      session.reverse = body.reverse;
    }

    session.equityHistory.push({
      time: now,
      normalEquity: body.normal.equity,
      reverseEquity: body.reverse.equity,
    });
    if (session.equityHistory.length > 500) session.equityHistory.shift();

    // Update connection heartbeat
    const userConn = store.data.connections.find((c) => c.userId === userId);
    if (userConn) {
      userConn.status = 'connected';
      userConn.lastSymbol = body.symbol;
      userConn.lastSyncAt = now;
      userConn.lastError = null;
    }

    store.data.syncLogs.unshift({
      id: crypto.randomUUID(),
      userId,
      sessionId: body.sessionId,
      endpoint: '/api/mt5/sync',
      status: 'ok',
      message: `Synced ${body.symbol} (${body.strategyMode})`,
      createdAt: now,
    });
    if (store.data.syncLogs.length > 200) store.data.syncLogs.pop();

    store.save();
    broadcastToUser(userId, 'session_sync', session);
    res.json({ ok: true, syncedAt: now, sessionId: body.sessionId });
  });

  app.post('/api/mt5/signals', requireAuth, (req, res) => {
    const schema = z.object({
      sessionId: z.string().min(1),
      signalId: z.string().min(1),
      strategy: z.enum(['NORMAL', 'REVERSE']),
      symbol: z.string().min(1),
      timeframe: z.string().default('M15'),
      direction: z.enum(['BUY', 'SELL']),
      entryPrice: z.number(),
      reason: z.string().default(''),
      isSample: z.boolean().default(true),
      timestamp: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const userId = req.auth!.userId;
    const d = parsed.data;
    // Duplicate prevention
    if (store.data.signals.some((s) => s.userId === userId && s.signalId === d.signalId)) {
      res.json({ ok: true, duplicate: true });
      return;
    }
    const record = {
      userId,
      sessionId: d.sessionId,
      signalId: d.signalId,
      barTime: Math.floor(Date.now() / 1000),
      timestamp: d.timestamp || new Date().toISOString(),
      symbol: d.symbol,
      timeframe: (['M5', 'M15', 'H1'].includes(d.timeframe) ? d.timeframe : 'M15') as 'M5' | 'M15' | 'H1',
      direction: d.direction,
      strategyTag: d.strategy,
      entryPrice: d.entryPrice,
      confirmed: true,
      isSample: d.isSample,
      reason: d.reason,
    };
    store.data.signals.unshift(record);
    if (store.data.signals.length > 1000) store.data.signals.pop();
    store.save();
    broadcastToUser(userId, 'new_signal', record);
    res.status(201).json({ ok: true, signal: record });
  });

  app.post('/api/mt5/trades', requireAuth, (req, res) => {
    const schema = z.object({
      sessionId: z.string().min(1),
      ticket: z.number().int().positive(),
      strategy: z.enum(['NORMAL', 'REVERSE']),
      signalId: z.string().default(''),
      symbol: z.string().min(1),
      direction: z.enum(['BUY', 'SELL']),
      volume: z.number().positive(),
      openPrice: z.number().positive(),
      closePrice: z.number().positive(),
      sl: z.number().default(0),
      tp: z.number().default(0),
      grossPL: z.number(),
      commission: z.number().default(0),
      swap: z.number().default(0),
      slippageCost: z.number().default(0),
      netPL: z.number(),
      balanceAfter: z.number(),
      closeReason: z.string().default('SIGNAL'),
      runMode: z.enum(['FORWARD', 'BACKTEST']).default('FORWARD'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const userId = req.auth!.userId;
    const d = parsed.data;
    const nowSec = Math.floor(Date.now() / 1000);
    const trade = {
      userId,
      sessionId: d.sessionId,
      ticket: d.ticket,
      strategyTag: d.strategy,
      signalId: d.signalId,
      symbol: d.symbol,
      direction: d.direction,
      volume: d.volume,
      openPrice: d.openPrice,
      closePrice: d.closePrice,
      stopLoss: d.sl,
      takeProfit: d.tp,
      openTime: nowSec,
      closeTime: nowSec,
      grossPL: d.grossPL,
      commission: d.commission,
      swap: d.swap,
      slippageCost: d.slippageCost,
      netPL: d.netPL,
      balanceAfter: d.balanceAfter,
      closeReason: d.closeReason,
      runMode: d.runMode,
    };
    store.data.trades.unshift(trade);
    store.save();
    broadcastToUser(userId, 'new_trade', trade);
    res.status(201).json({ ok: true, trade });
  });

  // ---------------- DASHBOARD READ ENDPOINTS (Strictly User-Isolated) ----------------
  app.get('/api/dashboard/overview', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const normalMetrics = store.computeMetricsFromTrades(userId, 'NORMAL');
    const reverseMetrics = store.computeMetricsFromTrades(userId, 'REVERSE');
    const sessions = store.data.sessions.filter((s) => s.userId === userId);
    const latestSession = sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] || null;
    const connections = store.data.connections
      .filter((c) => c.userId === userId)
      .map(({ tokenHash: _h, ...safe }) => safe);
    const recentTrades = store.data.trades.filter((t) => t.userId === userId).slice(0, 15);
    const openPositions = store.data.positions.filter((p) => p.userId === userId);
    const signals = store.data.signals.filter((s) => s.userId === userId).slice(0, 30);
    const syncLogs = store.data.syncLogs.filter((l) => l.userId === userId).slice(0, 25);

    res.json({
      normalMetrics,
      reverseMetrics,
      latestSession,
      connections,
      openPositions,
      recentTrades,
      signals,
      syncLogs,
      settings: store.getOrCreateSettings(userId),
    });
  });

  app.get('/api/trades', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const strategy = req.query.strategy as string | undefined;
    let trades = store.data.trades.filter((t) => t.userId === userId);
    if (strategy === 'NORMAL' || strategy === 'REVERSE') {
      trades = trades.filter((t) => t.strategyTag === strategy);
    }
    res.json({ trades });
  });

  app.get('/api/trades/export.csv', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const trades = store.data.trades.filter((t) => t.userId === userId);
    const header = 'ticket,strategy,symbol,direction,volume,open_price,close_price,gross_pl,commission,swap,slippage_cost,net_pl,balance_after,close_reason,run_mode\n';
    const rows = trades
      .map(
        (t) =>
          `${t.ticket},${t.strategyTag},${t.symbol},${t.direction},${t.volume},${t.openPrice},${t.closePrice},${t.grossPL},${t.commission},${t.swap},${t.slippageCost},${t.netPL},${t.balanceAfter},${t.closeReason},${t.runMode}`
      )
      .join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="mt5_simulator_trades.csv"');
    res.send(header + rows);
  });

  app.get('/api/settings', requireAuth, (req, res) => {
    res.json({ settings: store.getOrCreateSettings(req.auth!.userId) });
  });

  app.put('/api/settings', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const current = store.getOrCreateSettings(userId);
    const allowed = {
      initialCapital: typeof req.body.initialCapital === 'number' ? Math.max(100, req.body.initialCapital) : current.initialCapital,
      accountCurrency: typeof req.body.accountCurrency === 'string' ? req.body.accountCurrency : current.accountCurrency,
      defaultSymbol: typeof req.body.defaultSymbol === 'string' ? req.body.defaultSymbol : current.defaultSymbol,
      defaultTimeframe: ['M5', 'M15', 'H1'].includes(req.body.defaultTimeframe) ? req.body.defaultTimeframe : current.defaultTimeframe,
      defaultStrategyMode: ['NORMAL', 'REVERSE', 'BOTH'].includes(req.body.defaultStrategyMode) ? req.body.defaultStrategyMode : current.defaultStrategyMode,
      reverseLogicMode: ['DIRECT_REVERSE', 'STRATEGY_REVERSE'].includes(req.body.reverseLogicMode) ? req.body.reverseLogicMode : current.reverseLogicMode,
      lotSize: typeof req.body.lotSize === 'number' ? Math.max(0.01, req.body.lotSize) : current.lotSize,
      riskPercent: typeof req.body.riskPercent === 'number' ? Math.min(100, Math.max(0.1, req.body.riskPercent)) : current.riskPercent,
      stopLossPoints: typeof req.body.stopLossPoints === 'number' ? Math.max(0, req.body.stopLossPoints) : current.stopLossPoints,
      takeProfitPoints: typeof req.body.takeProfitPoints === 'number' ? Math.max(0, req.body.takeProfitPoints) : current.takeProfitPoints,
      trailingStopPoints: typeof req.body.trailingStopPoints === 'number' ? Math.max(0, req.body.trailingStopPoints) : current.trailingStopPoints,
      spreadPoints: typeof req.body.spreadPoints === 'number' ? Math.max(0, req.body.spreadPoints) : current.spreadPoints,
      commissionPerLot: typeof req.body.commissionPerLot === 'number' ? Math.max(0, req.body.commissionPerLot) : current.commissionPerLot,
      slippagePoints: typeof req.body.slippagePoints === 'number' ? Math.max(0, req.body.slippagePoints) : current.slippagePoints,
      maxDailyLossPercent: typeof req.body.maxDailyLossPercent === 'number' ? Math.max(0, req.body.maxDailyLossPercent) : current.maxDailyLossPercent,
      maxDrawdownPercent: typeof req.body.maxDrawdownPercent === 'number' ? Math.max(0, req.body.maxDrawdownPercent) : current.maxDrawdownPercent,
      maxOpenPositions: typeof req.body.maxOpenPositions === 'number' ? Math.max(1, Math.floor(req.body.maxOpenPositions)) : current.maxOpenPositions,
      updatedAt: new Date().toISOString(),
    };
    Object.assign(current, allowed);
    store.save();
    res.json({ settings: current });
  });

  // ---------------- DEMO SIMULATION MODE (No Database Required) ----------------
  function runDemoSeed(userId: string) {
    // Clear existing demo data for this user for a clean repeatable presentation
    store.data.sessions = store.data.sessions.filter((s) => s.userId !== userId);
    store.data.signals = store.data.signals.filter((s) => s.userId !== userId);
    store.data.positions = store.data.positions.filter((p) => p.userId !== userId);
    store.data.trades = store.data.trades.filter((t) => t.userId !== userId);
    store.data.syncLogs = store.data.syncLogs.filter((l) => l.userId !== userId);
    store.data.connections = store.data.connections.filter((c) => c.userId !== userId);

    const demoRisk: RiskConfig = {
      lotMode: 'FIXED',
      fixedLotSize: 0.2,
      riskPercentPerTrade: 1.0,
      stopLossPoints: 250,
      takeProfitPoints: 500,
      useTrailingStop: false,
      trailingStopPoints: 180,
      trailingStepPoints: 40,
      useBreakEven: false,
      breakEvenTriggerPoints: 200,
      breakEvenOffsetPoints: 20,
      maxOpenPositions: 5,
      maxDailyLossPercent: 5,
      maxDrawdownPercent: 20,
    };
    const demoCosts: CostConfig = {
      fixedSpreadPoints: 12,
      commissionPerLotRoundTurn: 7.0,
      slippagePoints: 4,
      simulateSwap: true,
    };

    const normalAcct = new VirtualAccount(10000, 100, 'NORMAL', 'FORWARD');
    const reverseAcct = new VirtualAccount(10000, 100, 'REVERSE', 'FORWARD');
    const sessionId = 'DEMO_EURUSD_M15_LIVE';
    const baseTime = Math.floor(Date.now() / 1000) - 86400 * 14;

    // 16 real engine-computed scenarios across Forex, Gold, and Indices
    const scenarios: Array<{ symbol: 'EURUSD' | 'XAUUSD' | 'US30'; dir: 'BUY' | 'SELL'; open: number; close: number; reason: string; offsetHours: number }> = [
      { symbol: 'EURUSD', dir: 'BUY', open: 1.08120, close: 1.08610, reason: 'TAKE_PROFIT', offsetHours: 6 },
      { symbol: 'EURUSD', dir: 'SELL', open: 1.08640, close: 1.08890, reason: 'STOP_LOSS', offsetHours: 18 },
      { symbol: 'XAUUSD', dir: 'BUY', open: 2612.40, close: 2624.80, reason: 'TAKE_PROFIT', offsetHours: 32 },
      { symbol: 'EURUSD', dir: 'BUY', open: 1.08450, close: 1.08200, reason: 'STOP_LOSS', offsetHours: 48 },
      { symbol: 'US30', dir: 'SELL', open: 42450.0, close: 42210.0, reason: 'TAKE_PROFIT', offsetHours: 62 },
      { symbol: 'EURUSD', dir: 'SELL', open: 1.08310, close: 1.07850, reason: 'TAKE_PROFIT', offsetHours: 78 },
      { symbol: 'XAUUSD', dir: 'SELL', open: 2630.50, close: 2638.90, reason: 'STOP_LOSS', offsetHours: 96 },
      { symbol: 'EURUSD', dir: 'BUY', open: 1.07920, close: 1.08440, reason: 'TAKE_PROFIT', offsetHours: 112 },
      { symbol: 'US30', dir: 'BUY', open: 42180.0, close: 42460.0, reason: 'TAKE_PROFIT', offsetHours: 132 },
      { symbol: 'EURUSD', dir: 'BUY', open: 1.08500, close: 1.08260, reason: 'STOP_LOSS', offsetHours: 150 },
      { symbol: 'XAUUSD', dir: 'BUY', open: 2620.00, close: 2631.40, reason: 'TAKE_PROFIT', offsetHours: 168 },
      { symbol: 'EURUSD', dir: 'SELL', open: 1.08380, close: 1.08620, reason: 'STOP_LOSS', offsetHours: 186 },
      { symbol: 'EURUSD', dir: 'BUY', open: 1.08490, close: 1.08970, reason: 'TAKE_PROFIT', offsetHours: 204 },
      { symbol: 'US30', dir: 'SELL', open: 42510.0, close: 42290.0, reason: 'TAKE_PROFIT', offsetHours: 222 },
      { symbol: 'XAUUSD', dir: 'BUY', open: 2626.10, close: 2620.20, reason: 'STOP_LOSS', offsetHours: 244 },
      { symbol: 'EURUSD', dir: 'BUY', open: 1.08620, close: 1.09100, reason: 'TAKE_PROFIT', offsetHours: 268 },
    ];

    const equityHistory: Array<{ time: string; normalEquity: number; reverseEquity: number }> = [
      { time: new Date(baseTime * 1000).toISOString(), normalEquity: 10000, reverseEquity: 10000 },
    ];

    scenarios.forEach((sc, idx) => {
      const spec = INSTRUMENT_SPECS[sc.symbol];
      const openTs = baseTime + sc.offsetHours * 3600;
      const closeTs = openTs + 4 * 3600;
      const normalSig = {
        signalId: `DEMO_N_${idx + 1}`,
        barTime: openTs,
        timestamp: new Date(openTs * 1000).toISOString(),
        symbol: sc.symbol,
        timeframe: 'M15' as const,
        direction: sc.dir,
        strategyTag: 'NORMAL' as const,
        entryPrice: sc.open,
        confirmed: true,
        isSample: true,
        reason: `[DEMO] Sample EMA(9/21) ${sc.dir === 'BUY' ? 'bull' : 'bear'} cross + RSI + HTF`,
      };
      const revSig = deriveDirectReverse(normalSig)!;
      revSig.reason = `[DEMO] ${revSig.reason}`;

      store.data.signals.unshift({ ...normalSig, userId, sessionId });
      store.data.signals.unshift({ ...revSig, userId, sessionId });

      const nOpen = normalAcct.openMarketOrder(spec, demoRisk, demoCosts, sc.dir, sc.open, openTs, normalSig.signalId, 'DEMO_NORMAL');
      const rOpen = reverseAcct.openMarketOrder(spec, demoRisk, demoCosts, revSig.direction as 'BUY' | 'SELL', sc.open, openTs, revSig.signalId, 'DEMO_REVERSE');

      if (nOpen.ok && nOpen.ticket) {
        const nRec = normalAcct.closePosition(nOpen.ticket, spec, demoCosts, sc.close, closeTs, sc.reason);
        if (nRec) store.data.trades.unshift({ ...nRec, userId, sessionId });
      }
      if (rOpen.ok && rOpen.ticket) {
        const rReason = sc.reason === 'TAKE_PROFIT' ? 'STOP_LOSS' : 'TAKE_PROFIT';
        const rRec = reverseAcct.closePosition(rOpen.ticket, spec, demoCosts, sc.close, closeTs, rReason);
        if (rRec) store.data.trades.unshift({ ...rRec, userId, sessionId });
      }

      equityHistory.push({
        time: new Date(closeTs * 1000).toISOString(),
        normalEquity: Number(normalAcct.equity.toFixed(2)),
        reverseEquity: Number(reverseAcct.equity.toFixed(2)),
      });
    });

    // Leave 2 realistic open virtual positions (1 Normal, 1 Reverse)
    const nowSec = Math.floor(Date.now() / 1000);
    const eurusd = INSTRUMENT_SPECS.EURUSD;
    const xauusd = INSTRUMENT_SPECS.XAUUSD;
    normalAcct.openMarketOrder(eurusd, demoRisk, demoCosts, 'BUY', 1.09080, nowSec - 1800, 'DEMO_OPEN_N1', 'DEMO_OPEN');
    normalAcct.onTick(eurusd, demoRisk, demoCosts, 1.09215, nowSec);
    reverseAcct.openMarketOrder(eurusd, demoRisk, demoCosts, 'SELL', 1.09080, nowSec - 1800, 'DEMO_OPEN_R1', 'DEMO_OPEN');
    reverseAcct.onTick(eurusd, demoRisk, demoCosts, 1.09215, nowSec);

    normalAcct.openMarketOrder(xauusd, demoRisk, demoCosts, 'BUY', 2628.50, nowSec - 900, 'DEMO_OPEN_N2', 'DEMO_OPEN');
    normalAcct.onTick(xauusd, demoRisk, demoCosts, 2631.20, nowSec);
    reverseAcct.openMarketOrder(xauusd, demoRisk, demoCosts, 'SELL', 2628.50, nowSec - 900, 'DEMO_OPEN_R2', 'DEMO_OPEN');
    reverseAcct.onTick(xauusd, demoRisk, demoCosts, 2631.20, nowSec);

    for (const p of [...normalAcct.positions, ...reverseAcct.positions]) {
      store.data.positions.push({ ...p, userId, sessionId });
    }

    const nm = normalAcct.getMetrics();
    const rm = reverseAcct.getMetrics();
    const nowIso = new Date().toISOString();

    store.data.connections.push({
      id: crypto.randomUUID(),
      userId,
      terminalLabel: 'DEMO-MT5-Simulator-VPS',
      tokenHash: hashToken(`demo_${userId}`),
      tokenPrefix: 'mt5demo_sim',
      status: 'connected',
      lastSymbol: 'EURUSD / XAUUSD / US30',
      lastSyncAt: nowIso,
      lastError: null,
      createdAt: nowIso,
    });

    store.data.sessions.push({
      sessionId,
      userId,
      symbol: 'EURUSD',
      strategyMode: 'BOTH',
      reverseLogicMode: 'DIRECT_REVERSE',
      runMode: 'FORWARD',
      status: 'connected',
      updatedAt: nowIso,
      normal: {
        balance: nm.endingBalance,
        equity: nm.endingEquity,
        netProfit: nm.netProfit,
        totalTrades: nm.totalTrades,
        winRate: nm.winRate,
        profitFactor: nm.profitFactor,
        maxDrawdownPct: nm.maxDrawdownPct,
        openPositions: normalAcct.positions.length,
      },
      reverse: {
        balance: rm.endingBalance,
        equity: rm.endingEquity,
        netProfit: rm.netProfit,
        totalTrades: rm.totalTrades,
        winRate: rm.winRate,
        profitFactor: rm.profitFactor,
        maxDrawdownPct: rm.maxDrawdownPct,
        openPositions: reverseAcct.positions.length,
      },
      equityHistory,
    });

    store.data.syncLogs.unshift(
      { id: crypto.randomUUID(), userId, sessionId, endpoint: '/api/mt5/sync', status: 'ok', message: '[DEMO] Engine simulated 16 paired Normal/Reverse trades across EURUSD, XAUUSD, US30', createdAt: nowIso },
      { id: crypto.randomUUID(), userId, sessionId, endpoint: '/api/mt5/signals', status: 'ok', message: '[DEMO] Synced 32 confirmed non-repainting closed-candle signals', createdAt: nowIso }
    );

    store.save();
  }

  app.post('/api/demo/bootstrap', (_req, res) => {
    const email = 'demo@mt5simulator.local';
    let user = store.data.users.find((u) => u.email === email);
    if (!user) {
      user = {
        id: 'demo-client-presenter',
        email,
        fullName: 'Client Demo Account',
        passwordHash: hashPassword('DemoPresentation2026!'),
        createdAt: new Date().toISOString(),
      };
      store.data.users.push(user);
    }
    store.getOrCreateSettings(user.id);
    if (store.data.trades.filter((t) => t.userId === user!.id).length === 0) {
      runDemoSeed(user.id);
    }
    const token = signJwt({ userId: user.id, email: user.email });
    res.json({
      token,
      user: { id: user.id, email: user.email, fullName: user.fullName, isDemo: true },
    });
  });

  app.post('/api/demo/reset', requireAuth, (req, res) => {
    runDemoSeed(req.auth!.userId);
    broadcastToUser(req.auth!.userId, 'session_sync', { reset: true });
    res.json({ ok: true });
  });

  app.post('/api/demo/simulate-trade', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const session = store.data.sessions.find((s) => s.userId === userId);
    const sessionId = session?.sessionId || 'DEMO_EURUSD_M15_LIVE';
    const dirInput = req.body?.direction === 'SELL' ? 'SELL' : 'BUY';
    const symbolKey = (['EURUSD', 'XAUUSD', 'US30'].includes(req.body?.symbol) ? req.body.symbol : 'EURUSD') as 'EURUSD' | 'XAUUSD' | 'US30';
    const spec = INSTRUMENT_SPECS[symbolKey];
    const baseOpen = symbolKey === 'XAUUSD' ? 2630.0 : symbolKey === 'US30' ? 42350.0 : 1.09150;
    const moveDir = Math.random() > 0.42 ? 1 : -1;
    const delta = spec.point * (symbolKey === 'EURUSD' ? 320 : symbolKey === 'XAUUSD' ? 750 : 1800) * moveDir;
    const closePrice = Number((baseOpen + (dirInput === 'BUY' ? delta : -delta)).toFixed(spec.digits));

    const demoRisk: RiskConfig = {
      lotMode: 'FIXED', fixedLotSize: 0.2, riskPercentPerTrade: 1, stopLossPoints: 250, takeProfitPoints: 500,
      useTrailingStop: false, trailingStopPoints: 180, trailingStepPoints: 40, useBreakEven: false,
      breakEvenTriggerPoints: 200, breakEvenOffsetPoints: 20, maxOpenPositions: 5, maxDailyLossPercent: 5, maxDrawdownPercent: 20,
    };
    const demoCosts: CostConfig = { fixedSpreadPoints: 12, commissionPerLotRoundTurn: 7, slippagePoints: 4, simulateSwap: false };

    const normM = store.computeMetricsFromTrades(userId, 'NORMAL');
    const revM = store.computeMetricsFromTrades(userId, 'REVERSE');
    const nAcct = new VirtualAccount(normM.endingBalance, 100, 'NORMAL', 'FORWARD');
    const rAcct = new VirtualAccount(revM.endingBalance, 100, 'REVERSE', 'FORWARD');
    const nowSec = Math.floor(Date.now() / 1000);
    const sigId = `DEMO_LIVE_${nowSec}`;

    const nSig = {
      signalId: `${sigId}_N`, barTime: nowSec, timestamp: new Date().toISOString(), symbol: symbolKey,
      timeframe: 'M15' as const, direction: dirInput as 'BUY' | 'SELL', strategyTag: 'NORMAL' as const,
      entryPrice: baseOpen, confirmed: true, isSample: true, reason: `[DEMO] Interactive ${dirInput} trigger on ${symbolKey}`,
    };
    const rSig = deriveDirectReverse(nSig)!;
    store.data.signals.unshift({ ...nSig, userId, sessionId }, { ...rSig, userId, sessionId });

    const nO = nAcct.openMarketOrder(spec, demoRisk, demoCosts, dirInput, baseOpen, nowSec, nSig.signalId, 'DEMO_INTERACTIVE');
    const rO = rAcct.openMarketOrder(spec, demoRisk, demoCosts, rSig.direction as 'BUY' | 'SELL', baseOpen, nowSec, rSig.signalId, 'DEMO_INTERACTIVE');
    const nTicket = 300000 + Math.floor(Math.random() * 9000);
    if (nO.ok && nO.ticket) {
      const rec = nAcct.closePosition(nO.ticket, spec, demoCosts, closePrice, nowSec + 120, moveDir > 0 ? 'TAKE_PROFIT' : 'STOP_LOSS');
      if (rec) store.data.trades.unshift({ ...rec, ticket: nTicket, userId, sessionId });
    }
    if (rO.ok && rO.ticket) {
      const rec = rAcct.closePosition(rO.ticket, spec, demoCosts, closePrice, nowSec + 120, moveDir > 0 ? 'STOP_LOSS' : 'TAKE_PROFIT');
      if (rec) store.data.trades.unshift({ ...rec, ticket: nTicket + 1, userId, sessionId });
    }

    const updatedN = store.computeMetricsFromTrades(userId, 'NORMAL');
    const updatedR = store.computeMetricsFromTrades(userId, 'REVERSE');
    if (session) {
      session.updatedAt = new Date().toISOString();
      session.normal.balance = updatedN.endingBalance;
      session.normal.equity = updatedN.endingEquity;
      session.normal.netProfit = updatedN.netProfit;
      session.normal.totalTrades = updatedN.totalTrades;
      session.reverse.balance = updatedR.endingBalance;
      session.reverse.equity = updatedR.endingEquity;
      session.reverse.netProfit = updatedR.netProfit;
      session.reverse.totalTrades = updatedR.totalTrades;
      session.equityHistory.push({
        time: session.updatedAt,
        normalEquity: updatedN.endingEquity,
        reverseEquity: updatedR.endingEquity,
      });
    }
    store.save();
    broadcastToUser(userId, 'new_trade', { symbol: symbolKey, direction: dirInput });
    res.json({ ok: true, normalMetrics: updatedN, reverseMetrics: updatedR });
  });

  // Add Virtual Funds (Deposit) to Normal, Reverse, or Both accounts
  app.post('/api/demo/add-funds', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const amount = Number(req.body?.amount || 0);
    const target = (['NORMAL', 'REVERSE', 'BOTH'].includes(req.body?.target) ? req.body.target : 'BOTH') as 'NORMAL' | 'REVERSE' | 'BOTH';
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
      res.status(400).json({ error: 'Amount must be between 1 and 10,000,000' });
      return;
    }
    const settings = store.getOrCreateSettings(userId);
    settings.initialCapital = Number((settings.initialCapital + amount).toFixed(2));
    settings.updatedAt = new Date().toISOString();

    const session = store.data.sessions.find((s) => s.userId === userId);
    if (session) {
      if (target === 'NORMAL' || target === 'BOTH') {
        session.normal.balance = Number((session.normal.balance + amount).toFixed(2));
        session.normal.equity = Number((session.normal.equity + amount).toFixed(2));
      }
      if (target === 'REVERSE' || target === 'BOTH') {
        session.reverse.balance = Number((session.reverse.balance + amount).toFixed(2));
        session.reverse.equity = Number((session.reverse.equity + amount).toFixed(2));
      }
      session.updatedAt = new Date().toISOString();
    }
    store.data.syncLogs.unshift({
      id: crypto.randomUUID(),
      userId,
      sessionId: session?.sessionId || 'DEMO_EURUSD_M15_LIVE',
      endpoint: '/api/demo/add-funds',
      status: 'ok',
      message: `Virtual deposit +$${amount.toLocaleString('en-US')} added to ${target} account`,
      createdAt: new Date().toISOString(),
    });
    store.save();
    broadcastToUser(userId, 'funds_updated', { amount, target, initialCapital: settings.initialCapital });
    res.json({ ok: true, initialCapital: settings.initialCapital, amount, target });
  });

  // Open live virtual position (stays open with real-time floating P/L!)
  app.post('/api/demo/open-position', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const symbol = String(req.body?.symbol || 'EURUSD').toUpperCase();
    const direction = (req.body?.direction === 'SELL' ? 'SELL' : 'BUY') as 'BUY' | 'SELL';
    const volume = Math.max(0.01, Math.min(100, Number(req.body?.volume || 0.2)));
    const mode = (['BOTH', 'NORMAL', 'REVERSE'].includes(req.body?.mode) ? req.body.mode : 'BOTH') as 'BOTH' | 'NORMAL' | 'REVERSE';
    const slPoints = Math.max(0, Number(req.body?.slPoints || 0));
    const tpPoints = Math.max(0, Number(req.body?.tpPoints || 0));

    const quote = liveQuotes.get(symbol) || liveQuotes.get('EURUSD')!;
    const spec = INSTRUMENT_SPECS[symbol] || {
      symbol,
      digits: quote.digits,
      point: quote.point,
      tickSize: quote.point,
      tickValueProfit: quote.point * 100000,
      tickValueLoss: quote.point * 100000,
      contractSize: 100000,
      volumeMin: 0.01,
      volumeMax: 100,
      volumeStep: 0.01,
      stopsLevelPoints: 10,
      swapLong: -2,
      swapShort: 1,
    };

    const session = store.data.sessions.find((s) => s.userId === userId);
    const sessionId = session?.sessionId || 'DEMO_EURUSD_M15_LIVE';
    const nowSec = Math.floor(Date.now() / 1000);
    const baseTicket = Math.floor(400000 + Math.random() * 90000);
    const opened: unknown[] = [];

    const createOne = (tag: 'NORMAL' | 'REVERSE', dir: 'BUY' | 'SELL', ticket: number) => {
      const openPrice = dir === 'BUY' ? quote.ask : quote.bid;
      const sl = slPoints > 0 ? Number((dir === 'BUY' ? openPrice - slPoints * spec.point : openPrice + slPoints * spec.point).toFixed(spec.digits)) : 0;
      const tp = tpPoints > 0 ? Number((dir === 'BUY' ? openPrice + tpPoints * spec.point : openPrice - tpPoints * spec.point).toFixed(spec.digits)) : 0;
      const comm = Number((3.5 * volume).toFixed(2));
      const pos = {
        userId,
        sessionId,
        ticket,
        strategyTag: tag,
        signalId: `LIVE_POS_${ticket}`,
        symbol: quote.symbol,
        direction: dir,
        volume,
        openPrice,
        currentPrice: dir === 'BUY' ? quote.bid : quote.ask,
        stopLoss: sl,
        takeProfit: tp,
        openTime: nowSec,
        lastSwapDay: Math.floor(nowSec / 86400),
        commissionPaid: comm,
        swapAccumulated: 0,
        slippageCost: 0,
        usedMargin: Number((volume * 1000).toFixed(2)),
        floatingPL: 0,
        comment: `LIVE_${tag}`,
        runMode: 'FORWARD' as const,
      };
      store.data.positions.unshift(pos);
      opened.push(pos);
    };

    if (mode === 'NORMAL' || mode === 'BOTH') createOne('NORMAL', direction, baseTicket);
    if (mode === 'REVERSE' || mode === 'BOTH') createOne('REVERSE', direction === 'BUY' ? 'SELL' : 'BUY', baseTicket + 1);

    store.save();
    broadcastToUser(userId, 'position_opened', { opened });
    res.status(201).json({ ok: true, opened });
  });

  // Close a single open virtual position at live market price
  app.post('/api/demo/close-position', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const ticket = Number(req.body?.ticket || 0);
    const idx = store.data.positions.findIndex((p) => p.userId === userId && p.ticket === ticket);
    if (idx < 0) {
      res.status(404).json({ error: 'Open position not found' });
      return;
    }
    const pos = store.data.positions[idx];
    const quote = liveQuotes.get(pos.symbol);
    const closePrice = quote ? (pos.direction === 'BUY' ? quote.bid : quote.ask) : pos.currentPrice;
    const mult = pos.symbol === 'XAUUSD' ? 100 : pos.symbol === 'US30' || pos.symbol === 'NAS100' ? 1 : pos.symbol === 'BTCUSD' || pos.symbol === 'ETHUSD' ? 1 : 100000;
    const diff = pos.direction === 'BUY' ? closePrice - pos.openPrice : pos.openPrice - closePrice;
    const grossPL = Number((diff * mult * pos.volume).toFixed(2));
    const comm = Number((7.0 * pos.volume).toFixed(2));
    const netPL = Number((grossPL - comm + pos.swapAccumulated).toFixed(2));
    const currentMetrics = store.computeMetricsFromTrades(userId, pos.strategyTag);
    const balanceAfter = Number((currentMetrics.endingBalance + netPL).toFixed(2));

    const trade = {
      userId,
      sessionId: pos.sessionId,
      ticket: pos.ticket,
      strategyTag: pos.strategyTag,
      signalId: pos.signalId,
      symbol: pos.symbol,
      direction: pos.direction,
      volume: pos.volume,
      openPrice: pos.openPrice,
      closePrice,
      stopLoss: pos.stopLoss,
      takeProfit: pos.takeProfit,
      openTime: pos.openTime,
      closeTime: Math.floor(Date.now() / 1000),
      grossPL,
      commission: comm,
      swap: pos.swapAccumulated,
      slippageCost: 0,
      netPL,
      balanceAfter,
      closeReason: 'MANUAL_CLOSE',
      runMode: pos.runMode,
    };
    store.data.trades.unshift(trade);
    store.data.positions.splice(idx, 1);

    const session = store.data.sessions.find((s) => s.userId === userId);
    if (session) {
      session.equityHistory.push({
        time: new Date().toISOString(),
        normalEquity: store.computeMetricsFromTrades(userId, 'NORMAL').endingEquity,
        reverseEquity: store.computeMetricsFromTrades(userId, 'REVERSE').endingEquity,
      });
      session.updatedAt = new Date().toISOString();
    }
    store.save();
    broadcastToUser(userId, 'position_closed', trade);
    res.json({ ok: true, trade });
  });

  // Close all open virtual positions at live market prices
  app.post('/api/demo/close-all', requireAuth, (req, res) => {
    const userId = req.auth!.userId;
    const mine = store.data.positions.filter((p) => p.userId === userId);
    let closedCount = 0;
    for (const pos of mine) {
      const quote = liveQuotes.get(pos.symbol);
      const closePrice = quote ? (pos.direction === 'BUY' ? quote.bid : quote.ask) : pos.currentPrice;
      const mult = pos.symbol === 'XAUUSD' ? 100 : pos.symbol === 'US30' || pos.symbol === 'NAS100' ? 1 : pos.symbol === 'BTCUSD' || pos.symbol === 'ETHUSD' ? 1 : 100000;
      const diff = pos.direction === 'BUY' ? closePrice - pos.openPrice : pos.openPrice - closePrice;
      const grossPL = Number((diff * mult * pos.volume).toFixed(2));
      const comm = Number((7.0 * pos.volume).toFixed(2));
      const netPL = Number((grossPL - comm + pos.swapAccumulated).toFixed(2));
      const balanceAfter = Number((store.computeMetricsFromTrades(userId, pos.strategyTag).endingBalance + netPL).toFixed(2));
      store.data.trades.unshift({
        userId,
        sessionId: pos.sessionId,
        ticket: pos.ticket,
        strategyTag: pos.strategyTag,
        signalId: pos.signalId,
        symbol: pos.symbol,
        direction: pos.direction,
        volume: pos.volume,
        openPrice: pos.openPrice,
        closePrice,
        stopLoss: pos.stopLoss,
        takeProfit: pos.takeProfit,
        openTime: pos.openTime,
        closeTime: Math.floor(Date.now() / 1000),
        grossPL,
        commission: comm,
        swap: pos.swapAccumulated,
        slippageCost: 0,
        netPL,
        balanceAfter,
        closeReason: 'CLOSE_ALL',
        runMode: pos.runMode,
      });
      closedCount++;
    }
    store.data.positions = store.data.positions.filter((p) => p.userId !== userId);
    store.save();
    broadcastToUser(userId, 'positions_cleared', { closedCount });
    res.json({ ok: true, closedCount });
  });

  return { app, server, store };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4000);
  const { server } = createApp();
  server.listen(port, () => {
    console.log(`[MT5 Reverse Simulator API] Listening on http://localhost:${port}`);
  });
}
