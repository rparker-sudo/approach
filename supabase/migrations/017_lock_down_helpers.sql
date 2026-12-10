-- Approach Strength 017 (audit, Dec 1 2026): lock down helper functions that leaked minors' data.
-- 1. can_load_test answers only the athlete or the team's coach (it reveals a pain or run-down check-in).
-- 2. has_perm answers only the member, the team's coach or a teammate (it reveals parent-consent boxes).
-- 3. Helpers only definer functions use are no longer callable directly; no helper is callable by anon.
-- No table, column or data change. Safe to run more than once. Run after 016_rack_clocks.sql.
begin;

create or replace function public.has_perm(t uuid, u uuid, p text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case p
      when 'participation' then c_participation
      when 'checkins' then c_checkins
      when 'share_checkins' then c_checkins and c_share_checkins
      when 'boards' then c_participation and c_boards
      when 'attendance' then c_participation and c_attendance
      when 'testing' then c_participation and c_testing
      else false end
    from team_members where team_id = t and user_id = u
  ), false)
  -- 017: only the member, the team's coach or a teammate may ask (it reveals parent-consent boxes).
  and (u = auth.uid() or public.is_team_coach(t) or public.is_team_member(t));
$$;

create or replace function public.can_load_test(u uuid, d date, t uuid default null) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  minor boolean;
  team uuid := coalesce(t, public.lift_team_of(u));
  tm team_members;
begin
  if team is null then return false; end if;
  -- 017: only the athlete or the team's coach may ask (the answer reveals a pain or run-down check-in).
  if auth.uid() is distinct from u and not public.is_team_coach(team) then return false; end if;
  select * into tm from team_members where team_id = team and user_id = u;
  if not found then return false; end if;
  if not public.has_perm(team, u, 'testing') then return false; end if;
  if public.has_match_within_48h(u, d) or public.on_break(team, d) then return false; end if;
  -- Pain or "run down" check-in that day (any team): skip load tests.
  if exists (
    select 1 from readiness r where r.user_id = u and r.day = d
      and (r.pain or (r.sleep + r.energy + (6 - r.soreness)) / 3.0 <= 2 or r.soreness >= 4)
  ) then return false; end if;
  select coalesce(is_minor, true) into minor from profiles where id = u;
  if minor then
    -- The testing team's coach confirmed intermediate or advanced, and no other team's coach set beginner.
    if tm.level is null or tm.level < 2 or tm.level_set_by is null
       or tm.level_set_by is distinct from (select coach_id from teams where id = team) then
      return false;
    end if;
    if exists (select 1 from team_members o where o.user_id = u and o.team_id <> team
               and o.level = 1 and o.level_set_by is not null) then
      return false;
    end if;
  else
    -- Adults: self-reported levels count; the lower level across teams must be intermediate or above.
    if coalesce(public.resolve_level_of(u), 2) < 2 then return false; end if;
  end if;
  return true;
end $$;

revoke execute on function public.lift_team_of(uuid) from public, anon, authenticated;
revoke execute on function public.resolve_level_of(uuid) from public, anon, authenticated;
revoke execute on function public.has_match_within_48h(uuid, date) from public, anon, authenticated;
revoke execute on function public.on_break(uuid, date) from public, anon, authenticated;
-- Policies call these as the signed-in user, so authenticated keeps them; anon never.
revoke execute on function public.has_perm(uuid, uuid, text) from public, anon;
revoke execute on function public.on_boards(uuid, uuid) from public, anon;
revoke execute on function public.is_current_member(uuid, uuid) from public, anon;
revoke execute on function public.supervised(uuid, date) from public, anon;
grant execute on function public.has_perm(uuid, uuid, text) to authenticated;
grant execute on function public.on_boards(uuid, uuid) to authenticated;
grant execute on function public.is_current_member(uuid, uuid) to authenticated;
grant execute on function public.supervised(uuid, date) to authenticated;

commit;
