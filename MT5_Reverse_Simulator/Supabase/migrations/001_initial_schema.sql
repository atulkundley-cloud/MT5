-- ============================================================================
-- MT5 Custom Trading Simulator with Reverse Indicator
-- Supabase PostgreSQL Migration: 001_initial_schema.sql
-- Defines all 14 tables, foreign keys, indexes, triggers & strict RLS policies
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger for automatic updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. users (linked to Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email           TEXT NOT NULL UNIQUE,
  full_name       TEXT NOT NULL DEFAULT '',
  role            TEXT NOT NULL DEFAULT 'trader' CHECK (role IN ('trader', 'admin')),
  timezone        TEXT NOT NULL DEFAULT 'UTC',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. mt5_connections (NO broker passwords stored)
CREATE TABLE IF NOT EXISTS public.mt5_connections (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  terminal_label      TEXT NOT NULL,
  token_hash          TEXT NOT NULL,
  token_prefix        TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'disconnected' CHECK (status IN ('connected', 'disconnected', 'syncing', 'error')),
  broker_server       TEXT,
  terminal_build      TEXT,
  last_symbol         TEXT,
  last_sync_at        TIMESTAMPTZ,
  last_error          TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. strategies
CREATE TABLE IF NOT EXISTS public.strategies (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  strategy_type     TEXT NOT NULL CHECK (strategy_type IN ('NORMAL', 'REVERSE')),
  reverse_mode      TEXT CHECK (reverse_mode IN ('DIRECT_REVERSE', 'STRATEGY_REVERSE')),
  description       TEXT NOT NULL DEFAULT '',
  is_sample         BOOLEAN NOT NULL DEFAULT TRUE,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  version           TEXT NOT NULL DEFAULT '1.0.0',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. strategy_parameters
CREATE TABLE IF NOT EXISTS public.strategy_parameters (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  strategy_id     UUID NOT NULL REFERENCES public.strategies(id) ON DELETE CASCADE,
  param_key       TEXT NOT NULL,
  param_value     TEXT NOT NULL,
  param_type      TEXT NOT NULL DEFAULT 'number' CHECK (param_type IN ('number', 'string', 'boolean', 'enum')),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (strategy_id, param_key)
);

-- 5. simulator_sessions
CREATE TABLE IF NOT EXISTS public.simulator_sessions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_code        TEXT NOT NULL UNIQUE,
  user_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  connection_id       UUID REFERENCES public.mt5_connections(id) ON DELETE SET NULL,
  symbol              TEXT NOT NULL,
  timeframe           TEXT NOT NULL CHECK (timeframe IN ('M5', 'M15', 'H1')),
  strategy_mode       TEXT NOT NULL DEFAULT 'BOTH' CHECK (strategy_mode IN ('NORMAL', 'REVERSE', 'BOTH')),
  reverse_logic_mode  TEXT NOT NULL DEFAULT 'DIRECT_REVERSE' CHECK (reverse_logic_mode IN ('DIRECT_REVERSE', 'STRATEGY_REVERSE')),
  run_mode            TEXT NOT NULL DEFAULT 'FORWARD' CHECK (run_mode IN ('FORWARD', 'BACKTEST')),
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'archived')),
  initial_balance     NUMERIC(18, 2) NOT NULL DEFAULT 10000.00,
  account_currency    TEXT NOT NULL DEFAULT 'USD',
  leverage            NUMERIC(10, 2) NOT NULL DEFAULT 100.00,
  started_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at            TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. strategy_signals
CREATE TABLE IF NOT EXISTS public.strategy_signals (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id        UUID NOT NULL REFERENCES public.simulator_sessions(id) ON DELETE CASCADE,
  strategy_id       UUID REFERENCES public.strategies(id) ON DELETE SET NULL,
  external_signal_id TEXT NOT NULL,
  strategy_type     TEXT NOT NULL CHECK (strategy_type IN ('NORMAL', 'REVERSE')),
  symbol            TEXT NOT NULL,
  timeframe         TEXT NOT NULL,
  direction         TEXT NOT NULL CHECK (direction IN ('BUY', 'SELL')),
  entry_price       NUMERIC(18, 6) NOT NULL,
  suggested_sl      NUMERIC(18, 6),
  suggested_tp      NUMERIC(18, 6),
  confirmed         BOOLEAN NOT NULL DEFAULT TRUE,
  is_sample         BOOLEAN NOT NULL DEFAULT TRUE,
  reason            TEXT NOT NULL DEFAULT '',
  signal_timestamp  TIMESTAMPTZ NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, external_signal_id)
);

-- 7. virtual_accounts (Normal & Reverse completely independent)
CREATE TABLE IF NOT EXISTS public.virtual_accounts (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id            UUID NOT NULL REFERENCES public.simulator_sessions(id) ON DELETE CASCADE,
  strategy_type         TEXT NOT NULL CHECK (strategy_type IN ('NORMAL', 'REVERSE')),
  initial_balance       NUMERIC(18, 2) NOT NULL DEFAULT 10000.00,
  balance               NUMERIC(18, 2) NOT NULL DEFAULT 10000.00,
  equity                NUMERIC(18, 2) NOT NULL DEFAULT 10000.00,
  used_margin           NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  free_margin           NUMERIC(18, 2) NOT NULL DEFAULT 10000.00,
  floating_pl           NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  realized_pl           NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  total_commission      NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  total_swap            NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  total_slippage_cost   NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  peak_equity           NUMERIC(18, 2) NOT NULL DEFAULT 10000.00,
  max_drawdown          NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  max_drawdown_pct      NUMERIC(8, 4)  NOT NULL DEFAULT 0.0000,
  daily_loss_locked     BOOLEAN NOT NULL DEFAULT FALSE,
  max_dd_locked         BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, strategy_type)
);

-- 8. virtual_positions
CREATE TABLE IF NOT EXISTS public.virtual_positions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id        UUID NOT NULL REFERENCES public.simulator_sessions(id) ON DELETE CASCADE,
  account_id        UUID NOT NULL REFERENCES public.virtual_accounts(id) ON DELETE CASCADE,
  ticket            BIGINT NOT NULL,
  strategy_type     TEXT NOT NULL CHECK (strategy_type IN ('NORMAL', 'REVERSE')),
  signal_id         TEXT,
  symbol            TEXT NOT NULL,
  direction         TEXT NOT NULL CHECK (direction IN ('BUY', 'SELL')),
  volume            NUMERIC(12, 4) NOT NULL,
  open_price        NUMERIC(18, 6) NOT NULL,
  current_price     NUMERIC(18, 6) NOT NULL,
  stop_loss         NUMERIC(18, 6),
  take_profit       NUMERIC(18, 6),
  floating_pl       NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  commission_paid   NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  swap_accumulated  NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  slippage_cost     NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  open_time         TIMESTAMPTZ NOT NULL,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, ticket)
);

-- 9. virtual_orders (pending limit/stop orders)
CREATE TABLE IF NOT EXISTS public.virtual_orders (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id        UUID NOT NULL REFERENCES public.simulator_sessions(id) ON DELETE CASCADE,
  account_id        UUID NOT NULL REFERENCES public.virtual_accounts(id) ON DELETE CASCADE,
  ticket            BIGINT NOT NULL,
  strategy_type     TEXT NOT NULL CHECK (strategy_type IN ('NORMAL', 'REVERSE')),
  order_type        TEXT NOT NULL CHECK (order_type IN ('BUY_LIMIT', 'SELL_LIMIT', 'BUY_STOP', 'SELL_STOP')),
  symbol            TEXT NOT NULL,
  volume            NUMERIC(12, 4) NOT NULL,
  trigger_price     NUMERIC(18, 6) NOT NULL,
  stop_loss         NUMERIC(18, 6),
  take_profit       NUMERIC(18, 6),
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'triggered', 'cancelled', 'expired')),
  expires_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, ticket)
);

-- 10. trade_history
CREATE TABLE IF NOT EXISTS public.trade_history (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id        UUID NOT NULL REFERENCES public.simulator_sessions(id) ON DELETE CASCADE,
  account_id        UUID REFERENCES public.virtual_accounts(id) ON DELETE SET NULL,
  ticket            BIGINT NOT NULL,
  strategy_type     TEXT NOT NULL CHECK (strategy_type IN ('NORMAL', 'REVERSE')),
  signal_id         TEXT,
  symbol            TEXT NOT NULL,
  direction         TEXT NOT NULL CHECK (direction IN ('BUY', 'SELL')),
  volume            NUMERIC(12, 4) NOT NULL,
  open_price        NUMERIC(18, 6) NOT NULL,
  close_price       NUMERIC(18, 6) NOT NULL,
  stop_loss         NUMERIC(18, 6),
  take_profit       NUMERIC(18, 6),
  open_time         TIMESTAMPTZ NOT NULL,
  close_time        TIMESTAMPTZ NOT NULL,
  gross_pl          NUMERIC(18, 2) NOT NULL,
  commission        NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  swap              NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  slippage_cost     NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  net_pl            NUMERIC(18, 2) NOT NULL,
  balance_after     NUMERIC(18, 2) NOT NULL,
  close_reason      TEXT NOT NULL DEFAULT 'SIGNAL',
  run_mode          TEXT NOT NULL DEFAULT 'FORWARD' CHECK (run_mode IN ('FORWARD', 'BACKTEST')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. performance_stats
CREATE TABLE IF NOT EXISTS public.performance_stats (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id             UUID NOT NULL REFERENCES public.simulator_sessions(id) ON DELETE CASCADE,
  strategy_type          TEXT NOT NULL CHECK (strategy_type IN ('NORMAL', 'REVERSE')),
  total_trades           INT NOT NULL DEFAULT 0,
  winning_trades         INT NOT NULL DEFAULT 0,
  losing_trades          INT NOT NULL DEFAULT 0,
  win_rate               NUMERIC(8, 4)  NOT NULL DEFAULT 0.0000,
  gross_profit           NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  gross_loss             NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  net_profit             NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  profit_factor          NUMERIC(10, 4) NOT NULL DEFAULT 0.0000,
  avg_win                NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  avg_loss               NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  risk_reward_ratio      NUMERIC(10, 4) NOT NULL DEFAULT 0.0000,
  max_drawdown           NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  max_drawdown_pct       NUMERIC(8, 4)  NOT NULL DEFAULT 0.0000,
  max_consecutive_wins   INT NOT NULL DEFAULT 0,
  max_consecutive_losses INT NOT NULL DEFAULT 0,
  total_trading_costs    NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, strategy_type)
);

-- 12. user_settings
CREATE TABLE IF NOT EXISTS public.user_settings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  initial_capital         NUMERIC(18, 2) NOT NULL DEFAULT 10000.00,
  account_currency        TEXT NOT NULL DEFAULT 'USD',
  default_symbol          TEXT NOT NULL DEFAULT 'EURUSD',
  default_timeframe       TEXT NOT NULL DEFAULT 'M15' CHECK (default_timeframe IN ('M5', 'M15', 'H1')),
  default_strategy_mode   TEXT NOT NULL DEFAULT 'BOTH' CHECK (default_strategy_mode IN ('NORMAL', 'REVERSE', 'BOTH')),
  lot_size                NUMERIC(12, 4) NOT NULL DEFAULT 0.10,
  risk_percent            NUMERIC(6, 2)  NOT NULL DEFAULT 1.00,
  stop_loss_points        NUMERIC(10, 2) NOT NULL DEFAULT 300.00,
  take_profit_points      NUMERIC(10, 2) NOT NULL DEFAULT 600.00,
  trailing_stop_points    NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  spread_points           NUMERIC(10, 2) NOT NULL DEFAULT 15.00,
  commission_per_lot      NUMERIC(10, 2) NOT NULL DEFAULT 7.00,
  slippage_points         NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
  max_daily_loss_percent  NUMERIC(6, 2)  NOT NULL DEFAULT 5.00,
  max_drawdown_percent    NUMERIC(6, 2)  NOT NULL DEFAULT 20.00,
  max_open_positions      INT NOT NULL DEFAULT 3,
  presets_json            JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. sync_logs
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  connection_id   UUID REFERENCES public.mt5_connections(id) ON DELETE SET NULL,
  session_id      UUID REFERENCES public.simulator_sessions(id) ON DELETE SET NULL,
  direction       TEXT NOT NULL DEFAULT 'inbound' CHECK (direction IN ('inbound', 'outbound')),
  endpoint        TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('ok', 'retry', 'error')),
  records_synced  INT NOT NULL DEFAULT 0,
  error_message   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action          TEXT NOT NULL,
  entity_type     TEXT NOT NULL,
  entity_id       TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast dashboard queries
CREATE INDEX IF NOT EXISTS idx_mt5_connections_user ON public.mt5_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_status ON public.simulator_sessions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_signals_session_time ON public.strategy_signals(session_id, signal_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_positions_session_strat ON public.virtual_positions(session_id, strategy_type);
CREATE INDEX IF NOT EXISTS idx_trades_session_close ON public.trade_history(session_id, close_time DESC);
CREATE INDEX IF NOT EXISTS idx_trades_user_strat ON public.trade_history(user_id, strategy_type);
CREATE INDEX IF NOT EXISTS idx_sync_logs_user_created ON public.sync_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON public.audit_logs(user_id, created_at DESC);

-- Enable Row Level Security (RLS) on ALL 14 tables
ALTER TABLE public.users               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mt5_connections     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategies          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategy_parameters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.simulator_sessions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategy_signals    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.virtual_accounts    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.virtual_positions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.virtual_orders      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_history       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_stats   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_logs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs          ENABLE ROW LEVEL SECURITY;

-- Strict User-Level Isolation Policies
CREATE POLICY "users_self_access" ON public.users
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "mt5_connections_owner" ON public.mt5_connections
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "strategies_owner" ON public.strategies
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "strategy_parameters_owner" ON public.strategy_parameters
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "simulator_sessions_owner" ON public.simulator_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "strategy_signals_owner" ON public.strategy_signals
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "virtual_accounts_owner" ON public.virtual_accounts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "virtual_positions_owner" ON public.virtual_positions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "virtual_orders_owner" ON public.virtual_orders
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "trade_history_owner" ON public.trade_history
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "performance_stats_owner" ON public.performance_stats
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_settings_owner" ON public.user_settings
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "sync_logs_owner" ON public.sync_logs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "audit_logs_owner" ON public.audit_logs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Triggers for updated_at
CREATE TRIGGER trg_users_updated              BEFORE UPDATE ON public.users              FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_mt5_connections_updated    BEFORE UPDATE ON public.mt5_connections    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_strategies_updated         BEFORE UPDATE ON public.strategies         FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_sessions_updated           BEFORE UPDATE ON public.simulator_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_accounts_updated           BEFORE UPDATE ON public.virtual_accounts   FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_positions_updated          BEFORE UPDATE ON public.virtual_positions  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_perf_stats_updated         BEFORE UPDATE ON public.performance_stats  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_user_settings_updated      BEFORE UPDATE ON public.user_settings      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
