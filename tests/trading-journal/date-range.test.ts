import test from "node:test";
import assert from "node:assert/strict";

const dateRangeModule = await import(new URL("../../lib/trading-journal/date-range.ts", import.meta.url).href);
const resolveTradeDateRange = dateRangeModule.resolveTradeDateRange as (
  preset: string,
  now: Date,
  customFrom?: string,
  customTo?: string,
) => { from: string | null; to: string | null } | null;
const getSourceDateKey = dateRangeModule.getSourceDateKey as (sourceTimestamp: string) => string | null;
const filterTradesByDateRange = dateRangeModule.filterTradesByDateRange as <T extends { closeTime: string }>(
  trades: T[],
  range: { from: string | null; to: string | null } | null,
) => T[];

const localDate = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12);

test("resolves all-history and current period presets using local calendar dates", () => {
  const now = localDate(2026, 12, 23);
  assert.deepEqual(resolveTradeDateRange("allHistory", now), { from: null, to: null });
  assert.deepEqual(resolveTradeDateRange("today", now), { from: "2026-12-23", to: "2026-12-23" });
  assert.deepEqual(resolveTradeDateRange("thisWeek", now), { from: "2026-12-21", to: "2026-12-23" });
  assert.deepEqual(resolveTradeDateRange("thisMonth", now), { from: "2026-12-01", to: "2026-12-23" });
  assert.deepEqual(resolveTradeDateRange("thisYear", now), { from: "2026-01-01", to: "2026-12-23" });
});

test("resolves last month and rolling three/six month calendar ranges inclusively", () => {
  assert.deepEqual(resolveTradeDateRange("lastMonth", localDate(2026, 1, 15)), {
    from: "2025-12-01",
    to: "2025-12-31",
  });
  assert.deepEqual(resolveTradeDateRange("last3Months", localDate(2026, 3, 31)), {
    from: "2025-12-31",
    to: "2026-03-31",
  });
  assert.deepEqual(resolveTradeDateRange("last6Months", localDate(2025, 8, 31)), {
    from: "2025-02-28",
    to: "2025-08-31",
  });
});

test("accepts only complete, valid custom date ranges", () => {
  assert.deepEqual(resolveTradeDateRange("custom", localDate(2026, 12, 23), "2026-12-01", "2026-12-20"), {
    from: "2026-12-01",
    to: "2026-12-20",
  });
  assert.equal(resolveTradeDateRange("custom", localDate(2026, 12, 23), "", "2026-12-20"), null);
  assert.equal(resolveTradeDateRange("custom", localDate(2026, 12, 23), "2026-12-21", "2026-12-20"), null);
  assert.equal(resolveTradeDateRange("unknown", localDate(2026, 12, 23)), null);
});

test("normalizes source-local trade dates without converting timezone", () => {
  assert.equal(getSourceDateKey("2026.02.03 23:59:59"), "2026-02-03");
  assert.equal(getSourceDateKey("2026-02-03T23:59:59"), "2026-02-03");
  assert.equal(getSourceDateKey("2026/02/03 00:00:00"), "2026-02-03");
  assert.equal(getSourceDateKey("2026.02.30 12:00:00"), null);
  assert.equal(getSourceDateKey("not-a-date"), null);
});

test("filters both range boundaries inclusively and preserves source order", () => {
  const trades = [
    { ticket: "before", closeTime: "2026.12.20 23:59:59" },
    { ticket: "start", closeTime: "2026.12.21 00:00:00" },
    { ticket: "end", closeTime: "2026.12.23 23:59:59" },
    { ticket: "after", closeTime: "2026.12.24 00:00:00" },
    { ticket: "invalid", closeTime: "invalid" },
  ];
  assert.deepEqual(
    filterTradesByDateRange(trades, { from: "2026-12-21", to: "2026-12-23" }).map((trade) => trade.ticket),
    ["start", "end"],
  );
  assert.deepEqual(filterTradesByDateRange(trades, { from: null, to: null }), trades);
  assert.deepEqual(filterTradesByDateRange(trades, null), []);
});
