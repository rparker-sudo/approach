---
name: next-update
description: Plan the next release from Ryan's requests, get his answers, and write the approved docs and hand-off. Use when Ryan says "start the next update", "write the hand-off", or gives a list of requests for the next version.
---

Arguments: the version (for example 2.4.5) and Ryan's requests, if he gave them here.

1. **Draft.** Run the `product` agent on the requests and, if any request changes what users see, the `ux` agent, in parallel. Run the `training` agent for this version (standing rule). Then run `legal-check` on `proposals/<version>-*`.
2. **Ask.** Collect every open question from the drafts (Product, Training, Legal, naming conflicts between drafts). Ask Ryan with AskUserQuestion, four at a time, recommended option first, each question standing on its own. Explain any he asks about before moving on. Record his answers with the date in `proposals/<version>-README.md`.
3. **Write the approved docs.** Only after every question is answered: write `docs/specs/v<version>.md`, the flows into `docs/design/`, compliance rulings into `docs/compliance.md`, approved training rows into `docs/content/`. Each changed doc's header: "Approved by Ryan, <date>". Write only what Ryan approved.
4. **Hand-off.** Write `handoffs/<version>.md` in the shape of the previous one: doc versions, precedence, known conflicts, build order, gates, stop rule.
5. **Check.** Run the `coordinator` agent. Fix gaps by asking Ryan, not by guessing.
6. Tell Ryan in 10 lines or fewer: ready to build or not, and anything still open.

Don't start building in this skill. Building starts when Ryan says to.
