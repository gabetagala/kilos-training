# BLOCK 01 — 12 weeks · "Armored V-Taper"

> ⚠️ **2026-12-02 (last) — Saturday is the skip day.** His call, after the
> honest rating flagged six days as the biggest risk for a dad: "will we hit
> every muscle if we remove Saturday?" → make it the official skip day.
>
> - **Why Saturday:** the only day without a main lift. Without it every
>   target still holds except forearms (their carries live there): 9–10.5
>   sets a full week, 5–6.5 a skip week, still above MEV. Upper back dips
>   11.5 → 10.5 (target 10).
> - **What a skipped Saturday costs, and where it goes:** about half the
>   engine (~20 → ~9 min a week), the back extensions and the carries.
>   None of it fits a weekday: every one sits at 27–30 min, the front squat
>   and RDL rests stay free (the axial pair rule), and the other free slots
>   would cut chest or side delts. So a busy Saturday moves to **Sunday**
>   first (the calendar opens any day's session); missing both is the
>   accepted cost. Thursday's core holds and Night Back keep the trunk work
>   going that week.
> - **In the app:** `skippable` on the session, `SKIPPABLE_SESSIONS` in
>   `program.js`; REST_WEEKDAYS is now Sunday + Saturday, so a missed
>   Saturday never breaks the streak (a done one still counts).
> - **Rollback rule changed:** Thursday skipped two weeks running, or the
>   anchors stall twice → Thursday rests again. Saturday left the rule.
> - `scripts/verify-program.mjs` passes 44 checks; the new one proves the
>   skip week (and fails if the forearm exception is removed).

> ⚠️ **2026-12-02 (later the same day) — the four-week loop.** His ask:
> "more dynamic but hits the same way + builds my engine and body, and try
> not to repeat any workout for 1 month so it's more varied like CrossFit
> BUT it still hits my goals." No new gear: barbell, DBs, plates, the rig
> (pulley, bar, rings), the box.
>
> - **The anchor lift stays all block; everything after it rotates.** Each
>   lift day has four pieces, one per block week (A is the piece the day
>   had, so week 1 is familiar); the same four come back each month to beat.
>   Mon: Wings · Row & Release (superset, real rest) · Clap & Row · Wings
>   Ladder (reps step down). Tue: Upper EMOM · Upper For Time · Upper Giant
>   Set · Upper Ladder. Wed: Step-Up & Curl · Lunge & Curl · Step-Up EMOM ·
>   Heavy Step-Ups. Thu: Back EMOM · Back Giant Set · Row & Raise + Back For
>   Time · Back Ladder. Fri: Legs & Push-Ups · Lunge EMOM · Lunge & Release
>   (last set max) · Legs & Lungs. Sat: the suicides every week, three weeks
>   in four with a 20 s partner move in every other 75 s round (bear crawl,
>   jumping jacks, lateral shuffle) — every other, so the turns stay sharp.
> - **Reduced days never race** (independent review): short, ramp, amber,
>   tired and unchecked doses run the for-time pieces on a clock under a
>   plain name (`plainName`), so no reduced-day time becomes the score to
>   beat; heavy and ladder weeks go flat the same way.
> - **New moves, same muscles:** hand-release push-up, DB curl to press,
>   strict chin-up, DB reverse lunge (DBs at the sides), lateral shuffle. The
>   curl to press, chin-up and reverse lunge are pace-banned; the reverse
>   lunge holds the 2:30 floor like the DB split squat.
> - **Engine:** the for-time weeks (Tue and Thu) run only movements that may
>   go unpaced — the rows stay on a clock, which is why Thursday's engine
>   week has two halves. Measured: ~15 → 15–26 min a week in engine work
>   (avg ~21), plus denser Saturday rounds. Week A of each month adds none.
> - **Thrusters and burpees:** from month 2, one of them every week
>   (Wednesday's metcon), same carve-out terms, never after the heavy
>   step-ups. Rule 7 stands as the rollback.
> - **Retired:** the EMOM day (2026-10-10) — the loop gives every day an
>   EMOM week, and an overlay would make "beat last month" compare two
>   different pieces. The rep-out week lives on Friday's Lunge & Release,
>   the heavy week on Wednesday's Heavy Step-Ups.
> - **Measured:** every week still clears every target (lats 13 · chest
>   15–16.5 · side delts 16 · biceps 15.5 · triceps 12–13.5 · forearm 9–10.5 ·
>   upper back 11.5–12.5 · quads 9 · glutes 9–10.5 · hams 6). Days 25.8–29.9
>   min. `scripts/verify-program.mjs` passes 43 checks, two of them new: no
>   day repeats its workout inside a month, and the anchor stays all month
>   (and the reduced-day check now also catches FOR TIME and unchecked days).

> ⚠️ **2026-12-02 — six 30-minute days, the rehab at night, dynamic over
> static.** His calls, one conversation: days "a little bit too long … at
> the end I'm gassed"; "being a dad … max it out around 30 minutes";
> CrossFit's shape (warm-up → strength → the main piece → accessories last);
> "break down my rehab … I can do it later at night"; "build up my upper
> volume … ok if we fill up Thursday"; suicides, not sprints ("not sure I'm
> there yet"), with rain options; RDLs and Bulgarians "make me feel so
> unproductive"; and, with his back feeling better, "do real" thrusters and
> burpees.
>
> - **The week:** Mon pull + hinge · Tue dips & arms · Wed legs · **Thu back
>   & shoulders (new)** · Fri press + legs · Sat suicides & carries · **Sun
>   rest**. Every day ≤ 30:00 on the honest estimate (verifier cap 45 → 30,
>   floor 30 → 20). Weekly ~170 min against the ~272 that broke him on
>   2026-11-10. **Rollback rule:** Thursday or Saturday skipped two weeks
>   running, or the anchors stall twice in a row → Thursday rests again.
>   (Saturday left this rule the same day: it became the skip day.)
> - **Night Back** (`rehab.js`, ~24 min, any night, aim for 5, counted on
>   Home and under today's card on the program page): t-spine reach, couch
>   stretch (60 s a side), both hip-rotation holds, two sets each of hollow
>   hold, side plank and bird dog, the side-hip move (one per phase), a back
>   extension hold on the bench (2 min: 3 × 40 s → 2 × 60 s → one 2:00 by
>   phase), the two folds. V2 on 2026-12-08: stretches add up across nights
>   (≥5 min a week over ≥5 days), holds need a real dose each night. At five
>   nights it is more of every piece than the two Back & Hips days gave. Tuesday keeps the Pallof press; Saturday keeps the core
>   primer, back extensions, carries and leg raises. Night is the right time
>   for the folds — the morning rule has nothing to guard.
> - **Swaps (same muscles, moving):** DB split squat → weighted box
>   step-ups; Bulgarian → DB front-rack reverse lunges; band fly → push-ups;
>   lying extension → diamond push-ups; calf raises gone (jumps, pogo hops
>   and suicides train calves, uncounted — calves joined EXPECTED_LOW). Rows,
>   pull-aparts and Y-raises stay — he enjoys them, and ring rows aren't
>   better. **The RDL stays** (his call): it is the baby-pickup lift.
> - **Moves:** dips Fri → Tue (anchor, first and fresh); Friday's pull-ups
>   → Thursday's anchor; pulldowns into Tue and Thu EMOMs; Wednesday's power
>   block out (Friday's jumps carry power, now 2 rounds); Wednesday's metcons
>   cut to 4 min, and no rep-out week on the step-ups (it broke the cap).
> - **Thrusters and burpees — HIS CALL, against the standing ban.** Box
>   versions were offered first. On carve-out terms: light DBs, five a
>   minute on an EMOM, never for time (`OPEN_PACE_BANNED`), in Wednesday's
>   finisher slot (only a Good morning serves it; the first waking hour
>   drops it), once a month each (from month 2: one of them every week — see
>   the four-week loop above). Rule 7 is the rollback: two flare-ups →
>   push press / jumping jacks for the rest of the block.
> - **Suicides** (lines at 5, 10, 15 m, one every 75 s, ~70% → ~80% →
>   ~80% with faster exits): the line is touched with the FOOT, the turning
>   side alternates, three chop steps into every line. Rain: high knees or
>   shadow boxing, and the swap lasts that day only (`swapToday`).
> - **Independent coach + physio review (same day), taken:** Night Back
>   follows the morning back check (a stiff morning drops its folds, a red
>   one serves the Daily Reset); thrusters on the 2:30 floor (`SPINE_LOADED`,
>   a 75 s clock a station) and moved off the heavy step-up weeks (3, 7, 11);
>   the three core holds also close Thursday, so the trunk work runs Thu and
>   Sat whatever the nights; Night Back's side plank steps 30 → 40 → 45 s;
>   Tuesday's push-ups feet-elevated and its curl palms-up; Saturday's
>   carries before the back extensions; no heavy week on Friday's lunges; the
>   front squat waits out the first waking hour (`morning`). **Not taken:**
>   box thrusters and bench burpees (his call stands: real ones), and Monday's
>   fourth lateral set (a 2026-11-16 decision, untouched).
> - **Rollback rule, extended:** Night Back under two nights a week, two
>   weeks running → a back day returns to the calendar.
> - **Weekly fractional sets, before → after:** lats 10 → 13 · chest 12 →
>   16.5 · side delts 10 → 16 · biceps 9.5–11.5 → 15.5 · triceps 12 → 12 ·
>   upper back 8.5–12.5 → 11.5–12.5 · forearm 9 → 9 · quads 9–13 → 9 ·
>   glutes 12–14 → 9 · hams 7.5 → 6 (agreed) · calves 6 → uncounted. Targets re-cut: triangle
>   12, biceps 12, triceps 10, upper back 10, legs 8, hams 6.
>   `scripts/verify-program.mjs` passes all 41 checks.

> ⚠️ **2026-11-16 — Monday's pull-ups are an EMOM 8 of clusters.** His
> observation: "for every workout I can only really do 3 sets max, unless
> it's a pure EMOM, so it's fine." The cap is on **hard sets** (sets taken near
> failure), not on sets. The same reps in small sets far from failure recover
> much faster (Morán-Navarro 2017: 6×5 vs 3×10 at the same load, a day or two
> quicker). The pull-up anchor was the one lift over his cap (4 × 5–8 on E2M),
> and it suits clusters best: bodyweight, no setup, spine stacked. Now:
> **3 strict reps at the top of every minute for 8 minutes**, laterals right
> after the pull-ups on the even minutes (four sets, as before). The rung is
> earned: every minute clean → 4 a minute → 5; from week 9 the pack goes on
> after a Monday with every minute at 5, then back to 3 a minute. Same eight
> minutes, 24–40 reps against the old 20–32. Each minute counts as **half a
> set** in the volume audit (`credit: 0.5`), so lats hold at 10 a week; ramp,
> short and tired days trim two minutes wherever they'd trim one set. No
> reps-left question after it (nothing goes near failure). **Where it does not
> fit:** the front squat, RDL and split squats (spine-loaded: IRON RULE 2's
> rest floor, and more reps under load means more bracing for the DDD back);
> the DB presses (picking DBs off the floor every minute); the isolation work
> (cheap to recover, and it only works near failure). Wednesday's Power, Friday's
> Jumps and Saturday's sprints were already built this way. **Friday's dips and
> pull-ups would suit it too, but Friday is full** (up to 42.9 of 45 min), and the
> calf raises can't move to Wednesday (that runs 48.5). They stay as three
> hard sets for now.

> ⚠️ **2026-11-10 — five days, three sets, two real rest days.** His call:
> six training days plus a Sunday of holds was more than he could recover from
> ("I cannot do almost every day"), Saturday had quietly stopped happening, and
> "the most I can do is 3 sets, 4 if we really need — after that my body just
> gives out". The week is now **Mon lift · Tue Back & Hips · Wed lift · THU
> REST · Fri lift · Sat Back & Hips · SUN REST**. Thursday and Sunday are a
> walk; Thursday's **Easy Back** (the old Sunday holds session, no lifting, no
> back extension) is there if the back wants it, opt-in and never the day's
> ask. **No exercise runs more than three sets** — the one exception is
> Monday's pull-up anchor at four, because at three the lats fell to 9 a week.
> Thursday's work was re-homed, not just deleted: its laterals joined Tuesday's
> pump (now **Arms & Delts**), its calves took the cable leg curl's seat on
> Friday (**Dips, Pull-Ups & Calves** — the hamstrings reach Saturday's sprints
> fresher), its rows and curls left (they were the surplus). The back
> extension runs **Saturday only** — it can't move to Tuesday, the morning
> after the RDL. The volume targets were re-cut to what a five-day week
> delivers: the triangle (lats, chest, side delts) at 10, arms and legs at 8,
> support at 6–7, rear delts at MEV. Before → after, weekly fractional sets:
> lats 12 → 10, side delts 13 → 10, chest 14 → 12, biceps 18.5–20.5 →
> 9.5–11.5, triceps 14 → 12, quads 11–15 → 9–13, glutes 13.5–15.5 → 12–14,
> hams 10.5 → 7.5, upper back 14.5–18.5 → 7–11; weekly time ~272 → ~200 min.
> Neither rest day breaks the streak (`REST_WEEKDAYS`). The restart ramp now
> steps anchors relative to each lift (ramp 1 one set short, ramp 2 the
> lift's own count) — the old absolute 3/4 would have asked MORE than a
> normal week once the anchors dropped to three. `scripts/verify-program.mjs`
> passes all 41 checks on it.
>
> **Big lifts first (same day, his call):** "I'd rather have big compounds at
> the start … so I do them with the highest energy." Friday was the one day
> that broke it — the split squats were the last block, ~30 min in. They now
> follow the press: Warm-up → Jumps → incline press → **Legs & Back** → Dips,
> Pull-Ups & Calves. The press stays first (the anchor-first rule); the dips
> start ~25 min in, still inside round 3's 30-minute line. Monday (pull-ups →
> RDL) and Wednesday (power → front squat → split squats) already led with
> their big lifts.

> ⚠️ **2026-10-10 — reworked after independent coach + physio QA.** Fixed
> anchors (pull-up / front squat / incline DB press) that progress weekly;
> isolation moved to Tue/Thu pump blocks; morning back check (Good / Stiffer /
> Sore + short sleep) sets an amber or red day and gates every load increase;
> back extensions Tue + Sat only (3×12); Back & Hips runs open → McGill Big 3 →
> contract → folds; calves, slider leg curls, lying DB extensions, incline
> Y-raises added; honest time (changeovers) and honest set credits in the
> verifier (33 checks). See the rework plan's v2 for the full list.

> ⚠️ **2026-10-09 — the lift days left EMOM40.** Each lift day is now a
> day-specific warm-up, the anchor, and short named supersets / giant sets on
> timed rest (Wed keeps one power EMOM; Mon closes on a scored finisher), and
> no two days share a shape. Exercises stay fixed; each block rotates its
> DELIVERY by week — SETS / HEAVY / FOR TIME (only where every movement is
> pace-safe) or LAST SET MAX. The RDL runs Mon + Fri. Friday's pull-up step
> is now 4 → 5 → 6. Source of truth is still
> [src/workout/program.js](src/workout/program.js); `scripts/verify-program.mjs`
> passes all 31 checks on it.

> ⚠️ **2026-08-11 — PARTIALLY HISTORICAL.** The sessions were rebuilt
> 2026-08-10/11 (full-body EMOM days, one-pulley rule, single-number reps) —
> [src/workout/program.js](src/workout/program.js) is the source of truth,
> audited by `scripts/verify-program.mjs` and printed by
> `scripts/block-sheet.mjs`. In particular the **Phase 1/2/3 rotation table
> below is superseded**: accessories rotate WEEKLY via 4-deep pools (DB ↔
> band laterals, chest-supported DB row every week, band flies, band
> pull-aparts, the triceps rope as each Wed/Fri piece's single pulley
> station), the one phase step left is Friday's
> pull-up reps (3 → 4 → 5 — the anchor round steps died with the 2026-08-11
> EMOM40 cap: every day fits 40 minutes), and formats rotate
> EMOM ↔ EMOM-descending. The evidence rationale, test-week cadence and
> deload-checkpoint sections below still stand.

> Planned 2026-08-07 off a three-agent research run (CrossFit programming
> practice · concurrent-training and volume evidence · spine-safe conditioning
> for DDD). Sources are cited inline where a number is doing real work.
> Pairs with [TRAINING.md](TRAINING.md) (the sessions) and
> [src/workout/program.js](src/workout/program.js) (the data).

---

## The honest framing, first

**Three 4-week phases are an organising device, not a physiological mechanism.**
Volume-equated meta-analysis puts periodized vs non-periodized hypertrophy at
**ES ≈ 0.13** — negligible. Linear vs undulating: **SMD = 0.02**. For strength
it's better but still modest (ES ≈ 0.31), and only in trained lifters.
([Research Portal](https://research.regionh.dk/en/publications/effects-of-periodization-on-strength-and-muscle-hypertrophy-in-vo/) ·
[Stronger by Science](https://www.strongerbyscience.com/periodization-data/))

So the phases earn their place because they give you **three clean windows for
rotating accessories, stepping volume, and testing** — not because 12 weeks of
steady work would fail. Don't expect the structure itself to grow anything.

**What the structure genuinely buys you** is the thing you actually asked for:
variety that is *audited*, so nothing silently drops below threshold.

---

## 1. Where your volume actually lands

Counted **fractionally** — a direct set = 1.0, an indirect set = 0.5. This
model beat both total-counting and direct-only counting across 67 studies /
2,058 participants ([Pelland et al. 2025, *Sports Medicine*](https://pubmed.ncbi.nlm.nih.gov/41343037/)).
It is the single most useful methodological finding for auditing a program, and
it's why "10 sets of back" and "10 fractional sets of lats" are different claims.

Efficiency tiers for hypertrophy from the same paper (smallest detectable
effect = 2.05%): **<4 undetectable · 5–10 high efficiency · 11–18 intermediate
· 19–29 low · 30+ wasteful.** Marginal return is **0.24% muscle size per
fractional set** at ~12 sets/wk — diminishing, but no plateau found.

| Muscle | Fractional sets/wk | Tier | Verdict |
|---|---|---|---|
| Forearm | 19.5 | low-eff | **Over-served.** Diminishing returns — don't add more |
| Glutes | 18.0 | intermediate | Good |
| Side delt | 12.0 | intermediate | Good — the taper's headline muscle |
| Biceps | 11.0 | intermediate | Good |
| Hamstrings | 11.0 | intermediate | Good (3 RDL slots doing the work) |
| Chest | 10.0 | high-eff | Fine; rises when the bench lands |
| Upper back | 9.5 | high-eff | Fine |
| Triceps | 9.5 | high-eff | Fine |
| **Lats** | **7.0** | high-eff | **The gap.** Lowest-hanging fix for a V-taper |
| **Quads** | **7.0** | high-eff | **The gap.** Your doc already calls this "a conscious trade" |
| Obliques | 6.0 | high-eff | Fine *(was 3.0 — see the audit note below)* |
| Rear delt | 4.5 | high-eff | Thin but above threshold |
| Front delt | 2.0 | under MEV | **Intentional** — front delts get plenty from pressing; MEV is ~0 |

**The audit already paid for itself.** Folding the suitcase carry into one EMOM
minute (both sides in 60s) cut per-side time under load 80s → 60s and dropped
obliques to **3.0 — under threshold**. Caught, and fixed by splitting the sides
back into their own minutes (3 × 30s/side = 90s, above where it started). That
is exactly the "wasting by not hitting threshold" failure this block is designed
to prevent, and it happened within an hour of the change.

**Block targets:** hold everything ≥ its current tier; bring **lats 7 → 10** and
**quads 7 → 9** by Phase 3. Do not add forearm work.

### The finishers move these numbers — and the first pool broke them

Adding the rotating finishers changed the picture, and the audit caught a real
fault. The first pool had **two chest finishers** (Tabata Push-Up and Death by
Push-Up) among six items, drawn by four days at once — so some weeks served
both and **chest hit 30 fractional sets (the "wasteful" tier)** while other
weeks served neither and it fell to 10. A **3× week-to-week swing** in a
priority muscle is precisely the failure this whole document exists to prevent.

Fixed by making the pool **one item per muscle**, so four distinct day-offsets
into six items can never double up. Death by Push-Up came out; a band pull-apart
went in, because rear delts were the thinnest thing in the program at 4.5.

**Worst-week audit across the full 6-week rotation** (min → max fractional
sets/wk):

| | min | max | | | min | max |
|---|---|---|---|---|---|---|
| Glutes | 22 | 26 | | Triceps | 9.5 | 13.5 |
| Forearm | 19.5 | 24.5 | | Upper back | 9 | 13.5 |
| Chest | 10 | 18 | | Lats | 7 | 17 |
| Biceps | 11 | 16 | | Quads | 7 | 15 |
| Hamstrings | 13 | 13 | | Obliques | 6 | 14 |
| Side delt | 12 | 12 | | Rear delt | 4.5 | 12.5 |

**No muscle falls below MEV in any week**, and nothing reaches the wasteful
line. Front delt sits at 2.0 by design — its MEV is ~0 because pressing
saturates it. Lats and quads still dip to 7 in the weeks their finisher isn't
served; 7 is the efficient-but-modest end of the productive range, not a gap —
but it's why the Phase 2/3 volume steps still matter.

---

## 2. The three phases

Anchors (**weighted pull-up · front squat · floor press**) run all 12 weeks and
**never rotate.** They carry progressive overload and they are the strength
test. Everything else rotates.

**Why that split is safe:** Baz-Valle 2019 randomised exercise selection *every
single session* for 8 weeks and found **no hypertrophy cost** (VL ES 1.43 vs
1.03 control) — but bench 1RM progressed **+4.7% control vs +0.77% varied**.
Rotation costs you *strength tracking*, not muscle. So rotate everything you
don't measure, and never rotate what you do.
([PLOS ONE](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0226989))

Two more findings shaping this: Fonseca 2014 — varied-exercise groups grew **all
four quadriceps heads**, constant-exercise groups **missed some**
([JSCR](https://journals.lww.com/nsca-jscr/fulltext/2014/11000/changes_in_exercises_are_more_effective_than_in.9.aspx)).
And Kassiano 2022 — *systematic* variation helps, *random* variation hurts
([PubMed](https://pubmed.ncbi.nlm.nih.gov/35438660/)). So: defined pools, not dice.

There is **no evidence-based rotation cadence.** Four weeks is a design choice.

| | **Phase 1 · wk 1–4 — BUILD** | **Phase 2 · wk 5–8 — PRESS** | **Phase 3 · wk 9–12 — PEAK** |
|---|---|---|---|
| Anchors | unchanged | unchanged | unchanged |
| Lateral raise | DB | Cable | Band + DB drop |
| Row slot | 1-arm cable row | Chest-supported DB row | 1-arm cable row |
| Curl | Hammer | Supinated | Reverse |
| Triceps | Rope pushdown | Overhead | Pushdown + overhead |
| Fly | Band | Low cable | Band |
| Carry | Suitcase + farmer | Farmer heavy | Suitcase + farmer |
| **Volume step** | baseline | **+2 lat sets** (add a pulldown minute to "The Spread") | **+2 quad sets** (4th split-squat set) |
| Piece format | EMOM | EMOM + one for-time piece | EMOM + for-time + AMRAP finisher |

**Set progression is the least-evidenced part of this plan.** Enes 2024 — the
only direct 12-week test — found stepped set increases **neutral for
hypertrophy** (CSA p = 0.067) but **clearly better for strength**
([PubMed](https://pubmed.ncbi.nlm.nih.gov/37796222/)). No study has
volume-matched a ramping group against a fixed one. The +2/+2 steps above are
modest on purpose.

---

## 3. Deload — a gate, not a date

**Do not schedule one.** Coleman et al. 2024 gave resistance-trained lifters a
1-week deload at the midpoint of a 9-week program: it **negatively affected
lower-body strength**, with no benefit to hypertrophy, power, or endurance
([PeerJ](https://peerj.com/articles/16777/)). Bell et al. note the risk of
non-functional overreaching from sustained high-volume lifting without deloading
is **low**, and reframe the planned deload as a **checkpoint where you decide**
([Strength & Cond J](https://doras.dcu.ie/31501/1/a_practical_approach_to_deloading__recommendations.203(2).pdf)).

This matches the policy already in TRAINING.md ("reactive only, no calendar") —
which turns out to be the better-supported position.

**Checkpoint at the end of wk 4 and wk 8. Deload only if a trigger fires:**
- You fail to match last session's load × reps on an anchor **two sessions running**, or
- Session RPE climbs while output falls, or
- Any back symptom lasting more than a session.

**If it fires** (Bell's moderate tier): **5–7 days, volume −40–60%, load −10%,
RIR 2–3, frequency unchanged.** Otherwise carry straight on.

### Restarting after time off: the ramp (added 2026-09-21)

A deload is for a block you're *doing*. Weeks you *missed* are different. On
21 Sep the calendar said week 7, but illness and weeks of broken newborn nights
meant only a handful of sessions had been trained, and the first ones back left
you gassed. Counting on from week 7 would have meant tests and the PRESS phase
on a body that hadn't done the weeks before them.

**Restart** (Program page → block banner → *Time off? Restart with a
ramp-up*): two ramp weeks start today, then a fresh week 1 on the Monday after.
Restarting on Fri–Sun adds one extra week, so ramp week 1 has real training
days in it. History, PRs and weights are untouched. The restart is synced, so
every device agrees on the week.

| | Lift days | Rehab days | Anchor load |
|---|---|---|---|
| **Ramp 1** | piece **2 rounds**, a rest minute between · anchor **one set down** · ~21–25 min | holds + core cap, **no finisher** | **EASE** target ≈ 90% of last |
| **Ramp 2** | piece **3 rounds**, rest minute · anchor full · ~30–35 min | holds + core cap, **no finisher** | **EASE** target ≈ 90% of last |
| **Week 1** | the full block: 40 min, the week-1 tests | finishers back | normal +2.5 targets |

**Why rounds and rest, not load.** Three weeks off costs little strength or
muscle (McMaster 2013; Ogasawara 2013's 3-week breaks caught up within weeks),
but VO2max and work capacity drop 4–14% in 2–4 weeks (Mujika & Padilla 2000).
Sleep loss hits the same place, repeated efforts more than one heavy set
(Craven 2022). The gassing lives in the piece's density, so the ramp cuts
that.

**Why no scores.** A finisher score set while detrained becomes the LAST you
chase for a month, and the baseline tests only mean something once you're
back. Both return in week 1.

**Why before week 1, not inside it.** The 12 weeks are the audited unit:
MEV every week, the 30-minute floor, week 1 vs week 12. Ramp weeks sit in
front of the block, so none of that changes. They serve the week-11/12 rotation
columns, so week 1 opens on pieces you haven't just done.
`scripts/verify-program.mjs` runs every restriction over the ramp weeks as well,
and adds two checks of its own: ramp 1 < ramp 2 < the full day on every lift
day, and nothing scored or self-paced.

### The short day: for the nights the baby wins (added 2026-09-23)

Every day has a **~15-minute version**, chosen on the day: open the session,
tap **SHORT** next to FULL, and the preview redraws to what you'll actually
do. Roughly 12–15 minutes against the day's 29–40.

| | Full | Short |
|---|---|---|
| **Lift day** | anchor 4 sets · piece 4 rounds | anchor **2 sets** · **one trip** through the piece |
| **Rehab day** | holds + supporting cast + finisher + core cap | the **six fixed favourites at half duration** + the core cap |

**It still counts as that day.** Same session id, so the calendar ticks, the
streak holds and the rotation advances exactly as a full day would. History
marks it `· short` so the log stays honest.

**The McGill core cap is never scaled.** Ten-second holds at a three-second
re-brace *are* the protocol; half of one is not a smaller dose of it, it's a
different exercise. The halving is scoped to the long positional holds (60s+),
where the minutes actually are and where "break when you must" is already the
rule.

**Why this is a real dose, not a token:** about a third of normal volume
maintains strength and size for weeks in trained lifters (Bickel 2011;
Spiering 2021 on maintenance dosing). And the alternative isn't a full
session — it's no session, which costs the streak and tomorrow's decision too.
`scripts/verify-program.mjs` holds it to 10–20 minutes, checks the lift day
keeps its anchor and the rehab day keeps all six favourites, and fails the
build if anything ever scales the core cap.

### After a gap: what the app does about it (added 2026-09-23)

His question: *"if I haven't worked out in days, what should I do? if I
skipped a day or two, what do I do?"* The app now answers it instead of
serving the same day regardless. One read of history gives the gap, and the
gap sets what Home says, which dose the preview leads with, and whether the
anchor target steps back (`src/workout/comeback.js`).

| Days since last session | What the app does |
|---|---|
| **0–1** | Nothing. Today as written. |
| **2** | Says *"nothing to make up — today is today"*, and serves the full day. |
| **3–6** | Leads with the **short version**, same weights. Full day tomorrow. |
| **7–13** | Short version, and the anchor target reads **EASE ≈90%** instead of +2.5. |
| **14+** | Says the block is worth restarting, on the banner's restart control. |

**The first rule is the one people get wrong: you never make up a missed
session.** Doubling up repays a debt that doesn't exist and buys fatigue with
it. That's why a two-day gap changes nothing about the prescription and only
earns a sentence — the instinct to catch up is what actually does damage.

**Why the thresholds sit there:** strength and muscle hold for ~3 weeks
(McMaster 2013; Ogasawara 2013), so under a week nothing has gone anywhere and
only the first-session-back friction needs solving. Conditioning is what
moves first (4–14% in 2–4 weeks: Mujika & Padilla 2000), which is why 7+ days
eases the load as well as the volume. A fortnight out isn't a bad week, it's a
broken block — so it points at the restart rather than pretending week 9 is
still week 9.

**It leads, it never locks.** Every suggestion is one tap from the full day.

---

## 4. Testing — three tests, three time domains

**One benchmark is not a fitness score.** The evidence is unambiguous: Grace
(~3 min) is **77% explained by whole-body strength** (R² = 0.77); Fight Gone Bad
(17 min) is **59–72% explained by aerobic measures**; and Cindy (20 min) had
**no significant physiological predictors at all** — meaning a 20-minute AMRAP
is not automatically an engine test, it can just be a pacing-and-skill test.
([*Sports* 2020;8(8):112](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7466681/) ·
[*Sci Rep* 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8012697/))

**Retest cadence is genuinely contested.** CrossFit HQ says retest every 1–2
weeks; the widely-repeated "8–12 weeks" figure is **folklore with no source**
that contradicts HQ's own guidance; OPEX argues repeated fixed benchmarks stop
measuring fitness and start measuring learned strategy. The tiebreaker is noise:
**Fight Gone Bad's SEM is 6%**, the only published noise floor for a metcon.
A 4% improvement is measurement error. So a hard test needs a long gap; a
low-noise submaximal test can run monthly.

### TEST A — "THE THREE" · long domain, AMRAP 20 · wk 1, 6, 12

```
AMRAP 20 MINUTES
   5 strict pull-ups
  10 push-ups
  15 box squats
```
**Score: rounds completed.** Cindy's shape, and deliberately so — it's the most
repeatable benchmark there is, and it needs nothing but a bar and a box.

*Honest caveat:* Cindy itself had **no significant physiological predictors** in
the lab (not CrossFit Total, not VO₂max, not Wingate power, not anaerobic
threshold). A 20-minute AMRAP is not automatically an engine test — it's a
pacing and durability test. That's still worth measuring, but it's why it isn't
the only one.

*A note on the format rule:* AMRAP is banned from carrying **programmed
volume**, because a dose of "whatever you managed" can't be audited. A **test**
isn't delivering a dose — it's producing a score, and AMRAP produces a clean
scalar. Different job, different rule.

### TEST B — "DESCENT" · short domain, for time · wk 1, 6, 12

```
21-15-9 FOR TIME
  box squats
  push-ups
```
**Score: total time**, expect 4–6 min. A genuinely different quality from Test
A — Grace (~3 min) is 77% explained by strength while Fight Gone Bad (17 min) is
59–72% aerobic, which are near-orthogonal. Improving one tells you almost
nothing about the other.

### TEST C — "THE CONTROL" · submaximal · every 4 weeks (wk 1, 4, 8, 12)

3 minutes of step-ups at a metronome-fixed cadence with a fixed pack, then stand
still and record **heart rate at 60 s post (HRR60)**.

Grounded in the YMCA/Queen's College step tests (reliability 0.92). **Do not use
the published VO₂max formulas** — your box height won't match theirs, so the
normative equations don't apply. This is a **within-person tracker only**: same
box, same cadence, same pack, same time of day. Improving HRR60 at identical
work is a clean, low-noise read on cardiac fitness, and unlike a max test it
isn't confounded by how much grit you had that morning.

**This is the only test sensitive enough to show a change inside four weeks.**
A and B need 8–12 weeks to beat their own noise. C catches the trend; A and B
confirm it.

### Why every movement here is safe to max on

Strict pull-up (a hanging decompression, and **never kipped** — kipping is rapid
lumbar flexion/extension cycling) · push-up (fails at the chest, hips sag into
*extension*) · **box** squat (fatigue drives posterior pelvic tilt at the bottom
of a free air squat; a fixed box defines depth mechanically, so rep 200 is the
same rep as rep 1) · box step-up (upright torso throughout).

**There is no rep in any of these where fatigue produces loaded lumbar
flexion.** That's the whole design — a test you can't safely max on isn't a test.

### Strength testing

Don't retest true maxes mid-block — 1RM CV is ~2–4%, so a real change needs to
clear **~5%**, and four weeks of trained progress usually won't.
([systematic review](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7367986/))
Instead, `bestE1RM()` in [progression.js](src/workout/progression.js#L43) already
computes estimated 1RM from every logged set — read that **weekly as a trend**,
and retest the three anchors properly at **wk 12**.

### Protocol rules that shrink noise (all three tests)

Same time of day · same warm-up · **≥48 h from a hard session** (CrossFit
recovery runs 48–72 h) · identical equipment and standards · **two
familiarisation runs before the wk-1 baseline**, because the learning effect on a
novel conditioning test is large and will fake a gain.

---

## 5. The morning rule, corrected

Your current rule says no heavy axial or hinge loading within ~2 h of waking.
The evidence refines it usefully: **the morning effect is about *bending*, not
load.** Overnight the discs superhydrate, which makes them **stiffer in
compression** but **more flexible and more vulnerable in bending** — lumbar
flexion ROM rises ~5° from morning to afternoon, and bending stresses are
commonly cited as ~3× higher early
([Adams, Dolan & Hutton 1987, *Spine*](https://journals.lww.com/spinejournal/abstract/1987/03000/diurnal_variations_in_the_stresses_on_the_lumbar.8.aspx)).
Snook's 18-month RCT found controlling early-morning lumbar flexion cut pain days
**23% vs 2%** in controls, and **51% further** at 3-year follow-up among those
who kept it up ([Snook et al. 1998](https://kdttechnique.com/the-reduction-of-clbp-through-control-of-early-morning-flexion-snook-sh-et-al-spine-1998-dec/)).
That is one of very few genuinely RCT-backed spine-hygiene interventions.

**So:** the rule is *"don't bend the loaded spine in the morning,"* not *"don't
load it."*

- **Fine first thing:** carries, step-ups, push-ups, walking, cycling, the whole
  Tier-1 menu. Axial compression on a *neutral* spine is exactly what the morning
  disc handles best. **All three benchmark tests are morning-safe.**
- **Wants ~60 min upright first:** the RDL slots (A1, B2, C1) and the B1 front
  squat.

This makes morning conditioning + later lifting a genuinely well-motivated split.

---

## 6. Conditioning budget — how much is safe

Better news than expected. Two 2022/2026 meta-analyses put concurrent training's
cost to **hypertrophy at SMD −0.01** and **maximal strength at −0.06** — i.e.
nil ([Schumann et al. 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC8891239/) ·
[umbrella review 2026](https://pubmed.ncbi.nlm.nih.gov/41762427/)).

**The one real cost is explosive strength: SMD −0.28**, concentrated in
same-session pairing (≤20 min apart: −0.31; separated by ≥3 h: no significant
effect). **That flags your Power Primer**, which opens A2 and C2 directly before
a metcon. Mitigations, in order: it already runs **first and fresh**, which is
the protective order; if the primer's numbers stall across the block, move it to
Sunday rather than shrinking it.

Duration is a more dangerous knob than frequency (r up to −0.75 vs −0.35), so
prefer more, shorter bouts — which is also McGill's own capacity model
(*"if you will have pain on a 40-minute walk, just walk 20 a couple of times per
day"*). Your 20–25 min pieces sit comfortably under every threshold in the
literature.

---

## 7. Movement rulings for this block

Carried over from the DDD research, in case anything tempts you mid-block.

**Never, in any format:** thrusters · high-rep deadlifts · GHD sit-ups ·
toes-to-bar · wall balls.
*(2026-12-02, his call, against this line: the DB thruster and the burpee
are back on carve-out terms — light, five at a time, forced-rest clocks
only, Good mornings only, once a month each in month 1 and one of them a
week after — see the notes at the top. The
rest of the list stands.)* All are loaded or dynamic lumbar flexion, and every one
gets worse as a function of fatigue.

**Rowing is out — and it's the surprise.** Peak L4/L5 compression **~4.6×
bodyweight**; the erg produces *more* lumbar flexion than on-water rowing; and
fatigue increases flexion at the catch, more so on the erg. Erg volume and prior
lumbar injury are the two strongest predictors of back pain in rowers
([systematic review](https://pubmed.ncbi.nlm.nih.gov/33397675/)). **Do not buy
a rower.** I recommended one earlier in the conversation; that was wrong.

**KB swings need more caution than "wait a quiet month."** McGill & Marshall
measured a 16 kg swing at ~3200 N — modest — but it creates **posterior shear of
L4 on L5, opposite in polarity to a normal lift**, so the facets are in tension
and can't share load. McGill: *"may be contraindicated for some individuals with
spine shear load intolerance."* Introduce single-arm-light and stop at any
symptom ([JSCR 2012;26(1):16-27](https://journals.lww.com/nsca-jscr/fulltext/2012/01000/kettlebell_swing,_snatch,_and_bottoms_up_carry_.3.aspx)).

**Jump rope is still a green light** — axial impact, spine vertical, minimal
flexion. Belavý 2017 found runners had *better* disc hydration and proteoglycan
content than non-athletes.

**Air squats: use a box.** Fatigue drives posterior pelvic tilt at the bottom;
a fixed box-touch defines depth and mechanically prevents the tuck, turning a
risky-when-fatigued movement into a safe one.

**Carry hierarchy, measured** ([McGill, Marshall & Andersen 2013, *Ergonomics*](https://www.backfitpro.com/medical-scientific-articles/2013/)):
30 kg in **each** hand = **2339 N** · 30 kg in **one** hand = **2874 N** ·
NIOSH action limit = 3400 N. Double-hand carries are the ones to load; suitcase
carries stay deliberately light and short.

### The honest counter-evidence

McGill's model has credentialed opposition and you should know it.
[Saraceni et al. 2020, *JOSPT*](https://pubmed.ncbi.nlm.nih.gov/31775556/) —
systematic review + meta-analysis — found **low-quality evidence that greater
lumbar flexion during lifting is NOT a risk factor** for low-back-pain onset or
persistence. Seven cross-sectional studies found people *with* pain lifted with
**6.0° less** flexion. And McGill's disc-failure mechanism rests largely on
**porcine and cadaveric tissue** — dead, non-adapting material cycled to failure.

The population-level claim ("everyone should avoid flexion") is weakly
supported. The claim this block is built on — **"if flexion provokes *your*
symptoms, removing loaded and fatigued flexion reduces *your* pain"** — is
supported by both the mechanism and the Snook RCT. It's a subgroup argument, and
you're the subgroup. McGill also refuses to give a dose: *"There is not a single
number – it is a variable."* Anyone quoting you a rep limit for flexion is
inventing it.

---

## 8. Status

**Planned and audited:** the volume table, the phase/rotation structure, the
deload gate, the test architecture, the movement rulings. The oblique regression
was found and fixed.

**Built and runnable (2026-08-07).** All three benchmarks are live in the app
under *Benchmarks — is it working?* on the program page:

- **Box Squat**, **Box Step-Up** and **Push-Up** added as movements, with demos
  and art prompts. Strict pull-up already existed.
- **"The Three"** runs on the `amrap` mode; **"Descent"** on `fortime` with a
  new descending `repScheme` (21-15-9); **"The Control"** on timed holds.
- **The noise band is enforced in code** ([benchmark.js](src/workout/benchmark.js)).
  A change inside the band renders as `=`, never as an improvement: a 4% faster
  Descent shows flat, a +40% Three shows `▲40%`. Telling you that you improved
  when you didn't is worse than telling you nothing.

**Finishers (2026-08-07).** Four days — Mon, Thu, Fri, Sat — end on a short,
fun, bodyweight piece drawn from a **six-deep rotating pool**: Tabata Push-Up ·
Tabata Squat · Death by Push-Up · The Grip (AMRAP farmer carry) · Tabata Side
Plank · The Ladder (strict pull-up ladder). The pool advances once per completed
run of that session, so it's a different finisher every week, cycling — and each
day starts at a different offset so Monday and Thursday never serve the same one.

This is the one slot where the volume-accounting rules are **deliberately off**:
a finisher carries no muscle's weekly dose, so it's free to use formats whose
volume isn't auditable. The safety rule is not off — every movement still fails
at the lungs, legs, chest or grip, never at a flexing spine. No burpees: highest
flexion-cycle count per minute in the canon.

Day lengths across the whole rotation: **31–42 min all in**, inside the 45-min
ceiling. The estimate is pessimistic for the ladder finishers — it counts their
full queue ceiling, but a death-by ends at failure, so a day reading 42 really
runs ~35.

**Still not built: block/week state.** Nothing in the app knows which of the 12
weeks you're in, so the **phase accessory rotations and the test calendar are
manual** — you'll need to swap the Phase 2/3 exercise pools by hand and remember
which weeks are test weeks. That's the next piece.
