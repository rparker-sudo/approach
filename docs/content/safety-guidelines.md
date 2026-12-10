# Approach: Training Safety Guidelines
Owner: Training Content / Sports Science (02) · **v1.6** · Approved by Ryan, Wed Dec 9, 2026 (2.5.0 Y1–Y5) · Thu Dec 10 (Y3: minor teams, over 10 on racks; Y4 any rack)
Status: **v1.6 approved by Ryan, Dec 9, 2026** (v1.5 was the draft for founder approval). Items marked **[Pro review]** need a certified professional before the 2027 App Store launch (§9).
Built against: v2.0 code (`src/lib/generator.ts`, `progression.ts`, `exercises.ts`, `team.tsx`, `session.tsx`), decisions D-005, D-007, D-013 to D-026, and specs `v2.1-soft-launch.md` (pass 1), `v2.1-pass-2.md`, and `rack-groups.md` (v2.2).

> **Changes in v1.6 (Dec 9, 2026, approved by Ryan; ships in 2.5.0, `proposals/2.4.5-training.md` Y1–Y5):** §6 adds the coach-set Rack size defaults (4 for teams with a minor, 3 on load-test days), the "Suggested: 3 per bar." hint, a coach-only supervision-ratio line, a coach-only beginner marker, and the late-arrival rule. All are hints computed on the coach's device: no new field, never a block (coach freedom, program-design §10). App copy names no source (Legal ruling, Dec 9).

> **Changes in v1.5 (11/18, founder direction):** Approach's programming is now designed at a college level (`content/program-design.md`, `exercise-catalog-v3.md`, `programs/warmups.md`). **Coach freedom:** limits in this doc constrain **Approach-generated programs and suggestions only**; coaches who build or edit workouts have full control (program-design §10). Changed here: R2 and R6 status, §2a step 7, §4 depth jumps, §10.

> **Changes in v1.4 (11/13):** new §2b level-progression criteria (I4), with the coach card text for UX F24b. §2a now uses the **lower level across teams** (Q-7, TM-7) and is marked as in the v2.2 spec. §5 adds the extra-recovery rule on pain days (UX F14). New §11 records Training's answers to UX items F13, F14, F19c, F21, and F27.

> **Changes in v1.3 (11/10, later):** home workouts (R6 home/light-day rule; `programs/home-workouts.md`) and auto rest times + supersets with rest floors (§3; `programs/rest-and-supersets.md`).

> **Changes in v1.2:** brought in line with the 11/9 decision session and D-017 to D-026. G1, G2, and G5 now say they're in v2.1 pass 1. Testing days (D-020) are decided, with my disagreement recorded. §4a's copy rule is reworded so it no longer conflicts with the effort board. **New:** §2a team-program level resolution (G8), §4b effort-board rules and point values (signed off), and rack sizes in §6. Extra recovery sessions are now written (`content/programs/extra-recovery-sessions.md`).

> **Not medical advice.** Approach gives general strength and conditioning education to healthy athletes. It doesn't diagnose, treat, or clear anyone to play. Anything involving injury, pain, illness, or a head injury goes to a parent, athletic trainer, or doctor.

---

## 1. Scope
- **Who:** high school volleyball athletes aged 13–18 (most are 14–18), plus adult athletes and coaches (18+). **Every rule here is written for minors.** Adults on volleyball teams get the same defaults. **Trainer mode (general teams, adults only, 2.3.0) has its own rules:** `content/adult-training-rules.md`, with `general-library.md` and `programs/adult-goals.md`.
- **Levels:** beginner (`level 1`), intermediate (`level 2`), advanced (`level 3`), mapped to `Experience` in `types.ts`.
- **What Approach programs:** strength, power (jumps, throws, Olympic lifts for advanced athletes only), core, prehab, mobility, extra recovery sessions, and testing days, all to support volleyball across the full year (off, pre, in, post-season).
- **What it doesn't program:** on-court volleyball drills or skill work (founder decision, 11/9). Also out: rehab, return-to-play, nutrition (Product owns the Fuel cards, §8), true 1-rep-max testing for minors, and conditioning (not decided yet, §8).

## 2. Hard rules (MUST)
| # | Rule | Why | Status |
|---|---|---|---|
| R1 | **No true 1-rep-max attempts for minors.** Strength testing uses 3–5 rep-max tests on coach-supervised testing days only (§4a). Athletes are never prompted to attempt a single. Working loads may use the *estimated* max, always capped by the RPE ceilings in R2. | AAP 2020 supports youth strength testing *with qualified supervision, technique, and progression*. Rep-max tests give nearly the same information with less risk. | **Decided (D-020, DS-5).** In v2.1 pass 2 (P6). See the recorded disagreement in §4a. |
| R2 | **Never train to failure.** RPE ceilings: beginner ≤ 7; intermediate/advanced ≤ 8; in-season ≤ 7 for everyone. Cue athletes to stop with about 2 reps left. | Technique breaks down near failure, and that's where youth injuries cluster. | ✅ Built. **Applies to Approach-generated programs only.** Coach-built programs have no effort limits (program-design §10). |
| R3 | **Experience gates are hard limits.** Never prescribe an exercise above the athlete's level. If nothing at their level fits the equipment, use an easier or bodyweight option, or drop the slot. | Advanced lifts need coached technique. | Personal programs: **G1, v2.1 pass 1 (S11).** Team programs: **G8, proposed for v2.2** (§2a). |
| R4 | **Olympic lifts (Hang Power Clean) are for advanced athletes only, with the note "Only with coaching."** | High technical demand. | ✅ Built. G8 extends this to team programs. |
| R5 | **At least 1 full day per week with no lifting and no conditioning.** Default target is 2 days with no lifting. Gentle mobility (extra recovery sessions) doesn't break this rule. | AAP 2016: 1–2 days off per week from organized sport. | **G2, v2.1 pass 1 (S11).** |
| R6 | **Weekly lift-day caps for minors:** beginner ≤ 3, intermediate ≤ 4, advanced ≤ 5 (in-season ≤ 3 for everyone). Days beyond the cap can only be mobility/recovery sessions. **Home workouts (founder 11/10):** full home sessions count toward the cap; **one light home day** a week (bodyweight, RPE ≤ 6, no jumps, 15–20 min) is allowed beyond it, and it doesn't count as the rest day. | These athletes also practice volleyball 4–6 days a week. | **Approach-generated and personal programs only** (since 11/18). Coach-built team programs show the week's count but aren't capped. |
| R7 | **Match-day rules:** no lifting on match/tournament days; no heavy-leg session the day before a match; lift after practice, not before. No testing within 48 h before a match. | Freshness and fatigue management. | ✅ Built (lifting); testing rule in P6.1. |
| R8 | **Built-in recovery:** 4-week blocks with a deload in week 4 (about 40% fewer sets, easy effort). The coach can lighten any day. | Periodization basics. | ✅ Built. |
| R9 | **Readiness only suggests changes.** It never changes a program on its own. The coach chooses "Lighten today." | Auto-adjusting stays OUT until a CSCS reviews the rules. | ✅ Built. |
| R10 | **Pain means don't train through it.** The app never tells an athlete to train around pain or which exercise to substitute. It points them to an adult. | Pain triage is clinical. | Helper text in v2.1 S3. **G3** (Today-screen message) proposed for v2.2. |
| R11 | **No injury, medical, or results claims in copy.** | Liability (Legal 07). | v2.1 S8 fixes the explicit claims. **14 more lines** in `content/drill-library.md` §3, proposed for v2.2. |
| R12 | **Head injury:** the app never offers concussion assessment or return-to-play steps. Copy points to the school's concussion protocol and medical clearance. **[Pro review]** | State laws and school medical staff govern return to play. | **G4**, proposed for v2.2 (one Settings line, §5). |
| R13 | **Effort board ranks effort, never strength or the body** (§4b). | Comparison and body-image risk for teens. | In v2.1 pass 2 (P4). |

## 2a. Team programs: per-athlete level resolution (G8, **in v2.2 spec pass 1**, High)
**The problem:** a coach builds one program per team or position group at one experience level, and every athlete in that group gets the same exercises. The coach can also add any exercise from the picker (`session.tsx`), and that picker doesn't check level. G1 only fixes personal programs. **Result today:** a beginner in an "advanced" group gets front squats and hang cleans.

**Rule:** when an athlete opens a session from a coach-posted program, each exercise is resolved to that athlete's level:
1. **Athlete level** = the coach-set level for that athlete if there is one, otherwise their self-reported level. **On two or more teams, use the lowest of their levels across all teams** (Q-7, decided 11/13; details in `programs/testing-day-checklist.md` Part 4).
2. If the exercise's `level` ≤ athlete level, keep it.
3. Otherwise, follow its `easier` chain to the first exercise with `level` ≤ athlete level that **fits the program's equipment**. (Every level 2–3 exercise has an `easier` link; see the drill library §2.)
4. If that fails, use the lowest-level exercise of the **same pattern** that fits. If nothing fits, **drop the exercise** for that athlete.
5. Keep the coach's sets, reps, rest, role, and notes. Apply the beginner effort shift (`BEGINNER_EFFORT`) and the R2 ceilings. **Olympic lifts resolve down their ladder (`program-design.md` §8a, updated 11/19):** intermediates get the L2 derivative (hang high pull, jump shrug, push press, DB hang snatch); beginners get the entry rung, a med-ball throw when a med ball fits, otherwise a level 1 jump.
6. Show the athlete a small line: *"Your version: Goblet Squat (team: Back Squat)."* The log stores the exercise actually done, and the coach board shows that name.
7. The coach sees the swaps per athlete in athlete detail (e.g., "3 exercises adjusted to level"). **Since 11/18 the coach can turn level adjustment off** for a program, a session, or one athlete (program-design §10); when off, athletes get exactly what the coach wrote. Default is on.

**Coach-set level (new field, needs Legal):** `team_members.level` (1–3, nullable), set by the coach on the roster. It defaults to the athlete's self-reported level when they join. The same field is needed by **testing eligibility** (P6.4 checks level on the server) and **rack-group auto-assign** (`rack-groups.md` R3), and neither has a server-side level today. One field covers all three. It's training data, not health data, but it's a new field about minors, so Legal confirms.

**Acceptance criteria (for Product):**
- [ ] A beginner on a team whose group program is built at "advanced" never sees a level 2–3 exercise: Front Squat → Goblet Squat; Hang Power Clean → a level 1 jump.
- [ ] A coach-added level 3 exercise resolves down for a beginner the same way.
- [ ] With a "Bands & bodyweight" program, a beginner gets a fitting level 1 option or the slot is dropped, never a harder one.
- [ ] Logs and the coach board show the resolved exercise; the coach's sets, reps, and rest are kept.

## 2b. Level-progression criteria (I4)
Level now controls which exercises an athlete gets (§2a), whether a minor can do strength checks (§4a), and how racks are mixed. So each level needs a clear, observable meaning.

**Principles**
1. **Technique and training history, not strength numbers.** No bodyweight ratios or "squat 1.5× bodyweight" standards. Bodyweight stays on the device (D-007), teens grow at different rates, and strength targets push athletes to chase load. Level answers one question: *can this athlete do these lifts well and consistently?*
2. **Coaches decide.** For coached athletes, only the coach sets level (`team_members.level`). Minors never raise their own level. Self-reported level is a starting point and never unlocks strength checks for a minor.
3. **Never based on health data.** Pain flags, check-ins, and readiness are never inputs to level, up or down (they're consent-gated health data). A coach can lower a level for any reason they see in the weight room.
4. **The app can suggest, never decide** (later phase, below).

### Beginner (level 1)
**Start here if any of these are true:**
- Less than about 6 months of regular lifting (2+ sessions a week), **or**
- Not yet meeting the intermediate technique checks below, **or**
- New to the coach. When in doubt, start at beginner. Moving up after a few weeks costs little; starting too high is the risk.

**What they get:** level 1 exercises only (goblet squat, DB RDL, push-ups, rows, lunges, level 1 jumps), beginner effort (RPE ≤ 7), jump tests only on testing days.

### Intermediate (level 2)
**Move up when ALL of these are true:**
1. **Consistency:** about **12+ weeks** of regular training (in Approach: ≥ 80% of prescribed sessions over the last 12 weeks, or coach-known history from before Approach).
2. **Technique checks**, seen by the coach on a normal training day at about RPE 7 (every rep clean, every set):

| Pattern | Check |
|---|---|
| Squat | Goblet squat 3 × 8: hips to knee height or lower, heels down, knees tracking over toes, chest up |
| Hinge | DB Romanian deadlift 3 × 8: flat back, hips push back, weights stay close to the legs |
| Single-leg | Reverse lunge or step-up 3 × 8 each: knee doesn't cave in, balance under control |
| Push | Push-up 3 × 8: straight body, chest to the floor, full lockout |
| Pull | One-arm DB row 3 × 10 each: no torso twist, elbow to hip |
| Core | Plank 45 s with ribs down and no sagging; dead bug 3 × 8 each with the low back down |
| Landing | Squat jump and broad jump, 5 of 5 landings soft and quiet, knees not caving, landing stuck |

3. **Coach judgment:** the athlete follows coaching cues and doesn't chase weight at the expense of form.

**What it unlocks:** level 2 exercises (back squat, trap bar deadlift, RDL, bench, split squat, pull-ups, lateral bounds), RPE up to 8, and strength checks for minors (5RM).

### Advanced (level 3)
**Move up when ALL of these are true:**
1. **History:** about **2+ years** of regular lifting, including **6+ months at intermediate** (in Approach, or coach-known).
2. **Barbell technique checks** at about RPE 7–8, with safeties set:

| Pattern | Check |
|---|---|
| Squat | Back squat 3 × 5: depth at or below parallel, brace held, bar path over mid-foot, no hips shooting up |
| Hinge | Trap bar deadlift or RDL 3 × 5: neutral spine from floor to lockout |
| Press | Bench press 3 × 5: controlled descent, feet planted, safeties or spotter used without reminders |
| Pull | 3+ strict pull-ups, or inverted row 3 × 10 with a straight body |
| Single-leg | Rear-foot elevated split squat 3 × 8 each, controlled |
| Landing | Lateral bound 5 of 5 each side, landing stuck |

3. **Self-management:** sets up and uses safeties without reminders and picks weights that match the prescribed RPE.

**What it unlocks:** level 3 exercises (front squat, Nordic curl), the **hang power clean only if the coach teaches it** (the "Only with coaching" note stays), and 3RM options on squat and bench testing.

### Moving down
- The coach can lower a level at any time, for any reason seen in training (technique slipping, a long layoff, a new coach starting fresh).
- **Recommended:** lower one level after **3+ months without regular lifting**. Shorter breaks are handled by G9 (easing back in), not by a level change.
- Never lowered automatically, and never because of pain or check-in data.

### Coach card text (UX F24b, replaces the placeholder descriptions)
| Card | Text (2 lines max) |
|---|---|
| **Beginner** | "New to lifting (under about 6 months), or still building form on goblet squats, push-ups, and landings." |
| **Intermediate** | "12+ weeks of steady training, with clean goblet squats, DB RDLs, lunges, push-ups, rows, and landings." |
| **Advanced** | "2+ years of lifting, with clean barbell squats, deadlifts, and bench using safeties. Ready for coached Olympic lifts." |

Under the cards, a link **"See the full checklist"** opens the technique tables above (read-only). Static content, no new data.

### Later (after v2.2, not in the current spec)
- **App suggestion to the coach:** when the history part is met (e.g., 12 weeks at ≥ 80% consistency), the coach sees *"Jordan may be ready for intermediate. Check their form,"* with the technique checklist. The technique part is always the coach's call. The app never promotes anyone.
- **Adults and solo athletes:** adults can set their own level; the same suggestion appears to them. Solo minors stay capped at level 2 (G6, pending the attorney).

## 3. Loading and progression
- **Prescription source:** `RX[phase][role]` in `generator.ts`. Any change to `RX`, `REST_BY_ROLE`, `splitFor`, `MAX_LEVEL`, the e1RM percentages, or the effort-board point values is a **training-content change** that needs Training Content sign-off.
- **Progression (G5, v2.1 pass 1):** double progression. Each increase is capped at about 10% of the last weight, rounded to 2.5 lb, with a maximum of +10 lb (barbell) or +5 lb (dumbbell/kettlebell). No weight suggestions for band-only setups or holds. Drop about 5% after two sessions below the rep range.
- **Tested lifts (P6.7):** suggestion = `min(e1RM × phase upper %, progression suggestion)`. Phase ranges: off 70–80%, pre 75–85%, in 70–80%, post 60–70%.
- **New athletes (proposed, low):** the first 2 weeks of any new program use RPE ≤ 6 on main lifts.
- **Coming back from a break (proposed G9, v2.2+):** if an athlete has no logged sessions for 14+ days, their next week uses RPE ≤ 6 and weight suggestions start about 10% below their last logged weights. This matters most for the individual side (hand-off doc).
- **Rest (v2.2):** rest is set automatically by exercise tier, reps, and effort, with supersets for low-fatigue pairs (`programs/rest-and-supersets.md`). **Floors (MUST):** heavy compound lifts (tier A) never get less than 2:00 rest and power work (tier P) never less than 1:30, even if the coach types less. Power and heavy compound lifts are never supersetted except with a light care/mobility filler. No contrast pairs (heavy lift → jump) for minors.

## 4. Power and plyometrics
- Every jump is cued "land soft and quiet." Box jumps: **step down, never jump down.** **Changed 11/18:** Approach-generated programs include depth drops (L2) and depth jumps (L3, advanced, coach-confirmed level, box ≤ 18 in, ≤ 20 contacts per session). **This is the top CSCS review item** (program-design §13).
- Beginners: only level 1 jumps. Lateral bounds and trap bar jumps are level 2.
- **Jump volume caps per lift session (Approach-generated):** off-season ≤ 70, preseason ≤ 40, in-season ≤ 25 contacts (program-design §9).
- Med-ball throws: a weight that keeps the throw fast (about 4–10 lb for most high schoolers).

## 4a. Testing days (D-020, decided 11/9, in v2.1 pass 2 P6)
**Recorded disagreement (DS-5):** Training Content recommends a CSCS review **before** minors do loaded tests. The founder chose to put everything live with coach supervision as the safeguard, and CSCS review before 2027. Legal logs it as an accepted risk. The full protocol below is mandatory either way.

**Eligibility (MUST)**
- Load tests: coached athletes at **intermediate or advanced** level (the coach-set level from §2a once it exists), with testing consent (box 6). Beginners and **all solo athletes** do jump tests only.
- The coach confirms that day: *"I'll be supervising this test, with safeties or spotters set."* It's recorded each time (who, when, team).
- No testing within 48 hours before a match or tournament. An athlete with pain = yes or a "run down" check-in that day skips load tests (§5).

**When**
| Phase | Test | Placement |
|---|---|---|
| Start of off-season | Full battery | End of the first week back, after a technique refresher week |
| Start of preseason | Full battery | End of the preceding deload week |
| Mid-season | Jump tests + **one** 5RM re-check (trap bar deadlift) | A week with no weekend tournament |
| Post-season | Jump tests only | Any time |

**Battery (power first):** approach touch, broad jump, med-ball overhead throw (best of 3 each), then trap bar deadlift 5RM, back squat 5RM (advanced may use 3RM), bench press 5RM (advanced may use 3RM). Dumbbell gyms use goblet squat or DB bench 8RM. No Olympic lifts or Nordic curls are tested.

**Rep-max protocol:** warm-up ladder (light × 10, about 50% × 5, about 70% × 3, about 85% × 1–2); up to 3 working attempts (+5–10 lb lower, +5 lb upper), with 3:00 rest. **The coach stops the set** when form breaks or bar speed clearly slows. The result is the last set completed with good form. Safeties or a spotter for squat and bench. **Testing-day rack size: 2–3 athletes per rack** so the coach can watch every attempt (§6).

**Results:** e1RM = weight × (1 + reps/30), always labeled an estimate, never "your max." A lower re-test lowers loads.

**Copy and display rule (reworded in v1.2):** "Testing day" / "Strength check," never "max out." **Lift results, lift changes, and estimated maxes are private** (athlete + coach) and never ranked or shown on any board. Jump-test *changes* may appear on boards per D-021 (change only, never raw values; zero or negative shows "Tested ✓").

## 4b. Effort board rules (D-018, D-024; Training Content sign-off)
- **Counts effort, never strength or the body:** never loads, lift test results, e1RM, bodyweight, check-ins, pain, or nutrition (R13).
- **Only prescribed sessions count** toward Sessions, Consistency, and Streak. Extra sessions never count there, so the board can't reward doing more than the plan.
- **Rest days never break streaks.** Coach-lightened weeks count normally.
- **Hours cap:** 3 h per day and 15 h per week (lift + practice + matches), so the board never rewards overtraining.
- **Overall points (signed off 11/10):** prescribed session = 10 · extra recovery session = 5 (max 2 counted per Mon–Sun week) · full week = 5. These are sound: the biggest reward is following the plan, recovery is encouraged but capped, and nothing rewards extra lifting. Attendance, jump gains, hours, and lift numbers earn 0 Overall points.
- **Extra recovery sessions:** `content/programs/extra-recovery-sessions.md` (ER1–ER5, prehab/mobility only, no equipment, 10–13 min).
- **Watch-out for the soft launch:** if any athlete logs extra recovery every day for weeks, or the team's "full week" rate drops after a board launches, review the incentives (Market Research interview question).

## 5. Pain, readiness, and medical routing
**Check-in thresholds (as built in `team.tsx`, approved):** "run down" = average of sleep, energy, and inverted soreness ≤ 2, or soreness 4–5. The team suggestion appears when ≥ 3 athletes or ≥ 30% of check-ins are run down. Pain = yes is listed separately.

**Pain = yes (G3, proposed for v2.2; Product + UX + Legal):**
1. The athlete sees: *"Don't train through pain. Talk to your coach, parent, or athletic trainer before you lift today."* No exercise swaps, no body-part logic, and no extra recovery session suggested.
2. The coach's roster shows the flag with: *"Check in with [name] in person."*
3. The app never asks *where* it hurts (D-016).
4. **Extra recovery on a pain day (UX F14, confirmed 11/13):** the Extra recovery entry stays in its normal place but is **never suggested or promoted** that day. If the athlete opens a session anyway, the session screen repeats the pain line at the top: *"You reported pain today. Talk to your coach, parent, or athletic trainer first. If anything hurts, stop."* No session is labeled as helping pain.

**Head injury copy (G4, v2.2):** add to Settings: *"If you hit your head or have any concussion symptoms, stop and follow your school's concussion protocol. Only a medical provider can clear you to return."* **[Pro review]**

**Existing Settings disclaimer:** approved, keep.

## 6. Supervision, solo athletes, and rack sizes
- Level 2–3 barbell lifts assume an adult who knows the lift is present, plus a rack with safeties or a spotter.
- **Solo minors (G6, Product + Legal):** cap at level 2, no Olympic lifts, jump tests only. Still open; relevant to the individual-athlete focus after v2.2.
- **Recommended athletes per station** (for `rack-groups.md`, shown as a hint in Racks setup, not enforced):

| Station | Athletes | Why |
|---|---|---|
| Barbell rack (squat, bench) | **3** (4 max) | Lifter, spotter, next up/loader |
| Trap bar or platform (deadlifts, RDLs) | 2–3 | No spotter needed; enough room to load |
| Dumbbell/bench station | 2–3 | Shared weights, quick turnover |
| Plyo box | Up to 4 | One jumper at a time, full rest between jumps |
| Med-ball throws | 2 per ball | Partner throws or retrieves |
| **Testing day (any station)** | **2–3** | The coach must watch every load-test attempt |

- With "Balanced mix" auto-assign, a beginner shouldn't be alone at a barbell rack without an intermediate or advanced partner. The spec's balanced-mix aim already does this when the roster allows.
- **Rack size with athlete picks (v1.6, 2.5.0):**
  - **Y1:** for a team with a minor, the coach-set Rack size **defaults to 4**, with the hint "Suggested: 3 per bar." on the coach's racks screen. The coach can still save 5 or more; the hint is information, never a block.
  - **Y2:** on a day with a load test, the default Rack size is **3**, and the rack-picking screen uses it. The coach can change it.
  - **Y3:** a coach-only line on the racks screen on teams with a minor only, once the number of athletes on a rack today (picks plus placements) passes 10 (Ryan, Dec 10): "Suggested: one coach for up to 15 high school athletes, or 10 in middle school." No block, nothing stored or sent.
  - **Y4:** on the coach's racks screen only, a marker on any rack where everyone placed is a beginner (Ryan, Dec 10: racks don't record equipment): "All beginners: check this rack." Never on athlete phones, the board, the pick card or rack labels (G-4). Under athlete picking the balanced mix runs only on Fill racks and Shuffle everyone, so this marker covers the rule above.
  - **Y5:** a late arrival when every rack is full: the coach places them. A rack never goes over its size on its own. If the coach puts a 5th athlete on a rack for a team with a minor, the Y1 hint shows.
  - Basis (named here only, never in app copy): NSCA Standards & Guidelines 2018, Guideline 3.1; NSCA Site Evaluation Worksheet, Guideline 3.1c; internal testing protocol (§4a).

## 7. Copy vocabulary (Training Content + Legal)
| Don't say | Say |
|---|---|
| injury prevention, prevents/reduces injury, protects your [joint], keeps you healthy/safe | prehab, prep work, builds strength/control for landing |
| fixes / manages / treats / heals [condition] | builds [muscle] strength, loads [area] with control |
| rehab | (don't use) |
| guaranteed, will add X inches | can help you jump higher with consistent training |
| "push through it," "max out" | "stop with 2 reps left," "strength check" |
| "your max" | "estimated strength (estimate)" |

## 8. Out of my scope (flagged)
- **Nutrition:** the Fuel cards (D-019) are written by Product from published sources and checked by Legal. I don't author or approve nutrition content. RD review before 2027.
- **Conditioning:** still undecided. The library has no conditioning, speed, or agility exercises. If the founder wants them, it's a Product decision plus a new pattern/category, and I'll write the content.

## 9. Needs certified-professional review
| Item | Reviewer | When |
|---|---|---|
| Testing-day protocol and %-of-estimate loading (§4a) | CSCS | **Recommended before the soft launch**; founder set it for before 2027 (DS-5) |
| The 70-exercise library, `RX` table, level gates, G8 resolution | CSCS (youth experience preferred) | Before the 2027 App Store launch |
| Pain-flag messaging and head-injury copy | ATC or sports medicine physician | Before soft launch if possible |
| Fuel cards | Registered dietitian | Before 2027 (DS-4) |
| Depth jumps, adult 1RM testing, readiness auto-adjust | CSCS | Before building |

## 10. Code gaps: status
| ID | Gap | Status |
|---|---|---|
| G1 | Level gate falls back to harder exercises (personal programs) | **v2.1 pass 1 (S11)**, not built yet |
| G2 | Lift-day caps and rest day | **v2.1 pass 1 (S11)**, not built yet |
| G5 | Flat +5 lb progression | **v2.1 pass 1 (S11)**, not built yet |
| G7 | Testing days | **v2.1 pass 2 (P6)** |
| **G8** | Team programs ignore each athlete's level | **In v2.2 spec pass 1** (§2a; lower level across teams) |
| G3 | Pain = yes doesn't change the Today screen | In v2.2 spec pass 1 |
| G4 | No head-injury copy | In v2.2 spec pass 1 (Legal's revised wording) |
| G6 | Solo minors can get level 3 / Olympic lifts | Open (Product + Legal); fits the individual-athlete phase |
| G9 | No return-from-break rule | In v2.2 spec pass 1 |
| I4 | Level-progression criteria | **Written** (§2b). App suggestions to coaches come after v2.2 |
| Copy | 14 more claim lines + 2 data fixes | Proposed for v2.2 (`drill-library.md` §3) |
| Content | 6 new mobility exercises + 5 extra recovery sessions | Ready (`drill-library.md` §4, `programs/extra-recovery-sessions.md`) |
| Feature | Home workouts (school + home weeks) | Ready for v2.2 spec (`programs/home-workouts.md`) |
| Feature | Auto rest times + supersets | In v2.2 spec (pass 1 rest, pass 3 supersets) |
| Feature | Block circuits + station rotation | Proposed for v2.2 pass 3 (`programs/circuits-and-stations.md`). **MUST for minors:** no power or heavy compound lifts in circuits or stations; no timed/for-time tier B work |

## 11. Answers to UX items (11/13)
| Flow | UX asked | Training's answer |
|---|---|---|
| **F13** "Your version" line | Shorten the visible line to **"Your version (team: Back Squat)"** under the resolved title; screen readers get the full sentence | **Confirmed.** The title already names the athlete's exercise. Keep the "Why is this different?" sheet as written. Keep "Your version" **off** every board and the ticker (confirmed). For dropped slots, "1 exercise left out for your level" is fine from a training standpoint (Product decides the UX proposal). |
| **F14** Pain day and extra recovery | Should the Extra recovery entry stay visible (unpromoted) on a pain day? | **Confirmed, with one addition:** it stays visible but is never suggested, and opening it on a pain day shows the pain line at the top of the session (§5 item 4). Leaving **Start workout** available (no block) is also confirmed. R10 is about guidance, not locking athletes out. |
| **F19c** Tier chip names | "Heavy," "Compound," "Accessory," "Care" | **Confirmed, plus one missing:** tier P needs a chip. Use **Power** (P) · **Heavy** (A) · **Compound** (B) · **Accessory** (C) · **Care** (D, which includes mobility). Coach-only, as UX proposed. |
| **F19c** Blocked-pair reasons | Six reasons | **Confirmed** for the first five. The sixth ("Supersets are for 2 strength exercises…") is retired, as UX noted (circuits, D-030). |
| **F21** Harder-version card | "Ready for a harder version? [exercise]" with **Try it / Not yet** | **Confirmed.** After **Not yet**, offer it again only after 2 more sessions at the top of the range. Never offer an exercise above the athlete's level. **Try it** starts the harder exercise at the bottom of its rep range. |
| **F27c** Timed rows | Default **"30 s on · 15 s off"** for tier C/D | **Confirmed** for two-sided exercises. One-sided exercises (side plank, Copenhagen, Pallof, band ER) default to **"20 s each side · 15 s off."** Coaches can edit within 10–60 s of work. Timed work stays tier C/D only. |
| **F27c** Beginner note | "Beginners do A1–A3 as the circuit, then A4 as straight sets after." | **Confirmed** as written. |

## Sources (orientation, not legal or medical authority)
- AAP Council on Sports Medicine and Fitness, *Resistance Training for Children and Adolescents*, Pediatrics 2020;145(6):e20201011.
- AAP, *Sports Specialization and Intensive Training in Young Athletes*, Pediatrics 2016;138(3):e20162148.
- NATA, *Youth Sports Specialization Recommendations* (official statement).
