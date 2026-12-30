//+------------------------------------------------------------------+
//|                                                ReverseEngine.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __REVERSE_ENGINE_MQH__
#define __REVERSE_ENGINE_MQH__

#include "ConfigurationManager.mqh"
#include "SignalEngine.mqh"

//+------------------------------------------------------------------+
//| CReverseEngine                                                   |
//| Mode A (REVERSE_DIRECT):   BUY -> SELL, SELL -> BUY              |
//| Mode B (REVERSE_STRATEGY): Evaluates opposite strategy rules     |
//+------------------------------------------------------------------+
class CReverseEngine
  {
private:
   StrategyConfig  m_cfg;
   string          m_symbol;
   datetime        m_lastReverseBarTime;
   string          m_lastReverseSignalId;
   StrategySignal  m_history[];
   int             m_maxHistory;
   StrategySignal  m_latestSignal;

   void RecordHistory(const StrategySignal &sig)
     {
      int size = ArraySize(m_history);
      if(size >= m_maxHistory)
        {
         for(int i = 0; i < size - 1; i++)
            m_history[i] = m_history[i + 1];
         m_history[size - 1] = sig;
        }
      else
        {
         ArrayResize(m_history, size + 1);
         m_history[size] = sig;
        }
      m_latestSignal = sig;
     }

   bool IsDuplicate(const StrategySignal &sig) const
     {
      if(!m_cfg.preventDuplicates)
         return false;
      if(sig.barTime != 0 && sig.barTime == m_lastReverseBarTime)
         return true;
      if(sig.signalId != "" && sig.signalId == m_lastReverseSignalId)
         return true;
      return false;
     }

public:
                     CReverseEngine()
                       {
                        m_symbol              = "";
                        m_lastReverseBarTime  = 0;
                        m_lastReverseSignalId = "";
                        m_maxHistory          = 500;
                        ZeroMemory(m_latestSignal);
                       }
                    ~CReverseEngine() {}

   void Init(const string symbol, const StrategyConfig &cfg)
     {
      m_symbol = symbol;
      m_cfg    = cfg;
      ResetState();
     }

   StrategySignal GetLatestSignal() const  { return m_latestSignal; }
   int            GetHistoryCount() const  { return ArraySize(m_history); }
   StrategySignal GetHistoryItem(const int idx) const { return m_history[idx]; }

   // Mode A: Direct signal inversion from an already-computed Normal signal
   bool DeriveDirectReverse(const StrategySignal &normalSignal,
                            StrategySignal &outReverse,
                            const bool recordIfValid = true)
     {
      ZeroMemory(outReverse);
      if(normalSignal.direction == SIGNAL_NONE)
         return false;

      outReverse.symbol           = normalSignal.symbol;
      outReverse.timeframe        = normalSignal.timeframe;
      outReverse.barTime          = normalSignal.barTime;
      outReverse.timestamp        = TimeCurrent();
      outReverse.entryPrice       = normalSignal.entryPrice;
      outReverse.strategyTag      = STRATEGY_REVERSE;
      outReverse.confidence       = normalSignal.confidence;
      outReverse.confirmed        = normalSignal.confirmed;
      outReverse.isSampleStrategy = normalSignal.isSampleStrategy;

      // Exact flip: BUY -> SELL, SELL -> BUY
      if(normalSignal.direction == SIGNAL_BUY)
        {
         outReverse.direction = SIGNAL_SELL;
         outReverse.signalId  = "REV_D_" + normalSignal.symbol + "_" +
                                IntegerToString((int)normalSignal.timeframe) + "_" +
                                IntegerToString((long)normalSignal.barTime) + "_SELL";
         outReverse.reason    = "DIRECT_REVERSE(SELL from Normal BUY): " + normalSignal.reason;
        }
      else
        {
         outReverse.direction = SIGNAL_BUY;
         outReverse.signalId  = "REV_D_" + normalSignal.symbol + "_" +
                                IntegerToString((int)normalSignal.timeframe) + "_" +
                                IntegerToString((long)normalSignal.barTime) + "_BUY";
         outReverse.reason    = "DIRECT_REVERSE(BUY from Normal SELL): " + normalSignal.reason;
        }

      // Independent SL/TP swap if suggested levels were supplied
      if(normalSignal.suggestedSL > 0.0 || normalSignal.suggestedTP > 0.0)
        {
         outReverse.suggestedSL = normalSignal.suggestedTP;
         outReverse.suggestedTP = normalSignal.suggestedSL;
        }

      if(recordIfValid && IsDuplicate(outReverse))
         return false;

      if(recordIfValid)
        {
         m_lastReverseBarTime  = outReverse.barTime;
         m_lastReverseSignalId = outReverse.signalId;
         RecordHistory(outReverse);
        }
      return true;
     }

   // Unified evaluation supporting both REVERSE_DIRECT and REVERSE_STRATEGY
   bool Evaluate(CSignalEngine &signalEngine,
                 const bool hasNormalSignal,
                 const StrategySignal &normalSignal,
                 StrategySignal &outReverse,
                 const int shift = 1,
                 const bool recordIfValid = true)
     {
      ZeroMemory(outReverse);

      if(m_cfg.reverseLogicMode == REVERSE_DIRECT)
        {
         if(!hasNormalSignal)
            return false;
         return DeriveDirectReverse(normalSignal, outReverse, recordIfValid);
        }

      // Mode B: Strategy Reverse — independently evaluate reversed entry conditions
      if(!signalEngine.EvaluateReverseConditions(outReverse, shift))
         return false;

      if(recordIfValid && IsDuplicate(outReverse))
         return false;

      if(recordIfValid)
        {
         m_lastReverseBarTime  = outReverse.barTime;
         m_lastReverseSignalId = outReverse.signalId;
         RecordHistory(outReverse);
        }
      return true;
     }

   void ResetState()
     {
      m_lastReverseBarTime  = 0;
      m_lastReverseSignalId = "";
      ArrayResize(m_history, 0);
      ZeroMemory(m_latestSignal);
     }
  };

#endif
//+------------------------------------------------------------------+
