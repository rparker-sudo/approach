---
name: handoff
description: Package Ryan's requests for the next update into drafts for the planning team. Use when Ryan says "start the next update", "write the hand-off", or gives a list of requests to send to planning.
---

Arguments: the version (for example 2.4.5) and Ryan's requests, if he gave them here.

1. Run the `product` agent on the requests. If any request changes what users see, run the `ux` agent too. Run them in parallel.
2. Run the `training` agent for this version (standing rule: every release gets a training proposal).
3. Run the `legal-check` agent on the drafts in `proposals/<version>-*`.
4. Write `proposals/<version>-README.md`: one line per request, the files to send, and every item that needs Product, Training or Legal.
5. Tell Ryan which files to copy into the planning project. Keep the reply to 10 lines or fewer.

Never edit `docs/` or start building. Building starts only when the approved docs come back.
