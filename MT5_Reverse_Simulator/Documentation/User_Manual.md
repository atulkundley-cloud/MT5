# User Manual — MT5 Custom Trading Simulator with Reverse Indicator

## 1. Safety Guarantee
This simulator executes **100% virtual trades**. It contains zero calls to `OrderSend`, `CTrade.Buy`, or `CTrade.Sell`. No real broker orders are ever placed.

## 2. Sample Strategy Notice
Until final client strategy rules are supplied, `SignalEngine.mqh`, `NormalSignal.mq5`, and `ReverseSignal.mq5` ship with a **Sample Test Strategy** (`CSampleMovingAverageCrossStrategy`: EMA 9/21 crossover + RSI filter + Higher-Timeframe trend filter).
- To plug in your final strategy rules, implement the `IStrategyRule` interface in `MQL5/Include/SignalEngine.mqh` and pass it into `CSignalEngine::Init()`.

## 3. Running Normal & Reverse Indicators
- **NormalSignal.mq5**: Plots green BUY arrows and red SELL arrows using closed-candle confirmation (`shift >= 1`) to prevent repainting. Includes optional SL/TP line markers and pop-up/push alerts.
- **ReverseSignal.mq5**: Plots distinct blue/orange diamond markers.
  - **Mode A (`IND_REV_DIRECT`)**: Directly flips Normal BUY → Reverse SELL and Normal SELL → Reverse BUY.
  - **Mode B (`IND_REV_STRATEGY`)**: Evaluates opposite entry conditions independently with separate HTF filter logic and independent SL/TP distances.
- **SignalVisualizer.mq5**: Displays Normal, Reverse, or Both signal sets together with configurable vertical offsets.

## 4. Using `ReverseSimulatorEA.mq5`
1. Attach `ReverseSimulatorEA` to an **M5**, **M15**, or **H1** chart (Forex, Gold `XAUUSD`, or Indices `US30`/`NAS100`).
2. Load a preset from `MQL5/Presets/`:
   - `Default.set` — Both Normal & Reverse accounts active (`DIRECT_REVERSE`).
   - `Normal.set` — Normal strategy account only.
   - `Reverse.set` — Reverse strategy account only (`STRATEGY_REVERSE` with independent SL/TP & trailing stop).
3. Use the on-chart dashboard panel to:
   - Monitor **Balance, Equity, Floating P/L, Realized P/L, Trades / Open** side by side for Normal and Reverse accounts.
   - Switch between **NORMAL**, **REVERSE**, and **BOTH** execution modes.
   - Manually place **V-BUY** / **V-SELL** virtual trades, **CLOSE ALL**, **PAUSE / RESUME**, or **RESET SIM**.
   - View the active MT5-to-Backend connection badge (`OFFLINE`, `SYNCING`, `CONNECTED`).

## 5. Offline Persistence & Restart Recovery
- All session metrics and outbound API events are saved locally under `<MT5 Data Folder>/MQL5/Files/MT5RevSim/`.
- If internet connectivity drops, failed sync payloads are queued in `sync_queue.jsonl` and automatically replayed in FIFO order when connectivity returns.
- Set a fixed `InpSessionId` to recover account state across terminal restarts.

## 6. MT5 Strategy Tester Backtesting
1. Open Strategy Tester (`Ctrl+R`).
2. Select `ReverseSimulatorEA.ex5`, instrument, timeframe (`M5`, `M15`, `H1`), and desired modeling mode.
3. Network sync is automatically disabled during Strategy Tester runs (`MQL_TESTER`).
4. At the end of a backtest, a full Normal vs Reverse comparison summary is printed to the Journal and CSV trade logs are exported to `MQL5/Files/MT5RevSim/`.

## 7. Web Analytics Dashboard
1. Sign up or sign in at `http://localhost:3000`.
2. Go to **MT5 Connection** → create a connection token → paste it into `InpApiToken` inside the MT5 EA inputs (with `InpEnableApiSync = true`).
3. Navigate across Overview, MT5 Connection, Trading Simulator, Normal Strategy, Reverse Strategy, Strategy Comparison, Open Positions, Trade History, Performance Analytics, Risk Management, Reports (CSV export), and Settings.
