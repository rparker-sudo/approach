# User Flows: 2.5.0 (UI redesign, Pause, rack assignment, athlete rack picks)
Owner: UX/UI Design · v1.0 · Thu Dec 10, 2026
Approved by Ryan, Thu Dec 10, 2026.
Source of truth for the 2.5.0 screens, so Claude Code builds these and doesn't design its own. Where this doc and the hand-off (`handoffs/v2.5.0.md`) differ, the hand-off wins.
Built from:
- `proposals/2.5.0-README.md` (Ryan's answers, rounds 1 to 6, Dec 10) and `proposals/2.4.5-README.md` (Ryan's answers and Legal rulings, Dec 9)
- `proposals/2.4.5-flows.md` F65 to F67 (2.4.5 requests 1 to 3 fold into 2.5.0; its F68 to F69 are retired and replaced by F70 to F80)
- `proposals/2.5.0-flows.md` F70 to F80 and F-C
- `docs/design/user-flows-planner-v3.md` v1.3 (F55, F63, F64), `docs/design/user-flows.md` (F9, F17, F18), `docs/design/user-flows-training-v3.md` (F54, F55), `docs/copy/brand-guide.md` §6 (changed Dec 10)

**Visuals:** `proposals/2.5.0-mockups.html` (part A: Today, workout, Progress, Team home, coach racks, board, sign-in, effects E1 to E8) and `proposals/2.5.0-mockups-c.html` (part C: Fuel, trainer client list and detail, client Today, Settings, onboarding, readiness check, Pick your rack, coach racks, Paused). 390 x 844 frames, dark and light. Where the part A file shows A and B, only the pick named in this doc is approved. Any single screen can still change at acceptance.

Conventions still apply: tokens from `brand-tokens.json` through `theme.ts`, targets 44 pt (56 pt in workout), text plus shape and never colour alone, sentence case, neutral `muted` lines that never block (F45), board palette per planner-v3 F63b.

**Rule of this release:** look, feel and motion for every screen, plus Pause (F65), easier rack assignment (F66) and athlete rack picks (F67). The redesign adds no screen, data, table, column, server field, program key or setting. The only new dependencies are `react-native-reanimated` and its required peer `react-native-worklets`. shadcn/ui, Magic UI and Motion are visual references only; no code from them ships and none is named in the app. No AI call, no analytics, no new third-party service.

**Flags** (build-time constants in `src/lib/flags.ts`; flipping one is a flag change plus redeploy, like the other flags):
- `uiRedesign250`: F70 to F80 and F-C. On once acceptance passes in both themes; removed, with the old styles, in 2.5.1. Off: every screen renders as 2.4.4; the new components (Card v2, SetChip, ScoreNumber, Ticker, RestRing, Skeleton, LogRow, GroupHeader, SearchField) are not mounted, the old tokens apply, and no animated wrapper is created. The dependency stays installed. **Exception:** the contrast fixes in F70b (`textMuted`, dark `errorText`, `borderControl`) ship to everyone, flag on or off.
- `clockPause` (F65), `rackAssign` (F66), `rackPick` (F67): each off hides its flow cleanly, as described in the flow.

Flows continue the numbering from the 2.4.5 drafts: **F65 to F67**, then **F70 to F80**. F68 and F69 are not used.
| Flow | What | Data | Flag |
|---|---|---|---|
| F65 | Pause on the rotation and stations clock | `paused_at` on `station_runs` and `rack_clocks` (approved Dec 9) | `clockPause` |
| F66 | Coach racks screen: search, No rack, tap to place, logbook rows, rack size | Rack size per rack and team default (approved Dec 9) | `rackAssign` |
| F67 | Athlete picks a rack for the day | Daily racks, athlete picks, rack counts (approved Dec 9) | `rackPick` |
| F70 | Foundations: tokens, type, components, motion tokens | Brand tokens only | `uiRedesign250` (contrast fixes: none) |
| F71 | Effects E1 to E8 (brand guide §6) | none | `uiRedesign250` |
| F72 | Athlete Today | none | `uiRedesign250` |
| F73 | Workout, set logging, rest countdown, Done | none | `uiRedesign250` |
| F74 | Progress | none | `uiRedesign250` |
| F75 | Coach Team home | none | `uiRedesign250` |
| F76 | Coach racks, roster, trainer client list (styling) | none | `uiRedesign250` |
| F77 | The board | none | `uiRedesign250` |
| F78 | Sign-in and onboarding | none | `uiRedesign250` |
| F79 | Remaining screens, by style | none | `uiRedesign250` |
| F80 | Contrast, checks, acceptance | none | n/a |
| F-C | Part C screens (Fuel, trainer, Settings, onboarding, readiness, pick, racks, Paused) | none | `uiRedesign250` |

---

## Decisions this doc applies (Ryan, Dec 9 and Dec 10)
- **No saved racks.** Each day starts empty; rack names carry over. F64 (roll call, rebalance preview and Confirm) goes away; the coach's racks screen (F66) is the final check.
- **Rack size**, not "max": a team default, and the coach can change any single rack. Default 4 for teams with minors, 3 on load-test days.
- **Late arrival, all racks full:** the coach places them. A rack never goes over its size on its own.
- **Picking closes** at Start on rotation and stations days, and stays open all day on Standard days.
- **A pick never marks Who's here.** Who's here stays separate from rack picks.
- **Balanced mix** (D-026) runs only on **Fill racks** and **Shuffle everyone**.
- **Pause freezes everything:** the room clock, the board, athletes' rotate countdowns and athletes' own rest timers.
- **Labels:** "Pick your rack" and "Paused".
- **Names on racks** (Legal ruling, Dec 9): athletes see names on each rack, by the board-name rules: only athletes with board consent who aren't hidden, in the team's board-name format; anyone else shows as "Athlete". Unplaced athletes are never listed to teammates.
- **Picks never show after their day** and are deleted on the coach's next rack use (Ryan, Dec 10: athletes' calls never delete).
- **Rack clocks:** an athlete's phone can start its rack's clock, as built. A coach clock overrides the rack clocks: when the coach runs, pauses or resumes the room clock, every rack follows it.
- **Trainer teams:** no racks, no pick card, no Pause. The client rack card stays as built (it renders nothing without a rack).
- **Redesign picks:** Today A (cards), Workout rest A (docked ring), Team home B (logbook rows), Board B (scoreboard numeral). Progress, racks and sign-in as drawn. Part C as drawn.
- **Effects:** all eight, E1 to E8, including E5 (one-shot, Today Start card only). Board flat, dark and static.
- **Light theme:** Mist page, Chalk cards, soft shadow (E2). **Team accent:** board and effort board only; phones stay monochrome.

---

## F65. Pause on the clock (extends F55a, F63b, F54, F55b)
**Rule:** one Pause for the room clock. It freezes the board's countdown, every athlete's rotate countdown and every athlete's own rest timer at the remaining time. Resume continues from there. Pause stores a time and nothing about any athlete. Every rack clock follows the coach's Pause and Resume.
**Entry:** Team screen sticky control bar (F55a/F63c) and the board control strip (F63b), next to **Rotate now** and **+15 s**. Also on a stations run.
**Not on:** trainer teams; between blocks or before Start (nothing is counting).
**Flag off (`clockPause = false`):** no Pause or Resume button, no "Paused" label anywhere, `paused_at` ignored. Controls are exactly F63b as built.
**Visual:** `proposals/2.5.0-mockups-c.html` section 9.

### F65a. Coach controls
| Clock state | Controls (left to right) |
|---|---|
| Running | **Pause** · Rotate now · +15 s · End block |
| Paused | **Resume** (primary) · +15 s · End block. **Rotate now** is disabled with the line "Resume to rotate." |
| Start pending / between blocks | No Pause. Start buttons as F63b |
| Saving | Buttons disabled, label "Saving..." (as F63b) |

- **Pause** and **Resume** need no confirm.
- **Visibility:** Resume does not fade (the room is waiting on it, like a pending Start). Pause fades with the other run controls after 3 s.
- **+15 s while paused** adds to the frozen remaining time. **End block while paused** ends the block, clears the pause, and goes to the next block's Start as F63a.
- **Keyboard (web):** **P** toggles Pause and Resume. Hint line: "Space start · P pause · R rotate · + 15 s · E end".
- **Team screen bar text:** running "Rack rotation · B · Round 2 of 4 · Rotate in 0:42"; paused "Rack rotation · B · Round 2 of 4 · Paused at 0:42". Stations: "Stations · Paused at 4:12".
- **Look (`uiRedesign250` on):** Scoreboard style. ScoreNumber 88 with the label "Paused" above it, Resume primary, Rotate now disabled. No effect plays while paused.

### F65b. Board while paused
| Part | Shows |
|---|---|
| Header session line | "Rack rotation · B · Round 2 of 4 · Paused" |
| Countdown (48 px tabular) | Frozen at the remaining time, with the word **Paused** in Label type (spaced capitals) above it. Both, so a frozen number alone is never the only signal |
| Rings / tiles | Unchanged, no movement |
| Strip | **Resume** visible, not fading |

- Nothing new on the board except the word and the frozen number. No reason, no who, no duration. Within G-4.
- Reduced motion: no blinking or pulsing; the label is static.
- Announce once in the polite live region: "Paused. Rotate in 0:42." and "Resumed. Rotate in 0:42."

### F65c. Athlete phone while paused
- **Countdown line (F54):** "Paused · 0:42 → Position 4 (Dead Bug)". Under it, muted: "Your coach paused the clock."
- **Own rest timer:** freezes at its remaining time while paused and continues on Resume.
- The position card, set logger and Done stay usable. Pause holds the clock, not the athlete's logging.
- One short haptic on pause and one on resume (reuse `buzz()`). The first 10 s after Resume, the line reads "Resumed · 0:42".
- **Look (`uiRedesign250` on):** Scoreboard in a Card; RestRing frozen with the number inside; E6 resumes on Resume.
- **Offline:** the countdown runs locally from the last known state. If the coach paused while the phone was offline, it keeps counting until reconnect, then jumps to the paused value. Muted line while offline: "May have changed." (as F18).
- **Stations:** same strings, "Stations" in place of "Rack rotation".

### F65d. States
| State | What shows |
|---|---|
| Loading | Controls as skeleton; countdown as today |
| Error saving | Strip line (as F63b): "Couldn't reach the server. The clock didn't change. Try again." |
| Offline | Controls disabled: "Reconnecting... Controls come back when you're online." |
| Paused across midnight | Clocks are per day; a new day starts with no clock and no pause |
| Between blocks | Not pausable |

### F65e. Acceptance (UX)
- [ ] Pause appears only while a clock counts; Resume replaces it while paused and never fades.
- [ ] Board shows the word Paused and a frozen number; no other new content; no G-4 item.
- [ ] Athlete countdown and the athlete's own rest timer freeze; the countdown matches the board within the poll interval.
- [ ] Every rack clock follows the coach's Pause and Resume.
- [ ] Rotate now is disabled while paused with "Resume to rotate."
- [ ] No Pause on trainer teams. With the flag off, none of it renders.

---

## F66. Coach racks screen, easier assignment (extends F17; replaces F64)
**Entry:** Team → **Racks** (as F17). Coach only. Web first; phone is one column.
**Flag off (`rackAssign = false`):** F17 as built (name chips in rack columns, Unassigned tray, drag on web, "Move Jordan M. to..." sheet on phone).
**Rule:** racks are daily; each day starts with nobody on a rack, and rack names carry over. This screen is the coach's final check; there is no roll call and no Confirm (F64 goes away). Levels and positions appear only here (F17 rules). Drag stays on web.
**Visual:** `proposals/2.5.0-mockups-c.html` section 8; styling per F76.

### F66a. Layout (logbook rows)
```
Racks                                  [ Fill racks ]
[ Find an athlete                  x ]
Rack size  [ - ] 4 [ + ]          5 of 16 have no rack
-----------------------------------------------------
NO RACK · 5                                    [Place]
 Riley K.        Libero      Int
 Emma W.         Middle      Beg
-----------------------------------------------------
RACK 1 · 4 / 4                                 [Place]
 Chloe P.        Outside     Int
RACK 2 · 3 / 4                                 [Place]
```
- **Search:** top, always visible. Filters by board name as you type, case-insensitive, across every group. Groups with no match collapse; the No rack header stays pinned. Clear (x) and **Escape** clear it.
- **No rack group:** pinned under the search and rack size line, above all racks, with a count. First in screen order on phone and web. Stays visible at 0 ("No rack · 0").
- **Rows:** hairline dividers (`border`), 44 pt tall, board name, position chip, level chip (dashed when unconfirmed, as F17). No avatars.
- **Rack headers:** spaced capitals, "RACK 2 · 3 / 4". The rack name is editable by tapping it (F17 rename, 20 characters, "Use neutral names. Groups show on the team board."). With no rack size set the header reads "RACK 2 · 3".
- **Place button:** outlined, 44 pt, on every group header, outline in `borderControl` (3:1).
- **Rack size:** a team default stepper, and each rack header's overflow menu has **Set rack size for this rack**. Default 4 for teams with minors, 3 on load-test days. Stepper buttons are named "Fewer" and "More" for screen readers.
- **Range (Ryan, Dec 10):** 1 to 6. Default 4 for adult-only teams too.
- **Coach-only hints (Y1, Y3, Y4, Y5):** on this screen only, as `docs/specs/v2.5.0.md` Part B and §New strings define them (e.g. "Suggested: 3 per bar.", "All beginners: check this rack."). Never on athlete phones, the board, the pick card or rack labels.

### F66b. Tap to place
1. Tap an athlete row. It is selected (2 px ink outline plus a check, not colour alone) and a bar appears under the search: "Placing Jordan M. Tap Place on a rack." with **Cancel**.
2. Every **Place** button becomes active; the athlete's current group's button reads "Here".
3. Tap **Place** on a rack (or No rack). The athlete moves, the bar clears, a toast confirms: "Jordan M. placed on Rack 2."
- **Over the rack size:** the coach's placement is never blocked. Toast: "Jordan M. placed on Rack 2. Rack 2 has 5, rack size is 4." The header shows "RACK 2 · 5 / 4" and a line under it, **"Over the rack size."**, in muted text with no warning colour.
- **Rotation running:** toast "Jordan M. joins Rack 3 at the next rotation."
- **Several at once:** not in 2.5.0 (not approved). One athlete at a time.
- **Phone / keyboard / screen reader:** a row's overflow offers the F17 "Move Jordan M. to..." sheet, listing each rack ("Rack 3 · 3 / 4") and **No rack**. Every drag has this path.
- **Drag (web):** unchanged, with the floating name under the pointer (as 2.4.4).

### F66c. Fill racks and Shuffle everyone
- **Fill racks** places only the No rack group, using the D-026 balanced mix and each rack's size, without moving anyone already placed. If racks lack room: toast "3 athletes didn't fit. Raise the rack size or place them by hand."
- Overflow item **Shuffle everyone** re-runs the whole mix and first asks "Shuffle everyone? Racks athletes picked will change." **Shuffle** · **Cancel**.
- The balanced mix runs only on these two. Athlete picks and the coach's own placements never trigger it.

### F66d. States
| State | What shows |
|---|---|
| Loading | Skeleton rows under a real search box and header (E4 after 300 ms) |
| No racks today | "No racks today." and "Split your team into racks so everyone knows where to go." with **Set up racks** (F17) |
| Racks, nobody placed | No rack lists everyone: "No rack · 16"; each rack "RACK 1 · 0 / 4" |
| Everyone placed | "No rack · 0" and "Everyone has a rack." |
| Search, no match | "No athlete matches "{query}"." with **Clear search** |
| Save error | "Couldn't save racks. Try again." The change stays on screen (F17) |
| Offline | Placing is disabled: "Connect to place athletes." Rows and search still work |
| Full (16 athletes, 4 racks) | All rows with scroll; headers sticky while scrolling |

### F66e. Accessibility
- Rows are a list per group with a heading: "No rack, 5 athletes." Each row: "Riley K., libero, intermediate, no rack."
- Selection is spoken: "Riley K. selected. Choose a rack." (row label "{name}, selected"). Place buttons: "Place Riley K. on Rack 2." Polite live region for counts after changes stop for 1 s.
- Place and chip outlines 3:1 (`borderControl`).

### F66f. Acceptance (UX)
- [ ] Search finds a name in any group; No rack is pinned with a count and shows 0 when empty.
- [ ] Tap row, tap Place moves the athlete; over the rack size still works and the line is muted, not a warning.
- [ ] Drag still works on web; the move sheet still works on phone.
- [ ] Rows 44 pt, hairline; chips and Place outlines pass 3:1.
- [ ] Fill racks touches only No rack; Shuffle everyone asks first.
- [ ] No athlete or board surface shows levels, positions, No rack counts, the over-size line or any Y-hint.
- [ ] No roll call, rebalance preview or Confirm step (F64) renders.

---

## F67. Athlete picks a rack for the day (card on Today; extends F18, F54)
**Rule:** racks are daily. The athlete picks before the workout, a full rack can't be picked, and the coach can move anyone at any time. A pick never marks Who's here. **Not called check-in anywhere.**
**Entry:** athlete **Today**, in the F18 slot (below the events line, above the session card; the pain card F14 stays on top). The card replaces the F18 card until a rack is picked, then becomes the F18 card.
**Flag off (`rackPick = false`):** no pick card; athlete sees F18 only.
**Shown when:** today has a weight-room session for this athlete, racks exist today, and the athlete follows this team's lift program. **Not shown:** break day, home day, solo athletes, trainer clients, athletes on another team's program (not added by hand).
**Visual:** `proposals/2.5.0-mockups-c.html` section 7.

### F67a. Pick card
```
Pick your rack
Choose where you'll lift today.
+-------------------------------------+
| Rack 1                        Full  |  <- disabled, 56 pt
| Rack 2                       3 / 4  |
| Rack 3                       1 / 4  |
| Rack 4                       0 / 4  |
+-------------------------------------+
```
- **Cards style:** 16 px card; each rack is a 56 pt row, whole row tappable.
- **Full racks:** the word **Full** instead of a count, `muted`, not tappable, announced "Rack 1, full, can't be picked."
- **Tap a rack:** it saves at once (no confirm). The card becomes the F18 card: "You're on Rack 2" with the partners line.
- **Names:** athletes see the names on each rack by the board-name rules (Decisions above); anyone else shows as "Athlete". The picked card uses the F18 names version ("with Jordan M. and Ava R."). Never who hasn't picked and never anyone unplaced. The part C mock-up draws counts only; where names sit in the pick rows is not drawn.
- **Change:** a 44 pt link **Change** on the F18 card reopens the list, with the current rack marked "Yours". Open until the coach starts the rotation or stations; open all day on a Standard day.

### F67b. States
| State | What shows |
|---|---|
| Loading | Card reserved at height, skeleton rows |
| Racks not made yet today | Card hidden |
| Picking | F67a |
| Picked | "You're on Rack 2" card (F18); **Change** while open |
| Rack filled while choosing | Inline on the row: "Rack 2 just filled. Pick another." The list refreshes |
| Every rack full | "All racks are full. Your coach will place you." No button |
| Closed (coach started) and picked | F18 card; "Racks are set for today." replaces Change |
| Closed and not on a rack | "You're not on a rack yet. Your coach will place you." (neutral) |
| Coach moved the athlete | The existing one-time pill "Moved to Rack 3." |
| Save error | "Couldn't save your rack. Try again." Previous state kept |
| Offline | List disabled: "Connect to pick a rack." If already on a rack: last known with muted "May have changed." |

### F67c. Coach side (no new screen)
- Picks appear live on the F66 racks screen. Anyone who hasn't picked is in **No rack**. There is no "didn't pick" label and no count of absent athletes.
- **Late arrival with every rack full:** the athlete sees "All racks are full. Your coach will place you." The coach places them (F66b) or raises the rack size. A rack never goes over its size from a pick.
- Membership clears each day; rack names and sizes carry over. Picks never show after their day and are deleted on the coach's next rack use.

### F67d. Board and teammates (G-4)
- Board keeps F9b: rack sections with "Rack 2 · 3 athletes", names as today. **Not added:** rack size, "Full", No rack counts, who picked, pick times, move tags.
- The board keeps today's tile strings ("Up first: Goblet Squat", "Not started"); no "Next" for a waiting athlete.

### F67e. Accessibility
- Radio-style list: "Rack 2, 3 of 4 filled, double-tap to pick." Selected row: "Your rack." Disabled row: "Rack 1, full."
- Result announced: "You're on Rack 2." Targets 56 pt.

### F67f. Acceptance (UX)
- [ ] Card appears only on weight-room days with racks; hidden otherwise, on trainer teams and with the flag off.
- [ ] Full racks are disabled and say "Full".
- [ ] Picking saves in one tap; Change works until Start on rotation and stations days, and all day on Standard days.
- [ ] A rack filling during a pick shows the inline line and refreshes.
- [ ] Names follow the board-name rules; no athlete screen shows who hasn't picked, absence, or the word check-in for this.
- [ ] A pick never marks Who's here. Board shows nothing new.

---

## F70. Foundations

### F70a. Which style applies where
| Style | Where | Look |
|---|---|---|
| **Cards** | Athlete screens: Today, exercise detail, Progress, Fuel, Plan, onboarding steps, client Today, rack pick | 16 px radius, surface fill, icon tile per exercise, one primary button per card |
| **Scoreboard** | Live sets, rest and rotation clocks, Paused, workout summary stats, Progress stats, the board | Inter Tight 600, tabular, no tracking, 32 to 88 px, with a spaced-capitals label |
| **Logbook** | Coach lists: Team home, racks, roster, trainer client list, week planner, Settings | Hairline rows, name left, number or chips right, one line per person |

### F70b. Tokens (`brand-tokens.json`, read through `theme.ts`)
| Token | Dark | Light | Note |
|---|---|---|---|
| `background` | `#0B0B0C` | `#F1F2F4` (Mist) | Light page moves from Chalk to Mist so Chalk cards separate |
| `surface` | `#1C1D20` | `#FFFFFF` | |
| `surfaceRaised` | `#26282C` | `#FFFFFF` + shadow | Docks, sheets, banners |
| `border` (hairline) | `#3A3D42` | `#C9CDD2` | Dividers and card edges only; never the only outline of a control |
| **`borderControl`** (new) | `#7A7F87` | `#80858D` | Outlines of chips, ghost and secondary buttons, set chips, fields, Place. 3:1 on every surface. **Outside the flag** |
| `textSecondary` | `#A7ABB2` | `#3A3D42` | unchanged |
| `textMuted` | **`#8A8F97`** | **`#5E636B`** | **Outside the flag** |
| `errorText` | **`#FF6B6B`** | `#C42B30` | Dark value changes. **Outside the flag** |
| `warningText` | `#E2A336` | `#8A5A00` | unchanged |
| `shadowSm` (new) | none (hairline + 1 px top highlight) | `0 1 2 rgba(11,11,12,.08), 0 1 1 .04` | Cards |
| `shadowSheet` (new) | none | `0 -6 24 rgba(11,11,12,.12)` | Rest dock, sheets |
| `scrim` | black 50% | Carbon 40% | Behind sheets and dialogs |

Team accent: unchanged. `boardAccent()` and `textOn()` keep their rules. Accent on the board and effort board only; phone screens stay monochrome.

### F70c. Type
No new family. Inter Tight 600 uppercase 0.18em for titles and labels. **ScoreNumber is Inter Tight 600, tabular, tracking 0.** Scale adds 36 (stat), 56 (hero), 88 (rest clock) to 12/13/16/20/24/32/48. Numerals cap at 1.3x Dynamic Type; labels and body scale fully and wrap rather than truncate.

### F70d. Components
| Component | Anatomy | Replaces |
|---|---|---|
| **Card** | Surface, 16 px radius, hairline, `shadowSm`, 16 px padding, 12 px gap | `Card` in `ui.tsx` |
| **SetChip** | 44 pt circle, set number; unticked = `borderControl` outline, ticked = filled with a check | Done button per set |
| **ScoreNumber + Label** | Number 32/56/88, 12 px spaced-caps label | Plain `Text` stats |
| **Ticker** | ScoreNumber whose digits roll on change (E3) | none |
| **RestRing** | 72 pt ring, linear depletion, clock inside (E6) | Rest bar text |
| **LogRow** | 56 pt (44 pt on racks), hairline, name left, number/chips right, whole row tappable | Row of `Card` |
| **GroupHeader** | Label + count left, optional 44 pt outlined button right | none |
| **SearchField** | 44 pt, icon + "Find an athlete" (racks, roster) or "Find a client" (trainer client list) | none |
| **Skeleton** | Raised block, one shared sweep (E4) | `ActivityIndicator` |
| **TabBar** | 3 px indicator above the active tab plus weight; icon and label always | Colour-only active state |
| **OptionCard** | 72 pt, 2 px ink outline plus filled radio when selected (onboarding) | Option buttons |
| **Toggle** | 44 pt hit area, check in the thumb when on, outline when off (Settings) | Switch |
| **Button / Chip / Pill** | 44 / 56 pt; secondary and ghost use `borderControl`; press = E1 | `Button`, `Chip`, `Pill` |

Hit areas stay 44 pt even where the visual is smaller. Icons: one set (the current symbol set), 1.8 stroke, `accessibilityElementsHidden` when beside text.

---

## F71. Effects (brand guide §6)
Brand guide §6 (approved Dec 10): "Dark by default; the board is always dark. Flat fills. The only effects are the eight in 2.5.0 F71; no gradients, glows, blur or looping decoration. No effect on the logo or wordmark or on the board."
**Visual:** `proposals/2.5.0-mockups.html` section 8.

| # | Effect | Spec | Where it applies | Never |
|---|---|---|---|---|
| E1 | Press feedback | Scale 0.98, opacity 0.85, 100 ms spring back | Every tappable control on phone | Board; any layout shift |
| E2 | Card shadow | Light theme: `shadowSm`; sheets and dock `shadowSheet`. Dark: hairline + 1 px top highlight | Light cards, rest dock, sheets | Board, rows, chips, pills, buttons, coloured or glowing shadows |
| E3 | Number ticker | Digits roll 450 ms, ease-out | Sets done, lifts this week, summary stats, Progress stats (first view per session), coach "trained" count | Board (instant swap), every countdown clock, weight and rep fields |
| E4 | Shimmer skeleton | One 1.4 s sweep for the whole group, only after 300 ms waiting | Placeholder blocks while a screen loads | Loaded content, buttons, board |
| E5 | Border beam | One-shot 1.2 s light sweep around a card edge | Today Start card only (athlete and client Today), first appearance each day | Loops, board, lists, coach screens, errors and warnings, every other card |
| E6 | Rest ring | Linear depletion from the clock; number always inside | Phone rest dock, phone rotation clock | Board rings stay as built |
| E7 | Set-complete check | Check draws 160 ms while the chip fills; existing buzz stays | Set chips, ramp-up and warm-up ticks | Confetti, sound, bounce |
| E8 | Stagger in, sheet spring | Fade and rise 8 px, 30 ms apart, 6 items max, 280 ms; sheets spring in, close in 65% of the time | First open of a tab per session; sheets | Returning to a tab, lists over 8, board |

**Never, anywhere:** gradients (except the E4 sweep), glow, parallax, blur other than a sheet scrim, looping ambient motion, confetti, sound, animated backgrounds, any effect on the wordmark or badge, any effect on the board.
**Rules:** transform and opacity only; every effect plays once per event and is interruptible; taps are never blocked by motion; one to two animated things per view. Nothing animates while a clock is paused.
**Reduced motion** (OS setting through Reanimated's reduced-motion hook; web uses `prefers-reduced-motion`): E1 opacity only; E3 shows the final number; E4 static grey blocks; E5 none; E6 updates once a second without easing; E7 instant; E8 none, sheets crossfade. Information is never carried by motion alone.
**Motion tokens (one file, no per-screen values):** press 100 ms · enter 280 ms · ticker 450 ms · beam 1200 ms · shimmer 1400 ms · easing out `(0.2, 0.8, 0.2, 1)` · spring damping 18, stiffness 220.
**Web fallback:** if Reanimated breaks `npm run build:web` or bloats the bundle, web falls back to CSS transitions only (E1, E2, E4, E7 kept; E8 kept as a CSS fade, sheets slide without the spring; E3, E5, E6 become instant) and native keeps the full set. Stop and ask Ryan if the web JS grows by more than 25%.

---

## F72. Athlete Today (Lift tab; clients of a trainer see F-C)
**Entry:** Lift tab. **Style:** Cards (A). **Visual:** `proposals/2.5.0-mockups.html` section 1, frames "A Cards".
**Order (unchanged):** header, pain card, leave notice, consent banner, easing note, captain line, readiness card, notices, attendance, rack card or pick card (F67), Today card, Fuel card, This week card.
- Today card holds the day-type pill, session name, focus, block and length pills, three exercise rows with icon tiles, "+ n more", Start workout. Fuel and This week stay cards. Week count ticks once (E3). The Start card plays E5 once, on its first appearance each day.
- Banners (pain, consent, easing, lightened) use the raised fill with a 4 px left bar in the warning colour and warning text; text carries the meaning.

| State | Look |
|---|---|
| Full | As above |
| Empty: no program | Existing cards ("No program yet" / "You're on {team}") restyled; buttons keep their wording |
| Empty: rest, match, break day | Existing H2 and line; Extra recovery stays a ghost button |
| Loading | Local data, normally instant. If a team sync passes 300 ms: Skeleton for the Today card only (E4) |
| Error / locked | Consent: disabled button "Logging unlocks after consent." at 40% with the banner above. Pain: not dismissible, unchanged order |
| Done today | Pill "Done today" in the achievement fill; Start becomes "Log it again" |

**Strings:** all existing. **Changed:** "🏠 Home" and "🏠 Light home" lose the emoji and use a house icon with the same words. **Board:** nothing here reaches the board; no athlete-visible absence. **Flag off:** 2.4.4 Today.

## F73. Workout, set logging, rest countdown, Done
**Entry:** Start workout (Today), the plan, or resuming a draft. Stack screen, no tab bar, keeps awake. **Visual:** `proposals/2.5.0-mockups.html` section 2, frames "A".
- **Set row:** SetChip, weight field, "x", reps field. Tapping the chip logs the set (E7, buzz as built, weight carries forward as built).
- **Rest (A, docked ring):** docked bar: label "Rest" plus the exercise name, RestRing with the clock, then -15s, +15s, Skip (56 pt). The exercise card stays visible. Clock digits swap instantly (never ticker). Rest done: the dock becomes the primary fill with "Rest done. Next set." for 4 s as built. While the room clock is paused (F65), the rest ring and clock freeze.
- **Done screen:** "Done" title, Sets and Minutes ScoreNumbers tick up (E3), "New best" card in the achievement fill, existing notes. No confetti.
- Header counts ("Exercise 2 of 6 · 5 of 22 sets") and the progress bar keep their values; the bar fill animates via transform scale, 200 ms.

| State | Look |
|---|---|
| Full | As drawn |
| Empty | "Workout not found." on the page background with Back |
| Loading | Draft read is local; show nothing (no skeleton under 300 ms) |
| Locked (minor, no consent) | Existing ConsentBanner plus Back |
| Error | "No sets checked off" alert on Finish with 0 done (existing); network never blocks logging |
| Stations / rack rotation | Same chips and dock; rotation clock uses RestRing and ScoreNumber on phone |

**Strings:** all existing. New screen-reader labels only: "Set {n}, done" / "Set {n}, not done"; rest ring "Rest, {m:ss} left", announced at start, at 10 s and at done. **Board:** workout still shares only sets done, exercise name, set x of y, last set's reps and when rest ends; no weight, RPE or note. **Flag off:** 2.4.4 workout.

## F74. Progress
**Entry:** Progress tab (athletes). **Style:** Cards. **Visual:** `proposals/2.5.0-mockups.html` section 3.
- Jump test button, then two ScoreNumber stat cards (E3 once per session), Personal bests as logbook rows inside a card, the Strength line chart (low-contrast grid, direct end-point label), then the existing History, Check-ins and Body weight cards, restyled only.
- **Stat cards use only labels already on this screen.** The mock-up's stat labels are demo copy.
- **Chart label:** "Estimated strength, last 6 weeks" (also the chart's screen-reader summary). The existing History list is the text alternative; no new table.

| State | Look |
|---|---|
| Full | As drawn |
| Empty | Existing empty lines, same card; the chart area shows the existing empty text instead of an empty axis |
| Loading | Skeleton blocks (E4) after 300 ms |
| Error | Existing inline message under the card; retry is the existing pull-to-refresh |

**Board:** none of Progress (check-ins, body weight, lift tests, estimated maxes) can reach a board. **Flag off:** 2.4.4.

## F75. Coach Team home
**Entry:** Team tab (coach). **Style:** Logbook rows (B). **Visual:** `proposals/2.5.0-mockups.html` section 4, frames "B".
- One row per team: name, "{n} athletes · Code X", status line, "Today: {session}" and the "View workout" link (44 pt) left; ScoreNumber "12/16" with "trained this week" right (E3). The achievement pill is replaced by the number plus a check at 100%.
- "New team" stays a primary button under the list.

| State | Look |
|---|---|
| Not signed in | Card "Sign in to manage teams" and button, existing |
| Empty | "No teams yet" card, existing |
| Loading | First sync with no cache: three Skeleton rows; otherwise pull-to-refresh as built |
| Error | `lastError` in error text under the header, existing |
| Demo / needs update | Notes, existing |
| Full | As drawn |

**Strings:** existing. **Board:** n/a (Open coach board stays on the team page with its personal-device hint). **Flag off:** 2.4.4.

## F76. Coach racks, roster, trainer client list (styling)
**Entry:** racks (F66), roster from the team page, client list from the trainer team page. **Style:** Logbook. **Visual:** `proposals/2.5.0-mockups.html` section 5 and `proposals/2.5.0-mockups-c.html` sections 2 and 8.
- GroupHeader per rack ("No rack" first), 44 pt outlined Place button, one-line athlete rows, SearchField, placing bar. Selected athlete: check plus 2 px ink outline. Roster and client list reuse LogRow with their existing chips at the right.
- Drag stays as built; tap fallback and screen-reader actions unchanged. Levels and positions show to the coach only.

| State | Look |
|---|---|
| Full | As drawn |
| Empty | "No racks today." / "Everyone has a rack." / "No clients yet. Share your code to invite them." (existing) |
| Search miss | "No client matches "{query}"." (approved Dec 10) |
| Over the rack size | Row note "Over the rack size." in muted text, no warning colour |
| Offline | "Connect to place athletes." with Place disabled |
| Loading | Skeleton rows after 300 ms |

**Board:** racks reach the board only as the existing arrange-by-rack grouping; no counts, no "Full", no who picked. **Flag off:** previous racks and roster screens.

## F77. The board
**Entry:** Open coach board (coach, new tab, F11 hint, as built). Always dark in both themes, 1920 x 1080 reference. **Visual:** `proposals/2.5.0-mockups.html` section 6, frames "B".
**Data and layout:** unchanged, including compact tiles below 120 px, paging, ticker, season view and the "Powered by" signature. Presentation only.
- **Scoreboard tile (B):** a 56 px numeral at 1080p at the tile's top right: sets done / total while lifting or done, the rest clock while resting; the state pill stays. Not drawn on compact tiles.
- **Flat, dark, static:** no motion, no shadow, no ticker, no effect. Existing rack rings and the accent Done border remain. Numbers swap instantly.
- Paused (F65b): the word Paused above the frozen number; nothing else new.
- Text floor: nothing important under 20 px at 1080p; text contrast at least 7:1 (F80 board rows).

**Board shows (unchanged):** board name, group, "PR" badge (no number), resolved exercise (never "your version"), "Set x of y · last set N reps", "Sets x / y", state pill (Warming up, Lifting, Rest m:ss, Done, Not started), "Up first: {exercise}", "Finished {time}", testing-day progress ("Jump tests n / 3", "Strength check ✓" and jump changes as built), stat blocks, ticker, rotation clocks.
**Board never shows:** see the G-4 table below. `SessionSummary` and `CoachingNote` are not imported under `src/app/board/` or the effort board.

| State | Look |
|---|---|
| Full / test day / break / season | As built, restyled only |
| Loading | "Loading…" on Carbon, as built |
| Not the coach | "This board is only for this team's coach." and Sign in, as built |
| Disconnected | "Reconnecting… Last update {n}m ago." banner; tiles keep last values |
| Empty | As built |

**Strings:** none new. "Scan to check in" (QR label) is left as is. **Flag off:** the 2.4.4 board.

## F78. Sign-in and onboarding
**Entry:** Welcome, Log in, Create account, age gate, role, team code, name, position, level, week, gym. **Style:** Cards (one card per step). **Visual:** `proposals/2.5.0-mockups.html` section 7 and `proposals/2.5.0-mockups-c.html` section 5.
- Wordmark and badge: unchanged assets, no effects. Form in one card; labels visible above 44 pt fields; placeholder is never the label. One primary button per card; Back is a ghost button; links are 44 pt targets.
- Option steps (role, experience): OptionCards, selected = 2 px ink outline plus a filled radio. No step counter (no step has one today).
- Error: sentence under the field group in `errorText`, field border in `error`, `accessibilityRole="alert"`. Fields keep their values. Password allows paste and password managers (as built).

| State | Look |
|---|---|
| Default | Primary disabled at 40% until fields are valid |
| Busy | "Signing in…" / "Sending…" on the button, disabled |
| Error | "That email and password don't match. Try again." and existing messages |
| Not eligible, forgot password, demo note | Existing, restyled |

**Strings:** all existing. **Board:** n/a. **Flag off:** 2.4.4 sign-in and onboarding.

## F79. Remaining screens, by style
Each keeps its states and strings. A visual check against the old screen in both themes is part of acceptance.
| Screen | Style | Note |
|---|---|---|
| Recovery, exercise detail | Cards | No new numbers |
| Plan tab (athlete) | Cards | Week strip uses day-type tones from `theme.day` |
| Plan, week planner, calendar (coach) | Logbook | Rows, 44 pt chips |
| Testing screens | Cards + Scoreboard | Jump results as ScoreNumber; results never leave the athlete and coach views |
| Effort board (phone) | Logbook + Scoreboard | Rank numbers as ScoreNumber; own row keeps the 12% accent tint; G-4 unchanged |
| Sheets (consent, choices, equipment, easing) | Cards on `surfaceRaised` | E8 spring; scrim per F70b |

---

## F-C. Part C screens
**Visual:** `proposals/2.5.0-mockups-c.html` (approved as the design for the build, Dec 10). One design per screen, dark and light. Nothing on these screens reaches a board.

| Screen | Entry | Style, components | Effects | Flag off | Board |
|---|---|---|---|---|---|
| Fuel tab | Fuel tab (athletes; no Fuel tab on trainer teams) | Cards; Chip row (44 pt, wraps), Card, plate bar, food columns | E1, E2 (light), E8 on first open | 2.4.4 Fuel | Nutrition never reaches it |
| Trainer client list | Trainer team page, Clients chip | Logbook; SearchField "Find a client", sort Chips, LogRow (3 lines, level chip, flag pills, chevron), Skeleton | E1, E4 (after 300 ms) | 2.4.4 list | None |
| Trainer client detail | Tap a client row | Cards; Card, flag line, Button | E1, E2 | 2.4.4 detail | None |
| Client Today | Today tab (clients of a trainer) | Cards; same as athlete Today A (icon tiles, week dots); rack card as built, no pick card, no Pause | E1, E2, E8, E5 on the Start card once a day | 2.4.4 client Today | None |
| Settings | Gear on any tab | Logbook; section Labels, 56 pt rows, 44 pt Toggle, danger Button | E1 | 2.4.4 Settings | None |
| Onboarding, role and experience | Welcome, Create an account | Cards; OptionCard, Back and Next | E1 | 2.4.4 onboarding | None |
| Readiness check | Lift tab, above the Today card | Cards; 44 pt score cells, Chips, Button | E1, E2 | 2.4.4 card | Never (check-ins) |
| Pick your rack (F67) | Lift tab, rack slot | Cards; 56 pt rack rows, "Full" in muted text | E1, E2, E8 on first open | No card | Nothing new |
| Coach racks (F66) | Team, Racks | Logbook; SearchField, Rack size stepper, GroupHeader with 44 pt Place, 44 pt rows, selected row | E1 | 2.4.4 RackBoard | Existing rack grouping only |
| Paused, coach clock (F65) | Team screen clock bar | Scoreboard; ScoreNumber 88 with label, Resume primary, Rotate now disabled | None (frozen) | No Pause or Paused | Frozen number plus the word, as F65b |
| Paused, athlete countdown (F65) | Rotation or stations screen | Scoreboard in a Card; RestRing frozen, set rows and Done usable | None (frozen); E6 resumes on Resume | No Paused | None |

**Screen notes.**
- **Fuel:** the day card leads with "Carbs before, protein after.", with the existing day summary under it. General food-timing copy only, never with amounts, goals or body weight (Legal ruling, Ryan, Dec 10). The plate bar keeps the percentage shares as built (shares of a plate); restyle only. Targets stay on the device (G-3).
- **Trainer client list:** flagged clients sort first, as built. Flags use the warning text colour plus the "!" mark and the words, never colour alone.
- **Client detail:** the mock-up shows the goal once ("Strength · week 3 of 8").
- **Settings:** Delete my account and Erase all data stay where they are, set apart by a hairline and 24 px above, outlined in the error colour. Typed confirmation unchanged. Position chips keep the existing chip style.
- **Readiness check:** existing words; 1 to 5 scores are 44 pt cells with a `borderControl` outline, chosen score filled. Check in stays disabled at 40% until all three scores and the pain answer are set.
- **Selected and ticked states** always use shape (fill, check, 2 px outline) as well as tone; toggles show a check in the thumb when on.

**States.** Drawn: full for every screen, plus loading, empty and search miss for the client list and four pick-card states. Not drawn, same card with the existing string: Fuel, readiness saved ("Checked in", Edit), Settings sync off or demo, onboarding Not eligible, pick-card offline and save error (F67b), coach racks empty and offline (F66d), coach clock saving and offline (F65d). Loading anywhere is Skeleton after 300 ms, static grey under reduced motion.

---

## F80. Contrast, checks, acceptance
Ratios from the hex values with the WCAG formula.

### Text (needs 4.5:1; large text 3:1)
| Use | Theme | Foreground | Background | Ratio |
|---|---|---|---|---|
| Primary text | Dark | `#FFFFFF` | Carbon / Graphite / Raised | 19.7 / 16.9 / 14.8 |
| Secondary text | Dark | `#A7ABB2` | Carbon / Graphite / Raised | 8.5 / 7.3 / 6.4 |
| Muted text | Dark | `#8A8F97` | Carbon / Graphite / Raised | 6.05 / 5.18 / 4.54 |
| Error text | Dark | `#FF6B6B` | Carbon / Graphite / Raised | 7.09 / 6.07 / 5.32 |
| Warning text | Dark | `#E2A336` | Carbon / Graphite / Raised | 8.9 / 7.7 / 6.7 |
| Primary text | Light | `#0B0B0C` | Chalk / Mist | 19.7 / 17.6 |
| Secondary text | Light | `#3A3D42` | Chalk / Mist | 10.9 / 9.7 |
| Muted text | Light | `#5E636B` | Chalk / Mist | 6.05 / 5.40 |
| Error text | Light | `#C42B30` | Chalk / Mist | 5.62 / 5.02 |
| Warning text | Light | `#8A5A00` | Chalk / Mist | 5.93 / 5.29 |
| Primary button label | Dark / Light | Carbon on Chalk / Chalk on Carbon | | 19.7 |
| Achievement pill | Dark / Light | Carbon on `#C9CDD2` / Chalk on `#3A3D42` | | 12.3 / 10.9 |
| Board text | Dark | White / `#C9CDD2` on Graphite tile | | 16.9 / 10.6 |
| Board signature | Dark | Steel on Carbon | | 8.5 |
| Pill text on accent | Dark | Carbon on preset accent | | at least 4.5 (brand guide §7) |

Old values replaced: muted `#6B7078` (3.95 on Carbon, 3.38 on Graphite, 4.45 on Mist) and dark error `#E5484D` (4.31 on Graphite, 3.77 on Raised).

### Non-text (needs 3:1)
| Use | Theme | Colour | Against | Ratio |
|---|---|---|---|---|
| Control outline (`borderControl`) | Dark | `#7A7F87` | Carbon / Graphite / Raised | 4.88 / 4.18 / 3.66 |
| Control outline (`borderControl`) | Light | `#80858D` | Chalk / Mist | 3.71 / 3.31 |
| Ticked chip fill and check | Dark / Light | Chalk on Carbon / Carbon on Chalk | | 19.7 |
| Ring and bar fill | Dark / Light | Chalk, Carbon | their card | 16.9 / 17.6 |
| Icons carrying meaning | Dark / Light | Muted text colours | their card | 5.18 / 6.05 |
| Error field border | Dark / Light | `#FF6B6B` / `#C42B30` | their card | 6.07 / 5.62 |
| Card edge, dividers, ring track | Both | `border` | page | decorative only |

### Checks (acceptance, UX)
- [ ] Text 4.5:1 and control outlines 3:1 in both themes, on every surface they sit on.
- [ ] The contrast fixes (`textMuted`, dark `errorText`, `borderControl`) apply with `uiRedesign250` on and off.
- [ ] Targets 44 pt (56 pt in workout), 8 pt between targets.
- [ ] Each effect appears only where F71 allows it; E5 plays once, only on the Today Start card. Reduced motion on: every effect shows its final state; nothing loops.
- [ ] Dynamic Type at the largest size and a 375 px phone: nothing clipped, labels wrap, numerals cap at 1.3x.
- [ ] Dark and light each tested, not inferred. Screen-reader order matches visual order; icon controls have names; selected, pressed and disabled states are announced.
- [ ] Press feedback does not shift layout; sheets and dialogs keep focus and have a close control.
- [ ] `uiRedesign250 = false` returns every screen to 2.4.4 (except the contrast fixes), with a screen-by-screen visual check.
- [ ] Board: data and background unchanged, flat, no motion, text floor held; the G-4 table holds.
- [ ] Team accent appears only on the board and effort board.
- [ ] No competitor or library name, screenshot or code in the app or site.
- [ ] Web build: Reanimated passes, or the CSS-only fallback (F71) is in place; web JS growth reported, and Ryan asked if over 25%.
- [ ] `npx tsc --noEmit`, `npx expo lint`, `npm run build:web` pass.

---

## What to hide where (G-4 summary)
| Surface | Never shows from this release |
|---|---|
| Board | Weights, loads, RPE, percentages, lift test results, estimated maxes, check-ins, pain, bodyweight, nutrition, experience level, cues, week notes, "your version", rack size, "Full", No rack counts, who picked, pick times, move tags, absence, pause reasons or duration, "Next" for a waiting athlete, any effect or motion |
| Athlete screens | Who hasn't picked, unplaced athletes, absence, levels and positions of others; names on racks only by the board-name rules; Who's here never called "check-in" |
| Teammates | Unplaced athletes; names other than by the board-name rules |
| Trainer teams | No racks, no pick card, no Pause |

`SessionSummary` and `CoachingNote` stay out of `src/app/board/` and the effort board. Pause adds only the word Paused and a frozen number to the board.

## Strings
**Pause (F65):** Pause · Resume · Paused · "Rack rotation · B · Round 2 of 4 · Paused" · "Rack rotation · B · Round 2 of 4 · Paused at 0:42" · "Stations · Paused at 4:12" · "Resume to rotate." · "Paused · 0:42 → Position 4 (Dead Bug)" · "Your coach paused the clock." · "Resumed · 0:42" · "Paused. Rotate in 0:42." · "Resumed. Rotate in 0:42." · "Space start · P pause · R rotate · + 15 s · E end"

**Racks screen (F66):** (coach-only hints Y1–Y5 are in `docs/specs/v2.5.0.md` Part B and §New strings, e.g. "Suggested: 3 per bar.") Find an athlete · Clear search · No athlete matches "{query}". · "5 of 16 have no rack" · No rack · "Everyone has a rack." · "No racks today." · Rack size · Set rack size for this rack · "Over the rack size." · Place · Here · Cancel · "Placing Jordan M. Tap Place on a rack." · "Jordan M. placed on Rack 2." · "Jordan M. placed on Rack 2. Rack 2 has 5, rack size is 4." · "Jordan M. joins Rack 3 at the next rotation." · Fill racks · "3 athletes didn't fit. Raise the rack size or place them by hand." · Shuffle everyone · "Shuffle everyone? Racks athletes picked will change." · Shuffle · "Connect to place athletes."

**Athlete pick (F67):** Pick your rack · "Choose where you'll lift today." · Full · "3 / 4" · Change · Yours · "You're on Rack 2" (existing F18) · "Rack 2 just filled. Pick another." · "All racks are full. Your coach will place you." · "Racks are set for today." · "You're not on a rack yet. Your coach will place you." · "Couldn't save your rack. Try again." · "Connect to pick a rack."

**Redesign:** "Find a client" (trainer client list only) · "Carbs before, protein after." (Fuel) · chart label "Estimated strength, last 6 weeks" (Progress).
**Changed:** "🏠 Home" becomes icon + "Home"; "🏠 Light home" becomes icon + "Light home" (F72); "🏋 Weight room" becomes icon + "Weight room" (session screen). Trainer list search miss: "No client matches "{query}"."
**Screen-reader only:** "Set {n}, done" · "Set {n}, not done" · "Rest, {m:ss} left" · "{name}, selected" (rack row) · "Fewer" and "More" (rack size stepper).
**Mock-up demo copy, not approved:** the Progress stat labels in part A, "Lower" as the category label, set-row unit labels "lb" and "reps", and all names, team names and program names.

## Settled Dec 10 (Ryan, round 5)
- **Pick your rack names:** one muted names line under each rack row (board-name rules, "Athlete" for anyone else), truncated with "+n". It isn't drawn in the mock-up; build it in the row style of F67.
- **Consent not recorded (minor):** no pick card. Show "You're not on a rack yet. Your coach will place you."
- **Start:** straight from the coach racks screen. Its Start button starts the clock and closes picking. The board keeps its pre-start screen. F64 does not render.
- **Build with Rack rotation:** makes empty racks with names only. Each day starts empty with those names.
- **Flag turned off mid-pause:** clients ignore `paused_at` and the coach restarts the block.
- **2.4.3 Start screen** (`src/app/start/[teamId].tsx`, round 6): keeps Who's here (coach's device only) and Start, and drops its build-racks-from-Who's-here step. The racks screen's Start opens it. Late arrivals join the smallest rack with room, else the coach places them.
- **Pick deletion** (round 6): past-day picks never show and are deleted on the coach's next rack use (amended Dec 10); no scheduled job.
