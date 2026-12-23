export type Mt4Side = "buy" | "sell";

export type Mt4ClosedTrade = {
  ticket: string;
  openTime: string;
  side: Mt4Side;
  volume: number;
  symbol: string;
  entryPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  closeTime: string;
  exitPrice: number;
  commission: number;
  taxes: number;
  swap: number;
  profit: number;
  netProfit: number;
  comment: string;
  taxesAvailable?: boolean;
};

export type Mt4StatementPreview = {
  platform: "MT4";
  currency: string | null;
  trades: Mt4ClosedTrade[];
};

function decodeHtml(value: string) {
  return value
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function textContent(value: string) {
  return decodeHtml(value.replace(/<br\s*\/?\s*>/gi, " ").replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function parseAmount(value: string): number | null {
  let normalized = value.replace(/[\s\u00a0\u202f]/g, "").replace(/[^\d.,+\-]/g, "");
  if (!normalized || normalized === "." || normalized === ",") return null;

  const comma = normalized.lastIndexOf(",");
  const dot = normalized.lastIndexOf(".");
  if (comma > -1 && dot > -1) {
    const decimalSeparator = comma > dot ? "," : ".";
    const groupingSeparator = decimalSeparator === "," ? "." : ",";
    normalized = normalized.split(groupingSeparator).join("");
    if (decimalSeparator === ",") normalized = normalized.replace(",", ".");
  } else if (comma > -1) {
    normalized = normalized.replace(",", ".");
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function cellsFromRow(rowHtml: string) {
  return Array.from(rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td\s*>/gi), (match) => ({
    attributes: match[1] || "",
    value: textContent(match[2] || ""),
  }));
}

function cellAmount(cells: Array<{ value: string }>, index: number, optional = false) {
  const value = cells[index]?.value || "";
  if (optional && (!value || Number(value) === 0)) return null;
  const result = parseAmount(value);
  return result;
}

export function parseMt4Statement(html: string): Mt4StatementPreview {
  if (typeof html !== "string" || !html.trim()) {
    throw new Error("The selected file is empty.");
  }

  const currencyMatch = html.match(/\bCurrency\s*:\s*([A-Z]{3})\b/i);
  const trades: Mt4ClosedTrade[] = [];
  const rows = html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi);

  for (const rowMatch of rows) {
    const rowHtml = rowMatch[1] || "";
    const cells = cellsFromRow(rowHtml);
    if (cells.length !== 14) continue;

    const [ticketCell, openTimeCell, sideCell, , symbolCell] = cells;
    const side = sideCell?.value.toLowerCase();
    if (!/^\d+$/.test(ticketCell?.value || "")) continue;
    if (!/^\d{4}\.\d{2}\.\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(openTimeCell?.value || "")) continue;
    if (side !== "buy" && side !== "sell") continue;

    const volume = cellAmount(cells, 3);
    const entryPrice = cellAmount(cells, 5);
    const exitPrice = cellAmount(cells, 9);
    const commission = cellAmount(cells, 10);
    const taxes = cellAmount(cells, 11);
    const swap = cellAmount(cells, 12);
    const profit = cellAmount(cells, 13);
    if ([volume, entryPrice, exitPrice, commission, taxes, swap, profit].some((value) => value === null)) continue;

    const commentMatch = cells[0]?.attributes.match(/\btitle\s*=\s*(["'])(.*?)\1/i);
    const comment = commentMatch ? textContent(commentMatch[2]) : "";
    trades.push({
      ticket: ticketCell.value,
      openTime: openTimeCell.value,
      side,
      volume: volume!,
      symbol: symbolCell.value,
      entryPrice: entryPrice!,
      stopLoss: cellAmount(cells, 6, true),
      takeProfit: cellAmount(cells, 7, true),
      closeTime: cells[8].value,
      exitPrice: exitPrice!,
      commission: commission!,
      taxes: taxes!,
      taxesAvailable: true,
      swap: swap!,
      profit: profit!,
      netProfit: Math.round((commission! + taxes! + swap! + profit! + Number.EPSILON) * 100) / 100,
      comment,
    });
  }

  if (trades.length === 0) {
    throw new Error("No closed MT4 transactions found. Check that this is a detailed MT4 account statement.");
  }

  return {
    platform: "MT4",
    currency: currencyMatch?.[1]?.toUpperCase() || null,
    trades,
  };
}
