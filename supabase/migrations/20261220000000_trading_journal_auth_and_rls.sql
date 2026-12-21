-- NexTool Trading Journal: multi-tenant base schema.
-- Apply only after the two-user RLS check in docs/trading-journal-product-architecture.md.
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

create unique index if not exists trading_journal_accounts_owner_label_unique_idx
  on public.trading_journal_accounts (owner_id, lower(btrim(label)));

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
  source_file_path text not null,
  source_file_name text not null check (char_length(btrim(source_file_name)) between 1 and 255),
  source_file_sha256 text not null check (source_file_sha256 ~ '^[0-9a-f]{64}$'),
  source_file_size_bytes integer not null check (source_file_size_bytes between 1 and 10485760),
  imported_at timestamptz not null default now(),
  source_ticket_count integer not null default 0 check (source_ticket_count >= 0),
  imported_ticket_count integer not null default 0 check (imported_ticket_count >= 0),
  foreign key (owner_id, account_id)
    references public.trading_journal_accounts (owner_id, id) on delete cascade,
  unique (owner_id, account_id, id),
  check (timezone_status <> 'resolved' or timezone_id is not null),
  check (source_file_path = owner_id::text || '/' || account_id::text || '/' || id::text || '.html'),
  check (imported_ticket_count <= source_ticket_count)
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

drop policy if exists "owners manage trading journal accounts" on public.trading_journal_accounts;
create policy "owners manage trading journal accounts"
  on public.trading_journal_accounts for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "owners manage trading journal import batches" on public.trading_journal_import_batches;
create policy "owners manage trading journal import batches"
  on public.trading_journal_import_batches for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "owners manage trading journal tickets" on public.trading_journal_tickets;
create policy "owners manage trading journal tickets"
  on public.trading_journal_tickets for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "owners manage trading journal manual groups" on public.trading_journal_manual_groups;
create policy "owners manage trading journal manual groups"
  on public.trading_journal_manual_groups for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "owners manage trading journal group members" on public.trading_journal_manual_group_members;
create policy "owners manage trading journal group members"
  on public.trading_journal_manual_group_members for all
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trading-journal-source-files',
  'trading-journal-source-files',
  false,
  10485760,
  array['text/html']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['text/html']::text[];

drop policy if exists "owners manage trading journal source files" on storage.objects;
create policy "owners manage trading journal source files"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'trading-journal-source-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'trading-journal-source-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.save_trading_journal_import(
  p_account_id uuid,
  p_batch_id uuid,
  p_source_file_path text,
  p_source_file_name text,
  p_source_file_sha256 text,
  p_source_file_size_bytes integer,
  p_currency text,
  p_tickets jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner_id uuid := (select auth.uid());
  v_source_ticket_count integer;
  v_imported_ticket_count integer;
begin
  if v_owner_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_account_id is null or p_batch_id is null
     or p_source_file_path is distinct from
       (v_owner_id::text || '/' || p_account_id::text || '/' || p_batch_id::text || '.html') then
    raise exception 'Invalid import scope' using errcode = '22023';
  end if;

  if p_source_file_name is null or pg_catalog.char_length(pg_catalog.btrim(p_source_file_name)) not between 1 and 255
     or p_source_file_name !~* '\.html?$' then
    raise exception 'Invalid source file name' using errcode = '22023';
  end if;
  if p_source_file_size_bytes is null or p_source_file_size_bytes not between 1 and 10485760 then
    raise exception 'Invalid source file size' using errcode = '22023';
  end if;
  if p_source_file_sha256 is null or p_source_file_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid source file digest' using errcode = '22023';
  end if;
  if p_currency is not null and p_currency !~ '^[A-Z]{3}$' then
    raise exception 'Invalid currency' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_typeof(p_tickets) <> 'array' then
    raise exception 'Invalid ticket list' using errcode = '22023';
  end if;
  v_source_ticket_count := pg_catalog.jsonb_array_length(p_tickets);
  if v_source_ticket_count < 1 or v_source_ticket_count > 20000 then
    raise exception 'Ticket count outside supported range' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.trading_journal_accounts a
    where a.id = p_account_id
      and a.owner_id = v_owner_id
      and (a.currency is null or p_currency is null or a.currency = p_currency)
  ) then
    raise exception 'Account unavailable or currency mismatch' using errcode = '23503';
  end if;

  if not exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'trading-journal-source-files'
      and o.name = p_source_file_path
  ) then
    raise exception 'Private source file was not uploaded' using errcode = '23514';
  end if;

  insert into public.trading_journal_import_batches (
    id, owner_id, account_id, platform, source_format, currency,
    timezone_status, source_file_path, source_file_name,
    source_file_sha256, source_file_size_bytes,
    source_ticket_count, imported_ticket_count
  ) values (
    p_batch_id, v_owner_id, p_account_id, 'MT4', 'mt4-html', p_currency,
    'unknown', p_source_file_path, p_source_file_name,
    p_source_file_sha256, p_source_file_size_bytes,
    v_source_ticket_count, 0
  );

  insert into public.trading_journal_tickets (
    owner_id, account_id, import_batch_id, platform, source_record_type,
    source_record_id, source_order_id, source_position_id,
    open_time_source, close_time_source, timezone_status, timezone_id,
    side, volume, symbol, entry_price, stop_loss, take_profit, exit_price,
    currency, commission, taxes, swap, gross_profit, net_profit, source_comment
  )
  select
    v_owner_id, p_account_id, p_batch_id, 'MT4', 'mt4_ticket',
    t.source_record_id, t.source_order_id, t.source_position_id,
    t.open_time_source, t.close_time_source, 'unknown', null,
    t.side, t.volume, t.symbol, t.entry_price, t.stop_loss, t.take_profit, t.exit_price,
    t.currency, t.commission, t.taxes, t.swap, t.gross_profit, t.net_profit, t.source_comment
  from pg_catalog.jsonb_to_recordset(p_tickets) as t (
    source_record_id text,
    source_order_id text,
    source_position_id text,
    open_time_source text,
    close_time_source text,
    side text,
    volume numeric,
    symbol text,
    entry_price numeric,
    stop_loss numeric,
    take_profit numeric,
    exit_price numeric,
    currency text,
    commission numeric,
    taxes numeric,
    swap numeric,
    gross_profit numeric,
    net_profit numeric,
    source_comment text
  )
  on conflict (owner_id, account_id, platform, source_record_type, source_record_id)
  do nothing;

  get diagnostics v_imported_ticket_count = row_count;
  update public.trading_journal_import_batches
  set imported_ticket_count = v_imported_ticket_count
  where id = p_batch_id and owner_id = v_owner_id;

  return v_imported_ticket_count;
end;
$$;

revoke all on function public.save_trading_journal_import(uuid, uuid, text, text, text, integer, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_trading_journal_import(uuid, uuid, text, text, text, integer, text, jsonb)
  to authenticated;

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
