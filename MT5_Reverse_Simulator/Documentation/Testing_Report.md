# Testing & Validation Report — MT5 Custom Trading Simulator with Reverse Indicator

**Date:** 2026-12-30  
**Environment:** Windows, Node.js `v24.20.0`, npm `11.19.0`, Python `3.14.2`, Git `2.55.0`  
**MT5 / MetaEditor Availability:** Not installed in default paths on this machine.

---

## 1. Automated Verification Executed (PASS)

### A. Backend TypeScript Build & Automated Test Suite
Command executed: `npm test` (`tsc && node --test dist/tests/simulator.test.js`) in `Web/backend/`  
Result: **9/9 tests passed, 0 failed** (duration: `8093.78 ms`)

| # | Validation Area | Status | Evidence |
|---|---|---|---|
| 1 | Normal BUY signal execution | **PASS** | Virtual execution fills at `bid + spread + slippage`, deducts half round-turn commission on entry, closes with exact net P/L. |
| 2 | Normal SELL signal execution | **PASS** | Short market order opens at `bid - slippage`, closes cleanly with positive net P/L on downward move. |
| 3 | Reverse BUY signal (`DIRECT_REVERSE`) | **PASS** | Normal SELL inverts to Reverse BUY with swapped SL/TP suggestions. |
| 4 | Reverse SELL signal (`DIRECT_REVERSE`) | **PASS** | Normal BUY inverts to Reverse SELL with swapped SL/TP suggestions. |
| 5 | Independent virtual execution (non-opposite P/L) | **PASS** | Both Normal and Reverse lose spread + commission + slippage on a flat market; `nm.netProfit !== -rm.netProfit`. |
| 6 | Exact P/L calculation (Forex, Gold, Indices) | **PASS** | `EURUSD` (+100), `XAUUSD` (+500), `US30` (+200) match exact tick-size / tick-value formulas. |
| 7 | SL / TP automatic execution | **PASS** | Both `TAKE_PROFIT` and `STOP_LOSS` trigger automatically on tick updates. |
| 8 | Trailing Stop & Break-Even | **PASS** | SL advances upward favorably on profit move and never retreats on pullback. |
| 9 | Commission, spread, slippage & daily swap | **PASS** | Multi-day rollover accrues negative EURUSD long swap plus entry/exit commission and slippage cost. |
| 10 | Duplicate signal prevention | **PASS** | `SignalDeduplicator` blocks repeated signals on the same bar timestamp and accepts new bars. |
| 11 | Offline data persistence (disk) | **PASS** | Local JSON store persists trades atomically to disk. |
| 12 | Reconnection synchronization API | **PASS** | Authenticated MT5 Bearer token successfully posts `/api/mt5/sync` and `/api/mt5/trades`, transitioning terminal status to `connected`. |
| 13 | Dashboard overview data accuracy | **PASS** | `/api/dashboard/overview` computes exact metrics from synced trade history. |
| 14 | Strict user access isolation | **PASS** | User B sees `0` trades and `0` connections belonging to User A. |
| 15 | Restart & recovery storage | **PASS** | Persisted JSON store verified on disk after API writes. |

### B. MQL5 Static Safety Audit
Command executed: PowerShell regex audit across all 15 MQL5 files (`.mq5` / `.mqh`).
- Total MQL5 source files: **15** (11 Include modules, 3 Indicators, 1 Expert Advisor)
- Non-comment occurrences of `OrderSend`, `CTrade`, `.Buy(`, `.Sell(`: **0**
- Non-comment occurrences of `WebRequest` inside `MQL5/Indicators/`: **0**

### C. Next.js Frontend Production Build
Command executed: `npm run build` in `Web/frontend/`
- Result: **PASS** — Next.js `15.5.31` compiled cleanly with zero TypeScript or lint errors (`/` static bundle `119 kB`, First Load JS `221 kB`).

---

## 2. Pending Verification (Requires MetaTrader 5 / MetaEditor)

Because MetaEditor (`metaeditor64.exe`) and MetaTrader 5 (`terminal64.exe`) are not installed in this environment, the following items are **PENDING** and must be executed on a machine with MT5 installed:

1. **MetaEditor `.ex5` compilation**:
   - `NormalSignal.mq5` → `NormalSignal.ex5`
   - `ReverseSignal.mq5` → `ReverseSignal.ex5`
   - `SignalVisualizer.mq5` → `SignalVisualizer.ex5`
   - `ReverseSimulatorEA.mq5` → `ReverseSimulatorEA.ex5`
2. **MT5 Visual Mode & Strategy Tester runs** on `M5`, `M15`, and `H1` across Forex (`EURUSD`), Gold (`XAUUSD`), and Indices (`US30`).
3. **Live MT5 `WebRequest` handshake** against the running Node.js backend (`http://localhost:4000`).
4. **Supabase Cloud SQL Migration execution** of `001_initial_schema.sql` against a live Supabase PostgreSQL instance (RLS policy smoke test with two real Supabase Auth users).
5. **Final Client Strategy Rules integration**: Replace `CSampleMovingAverageCrossStrategy` in `SignalEngine.mqh` once the client delivers final entry/exit conditions.
