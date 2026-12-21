import test from "node:test";
import assert from "node:assert/strict";

const mapping = await import(new URL("../../lib/trading-journal/import-mapping.ts", import.meta.url).href);
const buildMt4TicketRows = mapping.buildMt4TicketRows as (
  preview: { platform: "MT4"; currency: string | null; trades: Array<Record<string, unknown>> },
  context: { ownerId: string; accountId: string; batchId: string },
) => Array<Record<string, unknown>>;
const makeSourceFilePath = mapping.makeSourceFilePath as (
  ownerId: string,
  accountId: string,
  batchId: string,
) => string;

test("maps parsed MT4 tickets with server-authenticated ownership and account scope", () => {
  const rows = buildMt4TicketRows({
    platform: "MT4",
    currency: "USD",
    trades: [{
      ticket: "12345",
      openTime: "2026.12.20 10:00:00",
      side: "buy",
      volume: 0.1,
      symbol: "EURUSD",
      entryPrice: 1.1,
      stopLoss: null,
      takeProfit: 1.2,
      closeTime: "2026.12.20 11:00:00",
      exitPrice: 1.15,
      commission: -1,
      taxes: 0,
      swap: -0.5,
      profit: 5,
      netProfit: 3.5,
      comment: "EA-1",
    }],
  }, {
    ownerId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    accountId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    batchId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  });

  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    owner_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    account_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    import_batch_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    platform: "MT4",
    source_record_type: "mt4_ticket",
    source_record_id: "12345",
    source_order_id: null,
    source_position_id: null,
    open_time_source: "2026.12.20 10:00:00",
    close_time_source: "2026.12.20 11:00:00",
    timezone_status: "unknown",
    timezone_id: null,
    side: "buy",
    volume: 0.1,
    symbol: "EURUSD",
    entry_price: 1.1,
    stop_loss: null,
    take_profit: 1.2,
    exit_price: 1.15,
    currency: "USD",
    commission: -1,
    taxes: 0,
    swap: -0.5,
    gross_profit: 5,
    net_profit: 3.5,
    source_comment: "EA-1",
  });
});

test("creates an opaque user-scoped storage path and rejects malformed IDs", () => {
  assert.equal(
    makeSourceFilePath(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    ),
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/cccccccc-cccc-4ccc-8ccc-cccccccccccc.html",
  );
  assert.throws(() => makeSourceFilePath("not-a-user", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "cccccccc-cccc-4ccc-8ccc-cccccccccccc"));
});
