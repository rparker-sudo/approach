-- Approach Strength 2.5.0 (docs/specs/v2.5.0.md §Data, approved by Ryan Dec 9–10 2026; compliance § 2.5.0 rulings).
-- Pause (Part A), daily racks with athlete picks and Rack size (Part C). Safe to run more than once. Run after 017.
--
-- New server data (exactly spec §Data 1–8, plus the coach update policy on rack_clocks Ryan approved Dec 10):
--   1 station_runs.paused_at   2 rack_clocks.paused_at   3 rack_groups.day   4 rack_groups.max_size
--   5 teams.rack_size          6 pick_my_rack(t, group_id)   7 rack_counts(t, d)   8 day-aware save_racks, my_rack
-- Nothing about Who's here is stored. A pick never marks attendance. Past-day rack membership (picks and the
-- coach's placements) is never shown and is deleted on the coach's next rack call (Ryan, Dec 10: no scheduled job).
begin;

-- ---------- 1, 2: Pause ----------
alter table public.station_runs add column if not exists paused_at timestamptz;
alter table public.rack_clocks add column if not exists paused_at timestamptz;

-- The coach's Pause and Resume move every rack clock of the team (Legal ruling Dec 9; policy approved Dec 10).
drop policy if exists "coach moves rack clocks" on public.rack_clocks;
create policy "coach moves rack clocks" on public.rack_clocks
  for update to authenticated using (public.is_team_coach(team_id)) with check (public.is_team_coach(team_id));
grant update (rotate_at, paused_at, updated_at) on public.rack_clocks to authenticated;

-- ---------- 3, 4, 5: daily racks and Rack size ----------
alter table public.rack_groups add column if not exists day date;
alter table public.rack_groups add column if not exists max_size smallint;
alter table public.rack_groups drop constraint if exists rack_groups_max_size_check;
alter table public.rack_groups add constraint rack_groups_max_size_check check (max_size is null or max_size between 1 and 6);
create index if not exists rack_groups_team_day on public.rack_groups (team_id, day, sort_order);

alter table public.teams add column if not exists rack_size smallint;
alter table public.teams drop constraint if exists teams_rack_size_check;
alter table public.teams add constraint teams_rack_size_check check (rack_size is null or rack_size between 1 and 6);
grant select (rack_size) on public.teams to authenticated;
grant update (rack_size) on public.teams to authenticated;

-- ---------- 7: rack_counts. Also the day's first rack call: past days go, today's empty racks come from the last names ----------
-- Returns today's racks with Rack size, count and names under the board-name rules (consented and not hidden: board
-- name; anyone else "Athlete"). Lists only athletes on a rack: never the unplaced, a roster total or an unplaced count.
-- Rack size: the rack's own size, else 3 on a load-test day (supervised), else the team default, else 4.
drop function if exists public.rack_counts(uuid, date);
create function public.rack_counts(t uuid, d date)
returns table (group_id uuid, rack_name text, sort_order smallint, rack_size smallint, members int, names text[], mine boolean)
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
declare last_day date;
begin
  if auth.uid() is null or not (public.is_team_coach(t) or public.is_team_member(t)) then
    raise exception 'Not on this team.';
  end if;
  if d < current_date - 1 or d > current_date + 1 then raise exception 'That day is out of range.'; end if;
  -- One roll per team at a time.
  perform pg_advisory_xact_lock(hashtext('racks:' || t::text));
  if not exists (select 1 from rack_groups g where g.team_id = t and g.day = d) then
    select g.day into last_day from rack_groups g where g.team_id = t and (g.day is null or g.day < d)
      order by g.day desc nulls last limit 1;
    if found then
      insert into rack_groups (team_id, name, sort_order, max_size, day, created_by)
        select g.team_id, g.name, g.sort_order, g.max_size, d, null from rack_groups g
        where g.team_id = t and g.day is not distinct from last_day;
    end if;
  end if;
  -- Past days (and racks saved before 2.5.0) go, with their members, on the coach's calls only (Ryan, Dec 10): the server
  -- can't tell a team's local day from a phone with the wrong date, and an athlete's "tomorrow" must not wipe today.
  if public.is_team_coach(t) then
    delete from rack_groups g where g.team_id = t and (g.day is null or g.day < d);
  end if;
  return query
    select g.id, g.name, g.sort_order,
      coalesce(g.max_size, case when public.supervised(t, d) then 3 else coalesce(tm.rack_size, 4) end)::smallint,
      (select count(*)::int from rack_group_members o where o.group_id = g.id),
      (select array_agg(case when public.on_boards(t, o.user_id) then coalesce(public.board_name(p.name, p.board_name_mode), 'Athlete') else 'Athlete' end
              order by p.name)
       from rack_group_members o join profiles p on p.id = o.user_id where o.group_id = g.id),
      exists (select 1 from rack_group_members o where o.group_id = g.id and o.user_id = auth.uid())
    from rack_groups g join teams tm on tm.id = g.team_id
    where g.team_id = t and g.day = d
    order by g.sort_order;
end $$;

-- ---------- 6: pick_my_rack. The athlete picks (or changes) their rack for the rack's day ----------
-- Rejected when: not a current member, parent consent not recorded (participation), the coach has started the
-- rotation or stations clock that day (picking closes at Start), or the rack is full. Locks the rack, so two athletes
-- racing for the last place leave one rejected. The coach is never limited by Rack size (save_racks).
drop function if exists public.pick_my_rack(uuid, uuid);
create function public.pick_my_rack(t uuid, group_id uuid) returns void
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  g rack_groups;
  size smallint;
  taken int;
begin
  if auth.uid() is null or not public.is_current_member(t, auth.uid()) then raise exception 'Not on this team.'; end if;
  if not public.has_perm(t, auth.uid(), 'participation') then raise exception 'Your coach will place you.'; end if;
  select * into g from rack_groups r where r.id = pick_my_rack.group_id and r.team_id = t for update;
  if not found or g.day is null then raise exception 'That rack is gone. Pick another.'; end if;
  if g.day < current_date - 1 or g.day > current_date + 1 then raise exception 'That day is out of range.'; end if;
  if exists (select 1 from station_runs s where s.team_id = t and s.day = g.day) then
    raise exception 'Racks are set for today.';
  end if;
  size := coalesce(g.max_size, case when public.supervised(t, g.day) then 3
                                    else coalesce((select rack_size from teams where id = t), 4) end);
  select count(*) into taken from rack_group_members o where o.group_id = g.id and o.user_id <> auth.uid();
  if taken >= size then raise exception 'Rack full.'; end if;
  delete from rack_group_members where team_id = t and user_id = auth.uid();
  insert into rack_group_members (group_id, user_id, team_id) values (g.id, auth.uid(), t);
end $$;

-- ---------- 8: save_racks, day-aware. The coach saves the day's racks (names, sizes, members) ----------
-- racks: [{ name, size, users: [uuid] }]. Replaces that day's racks only. Rack size never limits the coach.
drop function if exists public.save_racks(uuid, jsonb);
drop function if exists public.save_racks(uuid, jsonb, date);
create function public.save_racks(t uuid, racks jsonb, d date) returns void
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  i int := 0;
  gid uuid;
  sz int;
begin
  if auth.uid() is null or not public.is_team_coach(t) then raise exception 'Only the team coach can change racks.'; end if;
  if d < current_date - 1 or d > current_date + 1 then raise exception 'That day is out of range.'; end if;
  perform 1 from public.rack_counts(t, d);  -- the day's roll (past days go)
  delete from rack_groups where team_id = t and day = d;
  for r in select * from jsonb_array_elements(coalesce(racks, '[]'::jsonb)) loop
    sz := nullif(r->>'size', '')::int;
    if sz is not null and (sz < 1 or sz > 6) then sz := null; end if;
    insert into rack_groups (team_id, name, sort_order, max_size, day)
      values (t, left(coalesce(nullif(trim(r->>'name'), ''), 'Rack ' || (i + 1)), 20), i, sz, d)
      returning id into gid;
    insert into rack_group_members (group_id, user_id, team_id)
      select gid, u::uuid, t from jsonb_array_elements_text(coalesce(r->'users', '[]'::jsonb)) u
      where public.is_current_member(t, u::uuid)
      on conflict (team_id, user_id) do nothing;
    i := i + 1;
  end loop;
end $$;

-- ---------- 8: my_rack, day-aware ----------
drop function if exists public.my_rack(uuid);
drop function if exists public.my_rack(uuid, date);
create function public.my_rack(t uuid, d date)
returns table (group_id uuid, rack_name text, partners int, partner_names text[], others int, my_index int)
language sql stable security definer set search_path = public as $$
  select g.id, g.name,
    (select count(*)::int from rack_group_members o where o.group_id = g.id and o.user_id <> auth.uid()),
    case when public.rack_partner_names() then
      (select array_agg(public.board_name(p.name, p.board_name_mode) order by p.name)
       from rack_group_members o join profiles p on p.id = o.user_id
       where o.group_id = g.id and o.user_id <> auth.uid() and public.on_boards(t, o.user_id))
    end,
    case when public.rack_partner_names() then
      (select count(*)::int from rack_group_members o
       where o.group_id = g.id and o.user_id <> auth.uid() and not public.on_boards(t, o.user_id))
    end,
    (select count(*)::int from rack_group_members o where o.group_id = g.id and o.user_id::text < auth.uid()::text)
  from rack_group_members me join rack_groups g on g.id = me.group_id
  where me.team_id = t and me.user_id = auth.uid() and g.day = d;
$$;

-- ---------- Rack clocks under Pause (existing functions, now day- and pause-aware) ----------
-- The caller's rack position today (racks are daily from 2.5.0; racks saved before 2.5.0 have no day and don't count).
create or replace function public.my_rack_order(t uuid) returns smallint
language sql stable security definer set search_path = public as $$
  select g.sort_order from rack_group_members me join rack_groups g on g.id = me.group_id
  where me.team_id = t and me.user_id = auth.uid() and g.day between current_date - 1 and current_date + 1
  order by g.day desc limit 1;
$$;

drop function if exists public.my_rack_clock(uuid, date);
create function public.my_rack_clock(t uuid, d date)
returns table (session_id text, round smallint, rounds smallint, station_sec integer, rotate_at timestamptz, ended_at timestamptz, paused_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.session_id, c.round, c.rounds, c.station_sec, c.rotate_at, c.ended_at, c.paused_at
  from rack_clocks c where c.team_id = t and c.day = d and c.rack_order = public.my_rack_order(t);
$$;

-- An athlete's phone can't move or unpause a paused rack clock (the coach's Pause wins; Part A).
create or replace function public.save_my_rack_clock(t uuid, d date, s text, r int, n int, sec int, at timestamptz, ended timestamptz, only_if_absent boolean)
returns void language plpgsql security definer set search_path = public as $$
declare k smallint := public.my_rack_order(t);
begin
  if auth.uid() is null or k is null then raise exception 'You are not on a rack.'; end if;
  if d < current_date - 1 or d > current_date + 1 then raise exception 'That day is out of range.'; end if;
  if only_if_absent then
    insert into rack_clocks (team_id, day, rack_order, session_id, round, rounds, station_sec, rotate_at, ended_at)
      values (t, d, k, s, r, n, sec, at, ended) on conflict (team_id, day, rack_order) do nothing;
  else
    insert into rack_clocks (team_id, day, rack_order, session_id, round, rounds, station_sec, rotate_at, ended_at)
      values (t, d, k, s, r, n, sec, at, ended)
      on conflict (team_id, day, rack_order) do update set session_id = excluded.session_id, round = excluded.round,
        rounds = excluded.rounds, station_sec = excluded.station_sec, rotate_at = excluded.rotate_at,
        ended_at = excluded.ended_at, updated_at = now()
      where rack_clocks.paused_at is null;
  end if;
end $$;

-- ---------- Who can call what (team members only; never anon) ----------
revoke execute on function public.rack_counts(uuid, date) from public, anon;
revoke execute on function public.pick_my_rack(uuid, uuid) from public, anon;
revoke execute on function public.save_racks(uuid, jsonb, date) from public, anon;
revoke execute on function public.my_rack(uuid, date) from public, anon;
revoke execute on function public.my_rack_clock(uuid, date) from public, anon;
revoke execute on function public.save_my_rack_clock(uuid, date, text, int, int, int, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.rack_counts(uuid, date) to authenticated;
grant execute on function public.pick_my_rack(uuid, uuid) to authenticated;
grant execute on function public.save_racks(uuid, jsonb, date) to authenticated;
grant execute on function public.my_rack(uuid, date) to authenticated;
grant execute on function public.my_rack_clock(uuid, date) to authenticated;
grant execute on function public.save_my_rack_clock(uuid, date, text, int, int, int, timestamptz, timestamptz, boolean) to authenticated;

commit;
