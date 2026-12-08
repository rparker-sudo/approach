---
name: release-check
description: Run every check a release must pass and write the acceptance report. Use before asking Ryan to approve a deploy, or when he asks "is it ready" or "run the checks".
---

1. Run, and keep only failures and a pass count from each output:
   - `npx tsc --noEmit`
   - `npx expo lint`
   - `npm run build:web`
   - `bash scripts/checks/run-all.sh`
   - the SQL suites and browser suites the previous `reports/` acceptance file lists.
2. Run the claim-word search the previous acceptance file uses, including "durability", on all built strings.
3. Run the `legal-check` agent on this release's new strings and data.
4. Write `reports/<version>-acceptance.md`: one row per spec criterion and per earlier check, pass / fail / partial / not run, with evidence. A suite whose runner is missing is "not run" with the reason, never a pass.
5. Apply the stop rule in `CLAUDE.md`. Tell Ryan: ready or not, and each failure in one line.
