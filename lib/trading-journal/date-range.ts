export type TradeDateRangePreset =
  | "allHistory"
  | "today"
  | "thisWeek"
  | "thisMonth"
  | "lastMonth"
  | "last3Months"
  | "last6Months"
  | "thisYear"
  | "custom";

export type TradeDateRange = { from: string | null; to: string | null };

function parseDateKey(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getSourceDateKey(sourceTimestamp: string): string | null {
  const match = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:$|[T\s])/.exec(sourceTimestamp.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function moveCalendarMonths(dateKey: string, delta: number): string {
  const parts = parseDateKey(dateKey);
  if (!parts) return dateKey;
  const targetMonth = new Date(Date.UTC(parts.year, parts.month - 1 + delta, 1));
  const lastDay = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(parts.day, lastDay);
  return `${targetMonth.getUTCFullYear()}-${String(targetMonth.getUTCMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function moveDays(dateKey: string, delta: number): string {
  const parts = parseDateKey(dateKey);
  if (!parts) return dateKey;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + delta));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function lastDayOfMonth(dateKey: string): string {
  const parts = parseDateKey(dateKey);
  if (!parts) return dateKey;
  const date = new Date(Date.UTC(parts.year, parts.month, 0));
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function resolveTradeDateRange(
  preset: TradeDateRangePreset,
  now: Date,
  customFrom?: string,
  customTo?: string,
): TradeDateRange | null {
  const today = formatLocalDateKey(now);
  const parts = parseDateKey(today);
  if (!parts) return null;

  switch (preset) {
    case "allHistory":
      return { from: null, to: null };
    case "today":
      return { from: today, to: today };
    case "thisWeek": {
      const weekday = new Date(parts.year, parts.month - 1, parts.day).getDay();
      const daysSinceMonday = (weekday + 6) % 7;
      return { from: moveDays(today, -daysSinceMonday), to: today };
    }
    case "thisMonth":
      return { from: `${parts.year}-${String(parts.month).padStart(2, "0")}-01`, to: today };
    case "lastMonth": {
      const previousMonth = moveCalendarMonths(today, -1);
      const previous = parseDateKey(previousMonth);
      if (!previous) return null;
      return {
        from: `${previous.year}-${String(previous.month).padStart(2, "0")}-01`,
        to: lastDayOfMonth(previousMonth),
      };
    }
    case "last3Months":
      return { from: moveCalendarMonths(today, -3), to: today };
    case "last6Months":
      return { from: moveCalendarMonths(today, -6), to: today };
    case "thisYear":
      return { from: `${parts.year}-01-01`, to: today };
    case "custom": {
      const from = customFrom ? parseDateKey(customFrom) : null;
      const to = customTo ? parseDateKey(customTo) : null;
      if (!from || !to || customFrom! > customTo!) return null;
      return { from: customFrom!, to: customTo! };
    }
    default:
      return null;
  }
}

export function filterTradesByDateRange<T extends { closeTime: string }>(
  trades: T[],
  range: TradeDateRange | null,
): T[] {
  if (!range) return [];
  if (range.from === null && range.to === null) return trades.slice();
  if (range.from && range.to && range.from > range.to) return [];
  return trades.filter((trade) => {
    const day = getSourceDateKey(trade.closeTime);
    if (!day) return false;
    return (!range.from || day >= range.from) && (!range.to || day <= range.to);
  });
}
