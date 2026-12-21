# Trading Journal — domain model and grouping contract

Status: domain contract only. This document and `lib/trading-journal/model.ts` do not create a database, API, authentication flow, or persistence.

## Product rules

1. An imported row remains an immutable source record at the journal layer. MT4 rows are represented as `mt4_ticket`; future MT5 executed rows are represented as `mt5_deal`. Store source order/position identifiers separately when present; never infer that an order, deal, or position is the same thing.
2. Importing tickets does not automatically merge them. A manual group is an explicit user-created relation over at least two records from one journal account. It does not edit the imported ticket facts.
3. One ticket can belong to at most one manual group. Ungrouped tickets remain their own journal entries. A later UI must offer an explicit ungroup action.
4. Keep source timestamps and their timezone status. Until the export timezone is confirmed, do not convert timestamps to UTC or claim session-hour analytics.
5. Keep money components separate: commission, taxes, swap, and gross profit. `netProfit` is the normalized net amount; importing must verify its relation to those components against each source format.
6. A user's journal-account id is an internal scope, not the broker login/account number. Do not retain credentials, and do not persist original upload files or filenames by default.

## Logical entities

- **Trading journal account**: owned by an authenticated user; user-provided label, demo/live/unknown mode, optional currency. It scopes imported records without copying the broker account number.
- **Import batch**: account, platform, source format, currency, timezone status, import timestamp, count. The current model deliberately has no original filename/file body field.
- **Ticket/source record**: account and batch, platform, source record type/id, optional source order/position ids, source timestamps, instrument, side, volume, prices, separate money components, optional source comment. Keep source facts separate from tags, notes, strategy labels, and manual grouping.
- **Manual trade group**: account, optional label, created timestamp.
- **Group membership**: group id, ticket id, added timestamp. Intended persistence constraints: composite primary key `(group_id, ticket_id)`, plus unique `(account_id, ticket_id)` to prevent multi-group membership, and account-scoped foreign keys so tickets cannot be grouped across accounts.

## Import idempotency contract

The stable record identity is `(journal account id, platform, source record type, source record id)`. `createJournalTicketIdentityKey` encodes that tuple for comparisons. For a database implementation, make it a unique constraint, not just an application-side check. Re-importing an identical record should be a no-op; if the same identity arrives with materially different normalized facts, keep the existing row and send the discrepancy to review rather than silently overwriting it. A file digest can identify an identical upload, but does not replace per-record idempotency.

## Security gate before persistence

Repository inspection found no Supabase SDK or user-authentication client in `package.json` / TypeScript sources. Existing server-only service-role access patterns must not be copied to expose this private trading data. Before adding writes, choose an authenticated ownership model and enforce it on every server operation (prefer database row-level security if Supabase is selected). The journal route must be private before it can show persisted account data. No credentials or broker connection are part of this phase.

## Implemented contract

`lib/trading-journal/model.ts` defines the account, batch, source-record, group, and membership types; it also validates explicit manual-group membership and creates stable source-record identity keys. It has no database adapter yet and is not wired into the existing browser-only MT4 preview.
