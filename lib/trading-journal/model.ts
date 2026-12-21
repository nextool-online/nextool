export type TradingPlatform = "MT4" | "MT5";
export type JournalSourceIdentity =
  | { platform: "MT4"; sourceRecordType: "mt4_ticket" }
  | { platform: "MT5"; sourceRecordType: "mt5_deal" };
export type AccountMode = "demo" | "live" | "unknown";
export type SourceTimezoneStatus = "unknown" | "source_local" | "resolved";

/** Internal profile id only. Do not copy broker login/account numbers into this model. */
export type TradingJournalAccount = {
  id: string;
  ownerId: string;
  label: string;
  mode: AccountMode;
  currency: string | null;
  createdAt: string;
};

/** One upload/import attempt. The original file and its filename are not retained by default. */
export type TradeJournalImportBatch = {
  id: string;
  accountId: string;
  platform: TradingPlatform;
  sourceFormat: string;
  currency: string | null;
  timezoneStatus: SourceTimezoneStatus;
  timezoneId: string | null;
  importedAt: string;
  importedTicketCount: number;
};

/** Immutable-at-source ticket facts. User notes/tags and manual grouping live separately. */
export type TradeJournalTicket = JournalSourceIdentity & {
  id: string;
  accountId: string;
  importBatchId: string;
  sourceRecordId: string;
  sourceOrderId: string | null;
  sourcePositionId: string | null;
  openTimeSource: string;
  closeTimeSource: string;
  timezoneStatus: SourceTimezoneStatus;
  timezoneId: string | null;
  side: "buy" | "sell";
  volume: number;
  symbol: string;
  entryPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  exitPrice: number;
  currency: string | null;
  commission: number;
  taxes: number;
  swap: number;
  grossProfit: number;
  netProfit: number;
  sourceComment: string | null;
};

export type ManualTradeGroup = {
  id: string;
  accountId: string;
  label: string | null;
  createdAt: string;
};

/** Composite key (groupId, ticketId) is intended as the persistence primary key. */
export type ManualTradeGroupMember = {
  groupId: string;
  ticketId: string;
  addedAt: string;
};

export type JournalTicketRef = Pick<TradeJournalTicket, "id" | "accountId">;

/** Stable deduplication scope; source tickets never collide across accounts/platforms. */
export function createJournalTicketIdentityKey(
  accountId: string,
  identity: JournalSourceIdentity,
  sourceRecordId: string,
): string {
  if (!accountId.trim() || !sourceRecordId.trim()) {
    throw new Error("Account id and source record id are required to build an import identity.");
  }
  return JSON.stringify([accountId, identity.platform, identity.sourceRecordType, sourceRecordId]);
}

/** Creates links only; it never changes, merges, or infers ticket facts. */
export function createManualGroupMemberships(
  group: ManualTradeGroup,
  selectedTicketIds: string[],
  tickets: JournalTicketRef[],
  existingMemberships: ManualTradeGroupMember[],
  addedAt: string,
): ManualTradeGroupMember[] {
  const uniqueIds = new Set(selectedTicketIds);
  if (selectedTicketIds.length < 2 || uniqueIds.size !== selectedTicketIds.length) {
    throw new Error("A manual group requires at least two distinct tickets.");
  }

  const ticketsById = new Map(tickets.map((ticket) => [ticket.id, ticket]));
  for (const ticketId of selectedTicketIds) {
    const ticket = ticketsById.get(ticketId);
    if (!ticket) throw new Error(`Ticket ${ticketId} was not found.`);
    if (ticket.accountId !== group.accountId) {
      throw new Error("All tickets in a manual group must belong to the same journal account.");
    }
    if (existingMemberships.some((membership) => membership.ticketId === ticketId)) {
      throw new Error(`Ticket ${ticketId} already belongs to a group.`);
    }
  }

  return selectedTicketIds.map((ticketId) => ({
    groupId: group.id,
    ticketId,
    addedAt,
  }));
}
