//+------------------------------------------------------------------+
//|                                         ConfigurationManager.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __CONFIGURATION_MANAGER_MQH__
#define __CONFIGURATION_MANAGER_MQH__

//+------------------------------------------------------------------+
//| Core Enumerations                                                |
//+------------------------------------------------------------------+
enum ENUM_SIM_STRATEGY_MODE
  {
   SIM_MODE_NORMAL  = 0, // Normal Strategy Only
   SIM_MODE_REVERSE = 1, // Reverse Strategy Only
   SIM_MODE_BOTH    = 2  // Both Independent Strategies
  };

enum ENUM_REVERSE_LOGIC_MODE
  {
   REVERSE_DIRECT   = 0, // Mode A: Direct Signal Reversal (BUY<->SELL)
   REVERSE_STRATEGY = 1  // Mode B: Strategy Condition Reversal
  };

enum ENUM_LOT_MODE
  {
   LOT_FIXED        = 0, // Fixed Lot Size
   LOT_RISK_PERCENT = 1  // Risk Percentage of Virtual Balance
  };

enum ENUM_SIGNAL_DIRECTION
  {
   SIGNAL_NONE =  0,
   SIGNAL_BUY  =  1,
   SIGNAL_SELL = -1
  };

enum ENUM_RUN_MODE
  {
   RUN_FORWARD_SIM     = 0, // Live / Demo Forward Virtual Simulation
   RUN_STRATEGY_TESTER = 1  // Historical Strategy Tester Backtest
  };

enum ENUM_STRATEGY_TAG
  {
   STRATEGY_NORMAL  = 0,
   STRATEGY_REVERSE = 1
  };

//+------------------------------------------------------------------+
//| Configuration Structures                                         |
//+------------------------------------------------------------------+
struct StrategyConfig
  {
   ENUM_SIM_STRATEGY_MODE  strategyMode;
   ENUM_REVERSE_LOGIC_MODE reverseLogicMode;
   ENUM_TIMEFRAMES         signalTimeframe;
   ENUM_TIMEFRAMES         htfTimeframe;
   bool                    useHtfFilter;
   bool                    useClosedCandle;
   bool                    preventDuplicates;
   int                     confirmationBars;
   // Sample strategy parameters (REPLACE with final client rules)
   int                     sampleFastEmaPeriod;
   int                     sampleSlowEmaPeriod;
   int                     sampleRsiPeriod;
   double                  sampleRsiBuyMin;
   double                  sampleRsiSellMax;
   bool                    useRsiFilter;
   // Independent reverse overrides
   int                     reverseConfirmationBars;
   bool                    reverseUseIndependentSLTP;
   double                  reverseStopLossPoints;
   double                  reverseTakeProfitPoints;
   double                  reverseTrailingStopPoints;
   double                  reverseTrailingStepPoints;
  };

struct RiskConfig
  {
   ENUM_LOT_MODE lotMode;
   double        fixedLotSize;
   double        riskPercentPerTrade;
   double        stopLossPoints;
   double        takeProfitPoints;
   bool          useTrailingStop;
   double        trailingStopPoints;
   double        trailingStepPoints;
   bool          useBreakEven;
   double        breakEvenTriggerPoints;
   double        breakEvenOffsetPoints;
   int           maxOpenPositions;
   double        maxDailyLossAmount;
   double        maxDailyLossPercent;
   double        maxDrawdownPercent;
   bool          allowPartialClose;
  };

struct CostConfig
  {
   bool   useBrokerSpread;
   double fixedSpreadPoints;
   double commissionPerLotRoundTurn; // Account currency per 1.0 lot round-turn
   double slippagePoints;            // Adverse slippage in points per execution
   bool   simulateSwap;
   double customSwapLongPoints;      // Used if non-zero, else symbol spec
   double customSwapShortPoints;
  };

struct ApiConfig
  {
   bool   enableApiSync;
   string apiBaseUrl;
   string apiToken;                  // Loaded from input/env file; never hardcoded
   string userId;
   string sessionId;
   int    syncIntervalSeconds;
   int    requestTimeoutMs;
   int    maxRetryAttempts;
  };

struct SimConfig
  {
   double         initialBalance;
   string         accountCurrency;
   double         leverage;
   string         symbol;
   bool           autoExportCsvOnClose;
   string         storageFolder;
   bool           enableDashboard;
   bool           enableAlerts;
   bool           enableSoundAlerts;
   StrategyConfig strategy;
   RiskConfig     risk;
   CostConfig     costs;
   ApiConfig      api;
  };

//+------------------------------------------------------------------+
//| Helper Conversions                                               |
//+------------------------------------------------------------------+
string StrategyModeToString(const ENUM_SIM_STRATEGY_MODE mode)
  {
   switch(mode)
     {
      case SIM_MODE_NORMAL:  return "NORMAL";
      case SIM_MODE_REVERSE: return "REVERSE";
      case SIM_MODE_BOTH:    return "BOTH";
      default:               return "UNKNOWN";
     }
  }

string ReverseLogicModeToString(const ENUM_REVERSE_LOGIC_MODE mode)
  {
   switch(mode)
     {
      case REVERSE_DIRECT:   return "DIRECT_REVERSE";
      case REVERSE_STRATEGY: return "STRATEGY_REVERSE";
      default:               return "UNKNOWN";
     }
  }

string SignalDirectionToString(const ENUM_SIGNAL_DIRECTION dir)
  {
   switch(dir)
     {
      case SIGNAL_BUY:  return "BUY";
      case SIGNAL_SELL: return "SELL";
      default:          return "NONE";
     }
  }

string StrategyTagToString(const ENUM_STRATEGY_TAG tag)
  {
   return (tag == STRATEGY_REVERSE) ? "REVERSE" : "NORMAL";
  }

//+------------------------------------------------------------------+
//| CConfigurationManager                                            |
//+------------------------------------------------------------------+
class CConfigurationManager
  {
private:
   SimConfig m_config;
   string    m_lastError;

   string TrimSpaces(string value)
     {
      StringTrimLeft(value);
      StringTrimRight(value);
      return value;
     }

public:
                     CConfigurationManager() { SetDefaults(); }
                    ~CConfigurationManager() {}

   void SetDefaults()
     {
      m_config.initialBalance       = 10000.0;
      m_config.accountCurrency      = "USD";
      m_config.leverage             = 100.0;
      m_config.symbol               = _Symbol;
      m_config.autoExportCsvOnClose = false;
      m_config.storageFolder        = "MT5RevSim";
      m_config.enableDashboard      = true;
      m_config.enableAlerts         = true;
      m_config.enableSoundAlerts    = false;

      // Strategy defaults (sample strategy clearly labeled)
      m_config.strategy.strategyMode             = SIM_MODE_BOTH;
      m_config.strategy.reverseLogicMode         = REVERSE_DIRECT;
      m_config.strategy.signalTimeframe          = PERIOD_M15;
      m_config.strategy.htfTimeframe             = PERIOD_H1;
      m_config.strategy.useHtfFilter             = true;
      m_config.strategy.useClosedCandle          = true;
      m_config.strategy.preventDuplicates        = true;
      m_config.strategy.confirmationBars         = 1;
      m_config.strategy.sampleFastEmaPeriod      = 9;
      m_config.strategy.sampleSlowEmaPeriod      = 21;
      m_config.strategy.sampleRsiPeriod          = 14;
      m_config.strategy.sampleRsiBuyMin          = 50.0;
      m_config.strategy.sampleRsiSellMax         = 50.0;
      m_config.strategy.useRsiFilter             = true;
      m_config.strategy.reverseConfirmationBars  = 1;
      m_config.strategy.reverseUseIndependentSLTP = false;
      m_config.strategy.reverseStopLossPoints    = 300.0;
      m_config.strategy.reverseTakeProfitPoints  = 600.0;
      m_config.strategy.reverseTrailingStopPoints = 0.0;
      m_config.strategy.reverseTrailingStepPoints = 50.0;

      // Risk defaults
      m_config.risk.lotMode                = LOT_RISK_PERCENT;
      m_config.risk.fixedLotSize           = 0.10;
      m_config.risk.riskPercentPerTrade    = 1.0;
      m_config.risk.stopLossPoints         = 300.0;
      m_config.risk.takeProfitPoints       = 600.0;
      m_config.risk.useTrailingStop        = false;
      m_config.risk.trailingStopPoints     = 200.0;
      m_config.risk.trailingStepPoints     = 50.0;
      m_config.risk.useBreakEven           = false;
      m_config.risk.breakEvenTriggerPoints = 200.0;
      m_config.risk.breakEvenOffsetPoints  = 20.0;
      m_config.risk.maxOpenPositions       = 3;
      m_config.risk.maxDailyLossAmount     = 0.0;
      m_config.risk.maxDailyLossPercent    = 5.0;
      m_config.risk.maxDrawdownPercent     = 20.0;
      m_config.risk.allowPartialClose      = true;

      // Cost defaults
      m_config.costs.useBrokerSpread          = true;
      m_config.costs.fixedSpreadPoints        = 15.0;
      m_config.costs.commissionPerLotRoundTurn = 7.0;
      m_config.costs.slippagePoints           = 5.0;
      m_config.costs.simulateSwap             = true;
      m_config.costs.customSwapLongPoints     = 0.0;
      m_config.costs.customSwapShortPoints    = 0.0;

      // API defaults (no secrets hardcoded)
      m_config.api.enableApiSync       = false;
      m_config.api.apiBaseUrl          = "";
      m_config.api.apiToken            = "";
      m_config.api.userId              = "";
      m_config.api.sessionId           = "";
      m_config.api.syncIntervalSeconds = 10;
      m_config.api.requestTimeoutMs    = 5000;
      m_config.api.maxRetryAttempts    = 3;
      m_lastError                      = "";
     }

   void SetConfig(const SimConfig &cfg) { m_config = cfg; }
   SimConfig GetConfig() const          { return m_config; }
   string    GetLastError() const       { return m_lastError; }

   bool Validate()
     {
      m_lastError = "";
      if(m_config.initialBalance <= 0.0)
        {
         m_lastError = "Initial virtual balance must be greater than zero.";
         return false;
        }
      if(m_config.leverage <= 0.0)
        {
         m_lastError = "Leverage must be greater than zero.";
         return false;
        }
      if(m_config.risk.lotMode == LOT_FIXED && m_config.risk.fixedLotSize <= 0.0)
        {
         m_lastError = "Fixed lot size must be greater than zero.";
         return false;
        }
      if(m_config.risk.lotMode == LOT_RISK_PERCENT &&
         (m_config.risk.riskPercentPerTrade <= 0.0 || m_config.risk.riskPercentPerTrade > 100.0))
        {
         m_lastError = "Risk percent per trade must be in (0, 100].";
         return false;
        }
      if(m_config.risk.maxOpenPositions < 1)
        {
         m_lastError = "Max open positions must be at least 1.";
         return false;
        }
      if(m_config.strategy.sampleFastEmaPeriod < 1 ||
         m_config.strategy.sampleSlowEmaPeriod <= m_config.strategy.sampleFastEmaPeriod)
        {
         m_lastError = "Sample EMA periods invalid (slow must be greater than fast).";
         return false;
        }
      if(m_config.costs.fixedSpreadPoints < 0.0 || m_config.costs.commissionPerLotRoundTurn < 0.0 ||
         m_config.costs.slippagePoints < 0.0)
        {
         m_lastError = "Trading cost parameters cannot be negative.";
         return false;
        }
      return true;
     }

   bool SaveToFile(const string fileName)
     {
      string path = m_config.storageFolder + "\\" + fileName;
      int handle = FileOpen(path, FILE_WRITE | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
        {
         m_lastError = "Failed to open config file for writing: " + path;
         return false;
        }
      FileWriteString(handle, "initialBalance=" + DoubleToString(m_config.initialBalance, 2) + "\n");
      FileWriteString(handle, "accountCurrency=" + m_config.accountCurrency + "\n");
      FileWriteString(handle, "leverage=" + DoubleToString(m_config.leverage, 1) + "\n");
      FileWriteString(handle, "strategyMode=" + IntegerToString((int)m_config.strategy.strategyMode) + "\n");
      FileWriteString(handle, "reverseLogicMode=" + IntegerToString((int)m_config.strategy.reverseLogicMode) + "\n");
      FileWriteString(handle, "signalTimeframe=" + IntegerToString((int)m_config.strategy.signalTimeframe) + "\n");
      FileWriteString(handle, "htfTimeframe=" + IntegerToString((int)m_config.strategy.htfTimeframe) + "\n");
      FileWriteString(handle, "useHtfFilter=" + (m_config.strategy.useHtfFilter ? "1" : "0") + "\n");
      FileWriteString(handle, "useClosedCandle=" + (m_config.strategy.useClosedCandle ? "1" : "0") + "\n");
      FileWriteString(handle, "lotMode=" + IntegerToString((int)m_config.risk.lotMode) + "\n");
      FileWriteString(handle, "fixedLotSize=" + DoubleToString(m_config.risk.fixedLotSize, 2) + "\n");
      FileWriteString(handle, "riskPercentPerTrade=" + DoubleToString(m_config.risk.riskPercentPerTrade, 2) + "\n");
      FileWriteString(handle, "stopLossPoints=" + DoubleToString(m_config.risk.stopLossPoints, 1) + "\n");
      FileWriteString(handle, "takeProfitPoints=" + DoubleToString(m_config.risk.takeProfitPoints, 1) + "\n");
      FileWriteString(handle, "useTrailingStop=" + (m_config.risk.useTrailingStop ? "1" : "0") + "\n");
      FileWriteString(handle, "trailingStopPoints=" + DoubleToString(m_config.risk.trailingStopPoints, 1) + "\n");
      FileWriteString(handle, "maxOpenPositions=" + IntegerToString(m_config.risk.maxOpenPositions) + "\n");
      FileWriteString(handle, "maxDailyLossPercent=" + DoubleToString(m_config.risk.maxDailyLossPercent, 2) + "\n");
      FileWriteString(handle, "maxDrawdownPercent=" + DoubleToString(m_config.risk.maxDrawdownPercent, 2) + "\n");
      FileWriteString(handle, "useBrokerSpread=" + (m_config.costs.useBrokerSpread ? "1" : "0") + "\n");
      FileWriteString(handle, "fixedSpreadPoints=" + DoubleToString(m_config.costs.fixedSpreadPoints, 1) + "\n");
      FileWriteString(handle, "commissionPerLotRoundTurn=" + DoubleToString(m_config.costs.commissionPerLotRoundTurn, 2) + "\n");
      FileWriteString(handle, "slippagePoints=" + DoubleToString(m_config.costs.slippagePoints, 1) + "\n");
      FileWriteString(handle, "simulateSwap=" + (m_config.costs.simulateSwap ? "1" : "0") + "\n");
      FileClose(handle);
      return true;
     }

   bool LoadFromFile(const string fileName)
     {
      string path = m_config.storageFolder + "\\" + fileName;
      if(!FileIsExist(path))
        {
         m_lastError = "Config file not found: " + path;
         return false;
        }
      int handle = FileOpen(path, FILE_READ | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
        {
         m_lastError = "Failed to open config file for reading: " + path;
         return false;
        }
      while(!FileIsEnding(handle))
        {
         string line = TrimSpaces(FileReadString(handle));
         if(line == "" || StringGetCharacter(line, 0) == '#')
            continue;
         int sep = StringFind(line, "=");
         if(sep <= 0)
            continue;
         string key = TrimSpaces(StringSubstr(line, 0, sep));
         string val = TrimSpaces(StringSubstr(line, sep + 1));

         if(key == "initialBalance")            m_config.initialBalance = StringToDouble(val);
         else if(key == "accountCurrency")      m_config.accountCurrency = val;
         else if(key == "leverage")             m_config.leverage = StringToDouble(val);
         else if(key == "strategyMode")         m_config.strategy.strategyMode = (ENUM_SIM_STRATEGY_MODE)StringToInteger(val);
         else if(key == "reverseLogicMode")     m_config.strategy.reverseLogicMode = (ENUM_REVERSE_LOGIC_MODE)StringToInteger(val);
         else if(key == "signalTimeframe")      m_config.strategy.signalTimeframe = (ENUM_TIMEFRAMES)StringToInteger(val);
         else if(key == "htfTimeframe")         m_config.strategy.htfTimeframe = (ENUM_TIMEFRAMES)StringToInteger(val);
         else if(key == "useHtfFilter")         m_config.strategy.useHtfFilter = (val == "1");
         else if(key == "useClosedCandle")      m_config.strategy.useClosedCandle = (val == "1");
         else if(key == "lotMode")              m_config.risk.lotMode = (ENUM_LOT_MODE)StringToInteger(val);
         else if(key == "fixedLotSize")         m_config.risk.fixedLotSize = StringToDouble(val);
         else if(key == "riskPercentPerTrade")  m_config.risk.riskPercentPerTrade = StringToDouble(val);
         else if(key == "stopLossPoints")       m_config.risk.stopLossPoints = StringToDouble(val);
         else if(key == "takeProfitPoints")     m_config.risk.takeProfitPoints = StringToDouble(val);
         else if(key == "useTrailingStop")      m_config.risk.useTrailingStop = (val == "1");
         else if(key == "trailingStopPoints")   m_config.risk.trailingStopPoints = StringToDouble(val);
         else if(key == "maxOpenPositions")     m_config.risk.maxOpenPositions = (int)StringToInteger(val);
         else if(key == "maxDailyLossPercent")  m_config.risk.maxDailyLossPercent = StringToDouble(val);
         else if(key == "maxDrawdownPercent")   m_config.risk.maxDrawdownPercent = StringToDouble(val);
         else if(key == "useBrokerSpread")      m_config.costs.useBrokerSpread = (val == "1");
         else if(key == "fixedSpreadPoints")    m_config.costs.fixedSpreadPoints = StringToDouble(val);
         else if(key == "commissionPerLotRoundTurn") m_config.costs.commissionPerLotRoundTurn = StringToDouble(val);
         else if(key == "slippagePoints")       m_config.costs.slippagePoints = StringToDouble(val);
         else if(key == "simulateSwap")         m_config.costs.simulateSwap = (val == "1");
        }
      FileClose(handle);
      return Validate();
     }
  };

#endif
//+------------------------------------------------------------------+
