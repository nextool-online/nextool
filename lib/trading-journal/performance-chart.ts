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
