import test from "node:test";
import assert from "node:assert/strict";

import type { Mt4StatementPreview } from "../../lib/trading-journal/mt4-statement";

const mt4Module = await import(new URL("../../lib/trading-journal/mt4-statement.ts", import.meta.url).href);
function parseStatement(html: string): Mt4StatementPreview {
  return mt4Module.parseMt4Statement(html) as Mt4StatementPreview;
}

const sample = `<!doctype html><html><body>
  <div>Statement: 111111 - PRIVATE NAME</div>
  <td>Currency: USD</td>
  <tr><td colspan="14">Closed Transactions:</td></tr>
  <tr><td>Ticket</td><td>Open Time</td><td>Type</td><td>Size</td><td>Item</td><td>Price</td><td>S / L</td><td>T / P</td><td>Close Time</td><td>Price</td><td>Commission</td><td>Taxes</td><td>Swap</td><td>Profit</td></tr>
  <tr><td title="#26001 Example EA 1/2">12345</td><td>2026.12.17 18:08:23</td><td>sell</td><td>1.25</td><td>eurusd</td><td>1.07100</td><td>1.07200</td><td>1.07000</td><td>2026.12.17 18:10:45</td><td>1.07050</td><td>-1.25</td><td>0.00</td><td>-0.10</td><td>62.50</td></tr>
  <tr><td title="#26001 Example EA 2/2">12346</td><td>2026.12.17 18:08:23</td><td>sell</td><td>1.25</td><td>eurusd</td><td>1.07100</td><td>1.07200</td><td>1.06900</td><td>2026.12.17 18:10:46</td><td>1.07000</td><td>-1.25</td><td>0.00</td><td>-0.10</td><td>-1 234.56</td></tr>
  <tr><td title="cancelled">12347</td><td>2026.12.17 19:00:00</td><td>sell limit</td><td>1.00</td><td>ger40</td><td>25000.00</td><td>25100.00</td><td>24900.00</td><td>2026.12.17 19:01:00</td><td>25000.00</td><td colspan="4">cancelled</td></tr>
  <tr><td>12348</td><td>2026.12.17 20:00:00</td><td>balance</td><td colspan="10"></td><td>100 000.00</td></tr>
  <tr><td colspan="13">No transactions</td></tr>
</body></html>`;

test("parses closed MT4 market orders and preserves source-level tickets", () => {
  const result = parseStatement(sample);
  assert.equal(result.platform, "MT4");
  assert.equal(result.currency, "USD");
  assert.equal(result.trades.length, 2);
  assert.deepEqual(result.trades.map((trade) => trade.ticket), ["12345", "12346"]);
  assert.equal(result.trades[0].side, "sell");
  assert.equal(result.trades[0].symbol, "eurusd");
  assert.equal(result.trades[0].volume, 1.25);
  assert.equal(result.trades[0].comment, "#26001 Example EA 1/2");
});

test("parses signed amounts with thousands separators and keeps trading costs separate", () => {
  const { trades } = parseStatement(sample);
  assert.equal(trades[1].profit, -1234.56);
  assert.equal(trades[1].commission, -1.25);
  assert.equal(trades[1].taxes, 0);
  assert.equal(trades[1].taxesAvailable, true);
  assert.equal(trades[1].swap, -0.1);
  assert.equal(trades[1].netProfit, -1235.91);
});

test("ignores pending cancellations, balance rows, and non-transaction rows", () => {
  const { trades } = parseStatement(sample);
  assert.equal(trades.some((trade) => trade.ticket === "12347"), false);
  assert.equal(trades.some((trade) => trade.ticket === "12348"), false);
});

test("does not return statement owner or account number in parsed output", () => {
  const result = parseStatement(sample);
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes("PRIVATE NAME"), false);
  assert.equal(serialized.includes("111111"), false);
});

test("rejects input that has no recognized closed-transaction rows", () => {
  assert.throws(() => parseStatement("<html><body>not an MT4 report</body></html>"), /No closed MT4 transactions found/);
});
