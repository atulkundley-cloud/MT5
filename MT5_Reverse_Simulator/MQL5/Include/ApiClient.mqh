//+------------------------------------------------------------------+
//|                                                    ApiClient.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
//| NOTE: Called ONLY from Expert Advisor (never from Indicators).   |
//| Automatically disabled in Strategy Tester and falls back to      |
//| offline local queue when connectivity is unavailable.            |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __API_CLIENT_MQH__
#define __API_CLIENT_MQH__

#include "ConfigurationManager.mqh"
#include "PersistenceManager.mqh"
#include "SignalEngine.mqh"
#include "PerformanceEngine.mqh"

enum ENUM_CONNECTION_STATUS
  {
   CONN_OFFLINE      = 0,
   CONN_CONNECTING   = 1,
   CONN_CONNECTED    = 2,
   CONN_SYNCING      = 3,
   CONN_ERROR        = 4
  };

//+------------------------------------------------------------------+
//| CApiClient                                                       |
//+------------------------------------------------------------------+
class CApiClient
  {
private:
   ApiConfig              m_cfg;
   ENUM_CONNECTION_STATUS m_status;
   datetime               m_lastSyncTime;
   int                    m_consecutiveFailures;
   string                 m_lastError;

   string JsonEscape(const string text) const
     {
      string out = text;
      StringReplace(out, "\\", "\\\\");
      StringReplace(out, "\"", "\\\"");
      StringReplace(out, "\n", " ");
      StringReplace(out, "\r", " ");
      return out;
     }

   bool SendPost(const string endpoint, const string jsonBody, string &responseOut)
     {
      responseOut = "";
      if(!m_cfg.enableApiSync || m_cfg.apiBaseUrl == "")
         return false;

      // Never perform network requests inside Strategy Tester
      if((bool)MQLInfoInteger(MQL_TESTER))
        {
         m_status = CONN_OFFLINE;
         return false;
        }

      string url = m_cfg.apiBaseUrl + endpoint;
      string headers = "Content-Type: application/json\r\n";
      if(m_cfg.apiToken != "")
         headers += "Authorization: Bearer " + m_cfg.apiToken + "\r\n";

      char postData[];
      char result[];
      string resultHeaders = "";
      int len = StringToCharArray(jsonBody, postData, 0, WHOLE_ARRAY, CP_UTF8);
      if(len > 0)
         ArrayResize(postData, len - 1); // Strip trailing null byte

      ResetLastError();
      int code = WebRequest("POST", url, headers, m_cfg.requestTimeoutMs, postData, result, resultHeaders);
      if(code >= 200 && code < 300)
        {
         responseOut           = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
         m_status              = CONN_CONNECTED;
         m_lastSyncTime        = TimeCurrent();
         m_consecutiveFailures = 0;
         m_lastError           = "";
         return true;
        }

      m_consecutiveFailures++;
      m_status = CONN_ERROR;
      m_lastError = "HTTP " + IntegerToString(code) + " (MT5 err=" + IntegerToString(::GetLastError()) + ")";
      return false;
     }

public:
                     CApiClient()
                       {
                        ZeroMemory(m_cfg);
                        m_status              = CONN_OFFLINE;
                        m_lastSyncTime        = 0;
                        m_consecutiveFailures = 0;
                        m_lastError           = "";
                       }
                    ~CApiClient() {}

   void Init(const ApiConfig &cfg)
     {
      m_cfg    = cfg;
      m_status = (cfg.enableApiSync && cfg.apiBaseUrl != "" && !(bool)MQLInfoInteger(MQL_TESTER))
                 ? CONN_CONNECTING : CONN_OFFLINE;
     }

   ENUM_CONNECTION_STATUS GetStatus() const      { return m_status; }
   datetime               GetLastSyncTime() const{ return m_lastSyncTime; }
   string                 GetLastError() const   { return m_lastError; }

   string GetStatusText() const
     {
      switch(m_status)
        {
         case CONN_CONNECTED:  return "CONNECTED";
         case CONN_SYNCING:    return "SYNCING";
         case CONN_CONNECTING: return "CONNECTING";
         case CONN_ERROR:      return "DISCONNECTED";
         default:              return "OFFLINE";
        }
     }

   bool SendOrQueue(const string endpoint, const string jsonBody, CPersistenceManager &persistence)
     {
      if(!m_cfg.enableApiSync || (bool)MQLInfoInteger(MQL_TESTER))
         return false;

      string resp = "";
      if(SendPost(endpoint, jsonBody, resp))
         return true;

      persistence.EnqueueSyncPayload(endpoint, jsonBody);
      persistence.WriteLog("WARN", "Queued offline payload for " + endpoint + ": " + m_lastError);
      return false;
     }

   void FlushOfflineQueue(CPersistenceManager &persistence)
     {
      if(!m_cfg.enableApiSync || (bool)MQLInfoInteger(MQL_TESTER))
         return;
      if(persistence.GetPendingQueueCount() == 0)
         return;

      m_status = CONN_SYNCING;
      string endpoints[];
      string payloads[];
      int count = persistence.LoadQueueItems(endpoints, payloads, 20);
      int sent = 0;
      for(int i = 0; i < count; i++)
        {
         string resp = "";
         if(SendPost(endpoints[i], payloads[i], resp))
            sent++;
         else
            break; // Preserve FIFO ordering on failure
        }
      if(sent > 0)
        {
         persistence.TrimQueueProcessed(sent);
         persistence.WriteLog("INFO", "Synced " + IntegerToString(sent) + " queued offline events.");
        }
     }

   bool SendSessionHeartbeat(const string symbol,
                             const ENUM_SIM_STRATEGY_MODE mode,
                             const PerformanceMetrics &normalMetrics,
                             const PerformanceMetrics &reverseMetrics,
                             CPersistenceManager &persistence)
     {
      string json = StringFormat(
         "{\"sessionId\":\"%s\",\"userId\":\"%s\",\"symbol\":\"%s\",\"strategyMode\":\"%s\","
         "\"timestamp\":\"%s\",\"status\":\"connected\","
         "\"normal\":{\"balance\":%.2f,\"equity\":%.2f,\"netProfit\":%.2f,\"totalTrades\":%d,\"winRate\":%.2f,\"profitFactor\":%.2f,\"maxDrawdownPct\":%.2f},"
         "\"reverse\":{\"balance\":%.2f,\"equity\":%.2f,\"netProfit\":%.2f,\"totalTrades\":%d,\"winRate\":%.2f,\"profitFactor\":%.2f,\"maxDrawdownPct\":%.2f}}",
         JsonEscape(m_cfg.sessionId),
         JsonEscape(m_cfg.userId),
         JsonEscape(symbol),
         StrategyModeToString(mode),
         TimeToString(TimeCurrent(), TIME_DATE | TIME_SECONDS),
         normalMetrics.endingBalance, normalMetrics.endingEquity, normalMetrics.netProfit,
         normalMetrics.totalTrades, normalMetrics.winRate, normalMetrics.profitFactor, normalMetrics.maxDrawdownPct,
         reverseMetrics.endingBalance, reverseMetrics.endingEquity, reverseMetrics.netProfit,
         reverseMetrics.totalTrades, reverseMetrics.winRate, reverseMetrics.profitFactor, reverseMetrics.maxDrawdownPct
      );
      return SendOrQueue("/api/mt5/sync", json, persistence);
     }

   bool SendSignalEvent(const StrategySignal &sig, CPersistenceManager &persistence)
     {
      string json = StringFormat(
         "{\"sessionId\":\"%s\",\"signalId\":\"%s\",\"strategy\":\"%s\",\"symbol\":\"%s\","
         "\"timeframe\":\"%d\",\"direction\":\"%s\",\"entryPrice\":%.5f,\"reason\":\"%s\","
         "\"isSample\":%s,\"timestamp\":\"%s\"}",
         JsonEscape(m_cfg.sessionId),
         JsonEscape(sig.signalId),
         StrategyTagToString(sig.strategyTag),
         JsonEscape(sig.symbol),
         (int)sig.timeframe,
         SignalDirectionToString(sig.direction),
         sig.entryPrice,
         JsonEscape(sig.reason),
         sig.isSampleStrategy ? "true" : "false",
         TimeToString(sig.timestamp, TIME_DATE | TIME_SECONDS)
      );
      return SendOrQueue("/api/mt5/signals", json, persistence);
     }

   bool SendTradeEvent(const VirtualTradeRecord &tr, CPersistenceManager &persistence)
     {
      string json = StringFormat(
         "{\"sessionId\":\"%s\",\"ticket\":%I64u,\"strategy\":\"%s\",\"signalId\":\"%s\","
         "\"symbol\":\"%s\",\"direction\":\"%s\",\"volume\":%.2f,\"openPrice\":%.5f,\"closePrice\":%.5f,"
         "\"sl\":%.5f,\"tp\":%.5f,\"grossPL\":%.2f,\"commission\":%.2f,\"swap\":%.2f,"
         "\"slippageCost\":%.2f,\"netPL\":%.2f,\"balanceAfter\":%.2f,\"closeReason\":\"%s\",\"runMode\":\"%s\"}",
         JsonEscape(m_cfg.sessionId),
         tr.ticket,
         StrategyTagToString(tr.strategyTag),
         JsonEscape(tr.signalId),
         JsonEscape(tr.symbol),
         SignalDirectionToString(tr.direction),
         tr.volume, tr.openPrice, tr.closePrice, tr.stopLoss, tr.takeProfit,
         tr.grossPL, tr.commission, tr.swap, tr.slippageCost, tr.netPL, tr.balanceAfter,
         JsonEscape(tr.closeReason),
         (tr.runMode == RUN_STRATEGY_TESTER ? "BACKTEST" : "FORWARD")
      );
      return SendOrQueue("/api/mt5/trades", json, persistence);
     }
  };

#endif
//+------------------------------------------------------------------+
