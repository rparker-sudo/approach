-- API/RLS checks for 2.4.3 Reset workout (migration 015). Run on a scratch Postgres after supabase-stub.sql + schema.sql
-- (or v1 + 002–015), as superuser. Each echo line says what to expect. Total expected errors: 0.
\set VERBOSITY terse
\pset footer off
insert into auth.users (id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000ca', '{"name":"Coach Alpha","role":"coach","birth_year":"1985","is_minor":"false","coach_terms_version":"2026-11-19"}'),
 ('00000000-0000-0000-0000-0000000000cb', '{"name":"Coach Bravo","role":"coach","birth_year":"1980","is_minor":"false","coach_terms_version":"2026-11-19"}'),
 ('00000000-0000-0000-0000-0000000000a1', '{"name":"Jordan Miller","role":"athlete","birth_year":"2010","is_minor":"true"}'),
 ('00000000-0000-0000-0000-0000000000a2', '{"name":"Ava Reed","role":"athlete","birth_year":"2010","is_minor":"true"}');
insert into teams (id, name, join_code, coach_id) values
 ('aaaaaaaa-0000-0000-0000-000000000001','School','AAA111','00000000-0000-0000-0000-0000000000ca'),
 ('bbbbbbbb-0000-0000-0000-000000000001','Club','BBB111','00000000-0000-0000-0000-0000000000cb');
create function pg_temp.u(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', x, false) $$;
\set A 'aaaaaaaa-0000-0000-0000-000000000001'
\set B 'bbbbbbbb-0000-0000-0000-000000000001'
\set CA '00000000-0000-0000-0000-0000000000ca'
\set CB '00000000-0000-0000-0000-0000000000cb'
\set J '00000000-0000-0000-0000-0000000000a1'
\set V '00000000-0000-0000-0000-0000000000a2'
set role authenticated;
select pg_temp.u(:'J'); select join_team('AAA111') is not null;
select pg_temp.u(:'V'); select join_team('AAA111') is not null;
select pg_temp.u(:'CA'); select record_consent(:'A', :'J', true, true, true, true, true, true);
select pg_temp.u(:'CA'); select record_consent(:'A', :'V', true, true, true, true, true, true);
select pg_temp.u(:'J'); insert into live_progress (team_id, day, sets_done, sets_total, status, state) values (:'A', current_date, 3, 16, 'in_progress', 'lifting');
select pg_temp.u(:'V'); insert into live_progress (team_id, day, sets_done, sets_total, status, state) values (:'A', current_date, 5, 16, 'in_progress', 'lifting');
select pg_temp.u(:'CA'); insert into station_runs (team_id, day, session_id, round, rounds, station_sec, transition_sec, rotate_at) values (:'A', current_date, 's1#A', 0, 4, 90, 0, now() + interval '90 seconds');

\echo == R1 an athlete cannot clear a teammate's live row (expect jordan_deleted 0, ava_rows 1)
select pg_temp.u(:'J');
with d as (delete from live_progress where user_id = :'V' returning 1) select count(*) as jordan_deleted from d;
reset role; select count(*) as ava_rows from live_progress where user_id = :'V'; set role authenticated;

\echo == R2 another team's coach cannot clear this team's live rows or run (expect 0 and 0)
select pg_temp.u(:'CB');
with d as (delete from live_progress where team_id = :'A' returning 1) select count(*) as bravo_live_deleted from d;
with d as (delete from station_runs where team_id = :'A' returning 1) select count(*) as bravo_run_deleted from d;

\echo == R3 the team's coach resets: today's run and every live row go (expect run 1, live 2, then 0 and 0 left)
select pg_temp.u(:'CA');
with d as (delete from station_runs where team_id = :'A' and day = current_date returning 1) select count(*) as run_deleted from d;
with d as (delete from live_progress where team_id = :'A' and day = current_date returning 1) select count(*) as live_deleted from d;
reset role;
select (select count(*) from live_progress where team_id = :'A') as live_left, (select count(*) from station_runs where team_id = :'A') as runs_left;

\echo == R4 the policy adds no column: live_progress still carries no level, load, RPE or result (expect 0 rows)
select column_name from information_schema.columns where table_schema = 'public' and table_name = 'live_progress'
  and column_name ~ '(level|weight|load|rpe|e1rm|pain|value)';
