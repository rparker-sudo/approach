# Training presentation for 2.5.0 (P1–P5)
Owner: Training Content / Sports Science (02) · v1.0 · Approved by Ryan, Thu Dec 10, 2026
Source: `proposals/2.5.0-training.md` §1, with Ryan's answers in `proposals/2.5.0-README.md` (rounds 2 and 3). Spec: `docs/specs/v2.5.0.md` Part E.

**Display only.** Every item formats text the app already has. No new field, table or program JSON key; `resolveSession` output is unchanged (G-1); nothing goes on boards (G-4). No catalog, scheme, progression or youth-limit change (Part E only; the S1/S2 scheme changes are spec Part F, `adult-goals.md` v1.1). Sources are named in the proposal only, never in app copy. No medical, injury-prevention or results claim (G-6).

| # | What athletes and clients see | Rule |
|---|---|---|
| P1 | **"RPE 7 · about 3 reps left"**; ranges "RPE 6–7 · about 3–4 reps left"; lighter-week banner "effort tops out at RPE 6, about 4 reps left" | Mapping the app already uses: RPE 8 = about 2 left, RPE 7 = about 3, RPE 6 = about 4. Always "about"; never an exact count. |
| P2 | **"3 s down · 1 s pause · 1 s up"**; "3-0-1" → "3 s down · no pause · 1 s up" | "3-1-1" means down, pause, up in every doc that uses it (Ryan, Dec 10). The stored text stays as it is; only the display changes. |
| P3 | **"Max effort · every rep fast"** on power rows, with the explainer shown by default: "Move it as fast as you can. This is about speed, not the heaviest weight." | "Max effort" means max speed or intent, never max load (tagging-taxonomy). Power rows only. |
| P4 | One cue line stays visible while logging: the row's intent cue, else the catalog cue. Never behind a tap. | No new cue text in 2.5.0. |
| P5 | The target sits in each set row, prefilled: "Set 2 of 4 · 8–10 reps". | **No** per-set RPE logging (it would be new data about minors). |
