import type { Mt4StatementPreview } from "./mt4-statement";

export const MT4_SOURCE_BUCKET = "trading-journal-source-files";
export const MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_MT4_TICKETS_PER_IMPORT = 20_000;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type TradingJournalTicketInsert = {
  owner_id: string;
  account_id: string;
  import_batch_id: string;
  platform: "MT4";
  source_record_type: "mt4_ticket";
  source_record_id: string;
  source_order_id: null;
  source_position_id: null;
  open_time_source: string;
  close_time_source: string;
  timezone_status: "unknown";
  timezone_id: null;
  side: "buy" | "sell";
  volume: number;
  symbol: string;
  entry_price: number;
  stop_loss: number | null;
  take_profit: number | null;
  exit_price: number;
  currency: string | null;
  commission: number;
  taxes: number;
  swap: number;
  gross_profit: number;
  net_profit: number;
  source_comment: string;
};

export function makeSourceFilePath(ownerId: string, accountId: string, batchId: string) {
  if (![ownerId, accountId, batchId].every((value) => uuidPattern.test(value))) {
    throw new Error("Invalid journal identifier.");
  }
  return `${ownerId}/${accountId}/${batchId}.html`;
}

export function buildMt4TicketRows(
  preview: Mt4StatementPreview,
  context: { ownerId: string; accountId: string; batchId: string },
): TradingJournalTicketInsert[] {
  if (![context.ownerId, context.accountId, context.batchId].every((value) => uuidPattern.test(value))) {
    throw new Error("Invalid journal identifier.");
  }

  return preview.trades.map((trade) => ({
    owner_id: context.ownerId,
    account_id: context.accountId,
    import_batch_id: context.batchId,
    platform: "MT4",
    source_record_type: "mt4_ticket",
    source_record_id: trade.ticket,
    source_order_id: null,
    source_position_id: null,
    open_time_source: trade.openTime,
    close_time_source: trade.closeTime,
    timezone_status: "unknown",
    timezone_id: null,
    side: trade.side,
    volume: trade.volume,
    symbol: trade.symbol,
    entry_price: trade.entryPrice,
    stop_loss: trade.stopLoss,
    take_profit: trade.takeProfit,
    exit_price: trade.exitPrice,
    currency: preview.currency,
    commission: trade.commission,
    taxes: trade.taxes,
    swap: trade.swap,
    gross_profit: trade.profit,
    net_profit: trade.netProfit,
    source_comment: trade.comment,
  }));
}
