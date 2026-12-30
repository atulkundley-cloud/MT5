//+------------------------------------------------------------------+
//|                                            PerformanceEngine.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __PERFORMANCE_ENGINE_MQH__
#define __PERFORMANCE_ENGINE_MQH__

#include "VirtualTrading.mqh"

//+------------------------------------------------------------------+
//| Performance Metrics Structure                                    |
//+------------------------------------------------------------------+
struct PerformanceMetrics
  {
   ENUM_STRATEGY_TAG strategyTag;
   int               totalTrades;
   int               winningTrades;
   int               losingTrades;
   int               breakEvenTrades;
   double            winRate;
   double            grossProfit;
   double            grossLoss;
   double            netProfit;
   double            profitFactor;
   double            avgWin;
   double            avgLoss;
   double            riskRewardRatio;
   double            expectancy;
   double            largestWin;
   double            largestLoss;
   double            maxDrawdown;
   double            maxDrawdownPct;
   int               maxConsecutiveWins;
   int               maxConsecutiveLosses;
   double            totalCommission;
   double            totalSwap;
   double            totalSlippageCost;
   double            totalTradingCosts;
   double            endingBalance;
   double            endingEquity;
  };

//+------------------------------------------------------------------+
//| CPerformanceEngine                                               |
//| Calculates Normal & Reverse metrics independently from raw       |
//| execution history. Never derives Reverse as opposite of Normal.  |
//+------------------------------------------------------------------+
class CPerformanceEngine
  {
public:
                     CPerformanceEngine() {}
                    ~CPerformanceEngine() {}

   static PerformanceMetrics Calculate(const CVirtualAccount &account)
     {
      PerformanceMetrics m;
      ZeroMemory(m);
      VirtualAccountSummary sum = account.GetSummary();
      m.strategyTag       = sum.strategyTag;
      m.totalTrades       = account.GetTradeHistoryCount();
      m.maxDrawdown       = sum.maxDrawdown;
      m.maxDrawdownPct    = sum.maxDrawdownPct;
      m.totalCommission   = sum.totalCommission;
      m.totalSwap         = sum.totalSwap;
      m.totalSlippageCost = sum.totalSlippageCost;
      m.totalTradingCosts = sum.totalCommission + sum.totalSlippageCost + MathMax(0.0, -sum.totalSwap);
      m.endingBalance     = sum.balance;
      m.endingEquity      = sum.equity;

      int currConsecWins   = 0;
      int currConsecLosses = 0;

      for(int i = 0; i < m.totalTrades; i++)
        {
         VirtualTradeRecord tr = account.GetTradeRecord(i);
         double net = tr.netPL;
         m.netProfit += net;

         if(net > 0.0000001)
           {
            m.winningTrades++;
            m.grossProfit += net;
            if(net > m.largestWin) m.largestWin = net;
            currConsecWins++;
            currConsecLosses = 0;
            if(currConsecWins > m.maxConsecutiveWins)
               m.maxConsecutiveWins = currConsecWins;
           }
         else if(net < -0.0000001)
           {
            m.losingTrades++;
            m.grossLoss += MathAbs(net);
            if(net < m.largestLoss) m.largestLoss = net;
            currConsecLosses++;
            currConsecWins = 0;
            if(currConsecLosses > m.maxConsecutiveLosses)
               m.maxConsecutiveLosses = currConsecLosses;
           }
         else
           {
            m.breakEvenTrades++;
            currConsecWins   = 0;
            currConsecLosses = 0;
           }
        }

      if(m.totalTrades > 0)
         m.winRate = (double)m.winningTrades / (double)m.totalTrades * 100.0;
      if(m.winningTrades > 0)
         m.avgWin = m.grossProfit / (double)m.winningTrades;
      if(m.losingTrades > 0)
         m.avgLoss = m.grossLoss / (double)m.losingTrades;
      if(m.grossLoss > 0.0)
         m.profitFactor = m.grossProfit / m.grossLoss;
      else if(m.grossProfit > 0.0)
         m.profitFactor = 999.99; // No losses recorded yet
      if(m.avgLoss > 0.0)
         m.riskRewardRatio = m.avgWin / m.avgLoss;
      if(m.totalTrades > 0)
         m.expectancy = m.netProfit / (double)m.totalTrades;

      return m;
     }

   static string BuildComparisonReport(const PerformanceMetrics &normal, const PerformanceMetrics &rev)
     {
      string report = "=== NORMAL vs REVERSE COMPARISON ===\n";
      report += StringFormat("Trades:        N=%d | R=%d\n", normal.totalTrades, rev.totalTrades);
      report += StringFormat("Win Rate:      N=%.1f%% | R=%.1f%%\n", normal.winRate, rev.winRate);
      report += StringFormat("Net Profit:    N=%.2f | R=%.2f\n", normal.netProfit, rev.netProfit);
      report += StringFormat("Profit Factor: N=%.2f | R=%.2f\n", normal.profitFactor, rev.profitFactor);
      report += StringFormat("Max DD:        N=%.2f%% | R=%.2f%%\n", normal.maxDrawdownPct, rev.maxDrawdownPct);
      report += StringFormat("Trading Costs: N=%.2f | R=%.2f\n", normal.totalTradingCosts, rev.totalTradingCosts);
      return report;
     }
  };

#endif
//+------------------------------------------------------------------+
