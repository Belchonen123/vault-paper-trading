import * as bollingerBreakout from "@/lib/bots/strategies/bollinger-breakout";
import * as buyAndHold from "@/lib/bots/strategies/buy-and-hold";
import * as claudeDiscretionary from "@/lib/bots/strategies/claude-discretionary";
import * as dcaWeekly from "@/lib/bots/strategies/dca-weekly";
import * as dipBuyer from "@/lib/bots/strategies/dip-buyer";
import * as dualMomentum from "@/lib/bots/strategies/dual-momentum";
import * as maCrossover from "@/lib/bots/strategies/ma-crossover";
import * as rsiReversion from "@/lib/bots/strategies/rsi-reversion";
import * as sectorRotation from "@/lib/bots/strategies/sector-rotation";
import * as volatilityHedge from "@/lib/bots/strategies/volatility-hedge";

export const strategyModules = {
  "buy-and-hold": buyAndHold,
  "dca-weekly": dcaWeekly,
  "ma-crossover": maCrossover,
  "rsi-reversion": rsiReversion,
  "bollinger-breakout": bollingerBreakout,
  "dip-buyer": dipBuyer,
  "dual-momentum": dualMomentum,
  "sector-rotation": sectorRotation,
  "volatility-hedge": volatilityHedge,
  "claude-discretionary": claudeDiscretionary,
};
