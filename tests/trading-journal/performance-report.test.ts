import test from "node:test";
import assert from "node:assert/strict";

import type { Mt4ClosedTrade } from "../../lib/trading-journal/mt4-statement";

const reportModule = await import(new URL("../../lib/trading-journal/performance-report.ts", import.meta.url).href);
const buildReport = reportModule.buildPerformanceReport as (trades: Mt4ClosedTrade[]) => {
  tradeCount: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRatePercent: number;
  grossProfit: number;
  totalCosts: number;
  netProfit: number;
  profitFactor: number | null;
  averageWin: number | null;
  averageLoss: number | null;
  maxDrawdown: number;
  taxesAvailable: boolean;
  taxesUnavailableCount: number;
  dailyPerformance: Array<{ day: string; tradeCount: number; netProfit: number; cumulativeNetProfit: number }>;
  bySymbol: Array<{ symbol: string; tradeCount: number; netProfit: number; wins: number }>;
};

function trade(ticket: string, closeTime: string, symbol: string, profit: number, costs = 0): Mt4ClosedTrade {
  return {
    ticket,
    openTime: closeTime,
    side: "buy",
    volume: 1,
    symbol,
    entryPrice: 1,
    stopLoss: null,
    takeProfit: null,
    closeTime,
    exitPrice: 1,
    commission: costs,
    taxes: 0,
    swap: 0,
    profit,
    netProfit: profit + costs,
    comment: "",
  };
}

test("builds net performance, profit factor, averages, and chronological drawdown", () => {
  const result = buildReport([
    trade("3", "2026.12.18 10:00:00", "EURUSD", 20),
    trade("1", "2026.12.16 10:00:00", "EURUSD", 100, -2),
    trade("2", "2026.12.17 10:00:00", "XAUUSD", -50, -1),
  ]);

  assert.equal(result.tradeCount, 3);
  assert.equal(result.winningTrades, 2);
  assert.equal(result.losingTrades, 1);
  assert.equal(result.breakevenTrades, 0);
  assert.ok(Math.abs(result.winRatePercent - 200 / 3) < 1e-10);
  assert.equal(result.grossProfit, 70);
  assert.equal(result.totalCosts, -3);
  assert.equal(result.netProfit, 67);
  assert.equal(result.profitFactor, 118 / 51);
  assert.equal(result.averageWin, 59);
  assert.equal(result.averageLoss, -51);
  assert.equal(result.maxDrawdown, 51);
  assert.deepEqual(result.bySymbol, [
    { symbol: "EURUSD", tradeCount: 2, netProfit: 118, wins: 2 },
    { symbol: "XAUUSD", tradeCount: 1, netProfit: -51, wins: 0 },
  ]);
});

test("builds a source-ordered daily summary and cumulative net curve", () => {
  const result = buildReport([
    trade("3", "2026.12.17 12:00:00", "XAUUSD", -40),
    trade("4", "2026.12.18 09:00:00", "EURUSD", 20),
    trade("2", "2026.12.17 09:00:00", "EURUSD", -11),
    trade("1", "2026.12.16 10:00:00", "EURUSD", 100, -2),
  ]);

  assert.deepEqual(result.dailyPerformance, [
    { day: "2026.12.16", tradeCount: 1, netProfit: 98, cumulativeNetProfit: 98 },
    { day: "2026.12.17", tradeCount: 2, netProfit: -51, cumulativeNetProfit: 47 },
    { day: "2026.12.18", tradeCount: 1, netProfit: 20, cumulativeNetProfit: 67 },
  ]);
});

test("flags reports whose MT4 source cannot provide tax values", () => {
  const partialTrade = { ...trade("4", "2026.12.19 10:00:00", "EURUSD", 20), taxesAvailable: false };
  const result = buildReport([partialTrade]);
  assert.equal(result.taxesAvailable, false);
  assert.equal(result.taxesUnavailableCount, 1);
});

test("returns a safe empty report and null ratios when no loss denominator exists", () => {
  const empty = buildReport([]);
  assert.equal(empty.tradeCount, 0);
  assert.equal(empty.netProfit, 0);
  assert.equal(empty.winRatePercent, 0);
  assert.equal(empty.profitFactor, null);
  assert.equal(empty.averageWin, null);
  assert.equal(empty.averageLoss, null);
  assert.equal(empty.maxDrawdown, 0);

  const noLosses = buildReport([trade("1", "2026.12.16 10:00:00", "EURUSD", 25)]);
  assert.equal(noLosses.profitFactor, null);
});
