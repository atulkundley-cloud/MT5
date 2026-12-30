//+------------------------------------------------------------------+
//|                                           SimulatorDashboard.mqh |
//|                     MT5 Custom Trading Simulator with Reverse    |
//|                     Copyright 2026, Quantitative Trading Systems |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, Quantitative Trading Systems"
#property strict

#ifndef __SIMULATOR_DASHBOARD_MQH__
#define __SIMULATOR_DASHBOARD_MQH__

#include "ConfigurationManager.mqh"
#include "VirtualTrading.mqh"
#include "SignalEngine.mqh"

enum ENUM_DASHBOARD_ACTION
  {
   DASH_ACTION_NONE        = 0,
   DASH_ACTION_MODE_NORMAL = 1,
   DASH_ACTION_MODE_REVERSE= 2,
   DASH_ACTION_MODE_BOTH   = 3,
   DASH_ACTION_BUY         = 4,
   DASH_ACTION_SELL        = 5,
   DASH_ACTION_CLOSE_ALL   = 6,
   DASH_ACTION_PAUSE_TOGGLE= 7,
   DASH_ACTION_RESET       = 8
  };

//+------------------------------------------------------------------+
//| CSimulatorDashboard                                              |
//| Clean, fintech-styled compact MT5 chart panel (light surface,    |
//| dark navy typography, green/red P/L, subtle borders).            |
//+------------------------------------------------------------------+
class CSimulatorDashboard
  {
private:
   string m_prefix;
   int    m_x;
   int    m_y;
   int    m_width;
   int    m_height;
   bool   m_visible;

   // Palette
   color  m_bgColor;
   color  m_headerBg;
   color  m_borderColor;
   color  m_navyText;
   color  m_mutedText;
   color  m_posGreen;
   color  m_negRed;
   color  m_btnActive;

   void CreateRect(const string name, const int x, const int y, const int w, const int h,
                   const color bg, const color border)
     {
      string obj = m_prefix + name;
      if(ObjectFind(0, obj) < 0)
         ObjectCreate(0, obj, OBJ_RECTANGLE_LABEL, 0, 0, 0);
      ObjectSetInteger(0, obj, OBJPROP_XDISTANCE, x);
      ObjectSetInteger(0, obj, OBJPROP_YDISTANCE, y);
      ObjectSetInteger(0, obj, OBJPROP_XSIZE, w);
      ObjectSetInteger(0, obj, OBJPROP_YSIZE, h);
      ObjectSetInteger(0, obj, OBJPROP_BGCOLOR, bg);
      ObjectSetInteger(0, obj, OBJPROP_BORDER_TYPE, BORDER_FLAT);
      ObjectSetInteger(0, obj, OBJPROP_COLOR, border);
      ObjectSetInteger(0, obj, OBJPROP_CORNER, CORNER_LEFT_UPPER);
      ObjectSetInteger(0, obj, OBJPROP_SELECTABLE, false);
     }

   void CreateLabel(const string name, const int x, const int y, const string text,
                    const color clr, const int fontSize = 8, const string font = "Segoe UI")
     {
      string obj = m_prefix + name;
      if(ObjectFind(0, obj) < 0)
         ObjectCreate(0, obj, OBJ_LABEL, 0, 0, 0);
      ObjectSetInteger(0, obj, OBJPROP_XDISTANCE, x);
      ObjectSetInteger(0, obj, OBJPROP_YDISTANCE, y);
      ObjectSetString(0, obj, OBJPROP_TEXT, text);
      ObjectSetString(0, obj, OBJPROP_FONT, font);
      ObjectSetInteger(0, obj, OBJPROP_FONTSIZE, fontSize);
      ObjectSetInteger(0, obj, OBJPROP_COLOR, clr);
      ObjectSetInteger(0, obj, OBJPROP_CORNER, CORNER_LEFT_UPPER);
      ObjectSetInteger(0, obj, OBJPROP_SELECTABLE, false);
     }

   void CreateButton(const string name, const int x, const int y, const int w, const int h,
                     const string text, const color bg, const color fg, const int fontSize = 8)
     {
      string obj = m_prefix + name;
      if(ObjectFind(0, obj) < 0)
         ObjectCreate(0, obj, OBJ_BUTTON, 0, 0, 0);
      ObjectSetInteger(0, obj, OBJPROP_XDISTANCE, x);
      ObjectSetInteger(0, obj, OBJPROP_YDISTANCE, y);
      ObjectSetInteger(0, obj, OBJPROP_XSIZE, w);
      ObjectSetInteger(0, obj, OBJPROP_YSIZE, h);
      ObjectSetString(0, obj, OBJPROP_TEXT, text);
      ObjectSetString(0, obj, OBJPROP_FONT, "Segoe UI Semibold");
      ObjectSetInteger(0, obj, OBJPROP_FONTSIZE, fontSize);
      ObjectSetInteger(0, obj, OBJPROP_BGCOLOR, bg);
      ObjectSetInteger(0, obj, OBJPROP_COLOR, fg);
      ObjectSetInteger(0, obj, OBJPROP_BORDER_COLOR, m_borderColor);
      ObjectSetInteger(0, obj, OBJPROP_CORNER, CORNER_LEFT_UPPER);
      ObjectSetInteger(0, obj, OBJPROP_STATE, false);
     }

   void SetLabelText(const string name, const string text, const color clr)
     {
      string obj = m_prefix + name;
      ObjectSetString(0, obj, OBJPROP_TEXT, text);
      ObjectSetInteger(0, obj, OBJPROP_COLOR, clr);
     }

public:
                     CSimulatorDashboard()
                       {
                        m_prefix      = "MT5RevSim_UI_";
                        m_x           = 12;
                        m_y           = 20;
                        m_width       = 300;
                        m_height      = 432;
                        m_visible     = true;
                        m_bgColor     = C'248,250,252'; // Slate 50
                        m_headerBg    = C'15,23,42';    // Navy 900
                        m_borderColor = C'203,213,225'; // Slate 300
                        m_navyText    = C'15,23,42';
                        m_mutedText   = C'100,116,139';
                        m_posGreen    = C'22,163,74';
                        m_negRed      = C'220,38,38';
                        m_btnActive   = C'30,58,138';
                       }
                    ~CSimulatorDashboard() { Destroy(); }

   void Create()
     {
      if(!m_visible)
         return;

      int x = m_x, y = m_y, w = m_width;
      CreateRect("bg", x, y, w, m_height, m_bgColor, m_borderColor);
      CreateRect("hdr", x, y, w, 34, m_headerBg, m_headerBg);
      CreateLabel("title", x + 10, y + 9, "REVERSE SIMULATOR", clrWhite, 9, "Segoe UI Bold");
      CreateLabel("connBadge", x + 205, y + 10, "OFFLINE", C'148,163,184', 7, "Segoe UI Semibold");

      // Section A: Account Summary
      int sy = y + 42;
      CreateLabel("secA", x + 10, sy, "A. ACCOUNT SUMMARY", m_mutedText, 7, "Segoe UI Semibold");
      CreateLabel("hdrN", x + 115, sy, "NORMAL", m_navyText, 7, "Segoe UI Bold");
      CreateLabel("hdrR", x + 205, sy, "REVERSE", m_navyText, 7, "Segoe UI Bold");

      CreateLabel("lBal", x + 10, sy + 16, "Balance", m_mutedText, 8);
      CreateLabel("nBal", x + 115, sy + 16, "$0.00", m_navyText, 8);
      CreateLabel("rBal", x + 205, sy + 16, "$0.00", m_navyText, 8);

      CreateLabel("lEq", x + 10, sy + 32, "Equity", m_mutedText, 8);
      CreateLabel("nEq", x + 115, sy + 32, "$0.00", m_navyText, 8);
      CreateLabel("rEq", x + 205, sy + 32, "$0.00", m_navyText, 8);

      CreateLabel("lFpl", x + 10, sy + 48, "Floating P/L", m_mutedText, 8);
      CreateLabel("nFpl", x + 115, sy + 48, "$0.00", m_navyText, 8);
      CreateLabel("rFpl", x + 205, sy + 48, "$0.00", m_navyText, 8);

      CreateLabel("lRpl", x + 10, sy + 64, "Realized P/L", m_mutedText, 8);
      CreateLabel("nRpl", x + 115, sy + 64, "$0.00", m_navyText, 8);
      CreateLabel("rRpl", x + 205, sy + 64, "$0.00", m_navyText, 8);

      CreateLabel("lTrd", x + 10, sy + 80, "Trades / Open", m_mutedText, 8);
      CreateLabel("nTrd", x + 115, sy + 80, "0 / 0", m_navyText, 8);
      CreateLabel("rTrd", x + 205, sy + 80, "0 / 0", m_navyText, 8);

      // Section B: Strategy Selector
      int by = sy + 106;
      CreateLabel("secB", x + 10, by, "B. STRATEGY MODE", m_mutedText, 7, "Segoe UI Semibold");
      CreateButton("btnNormal",  x + 10,  by + 16, 88, 24, "NORMAL",  clrWhite, m_navyText);
      CreateButton("btnReverse", x + 106, by + 16, 88, 24, "REVERSE", clrWhite, m_navyText);
      CreateButton("btnBoth",    x + 202, by + 16, 88, 24, "BOTH",    m_btnActive, clrWhite);

      // Section C: Virtual Trade Controls
      int cy = by + 50;
      CreateLabel("secC", x + 10, cy, "C. VIRTUAL TRADE CONTROLS", m_mutedText, 7, "Segoe UI Semibold");
      CreateButton("btnBuy",   x + 10,  cy + 16, 88, 26, "V-BUY",     m_posGreen, clrWhite);
      CreateButton("btnSell",  x + 106, cy + 16, 88, 26, "V-SELL",    m_negRed, clrWhite);
      CreateButton("btnClose", x + 202, cy + 16, 88, 26, "CLOSE ALL", C'71,85,105', clrWhite);
      CreateButton("btnPause", x + 10,  cy + 48, 136, 24, "PAUSE",    clrWhite, m_navyText);
      CreateButton("btnReset", x + 154, cy + 48, 136, 24, "RESET SIM", clrWhite, m_negRed);

      // Section D: Risk Settings Summary
      int ry = cy + 82;
      CreateLabel("secD", x + 10, ry, "D. RISK SETTINGS", m_mutedText, 7, "Segoe UI Semibold");
      CreateLabel("riskLine1", x + 10, ry + 16, "Lot/Risk: -- | SL/TP: --", m_navyText, 8);
      CreateLabel("riskLine2", x + 10, ry + 32, "Max Daily Loss: -- | Max Pos: --", m_navyText, 8);

      // Section E: Signal Info
      int sigY = ry + 58;
      CreateLabel("secE", x + 10, sigY, "E. LATEST SIGNAL", m_mutedText, 7, "Segoe UI Semibold");
      CreateLabel("sigDir",   x + 10, sigY + 16, "Direction: NONE", m_navyText, 8);
      CreateLabel("sigTf",    x + 10, sigY + 32, "TF: -- | Entry: --", m_navyText, 8);
      CreateLabel("sigTime",  x + 10, sigY + 48, "Time: --", m_mutedText, 7);
      CreateLabel("sigNote",  x + 10, sigY + 64, "[SAMPLE TEST STRATEGY]", C'180,83,9', 7, "Segoe UI Semibold");

      ChartRedraw();
     }

   void Update(const VirtualAccountSummary &normal,
               const VirtualAccountSummary &rev,
               const ENUM_SIM_STRATEGY_MODE mode,
               const bool isPaused,
               const RiskConfig &risk,
               const StrategySignal &latestSig,
               const string connStatus)
     {
      if(!m_visible)
         return;

      color connClr = (connStatus == "CONNECTED") ? C'74,222,128' :
                      (connStatus == "SYNCING")   ? C'250,204,21' : C'148,163,184';
      SetLabelText("connBadge", connStatus, connClr);

      SetLabelText("nBal", "$" + DoubleToString(normal.balance, 2), m_navyText);
      SetLabelText("rBal", "$" + DoubleToString(rev.balance, 2), m_navyText);
      SetLabelText("nEq",  "$" + DoubleToString(normal.equity, 2), m_navyText);
      SetLabelText("rEq",  "$" + DoubleToString(rev.equity, 2), m_navyText);

      SetLabelText("nFpl", "$" + DoubleToString(normal.floatingPL, 2),
                   normal.floatingPL >= 0.0 ? m_posGreen : m_negRed);
      SetLabelText("rFpl", "$" + DoubleToString(rev.floatingPL, 2),
                   rev.floatingPL >= 0.0 ? m_posGreen : m_negRed);
      SetLabelText("nRpl", "$" + DoubleToString(normal.realizedPL, 2),
                   normal.realizedPL >= 0.0 ? m_posGreen : m_negRed);
      SetLabelText("rRpl", "$" + DoubleToString(rev.realizedPL, 2),
                   rev.realizedPL >= 0.0 ? m_posGreen : m_negRed);

      SetLabelText("nTrd", IntegerToString(normal.closedTradesCount) + " / " + IntegerToString(normal.openPositionsCount), m_navyText);
      SetLabelText("rTrd", IntegerToString(rev.closedTradesCount) + " / " + IntegerToString(rev.openPositionsCount), m_navyText);

      // Update active mode buttons
      ObjectSetInteger(0, m_prefix + "btnNormal",  OBJPROP_BGCOLOR, mode == SIM_MODE_NORMAL  ? m_btnActive : clrWhite);
      ObjectSetInteger(0, m_prefix + "btnNormal",  OBJPROP_COLOR,   mode == SIM_MODE_NORMAL  ? clrWhite : m_navyText);
      ObjectSetInteger(0, m_prefix + "btnReverse", OBJPROP_BGCOLOR, mode == SIM_MODE_REVERSE ? m_btnActive : clrWhite);
      ObjectSetInteger(0, m_prefix + "btnReverse", OBJPROP_COLOR,   mode == SIM_MODE_REVERSE ? clrWhite : m_navyText);
      ObjectSetInteger(0, m_prefix + "btnBoth",    OBJPROP_BGCOLOR, mode == SIM_MODE_BOTH    ? m_btnActive : clrWhite);
      ObjectSetInteger(0, m_prefix + "btnBoth",    OBJPROP_COLOR,   mode == SIM_MODE_BOTH    ? clrWhite : m_navyText);

      ObjectSetString(0, m_prefix + "btnPause", OBJPROP_TEXT, isPaused ? "RESUME" : "PAUSE");
      ObjectSetInteger(0, m_prefix + "btnPause", OBJPROP_BGCOLOR, isPaused ? C'254,243,199' : clrWhite);

      string lotTxt = (risk.lotMode == LOT_FIXED) ?
                      DoubleToString(risk.fixedLotSize, 2) + " lot" :
                      DoubleToString(risk.riskPercentPerTrade, 1) + "% risk";
      SetLabelText("riskLine1", "Size: " + lotTxt + " | SL/TP: " +
                   DoubleToString(risk.stopLossPoints, 0) + "/" + DoubleToString(risk.takeProfitPoints, 0) + " pts", m_navyText);
      SetLabelText("riskLine2", "Max Loss: " + DoubleToString(risk.maxDailyLossPercent, 1) +
                   "% | Max Pos: " + IntegerToString(risk.maxOpenPositions), m_navyText);

      if(latestSig.direction != SIGNAL_NONE)
        {
         color sigClr = (latestSig.direction == SIGNAL_BUY) ? m_posGreen : m_negRed;
         SetLabelText("sigDir", "Direction: " + SignalDirectionToString(latestSig.direction) +
                      " (" + StrategyTagToString(latestSig.strategyTag) + ")", sigClr);
         SetLabelText("sigTf", "TF: " + EnumToString(latestSig.timeframe) +
                      " | Entry: " + DoubleToString(latestSig.entryPrice, _Digits), m_navyText);
         SetLabelText("sigTime", "Time: " + TimeToString(latestSig.barTime, TIME_DATE | TIME_MINUTES), m_mutedText);
        }

      ChartRedraw();
     }

   ENUM_DASHBOARD_ACTION HandleChartEvent(const int id, const string &sparam)
     {
      if(id != CHARTEVENT_OBJECT_CLICK)
         return DASH_ACTION_NONE;
      if(StringFind(sparam, m_prefix) != 0)
         return DASH_ACTION_NONE;

      // Reset button pressed visual state
      ObjectSetInteger(0, sparam, OBJPROP_STATE, false);

      string btn = StringSubstr(sparam, StringLen(m_prefix));
      if(btn == "btnNormal")  return DASH_ACTION_MODE_NORMAL;
      if(btn == "btnReverse") return DASH_ACTION_MODE_REVERSE;
      if(btn == "btnBoth")    return DASH_ACTION_MODE_BOTH;
      if(btn == "btnBuy")     return DASH_ACTION_BUY;
      if(btn == "btnSell")    return DASH_ACTION_SELL;
      if(btn == "btnClose")   return DASH_ACTION_CLOSE_ALL;
      if(btn == "btnPause")   return DASH_ACTION_PAUSE_TOGGLE;
      if(btn == "btnReset")   return DASH_ACTION_RESET;
      return DASH_ACTION_NONE;
     }

   void Destroy()
     {
      ObjectsDeleteAll(0, m_prefix);
      ChartRedraw();
     }
  };

#endif
//+------------------------------------------------------------------+
