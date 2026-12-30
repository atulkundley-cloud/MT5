//+------------------------------------------------------------------+
//|                                                  RiskManager.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __RISK_MANAGER_MQH__
#define __RISK_MANAGER_MQH__

#include "ConfigurationManager.mqh"
#include "MarketDataManager.mqh"

//+------------------------------------------------------------------+
//| CRiskManager                                                     |
//| Independent risk calculator and protection guard per account.    |
//+------------------------------------------------------------------+
class CRiskManager
  {
private:
   RiskConfig m_cfg;
   string     m_lastRejectReason;

public:
                     CRiskManager() { ZeroMemory(m_cfg); m_lastRejectReason = ""; }
                    ~CRiskManager() {}

   void Init(const RiskConfig &cfg)
     {
      m_cfg              = cfg;
      m_lastRejectReason = "";
     }

   RiskConfig GetConfig() const          { return m_cfg; }
   string     GetLastRejectReason() const { return m_lastRejectReason; }

   void SetStopLossPoints(const double pts)   { m_cfg.stopLossPoints = MathMax(0.0, pts); }
   void SetTakeProfitPoints(const double pts) { m_cfg.takeProfitPoints = MathMax(0.0, pts); }
   void SetFixedLotSize(const double lot)     { m_cfg.fixedLotSize = MathMax(0.0, lot); }
   void SetRiskPercent(const double pct)      { m_cfg.riskPercentPerTrade = MathMax(0.0, pct); }
   void SetMaxOpenPositions(const int maxPos) { m_cfg.maxOpenPositions = MathMax(1, maxPos); }
   void SetMaxDailyLossPercent(const double p){ m_cfg.maxDailyLossPercent = MathMax(0.0, p); }

   // Calculate lot size honoring exact MT5 symbol tickSize/tickValue/volumeStep
   double CalculateLotSize(const CMarketDataManager &market,
                           const double accountBalance,
                           const double stopLossPoints)
     {
      if(m_cfg.lotMode == LOT_FIXED)
         return market.NormalizeVolume(m_cfg.fixedLotSize);

      double slPts = (stopLossPoints > 0.0) ? stopLossPoints : m_cfg.stopLossPoints;
      if(slPts <= 0.0)
         return market.NormalizeVolume(m_cfg.fixedLotSize);

      double riskAmount = accountBalance * (m_cfg.riskPercentPerTrade / 100.0);
      double pointValPerLot = market.GetPointValuePerLot();
      if(pointValPerLot <= 0.0)
        {
         m_lastRejectReason = "Unable to compute point value per lot for symbol " + market.GetSymbol();
         return 0.0;
        }

      double rawLot = riskAmount / (slPts * pointValPerLot);
      double lot = market.NormalizeVolume(rawLot);
      if(lot <= 0.0)
         m_lastRejectReason = "Calculated lot size below symbol minimum volume.";
      return lot;
     }

   // Compute SL and TP absolute prices honoring symbol stops level
   void ComputeStops(const CMarketDataManager &market,
                     const ENUM_SIGNAL_DIRECTION dir,
                     const double entryPrice,
                     const double slPointsOverride,
                     const double tpPointsOverride,
                     double &outSL,
                     double &outTP) const
     {
      outSL = 0.0;
      outTP = 0.0;
      SymbolSpec spec = market.GetSpec();
      double minDist = spec.stopsLevelPoints * spec.point;

      double slPts = (slPointsOverride >= 0.0) ? slPointsOverride : m_cfg.stopLossPoints;
      double tpPts = (tpPointsOverride >= 0.0) ? tpPointsOverride : m_cfg.takeProfitPoints;

      double slDist = MathMax(slPts * spec.point, (slPts > 0.0) ? minDist : 0.0);
      double tpDist = MathMax(tpPts * spec.point, (tpPts > 0.0) ? minDist : 0.0);

      if(dir == SIGNAL_BUY)
        {
         if(slDist > 0.0) outSL = market.NormalizePrice(entryPrice - slDist);
         if(tpDist > 0.0) outTP = market.NormalizePrice(entryPrice + tpDist);
        }
      else if(dir == SIGNAL_SELL)
        {
         if(slDist > 0.0) outSL = market.NormalizePrice(entryPrice + slDist);
         if(tpDist > 0.0) outTP = market.NormalizePrice(entryPrice - tpDist);
        }
     }

   // Pre-trade risk gate
   bool CanOpenNewPosition(const int currentOpenPositions,
                           const double currentEquity,
                           const double dailyStartBalance,
                           const double peakEquity,
                           const double freeMargin,
                           const double requiredMargin,
                           const bool dailyLossLocked,
                           const bool maxDDLocked)
     {
      m_lastRejectReason = "";

      if(dailyLossLocked)
        {
         m_lastRejectReason = "Max daily loss protection triggered for this account.";
         return false;
        }
      if(maxDDLocked)
        {
         m_lastRejectReason = "Max drawdown protection triggered for this account.";
         return false;
        }
      if(currentOpenPositions >= m_cfg.maxOpenPositions)
        {
         m_lastRejectReason = "Max open positions limit reached (" + IntegerToString(m_cfg.maxOpenPositions) + ").";
         return false;
        }
      if(CheckDailyLossBreached(currentEquity, dailyStartBalance))
        {
         m_lastRejectReason = "Daily loss limit breached.";
         return false;
        }
      if(CheckMaxDrawdownBreached(currentEquity, peakEquity))
        {
         m_lastRejectReason = "Maximum drawdown limit breached.";
         return false;
        }
      if(requiredMargin > freeMargin)
        {
         m_lastRejectReason = "Insufficient virtual free margin.";
         return false;
        }
      return true;
     }

   bool CheckDailyLossBreached(const double currentEquity, const double dailyStartBalance) const
     {
      if(dailyStartBalance <= 0.0)
         return false;
      double dailyLoss = dailyStartBalance - currentEquity;
      if(dailyLoss <= 0.0)
         return false;

      if(m_cfg.maxDailyLossAmount > 0.0 && dailyLoss >= m_cfg.maxDailyLossAmount)
         return true;
      if(m_cfg.maxDailyLossPercent > 0.0 && (dailyLoss / dailyStartBalance * 100.0) >= m_cfg.maxDailyLossPercent)
         return true;
      return false;
     }

   bool CheckMaxDrawdownBreached(const double currentEquity, const double peakEquity) const
     {
      if(m_cfg.maxDrawdownPercent <= 0.0 || peakEquity <= 0.0)
         return false;
      double ddPct = (peakEquity - currentEquity) / peakEquity * 100.0;
      return (ddPct >= m_cfg.maxDrawdownPercent);
     }

   // Compute updated SL for Break-Even (returns true if SL should move)
   bool EvaluateBreakEven(const CMarketDataManager &market,
                          const ENUM_SIGNAL_DIRECTION dir,
                          const double openPrice,
                          const double currentSL,
                          const double bid,
                          const double ask,
                          double &newSL) const
     {
      newSL = currentSL;
      if(!m_cfg.useBreakEven || m_cfg.breakEvenTriggerPoints <= 0.0)
         return false;

      SymbolSpec spec = market.GetSpec();
      double triggerDist = m_cfg.breakEvenTriggerPoints * spec.point;
      double offsetDist  = m_cfg.breakEvenOffsetPoints * spec.point;

      if(dir == SIGNAL_BUY)
        {
         if((bid - openPrice) >= triggerDist)
           {
            double candidate = market.NormalizePrice(openPrice + offsetDist);
            if(currentSL == 0.0 || candidate > currentSL + spec.point * 0.5)
              {
               newSL = candidate;
               return true;
              }
           }
        }
      else if(dir == SIGNAL_SELL)
        {
         if((openPrice - ask) >= triggerDist)
           {
            double candidate = market.NormalizePrice(openPrice - offsetDist);
            if(currentSL == 0.0 || candidate < currentSL - spec.point * 0.5)
              {
               newSL = candidate;
               return true;
              }
           }
        }
      return false;
     }

   // Compute updated SL for Trailing Stop (returns true if SL should move)
   bool EvaluateTrailingStop(const CMarketDataManager &market,
                             const ENUM_SIGNAL_DIRECTION dir,
                             const double openPrice,
                             const double currentSL,
                             const double bid,
                             const double ask,
                             const double trailPointsOverride,
                             const double stepPointsOverride,
                             double &newSL) const
     {
      newSL = currentSL;
      double trailPts = (trailPointsOverride > 0.0) ? trailPointsOverride :
                        (m_cfg.useTrailingStop ? m_cfg.trailingStopPoints : 0.0);
      if(trailPts <= 0.0)
         return false;

      double stepPts = (stepPointsOverride > 0.0) ? stepPointsOverride : m_cfg.trailingStepPoints;
      SymbolSpec spec = market.GetSpec();
      double trailDist = trailPts * spec.point;
      double stepDist  = MathMax(stepPts * spec.point, spec.point);

      if(dir == SIGNAL_BUY)
        {
         double candidate = market.NormalizePrice(bid - trailDist);
         if(candidate > openPrice && (currentSL == 0.0 || candidate >= currentSL + stepDist))
           {
            newSL = candidate;
            return true;
           }
        }
      else if(dir == SIGNAL_SELL)
        {
         double candidate = market.NormalizePrice(ask + trailDist);
         if(candidate < openPrice && (currentSL == 0.0 || candidate <= currentSL - stepDist))
           {
            newSL = candidate;
            return true;
           }
        }
      return false;
     }
  };

#endif
//+------------------------------------------------------------------+
