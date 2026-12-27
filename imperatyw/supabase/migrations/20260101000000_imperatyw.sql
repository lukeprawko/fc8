-- IMPERATYW: schemat multiplayera.
-- Zasada: klient tylko CZYTA (RLS). Zapisy ida przez funkcje SQL ponizej (lobby)
-- albo przez Edge Function `game` (rozkazy i tury) dzialajaca z rola service_role.
create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nick text not null check (char_length(nick) between 2 and 20),
  created_at timestamptz not null default now()
);
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  name text not null check (char_length(name) between 2 and 40),
  host_id uuid not null references public.profiles on delete cascade,
  is_private boolean not null default false,
  has_password boolean not null default false,
  scenario text not null check (scenario ~ '^[a-z0-9_-]{2,32}$'),
  max_players int not null check (max_players between 2 and 16),
  status text not null default 'lobby' check (status in ('lobby', 'running', 'finished')),
  settings jsonb not null default '{}',
  turn int not null default 0,
  deadline timestamptz,
  extended boolean not null default false,
  resolving_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rooms_open on public.rooms (status, updated_at desc);
create table public.room_secrets (room_id uuid primary key references public.rooms on delete cascade, password_hash text not null);
create table public.room_players (
  room_id uuid not null references public.rooms on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  nick text not null,
  country text,
  ready boolean not null default false,
  status text not null default 'active' check (status in ('active', 'ai', 'left')),
  missed int not null default 0,
  last_seen timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
-- Jedno panstwo = jeden gracz. Pilnuje tego baza, wiec wyscig dwoch klikniec nie przejdzie.
create unique index room_country on public.room_players (room_id, country) where country is not null;
create index room_players_user on public.room_players (user_id);
create table public.game_states (
  room_id uuid primary key references public.rooms on delete cascade,
  turn int not null, state json not null, updated_at timestamptz not null default now()
);
-- Historia ruchow; client_id zapewnia idempotencje ponowionych zadan.
create table public.game_orders (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms on delete cascade,
  turn int not null, user_id uuid not null, country text not null,
  client_id uuid not null, command jsonb not null, created_at timestamptz not null default now(),
  unique (room_id, user_id, client_id)
);
create index game_orders_turn on public.game_orders (room_id, turn, id);
create table public.game_turns (
  room_id uuid not null references public.rooms on delete cascade, turn int not null,
  summary jsonb not null default '{}', created_at timestamptz not null default now(), primary key (room_id, turn)
);
create table public.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  nick text not null default '', body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index messages_room on public.messages (room_id, id desc);

-- ---------- profile ----------
create function public.clean_nick(p text) returns text language sql immutable set search_path = '' as $$
  select nullif(left(trim(regexp_replace(regexp_replace(coalesce(p, ''), '[<>[:cntrl:]]', '', 'g'), '\s+', ' ', 'g')), 20), '')
$$;
create function public.on_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text := public.clean_nick(new.raw_user_meta_data ->> 'nick');
begin
  if n is null or char_length(n) < 2 then n := 'Gracz ' || upper(substr(replace(new.id::text, '-', ''), 1, 4)); end if;
  insert into public.profiles (id, nick) values (new.id, n) on conflict do nothing; return new;
end $$;
create trigger imperatyw_new_user after insert on auth.users for each row execute function public.on_new_user();
create function public.set_nick(p_nick text) returns text language plpgsql security definer set search_path = '' as $$
declare n text := public.clean_nick(p_nick);
begin
  if auth.uid() is null then raise exception 'Zaloguj się'; end if;
  if n is null or char_length(n) < 2 then raise exception 'Nick musi mieć od 2 do 20 znaków'; end if;
  insert into public.profiles (id, nick) values (auth.uid(), n) on conflict (id) do update set nick = excluded.nick;
  update public.room_players set nick = n where user_id = auth.uid(); return n;
end $$;

-- ---------- RLS ----------
create function public.is_member(p_room uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_players where room_id = p_room and user_id = auth.uid())
$$;
create function public.can_see_room(p_room uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rooms r where r.id = p_room and (not r.is_private or public.is_member(r.id)))
$$;
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_secrets enable row level security;
alter table public.room_players enable row level security;
alter table public.game_states enable row level security;
alter table public.game_orders enable row level security;
alter table public.game_turns enable row level security;
alter table public.messages enable row level security;

create policy "profile sa jawne" on public.profiles for select to authenticated using (true);
create policy "pokoje publiczne lub wlasne" on public.rooms for select to authenticated using (not is_private or public.is_member(id));
create policy "gracze widocznych pokoi" on public.room_players for select to authenticated using (public.can_see_room(room_id));
create policy "stan tylko dla uczestnikow" on public.game_states for select to authenticated using (public.is_member(room_id));
-- Cudze rozkazy sa tajne do czasu rozstrzygniecia tury.
create policy "wlasne rozkazy lub historia" on public.game_orders for select to authenticated using (
  user_id = auth.uid() or (public.is_member(room_id) and turn < (select r.turn from public.rooms r where r.id = room_id)));
create policy "przebieg dla uczestnikow" on public.game_turns for select to authenticated using (public.is_member(room_id));
create policy "czat dla uczestnikow" on public.messages for select to authenticated using (public.is_member(room_id));
create policy "pisanie na czacie" on public.messages for insert to authenticated with check (user_id = auth.uid() and public.is_member(room_id));

revoke all on public.profiles, public.rooms, public.room_secrets, public.room_players, public.game_states, public.game_orders, public.game_turns, public.messages from anon, authenticated;
grant select on public.profiles, public.rooms, public.room_players, public.game_states, public.game_orders, public.game_turns, public.messages to authenticated;
grant insert (room_id, body) on public.messages to authenticated;
grant all on public.profiles, public.rooms, public.room_secrets, public.room_players, public.game_states, public.game_orders, public.game_turns, public.messages to service_role;

create function public.on_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.messages where user_id = new.user_id and created_at > now() - interval '700 milliseconds') then raise exception 'Piszesz zbyt szybko'; end if;
  new.nick := coalesce((select nick from public.profiles where id = new.user_id), 'Gracz'); new.created_at := now(); return new;
end $$;
create trigger messages_guard before insert on public.messages for each row execute function public.on_message();

-- ---------- lobby (wywolywane przez zalogowanego gracza) ----------
create function public.clean_settings(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'turnLimit', case when (p ->> 'turnLimit') ~ '^\d{1,5}$' and (p ->> 'turnLimit')::int between 30 and 86400 then (p ->> 'turnLimit')::int else 0 end,
    'timeoutRule', case when p ->> 'timeoutRule' in ('proceed', 'ai', 'extend') then p ->> 'timeoutRule' else 'proceed' end,
    'countries', case when p ->> 'countries' = 'majors' then 'majors' else 'all' end,
    'lateJoin', coalesce(p ->> 'lateJoin', 'false') = 'true',
    'difficulty', case when p ->> 'difficulty' in ('easy', 'normal', 'hard') then p ->> 'difficulty' else 'normal' end,
    'events', coalesce(p ->> 'events', 'true') = 'true',
    'customize', coalesce(p ->> 'customize', 'true') = 'true',
    'victory', case when p ->> 'victory' in ('domination', 'turns') then p ->> 'victory' else 'none' end,
    'victoryValue', case when (p ->> 'victoryValue') ~ '^\d{1,3}$' then greatest(10, least(500, (p ->> 'victoryValue')::int)) else 50 end)
$$;
create function public.create_room(p_name text, p_scenario text, p_max int, p_private boolean, p_password text, p_settings jsonb)
returns public.rooms language plpgsql security definer set search_path = '' as $$
declare r public.rooms; u uuid := auth.uid(); c text; n text; pw text := nullif(trim(coalesce(p_password, '')), ''); a constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea;
begin
  select nick into n from public.profiles where id = u; if n is null then raise exception 'Zaloguj się'; end if;
  if char_length(pw) > 64 then raise exception 'Hasło jest za długie'; end if;
  delete from public.rooms where (status = 'lobby' and updated_at < now() - interval '1 day') or (status = 'finished' and updated_at < now() - interval '30 days');
  if (select count(*) from public.rooms where host_id = u and status <> 'finished') >= 10 then raise exception 'Masz już 10 otwartych pokoi'; end if;
  for i in 1..20 loop
    b := extensions.gen_random_bytes(6); c := ''; for k in 0..5 loop c := c || substr(a, 1 + get_byte(b, k) % 32, 1); end loop;
    exit when not exists (select 1 from public.rooms where code = c);
  end loop;
  insert into public.rooms (code, name, host_id, is_private, has_password, scenario, max_players, settings)
  values (c, trim(regexp_replace(p_name, '[<>[:cntrl:]]', '', 'g')), u, coalesce(p_private, false), pw is not null, p_scenario, p_max, public.clean_settings(coalesce(p_settings, '{}'))) returning * into r;
  if pw is not null then insert into public.room_secrets values (r.id, extensions.crypt(pw, extensions.gen_salt('bf', 8))); end if;
  insert into public.room_players (room_id, user_id, nick) values (r.id, u, n); return r;
end $$;
create function public.join_room(p_code text, p_password text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.rooms; u uuid := auth.uid(); n text;
begin
  select nick into n from public.profiles where id = u; if n is null then raise exception 'Zaloguj się'; end if;
  select * into r from public.rooms where code = upper(trim(p_code)) for update; if not found then raise exception 'Nie ma pokoju o takim kodzie'; end if;
  -- powrot do wlasnej rozgrywki nie wymaga hasla
  if exists (select 1 from public.room_players where room_id = r.id and user_id = u) then update public.room_players set status = 'active', missed = 0, last_seen = now(), nick = n where room_id = r.id and user_id = u; return r.id; end if;
  if r.status = 'finished' then raise exception 'Ta rozgrywka już się zakończyła'; end if;
  if r.status = 'running' and not coalesce((r.settings ->> 'lateJoin')::boolean, false) then raise exception 'Rozgrywka już trwa'; end if;
  if (select count(*) from public.room_players where room_id = r.id and status <> 'left') >= r.max_players then raise exception 'Pokój jest pełny'; end if;
  if r.has_password and not exists (select 1 from public.room_secrets s where s.room_id = r.id and s.password_hash = extensions.crypt(coalesce(p_password, ''), s.password_hash)) then perform pg_sleep(0.4); raise exception 'Nieprawidłowe hasło'; end if;
  insert into public.room_players (room_id, user_id, nick) values (r.id, u, n); update public.rooms set updated_at = now() where id = r.id; return r.id;
end $$;
create function public.leave_room(p_room uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.rooms; h uuid;
begin
  select * into r from public.rooms where id = p_room for update; if not found or not public.is_member(p_room) then return; end if;
  if r.status = 'running' then update public.room_players set status = 'left', ready = false where room_id = p_room and user_id = auth.uid();
  else delete from public.room_players where room_id = p_room and user_id = auth.uid(); end if;
  if r.host_id = auth.uid() then
    select user_id into h from public.room_players where room_id = p_room and status <> 'left' and user_id <> auth.uid() order by joined_at limit 1;
    if h is not null then update public.rooms set host_id = h where id = p_room; elsif r.status = 'lobby' then delete from public.rooms where id = p_room; end if;
  end if;
end $$;
create function public.kick_player(p_room uuid, p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user = auth.uid() or not exists (select 1 from public.rooms where id = p_room and host_id = auth.uid()) then raise exception 'Tylko host może usuwać graczy'; end if;
  -- usuniecie czlonkostwa: panstwo przejmuje AI, a powrot jest mozliwy tylko na zasadach nowego gracza
  delete from public.room_players where room_id = p_room and user_id = p_user;
end $$;
create function public.lobby_ready(p_room uuid, p_ready boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select status from public.rooms where id = p_room) is distinct from 'lobby' then raise exception 'Rozgrywka już trwa'; end if;
  update public.room_players set ready = p_ready, last_seen = now() where room_id = p_room and user_id = auth.uid() and (country is not null or not p_ready); if not found then raise exception 'Najpierw wybierz państwo'; end if;
end $$;
create function public.update_room(p_room uuid, p_name text, p_scenario text, p_max int, p_private boolean, p_settings jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r public.rooms;
begin
  select * into r from public.rooms where id = p_room and host_id = auth.uid() and status = 'lobby' for update; if not found then raise exception 'Tylko host może zmieniać pokój przed startem'; end if;
  if p_max < (select count(*) from public.room_players where room_id = p_room) then raise exception 'W pokoju jest już więcej graczy'; end if;
  update public.rooms set name = trim(regexp_replace(p_name, '[<>[:cntrl:]]', '', 'g')), scenario = p_scenario, max_players = p_max, is_private = p_private, settings = public.clean_settings(p_settings), updated_at = now() where id = p_room;
  update public.room_players set ready = false, country = case when r.scenario = p_scenario and r.settings ->> 'countries' is not distinct from public.clean_settings(p_settings) ->> 'countries' then country end where room_id = p_room;
end $$;
create function public.heartbeat(p_room uuid) returns void language sql security definer set search_path = '' as $$
  update public.room_players set last_seen = now() where room_id = p_room and user_id = auth.uid()
$$;

-- ---------- tylko serwer (Edge Function) ----------
/** Zapis paczki rozkazow; blokada wiersza pokoju wyklucza wyscig z rozstrzyganiem tury. */
create function public.srv_add_orders(p_room uuid, p_turn int, p_user uuid, p_country text, p_orders jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.rooms;
begin
  select * into r from public.rooms where id = p_room for update;
  if r.status is distinct from 'running' or r.turn <> p_turn or r.resolving_at > now() - interval '40 seconds' then return false; end if;
  insert into public.game_orders (room_id, turn, user_id, country, client_id, command)
  select p_room, p_turn, p_user, p_country, (o ->> 'id')::uuid, o -> 'cmd' from jsonb_array_elements(p_orders) with ordinality t(o, n) order by n on conflict do nothing;
  update public.room_players set last_seen = now(), missed = 0, status = 'active' where room_id = p_room and user_id = p_user; return true;
end $$;
create function public.srv_claim_turn(p_room uuid, p_turn int) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.rooms set resolving_at = now() where id = p_room and turn = p_turn and status = 'running' and (resolving_at is null or resolving_at < now() - interval '40 seconds'); return found;
end $$;
create function public.srv_release_turn(p_room uuid, p_turn int) returns void language sql security definer set search_path = '' as $$ update public.rooms set resolving_at = null where id = p_room and turn = p_turn $$;
/** Atomowe przejscie do nastepnej tury. Drugie wywolanie dla tej samej tury nic nie zmieni. */
create function public.srv_commit_turn(p_room uuid, p_turn int, p_state json, p_summary jsonb, p_finished boolean, p_missed uuid[]) returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.rooms; lim int;
begin
  select * into r from public.rooms where id = p_room for update; if r.status is distinct from 'running' or r.turn <> p_turn then return false; end if;
  lim := coalesce((r.settings ->> 'turnLimit')::int, 0);
  update public.game_states set state = p_state, turn = p_turn + 1, updated_at = now() where room_id = p_room;
  insert into public.game_turns (room_id, turn, summary) values (p_room, p_turn, p_summary) on conflict do nothing;
  update public.room_players set missed = case when user_id = any (p_missed) then missed + 1 else 0 end, ready = false where room_id = p_room and status <> 'left';
  update public.room_players set status = 'ai' where room_id = p_room and status = 'active' and missed >= 3;
  update public.rooms set turn = p_turn + 1, resolving_at = null, extended = false, updated_at = now(), status = case when p_finished then 'finished' else 'running' end, deadline = case when lim > 0 and not p_finished then now() + make_interval(secs => lim) end where id = p_room; return true;
end $$;
create function public.srv_start_game(p_room uuid, p_state json) returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.rooms; lim int;
begin
  select * into r from public.rooms where id = p_room for update; if r.status is distinct from 'lobby' then return false; end if; lim := coalesce((r.settings ->> 'turnLimit')::int, 0);
  insert into public.game_states (room_id, turn, state) values (p_room, 1, p_state); update public.room_players set ready = false, last_seen = now() where room_id = p_room;
  update public.rooms set status = 'running', turn = 1, updated_at = now(), deadline = case when lim > 0 then now() + make_interval(secs => lim) end where id = p_room; return true;
end $$;
create function public.srv_extend(p_room uuid, p_turn int, p_secs int) returns boolean language plpgsql security definer set search_path = '' as $$
begin update public.rooms set deadline = now() + make_interval(secs => p_secs), extended = true where id = p_room and turn = p_turn and not extended and deadline <= now(); return found; end $$;

-- Uprawnienia do funkcji: domyslnie nic, potem jawna lista.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in (
    'clean_nick', 'on_new_user', 'set_nick', 'is_member', 'can_see_room', 'on_message', 'clean_settings', 'create_room', 'join_room', 'leave_room', 'kick_player', 'lobby_ready', 'update_room', 'heartbeat',
    'srv_add_orders', 'srv_claim_turn', 'srv_release_turn', 'srv_commit_turn', 'srv_start_game', 'srv_extend')
  loop execute format('revoke execute on function %s from public, anon, authenticated', f); end loop;
end $$;
grant execute on function public.is_member(uuid), public.can_see_room(uuid), public.set_nick(text), public.create_room(text, text, int, boolean, text, jsonb), public.join_room(text, text), public.leave_room(uuid), public.kick_player(uuid, uuid), public.lobby_ready(uuid, boolean), public.update_room(uuid, text, text, int, boolean, jsonb), public.heartbeat(uuid) to authenticated;
grant execute on function public.srv_add_orders(uuid, int, uuid, text, jsonb), public.srv_claim_turn(uuid, int), public.srv_release_turn(uuid, int), public.srv_commit_turn(uuid, int, json, jsonb, boolean, uuid[]), public.srv_start_game(uuid, json), public.srv_extend(uuid, int, int) to service_role;

-- Realtime: tylko lekkie tabele; stan gry klient pobiera po zmianie numeru tury.
alter table public.room_players replica identity full;
do $$ begin if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if; end $$;
alter publication supabase_realtime add table public.rooms, public.room_players, public.messages;
