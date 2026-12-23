import assert from "node:assert/strict";
import test from "node:test";

const curveModule = await import(new URL("../../lib/trading-journal/performance-chart.ts", import.meta.url).href);
const buildPerformanceCurve = curveModule.buildPerformanceCurve as (
  points: Array<{ day: string; cumulativeNetProfit: number }>,
  maxPoints?: number,
) => { points: Array<{ day: string; cumulativeNetProfit: number }>; minimum: number; maximum: number };
const buildPerformanceYAxisTicks = curveModule.buildPerformanceYAxisTicks as (
  minimum: number,
  maximum: number,
  targetIntervals?: number,
) => number[];
const formatPerformanceAxisTick = curveModule.formatPerformanceAxisTick as (
  value: number,
  locale: string,
  currency: string | null,
  step: number,
) => string;

test("builds readable currency-scale ticks around zero for a large negative curve", () => {
  assert.deepEqual(buildPerformanceYAxisTicks(-30_242.61, 0), [-40_000, -30_000, -20_000, -10_000, 0]);
});

test("builds a positive scale that includes the break-even baseline", () => {
  assert.deepEqual(buildPerformanceYAxisTicks(0, 526.31), [0, 200, 400, 600]);
});

test("formats axis ticks in account currency without unnecessary decimal places", () => {
  assert.equal(formatPerformanceAxisTick(5_200, "en-US", "USD", 1_000), "$5,200");
  assert.equal(formatPerformanceAxisTick(-5_000, "en-US", "USD", 1_000), "-$5,000");
  assert.equal(formatPerformanceAxisTick(0.3, "en-US", null, 0.1), "0.3");
  assert.equal(formatPerformanceAxisTick(1_234.5, "en-US", "INVALID", 1), "1,235");
});

test("returns a safe zero-centered scale for non-finite and flat values", () => {
  assert.deepEqual(buildPerformanceYAxisTicks(0, 0), [-1, 0, 1]);
  assert.deepEqual(buildPerformanceYAxisTicks(Number.NaN, Number.POSITIVE_INFINITY), [-1, 0, 1]);
});

test("keeps the first and final trading days when downsampling a long history", () => {
  const points = Array.from({ length: 10_000 }, (_, index) => ({
    day: `2026.12.${String((index % 28) + 1).padStart(2, "0")}`,
    cumulativeNetProfit: index - 5_000,
  }));

  const curve = buildPerformanceCurve(points, 80);

  assert.ok(curve.points.length <= 80);
  assert.equal(curve.points[0], points[0]);
  assert.equal(curve.points.at(-1), points.at(-1));
  assert.ok(curve.minimum <= 0);
  assert.ok(curve.maximum >= 0);
});

test("centers an all-zero balance history around the zero baseline", () => {
  const curve = buildPerformanceCurve([
    { day: "2026.12.17", cumulativeNetProfit: 0 },
    { day: "2026.12.18", cumulativeNetProfit: 0 },
  ]);

  assert.equal(curve.minimum, -1);
  assert.equal(curve.maximum, 1);
});

test("returns a safe symmetric scale for no trades and invalid sample limits", () => {
  const empty = buildPerformanceCurve([]);
  const invalidLimit = buildPerformanceCurve([{ day: "2026.12.17", cumulativeNetProfit: 0 }], 0);

  assert.deepEqual(empty, { points: [], minimum: -1, maximum: 1 });
  assert.equal(invalidLimit.points.length, 1);
  assert.equal(invalidLimit.minimum, -1);
  assert.equal(invalidLimit.maximum, 1);
});
