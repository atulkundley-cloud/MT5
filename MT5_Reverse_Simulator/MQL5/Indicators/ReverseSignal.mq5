//+------------------------------------------------------------------+
//|                                                ReverseSignal.mq5 |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
//| Supports Mode A: DIRECT REVERSE (BUY<->SELL)                     |
//| Supports Mode B: STRATEGY REVERSE (opposite entry conditions)    |
//| NO network calls inside indicator calculation logic.             |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property version   "1.00"
#property strict
#property indicator_chart_window
#property indicator_buffers 4
#property indicator_plots   2

//--- Plot Reverse Buy Marker (distinct diamond/circle style from Normal)
#property indicator_label1  "Reverse BUY"
#property indicator_type1   DRAW_ARROW
#property indicator_color1  clrDodgerBlue
#property indicator_width1  2

//--- Plot Reverse Sell Marker
#property indicator_label2  "Reverse SELL"
#property indicator_type2   DRAW_ARROW
#property indicator_color2  clrDarkOrange
#property indicator_width2  2

enum ENUM_IND_REV_MODE
  {
   IND_REV_DIRECT   = 0, // Mode A: Direct Reverse (Flip Normal Signal)
   IND_REV_STRATEGY = 1  // Mode B: Strategy Reverse (Opposite Conditions)
  };

enum ENUM_IND_DISPLAY_MODE
  {
   IND_SHOW_REVERSE = 0, // Reverse Signals Only
   IND_SHOW_BOTH    = 1  // Both Info Logged (Reverse Markers Shown)
  };

//--- Inputs
input group "=== Reverse Indicator Mode ==="
input ENUM_IND_REV_MODE     InpReverseMode      = IND_REV_DIRECT;  // Reverse Logic Mode
input ENUM_IND_DISPLAY_MODE InpDisplayMode      = IND_SHOW_REVERSE;// Display Mode
input ENUM_TIMEFRAMES       InpSignalTimeframe  = PERIOD_CURRENT;  // Signal Timeframe
input ENUM_TIMEFRAMES       InpHtfTimeframe     = PERIOD_H1;       // HTF Confirmation Timeframe
input bool                  InpUseHtfFilter     = true;            // Enable HTF Filter
input bool                  InpUseClosedCandle  = true;            // Closed-Candle Confirmation

input group "=== [SAMPLE STRATEGY] Parameters ==="
input int    InpFastEmaPeriod  = 9;     // [SAMPLE] Fast EMA Period
input int    InpSlowEmaPeriod  = 21;    // [SAMPLE] Slow EMA Period
input bool   InpUseRsiFilter   = true;  // [SAMPLE] Enable RSI Filter
input int    InpRsiPeriod      = 14;    // [SAMPLE] RSI Period
input double InpRsiBuyMin      = 50.0;  // [SAMPLE] RSI Min threshold
input double InpRsiSellMax     = 50.0;  // [SAMPLE] RSI Max threshold

input group "=== Independent Visualization ==="
input int    InpArrowOffsetPts = 140;   // Marker Offset (Points, separate from Normal)
input bool   InpShowSLTP       = true;  // Draw Independent Reverse SL/TP
input double InpReverseSLPts   = 300.0; // Reverse SL Distance (Points)
input double InpReverseTPPts   = 600.0; // Reverse TP Distance (Points)
input bool   InpEnableAlerts   = true;  // Enable Alerts

//--- Buffers
double RevBuyBuffer[];
double RevSellBuffer[];
double RevDirBuffer[];
double RevEntryBuffer[];

//--- Handles
int      g_fastHandle    = INVALID_HANDLE;
int      g_slowHandle    = INVALID_HANDLE;
int      g_rsiHandle     = INVALID_HANDLE;
int      g_htfFastHandle = INVALID_HANDLE;
int      g_htfSlowHandle = INVALID_HANDLE;
datetime g_lastAlertBar  = 0;
string   g_objPrefix     = "RevSig_";

int OnInit()
  {
   SetIndexBuffer(0, RevBuyBuffer, INDICATOR_DATA);
   SetIndexBuffer(1, RevSellBuffer, INDICATOR_DATA);
   SetIndexBuffer(2, RevDirBuffer, INDICATOR_CALCULATIONS);
   SetIndexBuffer(3, RevEntryBuffer, INDICATOR_CALCULATIONS);

   PlotIndexSetInteger(0, PLOT_ARROW, 117); // Diamond marker (distinct from Normal arrows)
   PlotIndexSetInteger(1, PLOT_ARROW, 117);
   PlotIndexSetDouble(0, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetDouble(1, PLOT_EMPTY_VALUE, EMPTY_VALUE);

   ArraySetAsSeries(RevBuyBuffer, true);
   ArraySetAsSeries(RevSellBuffer, true);
   ArraySetAsSeries(RevDirBuffer, true);
   ArraySetAsSeries(RevEntryBuffer, true);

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

   string modeTxt = (InpReverseMode == IND_REV_DIRECT) ? "DIRECT" : "STRATEGY";
   IndicatorSetString(INDICATOR_SHORTNAME, "ReverseSignal [" + modeTxt + " - SAMPLE]");
   return INIT_SUCCEEDED;
  }

void OnDeinit(const int reason)
  {
   if(g_fastHandle != INVALID_HANDLE)    IndicatorRelease(g_fastHandle);
   if(g_slowHandle != INVALID_HANDLE)    IndicatorRelease(g_slowHandle);
   if(g_rsiHandle != INVALID_HANDLE)     IndicatorRelease(g_rsiHandle);
   if(g_htfFastHandle != INVALID_HANDLE) IndicatorRelease(g_htfFastHandle);
   if(g_htfSlowHandle != INVALID_HANDLE) IndicatorRelease(g_htfSlowHandle);
   ObjectsDeleteAll(0, g_objPrefix);
  }

void DrawReverseSLTP(const datetime sigTime, const double entry, const int dir)
  {
   if(!InpShowSLTP || entry <= 0.0)
      return;
   ObjectsDeleteAll(0, g_objPrefix);
   double sl = (dir > 0) ? (entry - InpReverseSLPts * _Point) : (entry + InpReverseSLPts * _Point);
   double tp = (dir > 0) ? (entry + InpReverseTPPts * _Point) : (entry - InpReverseTPPts * _Point);
   datetime endTime = sigTime + PeriodSeconds(_Period) * 20;

   string nSL = g_objPrefix + "SL";
   string nTP = g_objPrefix + "TP";
   ObjectCreate(0, nSL, OBJ_TREND, 0, sigTime, sl, endTime, sl);
   ObjectSetInteger(0, nSL, OBJPROP_COLOR, clrDarkOrange);
   ObjectSetInteger(0, nSL, OBJPROP_STYLE, STYLE_DASHDOT);
   ObjectSetInteger(0, nSL, OBJPROP_RAY_RIGHT, false);

   ObjectCreate(0, nTP, OBJ_TREND, 0, sigTime, tp, endTime, tp);
   ObjectSetInteger(0, nTP, OBJPROP_COLOR, clrDodgerBlue);
   ObjectSetInteger(0, nTP, OBJPROP_STYLE, STYLE_DASHDOT);
   ObjectSetInteger(0, nTP, OBJPROP_RAY_RIGHT, false);
  }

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
      RevBuyBuffer[i]   = EMPTY_VALUE;
      RevSellBuffer[i]  = EMPTY_VALUE;
      RevDirBuffer[i]   = 0.0;
      RevEntryBuffer[i] = 0.0;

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
         if(htfShift < 1) htfShift = 1;
         double hF[], hS[];
         if(CopyBuffer(g_htfFastHandle, 0, htfShift, 1, hF) == 1 &&
            CopyBuffer(g_htfSlowHandle, 0, htfShift, 1, hS) == 1)
            htfBias = (hF[0] > hS[0]) ? 1 : ((hF[0] < hS[0]) ? -1 : 0);
        }

      int revDir = 0;
      if(InpReverseMode == IND_REV_DIRECT)
        {
         // Mode A: Invert Normal signal directly
         bool normalBuy  = bullCross && (!InpUseRsiFilter || rsiVal >= InpRsiBuyMin)  && (!InpUseHtfFilter || htfBias >= 0);
         bool normalSell = bearCross && (!InpUseRsiFilter || rsiVal <= InpRsiSellMax) && (!InpUseHtfFilter || htfBias <= 0);
         if(normalBuy)       revDir = -1; // Normal BUY -> Reverse SELL
         else if(normalSell) revDir =  1; // Normal SELL -> Reverse BUY
        }
      else
        {
         // Mode B: Strategy Reverse (independent opposite HTF/entry condition logic)
         if(bearCross && (!InpUseRsiFilter || rsiVal <= InpRsiSellMax) && (!InpUseHtfFilter || htfBias >= 0))
            revDir = 1;
         else if(bullCross && (!InpUseRsiFilter || rsiVal >= InpRsiBuyMin) && (!InpUseHtfFilter || htfBias <= 0))
            revDir = -1;
        }

      double offset = InpArrowOffsetPts * _Point;
      if(revDir == 1)
        {
         RevBuyBuffer[i]   = low[i] - offset;
         RevDirBuffer[i]   = 1.0;
         RevEntryBuffer[i] = close[i];
         if(i == startBar && time[i] != g_lastAlertBar)
           {
            g_lastAlertBar = time[i];
            DrawReverseSLTP(time[i], close[i], 1);
            if(InpEnableAlerts)
               Alert("ReverseSignal BUY ", _Symbol, " @ ", DoubleToString(close[i], _Digits));
           }
        }
      else if(revDir == -1)
        {
         RevSellBuffer[i]  = high[i] + offset;
         RevDirBuffer[i]   = -1.0;
         RevEntryBuffer[i] = close[i];
         if(i == startBar && time[i] != g_lastAlertBar)
           {
            g_lastAlertBar = time[i];
            DrawReverseSLTP(time[i], close[i], -1);
            if(InpEnableAlerts)
               Alert("ReverseSignal SELL ", _Symbol, " @ ", DoubleToString(close[i], _Digits));
           }
        }
     }

   return rates_total;
  }
//+------------------------------------------------------------------+
