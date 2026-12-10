-- API checks for 017 (helper lock-down). Run on a scratch Postgres after supabase-stub.sql + schema.sql
-- (or v1 + 002–017), as superuser. Each echo line says what to expect. Total expected errors: 6 (the "permission denied" lines).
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
\set CA '00000000-0000-0000-0000-0000000000ca'
\set CB '00000000-0000-0000-0000-0000000000cb'
\set J '00000000-0000-0000-0000-0000000000a1'
\set V '00000000-0000-0000-0000-0000000000a2'
set role authenticated;
select pg_temp.u(:'J'); select join_team('AAA111') is not null;
select pg_temp.u(:'V'); select join_team('AAA111') is not null;
select pg_temp.u(:'CA'); select record_consent(:'A', :'J', true, true, true, true, true, true);
select pg_temp.u(:'CA'); select set_member_level(:'A', :'J', 3::smallint);
select pg_temp.u(:'J'); insert into readiness (team_id, day, sleep, soreness, energy, pain) values (:'A', current_date, 4, 2, 4, false);

\echo == L1 can_load_test: the athlete and the team's coach still get an answer (expect jordan_self t, coach t)
select pg_temp.u(:'J'); select public.can_load_test(:'J', current_date, :'A') as jordan_self;
select pg_temp.u(:'CA'); select public.can_load_test(:'J', current_date, :'A') as coach;

\echo == L2 can_load_test: a teammate and another team's coach always get false (expect ava f, bravo f)
select pg_temp.u(:'V'); select public.can_load_test(:'J', current_date, :'A') as ava;
select pg_temp.u(:'CB'); select public.can_load_test(:'J', current_date, :'A') as bravo;

\echo == L3 has_perm: outsiders get false, the team still gets the truth (expect bravo f, jordan t, ava t, coach t)
select pg_temp.u(:'CB'); select public.has_perm(:'A', :'J', 'testing') as bravo;
select pg_temp.u(:'J'); select public.has_perm(:'A', :'J', 'testing') as jordan;
select pg_temp.u(:'V'); select public.has_perm(:'A', :'J', 'boards') as ava;
select pg_temp.u(:'CA'); select public.has_perm(:'A', :'J', 'testing') as coach;

\echo == L4 signed in: definer-only helpers are not callable (expect 4 permission denied errors)
select pg_temp.u(:'V');
select public.lift_team_of(:'J');
select public.resolve_level_of(:'J');
select public.has_match_within_48h(:'J', current_date);
select public.on_break(:'A', current_date);

\echo == L5 anon: policy helpers are not callable (expect 2 permission denied errors)
reset role; set role anon; select pg_temp.u('');
select public.has_perm(:'A', :'J', 'testing');
select public.is_current_member(:'A', :'J');

\echo == L6 the app's own paths still work: coach testing screen, athlete check-in, board (expect eligible t, 1 row, members >= 1)
reset role; set role authenticated;
select pg_temp.u(:'CA'); select eligible from testing_eligibility(:'A', current_date) where user_id = :'J';
select pg_temp.u(:'J'); select count(*) as my_checkins from readiness where user_id = :'J' and day = current_date;
select pg_temp.u(:'V'); select count(*) >= 1 as members from board_members(:'A');
