//+------------------------------------------------------------------+
//|                                               VirtualTrading.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
//| IMPORTANT: ZERO real broker execution calls (no OrderSend,       |
//| no CTrade.Buy/Sell). 100% virtual execution in memory + disk.    |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __VIRTUAL_TRADING_MQH__
#define __VIRTUAL_TRADING_MQH__

#include "ConfigurationManager.mqh"
#include "MarketDataManager.mqh"
#include "RiskManager.mqh"

//+------------------------------------------------------------------+
//| Virtual Order & Position Data Structures                         |
//+------------------------------------------------------------------+
enum ENUM_PENDING_TYPE
  {
   PENDING_BUY_LIMIT  = 0,
   PENDING_SELL_LIMIT = 1,
   PENDING_BUY_STOP   = 2,
   PENDING_SELL_STOP  = 3
  };

struct VirtualPosition
  {
   ulong                 ticket;
   ENUM_STRATEGY_TAG     strategyTag;
   string                signalId;
   string                symbol;
   ENUM_SIGNAL_DIRECTION direction;
   double                volume;
   double                openPrice;
   double                currentPrice;
   double                stopLoss;
   double                takeProfit;
   datetime              openTime;
   datetime              lastSwapDate;
   double                commissionPaid;
   double                swapAccumulated;
   double                slippageCost;
   double                usedMargin;
   double                floatingPL;
   string                comment;
   ENUM_RUN_MODE         runMode;
  };

struct VirtualPendingOrder
  {
   ulong                 ticket;
   ENUM_STRATEGY_TAG     strategyTag;
   string                signalId;
   string                symbol;
   ENUM_PENDING_TYPE     pendingType;
   double                volume;
   double                triggerPrice;
   double                stopLoss;
   double                takeProfit;
   datetime              createdTime;
   datetime              expirationTime;
   string                comment;
  };

struct VirtualTradeRecord
  {
   ulong                 ticket;
   ENUM_STRATEGY_TAG     strategyTag;
   string                signalId;
   string                symbol;
   ENUM_SIGNAL_DIRECTION direction;
   double                volume;
   double                openPrice;
   double                closePrice;
   double                stopLoss;
   double                takeProfit;
   datetime              openTime;
   datetime              closeTime;
   double                grossPL;
   double                commission;
   double                swap;
   double                slippageCost;
   double                netPL;
   double                balanceAfter;
   string                closeReason;
   ENUM_RUN_MODE         runMode;
  };

struct EquityPoint
  {
   datetime time;
   double   balance;
   double   equity;
   double   drawdownPct;
  };

struct VirtualAccountSummary
  {
   ENUM_STRATEGY_TAG strategyTag;
   double            initialBalance;
   double            balance;
   double            equity;
   double            usedMargin;
   double            freeMargin;
   double            marginLevel;
   double            floatingPL;
   double            realizedPL;
   double            totalCommission;
   double            totalSwap;
   double            totalSlippageCost;
   double            peakEquity;
   double            maxDrawdown;
   double            maxDrawdownPct;
   double            dailyStartBalance;
   bool              dailyLossLocked;
   bool              maxDDLocked;
   int               openPositionsCount;
   int               pendingOrdersCount;
   int               closedTradesCount;
  };

//+------------------------------------------------------------------+
//| CVirtualAccount: Completely independent virtual account          |
//+------------------------------------------------------------------+
class CVirtualAccount
  {
private:
   ENUM_STRATEGY_TAG    m_strategyTag;
   ENUM_RUN_MODE        m_runMode;
   double               m_initialBalance;
   double               m_balance;
   double               m_equity;
   double               m_usedMargin;
   double               m_freeMargin;
   double               m_floatingPL;
   double               m_realizedPL;
   double               m_totalCommission;
   double               m_totalSwap;
   double               m_totalSlippageCost;
   double               m_leverage;
   double               m_peakEquity;
   double               m_maxDrawdown;
   double               m_maxDrawdownPct;
   double               m_dailyStartBalance;
   int                  m_lastDayOfYear;
   bool                 m_dailyLossLocked;
   bool                 m_maxDDLocked;
   ulong                m_nextTicket;
   string               m_lastError;

   VirtualPosition      m_positions[];
   VirtualPendingOrder  m_pendingOrders[];
   VirtualTradeRecord   m_history[];
   EquityPoint          m_equityCurve[];

   // Optional independent trailing stop override for Reverse strategy
   double               m_trailPointsOverride;
   double               m_trailStepOverride;

   void AppendEquityPoint(const datetime serverTime)
     {
      int n = ArraySize(m_equityCurve);
      double ddPct = (m_peakEquity > 0.0) ? ((m_peakEquity - m_equity) / m_peakEquity * 100.0) : 0.0;
      if(n > 0 && m_equityCurve[n - 1].time == serverTime)
        {
         m_equityCurve[n - 1].balance     = m_balance;
         m_equityCurve[n - 1].equity      = m_equity;
         m_equityCurve[n - 1].drawdownPct = ddPct;
         return;
        }
      // Cap curve size to avoid unbounded memory growth on long tests
      if(n >= 10000)
        {
         for(int i = 0; i < n - 1; i++)
            m_equityCurve[i] = m_equityCurve[i + 1];
         n--;
         ArrayResize(m_equityCurve, n);
        }
      ArrayResize(m_equityCurve, n + 1);
      m_equityCurve[n].time        = serverTime;
      m_equityCurve[n].balance     = m_balance;
      m_equityCurve[n].equity      = m_equity;
      m_equityCurve[n].drawdownPct = ddPct;
     }

   void RecalculateTotals()
     {
      m_floatingPL = 0.0;
      m_usedMargin = 0.0;
      int n = ArraySize(m_positions);
      for(int i = 0; i < n; i++)
        {
         m_floatingPL += m_positions[i].floatingPL + m_positions[i].swapAccumulated;
         m_usedMargin += m_positions[i].usedMargin;
        }
      m_equity     = m_balance + m_floatingPL;
      m_freeMargin = m_equity - m_usedMargin;

      if(m_equity > m_peakEquity)
         m_peakEquity = m_equity;

      double dd = m_peakEquity - m_equity;
      if(dd > m_maxDrawdown)
         m_maxDrawdown = dd;
      if(m_peakEquity > 0.0)
        {
         double ddPct = dd / m_peakEquity * 100.0;
         if(ddPct > m_maxDrawdownPct)
            m_maxDrawdownPct = ddPct;
        }
     }

   void CheckDayRollover(const datetime serverTime)
     {
      MqlDateTime dt;
      TimeToStruct(serverTime, dt);
      if(m_lastDayOfYear == -1)
        {
         m_lastDayOfYear     = dt.day_of_year;
         m_dailyStartBalance = m_balance;
         return;
        }
      if(dt.day_of_year != m_lastDayOfYear)
        {
         m_lastDayOfYear     = dt.day_of_year;
         m_dailyStartBalance = m_balance;
         m_dailyLossLocked   = false;
        }
     }

   void ApplyDailySwap(const CMarketDataManager &market, const CostConfig &costs, const datetime serverTime)
     {
      if(!costs.simulateSwap)
         return;
      MqlDateTime dt;
      TimeToStruct(serverTime, dt);
      datetime dayKey = serverTime - (serverTime % 86400);
      SymbolSpec spec = market.GetSpec();
      double pointValPerLot = market.GetPointValuePerLot();

      int n = ArraySize(m_positions);
      for(int i = 0; i < n; i++)
        {
         datetime posDay = m_positions[i].lastSwapDate - (m_positions[i].lastSwapDate % 86400);
         if(dayKey <= posDay)
            continue;
         // 3x swap on Wednesday rollover
         double mult = (dt.day_of_week == 4) ? 3.0 : 1.0; // Applied on entering Thursday
         double swapPts = 0.0;
         if(m_positions[i].direction == SIGNAL_BUY)
            swapPts = (MathAbs(costs.customSwapLongPoints) > 1e-9) ? costs.customSwapLongPoints : spec.swapLong;
         else
            swapPts = (MathAbs(costs.customSwapShortPoints) > 1e-9) ? costs.customSwapShortPoints : spec.swapShort;

         double swapCharge = swapPts * pointValPerLot * m_positions[i].volume * mult;
         m_positions[i].swapAccumulated += swapCharge;
         m_positions[i].lastSwapDate     = serverTime;
         m_totalSwap                    += swapCharge;
        }
     }

   int FindPositionIndex(const ulong ticket) const
     {
      int n = ArraySize(m_positions);
      for(int i = 0; i < n; i++)
         if(m_positions[i].ticket == ticket)
            return i;
      return -1;
     }

   void RemovePositionAt(const int idx)
     {
      int n = ArraySize(m_positions);
      if(idx < 0 || idx >= n)
         return;
      for(int i = idx; i < n - 1; i++)
         m_positions[i] = m_positions[i + 1];
      ArrayResize(m_positions, n - 1);
     }

   void RemovePendingAt(const int idx)
     {
      int n = ArraySize(m_pendingOrders);
      if(idx < 0 || idx >= n)
         return;
      for(int i = idx; i < n - 1; i++)
         m_pendingOrders[i] = m_pendingOrders[i + 1];
      ArrayResize(m_pendingOrders, n - 1);
     }

public:
                     CVirtualAccount()
                       {
                        m_strategyTag         = STRATEGY_NORMAL;
                        m_runMode             = RUN_FORWARD_SIM;
                        m_trailPointsOverride = 0.0;
                        m_trailStepOverride   = 0.0;
                        Reset(10000.0, 100.0, STRATEGY_NORMAL, RUN_FORWARD_SIM);
                       }
                    ~CVirtualAccount() {}

   void SetTrailingOverrides(const double trailPoints, const double stepPoints)
     {
      m_trailPointsOverride = MathMax(0.0, trailPoints);
      m_trailStepOverride   = MathMax(0.0, stepPoints);
     }

   void Reset(const double initialBalance,
              const double leverage,
              const ENUM_STRATEGY_TAG tag,
              const ENUM_RUN_MODE runMode)
     {
      m_strategyTag       = tag;
      m_runMode           = runMode;
      m_initialBalance    = initialBalance;
      m_balance           = initialBalance;
      m_equity            = initialBalance;
      m_usedMargin        = 0.0;
      m_freeMargin        = initialBalance;
      m_floatingPL        = 0.0;
      m_realizedPL        = 0.0;
      m_totalCommission   = 0.0;
      m_totalSwap         = 0.0;
      m_totalSlippageCost = 0.0;
      m_leverage          = (leverage > 0.0) ? leverage : 100.0;
      m_peakEquity        = initialBalance;
      m_maxDrawdown       = 0.0;
      m_maxDrawdownPct    = 0.0;
      m_dailyStartBalance = initialBalance;
      m_lastDayOfYear     = -1;
      m_dailyLossLocked   = false;
      m_maxDDLocked       = false;
      m_nextTicket        = (tag == STRATEGY_NORMAL) ? 100001 : 200001;
      m_lastError         = "";

      ArrayResize(m_positions, 0);
      ArrayResize(m_pendingOrders, 0);
      ArrayResize(m_history, 0);
      ArrayResize(m_equityCurve, 0);

      AppendEquityPoint(TimeCurrent());
     }

   // Open a virtual market order (ZERO broker calls)
   bool OpenMarketOrder(const CMarketDataManager &market,
                        CRiskManager &risk,
                        const CostConfig &costs,
                        const ENUM_SIGNAL_DIRECTION dir,
                        const double volumeRequested,
                        const double slPointsOverride,
                        const double tpPointsOverride,
                        const string signalId,
                        const string comment,
                        ulong &outTicket)
     {
      outTicket = 0;
      if(dir != SIGNAL_BUY && dir != SIGNAL_SELL)
        {
         m_lastError = "Invalid order direction.";
         return false;
        }

      double vol = market.NormalizeVolume(volumeRequested);
      if(vol <= 0.0)
        {
         m_lastError = "Volume below minimum allowed lot size.";
         return false;
        }

      SymbolSpec spec = market.GetSpec();
      double bid = market.GetBid();
      double ask = market.GetEffectiveAsk(costs);
      double slippagePrice = costs.slippagePoints * spec.point;
      double slippageCost  = market.CalculateProfitCurrency(SIGNAL_BUY, vol, bid, bid + slippagePrice);

      // Adverse fill price for simulation realism
      double execPrice = (dir == SIGNAL_BUY) ?
                         market.NormalizePrice(ask + slippagePrice) :
                         market.NormalizePrice(bid - slippagePrice);

      double reqMargin = market.CalculateMarginRequired(vol, execPrice, m_leverage);
      if(!risk.CanOpenNewPosition(ArraySize(m_positions), m_equity, m_dailyStartBalance,
                                  m_peakEquity, m_freeMargin, reqMargin,
                                  m_dailyLossLocked, m_maxDDLocked))
        {
         m_lastError = risk.GetLastRejectReason();
         return false;
        }

      double sl = 0.0, tp = 0.0;
      risk.ComputeStops(market, dir, execPrice, slPointsOverride, tpPointsOverride, sl, tp);

      // Half round-turn commission charged on entry
      double entryCommission = (costs.commissionPerLotRoundTurn * 0.5) * vol;
      m_balance           -= entryCommission;
      m_totalCommission   += entryCommission;
      m_totalSlippageCost += slippageCost;

      int n = ArraySize(m_positions);
      ArrayResize(m_positions, n + 1);
      m_positions[n].ticket          = m_nextTicket++;
      m_positions[n].strategyTag     = m_strategyTag;
      m_positions[n].signalId        = signalId;
      m_positions[n].symbol          = market.GetSymbol();
      m_positions[n].direction       = dir;
      m_positions[n].volume          = vol;
      m_positions[n].openPrice       = execPrice;
      m_positions[n].currentPrice    = (dir == SIGNAL_BUY) ? bid : ask;
      m_positions[n].stopLoss        = sl;
      m_positions[n].takeProfit      = tp;
      m_positions[n].openTime        = market.GetServerTime();
      m_positions[n].lastSwapDate    = market.GetServerTime();
      m_positions[n].commissionPaid  = entryCommission;
      m_positions[n].swapAccumulated = 0.0;
      m_positions[n].slippageCost    = slippageCost;
      m_positions[n].usedMargin      = reqMargin;
      m_positions[n].floatingPL      = market.CalculateProfitCurrency(dir, vol, execPrice, m_positions[n].currentPrice);
      m_positions[n].comment         = comment;
      m_positions[n].runMode         = m_runMode;

      outTicket = m_positions[n].ticket;
      RecalculateTotals();
      AppendEquityPoint(market.GetServerTime());
      return true;
     }

   // Place a virtual pending order (Buy/Sell Limit or Stop)
   bool PlacePendingOrder(const CMarketDataManager &market,
                          const ENUM_PENDING_TYPE type,
                          const double volumeRequested,
                          const double triggerPrice,
                          const double slPrice,
                          const double tpPrice,
                          const datetime expiration,
                          const string signalId,
                          const string comment,
                          ulong &outTicket)
     {
      outTicket = 0;
      double vol = market.NormalizeVolume(volumeRequested);
      if(vol <= 0.0 || triggerPrice <= 0.0)
         return false;

      int n = ArraySize(m_pendingOrders);
      ArrayResize(m_pendingOrders, n + 1);
      m_pendingOrders[n].ticket         = m_nextTicket++;
      m_pendingOrders[n].strategyTag    = m_strategyTag;
      m_pendingOrders[n].signalId       = signalId;
      m_pendingOrders[n].symbol         = market.GetSymbol();
      m_pendingOrders[n].pendingType    = type;
      m_pendingOrders[n].volume         = vol;
      m_pendingOrders[n].triggerPrice   = market.NormalizePrice(triggerPrice);
      m_pendingOrders[n].stopLoss       = (slPrice > 0.0) ? market.NormalizePrice(slPrice) : 0.0;
      m_pendingOrders[n].takeProfit     = (tpPrice > 0.0) ? market.NormalizePrice(tpPrice) : 0.0;
      m_pendingOrders[n].createdTime    = market.GetServerTime();
      m_pendingOrders[n].expirationTime = expiration;
      m_pendingOrders[n].comment        = comment;
      outTicket = m_pendingOrders[n].ticket;
      return true;
     }

   // Close full position by ticket
   bool ClosePosition(const ulong ticket,
                      const CMarketDataManager &market,
                      const CostConfig &costs,
                      const string reason,
                      const double forcedClosePrice = 0.0)
     {
      int idx = FindPositionIndex(ticket);
      if(idx < 0)
         return false;
      return PartialClosePosition(ticket, m_positions[idx].volume, market, costs, reason, forcedClosePrice);
     }

   // Partial or full close of a virtual position
   bool PartialClosePosition(const ulong ticket,
                             const double closeVolRequested,
                             const CMarketDataManager &market,
                             const CostConfig &costs,
                             const string reason,
                             const double forcedClosePrice = 0.0)
     {
      int idx = FindPositionIndex(ticket);
      if(idx < 0)
         return false;

      VirtualPosition pos = m_positions[idx];
      double closeVol = MathMin(pos.volume, market.NormalizeVolume(closeVolRequested));
      if(closeVol <= 0.0)
         return false;

      SymbolSpec spec = market.GetSpec();
      double bid = market.GetBid();
      double ask = market.GetEffectiveAsk(costs);
      double slippagePrice = costs.slippagePoints * spec.point;
      double baseClose = (forcedClosePrice > 0.0) ? forcedClosePrice : ((pos.direction == SIGNAL_BUY) ? bid : ask);
      double execClose = (pos.direction == SIGNAL_BUY) ?
                         market.NormalizePrice(baseClose - slippagePrice) :
                         market.NormalizePrice(baseClose + slippagePrice);

      double closeRatio     = closeVol / pos.volume;
      double grossPL        = market.CalculateProfitCurrency(pos.direction, closeVol, pos.openPrice, execClose);
      double exitCommission = (costs.commissionPerLotRoundTurn * 0.5) * closeVol;
      double allocEntryComm = pos.commissionPaid * closeRatio;
      double allocSwap      = pos.swapAccumulated * closeRatio;
      double exitSlipCost   = market.CalculateProfitCurrency(SIGNAL_BUY, closeVol, bid, bid + slippagePrice);
      double allocEntrySlip = pos.slippageCost * closeRatio;

      // Note: entry commission already deducted from m_balance when opened
      m_balance           += grossPL + allocSwap - exitCommission;
      m_totalCommission   += exitCommission;
      m_totalSlippageCost += exitSlipCost;

      double totalNetPL = grossPL + allocSwap - (allocEntryComm + exitCommission);
      m_realizedPL += totalNetPL;

      int h = ArraySize(m_history);
      ArrayResize(m_history, h + 1);
      m_history[h].ticket       = pos.ticket;
      m_history[h].strategyTag  = pos.strategyTag;
      m_history[h].signalId     = pos.signalId;
      m_history[h].symbol       = pos.symbol;
      m_history[h].direction    = pos.direction;
      m_history[h].volume       = closeVol;
      m_history[h].openPrice    = pos.openPrice;
      m_history[h].closePrice   = execClose;
      m_history[h].stopLoss     = pos.stopLoss;
      m_history[h].takeProfit   = pos.takeProfit;
      m_history[h].openTime     = pos.openTime;
      m_history[h].closeTime    = market.GetServerTime();
      m_history[h].grossPL      = grossPL;
      m_history[h].commission   = allocEntryComm + exitCommission;
      m_history[h].swap         = allocSwap;
      m_history[h].slippageCost = allocEntrySlip + exitSlipCost;
      m_history[h].netPL        = totalNetPL;
      m_history[h].balanceAfter = m_balance;
      m_history[h].closeReason  = reason;
      m_history[h].runMode      = pos.runMode;

      if(closeVol >= pos.volume - spec.volumeStep * 0.1)
         RemovePositionAt(idx);
      else
        {
         m_positions[idx].volume          -= closeVol;
         m_positions[idx].commissionPaid  -= allocEntryComm;
         m_positions[idx].swapAccumulated -= allocSwap;
         m_positions[idx].slippageCost    -= allocEntrySlip;
         m_positions[idx].usedMargin      *= (1.0 - closeRatio);
        }

      RecalculateTotals();
      AppendEquityPoint(market.GetServerTime());
      return true;
     }

   int CloseAllPositions(const CMarketDataManager &market, const CostConfig &costs, const string reason)
     {
      int closed = 0;
      for(int i = ArraySize(m_positions) - 1; i >= 0; i--)
        {
         if(ClosePosition(m_positions[i].ticket, market, costs, reason))
            closed++;
        }
      return closed;
     }

   bool ModifyPosition(const ulong ticket, const double newSL, const double newTP, const CMarketDataManager &market)
     {
      int idx = FindPositionIndex(ticket);
      if(idx < 0)
         return false;
      m_positions[idx].stopLoss   = (newSL > 0.0) ? market.NormalizePrice(newSL) : 0.0;
      m_positions[idx].takeProfit = (newTP > 0.0) ? market.NormalizePrice(newTP) : 0.0;
      return true;
     }

   // Core tick processor: updates floating P/L, pending triggers, swap, BE, trailing, SL/TP
   void OnTickUpdate(const CMarketDataManager &market,
                     CRiskManager &risk,
                     const CostConfig &costs)
     {
      datetime now = market.GetServerTime();
      double bid   = market.GetBid();
      double ask   = market.GetEffectiveAsk(costs);

      CheckDayRollover(now);
      ApplyDailySwap(market, costs, now);

      // Process pending orders
      for(int p = ArraySize(m_pendingOrders) - 1; p >= 0; p--)
        {
         VirtualPendingOrder po = m_pendingOrders[p];
         if(po.expirationTime > 0 && now >= po.expirationTime)
           {
            RemovePendingAt(p);
            continue;
           }
         bool triggered = false;
         ENUM_SIGNAL_DIRECTION dir = SIGNAL_BUY;
         if(po.pendingType == PENDING_BUY_LIMIT && ask <= po.triggerPrice)  { triggered = true; dir = SIGNAL_BUY; }
         if(po.pendingType == PENDING_BUY_STOP  && ask >= po.triggerPrice)  { triggered = true; dir = SIGNAL_BUY; }
         if(po.pendingType == PENDING_SELL_LIMIT && bid >= po.triggerPrice) { triggered = true; dir = SIGNAL_SELL; }
         if(po.pendingType == PENDING_SELL_STOP  && bid <= po.triggerPrice) { triggered = true; dir = SIGNAL_SELL; }

         if(triggered)
           {
            SymbolSpec spec = market.GetSpec();
            double slPts = (po.stopLoss > 0.0) ? MathAbs(po.triggerPrice - po.stopLoss) / spec.point : -1.0;
            double tpPts = (po.takeProfit > 0.0) ? MathAbs(po.triggerPrice - po.takeProfit) / spec.point : -1.0;
            ulong ticket = 0;
            OpenMarketOrder(market, risk, costs, dir, po.volume, slPts, tpPts, po.signalId, "PENDING:" + po.comment, ticket);
            RemovePendingAt(p);
           }
        }

      // Process open positions backwards for safe removal
      for(int i = ArraySize(m_positions) - 1; i >= 0; i--)
        {
         double currPrice = (m_positions[i].direction == SIGNAL_BUY) ? bid : ask;
         m_positions[i].currentPrice = currPrice;
         m_positions[i].floatingPL   = market.CalculateProfitCurrency(m_positions[i].direction,
                                                                      m_positions[i].volume,
                                                                      m_positions[i].openPrice,
                                                                      currPrice);

         // Break-even check
         double beSL = 0.0;
         if(risk.EvaluateBreakEven(market, m_positions[i].direction, m_positions[i].openPrice,
                                   m_positions[i].stopLoss, bid, ask, beSL))
            m_positions[i].stopLoss = beSL;

         // Trailing stop check
         double trSL = 0.0;
         if(risk.EvaluateTrailingStop(market, m_positions[i].direction, m_positions[i].openPrice,
                                      m_positions[i].stopLoss, bid, ask,
                                      m_trailPointsOverride, m_trailStepOverride, trSL))
            m_positions[i].stopLoss = trSL;

         // SL / TP trigger evaluation
         bool hitSL = false, hitTP = false;
         if(m_positions[i].direction == SIGNAL_BUY)
           {
            if(m_positions[i].stopLoss > 0.0 && bid <= m_positions[i].stopLoss) hitSL = true;
            if(m_positions[i].takeProfit > 0.0 && bid >= m_positions[i].takeProfit) hitTP = true;
           }
         else
           {
            if(m_positions[i].stopLoss > 0.0 && ask >= m_positions[i].stopLoss) hitSL = true;
            if(m_positions[i].takeProfit > 0.0 && ask <= m_positions[i].takeProfit) hitTP = true;
           }

         if(hitSL)
            ClosePosition(m_positions[i].ticket, market, costs, "STOP_LOSS", m_positions[i].stopLoss);
         else if(hitTP)
            ClosePosition(m_positions[i].ticket, market, costs, "TAKE_PROFIT", m_positions[i].takeProfit);
        }

      RecalculateTotals();

      // Update protection locks
      if(!m_dailyLossLocked && risk.CheckDailyLossBreached(m_equity, m_dailyStartBalance))
         m_dailyLossLocked = true;
      if(!m_maxDDLocked && risk.CheckMaxDrawdownBreached(m_equity, m_peakEquity))
         m_maxDDLocked = true;
     }

   VirtualAccountSummary GetSummary() const
     {
      VirtualAccountSummary s;
      s.strategyTag        = m_strategyTag;
      s.initialBalance     = m_initialBalance;
      s.balance            = m_balance;
      s.equity             = m_equity;
      s.usedMargin         = m_usedMargin;
      s.freeMargin         = m_freeMargin;
      s.marginLevel        = (m_usedMargin > 0.0) ? (m_equity / m_usedMargin * 100.0) : 0.0;
      s.floatingPL         = m_floatingPL;
      s.realizedPL         = m_realizedPL;
      s.totalCommission    = m_totalCommission;
      s.totalSwap          = m_totalSwap;
      s.totalSlippageCost  = m_totalSlippageCost;
      s.peakEquity         = m_peakEquity;
      s.maxDrawdown        = m_maxDrawdown;
      s.maxDrawdownPct     = m_maxDrawdownPct;
      s.dailyStartBalance  = m_dailyStartBalance;
      s.dailyLossLocked    = m_dailyLossLocked;
      s.maxDDLocked        = m_maxDDLocked;
      s.openPositionsCount = ArraySize(m_positions);
      s.pendingOrdersCount = ArraySize(m_pendingOrders);
      s.closedTradesCount  = ArraySize(m_history);
      return s;
     }

   int GetOpenPositionsCount() const               { return ArraySize(m_positions); }
   VirtualPosition GetOpenPosition(const int idx) const { return m_positions[idx]; }
   int GetTradeHistoryCount() const                { return ArraySize(m_history); }
   VirtualTradeRecord GetTradeRecord(const int idx) const { return m_history[idx]; }
   int GetEquityCurveCount() const                 { return ArraySize(m_equityCurve); }
   EquityPoint GetEquityPoint(const int idx) const { return m_equityCurve[idx]; }
   string GetLastError() const                     { return m_lastError; }

   bool ExportTradesToCSV(const string relativePath) const
     {
      int handle = FileOpen(relativePath, FILE_WRITE | FILE_CSV | FILE_ANSI, ',');
      if(handle == INVALID_HANDLE)
         return false;

      FileWrite(handle, "ticket", "strategy", "signal_id", "symbol", "direction", "volume",
                "open_price", "close_price", "sl", "tp", "open_time", "close_time",
                "gross_pl", "commission", "swap", "slippage_cost", "net_pl",
                "balance_after", "close_reason", "run_mode");

      int n = ArraySize(m_history);
      for(int i = 0; i < n; i++)
        {
         VirtualTradeRecord tr = m_history[i];
         FileWrite(handle,
                   IntegerToString((long)tr.ticket),
                   StrategyTagToString(tr.strategyTag),
                   tr.signalId,
                   tr.symbol,
                   SignalDirectionToString(tr.direction),
                   DoubleToString(tr.volume, 2),
                   DoubleToString(tr.openPrice, 5),
                   DoubleToString(tr.closePrice, 5),
                   DoubleToString(tr.stopLoss, 5),
                   DoubleToString(tr.takeProfit, 5),
                   TimeToString(tr.openTime, TIME_DATE | TIME_SECONDS),
                   TimeToString(tr.closeTime, TIME_DATE | TIME_SECONDS),
                   DoubleToString(tr.grossPL, 2),
                   DoubleToString(tr.commission, 2),
                   DoubleToString(tr.swap, 2),
                   DoubleToString(tr.slippageCost, 2),
                   DoubleToString(tr.netPL, 2),
                   DoubleToString(tr.balanceAfter, 2),
                   tr.closeReason,
                   (tr.runMode == RUN_STRATEGY_TESTER ? "BACKTEST" : "FORWARD"));
        }
      FileClose(handle);
      return true;
     }

   // Restore summary scalars from persisted state (used on EA restart recovery)
   void RestoreStateScalars(const double balance,
                            const double realizedPL,
                            const double peakEquity,
                            const double maxDD,
                            const double maxDDPct,
                            const double totalComm,
                            const double totalSwap,
                            const double totalSlip,
                            const ulong nextTicket)
     {
      m_balance           = balance;
      m_realizedPL        = realizedPL;
      m_peakEquity        = peakEquity;
      m_maxDrawdown       = maxDD;
      m_maxDrawdownPct    = maxDDPct;
      m_totalCommission   = totalComm;
      m_totalSwap         = totalSwap;
      m_totalSlippageCost = totalSlip;
      if(nextTicket > m_nextTicket)
         m_nextTicket = nextTicket;
      RecalculateTotals();
     }
  };

#endif
//+------------------------------------------------------------------+
