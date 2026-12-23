import assert from "node:assert/strict";
import test from "node:test";

import type { Mt4ClosedTrade } from "../../lib/trading-journal/mt4-statement";

const analyticsModule = await import(new URL("../../lib/trading-journal/performance-analytics.ts", import.meta.url).href);
const buildPerformanceAnalytics = analyticsModule.buildPerformanceAnalytics as (trades: Mt4ClosedTrade[]) => {
  byHour: Array<{ hour: number; tradeCount: number; wins: number; netProfit: number; volume: number }>;
  bySide: Array<{ side: "buy" | "sell"; tradeCount: number; wins: number; losses: number; winRatePercent: number; netProfit: number; volume: number }>;
  volumeByDay: Array<{ day: string; tradeCount: number; volume: number }>;
  averageVolume: number | null;
  unparsedOpenTimeCount: number;
};

function trade(ticket: string, openTime: string, closeTime: string, side: "buy" | "sell", volume: number, netProfit: number): Mt4ClosedTrade {
  return {
    ticket,
    openTime,
    closeTime,
    side,
    volume,
    symbol: ticket === "3" ? "USDJPY" : "EURUSD",
    entryPrice: 1,
    stopLoss: null,
    takeProfit: null,
    exitPrice: 1,
    commission: 0,
    taxes: 0,
    swap: 0,
    profit: netProfit,
    netProfit,
    comment: "",
  };
}

test("groups local source open hours, side results, and close-day volume without timezone conversion", () => {
  const result = buildPerformanceAnalytics([
    trade("1", "2026.01.05 08:15:00", "2026.01.05 09:00:00", "buy", 1.5, 20),
    trade("2", "2026.01.05 08:45:00", "2026.01.05 10:00:00", "sell", 0.5, -5),
    trade("3", "2026.01.05 14:05:00", "2026.01.06 14:30:00", "sell", 2, 10),
  ]);

  assert.equal(result.byHour.length, 24);
  assert.deepEqual(result.byHour[8], { hour: 8, tradeCount: 2, wins: 1, netProfit: 15, volume: 2 });
  assert.deepEqual(result.byHour[14], { hour: 14, tradeCount: 1, wins: 1, netProfit: 10, volume: 2 });
  assert.deepEqual(result.bySide, [
    { side: "buy", tradeCount: 1, wins: 1, losses: 0, winRatePercent: 100, netProfit: 20, volume: 1.5 },
    { side: "sell", tradeCount: 2, wins: 1, losses: 1, winRatePercent: 50, netProfit: 5, volume: 2.5 },
  ]);
  assert.deepEqual(result.volumeByDay, [
    { day: "2026.01.05", tradeCount: 2, volume: 2 },
    { day: "2026.01.06", tradeCount: 1, volume: 2 },
  ]);
  assert.equal(result.averageVolume, 1.3333);
  assert.equal(result.unparsedOpenTimeCount, 0);
});

test("keeps empty sides visible and reports malformed open timestamps instead of inventing an hour", () => {
  const result = buildPerformanceAnalytics([
    trade("1", "unknown", "2026.01.05 09:00:00", "buy", 0.2, 3),
  ]);

  assert.equal(result.byHour.reduce((sum, item) => sum + item.tradeCount, 0), 0);
  assert.equal(result.unparsedOpenTimeCount, 1);
  assert.deepEqual(result.bySide.map((item) => [item.side, item.tradeCount]), [["buy", 1], ["sell", 0]]);
  assert.deepEqual(result.volumeByDay, [{ day: "2026.01.05", tradeCount: 1, volume: 0.2 }]);
});
