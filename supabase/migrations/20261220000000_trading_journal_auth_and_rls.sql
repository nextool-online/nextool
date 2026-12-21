-- NexTool Trading Journal: multi-tenant base schema. Apply only after review.
-- All journal rows carry owner_id and account_id so RLS and composite FKs agree.

create table if not exists public.trading_journal_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 100),
  mode text not null default 'unknown' check (mode in ('demo', 'live', 'unknown')),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);

create table if not exists public.trading_journal_import_batches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  account_id uuid not null,
  platform text not null check (platform in ('MT4', 'MT5')),
  source_format text not null check (char_length(btrim(source_format)) between 1 and 80),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  timezone_status text not null default 'unknown'
    check (timezone_status in ('unknown', 'source_local', 'resolved')),
  timezone_id text,
  imported_at timestamptz not null default now(),
  imported_ticket_count integer not null default 0 check (imported_ticket_count >= 0),
  foreign key (owner_id, account_id)
    references public.trading_journal_accounts (owner_id, id) on delete cascade,
  unique (owner_id, account_id, id),
  check (timezone_status <> 'resolved' or timezone_id is not null)
);

create table if not exists public.trading_journal_tickets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  account_id uuid not null,
  import_batch_id uuid not null,
  platform text not null check (platform in ('MT4', 'MT5')),
  source_record_type text not null check (source_record_type in ('mt4_ticket', 'mt5_deal')),
  source_record_id text not null check (char_length(btrim(source_record_id)) > 0),
  source_order_id text,
  source_position_id text,
  open_time_source text not null,
  close_time_source text not null,
  timezone_status text not null default 'unknown'
    check (timezone_status in ('unknown', 'source_local', 'resolved')),
  timezone_id text,
  side text not null check (side in ('buy', 'sell')),
  volume numeric(20, 8) not null check (volume >= 0),
  symbol text not null check (char_length(btrim(symbol)) > 0),
  entry_price numeric(24, 10) not null,
  stop_loss numeric(24, 10),
  take_profit numeric(24, 10),
  exit_price numeric(24, 10) not null,
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  commission numeric(24, 8) not null default 0,
  taxes numeric(24, 8) not null default 0,
  swap numeric(24, 8) not null default 0,
  gross_profit numeric(24, 8) not null default 0,
  net_profit numeric(24, 8) not null default 0,
  source_comment text,
  created_at timestamptz not null default now(),
  foreign key (owner_id, account_id)
    references public.trading_journal_accounts (owner_id, id) on delete cascade,
  foreign key (owner_id, account_id, import_batch_id)
    references public.trading_journal_import_batches (owner_id, account_id, id) on delete cascade,
  unique (owner_id, account_id, platform, source_record_type, source_record_id),
  unique (owner_id, account_id, id),
  check (
    (platform = 'MT4' and source_record_type = 'mt4_ticket') or
    (platform = 'MT5' and source_record_type = 'mt5_deal')
  ),
  check (timezone_status <> 'resolved' or timezone_id is not null)
);

create table if not exists public.trading_journal_manual_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  account_id uuid not null,
  label text check (label is null or char_length(label) <= 120),
  created_at timestamptz not null default now(),
  foreign key (owner_id, account_id)
    references public.trading_journal_accounts (owner_id, id) on delete cascade,
  unique (owner_id, account_id, id)
);

create table if not exists public.trading_journal_manual_group_members (
  owner_id uuid not null,
  account_id uuid not null,
  group_id uuid not null,
  ticket_id uuid not null,
  added_at timestamptz not null default now(),
  primary key (group_id, ticket_id),
  unique (owner_id, account_id, ticket_id),
  foreign key (owner_id, account_id, group_id)
    references public.trading_journal_manual_groups (owner_id, account_id, id) on delete cascade,
  foreign key (owner_id, account_id, ticket_id)
    references public.trading_journal_tickets (owner_id, account_id, id) on delete cascade
);

create index if not exists trading_journal_accounts_owner_created_idx
  on public.trading_journal_accounts (owner_id, created_at desc);
create index if not exists trading_journal_batches_owner_account_idx
  on public.trading_journal_import_batches (owner_id, account_id, imported_at desc);
create index if not exists trading_journal_tickets_owner_account_close_idx
  on public.trading_journal_tickets (owner_id, account_id, close_time_source);
create index if not exists trading_journal_groups_owner_account_idx
  on public.trading_journal_manual_groups (owner_id, account_id, created_at desc);

alter table public.trading_journal_accounts enable row level security;
alter table public.trading_journal_import_batches enable row level security;
alter table public.trading_journal_tickets enable row level security;
alter table public.trading_journal_manual_groups enable row level security;
alter table public.trading_journal_manual_group_members enable row level security;

create policy "owners manage trading journal accounts"
  on public.trading_journal_accounts for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owners manage trading journal import batches"
  on public.trading_journal_import_batches for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owners manage trading journal tickets"
  on public.trading_journal_tickets for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owners manage trading journal manual groups"
  on public.trading_journal_manual_groups for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "owners manage trading journal group members"
  on public.trading_journal_manual_group_members for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

revoke all on table
  public.trading_journal_accounts,
  public.trading_journal_import_batches,
  public.trading_journal_tickets,
  public.trading_journal_manual_groups,
  public.trading_journal_manual_group_members
from anon, authenticated;

grant select, insert, update, delete on table
  public.trading_journal_accounts,
  public.trading_journal_import_batches,
  public.trading_journal_tickets,
  public.trading_journal_manual_groups,
  public.trading_journal_manual_group_members
to authenticated;
