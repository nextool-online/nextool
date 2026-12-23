import type { Mt4ClosedTrade, Mt4Side } from "./mt4-statement";

export type HourPerformance = {
  hour: number;
  tradeCount: number;
  wins: number;
  netProfit: number;
  volume: number;
};

export type SidePerformance = {
  side: Mt4Side;
  tradeCount: number;
  wins: number;
  losses: number;
  winRatePercent: number;
  netProfit: number;
  volume: number;
};

export type DailyVolumePoint = {
  day: string;
  tradeCount: number;
  volume: number;
};

export type PerformanceAnalytics = {
  byHour: HourPerformance[];
  bySide: SidePerformance[];
  volumeByDay: DailyVolumePoint[];
  averageVolume: number | null;
  unparsedOpenTimeCount: number;
};

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const roundVolume = (value: number) => Math.round((value + Number.EPSILON) * 10_000) / 10_000;

/**
 * Builds dashboard slices from source records. Hours are read directly from the
 * broker's open-time string: no timezone conversion or timezone claim is made.
 * Daily volume is grouped by source close date so it aligns with daily P/L.
 */
export function buildPerformanceAnalytics(trades: Mt4ClosedTrade[]): PerformanceAnalytics {
  const byHour = Array.from({ length: 24 }, (_, hour): HourPerformance => ({
    hour,
    tradeCount: 0,
    wins: 0,
    netProfit: 0,
    volume: 0,
  }));
  const sideTotals: Record<Mt4Side, Omit<SidePerformance, "winRatePercent">> = {
    buy: { side: "buy", tradeCount: 0, wins: 0, losses: 0, netProfit: 0, volume: 0 },
    sell: { side: "sell", tradeCount: 0, wins: 0, losses: 0, netProfit: 0, volume: 0 },
  };
  const dailyVolumes = new Map<string, { tradeCount: number; volume: number }>();
  let unparsedOpenTimeCount = 0;
  let totalVolume = 0;

  for (const trade of trades) {
    const hourMatch = /^(?:\d{4}[./-]\d{2}[./-]\d{2})\s+(\d{2}):\d{2}:\d{2}$/.exec(trade.openTime.trim());
    const hour = hourMatch ? Number(hourMatch[1]) : NaN;
    if (Number.isInteger(hour) && hour >= 0 && hour <= 23) {
      const bucket = byHour[hour];
      bucket.tradeCount += 1;
      bucket.wins += trade.netProfit > 0 ? 1 : 0;
      bucket.netProfit += trade.netProfit;
      bucket.volume += trade.volume;
    } else {
      unparsedOpenTimeCount += 1;
    }

    const side = sideTotals[trade.side];
    side.tradeCount += 1;
    side.wins += trade.netProfit > 0 ? 1 : 0;
    side.losses += trade.netProfit < 0 ? 1 : 0;
    side.netProfit += trade.netProfit;
    side.volume += trade.volume;
    totalVolume += trade.volume;

    const day = trade.closeTime.trim().split(/\s+/)[0];
    if (day) {
      const current = dailyVolumes.get(day) ?? { tradeCount: 0, volume: 0 };
      current.tradeCount += 1;
      current.volume += trade.volume;
      dailyVolumes.set(day, current);
    }
  }

  return {
    byHour: byHour.map((item) => ({
      ...item,
      netProfit: roundMoney(item.netProfit),
      volume: roundVolume(item.volume),
    })),
    bySide: (["buy", "sell"] as const).map((side) => {
      const item = sideTotals[side];
      return {
        ...item,
        netProfit: roundMoney(item.netProfit),
        volume: roundVolume(item.volume),
        winRatePercent: item.tradeCount ? (item.wins / item.tradeCount) * 100 : 0,
      };
    }),
    volumeByDay: Array.from(dailyVolumes, ([day, values]) => ({
      day,
      tradeCount: values.tradeCount,
      volume: roundVolume(values.volume),
    })).sort((left, right) => left.day.localeCompare(right.day)),
    averageVolume: trades.length ? roundVolume(totalVolume / trades.length) : null,
    unparsedOpenTimeCount,
  };
}
