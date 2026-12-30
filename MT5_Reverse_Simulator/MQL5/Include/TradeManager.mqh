//+------------------------------------------------------------------+
//|                                                 TradeManager.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __TRADE_MANAGER_MQH__
#define __TRADE_MANAGER_MQH__

#include "ConfigurationManager.mqh"
#include "MarketDataManager.mqh"
#include "SignalEngine.mqh"
#include "ReverseEngine.mqh"
#include "RiskManager.mqh"
#include "VirtualTrading.mqh"
#include "PerformanceEngine.mqh"

//+------------------------------------------------------------------+
//| CTradeManager                                                    |
//| Coordinates Normal & Reverse independent virtual accounts.       |
//+------------------------------------------------------------------+
class CTradeManager
  {
private:
   SimConfig          m_cfg;
   ENUM_RUN_MODE      m_runMode;
   bool               m_paused;
   CMarketDataManager m_market;
   CRiskManager       m_normalRisk;
   CRiskManager       m_reverseRisk;
   CVirtualAccount    m_normalAccount;
   CVirtualAccount    m_reverseAccount;
   string             m_lastError;

public:
                     CTradeManager()
                       {
                        m_runMode   = RUN_FORWARD_SIM;
                        m_paused    = false;
                        m_lastError = "";
                       }
                    ~CTradeManager() {}

   bool Init(const SimConfig &cfg, const ENUM_RUN_MODE runMode)
     {
      m_cfg     = cfg;
      m_runMode = runMode;
      m_paused  = false;

      if(!m_market.Init(cfg.symbol))
        {
         m_lastError = m_market.GetLastError();
         return false;
        }

      m_normalRisk.Init(cfg.risk);
      RiskConfig revRisk = cfg.risk;
      if(cfg.strategy.reverseUseIndependentSLTP)
        {
         revRisk.stopLossPoints   = cfg.strategy.reverseStopLossPoints;
         revRisk.takeProfitPoints = cfg.strategy.reverseTakeProfitPoints;
        }
      m_reverseRisk.Init(revRisk);

      m_normalAccount.Reset(cfg.initialBalance, cfg.leverage, STRATEGY_NORMAL, runMode);
      m_reverseAccount.Reset(cfg.initialBalance, cfg.leverage, STRATEGY_REVERSE, runMode);

      if(cfg.strategy.reverseTrailingStopPoints > 0.0)
         m_reverseAccount.SetTrailingOverrides(cfg.strategy.reverseTrailingStopPoints,
                                               cfg.strategy.reverseTrailingStopPoints);
      return true;
     }

   void SetStrategyMode(const ENUM_SIM_STRATEGY_MODE mode) { m_cfg.strategy.strategyMode = mode; }
   ENUM_SIM_STRATEGY_MODE GetStrategyMode() const          { return m_cfg.strategy.strategyMode; }
   void SetPaused(const bool paused)                       { m_paused = paused; }
   bool IsPaused() const                                   { return m_paused; }
   ENUM_RUN_MODE GetRunMode() const                        { return m_runMode; }
   string GetLastError() const                             { return m_lastError; }

   CMarketDataManager *GetMarket()        { return &m_market; }
   CRiskManager       *GetNormalRisk()    { return &m_normalRisk; }
   CRiskManager       *GetReverseRisk()   { return &m_reverseRisk; }
   CVirtualAccount    *GetNormalAccount() { return &m_normalAccount; }
   CVirtualAccount    *GetReverseAccount(){ return &m_reverseAccount; }

   void OnTickUpdate()
     {
      if(m_paused)
         return;
      m_normalAccount.OnTickUpdate(m_market, m_normalRisk, m_cfg.costs);
      m_reverseAccount.OnTickUpdate(m_market, m_reverseRisk, m_cfg.costs);
     }

   bool ExecuteNormalSignal(const StrategySignal &sig, ulong &outTicket)
     {
      outTicket = 0;
      if(m_paused || sig.direction == SIGNAL_NONE)
         return false;
      if(m_cfg.strategy.strategyMode == SIM_MODE_REVERSE)
         return false;

      double bal = m_normalAccount.GetSummary().balance;
      double lot = m_normalRisk.CalculateLotSize(m_market, bal, m_cfg.risk.stopLossPoints);
      if(lot <= 0.0)
        {
         m_lastError = m_normalRisk.GetLastRejectReason();
         return false;
        }
      return m_normalAccount.OpenMarketOrder(m_market, m_normalRisk, m_cfg.costs,
                                             sig.direction, lot,
                                             m_cfg.risk.stopLossPoints,
                                             m_cfg.risk.takeProfitPoints,
                                             sig.signalId, sig.reason, outTicket);
     }

   bool ExecuteReverseSignal(const StrategySignal &sig, ulong &outTicket)
     {
      outTicket = 0;
      if(m_paused || sig.direction == SIGNAL_NONE)
         return false;
      if(m_cfg.strategy.strategyMode == SIM_MODE_NORMAL)
         return false;

      double slPts = m_cfg.strategy.reverseUseIndependentSLTP ?
                     m_cfg.strategy.reverseStopLossPoints : m_cfg.risk.stopLossPoints;
      double tpPts = m_cfg.strategy.reverseUseIndependentSLTP ?
                     m_cfg.strategy.reverseTakeProfitPoints : m_cfg.risk.takeProfitPoints;

      double bal = m_reverseAccount.GetSummary().balance;
      double lot = m_reverseRisk.CalculateLotSize(m_market, bal, slPts);
      if(lot <= 0.0)
        {
         m_lastError = m_reverseRisk.GetLastRejectReason();
         return false;
        }
      return m_reverseAccount.OpenMarketOrder(m_market, m_reverseRisk, m_cfg.costs,
                                              sig.direction, lot, slPts, tpPts,
                                              sig.signalId, sig.reason, outTicket);
     }

   // Manual virtual execution triggered from MT5 chart dashboard buttons
   bool ExecuteManualOrder(const ENUM_SIGNAL_DIRECTION dir, ulong &normalTicket, ulong &reverseTicket)
     {
      normalTicket  = 0;
      reverseTicket = 0;
      bool ok = false;
      string sigId = "MANUAL_" + m_market.GetSymbol() + "_" + IntegerToString((long)m_market.GetServerTime());

      if(m_cfg.strategy.strategyMode == SIM_MODE_NORMAL || m_cfg.strategy.strategyMode == SIM_MODE_BOTH)
        {
         double lot = m_normalRisk.CalculateLotSize(m_market, m_normalAccount.GetSummary().balance,
                                                    m_cfg.risk.stopLossPoints);
         if(lot > 0.0 && m_normalAccount.OpenMarketOrder(m_market, m_normalRisk, m_cfg.costs, dir, lot,
                                                         m_cfg.risk.stopLossPoints, m_cfg.risk.takeProfitPoints,
                                                         sigId + "_N", "MANUAL_NORMAL", normalTicket))
            ok = true;
        }
      if(m_cfg.strategy.strategyMode == SIM_MODE_REVERSE || m_cfg.strategy.strategyMode == SIM_MODE_BOTH)
        {
         ENUM_SIGNAL_DIRECTION revDir = (dir == SIGNAL_BUY) ? SIGNAL_SELL : SIGNAL_BUY;
         double slPts = m_cfg.strategy.reverseUseIndependentSLTP ?
                        m_cfg.strategy.reverseStopLossPoints : m_cfg.risk.stopLossPoints;
         double tpPts = m_cfg.strategy.reverseUseIndependentSLTP ?
                        m_cfg.strategy.reverseTakeProfitPoints : m_cfg.risk.takeProfitPoints;
         double lot = m_reverseRisk.CalculateLotSize(m_market, m_reverseAccount.GetSummary().balance, slPts);
         if(lot > 0.0 && m_reverseAccount.OpenMarketOrder(m_market, m_reverseRisk, m_cfg.costs, revDir, lot,
                                                          slPts, tpPts, sigId + "_R", "MANUAL_REVERSE", reverseTicket))
            ok = true;
        }
      return ok;
     }

   int CloseAllVirtualPositions(const string reason = "MANUAL_CLOSE_ALL")
     {
      int closed = 0;
      closed += m_normalAccount.CloseAllPositions(m_market, m_cfg.costs, reason);
      closed += m_reverseAccount.CloseAllPositions(m_market, m_cfg.costs, reason);
      return closed;
     }

   void ResetSimulation()
     {
      m_paused = false;
      m_normalAccount.Reset(m_cfg.initialBalance, m_cfg.leverage, STRATEGY_NORMAL, m_runMode);
      m_reverseAccount.Reset(m_cfg.initialBalance, m_cfg.leverage, STRATEGY_REVERSE, m_runMode);
     }

   bool ExportAllToCSV(const string folderPrefix) const
     {
      bool ok1 = m_normalAccount.ExportTradesToCSV(folderPrefix + "\\normal_trades.csv");
      bool ok2 = m_reverseAccount.ExportTradesToCSV(folderPrefix + "\\reverse_trades.csv");
      return (ok1 && ok2);
     }
  };

#endif
//+------------------------------------------------------------------+
