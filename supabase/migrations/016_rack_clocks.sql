-- Approach Strength 2.4.3 (founder override, Dec 1 2026): one shared rotation clock per rack when the coach's clock
-- isn't running. Safe to run more than once. Run after 015_coach_clears_live_progress.sql.
--
-- New table (G-5; approved by Ryan as founder on Dec 1 2026; listed for Legal in reports/v2.4.3-acceptance.md):
-- rack_clocks holds one row per team, day and rack position (the rack's sort order, which survives save_racks).
-- It stores only the clock: session id, round, rounds, seconds per rotation, rotate-at and ended-at. No user id, name,
-- level, load or result. The coach's clock (station_runs) wins on the phones whenever it runs for the session.
-- Athletes reach it only through my_rack_clock / save_my_rack_clock (their own rack); the team's coach reads all rows.
create table if not exists public.rack_clocks (
  team_id uuid not null references public.teams (id) on delete cascade,
  day date not null,
  rack_order smallint not null check (rack_order between 0 and 11),
  session_id text not null check (char_length(session_id) between 1 and 80),
  round smallint not null default 0 check (round between 0 and 143),
  rounds smallint not null check (rounds between 1 and 144),
  station_sec integer not null check (station_sec between 15 and 3600),
  rotate_at timestamptz not null,
  ended_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (team_id, day, rack_order)
);
alter table public.rack_clocks enable row level security;
drop policy if exists "coach reads rack clocks" on public.rack_clocks;
create policy "coach reads rack clocks" on public.rack_clocks
  for select to authenticated using (public.is_team_coach(team_id));
drop policy if exists "coach clears rack clocks" on public.rack_clocks;
create policy "coach clears rack clocks" on public.rack_clocks
  for delete to authenticated using (public.is_team_coach(team_id));
revoke all on public.rack_clocks from anon;
grant select, delete on public.rack_clocks to authenticated;

-- The caller's rack position on a team (null when they aren't on a rack).
create or replace function public.my_rack_order(t uuid) returns smallint
language sql stable security definer set search_path = public as $$
  select g.sort_order from rack_group_members me join rack_groups g on g.id = me.group_id
  where me.team_id = t and me.user_id = auth.uid() limit 1;
$$;

-- The caller's rack clock for a day.
create or replace function public.my_rack_clock(t uuid, d date)
returns table (session_id text, round smallint, rounds smallint, station_sec integer, rotate_at timestamptz, ended_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.session_id, c.round, c.rounds, c.station_sec, c.rotate_at, c.ended_at
  from rack_clocks c where c.team_id = t and c.day = d and c.rack_order = public.my_rack_order(t);
$$;

-- Start or change the caller's rack clock. only_if_absent: start it only when the rack has no clock yet today (the
-- first athlete to open the workout starts it for the rack).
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
        ended_at = excluded.ended_at, updated_at = now();
  end if;
end $$;

revoke execute on function public.my_rack_order(uuid) from public, anon;
revoke execute on function public.my_rack_clock(uuid, date) from public, anon;
revoke execute on function public.save_my_rack_clock(uuid, date, text, int, int, int, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.my_rack_order(uuid) to authenticated;
grant execute on function public.my_rack_clock(uuid, date) to authenticated;
grant execute on function public.save_my_rack_clock(uuid, date, text, int, int, int, timestamptz, timestamptz, boolean) to authenticated;
