import assert from "node:assert/strict";
import test from "node:test";

const calendarModule = await import(new URL("../../lib/trading-journal/calendar.ts", import.meta.url).href);
const parseCalendarDay = calendarModule.parseCalendarDay as (dayKey: string) => { year: number; month: number; day: number } | null;
const buildCalendarMonths = calendarModule.buildCalendarMonths as (points: Array<{ day: string; tradeCount: number; netProfit: number; cumulativeNetProfit: number }>) => Array<{ year: number; month: number; firstWeekdayOffset: number; cells: Array<{ day: number; dateKey: string; point: { day: string; tradeCount: number; netProfit: number; cumulativeNetProfit: number } | null }> }>;

test("parses dotted and dashed dates while rejecting impossible calendar days", () => {
  assert.deepEqual(parseCalendarDay("2024.02.29"), { year: 2024, month: 2, day: 29 });
  assert.deepEqual(parseCalendarDay("2026-12-03"), { year: 2026, month: 12, day: 3 });
  assert.equal(parseCalendarDay("2025.02.29"), null);
  assert.equal(parseCalendarDay("2026.13.01"), null);
  assert.equal(parseCalendarDay("unknown"), null);
});

test("builds Monday-first calendar grids and keeps daily values attached to source dates", () => {
  const months = buildCalendarMonths([
    { day: "2026.01.01", tradeCount: 2, netProfit: 15, cumulativeNetProfit: 15 },
    { day: "2026.01.03", tradeCount: 1, netProfit: -4, cumulativeNetProfit: 11 },
    { day: "2026.02.02", tradeCount: 3, netProfit: 20, cumulativeNetProfit: 31 },
  ]);

  assert.equal(months.length, 2);
  assert.deepEqual(
    months.map(({ year, month, firstWeekdayOffset, cells }) => ({ year, month, firstWeekdayOffset, dayCount: cells.length })),
    [
      { year: 2026, month: 1, firstWeekdayOffset: 3, dayCount: 31 },
      { year: 2026, month: 2, firstWeekdayOffset: 6, dayCount: 28 },
    ],
  );
  assert.equal(months[0].cells[0].point?.day, "2026.01.01");
  assert.equal(months[0].cells[1].point, null);
  assert.equal(months[0].cells[2].point?.netProfit, -4);
});
