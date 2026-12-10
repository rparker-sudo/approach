---
name: retro
description: After a release ships, turn what went wrong or took too long into small edits to the agents, skills and CLAUDE.md, so the setup improves each release. Use when Ryan says "retro" or after a deploy is approved.
---

1. Read `reports/<version>-acceptance.md`, the `CHANGELOG.md` entry, and `git log` for the release branch. Note failures, rework, founder overrides, and anything the docs had to settle twice.
2. For each lesson, draft the smallest edit that would have prevented it, in one of:
   - `.claude/agents/*.md` (a role missed something)
   - `.claude/skills/*/SKILL.md` (a process step was missing)
   - `CLAUDE.md` (a standing rule)
   - a script in `scripts/checks/` (a check a model did by reading)
3. Prefer deleting stale lines over adding new ones. Keep `CLAUDE.md` under 60 lines.
4. Show Ryan the edits as a list: lesson, file, change. Apply only what he approves. Don't commit.
