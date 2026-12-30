//+------------------------------------------------------------------+
//|                                                 NormalSignal.mq5 |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
//| IMPORTANT: NO network calls inside indicator calculation logic.  |
//| Uses closed-candle confirmation by default to prevent repainting.|
//| Strategy logic is a SAMPLE TEST STRATEGY until client rules arrive.|
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property version   "1.00"
#property strict
#property indicator_chart_window
#property indicator_buffers 4
#property indicator_plots   2

//--- Plot Buy Arrow
#property indicator_label1  "Normal BUY"
#property indicator_type1   DRAW_ARROW
#property indicator_color1  clrForestGreen
#property indicator_width1  2

//--- Plot Sell Arrow
#property indicator_label2  "Normal SELL"
#property indicator_type2   DRAW_ARROW
#property indicator_color2  clrCrimson
#property indicator_width2  2

//--- Input Parameters
input group "=== [SAMPLE STRATEGY] Signal Settings ==="
input ENUM_TIMEFRAMES InpSignalTimeframe  = PERIOD_CURRENT; // Signal Timeframe (CURRENT, M5, M15, H1)
input ENUM_TIMEFRAMES InpHtfTimeframe     = PERIOD_H1;      // HTF Confirmation Timeframe
input bool            InpUseHtfFilter     = true;           // Enable Multi-Timeframe Filter
input bool            InpUseClosedCandle  = true;           // Closed-Candle Confirmation (No Repaint)
input int             InpFastEmaPeriod    = 9;              // [SAMPLE] Fast EMA Period
input int             InpSlowEmaPeriod    = 21;             // [SAMPLE] Slow EMA Period
input bool            InpUseRsiFilter     = true;           // [SAMPLE] Enable RSI Filter
input int             InpRsiPeriod        = 14;             // [SAMPLE] RSI Period
input double          InpRsiBuyMin        = 50.0;           // [SAMPLE] RSI Min for BUY
input double          InpRsiSellMax       = 50.0;           // [SAMPLE] RSI Max for SELL

input group "=== Visualization & SL/TP ==="
input bool            InpShowSLTP         = true;           // Draw Optional SL/TP Markers
input double          InpSLPoints         = 300.0;          // SL Distance (Points)
input double          InpTPPoints         = 600.0;          // TP Distance (Points)
input int             InpArrowOffsetPts   = 80;             // Arrow Vertical Offset (Points)
input bool            InpEnableAlerts     = true;           // Enable Pop-up Alerts
input bool            InpEnablePushAlert  = false;          // Enable Push Notifications

//--- Indicator Buffers
double BuyArrowBuffer[];
double SellArrowBuffer[];
double SignalDirBuffer[];   // 1 = BUY, -1 = SELL, 0 = NONE (for EA/iCustom reading)
double EntryPriceBuffer[];  // Entry price at signal close

//--- Handles & State
int      g_fastHandle    = INVALID_HANDLE;
int      g_slowHandle    = INVALID_HANDLE;
int      g_rsiHandle     = INVALID_HANDLE;
int      g_htfFastHandle = INVALID_HANDLE;
int      g_htfSlowHandle = INVALID_HANDLE;
datetime g_lastAlertBar  = 0;
string   g_objPrefix     = "NormSig_";

//+------------------------------------------------------------------+
//| Custom indicator initialization function                         |
//+------------------------------------------------------------------+
int OnInit()
  {
   SetIndexBuffer(0, BuyArrowBuffer, INDICATOR_DATA);
   SetIndexBuffer(1, SellArrowBuffer, INDICATOR_DATA);
   SetIndexBuffer(2, SignalDirBuffer, INDICATOR_CALCULATIONS);
   SetIndexBuffer(3, EntryPriceBuffer, INDICATOR_CALCULATIONS);

   PlotIndexSetInteger(0, PLOT_ARROW, 233); // Up arrow
   PlotIndexSetInteger(1, PLOT_ARROW, 234); // Down arrow
   PlotIndexSetDouble(0, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetDouble(1, PLOT_EMPTY_VALUE, EMPTY_VALUE);

   ArraySetAsSeries(BuyArrowBuffer, true);
   ArraySetAsSeries(SellArrowBuffer, true);
   ArraySetAsSeries(SignalDirBuffer, true);
   ArraySetAsSeries(EntryPriceBuffer, true);

   ENUM_TIMEFRAMES tf = (InpSignalTimeframe == PERIOD_CURRENT) ? _Period : InpSignalTimeframe;
   g_fastHandle = iMA(_Symbol, tf, InpFastEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_slowHandle = iMA(_Symbol, tf, InpSlowEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
   if(g_fastHandle == INVALID_HANDLE || g_slowHandle == INVALID_HANDLE)
      return INIT_FAILED;

   if(InpUseRsiFilter)
     {
      g_rsiHandle = iRSI(_Symbol, tf, InpRsiPeriod, PRICE_CLOSE);
      if(g_rsiHandle == INVALID_HANDLE)
         return INIT_FAILED;
     }

   if(InpUseHtfFilter)
     {
      g_htfFastHandle = iMA(_Symbol, InpHtfTimeframe, InpFastEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
      g_htfSlowHandle = iMA(_Symbol, InpHtfTimeframe, InpSlowEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
      if(g_htfFastHandle == INVALID_HANDLE || g_htfSlowHandle == INVALID_HANDLE)
         return INIT_FAILED;
     }

   IndicatorSetString(INDICATOR_SHORTNAME, "NormalSignal [SAMPLE EMA " +
                      IntegerToString(InpFastEmaPeriod) + "/" + IntegerToString(InpSlowEmaPeriod) + "]");
   return INIT_SUCCEEDED;
  }

//+------------------------------------------------------------------+
//| Deinitialization                                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   if(g_fastHandle != INVALID_HANDLE)    IndicatorRelease(g_fastHandle);
   if(g_slowHandle != INVALID_HANDLE)    IndicatorRelease(g_slowHandle);
   if(g_rsiHandle != INVALID_HANDLE)     IndicatorRelease(g_rsiHandle);
   if(g_htfFastHandle != INVALID_HANDLE) IndicatorRelease(g_htfFastHandle);
   if(g_htfSlowHandle != INVALID_HANDLE) IndicatorRelease(g_htfSlowHandle);
   ObjectsDeleteAll(0, g_objPrefix);
  }

//+------------------------------------------------------------------+
//| Draw SL/TP horizontal marker lines for latest signal             |
//+------------------------------------------------------------------+
void DrawSLTPLines(const datetime sigTime, const double entry, const int dir)
  {
   if(!InpShowSLTP || entry <= 0.0)
      return;
   ObjectsDeleteAll(0, g_objPrefix);
   double sl = (dir > 0) ? (entry - InpSLPoints * _Point) : (entry + InpSLPoints * _Point);
   double tp = (dir > 0) ? (entry + InpTPPoints * _Point) : (entry - InpTPPoints * _Point);
   datetime endTime = sigTime + PeriodSeconds(_Period) * 20;

   string nEntry = g_objPrefix + "Entry";
   string nSL    = g_objPrefix + "SL";
   string nTP    = g_objPrefix + "TP";

   ObjectCreate(0, nEntry, OBJ_TREND, 0, sigTime, entry, endTime, entry);
   ObjectSetInteger(0, nEntry, OBJPROP_COLOR, clrNavy);
   ObjectSetInteger(0, nEntry, OBJPROP_STYLE, STYLE_DOT);
   ObjectSetInteger(0, nEntry, OBJPROP_RAY_RIGHT, false);

   ObjectCreate(0, nSL, OBJ_TREND, 0, sigTime, sl, endTime, sl);
   ObjectSetInteger(0, nSL, OBJPROP_COLOR, clrCrimson);
   ObjectSetInteger(0, nSL, OBJPROP_STYLE, STYLE_DASH);
   ObjectSetInteger(0, nSL, OBJPROP_RAY_RIGHT, false);

   ObjectCreate(0, nTP, OBJ_TREND, 0, sigTime, tp, endTime, tp);
   ObjectSetInteger(0, nTP, OBJPROP_COLOR, clrForestGreen);
   ObjectSetInteger(0, nTP, OBJPROP_STYLE, STYLE_DASH);
   ObjectSetInteger(0, nTP, OBJPROP_RAY_RIGHT, false);
  }

//+------------------------------------------------------------------+
//| Main calculation loop                                            |
//+------------------------------------------------------------------+
int OnCalculate(const int rates_total,
                const int prev_calculated,
                const datetime &time[],
                const double &open[],
                const double &high[],
                const double &low[],
                const double &close[],
                const long &tick_volume[],
                const long &volume[],
                const int &spread[])
  {
   if(rates_total < InpSlowEmaPeriod + 5)
      return 0;

   ArraySetAsSeries(time, true);
   ArraySetAsSeries(high, true);
   ArraySetAsSeries(low, true);
   ArraySetAsSeries(close, true);

   int startBar = InpUseClosedCandle ? 1 : 0;
   int limit = (prev_calculated == 0) ? (rates_total - InpSlowEmaPeriod - 3) : (rates_total - prev_calculated + 2);
   limit = MathMin(limit, rates_total - InpSlowEmaPeriod - 3);
   if(limit < startBar)
      limit = startBar;

   ENUM_TIMEFRAMES tf = (InpSignalTimeframe == PERIOD_CURRENT) ? _Period : InpSignalTimeframe;
   double fastBuf[], slowBuf[], rsiBuf[];
   ArraySetAsSeries(fastBuf, true);
   ArraySetAsSeries(slowBuf, true);
   ArraySetAsSeries(rsiBuf, true);

   int copyCount = MathMin(rates_total, limit + 5);
   if(CopyBuffer(g_fastHandle, 0, 0, copyCount, fastBuf) <= 0 ||
      CopyBuffer(g_slowHandle, 0, 0, copyCount, slowBuf) <= 0)
      return prev_calculated;
   if(InpUseRsiFilter && CopyBuffer(g_rsiHandle, 0, 0, copyCount, rsiBuf) <= 0)
      return prev_calculated;

   for(int i = limit; i >= startBar; i--)
     {
      BuyArrowBuffer[i]   = EMPTY_VALUE;
      SellArrowBuffer[i]  = EMPTY_VALUE;
      SignalDirBuffer[i]  = 0.0;
      EntryPriceBuffer[i] = 0.0;

      if(i + 1 >= ArraySize(fastBuf) || i + 1 >= ArraySize(slowBuf))
         continue;

      bool bullCross = (fastBuf[i + 1] <= slowBuf[i + 1] && fastBuf[i] > slowBuf[i]);
      bool bearCross = (fastBuf[i + 1] >= slowBuf[i + 1] && fastBuf[i] < slowBuf[i]);
      if(!bullCross && !bearCross)
         continue;

      double rsiVal = (InpUseRsiFilter && i < ArraySize(rsiBuf)) ? rsiBuf[i] : 50.0;

      int htfBias = 0;
      if(InpUseHtfFilter)
        {
         int htfShift = iBarShift(_Symbol, InpHtfTimeframe, time[i], false);
         if(htfShift < 1) htfShift = 1; // Non-repainting closed HTF bar
         double hF[], hS[];
         if(CopyBuffer(g_htfFastHandle, 0, htfShift, 1, hF) == 1 &&
            CopyBuffer(g_htfSlowHandle, 0, htfShift, 1, hS) == 1)
           {
            htfBias = (hF[0] > hS[0]) ? 1 : ((hF[0] < hS[0]) ? -1 : 0);
           }
        }

      double offset = InpArrowOffsetPts * _Point;
      if(bullCross && (!InpUseRsiFilter || rsiVal >= InpRsiBuyMin) && (!InpUseHtfFilter || htfBias >= 0))
        {
         BuyArrowBuffer[i]   = low[i] - offset;
         SignalDirBuffer[i]  = 1.0;
         EntryPriceBuffer[i] = close[i];
         if(i == startBar && time[i] != g_lastAlertBar)
           {
            g_lastAlertBar = time[i];
            DrawSLTPLines(time[i], close[i], 1);
            if(InpEnableAlerts)
               Alert("NormalSignal [SAMPLE] BUY ", _Symbol, " ", EnumToString(tf), " @ ", DoubleToString(close[i], _Digits));
            if(InpEnablePushAlert)
               SendNotification("NormalSignal BUY " + _Symbol + " @ " + DoubleToString(close[i], _Digits));
           }
        }
      else if(bearCross && (!InpUseRsiFilter || rsiVal <= InpRsiSellMax) && (!InpUseHtfFilter || htfBias <= 0))
        {
         SellArrowBuffer[i]  = high[i] + offset;
         SignalDirBuffer[i]  = -1.0;
         EntryPriceBuffer[i] = close[i];
         if(i == startBar && time[i] != g_lastAlertBar)
           {
            g_lastAlertBar = time[i];
            DrawSLTPLines(time[i], close[i], -1);
            if(InpEnableAlerts)
               Alert("NormalSignal [SAMPLE] SELL ", _Symbol, " ", EnumToString(tf), " @ ", DoubleToString(close[i], _Digits));
            if(InpEnablePushAlert)
               SendNotification("NormalSignal SELL " + _Symbol + " @ " + DoubleToString(close[i], _Digits));
           }
        }
     }

   return rates_total;
  }
//+------------------------------------------------------------------+
