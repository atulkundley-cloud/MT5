# API Documentation — MT5 Reverse Trading Simulator Backend

Base URL: `http://localhost:4000`  
WebSocket URL: `ws://localhost:4000/ws`

## Authentication
All protected endpoints require an `Authorization: Bearer <token>` header:
- **Web Dashboard Users**: Receive a signed HMAC-SHA256 JWT from `/api/auth/login` or `/api/auth/register`.
- **MT5 Terminal EA**: Uses a unique MT5 terminal API token generated via `POST /api/mt5/connections`. Only the SHA-256 hash is stored server-side.

## Endpoints

### Health
- `GET /api/health` — Public health status and Supabase configuration flag.

### Auth
- `POST /api/auth/register` — Body: `{ email, password (min 8), fullName? }`. Returns `{ token, user }`.
- `POST /api/auth/login` — Body: `{ email, password }`. Returns `{ token, user }`.

### MT5 Connections
- `GET /api/mt5/connections` — Lists user-isolated MT5 terminal connections (never returns token hashes).
- `POST /api/mt5/connections` — Body: `{ terminalLabel }`. Returns `{ connection, apiToken }` (`apiToken` shown once).

### MT5 Ingestion (Authenticated via MT5 Token or JWT)
- `POST /api/mt5/sync` — Upserts session snapshot (Normal & Reverse balance, equity, netProfit, totalTrades, winRate, profitFactor, maxDrawdownPct, openPositions), appends equity curve point, updates connection status to `connected`, logs sync event, and broadcasts `session_sync` via WebSocket.
- `POST /api/mt5/signals` — Records a strategy signal with duplicate `signalId` prevention and broadcasts `new_signal`.
- `POST /api/mt5/trades` — Records a closed virtual trade (grossPL, commission, swap, slippageCost, netPL, balanceAfter, closeReason, runMode) and broadcasts `new_trade`.

### Dashboard Read Endpoints (Strictly User-Isolated)
- `GET /api/dashboard/overview` — Returns independent `normalMetrics`, `reverseMetrics`, `latestSession`, `connections`, `openPositions`, `recentTrades`, `signals`, `syncLogs`, and `settings`.
- `GET /api/trades?strategy=NORMAL|REVERSE` — Lists closed virtual trades filtered optionally by strategy.
- `GET /api/trades/export.csv` — Downloads CSV report of the authenticated user's virtual trades.

### Settings
- `GET /api/settings` — Retrieves user simulator settings.
- `PUT /api/settings` — Validates and persists capital, symbol, timeframe (`M5`/`M15`/`H1`), strategy mode, lot/risk settings, SL/TP, spread, commission, slippage, and drawdown limits.

## WebSocket Events
Connect to `ws://localhost:4000/ws` and send:
```json
{ "type": "subscribe", "userId": "<your-user-uuid>" }
```
Server broadcasts: `session_sync`, `new_signal`, `new_trade`.
