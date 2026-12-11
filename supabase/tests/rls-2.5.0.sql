-- API/RLS checks for 2.5.0 (migration 018: Pause, daily racks with athlete picks, Rack size). Run on a scratch Postgres
-- after supabase-stub.sql + schema.sql (or v1 + 002–018), as superuser. Each echo line says what to expect.
-- Total expected errors: 8.
\set VERBOSITY terse
\pset footer off
insert into auth.users (id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000ca', '{"name":"Coach Alpha","role":"coach","birth_year":"1985","is_minor":"false","coach_terms_version":"2026-11-19"}'),
 ('00000000-0000-0000-0000-0000000000cb', '{"name":"Coach Bravo","role":"coach","birth_year":"1980","is_minor":"false","coach_terms_version":"2026-11-19"}'),
 ('00000000-0000-0000-0000-0000000000a1', '{"name":"Jordan Miller","role":"athlete","birth_year":"2010","is_minor":"true"}'),
 ('00000000-0000-0000-0000-0000000000a2', '{"name":"Ava Reed","role":"athlete","birth_year":"2010","is_minor":"true"}'),
 ('00000000-0000-0000-0000-0000000000a3', '{"name":"Riley Kim","role":"athlete","birth_year":"2010","is_minor":"true"}'),
 ('00000000-0000-0000-0000-0000000000a4', '{"name":"Sam Ortiz","role":"athlete","birth_year":"2010","is_minor":"true"}'),
 ('00000000-0000-0000-0000-0000000000a5', '{"name":"Noor Ali","role":"athlete","birth_year":"2010","is_minor":"true"}');
insert into teams (id, name, join_code, coach_id) values
 ('aaaaaaaa-0000-0000-0000-000000000001','School','AAA111','00000000-0000-0000-0000-0000000000ca'),
 ('bbbbbbbb-0000-0000-0000-000000000001','Club','BBB111','00000000-0000-0000-0000-0000000000cb');
create function pg_temp.u(x text) returns void language sql as $$ select set_config('request.jwt.claim.sub', x, false) $$;
\set A 'aaaaaaaa-0000-0000-0000-000000000001'
\set CA '00000000-0000-0000-0000-0000000000ca'
\set CB '00000000-0000-0000-0000-0000000000cb'
\set J '00000000-0000-0000-0000-0000000000a1'
\set V '00000000-0000-0000-0000-0000000000a2'
\set R '00000000-0000-0000-0000-0000000000a3'
\set S '00000000-0000-0000-0000-0000000000a4'
\set N '00000000-0000-0000-0000-0000000000a5'
set role authenticated;
select pg_temp.u(:'J'); select join_team('AAA111') is not null;
select pg_temp.u(:'V'); select join_team('AAA111') is not null;
select pg_temp.u(:'R'); select join_team('AAA111') is not null;
select pg_temp.u(:'S'); select join_team('AAA111') is not null;
select pg_temp.u(:'N'); select join_team('AAA111') is not null;
-- Jordan, Ava, Sam: full consent. Riley: participation only (no boards box). Noor: no consent recorded.
select pg_temp.u(:'CA'); select record_consent(:'A', :'J', true, true, true, true, true, true);
select pg_temp.u(:'CA'); select record_consent(:'A', :'V', true, true, true, true, true, true);
select pg_temp.u(:'CA'); select record_consent(:'A', :'S', true, true, true, true, true, true);
select pg_temp.u(:'CA'); select record_consent(:'A', :'R', true, false, false, false, false, false);

\echo == C1 racks saved before 2.5.0 (no day) and yesterdays racks: names carry, members dont
reset role;
insert into rack_groups (id, team_id, name, sort_order, day, max_size) values
 ('cccccccc-0000-0000-0000-000000000001', :'A', 'Old rack', 0, null, null),
 ('cccccccc-0000-0000-0000-000000000002', :'A', 'Squat', 0, current_date - 1, 2),
 ('cccccccc-0000-0000-0000-000000000003', :'A', 'Bench', 1, current_date - 1, null);
insert into rack_group_members (group_id, user_id, team_id) values ('cccccccc-0000-0000-0000-000000000002', :'J', :'A');
set role authenticated;
\echo   (expect 2 rows today: Squat size 2, Bench size 4 (team default), 0 members each)
select pg_temp.u(:'V'); select rack_name, sort_order, rack_size, members, mine from rack_counts(:'A', current_date);
\echo   (expect 3 and 1: an athletes call copies names but never deletes past days)
reset role;
select count(*) as past_groups from rack_groups where team_id = :'A' and (day is null or day < current_date);
select count(*) as past_members from rack_group_members m join rack_groups g on g.id = m.group_id where g.team_id = :'A' and g.day < current_date;
set role authenticated;
select pg_temp.u(:'CA'); select count(*) as coach_sees from rack_counts(:'A', current_date);
\echo   (expect 0: the coachs call deletes yesterdays and the pre-2.5.0 racks and their members)
reset role;
select count(*) as past_groups from rack_groups where team_id = :'A' and (day is null or day < current_date);
select count(*) as past_members from rack_group_members m join rack_groups g on g.id = m.group_id where g.team_id = :'A' and g.day < current_date;
set role authenticated;

\echo == C2 picks: under size works; a full rack is rejected (expect 1 error "Rack full.")
select pg_temp.u(:'J'); select pick_my_rack(:'A', (select group_id from rack_counts(:'A', current_date) where rack_name = 'Squat'));
select pg_temp.u(:'V'); select pick_my_rack(:'A', (select group_id from rack_counts(:'A', current_date) where rack_name = 'Squat'));
select pg_temp.u(:'S'); select pick_my_rack(:'A', (select group_id from rack_counts(:'A', current_date) where rack_name = 'Squat'));
\echo   (expect Squat 2 members, Jordan sees mine t)
select pg_temp.u(:'J'); select rack_name, members, mine from rack_counts(:'A', current_date) order by sort_order;

\echo == C1b an athlete phone a day ahead never wipes today (expect Squat 2 members, Bench 0)
select pg_temp.u(:'S'); select count(*) >= 0 as ok from rack_counts(:'A', current_date + 1);
select pg_temp.u(:'J'); select rack_name, members from rack_counts(:'A', current_date) order by sort_order;

\echo == C3 change: picking another rack moves the athlete (expect Jordan on Bench, Squat 1)
select pg_temp.u(:'J'); select pick_my_rack(:'A', (select group_id from rack_counts(:'A', current_date) where rack_name = 'Bench'));
select rack_name, members, mine from rack_counts(:'A', current_date) order by sort_order;
select rack_name from my_rack(:'A', current_date);

\echo == C4 names follow the board-name rules (expect Bench {Jordan M.,Athlete} after Riley picks: Riley has no boards box)
select pg_temp.u(:'R'); select pick_my_rack(:'A', (select group_id from rack_counts(:'A', current_date) where rack_name = 'Bench'));
select pg_temp.u(:'V'); select rack_name, names from rack_counts(:'A', current_date) order by sort_order;

\echo == C5 consent not recorded: no pick (expect 1 error "Your coach will place you.")
select pg_temp.u(:'N'); select pick_my_rack(:'A', (select group_id from rack_counts(:'A', current_date) where rack_name = 'Bench'));

\echo == C6 outsiders: another teams coach cant read or pick (expect 2 errors "Not on this team.")
select pg_temp.u(:'CB'); select count(*) from rack_counts(:'A', current_date);
select pg_temp.u(:'CB'); select pick_my_rack(:'A', (select id from rack_groups limit 1));

\echo == C7 the coach is never limited by Rack size; save_racks replaces only today (expect Squat 3 members, size 2)
select pg_temp.u(:'CA'); select save_racks(:'A', jsonb_build_array(
  jsonb_build_object('name', 'Squat', 'size', 2, 'users', jsonb_build_array(:'J', :'V', :'S')),
  jsonb_build_object('name', 'Bench', 'users', jsonb_build_array(:'R'))), current_date);
select rack_name, rack_size, members from rack_counts(:'A', current_date) order by sort_order;

\echo == C8 team default Rack size: 1–6 only (expect 1 check error), then 5 applies to racks without their own size
select pg_temp.u(:'CA'); update teams set rack_size = 7 where id = :'A';
update teams set rack_size = 5 where id = :'A';
select rack_name, rack_size from rack_counts(:'A', current_date) order by sort_order;

\echo == C9 load-test day: default 3 for racks without their own size (expect Bench 3, Squat 2)
reset role; insert into test_sessions (team_id, day, coach_id, battery) values (:'A', current_date, :'CA', 'full'); update teams set rack_size = null where id = :'A';
set role authenticated;
select pg_temp.u(:'CA'); select rack_name, rack_size from rack_counts(:'A', current_date) order by sort_order;

\echo == A1 picking closes at Start (expect 1 error "Racks are set for today.")
select pg_temp.u(:'CA'); insert into station_runs (team_id, day, session_id, rounds, station_sec, rotate_at) values (:'A', current_date, 's1', 3, 300, now() + interval '5 minutes');
select pg_temp.u(:'R'); select pick_my_rack(:'A', (select group_id from rack_counts(:'A', current_date) where rack_name = 'Bench'));

\echo == A2 Pause: the coach pauses the room clock and every rack clock (expect paused t, then 1 rack clock row paused)
select pg_temp.u(:'J'); select save_my_rack_clock(:'A', current_date, 's1', 0, 3, 300, now() + interval '4 minutes', null, true);
select pg_temp.u(:'CA'); update station_runs set paused_at = now() where team_id = :'A' and day = current_date;
update rack_clocks set paused_at = now() where team_id = :'A' and day = current_date;
select paused_at is not null as paused from station_runs where team_id = :'A' and day = current_date;
select count(*) as paused_racks from rack_clocks where team_id = :'A' and day = current_date and paused_at is not null;

\echo == A3 while paused an athlete cant move or unpause the rack clock (expect rotate_at unchanged t, still paused t)
select pg_temp.u(:'J'); create temp table before_at as select rotate_at from my_rack_clock(:'A', current_date);
select save_my_rack_clock(:'A', current_date, 's1', 1, 3, 300, now() + interval '9 minutes', null, false);
select (select rotate_at from my_rack_clock(:'A', current_date)) = (select rotate_at from before_at) as unchanged,
       (select paused_at is not null from my_rack_clock(:'A', current_date)) as still_paused;

\echo == A4 athletes cant write rack clocks or the room clock directly (expect 0 rows changed twice, no error)
select pg_temp.u(:'J'); update rack_clocks set paused_at = null where team_id = :'A';
update station_runs set paused_at = null where team_id = :'A';
reset role; select count(*) as still_paused from rack_clocks where team_id = :'A' and paused_at is not null; set role authenticated;

\echo == A5 another teams coach cant pause this teams rack clocks (expect 0 rows changed, still 1 paused)
select pg_temp.u(:'CB'); update rack_clocks set paused_at = null where team_id = :'A';
reset role; select count(*) as still_paused from rack_clocks where team_id = :'A' and paused_at is not null; set role authenticated;

\echo == A6 Resume: the coach moves rotate_at forward and clears the pause; then athletes may change the clock again
select pg_temp.u(:'CA'); update rack_clocks set rotate_at = rotate_at + (now() - paused_at), paused_at = null where team_id = :'A' and day = current_date;
select pg_temp.u(:'J'); select save_my_rack_clock(:'A', current_date, 's1', 1, 3, 300, now() + interval '9 minutes', null, false);
select round as round_after_resume from my_rack_clock(:'A', current_date);

\echo == A7 athletes still cant read other racks clocks or the coach columns directly (expect 0 rows)
select pg_temp.u(:'V'); select count(*) from rack_clocks;

\echo == D1 day range: a far day is rejected (expect 2 errors "That day is out of range.")
select pg_temp.u(:'CA'); select count(*) from rack_counts(:'A', current_date + 5);
select pg_temp.u(:'CA'); select save_racks(:'A', '[]'::jsonb, current_date - 5);

\echo == D2 anon cant call any rack function (expect all f; checked with has_function_privilege, no errors)
reset role;
select has_function_privilege('anon', 'public.rack_counts(uuid, date)', 'execute') as anon_counts,
       has_function_privilege('anon', 'public.pick_my_rack(uuid, uuid)', 'execute') as anon_pick,
       has_function_privilege('anon', 'public.save_racks(uuid, jsonb, date)', 'execute') as anon_save,
       has_function_privilege('anon', 'public.my_rack(uuid, date)', 'execute') as anon_my;
