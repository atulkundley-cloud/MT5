# Installation Guide — MT5 Custom Trading Simulator with Reverse Indicator

## 1. Prerequisites
- **MetaTrader 5 (MT5)** terminal with **MetaEditor 64** (build 3800+ recommended).
- **Node.js** v20+ and **npm** v10+ (for the backend API and web analytics dashboard).
- **Supabase** project (optional for production cloud PostgreSQL + Auth + RLS; local JSON persistence works out-of-the-box for development).

## 2. Installing the MQL5 Files into MetaTrader 5
1. Open MetaTrader 5 and click **File → Open Data Folder**.
2. Copy the folders from `MT5_Reverse_Simulator/MQL5/` into your terminal's `MQL5/` folder:
   - `Include/*.mqh` → `<MT5 Data Folder>/MQL5/Include/`
   - `Indicators/*.mq5` → `<MT5 Data Folder>/MQL5/Indicators/`
   - `Experts/ReverseSimulatorEA.mq5` → `<MT5 Data Folder>/MQL5/Experts/`
   - `Presets/*.set` → `<MT5 Data Folder>/MQL5/Presets/`
3. Open **MetaEditor** (`F4`) and compile in this order:
   - `NormalSignal.mq5` → produces `NormalSignal.ex5`
   - `ReverseSignal.mq5` → produces `ReverseSignal.ex5`
   - `SignalVisualizer.mq5` → produces `SignalVisualizer.ex5`
   - `ReverseSimulatorEA.mq5` → produces `ReverseSimulatorEA.ex5`
4. Verify zero compilation errors and zero warnings in the MetaEditor **Errors** tab.

## 3. Configuring WebRequest (Optional Backend Sync)
To connect the EA to your web dashboard:
1. In MT5, open **Tools → Options → Expert Advisors**.
2. Check **Allow WebRequest for listed URL**.
3. Add your backend URL (e.g. `http://localhost:4000` for local testing or `https://your-domain.com` in production).
4. Note: **Do not** add WebRequest inside indicators; only `ReverseSimulatorEA.mq5` handles HTTP sync.
5. Note: The EA works completely offline when `InpEnableApiSync = false` or when connectivity drops.

## 4. Supabase Database Setup (Production)
1. Create a new Supabase project.
2. Run the SQL migration file `MT5_Reverse_Simulator/Supabase/migrations/001_initial_schema.sql` in the Supabase SQL Editor.
3. Verify that all 14 tables and Row Level Security (RLS) policies are active.

## 5. Running the Backend API
```bash
cd MT5_Reverse_Simulator/Web/backend
cp .env.example .env
# Edit .env and set a strong JWT_SECRET (and optional SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)
npm install
npm run build
npm start
```
The API listens on `http://localhost:4000` (WebSocket at `ws://localhost:4000/ws`).

## 6. Running the Web Analytics Dashboard
```bash
cd MT5_Reverse_Simulator/Web/frontend
cp .env.example .env.local
npm install
npm run build
npm start
```
Open `http://localhost:3000` in your browser.
