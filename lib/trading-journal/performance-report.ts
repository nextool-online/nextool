import type { Mt4ClosedTrade } from "./mt4-statement";

export type PerformanceReport = {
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
  bySymbol: Array<{ symbol: string; tradeCount: number; netProfit: number; wins: number }>;
};

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Builds a source-time-ordered report from closed MT4 tickets. Timestamps remain
 * source-local strings; their order is meaningful without claiming a timezone.
 */
export function buildPerformanceReport(trades: Mt4ClosedTrade[]): PerformanceReport {
  const ordered = [...trades].sort((a, b) => a.closeTime.localeCompare(b.closeTime) || a.ticket.localeCompare(b.ticket));
  const wins = ordered.filter((trade) => trade.netProfit > 0);
  const losses = ordered.filter((trade) => trade.netProfit < 0);
  const breakevenTrades = ordered.length - wins.length - losses.length;
  const grossProfit = roundMoney(ordered.reduce((total, trade) => total + trade.profit, 0));
  const totalCosts = roundMoney(ordered.reduce((total, trade) => total + trade.commission + trade.taxes + trade.swap, 0));
  const netProfit = roundMoney(ordered.reduce((total, trade) => total + trade.netProfit, 0));
  const positiveNet = wins.reduce((total, trade) => total + trade.netProfit, 0);
  const negativeNet = Math.abs(losses.reduce((total, trade) => total + trade.netProfit, 0));
  const averageWin = wins.length ? roundMoney(positiveNet / wins.length) : null;
  const averageLoss = losses.length ? roundMoney(-negativeNet / losses.length) : null;

  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;
  for (const trade of ordered) {
    equity += trade.netProfit;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, peak - equity);
  }

  const symbols = new Map<string, { tradeCount: number; netProfit: number; wins: number }>();
  for (const trade of ordered) {
    const symbol = trade.symbol.trim().toUpperCase();
    const current = symbols.get(symbol) || { tradeCount: 0, netProfit: 0, wins: 0 };
    current.tradeCount += 1;
    current.netProfit += trade.netProfit;
    if (trade.netProfit > 0) current.wins += 1;
    symbols.set(symbol, current);
  }

  return {
    tradeCount: ordered.length,
    winningTrades: wins.length,
    losingTrades: losses.length,
    breakevenTrades,
    winRatePercent: ordered.length ? (wins.length / ordered.length) * 100 : 0,
    grossProfit,
    totalCosts,
    netProfit,
    profitFactor: negativeNet ? positiveNet / negativeNet : null,
    averageWin,
    averageLoss,
    maxDrawdown: roundMoney(maxDrawdown),
    bySymbol: Array.from(symbols, ([symbol, values]) => ({
      symbol,
      tradeCount: values.tradeCount,
      netProfit: roundMoney(values.netProfit),
      wins: values.wins,
    })).sort((a, b) => b.netProfit - a.netProfit || a.symbol.localeCompare(b.symbol)),
  };
}
