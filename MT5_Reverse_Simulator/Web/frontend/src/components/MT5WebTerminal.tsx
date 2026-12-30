'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AreaChart as AreaChartIcon,
  BarChart2,
  Calendar,
  Camera,
  CandlestickChart,
  Clock,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  GitCompareArrows,
  LineChart as LineChartIcon,
  List,
  Lock,
  LogOut,
  Maximize2,
  Menu,
  Minus,
  MousePointer2,
  PanelRight,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shapes,
  SlidersHorizontal,
  Square,
  TrendingUp,
  Type,
  Unlock,
  X,
  Zap,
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
import { API_URL, type Metrics, type OverviewResponse, type SettingsRecord, apiFetch, getEffectiveWsUrl } from '@/lib/api';
import MT5AuthDialog from '@/components/MT5AuthDialog';

type Timeframe = 'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1' | 'W1' | 'MN';
type ChartType = 'bar' | 'candle' | 'area' | 'line';
type BottomTab = 'positions' | 'history' | 'signals' | 'comparison' | 'connection' | 'risk' | 'settings';

interface WatchSymbol {
  symbol: string;
  category?: string;
  desc: string;
  bid: number;
  ask: number;
  digits: number;
  changePct: number;
  up: boolean;
  point: number;
  source?: 'live' | 'sim';
}

const ASSET_CATEGORIES = ['All', 'Forex', 'Metals', 'Crypto', 'Indices', 'Energy'] as const;

const INITIAL_WATCHLIST: WatchSymbol[] = [
  // Forex
  { symbol: 'EURUSD', category: 'Forex', desc: 'Euro vs US Dollar', bid: 1.09215, ask: 1.09227, digits: 5, changePct: 0.18, up: true, point: 0.00001, source: 'sim' },
  { symbol: 'GBPUSD', category: 'Forex', desc: 'British Pound vs US Dollar', bid: 1.25840, ask: 1.25852, digits: 5, changePct: 0.11, up: true, point: 0.00001, source: 'sim' },
  { symbol: 'USDJPY', category: 'Forex', desc: 'US Dollar vs Japanese Yen', bid: 156.420, ask: 156.432, digits: 3, changePct: -0.34, up: false, point: 0.001, source: 'sim' },
  { symbol: 'USDCHF', category: 'Forex', desc: 'US Dollar vs Swiss Franc', bid: 0.89640, ask: 0.89654, digits: 5, changePct: 0.09, up: true, point: 0.00001, source: 'sim' },
  { symbol: 'USDCAD', category: 'Forex', desc: 'US Dollar vs Canadian Dollar', bid: 1.43820, ask: 1.43835, digits: 5, changePct: -0.12, up: false, point: 0.00001, source: 'sim' },
  { symbol: 'AUDCAD', category: 'Forex', desc: 'Australian Dollar vs Canadian Dollar', bid: 0.93520, ask: 0.93525, digits: 5, changePct: -0.04, up: false, point: 0.00001, source: 'sim' },
  { symbol: 'AUDJPY', category: 'Forex', desc: 'Australian Dollar vs Japanese Yen', bid: 105.270, ask: 105.276, digits: 3, changePct: -0.40, up: false, point: 0.001, source: 'sim' },
  { symbol: 'EURGBP', category: 'Forex', desc: 'Euro vs British Pound', bid: 0.86788, ask: 0.86796, digits: 5, changePct: 0.05, up: true, point: 0.00001, source: 'sim' },
  // Metals
  { symbol: 'XAUUSD', category: 'Metals', desc: 'Gold vs US Dollar (PAXG Live)', bid: 2631.20, ask: 2631.48, digits: 2, changePct: 0.42, up: true, point: 0.01, source: 'sim' },
  { symbol: 'XAGUSD', category: 'Metals', desc: 'Silver vs US Dollar', bid: 29.85, ask: 29.88, digits: 2, changePct: 0.28, up: true, point: 0.01, source: 'sim' },
  // Crypto
  { symbol: 'BTCUSD', category: 'Crypto', desc: 'Bitcoin vs US Dollar (Live)', bid: 94250.0, ask: 94258.0, digits: 2, changePct: 0.55, up: true, point: 0.01, source: 'sim' },
  { symbol: 'ETHUSD', category: 'Crypto', desc: 'Ethereum vs US Dollar (Live)', bid: 3420.5, ask: 3421.1, digits: 2, changePct: 0.32, up: true, point: 0.01, source: 'sim' },
  { symbol: 'SOLUSD', category: 'Crypto', desc: 'Solana vs US Dollar (Live)', bid: 192.40, ask: 192.45, digits: 2, changePct: 1.12, up: true, point: 0.01, source: 'sim' },
  { symbol: 'BNBUSD', category: 'Crypto', desc: 'BNB vs US Dollar (Live)', bid: 702.80, ask: 703.00, digits: 2, changePct: 0.44, up: true, point: 0.01, source: 'sim' },
  // Indices
  { symbol: 'US30', category: 'Indices', desc: 'Dow Jones Industrial 30', bid: 42350.5, ask: 42353.0, digits: 1, changePct: -0.21, up: false, point: 0.1, source: 'sim' },
  { symbol: 'NAS100', category: 'Indices', desc: 'Nasdaq 100 Index', bid: 21480.2, ask: 21482.0, digits: 1, changePct: 0.65, up: true, point: 0.1, source: 'sim' },
  { symbol: 'SPX500', category: 'Indices', desc: 'S&P 500 Index', bid: 5975.4, ask: 5976.0, digits: 1, changePct: 0.24, up: true, point: 0.1, source: 'sim' },
  { symbol: 'GER40', category: 'Indices', desc: 'Germany DAX 40 Index', bid: 19920.8, ask: 19922.2, digits: 1, changePct: -0.09, up: false, point: 0.1, source: 'sim' },
  // Energy
  { symbol: 'WTIUSD', category: 'Energy', desc: 'WTI Crude Oil Spot', bid: 70.65, ask: 70.69, digits: 2, changePct: 0.37, up: true, point: 0.01, source: 'sim' },
  { symbol: 'BRENT', category: 'Energy', desc: 'Brent Crude Oil Spot', bid: 73.92, ask: 73.96, digits: 2, changePct: 0.29, up: true, point: 0.01, source: 'sim' },
];

const TIMEFRAMES: Timeframe[] = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1', 'MN'];

interface CandleBar {
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  normalSig?: 'BUY' | 'SELL';
  reverseSig?: 'BUY' | 'SELL';
}

const TIMEFRAME_META: Record<Timeframe, { seed: number; volFactor: number; minutesPerBar: number }> = {
  M1:  { seed: 11,  volFactor: 0.28, minutesPerBar: 1 },
  M5:  { seed: 29,  volFactor: 0.45, minutesPerBar: 5 },
  M15: { seed: 47,  volFactor: 0.68, minutesPerBar: 15 },
  M30: { seed: 71,  volFactor: 0.90, minutesPerBar: 30 },
  H1:  { seed: 103, volFactor: 1.25, minutesPerBar: 60 },
  H4:  { seed: 149, volFactor: 2.05, minutesPerBar: 240 },
  D1:  { seed: 197, volFactor: 3.40, minutesPerBar: 1440 },
  W1:  { seed: 251, volFactor: 5.80, minutesPerBar: 10080 },
  MN:  { seed: 307, volFactor: 9.20, minutesPerBar: 43200 },
};

function formatAxisLabel(tf: Timeframe, idx: number, total: number): string {
  const meta = TIMEFRAME_META[tf];
  const now = new Date();
  const barDate = new Date(now.getTime() - (total - 1 - idx) * meta.minutesPerBar * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (tf === 'M1' || tf === 'M5' || tf === 'M15' || tf === 'M30') {
    return `${pad(barDate.getHours())}:${pad(barDate.getMinutes())}`;
  }
  if (tf === 'H1' || tf === 'H4') {
    return `${barDate.getDate()} ${pad(barDate.getHours())}:00`;
  }
  if (tf === 'D1') {
    return barDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  if (tf === 'W1') {
    return barDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return barDate.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

function generateDeterministicCandles(sym: WatchSymbol, tf: Timeframe, count: number): CandleBar[] {
  const meta = TIMEFRAME_META[tf];
  const seedBase = sym.symbol.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) + meta.seed * 13;
  const baseVol = sym.point * (sym.symbol === 'XAUUSD' ? 220 : sym.symbol === 'US30' || sym.symbol === 'NAS100' || sym.symbol === 'BTCUSD' || sym.symbol === 'ETHUSD' ? 820 : 95);
  const volMult = baseVol * meta.volFactor;
  const bars: CandleBar[] = [];
  let price = sym.bid - volMult * 1.4;
  for (let i = 0; i < count; i++) {
    const freq1 = 0.31 + (meta.seed % 11) * 0.03;
    const freq2 = 0.63 + (meta.seed % 7) * 0.05;
    const wave = Math.sin((i + seedBase) * freq1) * 0.68 + Math.cos((i * 1.65 + seedBase) * freq2) * 0.56;
    const open = price;
    const body = wave * volMult * 0.62;
    const close = open + body;
    const wickUp = Math.abs(Math.sin(i * 3.1 + seedBase)) * volMult * 0.42;
    const wickDn = Math.abs(Math.cos(i * 2.3 + seedBase)) * volMult * 0.42;
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDn;
    const bar: CandleBar = {
      label: formatAxisLabel(tf, i, count),
      open: Number(open.toFixed(sym.digits)),
      high: Number(high.toFixed(sym.digits)),
      low: Number(low.toFixed(sym.digits)),
      close: Number(close.toFixed(sym.digits)),
    };
    if (i === Math.floor(count * 0.22) || i === Math.floor(count * 0.68)) {
      bar.normalSig = 'BUY';
      bar.reverseSig = 'SELL';
    } else if (i === Math.floor(count * 0.45) || i === Math.floor(count * 0.85)) {
      bar.normalSig = 'SELL';
      bar.reverseSig = 'BUY';
    }
    bars.push(bar);
    price = close;
  }
  // Anchor last candle close to live bid
  if (bars.length > 0) {
    const last = bars[bars.length - 1];
    last.close = sym.bid;
    last.high = Math.max(last.high, sym.bid);
    last.low = Math.min(last.low, sym.bid);
  }
  return bars;
}

const fmtMt5Num = (v: number) => {
  const neg = v < 0;
  const parts = Math.abs(v).toFixed(2).split('.');
  const spaced = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${neg ? '-' : ''}${spaced}.${parts[1]}`;
};

export default function MT5WebTerminal() {
  const [token, setToken] = useState('');
  const [userId, setUserId] = useState('');
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Terminal UI states
  const [chartType, setChartType] = useState<ChartType>('candle');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('EURUSD');
  const [watchlist, setWatchlist] = useState<WatchSymbol[]>(INITIAL_WATCHLIST);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMarketWatch, setShowMarketWatch] = useState(true);
  const [showOneClick, setShowOneClick] = useState(false);
  const [showSignals, setShowSignals] = useState(true);
  const [showDrawings, setShowDrawings] = useState(true);
  const [drawingsLocked, setDrawingsLocked] = useState(false);
  const [zoomBars, setZoomBars] = useState(56);
  const [bottomTab, setBottomTab] = useState<BottomTab>('positions');
  const [strategyFilter, setStrategyFilter] = useState<'BOTH' | 'NORMAL' | 'REVERSE'>('BOTH');
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderLot, setOrderLot] = useState(0.2);
  const [orderMode, setOrderMode] = useState<'BOTH' | 'NORMAL' | 'REVERSE'>('BOTH');
  const [activeTool, setActiveTool] = useState('crosshair');
  const [crosshairPos, setCrosshairPos] = useState<{ x: number; y: number; price: number } | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<SettingsRecord | null>(null);
  const [saveMsg, setSaveMsg] = useState('');
  const [terminalLabel, setTerminalLabel] = useState('MT5-Client-Demo-Terminal');
  const [issuedToken, setIssuedToken] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [fundsModalOpen, setFundsModalOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState(10000);
  const [depositTarget, setDepositTarget] = useState<'BOTH' | 'NORMAL' | 'REVERSE'>('BOTH');
  const [orderSL, setOrderSL] = useState(0);
  const [orderTP, setOrderTP] = useState(0);
  const [wsConnected, setWsConnected] = useState(false);
  const [invertChart, setInvertChart] = useState(false);
  const [assetCategory, setAssetCategory] = useState<(typeof ASSET_CATEGORIES)[number]>('All');
  // Mobile active view (matches official MT5 mobile bottom bar)
  const [mobileView, setMobileView] = useState<'chart' | 'quotes' | 'trade'>('chart');
  // Chart drag & slide pan state (0 = live edge, >0 = scrolled into history)
  const [panOffset, setPanOffset] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const dragRef = React.useRef<{ active: boolean; startX: number; startPan: number; width: number }>({
    active: false,
    startX: 0,
    startPan: 0,
    width: 1,
  });

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> });
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function handleInstallApp() {
    if (installPrompt) {
      await installPrompt.prompt();
      setInstallPrompt(null);
    } else {
      window.alert('To install:\n• Android Chrome: tap Menu (⋮) → "Install app"\n• iPhone Safari: tap Share → "Add to Home Screen"\n• Desktop Chrome/Edge: click the Install icon (⊕) in the address bar.');
    }
  }

  // Escape key closes modals & menu drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setOrderModalOpen(false);
        setFundsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeSym = useMemo(
    () => watchlist.find((s) => s.symbol === selectedSymbol) || watchlist[0],
    [watchlist, selectedSymbol]
  );

  const filteredWatchlist = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return watchlist.filter((w) => {
      const catOk = assetCategory === 'All' || w.category === assetCategory;
      const searchOk = !q || w.symbol.includes(q) || w.desc.toUpperCase().includes(q);
      return catOk && searchOk;
    });
  }, [watchlist, searchQuery, assetCategory]);

  const totalHistoryBars = 240;
  const fullHistory = useMemo(
    () => generateDeterministicCandles(activeSym, timeframe, totalHistoryBars),
    [activeSym, timeframe]
  );

  // Slice visible window honoring zoomBars and drag/slide panOffset
  const maxPan = Math.max(0, fullHistory.length - zoomBars);
  const clampedPan = Math.min(maxPan, Math.max(0, Math.round(panOffset)));
  const rawCandles = useMemo(() => {
    const endIdx = fullHistory.length - clampedPan;
    const startIdx = Math.max(0, endIdx - zoomBars);
    return fullHistory.slice(startIdx, endIdx);
  }, [fullHistory, zoomBars, clampedPan]);

  // Exact mathematical chart & candle inversion around current live bid anchor
  const candles = useMemo(() => {
    if (!invertChart) return rawCandles;
    const pivot = activeSym.bid;
    return rawCandles.map((c) => ({
      ...c,
      open: Number((2 * pivot - c.open).toFixed(activeSym.digits)),
      close: Number((2 * pivot - c.close).toFixed(activeSym.digits)),
      high: Number((2 * pivot - c.low).toFixed(activeSym.digits)),
      low: Number((2 * pivot - c.high).toFixed(activeSym.digits)),
      normalSig: c.normalSig ? (c.normalSig === 'BUY' ? 'SELL' : 'BUY') : undefined,
      reverseSig: c.reverseSig ? (c.reverseSig === 'BUY' ? 'SELL' : 'BUY') : undefined,
    }));
  }, [rawCandles, invertChart, activeSym.bid, activeSym.digits]);

  // Zoom In/Out with automatic Timeframe stepping (e.g. H1 <-> M30 <-> M15 <-> M5 <-> M1)
  const handleZoomIn = useCallback(() => {
    setZoomBars((z) => {
      if (z <= 32) {
        setTimeframe((tf) => {
          const idx = TIMEFRAMES.indexOf(tf);
          return idx > 0 ? TIMEFRAMES[idx - 1] : tf;
        });
        return 56;
      }
      return Math.max(24, z - 8);
    });
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomBars((z) => {
      if (z >= 80) {
        setTimeframe((tf) => {
          const idx = TIMEFRAMES.indexOf(tf);
          return idx < TIMEFRAMES.length - 1 ? TIMEFRAMES[idx + 1] : tf;
        });
        return 48;
      }
      return Math.min(96, z + 8);
    });
  }, []);

  const loadOverview = useCallback(async (authToken: string) => {
    try {
      const res = await apiFetch<OverviewResponse>('/api/dashboard/overview', {}, authToken);
      setData(res);
      setSettingsDraft((prev) => prev || res.settings);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach simulator backend');
    }
  }, []);

  // Restore saved session if present; otherwise display the MT5 Login / Open Demo dialog
  useEffect(() => {
    const saved = window.localStorage.getItem('mt5_rev_sim_token');
    const savedUid = window.localStorage.getItem('mt5_rev_sim_uid');
    if (saved && savedUid) {
      setToken(saved);
      setUserId(savedUid);
      loadOverview(saved);
    }
  }, [loadOverview]);

  function handleAuthenticated(payload: { token: string; userId: string; email: string; isDemo: boolean }) {
    setToken(payload.token);
    setUserId(payload.userId);
    window.localStorage.setItem('mt5_rev_sim_token', payload.token);
    window.localStorage.setItem('mt5_rev_sim_uid', payload.userId);
    window.localStorage.setItem('mt5_rev_sim_email', payload.email);
    window.localStorage.setItem('mt5_rev_sim_demo', payload.isDemo ? '1' : '0');
    loadOverview(payload.token);
  }

  function handleSignOut() {
    window.localStorage.removeItem('mt5_rev_sim_token');
    window.localStorage.removeItem('mt5_rev_sim_uid');
    window.localStorage.removeItem('mt5_rev_sim_email');
    window.localStorage.removeItem('mt5_rev_sim_demo');
    setToken('');
    setUserId('');
    setData(null);
  }

  // Real-time zero-delay WebSocket stream (backend WS locally, OR direct Binance WS on Vercel!)
  useEffect(() => {
    if (!token || !userId) return;
    const effectiveWs = getEffectiveWsUrl();

    if (effectiveWs) {
      apiFetch<{ quotes: WatchSymbol[] }>('/api/market/quotes').then((res) => {
        if (!res?.quotes?.length) return;
        setWatchlist((prev) =>
          prev.map((item) => {
            const live = res.quotes.find((q) => q.symbol === item.symbol);
            return live ? { ...item, ...live } : item;
          })
        );
      }).catch(() => {});

      const ws = new WebSocket(effectiveWs);
      ws.onopen = () => {
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'subscribe', userId }));
      };
      ws.onclose = () => setWsConnected(false);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as { event?: string; payload?: WatchSymbol };
          if (msg.event === 'market_tick' && msg.payload?.symbol) {
            const tick = msg.payload;
            setWatchlist((prev) =>
              prev.map((item) => (item.symbol === tick.symbol ? { ...item, bid: tick.bid, ask: tick.ask, up: tick.up, changePct: tick.changePct, source: tick.source } : item))
            );
            return;
          }
          loadOverview(token);
        } catch {
          loadOverview(token);
        }
      };
      return () => ws.close();
    }

    // Direct Browser → Binance Public Spot WebSocket (works 100% standalone on Vercel!)
    const mapSym: Record<string, string> = {
      BTCUSDT: 'BTCUSD', ETHUSDT: 'ETHUSD', SOLUSDT: 'SOLUSD',
      BNBUSDT: 'BNBUSD', EURUSDT: 'EURUSD', GBPUSDT: 'GBPUSD', PAXGUSDT: 'XAUUSD',
    };
    const binWs = new WebSocket('wss://stream.binance.com:9443/stream?streams=btcusdt@bookTicker/ethusdt@bookTicker/solusdt@bookTicker/bnbusdt@bookTicker/eurusdt@bookTicker/gbpusdt@bookTicker/paxgusdt@bookTicker');
    binWs.onopen = () => setWsConnected(true);
    binWs.onclose = () => setWsConnected(false);
    binWs.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as { data?: { s?: string; b?: string; a?: string } };
        const d = msg.data;
        if (!d?.s || !d.b || !d.a) return;
        const mapped = mapSym[d.s];
        if (!mapped) return;
        setWatchlist((prev) =>
          prev.map((item) => {
            if (item.symbol !== mapped) return item;
            const bid = Number(Number(d.b).toFixed(item.digits));
            const ask = Number(Number(d.a).toFixed(item.digits));
            return { ...item, bid, ask, up: bid >= item.bid, source: 'live' };
          })
        );
      } catch { /* ignore */ }
    };
    const simTimer = window.setInterval(() => {
      setWatchlist((prev) =>
        prev.map((item) => {
          if (item.source === 'live') return item;
          const spread = item.ask - item.bid;
          const step = (Math.random() - 0.495) * 2 * item.point * 2;
          const nextBid = Number((item.bid + step).toFixed(item.digits));
          return { ...item, bid: nextBid, ask: Number((nextBid + spread).toFixed(item.digits)), up: step >= 0 };
        })
      );
    }, 450);
    return () => {
      binWs.close();
      window.clearInterval(simTimer);
    };
  }, [token, userId, loadOverview]);

  async function executeOrder(direction: 'BUY' | 'SELL') {
    if (!token) return;
    setBusy(true);
    try {
      await apiFetch('/api/demo/open-position', {
        method: 'POST',
        body: JSON.stringify({
          symbol: selectedSymbol,
          direction,
          volume: orderLot,
          mode: orderMode,
          slPoints: orderSL,
          tpPoints: orderTP,
        }),
      }, token);
      await loadOverview(token);
      setOrderModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order execution failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleClosePosition(ticket: number) {
    if (!token) return;
    setBusy(true);
    try {
      await apiFetch('/api/demo/close-position', {
        method: 'POST',
        body: JSON.stringify({ ticket }),
      }, token);
      await loadOverview(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Close position failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseAll() {
    if (!token) return;
    setBusy(true);
    try {
      await apiFetch('/api/demo/close-all', { method: 'POST' }, token);
      await loadOverview(token);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddFunds(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    try {
      await apiFetch('/api/demo/add-funds', {
        method: 'POST',
        body: JSON.stringify({ amount: depositAmount, target: depositTarget }),
      }, token);
      await loadOverview(token);
      setFundsModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add virtual funds');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetDemo() {
    if (!token) return;
    setBusy(true);
    try {
      await apiFetch('/api/demo/reset', { method: 'POST' }, token);
      await loadOverview(token);
    } finally {
      setBusy(false);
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
    a.download = 'mt5_reverse_simulator_trades.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCreateToken() {
    if (!token) return;
    const res = await apiFetch<{ apiToken: string }>('/api/mt5/connections', {
      method: 'POST',
      body: JSON.stringify({ terminalLabel }),
    }, token);
    setIssuedToken(res.apiToken);
    loadOverview(token);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !settingsDraft) return;
    setSaveMsg('');
    await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(settingsDraft) }, token);
    setSaveMsg('Settings saved.');
    loadOverview(token);
  }

  // Price bounds for SVG chart (responsive viewBox so candles & labels stay crisp on mobile!)
  const { minPrice, maxPrice, priceRange } = useMemo(() => {
    let mn = Infinity;
    let mx = -Infinity;
    for (const c of candles) {
      if (c.low < mn) mn = c.low;
      if (c.high > mx) mx = c.high;
    }
    const pad = (mx - mn) * 0.12 || activeSym.point * 100;
    return { minPrice: mn - pad, maxPrice: mx + pad, priceRange: mx - mn + pad * 2 };
  }, [candles, activeSym.point]);

  const chartW = isMobile ? 420 : 920;
  const chartH = isMobile ? 360 : 320;
  const axisW = isMobile ? 64 : 72;
  const plotW = chartW - axisW;
  const plotH = chartH - 28;
  const yOf = (p: number) => plotH - ((p - minPrice) / priceRange) * plotH;
  const stepX = plotW / Math.max(1, candles.length);

  const nm: Metrics | undefined = data?.normalMetrics;
  const rm: Metrics | undefined = data?.reverseMetrics;
  // Recompute real-time floating P/L on EVERY live market tick with zero delay
  const livePositions = useMemo(() => {
    const raw = data?.openPositions || [];
    return raw
      .filter((p) => strategyFilter === 'BOTH' || p.strategyTag === strategyFilter)
      .map((p) => {
        const quote = watchlist.find((w) => w.symbol === p.symbol);
        if (!quote) return p;
        const currPrice = p.direction === 'BUY' ? quote.bid : quote.ask;
        const mult = p.symbol === 'XAUUSD' ? 100 : p.symbol === 'US30' || p.symbol === 'NAS100' || p.symbol === 'BTCUSD' || p.symbol === 'ETHUSD' ? 1 : 100000;
        const diff = p.direction === 'BUY' ? currPrice - p.openPrice : p.openPrice - currPrice;
        const floatingPL = Number((diff * mult * p.volume).toFixed(2));
        return { ...p, currentPrice: currPrice, floatingPL };
      });
  }, [data?.openPositions, watchlist, strategyFilter]);

  const displayPositions = livePositions;
  const displayTrades = (data?.recentTrades || []).filter(
    (t) => strategyFilter === 'BOTH' || t.strategyTag === strategyFilter
  );
  const floatingSum = displayPositions.reduce((a, p) => a + p.floatingPL, 0);
  const baseSessionBal =
    strategyFilter === 'REVERSE'
      ? (data?.latestSession?.reverse?.balance ?? rm?.endingBalance ?? 10000)
      : (data?.latestSession?.normal?.balance ?? nm?.endingBalance ?? 10000);
  const summaryBalance = baseSessionBal;
  const summaryEquity = summaryBalance + floatingSum;
  const summaryMargin = displayPositions.reduce((a, p) => a + p.volume * 1000, 0);
  const summaryFreeMargin = summaryEquity - summaryMargin;
  const summaryLevel = summaryMargin > 0 ? (summaryEquity / summaryMargin) * 100 : 0;

  const compareBarData = nm && rm ? [
    { name: 'Net P/L', Normal: nm.netProfit, Reverse: rm.netProfit },
    { name: 'Gross Profit', Normal: nm.grossProfit, Reverse: rm.grossProfit },
    { name: 'Gross Loss', Normal: nm.grossLoss, Reverse: rm.grossLoss },
    { name: 'Costs', Normal: nm.totalTradingCosts, Reverse: rm.totalTradingCosts },
  ] : [];

  if (!token) {
    return <MT5AuthDialog onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-[#1E222D] select-none">
      {/* ============== MOBILE TOP HEADER (Clean, zero clipping on 360px+) ============== */}
      <header className="flex h-[48px] shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white px-2 md:hidden">
        <div className="flex items-center gap-2 min-w-0">
          <button
            aria-label="Open menu"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-[#333333] hover:bg-[#F5F7FA]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[14px] font-semibold leading-tight text-[#1E222D]">
              <span className="truncate">{activeSym.symbol}</span>
              <span className="text-[11px] font-medium text-[#1976D2]">{timeframe}</span>
              {invertChart && (
                <span className="rounded bg-[#EF5350] px-1 py-0.2 text-[9px] font-bold text-white">INV</span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-[#5D606B] leading-tight">
              <span className={`h-1.5 w-1.5 rounded-full ${wsConnected ? 'bg-[#26A69A]' : 'bg-amber-400'}`} />
              <span>{wsConnected ? 'Live' : 'Connecting'}</span>
              <span className="mx-0.5">·</span>
              <span className="tabular-nums font-medium">{activeSym.bid.toFixed(activeSym.digits)}</span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => setInvertChart((v) => !v)}
            className={`h-8 rounded px-2 text-[11px] font-semibold ${
              invertChart ? 'bg-[#EF5350] text-white' : 'bg-[#F0F3F7] text-[#333333]'
            }`}
          >
            {invertChart ? 'Normal' : 'Invert'}
          </button>
          <button
            onClick={() => setFundsModalOpen(true)}
            className="h-8 rounded bg-[#E3F2FD] px-2.5 text-[11px] font-semibold text-[#1976D2]"
          >
            + Funds
          </button>
        </div>
      </header>

      {/* ============== DESKTOP TOP SLIM TOOLBAR (42px, Pixel-Exact MT5 Web) ============== */}
      <header className="hidden h-[42px] shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white px-0 text-[12px] md:flex">
        <div className="flex items-center overflow-x-auto">
          {/* Hamburger aligned directly over 44px left rail */}
          <button
            title="Menu"
            onClick={() => setMenuOpen((v) => !v)}
            className={`flex h-[42px] w-[44px] shrink-0 items-center justify-center transition-colors ${
              menuOpen ? 'text-[#1976D2]' : 'text-[#333333] hover:bg-[#F5F7FA]'
            }`}
          >
            <Menu className="h-[18px] w-[18px] stroke-[1.6]" />
          </button>

          <div className="h-[24px] w-px bg-[#E5E7EB]" />

          {/* Chart Type Selector (no bg pill — blue stroke only on active) */}
          <div className="flex items-center gap-0.5 px-2">
            <button
              title="Bar Chart"
              onClick={() => setChartType('bar')}
              className={`flex h-7 w-7 items-center justify-center ${chartType === 'bar' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <BarChart2 className="h-[17px] w-[17px] stroke-[1.6]" />
            </button>
            <button
              title="Candlesticks"
              onClick={() => setChartType('candle')}
              className={`flex h-7 w-7 items-center justify-center ${chartType === 'candle' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <CandlestickChart className="h-[17px] w-[17px] stroke-[1.6]" />
            </button>
            <button
              title="Area Chart"
              onClick={() => setChartType('area')}
              className={`flex h-7 w-7 items-center justify-center ${chartType === 'area' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <AreaChartIcon className="h-[17px] w-[17px] stroke-[1.6]" />
            </button>
            <button
              title="Line Chart"
              onClick={() => setChartType('line')}
              className={`flex h-7 w-7 items-center justify-center ${chartType === 'line' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <LineChartIcon className="h-[17px] w-[17px] stroke-[1.6]" />
            </button>
          </div>

          <div className="h-[24px] w-px bg-[#E5E7EB]" />

          {/* Timeframe Selector (text-only, active = blue text, NO background fill) */}
          <div className="flex items-center gap-0.5 px-2">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`h-7 px-2 text-[12px] transition-colors ${
                  timeframe === tf
                    ? 'text-[#1976D2] font-medium'
                    : 'text-[#333333] hover:text-[#1976D2]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <div className="h-[24px] w-px bg-[#E5E7EB]" />

          {/* One-Click Trading & New Order (flat, no border/bg) */}
          <div className="flex items-center gap-1 px-2">
            <button
              title="One-Click Trading"
              onClick={() => setShowOneClick((v) => !v)}
              className={`flex h-7 w-7 items-center justify-center ${showOneClick ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <rect x="1.5" y="4" width="6" height="8" rx="1" fill="#EF5350" />
                <rect x="8.5" y="4" width="6" height="8" rx="1" fill="#1976D2" />
              </svg>
            </button>
            <button
              onClick={() => setOrderModalOpen(true)}
              className="flex h-7 items-center gap-1.5 px-2 text-[12px] font-normal text-[#333333] hover:text-[#1976D2]"
            >
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="6.5" stroke="#1976D2" strokeWidth="1.4" />
                <path d="M8 1.5 A6.5 6.5 0 0 1 14.5 8 L8 8 Z" fill="#EF5350" />
              </svg>
              <span>New Order</span>
            </button>
          </div>

          <div className="h-[24px] w-px bg-[#E5E7EB]" />

          {/* Zoom Controls (auto-shifts timeframe at limits!) */}
          <div className="flex items-center gap-0.5 px-1.5">
            <button
              title="Zoom In (+ / Lower Timeframe)"
              onClick={handleZoomIn}
              className="flex h-7 w-7 items-center justify-center text-[#4B5563] hover:text-[#111827]"
            >
              <Plus className="h-[17px] w-[17px] stroke-[1.6]" />
            </button>
            <button
              title="Zoom Out (- / Higher Timeframe)"
              onClick={handleZoomOut}
              className="flex h-7 w-7 items-center justify-center text-[#4B5563] hover:text-[#111827]"
            >
              <Minus className="h-[17px] w-[17px] stroke-[1.6]" />
            </button>
          </div>

          <div className="h-[24px] w-px bg-[#E5E7EB]" />

          {/* Indicators (N/R Signals) & Calendar */}
          <div className="flex items-center gap-0.5 px-1.5">
            <button
              title="Toggle Normal & Reverse Indicator Signals"
              onClick={() => setShowSignals((v) => !v)}
              className={`flex h-7 w-7 items-center justify-center ${showSignals ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <Activity className="h-[17px] w-[17px] stroke-[1.6]" />
            </button>
            <button
              title="Economic Calendar / Strategy Comparison"
              onClick={() => setBottomTab('comparison')}
              className={`flex h-7 w-7 items-center justify-center ${bottomTab === 'comparison' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <Calendar className="h-[16px] w-[16px] stroke-[1.6]" />
            </button>
          </div>

          <div className="h-[24px] w-px bg-[#E5E7EB]" />

          {/* MAIN FEATURE: INVERT CHART (exact same candles mirrored vertically) */}
          <div className="flex items-center px-1.5">
            <button
              title="Invert Chart (Flip Candles & Signals Vertically)"
              onClick={() => setInvertChart((v) => !v)}
              className={`flex h-[26px] items-center gap-1 rounded-[3px] px-2 text-[11px] font-medium transition-colors ${
                invertChart
                  ? 'bg-[#EF5350] text-white'
                  : 'text-[#333333] hover:bg-[#E3F2FD] hover:text-[#1976D2]'
              }`}
            >
              <GitCompareArrows className="h-[14px] w-[14px] stroke-[1.8]" />
              <span>{invertChart ? 'Inverted' : 'Invert Chart'}</span>
            </button>
          </div>

          <div className="h-[24px] w-px bg-[#E5E7EB]" />

          {/* Right-Panel / Market Watch Toggle (active = light-blue rounded square!) */}
          <div className="flex items-center px-2">
            <button
              title="Toggle Market Watch"
              onClick={() => setShowMarketWatch((v) => !v)}
              className={`flex h-[26px] w-[26px] items-center justify-center rounded-[3px] ${
                showMarketWatch ? 'bg-[#E3F2FD] text-[#1976D2]' : 'text-[#4B5563] hover:bg-[#F5F7FA]'
              }`}
            >
              <PanelRight className="h-[16px] w-[16px] stroke-[1.6]" />
            </button>
          </div>
        </div>

        {/* Far Right Icons: Screenshot & Fullscreen (clean MT5 exact) */}
        <div className="flex shrink-0 items-center gap-1 pr-2">
          <button
            title={wsConnected ? 'Live WebSocket Feed Active' : 'Connecting Live Feed'}
            onClick={() => setFundsModalOpen(true)}
            className="flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-[#1976D2] hover:bg-[#E3F2FD]"
          >
            <Plus className="h-3 w-3" />
            <span className="hidden sm:inline">Funds</span>
          </button>
          <button
            title="Screenshot"
            onClick={() => window.print()}
            className="flex h-7 w-7 items-center justify-center text-[#4B5563] hover:text-[#111827]"
          >
            <Camera className="h-[17px] w-[17px] stroke-[1.6]" />
          </button>
          <button
            title="Fullscreen"
            onClick={() => {
              if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
              else document.exitFullscreen?.();
            }}
            className="flex h-7 w-7 items-center justify-center text-[#4B5563] hover:text-[#111827]"
          >
            <Maximize2 className="h-[16px] w-[16px] stroke-[1.6]" />
          </button>
        </div>
      </header>

      {/* ============== MAIN BODY: LEFT RAIL + (CHART + MARKET WATCH) + BOTTOM TOOLBOX ============== */}
      <div className="flex flex-1 overflow-hidden">
        {/* Far-Left Slim Icon Rail (44px, Desktop only so mobile has zero cropping) */}
        <aside className="hidden w-[44px] shrink-0 flex-col items-center justify-between border-r border-[#E5E7EB] bg-white py-2 overflow-y-auto md:flex">
          <div className="flex flex-col items-center gap-0.5">
            {[
              { id: 'crosshair', icon: Crosshair, label: 'Crosshair' },
              { id: 'trend', icon: TrendingUp, label: 'Trend Line' },
              { id: 'channel', icon: SlidersHorizontal, label: 'Parallel Channel / Levels' },
              { id: 'shapes', icon: Square, label: 'Rectangle / Shape' },
              { id: 'poly', icon: Shapes, label: 'Geometric Objects' },
              { id: 'text', icon: Type, label: 'Text Label' },
            ].map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                title={label}
                onClick={() => setActiveTool(id)}
                className={`flex h-8 w-8 items-center justify-center transition-colors ${activeTool === id ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
              >
                <Icon className="h-[16px] w-[16px] stroke-[1.6]" />
              </button>
            ))}

            <button
              title={showDrawings ? 'Hide Drawings' : 'Show Drawings'}
              onClick={() => setShowDrawings((v) => !v)}
              className="flex h-8 w-8 items-center justify-center text-[#4B5563] hover:text-[#111827]"
            >
              {showDrawings ? <Eye className="h-[16px] w-[16px] stroke-[1.6]" /> : <EyeOff className="h-[16px] w-[16px] stroke-[1.6]" />}
            </button>
            <button
              title={drawingsLocked ? 'Unlock Drawings' : 'Lock Drawings'}
              onClick={() => setDrawingsLocked((v) => !v)}
              className="flex h-8 w-8 items-center justify-center text-[#4B5563] hover:text-[#111827]"
            >
              {drawingsLocked ? <Lock className="h-[16px] w-[16px] stroke-[1.6]" /> : <Unlock className="h-[16px] w-[16px] stroke-[1.6]" />}
            </button>
          </div>

          {/* Lower rail panel switchers (NO top tabs in bottom toolbox — exact MT5!) */}
          <div className="flex flex-col items-center gap-0.5 pt-4">
            <button
              title="Normal vs Reverse Comparison"
              onClick={() => setBottomTab('comparison')}
              className={`flex h-8 w-8 items-center justify-center ${bottomTab === 'comparison' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <GitCompareArrows className="h-[16px] w-[16px] stroke-[1.6]" />
            </button>
            <button
              title="Signals (Normal & Reverse)"
              onClick={() => setBottomTab('signals')}
              className={`flex h-8 w-8 items-center justify-center ${bottomTab === 'signals' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <Activity className="h-[16px] w-[16px] stroke-[1.6]" />
            </button>
            <button
              title="Trade / Positions"
              onClick={() => setBottomTab('positions')}
              className={`flex h-8 w-8 items-center justify-center ${bottomTab === 'positions' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <List className="h-[17px] w-[17px] stroke-[1.8]" />
            </button>
            <button
              title="History"
              onClick={() => setBottomTab('history')}
              className={`flex h-8 w-8 items-center justify-center ${bottomTab === 'history' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <Clock className="h-[16px] w-[16px] stroke-[1.6]" />
            </button>
            <button
              title="Settings"
              onClick={() => setBottomTab('settings')}
              className={`flex h-8 w-8 items-center justify-center ${bottomTab === 'settings' ? 'text-[#1976D2]' : 'text-[#4B5563] hover:text-[#111827]'}`}
            >
              <Settings className="h-[16px] w-[16px] stroke-[1.6]" />
            </button>
          </div>
        </aside>

        {/* Right Split Container: Top (Chart + Market Watch) & Bottom (Toolbox) */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* UPPER PANE: Chart Canvas + Market Watch */}
          <div className={`${mobileView === 'trade' ? 'hidden md:flex' : 'flex'} flex-1 flex-col md:flex-row md:flex-[60] min-h-0 overflow-hidden border-b border-[#E5E7EB]`}>
            {/* Main Chart Area */}
            <div className={`${mobileView === 'quotes' ? 'hidden md:block' : 'flex flex-col md:block'} relative flex-1 min-h-0 overflow-hidden bg-white`}>
              {/* Mobile Compact Timeframe + Zoom Strip (inside Chart view) */}
              <div className="flex items-center justify-between gap-1 border-b border-[#E5E7EB] bg-[#FAFAFB] px-2 py-1 md:hidden">
                <div className="flex items-center gap-0.5 overflow-x-auto">
                  {(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1', 'MN'] as Timeframe[]).map((tf) => (
                    <button
                      key={tf}
                      onClick={() => { setTimeframe(tf); setPanOffset(0); }}
                      className={`shrink-0 rounded px-2 py-1 text-[11px] font-medium ${
                        timeframe === tf ? 'bg-[#E3F2FD] text-[#1976D2] font-semibold' : 'text-[#5D606B]'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
                <div className="flex shrink-0 items-center gap-0.5 pl-1 border-l border-[#E5E7EB]">
                  <button onClick={handleZoomIn} className="flex h-7 w-7 items-center justify-center rounded text-[#333333] active:bg-[#E5E7EB]" aria-label="Zoom in"><Plus className="h-4 w-4" /></button>
                  <button onClick={handleZoomOut} className="flex h-7 w-7 items-center justify-center rounded text-[#333333] active:bg-[#E5E7EB]" aria-label="Zoom out"><Minus className="h-4 w-4" /></button>
                </div>
              </div>

              {/* Chart SVG wrapper */}
              <div className="relative flex-1 min-h-0 md:h-full md:w-full">
              {/* Top-Left Inline MT5 Chart Header (exact plain text, shows [INVERTED] when flipped) */}
              <div className="pointer-events-none absolute left-2.5 top-1.5 z-10 flex items-center gap-2 text-[12px] text-[#222222]">
                <span>{activeSym.symbol}, {timeframe}: {activeSym.desc}</span>
                {invertChart && (
                  <span className="rounded bg-[#EF5350] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    INVERTED
                  </span>
                )}
              </div>

              {/* Optional One-Click Trading Floating Widget (MT5 style) */}
              {showOneClick && (
                <div className="absolute left-3 top-8 z-10 flex overflow-hidden rounded border border-[#D1D5DB] bg-white shadow-sm">
                  <button
                    onClick={() => executeOrder('SELL')}
                    disabled={busy}
                    className="flex flex-col items-center bg-[#EF5350] px-3 py-1 text-white hover:bg-[#E53935] disabled:opacity-60"
                  >
                    <span className="text-[9px] font-medium uppercase opacity-90">SELL</span>
                    <span className="text-[12px] font-semibold tabular-nums">{activeSym.bid.toFixed(activeSym.digits)}</span>
                  </button>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={orderLot}
                    onChange={(e) => setOrderLot(Number(e.target.value))}
                    className="w-14 border-x border-[#E0E3E8] text-center text-[11px] font-semibold tabular-nums text-[#1E222D] focus:outline-none"
                  />
                  <button
                    onClick={() => executeOrder('BUY')}
                    disabled={busy}
                    className="flex flex-col items-center bg-[#1976D2] px-3 py-1 text-white hover:bg-[#1565C0] disabled:opacity-60"
                  >
                    <span className="text-[9px] font-medium uppercase opacity-90">BUY</span>
                    <span className="text-[12px] font-semibold tabular-nums">{activeSym.ask.toFixed(activeSym.digits)}</span>
                  </button>
                </div>
              )}

              {/* Return to Live Edge button when user drags/slides back into history */}
              {clampedPan > 0 && (
                <button
                  onClick={() => setPanOffset(0)}
                  className="absolute bottom-8 right-[78px] z-20 rounded bg-[#1976D2] px-2.5 py-1 text-[11px] font-semibold text-white shadow hover:bg-[#1565C0]"
                >
                  Live ▸
                </button>
              )}

              {/* SVG Candlestick / Bar / Area / Line Chart with Touch & Mouse Drag/Slide Panning */}
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                preserveAspectRatio="none"
                className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
                onWheel={(e) => {
                  e.preventDefault();
                  if (e.deltaY < 0) handleZoomIn();
                  else handleZoomOut();
                }}
                onPointerDown={(e) => {
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                  dragRef.current = {
                    active: true,
                    startX: e.clientX,
                    startPan: panOffset,
                    width: e.currentTarget.getBoundingClientRect().width || 1,
                  };
                }}
                onPointerMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (dragRef.current.active) {
                    const dx = e.clientX - dragRef.current.startX;
                    const barsPerPx = zoomBars / Math.max(100, dragRef.current.width);
                    const nextPan = Math.min(maxPan, Math.max(0, dragRef.current.startPan + dx * barsPerPx));
                    setPanOffset(nextPan);
                    return;
                  }
                  const rx = ((e.clientX - rect.left) / rect.width) * chartW;
                  const ry = ((e.clientY - rect.top) / rect.height) * chartH;
                  if (rx <= plotW && ry <= plotH) {
                    const price = minPrice + ((plotH - ry) / plotH) * priceRange;
                    setCrosshairPos({ x: rx, y: ry, price });
                  } else {
                    setCrosshairPos(null);
                  }
                }}
                onPointerUp={() => { dragRef.current.active = false; }}
                onPointerCancel={() => { dragRef.current.active = false; }}
                onPointerLeave={() => { dragRef.current.active = false; setCrosshairPos(null); }}
              >
                {/* Ultra-light MT5 grid lines */}
                {[0.2, 0.4, 0.6, 0.8].map((r) => {
                  const y = plotH * r;
                  const p = minPrice + (1 - r) * priceRange;
                  return (
                    <g key={r}>
                      <line x1={0} y1={y} x2={plotW} y2={y} stroke="#F0F2F5" strokeWidth={1} />
                      <line x1={plotW} y1={y} x2={plotW + 4} y2={y} stroke="#9CA3AF" strokeWidth={1} />
                      <text x={plotW + 7} y={y + 3.5} fontSize={10} fill="#5D606B">
                        {p.toFixed(activeSym.digits)}
                      </text>
                    </g>
                  );
                })}
                {[0.12, 0.25, 0.38, 0.52, 0.65, 0.78, 0.9].map((r, i) => {
                  const x = plotW * r;
                  const barIdx = Math.min(candles.length - 1, Math.floor(r * candles.length));
                  return (
                    <g key={i}>
                      <line x1={x} y1={0} x2={x} y2={plotH} stroke="#F0F2F5" strokeWidth={1} />
                      <text x={x - 6} y={plotH + 16} fontSize={10} fill="#5D606B">
                        {candles[barIdx]?.label}
                      </text>
                    </g>
                  );
                })}

                {/* Axis separators */}
                <line x1={plotW} y1={0} x2={plotW} y2={plotH} stroke="#D1D5DB" strokeWidth={1} />
                <line x1={0} y1={plotH} x2={plotW} y2={plotH} stroke="#D1D5DB" strokeWidth={1} />

                {/* Candles / Bars / Area / Line */}
                {chartType === 'line' || chartType === 'area' ? (
                  <>
                    {chartType === 'area' && (
                      <polygon
                        fill="#1976D2"
                        fillOpacity={0.08}
                        points={`0,${plotH} ${candles.map((c, i) => `${i * stepX + stepX / 2},${yOf(c.close)}`).join(' ')} ${plotW},${plotH}`}
                      />
                    )}
                    <polyline
                      fill="none"
                      stroke="#1976D2"
                      strokeWidth={1.5}
                      points={candles.map((c, i) => `${i * stepX + stepX / 2},${yOf(c.close)}`).join(' ')}
                    />
                  </>
                ) : (
                  candles.map((c, i) => {
                    const cx = i * stepX + stepX / 2;
                    const bull = c.close >= c.open;
                    const clr = bull ? '#26A69A' : '#EF5350';
                    const yTop = yOf(Math.max(c.open, c.close));
                    const yBot = yOf(Math.min(c.open, c.close));
                    const bodyH = Math.max(1.5, yBot - yTop);
                    const cw = Math.max(2.5, stepX * 0.62);

                    return (
                      <g key={i}>
                        <line x1={cx} y1={yOf(c.high)} x2={cx} y2={yOf(c.low)} stroke={clr} strokeWidth={1} />
                        {chartType === 'candle' ? (
                          <rect x={cx - cw / 2} y={yTop} width={cw} height={bodyH} fill={clr} />
                        ) : (
                          <>
                            <line x1={cx - cw / 2} y1={yOf(c.open)} x2={cx} y2={yOf(c.open)} stroke={clr} strokeWidth={1.2} />
                            <line x1={cx} y1={yOf(c.close)} x2={cx + cw / 2} y2={yOf(c.close)} stroke={clr} strokeWidth={1.2} />
                          </>
                        )}

                        {/* Normal & Reverse Signal Markers */}
                        {showSignals && showDrawings && c.normalSig === 'BUY' && (
                          <polygon
                            points={`${cx},${yOf(c.low) + 6} ${cx - 5},${yOf(c.low) + 15} ${cx + 5},${yOf(c.low) + 15}`}
                            fill="#16A34A"
                          />
                        )}
                        {showSignals && showDrawings && c.normalSig === 'SELL' && (
                          <polygon
                            points={`${cx},${yOf(c.high) - 6} ${cx - 5},${yOf(c.high) - 15} ${cx + 5},${yOf(c.high) - 15}`}
                            fill="#DC2626"
                          />
                        )}
                        {showSignals && showDrawings && c.reverseSig === 'SELL' && (
                          <polygon
                            points={`${cx},${yOf(c.high) - 14} ${cx + 4},${yOf(c.high) - 9} ${cx},${yOf(c.high) - 4} ${cx - 4},${yOf(c.high) - 9}`}
                            fill="#EA580C"
                          />
                        )}
                        {showSignals && showDrawings && c.reverseSig === 'BUY' && (
                          <polygon
                            points={`${cx},${yOf(c.low) + 4} ${cx + 4},${yOf(c.low) + 9} ${cx},${yOf(c.low) + 14} ${cx - 4},${yOf(c.low) + 9}`}
                            fill="#1976D2"
                          />
                        )}
                      </g>
                    );
                  })
                )}

                {/* Current Price Dynamic Hairline + Axis Pill Badge (green on up tick, red on down tick) */}
                {(() => {
                  const liveClr = activeSym.up ? '#26A69A' : '#EF5350';
                  return (
                    <>
                      <line x1={0} y1={yOf(activeSym.bid)} x2={plotW} y2={yOf(activeSym.bid)} stroke={liveClr} strokeWidth={1} />
                      <rect x={plotW} y={yOf(activeSym.bid) - 9} width={68} height={18} rx={2} fill={liveClr} />
                      <text x={plotW + 5} y={yOf(activeSym.bid) + 3.5} fontSize={10} fontWeight="600" fill="#FFFFFF">
                        {activeSym.bid.toFixed(activeSym.digits)}
                      </text>
                    </>
                  );
                })()}

                {/* Crosshair */}
                {crosshairPos && activeTool === 'crosshair' && (
                  <g>
                    <line x1={crosshairPos.x} y1={0} x2={crosshairPos.x} y2={plotH} stroke="#94A3B8" strokeDasharray="3 3" strokeWidth={1} />
                    <line x1={0} y1={crosshairPos.y} x2={plotW} y2={crosshairPos.y} stroke="#94A3B8" strokeDasharray="3 3" strokeWidth={1} />
                    <rect x={plotW} y={crosshairPos.y - 9} width={axisW - 2} height={18} rx={2} fill="#1E222D" />
                    <text x={plotW + 4} y={crosshairPos.y + 3.5} fontSize={10} fill="#FFFFFF">
                      {crosshairPos.price.toFixed(activeSym.digits)}
                    </text>
                  </g>
                )}
              </svg>
              </div>

              {/* Mobile Thumb-Friendly Quick Order Bar (always visible under Chart on phones!) */}
              <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] bg-white px-2.5 py-2 md:hidden">
                <button
                  disabled={busy}
                  onClick={() => executeOrder('SELL')}
                  className="flex-1 rounded-[4px] bg-[#EF5350] py-2 text-center text-white active:bg-[#D32F2F] disabled:opacity-60"
                >
                  <div className="text-[9px] font-medium uppercase opacity-90">SELL {orderMode !== 'BOTH' ? `(${orderMode})` : ''}</div>
                  <div className="text-[13px] font-bold tabular-nums leading-tight">{activeSym.bid.toFixed(activeSym.digits)}</div>
                </button>
                <div className="flex flex-col items-center">
                  <span className="text-[9px] text-[#5D606B] mb-0.5">LOT</span>
                  <div className="flex items-center rounded border border-[#DCDCDC] bg-[#FAFAFB]">
                    <button onClick={() => setOrderLot((l) => Math.max(0.01, Number((l - 0.1).toFixed(2))))} className="px-1.5 py-1 text-[13px] font-bold text-[#333333]">−</button>
                    <span className="min-w-[38px] text-center text-[12px] font-semibold tabular-nums">{orderLot.toFixed(2)}</span>
                    <button onClick={() => setOrderLot((l) => Number((l + 0.1).toFixed(2)))} className="px-1.5 py-1 text-[13px] font-bold text-[#333333]">+</button>
                  </div>
                </div>
                <button
                  disabled={busy}
                  onClick={() => executeOrder('BUY')}
                  className="flex-1 rounded-[4px] bg-[#1976D2] py-2 text-center text-white active:bg-[#1565C0] disabled:opacity-60"
                >
                  <div className="text-[9px] font-medium uppercase opacity-90">BUY {orderMode !== 'BOTH' ? `(${orderMode})` : ''}</div>
                  <div className="text-[13px] font-bold tabular-nums leading-tight">{activeSym.ask.toFixed(activeSym.digits)}</div>
                </button>
              </div>
            </div>

            {/* RIGHT PANEL: Market Watch Quotes Table (Full width on mobile Quotes view, ~328px on desktop) */}
            {showMarketWatch && (
              <aside className={`${mobileView === 'quotes' ? 'flex w-full' : 'hidden'} md:flex md:w-[328px] shrink-0 flex-col border-l border-[#E5E7EB] bg-white`}>
                <div className="flex h-[38px] items-center gap-2 border-b border-[#E5E7EB] px-3">
                  <Search className="h-4 w-4 text-[#888888]" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search symbol"
                    className="w-full text-[13px] text-[#1E222D] placeholder-[#9E9E9E] focus:outline-none"
                  />
                  <span
                    title={wsConnected ? 'Live WebSocket Feed Active' : 'Connecting'}
                    className={`h-2 w-2 shrink-0 rounded-full ${wsConnected ? 'bg-[#26A69A]' : 'bg-amber-400'}`}
                  />
                </div>
                {/* All Asset Classes Filter Strip */}
                <div className="flex items-center gap-1 overflow-x-auto border-b border-[#E5E7EB] bg-[#FAFAFB] px-2 py-1 text-[10px]">
                  {ASSET_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setAssetCategory(cat)}
                      className={`shrink-0 rounded px-1.5 py-0.5 font-medium transition-colors ${
                        assetCategory === cat
                          ? 'bg-[#E3F2FD] text-[#1976D2]'
                          : 'text-[#5D606B] hover:text-[#111827]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex-1 overflow-y-auto">
                  <table className="w-full text-[12px]">
                    <thead className="sticky top-0 border-b border-[#E5E7EB] bg-white text-[11px] font-normal text-[#5D606B]">
                      <tr>
                        <th className="py-1.5 pl-3 text-left font-normal">Symbol</th>
                        <th className="py-1.5 px-1.5 text-right font-normal">Bid</th>
                        <th className="py-1.5 px-1.5 text-right font-normal">Ask</th>
                        <th className="py-1.5 pr-3 text-right font-normal">Daily Chg</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredWatchlist.map((w) => {
                        const selected = w.symbol === selectedSymbol;
                        const quoteClr = w.up ? 'text-[#1976D2]' : 'text-[#E53935]';
                        return (
                          <tr
                            key={w.symbol}
                            onClick={() => {
                              setSelectedSymbol(w.symbol);
                              setPanOffset(0);
                              setMobileView('chart');
                            }}
                            className={`cursor-pointer transition-colors ${selected ? 'bg-[#E8F4FD]' : 'hover:bg-[#F5F7FA]'}`}
                          >
                            <td className="flex items-center gap-1.5 py-1.5 pl-3 font-medium text-[#1E222D]">
                              <span className={`text-[9px] ${w.up ? 'text-[#26A69A]' : 'text-[#EF5350]'}`}>
                                {w.up ? '▲' : '▼'}
                              </span>
                              {w.symbol}
                            </td>
                            <td className={`py-1.5 px-1.5 text-right tabular-nums ${quoteClr}`}>
                              {w.bid.toFixed(w.digits)}
                            </td>
                            <td className={`py-1.5 px-1.5 text-right tabular-nums ${quoteClr}`}>
                              {w.ask.toFixed(w.digits)}
                            </td>
                            <td className={`py-1.5 pr-3 text-right tabular-nums ${w.changePct >= 0 ? 'text-[#1976D2]' : 'text-[#E53935]'}`}>
                              {w.changePct >= 0 ? `${w.changePct.toFixed(2)}%` : `${w.changePct.toFixed(2)}%`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </aside>
            )}
          </div>

          {/* LOWER PANE: MT5 Bottom Toolbox (Full screen on mobile Trade view, 40% height on desktop) */}
          <section className={`${mobileView === 'trade' ? 'flex flex-1' : 'hidden'} md:flex md:flex-[40] min-h-0 flex-col bg-white`}>
            {error && (
              <div className="bg-red-50 px-4 py-1 text-[11px] text-red-700 border-b border-red-200">{error}</div>
            )}

            {/* TAB 1: POSITIONS (Mobile Native Cards + Desktop Exact MT5 Table) */}
            {bottomTab === 'positions' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                {/* Mobile Native MT5 Trade Status View */}
                <div className="flex-1 overflow-y-auto md:hidden">
                  <div className="border-b border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium uppercase text-[#5D606B]">Floating P/L</span>
                      <span className={`text-[18px] font-bold tabular-nums ${floatingSum >= 0 ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>
                        {fmtMt5Num(floatingSum)} <span className="text-[12px] text-[#EF5350]">USD</span>
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
                      <div className="flex justify-between"><span className="text-[#5D606B]">Balance:</span><strong className="tabular-nums">{fmtMt5Num(summaryBalance)}</strong></div>
                      <div className="flex justify-between"><span className="text-[#5D606B]">Equity:</span><strong className="tabular-nums">{fmtMt5Num(summaryEquity)}</strong></div>
                      <div className="flex justify-between"><span className="text-[#5D606B]">Margin:</span><strong className="tabular-nums">{fmtMt5Num(summaryMargin)}</strong></div>
                      <div className="flex justify-between"><span className="text-[#5D606B]">Free:</span><strong className="tabular-nums">{fmtMt5Num(summaryFreeMargin)}</strong></div>
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <button onClick={() => setFundsModalOpen(true)} className="flex-1 rounded bg-[#36B357] py-1.5 text-[12px] font-semibold text-white">
                        + Add Funds
                      </button>
                      <button onClick={() => setOrderModalOpen(true)} className="flex-1 rounded bg-[#E3F2FD] py-1.5 text-[12px] font-semibold text-[#1976D2]">
                        New Order
                      </button>
                      {displayPositions.length > 0 && (
                        <button onClick={handleCloseAll} disabled={busy} className="rounded bg-red-50 px-3 py-1.5 text-[12px] font-semibold text-[#EF5350]">
                          Close All
                        </button>
                      )}
                    </div>
                  </div>
                  {displayPositions.length === 0 ? (
                    <div className="py-12 text-center text-[13px] text-[#5D606B]">You don’t have any positions</div>
                  ) : (
                    <div className="divide-y divide-[#E5E7EB]">
                      {displayPositions.map((p) => (
                        <div key={`m-${p.ticket}-${p.strategyTag}`} className="flex items-center justify-between px-3 py-2.5">
                          <div>
                            <div className="flex items-center gap-1.5 text-[13px]">
                              <span className="font-semibold text-[#1E222D]">{p.symbol}</span>
                              <span className={`font-semibold ${p.direction === 'BUY' ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>
                                {p.direction.toLowerCase()} {p.volume.toFixed(2)}
                              </span>
                              <span className={`rounded px-1 py-0.5 text-[9px] font-semibold ${p.strategyTag === 'NORMAL' ? 'bg-slate-100 text-slate-700' : 'bg-blue-50 text-[#1976D2]'}`}>
                                {p.strategyTag}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] tabular-nums text-[#5D606B]">
                              {p.openPrice} → {p.currentPrice}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-[14px] font-bold tabular-nums ${p.floatingPL >= 0 ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>
                              {fmtMt5Num(p.floatingPL)}
                            </span>
                            <button
                              onClick={() => handleClosePosition(p.ticket)}
                              disabled={busy}
                              className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-semibold text-[#EF5350]"
                            >
                              Close
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Desktop Exact MT5 Table */}
                <div className="hidden overflow-auto flex-1 md:block">
                  <table className="w-full text-[12px]">
                    <thead className="sticky top-0 border-b border-[#E5E7EB] bg-white text-[11px] text-[#5D606B]">
                      <tr>
                        <th className="py-1.5 pl-3 text-left font-normal">Symbol</th>
                        <th className="py-1.5 px-2 text-left font-normal">Ticket</th>
                        <th className="py-1.5 px-2 text-left font-normal">Strategy</th>
                        <th className="py-1.5 px-2 text-left font-normal">Type</th>
                        <th className="py-1.5 px-2 text-right font-normal">Volume</th>
                        <th className="py-1.5 px-2 text-right font-normal">Price</th>
                        <th className="py-1.5 px-2 text-right font-normal">S / L</th>
                        <th className="py-1.5 px-2 text-right font-normal">T / P</th>
                        <th className="py-1.5 px-2 text-right font-normal">Price</th>
                        <th className="py-1.5 pr-3 text-right font-normal">Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F2F5]">
                      {/* Account Summary Strip (MT5 exact row right below headers!) */}
                      <tr className="bg-[#F8FAFC] text-[12px]">
                        <td colSpan={8} className="py-1.5 pl-3 text-[#1E222D]">
                          <span className="mr-3">Balance: <strong className="tabular-nums">{fmtMt5Num(summaryBalance)}</strong></span>
                          <span className="mr-3">Equity: <strong className="tabular-nums">{fmtMt5Num(summaryEquity)}</strong></span>
                          <span className="mr-3">Margin: <strong className="tabular-nums">{fmtMt5Num(summaryMargin)}</strong></span>
                          <span className="mr-3">Free margin: <strong className="tabular-nums">{fmtMt5Num(summaryFreeMargin)}</strong></span>
                          <span>Level: <strong className="tabular-nums">{summaryLevel.toFixed(2)}%</strong></span>
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setFundsModalOpen(true)}
                              className="rounded bg-[#E6F2FF] px-2 py-0.5 text-[10px] font-semibold text-[#1976D2] hover:bg-[#D4E8FF]"
                            >
                              + Funds
                            </button>
                            {displayPositions.length > 0 && (
                              <button
                                onClick={handleCloseAll}
                                disabled={busy}
                                className="rounded bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-[#EF5350] hover:bg-red-100"
                              >
                                Close All
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 pr-3 text-right font-semibold tabular-nums whitespace-nowrap">
                          <span className={floatingSum >= 0 ? 'text-[#1976D2]' : 'text-[#EF5350]'}>
                            {fmtMt5Num(floatingSum)}
                          </span>
                          <span className="ml-1.5 font-bold text-[#EF5350]">USD</span>
                        </td>
                      </tr>

                      {displayPositions.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-12 text-center">
                            <div className="text-[13px] text-[#333333]">You don’t have any positions</div>
                            <button
                              onClick={() => setOrderModalOpen(true)}
                              className="mt-3 rounded-[3px] bg-[#E3F2FD] px-4 py-2 text-[12px] font-medium text-[#1976D2] hover:bg-[#D0E8FC]"
                            >
                              Create New Order
                            </button>
                          </td>
                        </tr>
                      ) : (
                        displayPositions.map((p) => (
                          <tr key={`${p.ticket}-${p.strategyTag}`} className="hover:bg-[#F5F7FA]">
                            <td className="py-1.5 pl-3 font-medium">{p.symbol}</td>
                            <td className="py-1.5 px-2 tabular-nums text-[#5D606B]">{p.ticket}</td>
                            <td className="py-1.5 px-2">
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${p.strategyTag === 'NORMAL' ? 'bg-slate-100 text-slate-800' : 'bg-blue-50 text-[#1976D2]'}`}>
                                {p.strategyTag}
                              </span>
                            </td>
                            <td className={`py-1.5 px-2 font-semibold ${p.direction === 'BUY' ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>
                              {p.direction.toLowerCase()}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular-nums">{p.volume.toFixed(2)}</td>
                            <td className="py-1.5 px-2 text-right tabular-nums">{p.openPrice}</td>
                            <td className="py-1.5 px-2 text-right tabular-nums text-[#5D606B]">{p.stopLoss || '0.00000'}</td>
                            <td className="py-1.5 px-2 text-right tabular-nums text-[#5D606B]">{p.takeProfit || '0.00000'}</td>
                            <td className="py-1.5 px-2 text-right tabular-nums">{p.currentPrice}</td>
                            <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums whitespace-nowrap ${p.floatingPL >= 0 ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>
                              <span>{fmtMt5Num(p.floatingPL)}</span>
                              <button
                                title="Close Position"
                                onClick={() => handleClosePosition(p.ticket)}
                                disabled={busy}
                                className="ml-2 inline-flex h-4 w-4 items-center justify-center rounded text-[#888888] hover:bg-red-100 hover:text-[#EF5350]"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 2: HISTORY */}
            {bottomTab === 'history' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] px-3 py-1.5 text-[11px]">
                  <span className="text-[#5D606B]">Closed Virtual Trades ({displayTrades.length})</span>
                  <button
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1 rounded bg-[#E6F2FF] px-2.5 py-1 font-medium text-[#1976D2] hover:bg-[#D4E8FF]"
                  >
                    <Download className="h-3 w-3" /> Export CSV
                  </button>
                </div>
                <div className="flex-1 overflow-auto">
                  {/* Mobile History Cards */}
                  <div className="divide-y divide-[#E5E7EB] md:hidden">
                    {displayTrades.map((t) => (
                      <div key={`mh-${t.ticket}-${t.strategyTag}`} className="flex items-center justify-between px-3 py-2.5">
                        <div>
                          <div className="flex items-center gap-1.5 text-[13px]">
                            <span className="font-semibold text-[#1E222D]">{t.symbol}</span>
                            <span className={`font-semibold ${t.direction === 'BUY' ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>
                              {t.direction.toLowerCase()} {t.volume.toFixed(2)}
                            </span>
                            <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-semibold text-slate-700">{t.strategyTag}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] tabular-nums text-[#5D606B]">
                            {t.openPrice} → {t.closePrice} · Costs ${fmtMt5Num(t.commission + t.slippageCost)}
                          </div>
                        </div>
                        <div className={`text-[14px] font-bold tabular-nums ${t.netPL >= 0 ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>
                          {fmtMt5Num(t.netPL)}
                        </div>
                      </div>
                    ))}
                  </div>
                  <table className="hidden w-full text-[12px] md:table">
                    <thead className="sticky top-0 border-b border-[#E5E7EB] bg-white text-[11px] text-[#5D606B]">
                      <tr>
                        <th className="py-1.5 pl-3 text-left font-normal">Symbol</th>
                        <th className="py-1.5 px-2 text-left font-normal">Ticket</th>
                        <th className="py-1.5 px-2 text-left font-normal">Strategy</th>
                        <th className="py-1.5 px-2 text-left font-normal">Type</th>
                        <th className="py-1.5 px-2 text-right font-normal">Volume</th>
                        <th className="py-1.5 px-2 text-right font-normal">Open</th>
                        <th className="py-1.5 px-2 text-right font-normal">Close</th>
                        <th className="py-1.5 px-2 text-right font-normal">Costs</th>
                        <th className="py-1.5 pr-3 text-right font-normal">Net Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F2F5]">
                      {displayTrades.map((t) => (
                        <tr key={`${t.ticket}-${t.strategyTag}`} className="hover:bg-[#F5F7FA]">
                          <td className="py-1.5 pl-3 font-medium">{t.symbol}</td>
                          <td className="py-1.5 px-2 tabular-nums text-[#5D606B]">{t.ticket}</td>
                          <td className="py-1.5 px-2 text-[11px] font-medium">{t.strategyTag}</td>
                          <td className={`py-1.5 px-2 font-semibold ${t.direction === 'BUY' ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>{t.direction.toLowerCase()}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{t.volume.toFixed(2)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{t.openPrice}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{t.closePrice}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-[#5D606B]">{fmtMt5Num(t.commission + t.slippageCost)}</td>
                          <td className={`py-1.5 pr-3 text-right font-semibold tabular-nums ${t.netPL >= 0 ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>
                            {fmtMt5Num(t.netPL)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: SIGNALS */}
            {bottomTab === 'signals' && (
              <div className="flex-1 overflow-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 border-b border-[#E5E7EB] bg-white text-[11px] text-[#5D606B]">
                    <tr>
                      <th className="py-1.5 pl-3 text-left font-normal">Time</th>
                      <th className="py-1.5 px-2 text-left font-normal">Strategy</th>
                      <th className="py-1.5 px-2 text-left font-normal">Symbol</th>
                      <th className="py-1.5 px-2 text-left font-normal">Signal</th>
                      <th className="py-1.5 px-2 text-right font-normal">Entry</th>
                      <th className="py-1.5 pr-3 text-left font-normal">Condition</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F2F5]">
                    {(data?.signals || []).map((s) => (
                      <tr key={s.signalId} className="hover:bg-[#F5F7FA]">
                        <td className="py-1.5 pl-3 text-[11px] text-[#5D606B]">{new Date(s.timestamp).toLocaleString()}</td>
                        <td className="py-1.5 px-2 font-medium">{s.strategyTag}</td>
                        <td className="py-1.5 px-2">{s.symbol}</td>
                        <td className={`py-1.5 px-2 font-semibold ${s.direction === 'BUY' ? 'text-[#26A69A]' : 'text-[#EF5350]'}`}>{s.direction}</td>
                        <td className="py-1.5 px-2 text-right tabular-nums">{s.entryPrice}</td>
                        <td className="py-1.5 pr-3 text-[11px] text-[#5D606B]">{s.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 4: NORMAL VS REVERSE ANALYTICS & EQUITY CURVE */}
            {bottomTab === 'comparison' && nm && rm && (
              <div className="grid flex-1 grid-cols-1 gap-4 overflow-auto p-3 lg:grid-cols-3">
                <div className="rounded border border-[#E0E3E8] bg-white p-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase text-[#5D606B]">Equity Curve (Normal vs Reverse)</div>
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={data?.latestSession?.equityHistory || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F0F2F5" />
                        <XAxis dataKey="time" hide />
                        <YAxis tick={{ fontSize: 10 }} stroke="#5D606B" domain={['auto', 'auto']} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Line type="monotone" dataKey="normalEquity" name="Normal" stroke="#1976D2" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="reverseEquity" name="Reverse" stroke="#EF5350" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="rounded border border-[#E0E3E8] bg-white p-3">
                  <div className="mb-2 text-[11px] font-semibold uppercase text-[#5D606B]">Cost-Adjusted Breakdown</div>
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={compareBarData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F0F2F5" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#5D606B" />
                        <YAxis tick={{ fontSize: 10 }} stroke="#5D606B" />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="Normal" fill="#1976D2" />
                        <Bar dataKey="Reverse" fill="#EF5350" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="overflow-auto rounded border border-[#E0E3E8] bg-white">
                  <table className="w-full text-[11px]">
                    <thead className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[#5D606B]">
                      <tr>
                        <th className="py-1.5 pl-2.5 text-left">Metric</th>
                        <th className="py-1.5 px-2 text-right">Normal</th>
                        <th className="py-1.5 pr-2.5 text-right">Reverse</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F2F5] tabular-nums">
                      <tr><td className="py-1 pl-2.5">Total Trades</td><td className="px-2 text-right font-medium">{nm.totalTrades}</td><td className="pr-2.5 text-right font-medium">{rm.totalTrades}</td></tr>
                      <tr><td className="py-1 pl-2.5">Win Rate</td><td className="px-2 text-right font-medium">{nm.winRate.toFixed(1)}%</td><td className="pr-2.5 text-right font-medium">{rm.winRate.toFixed(1)}%</td></tr>
                      <tr><td className="py-1 pl-2.5">Net Profit</td><td className={`px-2 text-right font-semibold ${nm.netProfit >= 0 ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>${fmtMt5Num(nm.netProfit)}</td><td className={`pr-2.5 text-right font-semibold ${rm.netProfit >= 0 ? 'text-[#1976D2]' : 'text-[#EF5350]'}`}>${fmtMt5Num(rm.netProfit)}</td></tr>
                      <tr><td className="py-1 pl-2.5">Profit Factor</td><td className="px-2 text-right">{nm.profitFactor.toFixed(2)}</td><td className="pr-2.5 text-right">{rm.profitFactor.toFixed(2)}</td></tr>
                      <tr><td className="py-1 pl-2.5">Max Drawdown</td><td className="px-2 text-right">{nm.maxDrawdownPct.toFixed(2)}%</td><td className="pr-2.5 text-right">{rm.maxDrawdownPct.toFixed(2)}%</td></tr>
                      <tr><td className="py-1 pl-2.5">Trading Costs</td><td className="px-2 text-right">${fmtMt5Num(nm.totalTradingCosts)}</td><td className="pr-2.5 text-right">${fmtMt5Num(rm.totalTradingCosts)}</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 5: MT5 CONNECTION */}
            {bottomTab === 'connection' && (
              <div className="grid flex-1 grid-cols-1 gap-4 overflow-auto p-3 lg:grid-cols-2">
                <div className="rounded border border-[#E0E3E8] p-3">
                  <div className="text-[12px] font-semibold">Generate MT5 EA API Token</div>
                  <div className="mt-2 flex gap-2">
                    <input value={terminalLabel} onChange={(e) => setTerminalLabel(e.target.value)} className="flex-1 rounded border border-[#D1D5DB] px-2.5 py-1 text-[12px]" />
                    <button onClick={handleCreateToken} className="rounded bg-[#1976D2] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#1565C0]">Create Token</button>
                  </div>
                  {issuedToken && (
                    <div className="mt-2 rounded bg-amber-50 p-2 font-mono text-[10px] break-all border border-amber-200">{issuedToken}</div>
                  )}
                </div>
                <div className="rounded border border-[#E0E3E8] overflow-auto">
                  <table className="w-full text-[11px]">
                    <thead className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[#5D606B]">
                      <tr><th className="py-1.5 pl-2.5 text-left">Terminal</th><th className="py-1.5 px-2 text-left">Status</th><th className="py-1.5 pr-2.5 text-left">Symbol</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F2F5]">
                      {(data?.connections || []).map((c) => (
                        <tr key={c.id}><td className="py-1.5 pl-2.5 font-medium">{c.terminalLabel}</td><td className="py-1.5 px-2 text-[#26A69A] font-semibold uppercase">{c.status}</td><td className="py-1.5 pr-2.5">{c.lastSymbol}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 6 & 7: RISK & SETTINGS */}
            {(bottomTab === 'risk' || bottomTab === 'settings') && settingsDraft && (
              <form onSubmit={handleSaveSettings} className="flex-1 overflow-auto p-3">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-6 text-[11px]">
                  <label className="block"><span className="text-[#5D606B]">Capital ($)</span><input type="number" value={settingsDraft.initialCapital} onChange={(e) => setSettingsDraft({ ...settingsDraft, initialCapital: Number(e.target.value) })} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1" /></label>
                  <label className="block"><span className="text-[#5D606B]">Lot Size</span><input type="number" step="0.01" value={settingsDraft.lotSize} onChange={(e) => setSettingsDraft({ ...settingsDraft, lotSize: Number(e.target.value) })} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1" /></label>
                  <label className="block"><span className="text-[#5D606B]">Risk %</span><input type="number" step="0.1" value={settingsDraft.riskPercent} onChange={(e) => setSettingsDraft({ ...settingsDraft, riskPercent: Number(e.target.value) })} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1" /></label>
                  <label className="block"><span className="text-[#5D606B]">SL (pts)</span><input type="number" value={settingsDraft.stopLossPoints} onChange={(e) => setSettingsDraft({ ...settingsDraft, stopLossPoints: Number(e.target.value) })} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1" /></label>
                  <label className="block"><span className="text-[#5D606B]">TP (pts)</span><input type="number" value={settingsDraft.takeProfitPoints} onChange={(e) => setSettingsDraft({ ...settingsDraft, takeProfitPoints: Number(e.target.value) })} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1" /></label>
                  <label className="block"><span className="text-[#5D606B]">Max DD %</span><input type="number" step="0.5" value={settingsDraft.maxDrawdownPercent} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxDrawdownPercent: Number(e.target.value) })} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1" /></label>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <button type="submit" className="rounded bg-[#1976D2] px-4 py-1.5 text-[12px] font-medium text-white hover:bg-[#1565C0]">Save Parameters</button>
                  {saveMsg && <span className="text-[11px] font-medium text-[#26A69A]">{saveMsg}</span>}
                </div>
              </form>
            )}
          </section>
        </div>
      </div>

      {/* ============== MOBILE MT5 BOTTOM NAVIGATION BAR (md:hidden) ============== */}
      <nav className="flex h-[52px] shrink-0 items-center justify-around border-t border-[#E5E7EB] bg-white text-[10px] font-medium md:hidden">
        <button
          onClick={() => setMobileView('quotes')}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 ${mobileView === 'quotes' ? 'text-[#1976D2]' : 'text-[#5D606B]'}`}
        >
          <TrendingUp className="h-4 w-4" />
          <span>Quotes</span>
        </button>
        <button
          onClick={() => setMobileView('chart')}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 ${mobileView === 'chart' ? 'text-[#1976D2]' : 'text-[#5D606B]'}`}
        >
          <CandlestickChart className="h-4 w-4" />
          <span>Chart</span>
        </button>
        <button
          onClick={() => { setBottomTab('positions'); setMobileView('trade'); }}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 ${mobileView === 'trade' && bottomTab === 'positions' ? 'text-[#1976D2]' : 'text-[#5D606B]'}`}
        >
          <List className="h-4 w-4" />
          <span>Trade</span>
        </button>
        <button
          onClick={() => { setBottomTab('history'); setMobileView('trade'); }}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 ${mobileView === 'trade' && bottomTab === 'history' ? 'text-[#1976D2]' : 'text-[#5D606B]'}`}
        >
          <Clock className="h-4 w-4" />
          <span>History</span>
        </button>
        <button
          onClick={() => { setBottomTab('comparison'); setMobileView('trade'); }}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 ${mobileView === 'trade' && bottomTab === 'comparison' ? 'text-[#1976D2]' : 'text-[#5D606B]'}`}
        >
          <GitCompareArrows className="h-4 w-4" />
          <span>Compare</span>
        </button>
      </nav>

      {/* ============== LEFT SIDE SLIDE-OUT MENU DRAWER ============== */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex">
          {/* Backdrop */}
          <div className="fixed inset-0 bg-black/20" onClick={() => setMenuOpen(false)} />
          {/* Drawer */}
          <div className="relative z-50 flex h-full w-[272px] flex-col border-r border-[#E0E3E8] bg-white shadow-xl">
            <div className="flex h-[52px] items-center justify-between bg-[#2678F2] px-4 text-white">
              <div>
                <div className="text-[13px] font-semibold leading-tight">MT5 Reverse Simulator</div>
                <div className="text-[11px] opacity-90">Server: MT5RevSim-Demo</div>
              </div>
              <button
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-2 text-[13px]">
              <div className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#888888]">
                Terminal Views
              </div>
              {[
                { label: 'Trade / Open Positions', tab: 'positions' as BottomTab, icon: List },
                { label: 'Trade History', tab: 'history' as BottomTab, icon: Clock },
                { label: 'Signals (Normal & Reverse)', tab: 'signals' as BottomTab, icon: Activity },
                { label: 'Normal vs Reverse Analytics', tab: 'comparison' as BottomTab, icon: GitCompareArrows },
                { label: 'MT5 Connection', tab: 'connection' as BottomTab, icon: Zap },
                { label: 'Risk Management', tab: 'risk' as BottomTab, icon: TrendingUp },
                { label: 'Settings', tab: 'settings' as BottomTab, icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                const active = bottomTab === item.tab;
                return (
                  <button
                    key={item.tab}
                    onClick={() => {
                      setBottomTab(item.tab);
                      setMobileView('trade');
                      setMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                      active ? 'bg-[#EEF6FF] font-medium text-[#1976D2]' : 'text-[#1E222D] hover:bg-[#F5F7FA]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-[#1976D2]' : 'text-[#5D606B]'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="my-2 h-px bg-[#E0E3E8]" />

              <div className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#888888]">
                Strategy Mode
              </div>
              <div className="flex gap-1.5 px-4 py-1.5">
                {(['BOTH', 'NORMAL', 'REVERSE'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => { setStrategyFilter(m); setMenuOpen(false); }}
                    className={`flex-1 rounded border py-1 text-[11px] font-semibold ${
                      strategyFilter === m
                        ? 'border-[#1976D2] bg-[#1976D2] text-white'
                        : 'border-[#DCDCDC] bg-white text-[#5D606B] hover:bg-[#F5F7FA]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="my-2 h-px bg-[#E0E3E8]" />

              <div className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#888888]">
                Quick Actions
              </div>
              <button
                onClick={() => { setOrderModalOpen(true); setMenuOpen(false); }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[#1E222D] hover:bg-[#F5F7FA]"
              >
                <Plus className="h-4 w-4 text-[#36B357]" />
                <span>New Virtual Order</span>
              </button>
              <button
                onClick={() => { setInvertChart((v) => !v); setMenuOpen(false); }}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[#1E222D] hover:bg-[#F5F7FA]"
              >
                <span className="flex items-center gap-3">
                  <GitCompareArrows className="h-4 w-4 text-[#EF5350]" />
                  Invert Chart (Mirror Candles)
                </span>
                <span className={`text-[10px] font-semibold ${invertChart ? 'text-[#EF5350]' : 'text-[#888888]'}`}>
                  {invertChart ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                onClick={() => { setShowOneClick((v) => !v); setMenuOpen(false); }}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[#1E222D] hover:bg-[#F5F7FA]"
              >
                <span className="flex items-center gap-3">
                  <Zap className="h-4 w-4 text-[#5D606B]" />
                  One-Click Trading
                </span>
                <span className={`text-[10px] font-semibold ${showOneClick ? 'text-[#26A69A]' : 'text-[#888888]'}`}>
                  {showOneClick ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                onClick={() => { setShowMarketWatch((v) => !v); setMenuOpen(false); }}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[#1E222D] hover:bg-[#F5F7FA]"
              >
                <span className="flex items-center gap-3">
                  <PanelRight className="h-4 w-4 text-[#5D606B]" />
                  Market Watch
                </span>
                <span className={`text-[10px] font-semibold ${showMarketWatch ? 'text-[#26A69A]' : 'text-[#888888]'}`}>
                  {showMarketWatch ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                onClick={() => { handleExportCsv(); setMenuOpen(false); }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[#1E222D] hover:bg-[#F5F7FA]"
              >
                <Download className="h-4 w-4 text-[#5D606B]" />
                <span>Export Trades CSV</span>
              </button>
              <button
                onClick={() => { handleResetDemo(); setMenuOpen(false); }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[#1E222D] hover:bg-[#F5F7FA]"
              >
                <RefreshCw className="h-4 w-4 text-[#5D606B]" />
                <span>Reset Demo Session</span>
              </button>
              {!isInstalled && (
                <button
                  onClick={() => { handleInstallApp(); setMenuOpen(false); }}
                  className="flex w-full items-center gap-3 bg-[#EEF6FF] px-4 py-2.5 text-left font-medium text-[#1976D2] hover:bg-[#E3F2FD]"
                >
                  <Download className="h-4 w-4 text-[#1976D2]" />
                  <span>Install App (Mobile / Desktop)</span>
                </button>
              )}
            </div>

            <div className="border-t border-[#E0E3E8] p-3">
              <button
                onClick={() => { setMenuOpen(false); handleSignOut(); }}
                className="flex w-full items-center justify-center gap-2 rounded-[2px] border border-[#DCDCDC] bg-white py-2 text-[12px] font-medium text-[#EF5350] hover:bg-red-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Switch Account / Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============== CREATE NEW ORDER MODAL (Virtual Only) ============== */}
      {orderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-sm rounded-lg border border-[#E0E3E8] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E0E3E8] px-4 py-3">
              <div className="text-[13px] font-semibold">New Virtual Order — {activeSym.symbol}</div>
              <button onClick={() => setOrderModalOpen(false)}><X className="h-4 w-4 text-[#5D606B]" /></button>
            </div>
            <div className="space-y-3 p-4 text-[12px]">
              <div className="flex justify-between rounded bg-[#F8FAFC] p-2 tabular-nums">
                <div><div className="text-[10px] text-[#5D606B]">BID</div><div className="font-semibold text-[#EF5350]">{activeSym.bid.toFixed(activeSym.digits)}</div></div>
                <div className="text-right"><div className="text-[10px] text-[#5D606B]">ASK</div><div className="font-semibold text-[#1976D2]">{activeSym.ask.toFixed(activeSym.digits)}</div></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="text-[11px] text-[#5D606B]">Volume (Lots)</span>
                  <input type="number" step="0.01" value={orderLot} onChange={(e) => setOrderLot(Number(e.target.value))} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1.5" />
                </label>
                <label>
                  <span className="text-[11px] text-[#5D606B]">Strategy Mode</span>
                  <select value={orderMode} onChange={(e) => setOrderMode(e.target.value as 'BOTH' | 'NORMAL' | 'REVERSE')} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1.5">
                    <option value="BOTH">Normal + Reverse</option>
                    <option value="NORMAL">Normal Only</option>
                    <option value="REVERSE">Reverse Only</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="text-[11px] text-[#5D606B]">Stop Loss (pts)</span>
                  <input type="number" min={0} value={orderSL} onChange={(e) => setOrderSL(Number(e.target.value))} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1.5" />
                </label>
                <label>
                  <span className="text-[11px] text-[#5D606B]">Take Profit (pts)</span>
                  <input type="number" min={0} value={orderTP} onChange={(e) => setOrderTP(Number(e.target.value))} className="mt-1 w-full rounded border border-[#D1D5DB] px-2 py-1.5" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  disabled={busy}
                  onClick={() => executeOrder('SELL')}
                  className="rounded bg-[#EF5350] py-2 font-semibold text-white hover:bg-[#E53935]"
                >
                  Sell by Market
                </button>
                <button
                  disabled={busy}
                  onClick={() => executeOrder('BUY')}
                  className="rounded bg-[#1976D2] py-2 font-semibold text-white hover:bg-[#1565C0]"
                >
                  Buy by Market
                </button>
              </div>
              <p className="text-center text-[10px] text-[#5D606B]">Virtual simulation only. Zero real broker orders are placed.</p>
            </div>
          </div>
        </div>
      )}

      {/* ============== ADD VIRTUAL FUNDS (DEPOSIT) MODAL ============== */}
      {fundsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <form onSubmit={handleAddFunds} className="w-full max-w-sm rounded-lg border border-[#E0E3E8] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#2678F2] px-4 py-3 text-white">
              <div className="text-[13px] font-semibold">Add Virtual Funds (Demo Deposit)</div>
              <button type="button" onClick={() => setFundsModalOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3 p-4 text-[12px]">
              <div>
                <div className="mb-1.5 text-[11px] text-[#5D606B]">Quick Presets</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1000, 5000, 10000, 50000].map((amt) => (
                    <button
                      type="button"
                      key={amt}
                      onClick={() => setDepositAmount(amt)}
                      className={`rounded border py-1.5 text-[11px] font-semibold ${
                        depositAmount === amt
                          ? 'border-[#1976D2] bg-[#E8F4FD] text-[#1976D2]'
                          : 'border-[#DCDCDC] bg-white text-[#333333] hover:bg-[#F5F7FA]'
                      }`}
                    >
                      +${amt / 1000}k
                    </button>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="text-[11px] text-[#5D606B]">Custom Amount (USD)</span>
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#D1D5DB] px-2.5 py-1.5 text-[13px] tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#5D606B]">Target Virtual Account</span>
                <select
                  value={depositTarget}
                  onChange={(e) => setDepositTarget(e.target.value as 'BOTH' | 'NORMAL' | 'REVERSE')}
                  className="mt-1 w-full rounded border border-[#D1D5DB] px-2.5 py-1.5"
                >
                  <option value="BOTH">Both (Normal + Reverse)</option>
                  <option value="NORMAL">Normal Account Only</option>
                  <option value="REVERSE">Reverse Account Only</option>
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setFundsModalOpen(false)} className="rounded border border-[#DCDCDC] px-3 py-1.5 text-[#5D606B]">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded bg-[#36B357] px-4 py-1.5 font-semibold text-white hover:bg-[#2F9E4C] disabled:opacity-60">
                  {busy ? 'Adding...' : `Deposit $${depositAmount.toLocaleString('en-US')}`}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
