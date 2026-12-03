import { existsSync, readFileSync } from "node:fs";
import Module from "node:module";
import { resolve } from "node:path";

loadEnvLocal();
allowServerOnlyForCli();

async function main() {
  const [{ AlpacaError }, { getAccount }, { getMarketClock }] = await Promise.all([
    import("../lib/alpaca/errors"),
    import("../lib/alpaca/account"),
    import("../lib/alpaca/market"),
  ]);

  try {
    const [account, clock] = await Promise.all([getAccount(), getMarketClock()]);

    console.log("Alpaca account");
    console.log({
      status: "ok",
      equity: account.equity,
      cash: account.cash,
      buyingPower: account.buyingPower,
      portfolioValue: account.portfolioValue,
      dayTradeCount: account.dayTradeCount,
      patternDayTrader: account.patternDayTrader,
    });
    console.log("Market clock");
    console.log(clock);
  } catch (error) {
    if (error instanceof AlpacaError) {
      console.error("AlpacaError");
      console.error({
        status: error.status,
        statusCode: error.statusCode,
        message: error.message,
        payload: error.payload,
      });
      process.exitCode = 1;
      return;
    }

    throw error;
  }
}

function allowServerOnlyForCli() {
  const moduleWithLoad = Module as typeof Module & {
    _load: (request: string, parent: unknown, isMain: boolean) => unknown;
  };
  const originalLoad = moduleWithLoad._load;

  moduleWithLoad._load = function patchedLoad(request: string, parent: unknown, isMain: boolean) {
    if (request === "server-only") {
      return {};
    }

    return originalLoad.call(this, request, parent, isMain);
  };
}

function loadEnvLocal() {
  const envPath = resolve(process.cwd(), ".env.local");

  if (!existsSync(envPath)) {
    return;
  }

  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)\s*$/);

    if (!match) {
      continue;
    }

    const [, key, rawValue] = match;
    if (process.env[key]) {
      continue;
    }

    process.env[key] = rawValue.replace(/^["']|["']$/g, "");
  }
}

void main();
