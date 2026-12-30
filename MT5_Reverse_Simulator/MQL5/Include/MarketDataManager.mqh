//+------------------------------------------------------------------+
//|                                            MarketDataManager.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __MARKET_DATA_MANAGER_MQH__
#define __MARKET_DATA_MANAGER_MQH__

#include "ConfigurationManager.mqh"

//+------------------------------------------------------------------+
//| Exact Symbol Specification Structure                             |
//+------------------------------------------------------------------+
struct SymbolSpec
  {
   string symbol;
   int    digits;
   double point;
   double tickSize;
   double tickValue;
   double tickValueProfit;
   double tickValueLoss;
   double contractSize;
   double volumeMin;
   double volumeMax;
   double volumeStep;
   int    stopsLevelPoints;
   int    freezeLevelPoints;
   double swapLong;
   double swapShort;
   int    swapMode;
   string currencyBase;
   string currencyProfit;
   string currencyMargin;
   bool   isValid;
  };

//+------------------------------------------------------------------+
//| CMarketDataManager                                               |
//+------------------------------------------------------------------+
class CMarketDataManager
  {
private:
   SymbolSpec m_spec;
   datetime   m_lastBarTime;
   string     m_lastError;

public:
                     CMarketDataManager()
                       {
                        ZeroMemory(m_spec);
                        m_lastBarTime = 0;
                        m_lastError   = "";
                       }
                    ~CMarketDataManager() {}

   bool Init(const string symbol)
     {
      m_spec.symbol = (symbol == "" || symbol == NULL) ? _Symbol : symbol;
      if(!SymbolSelect(m_spec.symbol, true))
        {
         m_lastError = "Unable to select symbol in Market Watch: " + m_spec.symbol;
         m_spec.isValid = false;
         return false;
        }
      return RefreshSpec();
     }

   bool RefreshSpec()
     {
      if(m_spec.symbol == "")
         return false;

      m_spec.digits            = (int)SymbolInfoInteger(m_spec.symbol, SYMBOL_DIGITS);
      m_spec.point             = SymbolInfoDouble(m_spec.symbol, SYMBOL_POINT);
      m_spec.tickSize          = SymbolInfoDouble(m_spec.symbol, SYMBOL_TRADE_TICK_SIZE);
      m_spec.tickValue         = SymbolInfoDouble(m_spec.symbol, SYMBOL_TRADE_TICK_VALUE);
      m_spec.tickValueProfit   = SymbolInfoDouble(m_spec.symbol, SYMBOL_TRADE_TICK_VALUE_PROFIT);
      m_spec.tickValueLoss     = SymbolInfoDouble(m_spec.symbol, SYMBOL_TRADE_TICK_VALUE_LOSS);
      m_spec.contractSize      = SymbolInfoDouble(m_spec.symbol, SYMBOL_TRADE_CONTRACT_SIZE);
      m_spec.volumeMin         = SymbolInfoDouble(m_spec.symbol, SYMBOL_VOLUME_MIN);
      m_spec.volumeMax         = SymbolInfoDouble(m_spec.symbol, SYMBOL_VOLUME_MAX);
      m_spec.volumeStep        = SymbolInfoDouble(m_spec.symbol, SYMBOL_VOLUME_STEP);
      m_spec.stopsLevelPoints  = (int)SymbolInfoInteger(m_spec.symbol, SYMBOL_TRADE_STOPS_LEVEL);
      m_spec.freezeLevelPoints = (int)SymbolInfoInteger(m_spec.symbol, SYMBOL_TRADE_FREEZE_LEVEL);
      m_spec.swapLong          = SymbolInfoDouble(m_spec.symbol, SYMBOL_SWAP_LONG);
      m_spec.swapShort         = SymbolInfoDouble(m_spec.symbol, SYMBOL_SWAP_SHORT);
      m_spec.swapMode          = (int)SymbolInfoInteger(m_spec.symbol, SYMBOL_SWAP_MODE);
      m_spec.currencyBase      = SymbolInfoString(m_spec.symbol, SYMBOL_CURRENCY_BASE);
      m_spec.currencyProfit    = SymbolInfoString(m_spec.symbol, SYMBOL_CURRENCY_PROFIT);
      m_spec.currencyMargin    = SymbolInfoString(m_spec.symbol, SYMBOL_CURRENCY_MARGIN);

      // Defensive fallbacks if broker reports zero tickValue/tickSize temporarily
      if(m_spec.point <= 0.0)
         m_spec.point = 0.00001;
      if(m_spec.tickSize <= 0.0)
         m_spec.tickSize = m_spec.point;
      if(m_spec.tickValueProfit <= 0.0)
         m_spec.tickValueProfit = m_spec.tickValue;
      if(m_spec.tickValueLoss <= 0.0)
         m_spec.tickValueLoss = m_spec.tickValue;
      if(m_spec.contractSize <= 0.0)
         m_spec.contractSize = 100000.0;
      if(m_spec.volumeMin <= 0.0)
         m_spec.volumeMin = 0.01;
      if(m_spec.volumeMax <= 0.0)
         m_spec.volumeMax = 100.0;
      if(m_spec.volumeStep <= 0.0)
         m_spec.volumeStep = 0.01;

      m_spec.isValid = true;
      return true;
     }

   SymbolSpec GetSpec() const       { return m_spec; }
   string     GetSymbol() const     { return m_spec.symbol; }
   string     GetLastError() const  { return m_lastError; }

   double GetBid() const            { return SymbolInfoDouble(m_spec.symbol, SYMBOL_BID); }
   double GetAsk() const            { return SymbolInfoDouble(m_spec.symbol, SYMBOL_ASK); }
   datetime GetServerTime() const   { return TimeCurrent(); }

   // Returns effective Ask considering configurable spread override
   double GetEffectiveAsk(const CostConfig &costs) const
     {
      double bid = GetBid();
      if(costs.useBrokerSpread)
         return GetAsk();
      return NormalizePrice(bid + costs.fixedSpreadPoints * m_spec.point);
     }

   double GetEffectiveSpreadPoints(const CostConfig &costs) const
     {
      if(!costs.useBrokerSpread)
         return costs.fixedSpreadPoints;
      double bid = GetBid();
      double ask = GetAsk();
      if(m_spec.point <= 0.0)
         return 0.0;
      return (ask - bid) / m_spec.point;
     }

   double NormalizePrice(const double price) const
     {
      if(m_spec.tickSize > 0.0)
        {
         double rounded = MathRound(price / m_spec.tickSize) * m_spec.tickSize;
         return NormalizeDouble(rounded, m_spec.digits);
        }
      return NormalizeDouble(price, m_spec.digits);
     }

   double NormalizeVolume(const double rawVolume) const
     {
      double step = m_spec.volumeStep;
      if(step <= 0.0)
         step = 0.01;
      double vol = MathFloor((rawVolume + 1e-12) / step) * step;
      if(vol < m_spec.volumeMin)
         return 0.0; // Signal below minimum lot size
      if(vol > m_spec.volumeMax)
         vol = m_spec.volumeMax;
      int volDigits = 2;
      if(step >= 1.0)       volDigits = 0;
      else if(step >= 0.1)  volDigits = 1;
      else if(step >= 0.01) volDigits = 2;
      else                  volDigits = 3;
      return NormalizeDouble(vol, volDigits);
     }

   // Exact profit calculation in account currency honoring symbol tickSize/tickValue/contractSize
   double CalculateProfitCurrency(const ENUM_SIGNAL_DIRECTION dir,
                                  const double volume,
                                  const double openPrice,
                                  const double closePrice) const
     {
      if(volume <= 0.0 || openPrice <= 0.0 || closePrice <= 0.0)
         return 0.0;

      double priceDiff = (dir == SIGNAL_BUY) ? (closePrice - openPrice) : (openPrice - closePrice);
      double ticks = (m_spec.tickSize > 0.0) ? (priceDiff / m_spec.tickSize) : 0.0;
      double tickVal = (priceDiff >= 0.0) ? m_spec.tickValueProfit : m_spec.tickValueLoss;

      // Fallback to direct contractSize calculation if broker tickValue is unavailable
      if(tickVal <= 0.0)
         return priceDiff * m_spec.contractSize * volume;

      return ticks * tickVal * volume;
     }

   // Value of 1 point move per 1.0 lot in account currency
   double GetPointValuePerLot() const
     {
      if(m_spec.tickSize <= 0.0)
         return 0.0;
      double tv = (m_spec.tickValueLoss > 0.0) ? m_spec.tickValueLoss : m_spec.tickValue;
      if(tv <= 0.0)
         return m_spec.contractSize * m_spec.point;
      return (m_spec.point / m_spec.tickSize) * tv;
     }

   // Estimate required margin for a virtual position
   double CalculateMarginRequired(const double volume,
                                  const double price,
                                  const double virtualLeverage) const
     {
      if(volume <= 0.0 || price <= 0.0 || virtualLeverage <= 0.0)
         return 0.0;

      double margin = 0.0;
      // Attempt MT5 native OrderCalcMargin first for accurate cross-currency conversion
      if(OrderCalcMargin(ORDER_TYPE_BUY, m_spec.symbol, volume, price, margin) && margin > 0.0)
        {
         double acctLev = (double)AccountInfoInteger(ACCOUNT_LEVERAGE);
         if(acctLev > 0.0 && MathAbs(acctLev - virtualLeverage) > 0.01)
            margin = margin * (acctLev / virtualLeverage);
         return margin;
        }
      // Fallback calculation: contractSize * volume * price / leverage
      return (m_spec.contractSize * volume * price) / virtualLeverage;
     }

   bool IsNewBar(const ENUM_TIMEFRAMES tf)
     {
      datetime currentBar = iTime(m_spec.symbol, tf, 0);
      if(currentBar == 0)
         return false;
      if(currentBar != m_lastBarTime)
        {
         m_lastBarTime = currentBar;
         return true;
        }
      return false;
     }

   datetime GetClosedBarTime(const ENUM_TIMEFRAMES tf, const int shift = 1) const
     {
      return iTime(m_spec.symbol, tf, shift);
     }

   bool GetClosedCandle(const ENUM_TIMEFRAMES tf, const int shift, MqlRates &rate) const
     {
      MqlRates arr[];
      if(CopyRates(m_spec.symbol, tf, shift, 1, arr) != 1)
         return false;
      rate = arr[0];
      return true;
     }
  };

#endif
//+------------------------------------------------------------------+
