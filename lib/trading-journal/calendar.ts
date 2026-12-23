export type CalendarPerformancePoint = {
  day: string;
  tradeCount: number;
  netProfit: number;
  cumulativeNetProfit: number;
};

export type CalendarCell = {
  day: number;
  dateKey: string;
  point: CalendarPerformancePoint | null;
};

export type CalendarMonth = {
  year: number;
  month: number;
  firstWeekdayOffset: number;
  cells: CalendarCell[];
};

export function parseCalendarDay(dayKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(dayKey.trim());
  if (!match) return null;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    !Number.isInteger(year) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) return null;

  return { year, month, day };
}

export function buildCalendarMonths(points: CalendarPerformancePoint[]): CalendarMonth[] {
  const monthlyPoints = new Map<string, { year: number; month: number; days: Map<number, CalendarPerformancePoint> }>();

  for (const point of points) {
    const parsed = parseCalendarDay(point.day);
    if (!parsed) continue;
    const monthKey = `${parsed.year}-${String(parsed.month).padStart(2, "0")}`;
    let month = monthlyPoints.get(monthKey);
    if (!month) {
      month = { year: parsed.year, month: parsed.month, days: new Map() };
      monthlyPoints.set(monthKey, month);
    }
    month.days.set(parsed.day, point);
  }

  return Array.from(monthlyPoints.values())
    .sort((left, right) => left.year - right.year || left.month - right.month)
    .map(({ year, month, days }) => {
      const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
      const firstWeekdayOffset = (firstWeekday + 6) % 7;
      const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const cells = Array.from({ length: dayCount }, (_, index) => {
        const day = index + 1;
        const point = days.get(day) ?? null;
        return {
          day,
          dateKey: point?.day ?? `${year}.${String(month).padStart(2, "0")}.${String(day).padStart(2, "0")}`,
          point,
        };
      });
      return { year, month, firstWeekdayOffset, cells };
    });
}
