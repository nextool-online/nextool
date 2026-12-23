export type PerformanceCurvePoint = {
  day: string;
  cumulativeNetProfit: number;
};

export type PerformanceCurve = {
  points: PerformanceCurvePoint[];
  minimum: number;
  maximum: number;
};

const DEFAULT_MAX_POINTS = 80;

export function buildPerformanceYAxisTicks(
  minimum: number,
  maximum: number,
  targetIntervals = 4,
): number[] {
  if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) return [-1, 0, 1];

  const low = Math.min(0, minimum, maximum);
  const high = Math.max(0, minimum, maximum);
  if (low === high) return [-1, 0, 1];

  const intervalCount = Number.isFinite(targetIntervals)
    ? Math.min(8, Math.max(2, Math.floor(targetIntervals)))
    : 4;
  const rawStep = (high - low) / intervalCount;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalizedStep = rawStep / magnitude;
  const stepFactor = normalizedStep <= 1 ? 1
    : normalizedStep <= 2 ? 2
      : normalizedStep <= 2.5 ? 2.5
        : normalizedStep <= 5 ? 5
          : 10;
  const step = stepFactor * magnitude;
  const axisMinimum = Math.floor(low / step) * step;
  const axisMaximum = Math.ceil(high / step) * step;
  const count = Math.min(20, Math.round((axisMaximum - axisMinimum) / step));

  return Array.from({ length: count + 1 }, (_, index) => {
    const value = axisMinimum + index * step;
    return Number(value.toPrecision(12));
  });
}

export function formatPerformanceAxisTick(
  value: number,
  locale: string,
  currency: string | null,
  step: number,
): string {
  const fractionDigits = Number.isFinite(step) && step > 0 && step < 1
    ? Math.min(4, Math.max(1, Math.ceil(-Math.log10(step))))
    : 0;
  const numericOptions: Intl.NumberFormatOptions = {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  };

  if (currency) {
    try {
      return new Intl.NumberFormat(locale, {
        ...numericOptions,
        style: "currency",
        currency,
      }).format(value);
    } catch {
      // A malformed legacy account currency should not hide chart values.
    }
  }

  return new Intl.NumberFormat(locale, numericOptions).format(value);
}

export function buildPerformanceCurve(
  points: PerformanceCurvePoint[],
  maxPoints = DEFAULT_MAX_POINTS,
): PerformanceCurve {
  const safeMaxPoints = Number.isFinite(maxPoints) ? Math.max(1, Math.floor(maxPoints)) : DEFAULT_MAX_POINTS;
  const sampled = points.length <= safeMaxPoints
    ? points
    : Array.from({ length: safeMaxPoints }, (_, index) => {
      const sourceIndex = safeMaxPoints === 1
        ? points.length - 1
        : Math.round((index / (safeMaxPoints - 1)) * (points.length - 1));
      return points[sourceIndex];
    });

  if (sampled.length === 0) {
    return { points: [], minimum: -1, maximum: 1 };
  }

  const values = sampled.map((point) => point.cumulativeNetProfit);
  let minimum = Math.min(0, ...values);
  let maximum = Math.max(0, ...values);
  if (minimum === maximum) {
    minimum = -1;
    maximum = 1;
  }

  return { points: sampled, minimum, maximum };
}
