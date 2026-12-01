-- Approach Strength 2.4.3 (founder request, Dec 1 2026): "Reset workout" on the Team screen.
-- Safe to run more than once. Run after 013_training_v3_p3.sql. (014 is held for the trainer AI assistant, not built.)
--
-- One RLS policy, no table or column change: a team's coach may delete that team's live_progress rows (the live board).
-- Athletes keep their own delete (policy "athlete clears live progress"); logged sets (workout_logs) are untouched.
-- station_runs already lets the coach delete (policy "coach runs stations", for all).
drop policy if exists "coach clears team live progress" on public.live_progress;
create policy "coach clears team live progress" on public.live_progress
  for delete to authenticated using (public.is_team_coach(team_id));
