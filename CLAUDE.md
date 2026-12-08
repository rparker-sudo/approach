# Approach Strength: instructions for Claude Code

Strength-training app for volleyball teams and, from 2.3.0, personal trainers with adult clients (Expo / React Native, web build first, Supabase). Read `AGENTS.md` for Expo rules.

**Live:** see the newest entry in `CHANGELOG.md` and `build-snapshot.md` §8. App on `app.approachstrength.com`; website `approachstrength.com` (repo `rparker-sudo/approachstrength-site`).

## Where the current task is
- The planning team's approved docs are read-only snapshots in `docs/`. Never edit `docs/`. If a doc looks wrong or two docs conflict in a way the hand-off doesn't settle, **stop and tell Ryan**.
- Each release's instructions (versions, build order, known conflicts, gates, stop rule) are in **`handoffs/<version>.md`**. Read the newest one before building. Past hand-offs stay there as history.
- Drafts for the planning team go in `proposals/`. Acceptance reports go in `reports/<version>-acceptance.md`.

## Team (use these instead of long chats)
- Agents in `.claude/agents/`: `product`, `ux`, `training`, `legal-check`, `coordinator`. They draft and check; they never replace Product, Training or Legal.
- Skills: `/handoff`, `/release-check`, `/training-research`, `/retro`.
- Standing rule (Ryan, Dec 8 2026): every release gets a training research proposal (`/training-research`). It is a proposal for the Training team; the catalog and schemes change only through approved `docs/content/`.

## Hard stops (any release)
- Any new table, column, server field or program JSON key that the hand-off doesn't list: stop and ask (G-5).
- No domain, DNS, repo-variable, Pages or Supabase setting changes. No website change unless the hand-off says so.
- No find-and-replace on legal wording in any script.
- No AI provider, SDK or call (TM-18). No analytics, ad, tracking SDK or new third-party service without planning approval.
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
