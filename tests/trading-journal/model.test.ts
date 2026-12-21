import test from "node:test";
import assert from "node:assert/strict";

import type { JournalTicketRef, ManualTradeGroup } from "../../lib/trading-journal/model";

const modelModule = await import(new URL("../../lib/trading-journal/model.ts", import.meta.url).href);
const createManualGroupMemberships = modelModule.createManualGroupMemberships as typeof import("../../lib/trading-journal/model").createManualGroupMemberships;
const createJournalTicketIdentityKey = modelModule.createJournalTicketIdentityKey as (
  accountId: string,
  identity: { platform: "MT4"; sourceRecordType: "mt4_ticket" } | { platform: "MT5"; sourceRecordType: "mt5_deal" },
  sourceRecordId: string,
) => string;

const tickets: JournalTicketRef[] = [
  { id: "ticket-a", accountId: "account-a" },
  { id: "ticket-b", accountId: "account-a" },
  { id: "ticket-c", accountId: "account-b" },
];
const group: ManualTradeGroup = {
  id: "group-1",
  accountId: "account-a",
  label: "Saída parcial planejada",
  createdAt: "2026-12-20T12:00:00.000Z",
};

test("creates membership only for explicitly selected tickets", () => {
  const memberships = createManualGroupMemberships(group, ["ticket-a", "ticket-b"], tickets, [], "2026-12-20T12:01:00.000Z");
  assert.deepEqual(memberships, [
    { groupId: "group-1", ticketId: "ticket-a", addedAt: "2026-12-20T12:01:00.000Z" },
    { groupId: "group-1", ticketId: "ticket-b", addedAt: "2026-12-20T12:01:00.000Z" },
  ]);
});

test("requires at least two distinct tickets to form a manual group", () => {
  assert.throws(() => createManualGroupMemberships(group, ["ticket-a"], tickets, [], "2026-12-20T12:01:00.000Z"), /at least two distinct tickets/);
  assert.throws(() => createManualGroupMemberships(group, ["ticket-a", "ticket-a"], tickets, [], "2026-12-20T12:01:00.000Z"), /at least two distinct tickets/);
});

test("does not group tickets from another account or missing tickets", () => {
  assert.throws(() => createManualGroupMemberships(group, ["ticket-a", "ticket-c"], tickets, [], "2026-12-20T12:01:00.000Z"), /same journal account/);
  assert.throws(() => createManualGroupMemberships(group, ["ticket-a", "missing-ticket"], tickets, [], "2026-12-20T12:01:00.000Z"), /not found/);
});

test("prevents assigning a ticket to more than one manual group", () => {
  const existing = [{ groupId: "group-old", ticketId: "ticket-a", addedAt: "2026-12-20T12:00:00.000Z" }];
  assert.throws(() => createManualGroupMemberships(group, ["ticket-a", "ticket-b"], tickets, existing, "2026-12-20T12:01:00.000Z"), /already belongs to a group/);
});

test("builds a stable import identity scoped by account, platform, record type, and source id", () => {
  const mt4Identity = { platform: "MT4", sourceRecordType: "mt4_ticket" } as const;
  const mt5Identity = { platform: "MT5", sourceRecordType: "mt5_deal" } as const;
  const first = createJournalTicketIdentityKey("account-a", mt4Identity, "12345");
  assert.equal(first, createJournalTicketIdentityKey("account-a", mt4Identity, "12345"));
  assert.notEqual(first, createJournalTicketIdentityKey("account-b", mt4Identity, "12345"));
  assert.notEqual(first, createJournalTicketIdentityKey("account-a", mt5Identity, "12345"));
  assert.notEqual(first, createJournalTicketIdentityKey("account-a", mt4Identity, "12346"));
});
