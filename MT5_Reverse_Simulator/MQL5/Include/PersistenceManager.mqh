//+------------------------------------------------------------------+
//|                                           PersistenceManager.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __PERSISTENCE_MANAGER_MQH__
#define __PERSISTENCE_MANAGER_MQH__

#include "VirtualTrading.mqh"

//+------------------------------------------------------------------+
//| CPersistenceManager                                              |
//| Local offline persistence for account state, outbound sync queue,|
//| and error logs. Ensures EA works seamlessly without internet.    |
//+------------------------------------------------------------------+
class CPersistenceManager
  {
private:
   string m_folder;
   string m_stateFile;
   string m_queueFile;
   string m_logFile;
   string m_lastError;

   string ExtractValue(const string line) const
     {
      int sep = StringFind(line, "=");
      if(sep < 0)
         return "";
      string val = StringSubstr(line, sep + 1);
      StringTrimLeft(val);
      StringTrimRight(val);
      return val;
     }

public:
                     CPersistenceManager()
                       {
                        m_folder    = "MT5RevSim";
                        m_stateFile = m_folder + "\\session_state.dat";
                        m_queueFile = m_folder + "\\sync_queue.jsonl";
                        m_logFile   = m_folder + "\\simulator.log";
                        m_lastError = "";
                       }
                    ~CPersistenceManager() {}

   void Init(const string folderName)
     {
      m_folder    = (folderName == "") ? "MT5RevSim" : folderName;
      m_stateFile = m_folder + "\\session_state.dat";
      m_queueFile = m_folder + "\\sync_queue.jsonl";
      m_logFile   = m_folder + "\\simulator.log";
      FolderCreate(m_folder);
     }

   string GetFolder() const    { return m_folder; }
   string GetLastError() const { return m_lastError; }

   void WriteLog(const string level, const string message)
     {
      int handle = FileOpen(m_logFile, FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
         return;
      FileSeek(handle, 0, SEEK_END);
      string line = TimeToString(TimeCurrent(), TIME_DATE | TIME_SECONDS) + " [" + level + "] " + message + "\n";
      FileWriteString(handle, line);
      FileClose(handle);
     }

   bool SaveSessionState(const string sessionId,
                         const CVirtualAccount &normalAcct,
                         const CVirtualAccount &reverseAcct)
     {
      VirtualAccountSummary ns = normalAcct.GetSummary();
      VirtualAccountSummary rs = reverseAcct.GetSummary();

      int handle = FileOpen(m_stateFile, FILE_WRITE | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
        {
         m_lastError = "Cannot open state file for writing: " + m_stateFile;
         return false;
        }
      FileWriteString(handle, "sessionId=" + sessionId + "\n");
      FileWriteString(handle, "savedAt=" + IntegerToString((long)TimeCurrent()) + "\n");
      // Normal account scalars
      FileWriteString(handle, "N_balance=" + DoubleToString(ns.balance, 2) + "\n");
      FileWriteString(handle, "N_realizedPL=" + DoubleToString(ns.realizedPL, 2) + "\n");
      FileWriteString(handle, "N_peakEquity=" + DoubleToString(ns.peakEquity, 2) + "\n");
      FileWriteString(handle, "N_maxDrawdown=" + DoubleToString(ns.maxDrawdown, 2) + "\n");
      FileWriteString(handle, "N_maxDrawdownPct=" + DoubleToString(ns.maxDrawdownPct, 4) + "\n");
      FileWriteString(handle, "N_totalCommission=" + DoubleToString(ns.totalCommission, 2) + "\n");
      FileWriteString(handle, "N_totalSwap=" + DoubleToString(ns.totalSwap, 2) + "\n");
      FileWriteString(handle, "N_totalSlippage=" + DoubleToString(ns.totalSlippageCost, 2) + "\n");
      FileWriteString(handle, "N_closedCount=" + IntegerToString(ns.closedTradesCount) + "\n");
      // Reverse account scalars
      FileWriteString(handle, "R_balance=" + DoubleToString(rs.balance, 2) + "\n");
      FileWriteString(handle, "R_realizedPL=" + DoubleToString(rs.realizedPL, 2) + "\n");
      FileWriteString(handle, "R_peakEquity=" + DoubleToString(rs.peakEquity, 2) + "\n");
      FileWriteString(handle, "R_maxDrawdown=" + DoubleToString(rs.maxDrawdown, 2) + "\n");
      FileWriteString(handle, "R_maxDrawdownPct=" + DoubleToString(rs.maxDrawdownPct, 4) + "\n");
      FileWriteString(handle, "R_totalCommission=" + DoubleToString(rs.totalCommission, 2) + "\n");
      FileWriteString(handle, "R_totalSwap=" + DoubleToString(rs.totalSwap, 2) + "\n");
      FileWriteString(handle, "R_totalSlippage=" + DoubleToString(rs.totalSlippageCost, 2) + "\n");
      FileWriteString(handle, "R_closedCount=" + IntegerToString(rs.closedTradesCount) + "\n");
      FileClose(handle);
      return true;
     }

   bool LoadSessionState(const string expectedSessionId,
                         CVirtualAccount &normalAcct,
                         CVirtualAccount &reverseAcct)
     {
      if(!FileIsExist(m_stateFile))
         return false;
      int handle = FileOpen(m_stateFile, FILE_READ | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
         return false;

      string fileSession = "";
      double nb = 0, nr = 0, np = 0, nd = 0, ndp = 0, nc = 0, nsw = 0, nsl = 0;
      double rb = 0, rr = 0, rp = 0, rd = 0, rdp = 0, rc = 0, rsw = 0, rsl = 0;
      int nCnt = 0, rCnt = 0;

      while(!FileIsEnding(handle))
        {
         string line = FileReadString(handle);
         if(StringFind(line, "sessionId=") == 0)         fileSession = ExtractValue(line);
         else if(StringFind(line, "N_balance=") == 0)    nb = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "N_realizedPL=") == 0) nr = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "N_peakEquity=") == 0) np = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "N_maxDrawdown=") == 0) nd = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "N_maxDrawdownPct=") == 0) ndp = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "N_totalCommission=") == 0) nc = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "N_totalSwap=") == 0)  nsw = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "N_totalSlippage=") == 0) nsl = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "N_closedCount=") == 0) nCnt = (int)StringToInteger(ExtractValue(line));
         else if(StringFind(line, "R_balance=") == 0)    rb = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "R_realizedPL=") == 0) rr = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "R_peakEquity=") == 0) rp = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "R_maxDrawdown=") == 0) rd = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "R_maxDrawdownPct=") == 0) rdp = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "R_totalCommission=") == 0) rc = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "R_totalSwap=") == 0)  rsw = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "R_totalSlippage=") == 0) rsl = StringToDouble(ExtractValue(line));
         else if(StringFind(line, "R_closedCount=") == 0) rCnt = (int)StringToInteger(ExtractValue(line));
        }
      FileClose(handle);

      if(expectedSessionId != "" && fileSession != "" && fileSession != expectedSessionId)
         return false;

      if(nb > 0.0)
         normalAcct.RestoreStateScalars(nb, nr, np, nd, ndp, nc, nsw, nsl, (ulong)(100001 + nCnt));
      if(rb > 0.0)
         reverseAcct.RestoreStateScalars(rb, rr, rp, rd, rdp, rc, rsw, rsl, (ulong)(200001 + rCnt));

      WriteLog("INFO", "Recovered session state from disk: " + fileSession);
      return true;
     }

   // Append an outbound JSON payload to the offline sync queue
   bool EnqueueSyncPayload(const string endpoint, const string jsonBody)
     {
      int handle = FileOpen(m_queueFile, FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
        {
         m_lastError = "Failed to open sync queue for append.";
         return false;
        }
      FileSeek(handle, 0, SEEK_END);
      FileWriteString(handle, endpoint + "|" + jsonBody + "\n");
      FileClose(handle);
      return true;
     }

   int GetPendingQueueCount() const
     {
      if(!FileIsExist(m_queueFile))
         return 0;
      int handle = FileOpen(m_queueFile, FILE_READ | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
         return 0;
      int count = 0;
      while(!FileIsEnding(handle))
        {
         string line = FileReadString(handle);
         if(StringLen(line) > 3)
            count++;
        }
      FileClose(handle);
      return count;
     }

   // Load queued items into parallel arrays
   int LoadQueueItems(string &endpoints[], string &payloads[], const int maxItems = 25)
     {
      ArrayResize(endpoints, 0);
      ArrayResize(payloads, 0);
      if(!FileIsExist(m_queueFile))
         return 0;
      int handle = FileOpen(m_queueFile, FILE_READ | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
         return 0;

      int count = 0;
      while(!FileIsEnding(handle) && count < maxItems)
        {
         string line = FileReadString(handle);
         int sep = StringFind(line, "|");
         if(sep <= 0)
            continue;
         ArrayResize(endpoints, count + 1);
         ArrayResize(payloads, count + 1);
         endpoints[count] = StringSubstr(line, 0, sep);
         payloads[count]  = StringSubstr(line, sep + 1);
         count++;
        }
      FileClose(handle);
      return count;
     }

   // Rewrite queue keeping only lines from startIndex onward
   void TrimQueueProcessed(const int processedCount)
     {
      if(!FileIsExist(m_queueFile) || processedCount <= 0)
         return;
      string remaining[];
      int total = 0;
      int handle = FileOpen(m_queueFile, FILE_READ | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
         return;
      int idx = 0;
      while(!FileIsEnding(handle))
        {
         string line = FileReadString(handle);
         if(StringLen(line) <= 3)
            continue;
         if(idx >= processedCount)
           {
            ArrayResize(remaining, total + 1);
            remaining[total++] = line;
           }
         idx++;
        }
      FileClose(handle);

      if(total == 0)
        {
         FileDelete(m_queueFile);
         return;
        }
      handle = FileOpen(m_queueFile, FILE_WRITE | FILE_TXT | FILE_ANSI);
      if(handle == INVALID_HANDLE)
         return;
      for(int i = 0; i < total; i++)
         FileWriteString(handle, remaining[i] + "\n");
      FileClose(handle);
     }
  };

#endif
//+------------------------------------------------------------------+
