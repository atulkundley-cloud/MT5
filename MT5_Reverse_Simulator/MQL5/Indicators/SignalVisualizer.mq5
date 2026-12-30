//+------------------------------------------------------------------+
//|                                             SignalVisualizer.mq5 |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
//| Combined chart visualizer for Normal + Reverse signals with      |
//| Normal / Reverse / Both display modes. No network calls.         |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property version   "1.00"
#property strict
#property indicator_chart_window
#property indicator_buffers 4
#property indicator_plots   4

#property indicator_label1  "Normal BUY"
#property indicator_type1   DRAW_ARROW
#property indicator_color1  clrForestGreen
#property indicator_width1  2

#property indicator_label2  "Normal SELL"
#property indicator_type2   DRAW_ARROW
#property indicator_color2  clrCrimson
#property indicator_width2  2

#property indicator_label3  "Reverse BUY"
#property indicator_type3   DRAW_ARROW
#property indicator_color3  clrDodgerBlue
#property indicator_width3  2

#property indicator_label4  "Reverse SELL"
#property indicator_type4   DRAW_ARROW
#property indicator_color4  clrDarkOrange
#property indicator_width4  2

enum ENUM_VIS_MODE
  {
   VIS_NORMAL  = 0,
   VIS_REVERSE = 1,
   VIS_BOTH    = 2
  };

input ENUM_VIS_MODE InpDisplayMode    = VIS_BOTH;
input int           InpFastEmaPeriod  = 9;
input int           InpSlowEmaPeriod  = 21;
input bool          InpClosedCandle   = true;
input int           InpNormalOffset   = 70;
input int           InpReverseOffset  = 150;

double NormBuyBuf[], NormSellBuf[], RevBuyBuf[], RevSellBuf[];
int    g_fastHandle = INVALID_HANDLE;
int    g_slowHandle = INVALID_HANDLE;

int OnInit()
  {
   SetIndexBuffer(0, NormBuyBuf,  INDICATOR_DATA);
   SetIndexBuffer(1, NormSellBuf, INDICATOR_DATA);
   SetIndexBuffer(2, RevBuyBuf,   INDICATOR_DATA);
   SetIndexBuffer(3, RevSellBuf,  INDICATOR_DATA);

   PlotIndexSetInteger(0, PLOT_ARROW, 233);
   PlotIndexSetInteger(1, PLOT_ARROW, 234);
   PlotIndexSetInteger(2, PLOT_ARROW, 117);
   PlotIndexSetInteger(3, PLOT_ARROW, 117);

   for(int i = 0; i < 4; i++)
      PlotIndexSetDouble(i, PLOT_EMPTY_VALUE, EMPTY_VALUE);

   ArraySetAsSeries(NormBuyBuf,  true);
   ArraySetAsSeries(NormSellBuf, true);
   ArraySetAsSeries(RevBuyBuf,   true);
   ArraySetAsSeries(RevSellBuf,  true);

   g_fastHandle = iMA(_Symbol, _Period, InpFastEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_slowHandle = iMA(_Symbol, _Period, InpSlowEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
   if(g_fastHandle == INVALID_HANDLE || g_slowHandle == INVALID_HANDLE)
      return INIT_FAILED;

   IndicatorSetString(INDICATOR_SHORTNAME, "SignalVisualizer [SAMPLE]");
   return INIT_SUCCEEDED;
  }

void OnDeinit(const int reason)
  {
   if(g_fastHandle != INVALID_HANDLE) IndicatorRelease(g_fastHandle);
   if(g_slowHandle != INVALID_HANDLE) IndicatorRelease(g_slowHandle);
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

   ArraySetAsSeries(high, true);
   ArraySetAsSeries(low, true);

   int startBar = InpClosedCandle ? 1 : 0;
   int limit = (prev_calculated == 0) ? (rates_total - InpSlowEmaPeriod - 3) : (rates_total - prev_calculated + 2);
   limit = MathMin(limit, rates_total - InpSlowEmaPeriod - 3);

   double fastBuf[], slowBuf[];
   ArraySetAsSeries(fastBuf, true);
   ArraySetAsSeries(slowBuf, true);
   int count = MathMin(rates_total, limit + 5);
   if(CopyBuffer(g_fastHandle, 0, 0, count, fastBuf) <= 0 ||
      CopyBuffer(g_slowHandle, 0, 0, count, slowBuf) <= 0)
      return prev_calculated;

   bool showN = (InpDisplayMode == VIS_NORMAL  || InpDisplayMode == VIS_BOTH);
   bool showR = (InpDisplayMode == VIS_REVERSE || InpDisplayMode == VIS_BOTH);

   for(int i = limit; i >= startBar; i--)
     {
      NormBuyBuf[i]  = EMPTY_VALUE;
      NormSellBuf[i] = EMPTY_VALUE;
      RevBuyBuf[i]   = EMPTY_VALUE;
      RevSellBuf[i]  = EMPTY_VALUE;

      if(i + 1 >= ArraySize(fastBuf) || i + 1 >= ArraySize(slowBuf))
         continue;

      bool bullCross = (fastBuf[i + 1] <= slowBuf[i + 1] && fastBuf[i] > slowBuf[i]);
      bool bearCross = (fastBuf[i + 1] >= slowBuf[i + 1] && fastBuf[i] < slowBuf[i]);

      if(bullCross)
        {
         if(showN) NormBuyBuf[i]  = low[i]  - InpNormalOffset * _Point;
         if(showR) RevSellBuf[i]  = high[i] + InpReverseOffset * _Point;
        }
      else if(bearCross)
        {
         if(showN) NormSellBuf[i] = high[i] + InpNormalOffset * _Point;
         if(showR) RevBuyBuf[i]   = low[i]  - InpReverseOffset * _Point;
        }
     }
   return rates_total;
  }
//+------------------------------------------------------------------+
