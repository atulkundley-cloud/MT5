//+------------------------------------------------------------------+
//|                                                 SignalEngine.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __SIGNAL_ENGINE_MQH__
#define __SIGNAL_ENGINE_MQH__

#include "ConfigurationManager.mqh"
#include "MarketDataManager.mqh"

//+------------------------------------------------------------------+
//| Strategy Signal Structure                                        |
//+------------------------------------------------------------------+
struct StrategySignal
  {
   string                signalId;
   datetime              timestamp;
   datetime              barTime;
   string                symbol;
   ENUM_TIMEFRAMES       timeframe;
   ENUM_SIGNAL_DIRECTION direction;
   ENUM_STRATEGY_TAG     strategyTag;
   double                entryPrice;
   double                suggestedSL;
   double                suggestedTP;
   double                confidence;
   string                reason;
   bool                  confirmed;
   bool                  isSampleStrategy;
  };

//+------------------------------------------------------------------+
//| Abstract Strategy Rule Interface                                 |
//| Implement this interface to plug in final client strategy rules. |
//+------------------------------------------------------------------+
class IStrategyRule
  {
public:
   virtual          ~IStrategyRule() {}
   virtual string    GetName() const = 0;
   virtual string    GetVersion() const = 0;
   virtual bool      IsSample() const = 0;
   virtual bool      Init(const string symbol, const StrategyConfig &cfg) = 0;
   virtual void      Deinit() = 0;
   // Evaluates NORMAL strategy conditions at closed bar `shift` (>= 1)
   virtual bool      EvaluateNormal(const int shift, StrategySignal &outSignal) = 0;
   // Evaluates STRATEGY REVERSE conditions independently at closed bar `shift`
   virtual bool      EvaluateReverseConditions(const int shift, StrategySignal &outSignal) = 0;
  };

//+------------------------------------------------------------------+
//| [SAMPLE TEST STRATEGY] EMA Crossover + Optional RSI & HTF Trend  |
//| NOTE: Placeholder test strategy clearly marked as a sample until |
//| final client strategy rules are supplied.                        |
//+------------------------------------------------------------------+
class CSampleMovingAverageCrossStrategy : public IStrategyRule
  {
private:
   string         m_symbol;
   StrategyConfig m_cfg;
   int            m_fastHandle;
   int            m_slowHandle;
   int            m_rsiHandle;
   int            m_htfFastHandle;
   int            m_htfSlowHandle;
   bool           m_initialized;

   bool ReadBufferValue(const int handle, const int bufferIdx, const int shift, double &val) const
     {
      if(handle == INVALID_HANDLE)
         return false;
      double buf[];
      if(CopyBuffer(handle, bufferIdx, shift, 1, buf) != 1)
         return false;
      val = buf[0];
      return true;
     }

   int GetHtfBias(const int shift) const
     {
      if(!m_cfg.useHtfFilter)
         return 0; // Neutral filter (allows both directions)
      datetime barTime = iTime(m_symbol, m_cfg.signalTimeframe, shift);
      int htfShift = iBarShift(m_symbol, m_cfg.htfTimeframe, barTime, false);
      if(htfShift < 1)
         htfShift = 1; // Always closed HTF bar to avoid look-ahead bias
      double htfFast = 0.0, htfSlow = 0.0;
      if(!ReadBufferValue(m_htfFastHandle, 0, htfShift, htfFast) ||
         !ReadBufferValue(m_htfSlowHandle, 0, htfShift, htfSlow))
         return 0;
      if(htfFast > htfSlow) return 1;
      if(htfFast < htfSlow) return -1;
      return 0;
     }

public:
                     CSampleMovingAverageCrossStrategy()
                       {
                        m_symbol        = "";
                        m_fastHandle    = INVALID_HANDLE;
                        m_slowHandle    = INVALID_HANDLE;
                        m_rsiHandle     = INVALID_HANDLE;
                        m_htfFastHandle = INVALID_HANDLE;
                        m_htfSlowHandle = INVALID_HANDLE;
                        m_initialized   = false;
                       }
                    ~CSampleMovingAverageCrossStrategy() { Deinit(); }

   virtual string GetName() const    { return "SAMPLE_EMA_CROSS_RSI_HTF"; }
   virtual string GetVersion() const { return "1.0.0-sample"; }
   virtual bool   IsSample() const   { return true; }

   virtual bool Init(const string symbol, const StrategyConfig &cfg)
     {
      Deinit();
      m_symbol = symbol;
      m_cfg    = cfg;

      m_fastHandle = iMA(m_symbol, m_cfg.signalTimeframe, m_cfg.sampleFastEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
      m_slowHandle = iMA(m_symbol, m_cfg.signalTimeframe, m_cfg.sampleSlowEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
      if(m_fastHandle == INVALID_HANDLE || m_slowHandle == INVALID_HANDLE)
         return false;

      if(m_cfg.useRsiFilter)
        {
         m_rsiHandle = iRSI(m_symbol, m_cfg.signalTimeframe, m_cfg.sampleRsiPeriod, PRICE_CLOSE);
         if(m_rsiHandle == INVALID_HANDLE)
            return false;
        }

      if(m_cfg.useHtfFilter)
        {
         m_htfFastHandle = iMA(m_symbol, m_cfg.htfTimeframe, m_cfg.sampleFastEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
         m_htfSlowHandle = iMA(m_symbol, m_cfg.htfTimeframe, m_cfg.sampleSlowEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
         if(m_htfFastHandle == INVALID_HANDLE || m_htfSlowHandle == INVALID_HANDLE)
            return false;
        }

      m_initialized = true;
      return true;
     }

   virtual void Deinit()
     {
      if(m_fastHandle != INVALID_HANDLE)    { IndicatorRelease(m_fastHandle);    m_fastHandle = INVALID_HANDLE; }
      if(m_slowHandle != INVALID_HANDLE)    { IndicatorRelease(m_slowHandle);    m_slowHandle = INVALID_HANDLE; }
      if(m_rsiHandle != INVALID_HANDLE)     { IndicatorRelease(m_rsiHandle);     m_rsiHandle = INVALID_HANDLE; }
      if(m_htfFastHandle != INVALID_HANDLE) { IndicatorRelease(m_htfFastHandle); m_htfFastHandle = INVALID_HANDLE; }
      if(m_htfSlowHandle != INVALID_HANDLE) { IndicatorRelease(m_htfSlowHandle); m_htfSlowHandle = INVALID_HANDLE; }
      m_initialized = false;
     }

   virtual bool EvaluateNormal(const int shift, StrategySignal &outSignal)
     {
      ZeroMemory(outSignal);
      outSignal.direction        = SIGNAL_NONE;
      outSignal.strategyTag      = STRATEGY_NORMAL;
      outSignal.symbol           = m_symbol;
      outSignal.timeframe        = m_cfg.signalTimeframe;
      outSignal.isSampleStrategy = true;

      if(!m_initialized)
         return false;

      double fastCurr = 0.0, slowCurr = 0.0, fastPrev = 0.0, slowPrev = 0.0;
      if(!ReadBufferValue(m_fastHandle, 0, shift, fastCurr) ||
         !ReadBufferValue(m_slowHandle, 0, shift, slowCurr) ||
         !ReadBufferValue(m_fastHandle, 0, shift + 1, fastPrev) ||
         !ReadBufferValue(m_slowHandle, 0, shift + 1, slowPrev))
         return false;

      bool bullCross = (fastPrev <= slowPrev && fastCurr > slowCurr);
      bool bearCross = (fastPrev >= slowPrev && fastCurr < slowCurr);
      if(!bullCross && !bearCross)
         return false;

      double rsiVal = 50.0;
      if(m_cfg.useRsiFilter)
        {
         if(!ReadBufferValue(m_rsiHandle, 0, shift, rsiVal))
            return false;
        }

      int htfBias = GetHtfBias(shift);
      datetime barTime = iTime(m_symbol, m_cfg.signalTimeframe, shift);
      double closePrice = iClose(m_symbol, m_cfg.signalTimeframe, shift);

      if(bullCross)
        {
         if(m_cfg.useRsiFilter && rsiVal < m_cfg.sampleRsiBuyMin)
            return false;
         if(m_cfg.useHtfFilter && htfBias < 0)
            return false;

         outSignal.direction  = SIGNAL_BUY;
         outSignal.entryPrice = closePrice;
         outSignal.barTime    = barTime;
         outSignal.timestamp  = TimeCurrent();
         outSignal.confidence = 0.75;
         outSignal.confirmed  = true;
         outSignal.reason     = "SAMPLE_NORMAL_BUY: EMA(" + IntegerToString(m_cfg.sampleFastEmaPeriod) +
                                "/" + IntegerToString(m_cfg.sampleSlowEmaPeriod) + ") bull cross" +
                                (m_cfg.useRsiFilter ? " + RSI=" + DoubleToString(rsiVal, 1) : "") +
                                (m_cfg.useHtfFilter ? " + HTF bias=" + IntegerToString(htfBias) : "");
         outSignal.signalId   = "NRM_" + m_symbol + "_" + IntegerToString((int)m_cfg.signalTimeframe) + "_" +
                                IntegerToString((long)barTime) + "_BUY";
         return true;
        }

      if(bearCross)
        {
         if(m_cfg.useRsiFilter && rsiVal > m_cfg.sampleRsiSellMax)
            return false;
         if(m_cfg.useHtfFilter && htfBias > 0)
            return false;

         outSignal.direction  = SIGNAL_SELL;
         outSignal.entryPrice = closePrice;
         outSignal.barTime    = barTime;
         outSignal.timestamp  = TimeCurrent();
         outSignal.confidence = 0.75;
         outSignal.confirmed  = true;
         outSignal.reason     = "SAMPLE_NORMAL_SELL: EMA(" + IntegerToString(m_cfg.sampleFastEmaPeriod) +
                                "/" + IntegerToString(m_cfg.sampleSlowEmaPeriod) + ") bear cross" +
                                (m_cfg.useRsiFilter ? " + RSI=" + DoubleToString(rsiVal, 1) : "") +
                                (m_cfg.useHtfFilter ? " + HTF bias=" + IntegerToString(htfBias) : "");
         outSignal.signalId   = "NRM_" + m_symbol + "_" + IntegerToString((int)m_cfg.signalTimeframe) + "_" +
                                IntegerToString((long)barTime) + "_SELL";
         return true;
        }

      return false;
     }

   // Strategy Reverse Mode: independently reverses the entry conditions (mean-reversion / opposite regime)
   virtual bool EvaluateReverseConditions(const int shift, StrategySignal &outSignal)
     {
      ZeroMemory(outSignal);
      outSignal.direction        = SIGNAL_NONE;
      outSignal.strategyTag      = STRATEGY_REVERSE;
      outSignal.symbol           = m_symbol;
      outSignal.timeframe        = m_cfg.signalTimeframe;
      outSignal.isSampleStrategy = true;

      if(!m_initialized)
         return false;

      double fastCurr = 0.0, slowCurr = 0.0, fastPrev = 0.0, slowPrev = 0.0;
      if(!ReadBufferValue(m_fastHandle, 0, shift, fastCurr) ||
         !ReadBufferValue(m_slowHandle, 0, shift, slowCurr) ||
         !ReadBufferValue(m_fastHandle, 0, shift + 1, fastPrev) ||
         !ReadBufferValue(m_slowHandle, 0, shift + 1, slowPrev))
         return false;

      // Reversed entry conditions:
      // Normal BUY triggers on bullCross + RSI >= min + HTF >= 0
      // Strategy Reverse SELL triggers on bullCross + RSI >= min + HTF <= 0 (fade breakout)
      // Strategy Reverse BUY triggers on bearCross + RSI <= max + HTF >= 0 (fade breakdown)
      bool bullCross = (fastPrev <= slowPrev && fastCurr > slowCurr);
      bool bearCross = (fastPrev >= slowPrev && fastCurr < slowCurr);
      if(!bullCross && !bearCross)
         return false;

      double rsiVal = 50.0;
      if(m_cfg.useRsiFilter)
        {
         if(!ReadBufferValue(m_rsiHandle, 0, shift, rsiVal))
            return false;
        }

      int htfBias = GetHtfBias(shift);
      datetime barTime = iTime(m_symbol, m_cfg.signalTimeframe, shift);
      double closePrice = iClose(m_symbol, m_cfg.signalTimeframe, shift);

      if(bearCross)
        {
         if(m_cfg.useRsiFilter && rsiVal > m_cfg.sampleRsiSellMax)
            return false;
         if(m_cfg.useHtfFilter && htfBias < 0)
            return false;

         outSignal.direction  = SIGNAL_BUY;
         outSignal.entryPrice = closePrice;
         outSignal.barTime    = barTime;
         outSignal.timestamp  = TimeCurrent();
         outSignal.confidence = 0.70;
         outSignal.confirmed  = true;
         outSignal.reason     = "SAMPLE_STRAT_REV_BUY: Fade EMA bear cross" +
                                (m_cfg.useRsiFilter ? " + RSI=" + DoubleToString(rsiVal, 1) : "") +
                                (m_cfg.useHtfFilter ? " + HTF bias=" + IntegerToString(htfBias) : "");
         outSignal.signalId   = "REV_S_" + m_symbol + "_" + IntegerToString((int)m_cfg.signalTimeframe) + "_" +
                                IntegerToString((long)barTime) + "_BUY";
         return true;
        }

      if(bullCross)
        {
         if(m_cfg.useRsiFilter && rsiVal < m_cfg.sampleRsiBuyMin)
            return false;
         if(m_cfg.useHtfFilter && htfBias > 0)
            return false;

         outSignal.direction  = SIGNAL_SELL;
         outSignal.entryPrice = closePrice;
         outSignal.barTime    = barTime;
         outSignal.timestamp  = TimeCurrent();
         outSignal.confidence = 0.70;
         outSignal.confirmed  = true;
         outSignal.reason     = "SAMPLE_STRAT_REV_SELL: Fade EMA bull cross" +
                                (m_cfg.useRsiFilter ? " + RSI=" + DoubleToString(rsiVal, 1) : "") +
                                (m_cfg.useHtfFilter ? " + HTF bias=" + IntegerToString(htfBias) : "");
         outSignal.signalId   = "REV_S_" + m_symbol + "_" + IntegerToString((int)m_cfg.signalTimeframe) + "_" +
                                IntegerToString((long)barTime) + "_SELL";
         return true;
        }

      return false;
     }
  };

//+------------------------------------------------------------------+
//| CSignalEngine: Non-repainting engine with duplicate prevention   |
//+------------------------------------------------------------------+
class CSignalEngine
  {
private:
   IStrategyRule  *m_rule;
   bool            m_ownsRule;
   StrategyConfig  m_cfg;
   string          m_symbol;
   datetime        m_lastNormalBarTime;
   string          m_lastNormalSignalId;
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

public:
                     CSignalEngine()
                       {
                        m_rule               = NULL;
                        m_ownsRule           = false;
                        m_symbol             = "";
                        m_lastNormalBarTime  = 0;
                        m_lastNormalSignalId = "";
                        m_maxHistory         = 500;
                        ZeroMemory(m_latestSignal);
                       }
                    ~CSignalEngine() { Deinit(); }

   bool Init(const string symbol, const StrategyConfig &cfg, IStrategyRule *customRule = NULL)
     {
      Deinit();
      m_symbol = symbol;
      m_cfg    = cfg;

      if(customRule != NULL)
        {
         m_rule     = customRule;
         m_ownsRule = false;
        }
      else
        {
         m_rule     = new CSampleMovingAverageCrossStrategy();
         m_ownsRule = true;
        }

      return m_rule.Init(m_symbol, m_cfg);
     }

   void Deinit()
     {
      if(m_rule != NULL)
        {
         m_rule.Deinit();
         if(m_ownsRule)
            delete m_rule;
         m_rule = NULL;
        }
     }

   IStrategyRule *GetRule() const          { return m_rule; }
   StrategySignal GetLatestSignal() const  { return m_latestSignal; }
   int            GetHistoryCount() const  { return ArraySize(m_history); }
   StrategySignal GetHistoryItem(const int idx) const { return m_history[idx]; }

   // Evaluates NORMAL signal at closed bar shift (enforces shift >= 1 if useClosedCandle is true)
   bool EvaluateNormal(StrategySignal &outSignal, const int requestedShift = 1, const bool recordIfValid = true)
     {
      ZeroMemory(outSignal);
      if(m_rule == NULL)
         return false;

      int shift = m_cfg.useClosedCandle ? MathMax(1, requestedShift) : MathMax(0, requestedShift);
      if(!m_rule.EvaluateNormal(shift, outSignal))
         return false;

      // Duplicate signal prevention on live/sequential processing
      if(recordIfValid && m_cfg.preventDuplicates)
        {
         if(outSignal.barTime == m_lastNormalBarTime && outSignal.barTime != 0)
            return false;
         if(outSignal.signalId == m_lastNormalSignalId && outSignal.signalId != "")
            return false;
        }

      if(recordIfValid)
        {
         m_lastNormalBarTime  = outSignal.barTime;
         m_lastNormalSignalId = outSignal.signalId;
         RecordHistory(outSignal);
        }
      return true;
     }

   // Direct pass-through to evaluate strategy-reversed conditions for ReverseEngine Mode B
   bool EvaluateReverseConditions(StrategySignal &outSignal, const int requestedShift = 1)
     {
      ZeroMemory(outSignal);
      if(m_rule == NULL)
         return false;
      int shift = m_cfg.useClosedCandle ? MathMax(1, requestedShift) : MathMax(0, requestedShift);
      return m_rule.EvaluateReverseConditions(shift, outSignal);
     }

   void ResetState()
     {
      m_lastNormalBarTime  = 0;
      m_lastNormalSignalId = "";
      ArrayResize(m_history, 0);
      ZeroMemory(m_latestSignal);
     }
  };

#endif
//+------------------------------------------------------------------+
