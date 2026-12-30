//+------------------------------------------------------------------+
//|                                           ReverseSimulatorEA.mq5 |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
//| IMPORTANT: ZERO real broker orders are ever placed by this EA.   |
//| All execution is strictly virtual via CVirtualAccount.           |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property version   "1.00"
#property strict

#include "..\Include\ConfigurationManager.mqh"
#include "..\Include\MarketDataManager.mqh"
#include "..\Include\SignalEngine.mqh"
#include "..\Include\ReverseEngine.mqh"
#include "..\Include\RiskManager.mqh"
#include "..\Include\VirtualTrading.mqh"
#include "..\Include\TradeManager.mqh"
#include "..\Include\PerformanceEngine.mqh"
#include "..\Include\PersistenceManager.mqh"
#include "..\Include\ApiClient.mqh"
#include "..\Include\SimulatorDashboard.mqh"

//--- Account & Capital Settings
input group "=== 1. Virtual Account Settings ==="
input double                 InpInitialBalance      = 10000.0;        // Initial Virtual Balance
input string                 InpAccountCurrency     = "USD";          // Virtual Account Currency
input double                 InpLeverage            = 100.0;          // Virtual Leverage
input ENUM_SIM_STRATEGY_MODE InpStrategyMode        = SIM_MODE_BOTH;  // Strategy Execution Mode
input ENUM_REVERSE_LOGIC_MODE InpReverseLogicMode   = REVERSE_DIRECT; // Reverse Engine Mode

//--- Strategy Engine Settings (Sample until client provides rules)
input group "=== 2. Strategy Settings [SAMPLE TEST RULES] ==="
input ENUM_TIMEFRAMES InpSignalTimeframe            = PERIOD_M15;     // Signal Timeframe (M5, M15, H1)
input ENUM_TIMEFRAMES InpHtfTimeframe               = PERIOD_H1;      // HTF Confirmation Timeframe
input bool            InpUseHtfFilter               = true;           // Multi-Timeframe Filter
input bool            InpUseClosedCandle            = true;           // Closed-Candle Non-Repainting
input bool            InpPreventDuplicates          = true;           // Prevent Duplicate Signals
input int             InpSampleFastEma              = 9;              // [SAMPLE] Fast EMA
input int             InpSampleSlowEma              = 21;             // [SAMPLE] Slow EMA
input bool            InpSampleUseRsi               = true;           // [SAMPLE] Use RSI Filter
input int             InpSampleRsiPeriod            = 14;             // [SAMPLE] RSI Period
input double          InpSampleRsiBuyMin            = 50.0;           // [SAMPLE] RSI Buy Min
input double          InpSampleRsiSellMax           = 50.0;           // [SAMPLE] RSI Sell Max

//--- Reverse Strategy Independent Overrides
input group "=== 3. Reverse Strategy Overrides ==="
input bool            InpRevUseIndependentSLTP      = false;          // Use Independent Reverse SL/TP
input double          InpRevStopLossPoints          = 300.0;          // Reverse Stop Loss (Points)
input double          InpRevTakeProfitPoints        = 600.0;          // Reverse Take Profit (Points)
input double          InpRevTrailingStopPoints      = 0.0;            // Reverse Trailing Stop (0=Inherit)

//--- Risk Management Settings
input group "=== 4. Risk Management ==="
input ENUM_LOT_MODE   InpLotMode                    = LOT_RISK_PERCENT; // Lot Sizing Mode
input double          InpFixedLotSize               = 0.10;           // Fixed Lot Size
input double          InpRiskPercent                = 1.0;            // Risk % Per Trade
input double          InpStopLossPoints             = 300.0;          // Stop Loss (Points)
input double          InpTakeProfitPoints           = 600.0;          // Take Profit (Points)
input bool            InpUseTrailingStop            = false;          // Enable Trailing Stop
input double          InpTrailingStopPoints         = 200.0;          // Trailing Stop (Points)
input double          InpTrailingStepPoints         = 50.0;           // Trailing Step (Points)
input bool            InpUseBreakEven               = false;          // Enable Break-Even
input double          InpBreakEvenTriggerPts        = 200.0;          // Break-Even Trigger (Points)
input double          InpBreakEvenOffsetPts         = 20.0;           // Break-Even Offset (Points)
input int             InpMaxOpenPositions           = 3;              // Max Open Virtual Positions
input double          InpMaxDailyLossPercent        = 5.0;            // Max Daily Loss (%)
input double          InpMaxDrawdownPercent         = 20.0;           // Max Drawdown (%)

//--- Cost Simulation
input group "=== 5. Execution Cost Simulation ==="
input bool            InpUseBrokerSpread            = true;           // Use Live/Tester Broker Spread
input double          InpFixedSpreadPoints          = 15.0;           // Fixed Spread Override (Points)
input double          InpCommissionPerLotRT         = 7.0;            // Commission Per Lot Round-Turn
input double          InpSlippagePoints             = 5.0;            // Adverse Slippage (Points)
input bool            InpSimulateSwap               = true;           // Simulate Daily Swap

//--- UI, Export & Backend API
input group "=== 6. Dashboard, Storage & API Sync ==="
input bool            InpEnableDashboard            = true;           // Show Chart Dashboard Panel
input bool            InpAutoExportCSV              = true;           // Export CSV on Deinit
input bool            InpEnableApiSync              = false;          // Enable Backend HTTPS Sync
input string          InpApiBaseUrl                 = "";             // Backend API URL (e.g. https://...)
input string          InpApiToken                   = "";             // Bearer Token (Leave blank for local)
input string          InpUserId                     = "local-user";   // Unique User ID
input string          InpSessionId                  = "";             // Unique Session ID (auto if blank)
input int             InpSyncIntervalSec            = 10;             // Sync Interval (Seconds)

//--- Global Modules
CConfigurationManager g_configMgr;
CSignalEngine         g_signalEngine;
CReverseEngine        g_reverseEngine;
CTradeManager         g_tradeMgr;
CPersistenceManager   g_persistence;
CApiClient            g_apiClient;
CSimulatorDashboard   g_dashboard;

string                g_sessionId   = "";
datetime              g_lastSyncTs  = 0;
datetime              g_lastUiTs    = 0;

//+------------------------------------------------------------------+
//| Build SimConfig from EA Inputs                                   |
//+------------------------------------------------------------------+
SimConfig BuildConfigFromInputs()
  {
   g_configMgr.SetDefaults();
   SimConfig cfg = g_configMgr.GetConfig();

   cfg.initialBalance       = InpInitialBalance;
   cfg.accountCurrency      = InpAccountCurrency;
   cfg.leverage             = InpLeverage;
   cfg.symbol               = _Symbol;
   cfg.autoExportCsvOnClose = InpAutoExportCSV;
   cfg.enableDashboard      = InpEnableDashboard;

   cfg.strategy.strategyMode             = InpStrategyMode;
   cfg.strategy.reverseLogicMode         = InpReverseLogicMode;
   cfg.strategy.signalTimeframe          = InpSignalTimeframe;
   cfg.strategy.htfTimeframe             = InpHtfTimeframe;
   cfg.strategy.useHtfFilter             = InpUseHtfFilter;
   cfg.strategy.useClosedCandle          = InpUseClosedCandle;
   cfg.strategy.preventDuplicates        = InpPreventDuplicates;
   cfg.strategy.sampleFastEmaPeriod      = InpSampleFastEma;
   cfg.strategy.sampleSlowEmaPeriod      = InpSampleSlowEma;
   cfg.strategy.useRsiFilter             = InpSampleUseRsi;
   cfg.strategy.sampleRsiPeriod          = InpSampleRsiPeriod;
   cfg.strategy.sampleRsiBuyMin          = InpSampleRsiBuyMin;
   cfg.strategy.sampleRsiSellMax         = InpSampleRsiSellMax;
   cfg.strategy.reverseUseIndependentSLTP = InpRevUseIndependentSLTP;
   cfg.strategy.reverseStopLossPoints    = InpRevStopLossPoints;
   cfg.strategy.reverseTakeProfitPoints  = InpRevTakeProfitPoints;
   cfg.strategy.reverseTrailingStopPoints = InpRevTrailingStopPoints;

   cfg.risk.lotMode                = InpLotMode;
   cfg.risk.fixedLotSize           = InpFixedLotSize;
   cfg.risk.riskPercentPerTrade    = InpRiskPercent;
   cfg.risk.stopLossPoints         = InpStopLossPoints;
   cfg.risk.takeProfitPoints       = InpTakeProfitPoints;
   cfg.risk.useTrailingStop        = InpUseTrailingStop;
   cfg.risk.trailingStopPoints     = InpTrailingStopPoints;
   cfg.risk.trailingStepPoints     = InpTrailingStepPoints;
   cfg.risk.useBreakEven           = InpUseBreakEven;
   cfg.risk.breakEvenTriggerPoints = InpBreakEvenTriggerPts;
   cfg.risk.breakEvenOffsetPoints  = InpBreakEvenOffsetPts;
   cfg.risk.maxOpenPositions       = InpMaxOpenPositions;
   cfg.risk.maxDailyLossPercent    = InpMaxDailyLossPercent;
   cfg.risk.maxDrawdownPercent     = InpMaxDrawdownPercent;

   cfg.costs.useBrokerSpread           = InpUseBrokerSpread;
   cfg.costs.fixedSpreadPoints         = InpFixedSpreadPoints;
   cfg.costs.commissionPerLotRoundTurn = InpCommissionPerLotRT;
   cfg.costs.slippagePoints            = InpSlippagePoints;
   cfg.costs.simulateSwap              = InpSimulateSwap;

   g_sessionId = (InpSessionId != "") ? InpSessionId :
                 ("SIM_" + _Symbol + "_" + IntegerToString((int)InpSignalTimeframe) + "_" +
                  IntegerToString((long)TimeCurrent()));

   cfg.api.enableApiSync       = InpEnableApiSync;
   cfg.api.apiBaseUrl          = InpApiBaseUrl;
   cfg.api.apiToken            = InpApiToken;
   cfg.api.userId              = InpUserId;
   cfg.api.sessionId           = g_sessionId;
   cfg.api.syncIntervalSeconds = MathMax(3, InpSyncIntervalSec);

   return cfg;
  }

//+------------------------------------------------------------------+
//| Refresh Chart Dashboard                                          |
//+------------------------------------------------------------------+
void RefreshDashboard()
  {
   if(!InpEnableDashboard)
      return;
   SimConfig cfg = g_configMgr.GetConfig();
   g_dashboard.Update(g_tradeMgr.GetNormalAccount().GetSummary(),
                      g_tradeMgr.GetReverseAccount().GetSummary(),
                      g_tradeMgr.GetStrategyMode(),
                      g_tradeMgr.IsPaused(),
                      cfg.risk,
                      g_signalEngine.GetLatestSignal(),
                      g_apiClient.GetStatusText());
  }

//+------------------------------------------------------------------+
//| Sync Metrics & Flush Offline Queue                               |
//+------------------------------------------------------------------+
void PerformSync()
  {
   if(!InpEnableApiSync || (bool)MQLInfoInteger(MQL_TESTER))
      return;

   g_apiClient.FlushOfflineQueue(g_persistence);
   PerformanceMetrics normM = CPerformanceEngine::Calculate(*g_tradeMgr.GetNormalAccount());
   PerformanceMetrics revM  = CPerformanceEngine::Calculate(*g_tradeMgr.GetReverseAccount());
   g_apiClient.SendSessionHeartbeat(_Symbol, g_tradeMgr.GetStrategyMode(), normM, revM, g_persistence);
  }

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
  {
   SimConfig cfg = BuildConfigFromInputs();
   g_configMgr.SetConfig(cfg);
   if(!g_configMgr.Validate())
     {
      Print("ReverseSimulatorEA config error: ", g_configMgr.GetLastError());
      return INIT_PARAMETERS_INCORRECT;
     }

   ENUM_RUN_MODE runMode = ((bool)MQLInfoInteger(MQL_TESTER)) ? RUN_STRATEGY_TESTER : RUN_FORWARD_SIM;
   g_persistence.Init(cfg.storageFolder);

   if(!g_tradeMgr.Init(cfg, runMode))
     {
      Print("TradeManager init failed: ", g_tradeMgr.GetLastError());
      return INIT_FAILED;
     }

   if(!g_signalEngine.Init(_Symbol, cfg.strategy))
     {
      Print("SignalEngine init failed.");
      return INIT_FAILED;
     }

   g_reverseEngine.Init(_Symbol, cfg.strategy);
   g_apiClient.Init(cfg.api);

   // Attempt recovery on forward simulation restart
   if(runMode == RUN_FORWARD_SIM && InpSessionId != "")
      g_persistence.LoadSessionState(g_sessionId, *g_tradeMgr.GetNormalAccount(), *g_tradeMgr.GetReverseAccount());

   if(InpEnableDashboard)
     {
      g_dashboard.Create();
      RefreshDashboard();
     }

   EventSetTimer(1);
   g_persistence.WriteLog("INFO", "ReverseSimulatorEA initialized. Mode=" +
                          (runMode == RUN_STRATEGY_TESTER ? "BACKTEST" : "FORWARD") +
                          " Strategy=" + StrategyModeToString(cfg.strategy.strategyMode) +
                          " ReverseLogic=" + ReverseLogicModeToString(cfg.strategy.reverseLogicMode));
   return INIT_SUCCEEDED;
  }

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   EventKillTimer();
   SimConfig cfg = g_configMgr.GetConfig();

   if(g_tradeMgr.GetRunMode() == RUN_FORWARD_SIM)
      g_persistence.SaveSessionState(g_sessionId, *g_tradeMgr.GetNormalAccount(), *g_tradeMgr.GetReverseAccount());

   if(InpAutoExportCSV)
      g_tradeMgr.ExportAllToCSV(cfg.storageFolder);

   PerformanceMetrics nm = CPerformanceEngine::Calculate(*g_tradeMgr.GetNormalAccount());
   PerformanceMetrics rm = CPerformanceEngine::Calculate(*g_tradeMgr.GetReverseAccount());
   Print(CPerformanceEngine::BuildComparisonReport(nm, rm));

   g_dashboard.Destroy();
   g_signalEngine.Deinit();
  }

//+------------------------------------------------------------------+
//| Expert tick function                                             |
//+------------------------------------------------------------------+
void OnTick()
  {
   // Always update virtual positions, SL/TP, trailing stop, BE & swaps on every tick
   g_tradeMgr.OnTickUpdate();

   // Check for new bar on the signal timeframe to evaluate non-repainting signals
   if(g_tradeMgr.GetMarket().IsNewBar(InpSignalTimeframe))
     {
      StrategySignal normalSig, revSig;
      bool hasNormal = g_signalEngine.EvaluateNormal(normalSig, 1, true);
      bool hasRev    = g_reverseEngine.Evaluate(g_signalEngine, hasNormal, normalSig, revSig, 1, true);

      if(hasNormal)
        {
         ulong nTicket = 0;
         if(g_tradeMgr.ExecuteNormalSignal(normalSig, nTicket))
           {
            g_persistence.WriteLog("SIGNAL", "Normal executed #" + IntegerToString((long)nTicket) + " " + normalSig.reason);
            g_apiClient.SendSignalEvent(normalSig, g_persistence);
           }
        }

      if(hasRev)
        {
         ulong rTicket = 0;
         if(g_tradeMgr.ExecuteReverseSignal(revSig, rTicket))
           {
            g_persistence.WriteLog("SIGNAL", "Reverse executed #" + IntegerToString((long)rTicket) + " " + revSig.reason);
            g_apiClient.SendSignalEvent(revSig, g_persistence);
           }
        }

      if(g_tradeMgr.GetRunMode() == RUN_FORWARD_SIM)
         g_persistence.SaveSessionState(g_sessionId, *g_tradeMgr.GetNormalAccount(), *g_tradeMgr.GetReverseAccount());
     }

   // Throttle chart UI redraws (once per second max)
   datetime now = TimeCurrent();
   if(now != g_lastUiTs)
     {
      g_lastUiTs = now;
      RefreshDashboard();
     }
  }

//+------------------------------------------------------------------+
//| Timer handler for periodic backend sync                          |
//+------------------------------------------------------------------+
void OnTimer()
  {
   if(!InpEnableApiSync || (bool)MQLInfoInteger(MQL_TESTER))
      return;
   datetime now = TimeCurrent();
   if(now - g_lastSyncTs >= MathMax(3, InpSyncIntervalSec))
     {
      g_lastSyncTs = now;
      PerformSync();
     }
  }

//+------------------------------------------------------------------+
//| Chart event handler for dashboard buttons                        |
//+------------------------------------------------------------------+
void OnChartEvent(const int id,
                  const long &lparam,
                  const double &dparam,
                  const string &sparam)
  {
   ENUM_DASHBOARD_ACTION action = g_dashboard.HandleChartEvent(id, sparam);
   if(action == DASH_ACTION_NONE)
      return;

   ulong nt = 0, rt = 0;
   switch(action)
     {
      case DASH_ACTION_MODE_NORMAL:
         g_tradeMgr.SetStrategyMode(SIM_MODE_NORMAL);
         break;
      case DASH_ACTION_MODE_REVERSE:
         g_tradeMgr.SetStrategyMode(SIM_MODE_REVERSE);
         break;
      case DASH_ACTION_MODE_BOTH:
         g_tradeMgr.SetStrategyMode(SIM_MODE_BOTH);
         break;
      case DASH_ACTION_BUY:
         g_tradeMgr.ExecuteManualOrder(SIGNAL_BUY, nt, rt);
         break;
      case DASH_ACTION_SELL:
         g_tradeMgr.ExecuteManualOrder(SIGNAL_SELL, nt, rt);
         break;
      case DASH_ACTION_CLOSE_ALL:
         g_tradeMgr.CloseAllVirtualPositions("MANUAL_DASHBOARD_CLOSE");
         break;
      case DASH_ACTION_PAUSE_TOGGLE:
         g_tradeMgr.SetPaused(!g_tradeMgr.IsPaused());
         break;
      case DASH_ACTION_RESET:
         g_tradeMgr.ResetSimulation();
         g_signalEngine.ResetState();
         g_reverseEngine.ResetState();
         break;
      default:
         break;
     }

   RefreshDashboard();
  }
//+------------------------------------------------------------------+
