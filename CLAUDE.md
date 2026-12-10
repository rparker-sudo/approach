# Approach Strength: instructions for Claude Code

Strength-training app for volleyball teams and, from 2.3.0, personal trainers with adult clients (Expo / React Native, web build first, Supabase). Read `AGENTS.md` for Expo rules.

**Live:** see the newest entry in `CHANGELOG.md` and `build-snapshot.md` §8. App on `app.approachstrength.com`; website `approachstrength.com` (repo `rparker-sudo/approachstrength-site`).

## How a release works (all in Claude Code; Ryan approves)
There is no separate planning team. Ryan decides everything; the agents only advise, each in its own area.
1. **Plan:** `/next-update <version>` drafts the spec, flows, training proposal and a compliance pre-check in `proposals/`, then asks Ryan every open question.
2. **Approve:** once Ryan has answered, write the approved docs into `docs/` and the build instructions into `handoffs/<version>.md`. Each changed doc's header says "Approved by Ryan, <date>".
3. **Build:** read the newest `handoffs/<version>.md` first. Build only what it lists.
4. **Accept:** `/release-check` writes `reports/<version>-acceptance.md`. After deploy, `/retro`.

## docs/
- `docs/` is the approved record. Change it only to write what Ryan approved in this chat, never to make the code pass or to settle a conflict yourself.
- If a doc looks wrong or two docs conflict in a way the hand-off doesn't settle, **stop and ask Ryan**.
- `legal-check` is a pre-check, not a lawyer. Anything it marks "ask Ryan" is a Legal question for Ryan; for new data about minors, remind him he may want a lawyer to look.

## Agents and skills
- Agents in `.claude/agents/`: `product`, `ux`, `training`, `legal-check`, `coordinator`. Each advises only in its area (product scope, screens and copy, training evidence, compliance, hand-off consistency), gives a recommendation, and never decides.
- Skills: `/next-update`, `/release-check`, `/training-research`, `/retro`.
- Standing rule (Ryan, Dec 8 2026): every release gets a training research proposal (`/training-research`). The catalog and schemes change only when Ryan approves the proposal and it is written into `docs/content/`.

## Hard stops (any release)
- Any new table, column, server field or program JSON key that the hand-off doesn't list: stop and ask Ryan (G-5).
- No domain, DNS, repo-variable, Pages or Supabase setting changes. No website change unless the hand-off says so.
- No find-and-replace on legal wording in any script.
- No AI provider, SDK or call (TM-18). No analytics, ad, tracking SDK or new third-party service without Ryan's approval.
- A general team never accepts a minor (compliance T1). Another team's events never show to a coach.
- Who's here is never sent to the server or written to `attendance`; absence never shows to athletes, teammates or the board; no screen calls it "check-in".
- Nothing new on boards: `SessionSummary` and `CoachingNote` are never imported under `src/app/board/` or the effort board.

## Always
- Every session an athlete or client sees goes through `resolveSession` (G-1). Individual-only data stays on the device (G-3).
- Boards never show weights, loads, RPE, percentages, lift test results, estimated maxes, check-ins, pain, bodyweight, nutrition, experience level, cues, week notes or "your version" (G-4).
- No medical, injury-prevention, treatment or guaranteed-results claims (G-6). The claim-word search includes "durability".
- Keep `local.ts` (demo mode) in step with `supabase.ts`.
- Earlier checks still pass. Run `npx tsc --noEmit`, `npx expo lint` and `npm run build:web` before calling anything done; a check that doesn't run counts as a failure.
- Deploy only after Ryan approves the acceptance report. Ryan pushes `main` and tags from his Mac.

## Folders and git
- Work only in `~/Projects/approach` (GitHub `rparker-sudo/approach`). `~/Downloads/approach-2.0` is an old copy: never work there.
- Don't commit `.claude/settings.local.json`. A name that is both a branch and a tag: use `refs/tags/<name>` for the tag.
