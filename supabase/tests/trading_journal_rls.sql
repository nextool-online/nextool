-- Local PostgreSQL integration test for the Trading Journal migration.
-- Run in a disposable database as a superuser; this file creates test-only auth/storage schemas.
\set ON_ERROR_STOP on

create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema storage;

create table auth.users (
  id uuid primary key
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;

grant usage on schema storage to authenticated, anon;
grant select, insert, update, delete on storage.objects to authenticated;

grant usage on schema public to authenticated, anon;

create function storage.foldername(name text)
returns text[]
language sql
immutable
as $$
  select coalesce(array_agg(parts.part order by parts.ordinality), '{}'::text[])
  from unnest(string_to_array(name, '/')) with ordinality as parts(part, ordinality)
  where parts.ordinality < array_length(string_to_array(name, '/'), 1)
$$;
grant execute on function storage.foldername(text) to authenticated, anon;

insert into auth.users (id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

\ir ../migrations/20261220000000_trading_journal_auth_and_rls.sql

-- User A can create an account, upload a private source object, and import a ticket.
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', false);
insert into public.trading_journal_accounts (id, owner_id, label, mode, currency)
values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A MT4', 'demo', 'USD');
insert into storage.objects (bucket_id, name)
values (
  'trading-journal-source-files',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.html'
);
do $$
declare
  inserted integer;
begin
  inserted := public.save_trading_journal_import(
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.html',
    'mt4_statement.html',
    repeat('a', 64),
    100,
    'USD',
    jsonb_build_array(jsonb_build_object(
      'source_record_id', '10001',
      'source_order_id', null,
      'source_position_id', null,
      'open_time_source', '2026.12.20 10:00:00',
      'close_time_source', '2026.12.20 11:00:00',
      'side', 'buy',
      'volume', 0.1,
      'symbol', 'EURUSD',
      'entry_price', 1.1,
      'stop_loss', null,
      'take_profit', 1.2,
      'exit_price', 1.15,
      'currency', 'USD',
      'commission', -1,
      'taxes', 0,
      'swap', 0,
      'gross_profit', 10,
      'net_profit', 9,
      'source_comment', ''
    ))
  );
  if inserted <> 1 then raise exception 'User A import did not insert one ticket'; end if;
  if (select count(*) from public.trading_journal_tickets) <> 1 then
    raise exception 'User A cannot read the inserted ticket';
  end if;
end $$;

-- A second import with the same MT4 ticket is recorded, but does not overwrite or duplicate it.
insert into storage.objects (bucket_id, name)
values (
  'trading-journal-source-files',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.html'
);
do $$
declare
  inserted integer;
begin
  inserted := public.save_trading_journal_import(
    '11111111-1111-4111-8111-111111111111',
    '33333333-3333-4333-8333-333333333333',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.html',
    'mt4_statement_again.html',
    repeat('b', 64),
    100,
    'USD',
    jsonb_build_array(jsonb_build_object(
      'source_record_id', '10001',
      'open_time_source', '2026.12.20 10:00:00',
      'close_time_source', '2026.12.20 11:00:00',
      'side', 'buy',
      'volume', 0.1,
      'symbol', 'EURUSD',
      'entry_price', 1.1,
      'exit_price', 1.15,
      'currency', 'USD',
      'commission', -1,
      'taxes', 0,
      'swap', 0,
      'gross_profit', 10,
      'net_profit', 9
    ))
  );
  if inserted <> 0 then raise exception 'Duplicate MT4 ticket was not ignored'; end if;
  if (select count(*) from public.trading_journal_tickets) <> 1 then
    raise exception 'Duplicate MT4 ticket was inserted';
  end if;
end $$;

-- User B sees only their own rows and cannot create an import for user A's account.
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', false);
insert into public.trading_journal_accounts (id, owner_id, label, mode, currency)
values ('44444444-4444-4444-8444-444444444444', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B MT4', 'live', 'USD');
insert into storage.objects (bucket_id, name)
values (
  'trading-journal-source-files',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/11111111-1111-4111-8111-111111111111/55555555-5555-4555-8555-555555555555.html'
);
do $$
begin
  if (select count(*) from public.trading_journal_tickets) <> 0 then
    raise exception 'User B can read User A tickets';
  end if;
  if (select count(*) from storage.objects where name like 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/%') <> 0 then
    raise exception 'User B can read User A source files';
  end if;
  begin
    perform public.save_trading_journal_import(
      '11111111-1111-4111-8111-111111111111',
      '55555555-5555-4555-8555-555555555555',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/11111111-1111-4111-8111-111111111111/55555555-5555-4555-8555-555555555555.html',
      'attack.html', repeat('c', 64), 100, 'USD',
      jsonb_build_array(jsonb_build_object('source_record_id', '10002'))
    );
    raise exception 'User B imported against User A account';
  exception when foreign_key_violation then
    null;
  end;
  begin
    insert into public.trading_journal_accounts (owner_id, label)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cross-owner');
    raise exception 'User B inserted an account owned by User A';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;

do $$
begin
  if has_table_privilege('anon', 'public.trading_journal_tickets', 'select') then
    raise exception 'Anonymous role has table access';
  end if;
  if has_function_privilege('anon', 'public.save_trading_journal_import(uuid,uuid,text,text,text,integer,text,jsonb)', 'execute') then
    raise exception 'Anonymous role can execute the import function';
  end if;
end $$;

select 'PASS: owner isolation, private source storage, duplicate handling, and anonymous denial' as result;
