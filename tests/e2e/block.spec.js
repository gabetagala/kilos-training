import { expect, test } from '@playwright/test';
import { checkInGood, dismissOnboarding } from './helpers.js';

// BLOCK 01 — the app knowing what week it is. Everything in BLOCK-01.md used
// to be a document you obeyed by hand; these guard that it now runs itself.

async function openProgram(page, { startWeeksAgo = 0, history = [] } = {}) {
  await page.addInitScript(
    ({ weeks, hist }) => {
      const m = new Date();
      m.setHours(0, 0, 0, 0);
      m.setDate(m.getDate() - ((m.getDay() + 6) % 7) - weeks * 7);
      localStorage.setItem('kilos-block-start', JSON.stringify(m.toISOString()));
      // mark the one-time v1->v2 start-date migration as already done, so it
      // can't move the date these tests deliberately set
      localStorage.setItem('kilos-block-seed-v2', 'true');
      // A block only counts as begun once something has been trained against
      // it — otherwise the app assumes the start date was never really used
      // and moves it to the next Monday. Seed one session on the start date.
      const seed = { name: 'Pull', type: 'strength', programId: 'd40-a1',
        date: new Date(m.getTime() + 36e5).toISOString(), duration: '30 min',
        totalWeight: 0, sets: 4, newPRs: [], exercises: [] };
      localStorage.setItem('workoutHistory', JSON.stringify(hist.length ? hist : [seed]));
    },
    { weeks: startWeeksAgo, hist: history },
  );
  await page.goto('/');
  await dismissOnboarding(page);
  await page.locator('.nav-btn[data-screen="train"]').click();
  await page.locator('#btn-rehab-open').click();
}

test('the app knows what week and phase it is in', async ({ page }) => {
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await openProgram(page, { startWeeksAgo: 0 });
  await expect(page.locator('.blk-name')).toContainText('WK 1/12');
  await expect(page.locator('.blk-phase')).toContainText('BUILD');
  await expect(page.locator('.blk-flag')).toContainText('TEST WEEK');
  console.log('WK1 BANNER:', (await page.locator('.blk').textContent())?.replace(/\s+/g, ' ').trim());
  expect(errors).toEqual([]);
});

test('week 6 is phase 2 and serves that week of the rotation', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 5 });
  await expect(page.locator('.blk-name')).toContainText('WK 6/12');
  await expect(page.locator('.blk-phase')).toContainText('PRESS');
  // the bodyweight anchors step in REPS by block WEEK — same sets, more
  // reps. 2026-12-02: the ring dips open Tuesday (5,5,6,6,6,7… → week 6 = 7)
  await page.locator('[data-d40="d40-tue"]').click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  const rows = (await page.locator('#rpo-list').textContent())?.replace(/\s+/g, ' ');
  console.log('WK6 tue overview:', rows?.slice(0, 400));
  expect(rows).toMatch(/Ring Dip\s*7/);
});

// …and Thursday's strict pull-ups (4,4,5,5,6,6… → week 6 = 6), Friday's
// until 2026-12-02
test('week 6 steps Thursday\'s pull-ups too', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 5 });
  await page.locator('[data-d40="d40-thu"]').click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  const rows = (await page.locator('#rpo-list').textContent())?.replace(/\s+/g, ' ');
  console.log('WK6 thu overview:', rows?.slice(0, 400));
  expect(rows).toMatch(/Strict Pull-Up\s*6/);
});

// The anchor round steps are RETIRED (2026-08-11, EMOM40) — the only phase
// step left is Friday's pull-up reps. These prove phases leave anchors alone.
// Round 3: a lateral raise in each rest. 2026-11-16: Monday's pull-ups are an
// EMOM 8 of clusters, the laterals on the even minutes.
test('phases leave the pull anchor at its eight cluster minutes', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 5 });
  await page.locator('[data-d40="d40-a1"]').click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  const rows = (await page.locator('#rpo-list').textContent())?.replace(/\s+/g, ' ');
  console.log('WK6 a1 overview:', rows?.slice(0, 220));
  // bodyweight pull-ups: a one-minute clock, no build rounds — eight
  // minutes in every phase, the pair listed under the lift
  expect(rows).toContain('EMOM 8 · 8 rounds');
  expect(rows).toMatch(/Strict Pull-Up\s*\d+\s*\+ DB Lateral Raise\s*12 every other minute/);
  expect(rows).not.toContain('to build');
});

test('phases leave the squat anchor at four total rounds', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 9 }); // week 10
  await expect(page.locator('.blk-phase')).toContainText('PEAK');
  await page.locator('[data-d40="d40-b1"]').click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  const rows = (await page.locator('#rpo-list').textContent())?.replace(/\s+/g, ' ');
  console.log('WK10 b1 overview:', rows?.slice(0, 200));
  // the squat runs on a 2:30 clock since round 2 (a ~20 s set still leaves
  // 2:10, over the 2:00 floor): one build round + three working sets (the
  // three-set cap, 2026-11-10)
  expect(rows).toContain('E2:30 10 · 4 rounds (1 to build)');
});

test('the deload checkpoint asks at week 4 and does not impose', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 3 });
  await expect(page.locator('.blk-name')).toContainText('WK 4/12');
  // it surfaces itself — a checkpoint you must remember to find isn't one
  await expect(page.locator('#deload-check')).toHaveClass(/open/, { timeout: 3000 });
  await expect(page.locator('#deload-check')).toContainText('twice running');
  await page.locator('#deload-no').click();
  await expect(page.locator('#deload-check')).not.toHaveClass(/open/);
});

test('the progress view shows anchor trends and gates them on the noise floor', async ({ page }) => {
  // the three FIXED anchors since 2026-10-10: strict pull-up (reps), front
  // squat and incline DB press (load)
  const mk = (weeksAgo, exName, weight, reps) => {
    const d = new Date();
    d.setDate(d.getDate() - weeksAgo * 7);
    return {
      name: 'Lift', type: 'strength', programId: 'd40-b1', date: d.toISOString(),
      duration: '40 min', totalWeight: 0, sets: 4, newPRs: [],
      exercises: [{ name: exName, logs: [{ weight, reps, done: true }] }],
    };
  };
  // +10kg over 5 weeks — comfortably past the ~5% a real 1RM change must
  // clear; the bodyweight anchor charts a (body + pack) e1RM since round 2,
  // so 5 → 8 strict reps reads as a real strength gain in kilos
  const jump = (weeksAgo, cm) => ({ ...mk(weeksAgo, 'Front Squat', 0, 0), exercises: [], broadJump: cm });
  await openProgram(page, {
    startWeeksAgo: 5,
    history: [
      mk(5, 'Front Squat', 60, 5),
      mk(0, 'Front Squat', 70, 5),
      mk(5, 'Strict Pull-Up', 0, 5),
      mk(0, 'Strict Pull-Up', 0, 8),
      jump(5, 200),
      jump(0, 215),
    ],
  });
  const bp = page.locator('#block-progress');
  await expect(bp).toContainText('Front Squat');
  await expect(bp).toContainText('Strict Pull-Up');
  await expect(bp).toContainText('30° Incline DB Press');
  const txt = (await bp.textContent())?.replace(/\s+/g, ' ');
  console.log('PROGRESS:', txt?.slice(0, 260));
  expect(txt).toMatch(/Front Squat.*\+[\d.]+(kg|lbs) since wk 1/);
  expect(txt).toMatch(/Strict Pull-Up\s*[\d.]+\s*(kg|lbs)\s*e1RM\s*\+[\d.]+(kg|lbs) since wk 1/);
  expect(txt).not.toContain('reps since wk');
  // the Broad Jump row: the best jump he reports (after Fridays since
  // 2026-10-20, Wednesdays before)
  await expect(bp).toContainText('Broad Jump');
  expect(txt).toMatch(/Broad Jump\s*215\s*cm/);
  expect(txt).toContain('+15 cm since wk 1');
  // the press has nothing logged — it says so instead of a fake zero
  expect(txt).toMatch(/30° Incline DB Press\s*—\s*no sets logged yet/);
  await expect(bp.locator('.spark').first()).toBeVisible();
  // untested benchmarks say so rather than showing a fake zero
  expect(txt).toContain('not tested yet');
});

test('a tiny gain reads as flat, not as progress', async ({ page }) => {
  const mk = (weeksAgo, weight) => {
    const d = new Date();
    d.setDate(d.getDate() - weeksAgo * 7);
    return {
      name: 'Squat', type: 'strength', programId: 'd40-b1', date: d.toISOString(),
      duration: '40 min', totalWeight: 0, sets: 4, newPRs: [],
      exercises: [{ name: 'Front Squat', logs: [{ weight, reps: 5, done: true }] }],
    };
  };
  // 60 -> 61.5kg is ~2.5%, inside 1RM measurement error
  await openProgram(page, { startWeeksAgo: 5, history: [mk(5, 60), mk(0, 61.5)] });
  const txt = (await page.locator('#block-progress').textContent())?.replace(/\s+/g, ' ');
  console.log('FLAT CASE:', txt?.slice(0, 160));
  expect(txt).toContain('flat — inside the noise');
});

// Sunday is a walk since 2026-11-10, but The Long Way stays in the library,
// opt-in, any day
test('The Long Way is still in the library, opt-in', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 0 });
  const card = page.locator('[data-rehab="engine"]');
  await expect(card).toContainText('The Long Way');
  await card.click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await expect(page.locator('#rp-exname')).toHaveText('Box Step-Up');
});

// Same movements, same sets, different delivery — the only week-to-week
// variety that costs nothing (2026-10-09). Friday's superset rotates SETS ↔
// LAST SET MAX (2026-12-02; it was two supersets on staggered cycles). Nothing on Friday goes for time: the split
// squat, the row and the dip all need the rest floor. Week 1 is plain SETS
// everywhere (2026-10-10, physio QA). Round 2: Friday has its own power
// EMOM, the press runs 1 build + 3 working on a 2:30 clock, and there is no
// RDL on Friday at all — Monday's is the week's only hinge. Round 3: three
// rounds of jumps on a 45 s clock and laterals in the press's rest. Round 4:
// the dips while fresh, then Legs & Back. 2026-11-10: the calves took the
// cable leg curl's seat (Thursday's calf day became a rest day).
// 2026-11-03 (his call): Friday kept its jumps when Wednesday's went to the
// DB clean. 2026-12-02 (the 30-minute day): two rounds of jumps, the
// front-rack reverse lunge for the Bulgarian and push-ups beside it; the
// dips, pull-ups and calves left Friday (Tuesday and Thursday took them,
// the calf raises went) — one superset rotates now.
async function pressOverview(page, week) {
  await checkInGood(page); // the full Friday — an unchecked one drops the jumps
  await openProgram(page, { startWeeksAgo: week - 1 });
  await page.locator('[data-d40="d40-c1"]').click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  return (await page.locator('#rpo-list').textContent())?.replace(/\s+/g, ' ');
}
// in this order, every week
const PRESS_SLOTS = [
  /Warm-Up/,
  /Pogo Hop/, // every Friday warm-up ends on the springs
  /Jumps EMOM 3 · 2 rounds/, // max-intent jumps, unloaded, forced rest
  /Broad Jump/,
  /Skater Bound/,
  /The Anchor/,
  /30° Incline DB Press/, // the FIXED anchor, every week
  /\+ DB Lateral Raise 12 in the rest/, // the pair
  // 2026-11-10: legs straight after the press, big lifts first — since
  // 2026-12-02 one of four pieces, a different one each week of the month
  /Legs & Push-Ups|Single-Leg EMOM|Lunge & Release|Legs & Lungs/,
  /Reverse Lunge|Single-Leg Box Squat/, // 2026-12-26: the squat, weeks 2 and 4
  /Push-Up/,
];
function expectPressSlots(t) {
  let at = 0;
  for (const slot of PRESS_SLOTS) {
    const m = t.slice(at).search(slot);
    expect(m, `${slot} after position ${at}`).toBeGreaterThanOrEqual(0);
    at += m + 1;
  }
  // the cable lateral left Legs & Back for the press's rest (round 3)
  expect(t).not.toContain('Cable Lateral Raise');
  // the dips, pull-ups and calves left Friday (2026-12-02)
  expect(t).not.toMatch(/Ring Dip|Strict Pull-Up|Calf Raise|Lat Pulldown/);
  // no DB power lift on Friday — that's Wednesday's
  expect(t).not.toMatch(/Power Snatch|Power Clean/);
}

test('week 1: everything runs plain SETS — nothing heavy or maxed on first exposure', async ({ page }) => {
  const t = await pressOverview(page, 1);
  console.log('FRI wk1:', t?.slice(-260));
  expect(t).toContain('Legs & Push-Ups SETS · 3 rounds'); // the three-set cap
  expect(t).not.toMatch(/HEAVY|LAST SET MAX|for time/);
  expect(t).toContain('E2:30 10 · 4 rounds (1 to build)');
  expectPressSlots(t);
  expect(t).not.toContain('Romanian Deadlift');
});

// THE FOUR-WEEK LOOP (2026-12-02): Friday's legs piece changes every week of
// the month. The lunge never goes heavy (review: slow heavy lowering the day
// before Saturday's turns) and never goes for time (it holds DBs).
test('week 2: single-leg box squats on a clock, diamond push-ups', async ({ page }) => {
  const t = await pressOverview(page, 2);
  console.log('FRI wk2:', t?.slice(-260));
  expect(t).toContain('Single-Leg EMOM EMOM 8 · 3 rounds');
  expect(t).toContain('Single-Leg Box Squat 6/leg');
  expect(t).toContain('Diamond Push-Up 12');
  expect(t).not.toMatch(/HEAVY|LAST SET MAX|for time/);
  expectPressSlots(t);
});

// 2026-12-02 (review): the superset runs LAST SET MAX on its rep-out week,
// and only the push-ups ever max
test('week 3 is the rep-out week — Lunge & Release, the lunge never maxes', async ({ page }) => {
  const t = await pressOverview(page, 3);
  console.log('FRI wk3:', t?.slice(-260));
  expect(t.match(/LAST SET MAX/g)).toHaveLength(1);
  expect(t).toContain('Lunge & Release LAST SET MAX · 3 rounds');
  expect(t).toContain('DB Reverse Lunge 8/leg');
  expect(t).toContain('Hand-Release Push-Up 12');
  expect(t).not.toMatch(/HEAVY|for time/);
  expectPressSlots(t);
});

test('week 4 is the engine week — high knees close every round', async ({ page }) => {
  const t = await pressOverview(page, 4);
  console.log('FRI wk4:', t?.slice(-260));
  expect(t).toContain('Legs & Lungs EMOM 11 · 3 rounds');
  expect(t).toContain('High Knees 40s');
  expect(t).not.toMatch(/HEAVY|LAST SET MAX|for time/);
  expectPressSlots(t);
});

// Monday's rows and push-ups are hypertrophy work, and hypertrophy work is
// never rushed (2026-10-10, coach QA). 2026-12-02: the four-week loop gives
// Monday four pieces — Wings, Row & Release, Clap & Row, Wings Ladder — and
// the row is in every one, so none of them can ever go for time.
test('Monday\'s week-3 piece never runs for time — Clap & Row, a six-minute EMOM', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 2 }); // week 3
  await page.locator('[data-d40="d40-a1"]').click();
  // a Good morning: an unchecked one drops the clap push-ups (ballistic),
  // which leaves a three-minute row
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await page.locator('#sp-start').click();
  for (let i = 0; i < 60; i++) {
    const head = (await page.locator('#rp-session-name').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (/CLAP & ROW/.test(head) && /ROUND 1 OF 3/.test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  // the header names the piece and its wall clock (2026-10-11)
  await expect(page.locator('#rp-session-name')).toHaveText('CLAP & ROW · EMOM 6');
  await expect(page.locator('#rp-meta')).toContainText('MIN 1 OF 6 · ROUND 1 OF 3');
  await expect(page.locator('#rp-meta')).not.toContainText('FOR TIME');
  await page.locator('#rp-overview-btn').click();
  await expect(page.locator('#rpo-list')).toContainText('Clap & Row EMOM 6 · 3 rounds');
  await expect(page.locator('#rpo-list')).not.toContainText('LAST SET MAX');
  await expect(page.locator('#rpo-list')).not.toContainText('for time');
});

// THE SUPERSET TARGET (2026-10-09). A superset set suggests the next load
// from the last session of the SAME week type — the heavy week's 7 reps at
// more weight is never the yardstick for a 10-rep week — and it confirms the
// reps actually done before they enter history. 2026-12-02: read on
// Wednesday's weighted step-ups (Wings runs on a clock now; the SETS left
// are Wednesday's and Friday's).
const thisMondayLocal = () => {
  const m = new Date();
  m.setHours(0, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
};
const begun = (m) => ({
  name: 'Pull', type: 'strength', programId: 'd40-a1', date: new Date(m.getTime() + 36e5).toISOString(),
  duration: '30 min', totalWeight: 0, sets: 4, newPRs: [], exercises: [],
});

test('a superset set shows a same-week-type target and confirms its reps', async ({ page }) => {
  const m = thisMondayLocal();
  const day = (d) => new Date(m.getTime() - d * 864e5 + 36e5).toISOString();
  const sets = (weight, reps, heavy) =>
    Array.from({ length: 3 }, () => ({ weight, reps, done: true, ...(heavy ? { heavy } : {}) }));
  const entry = (date, logs) => ({
    name: 'Density 40 · Full Body II', type: 'strength', programId: 'd40-b1', date,
    duration: '40 min', totalWeight: 0, sets: 3, newPRs: [],
    exercises: [{ name: 'Box Step-Up', sets: 3, logs }],
  });
  await openProgram(page, {
    startWeeksAgo: 0, // week 1: Step-Up & Curl runs straight SETS
    history: [
      entry(day(14), sets(40, 8)), // an ordinary week, every set hit
      entry(day(7), sets(50, 6, true)), // the MORE RECENT one was heavy
      begun(m), // the block counts as begun (see openProgram)
    ],
  });
  await page.locator('[data-d40="d40-b1"]').click();
  await page.locator('#sp-start').click();
  for (let i = 0; i < 80; i++) {
    const name = (await page.locator('#rp-exname').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (name === 'Box Step-Up' && /ROUND 1 OF 3/.test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-exname')).toHaveText('Box Step-Up');
  // read against the ordinary week (40 × 8, all hit), not the heavy one —
  // the step-up isn't spine-loaded, so no Good morning is needed for it to
  // rise (round 3). REPS FIRST since 2026-12-02 (progression.js REPS_FIRST):
  // 8 → 11 a leg before the DBs go up, so the target is one more rep at 40
  await expect(page.locator('#rp-context')).toContainText('LAST 40×8');
  await expect(page.locator('#rp-context')).toContainText(/TARGET 40\s*(kg|lbs) × 9/);
  // QA round ★5: the dial pre-fills the TARGET weight
  await expect(page.locator('#rp-w-val')).toHaveText('40');

  // first tap asks for the reps (nothing logged yet); the second logs them
  const pdSets = () =>
    page.evaluate(() =>
      (JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}').liftSets || []).filter(
        (s) => s.exId === 'box-step-up',
      ),
    );
  await page.locator('#rp-skip').click();
  await expect(page.locator('#rp-meta')).toContainText('ROUND 1 OF 3');
  expect(await pdSets()).toHaveLength(0);
  await page.locator('#rp-skip').click();
  await expect(page.locator('#rp-meta')).not.toContainText('ROUND 1 OF 3 ·');
  await expect.poll(async () => (await pdSets()).length).toBe(1);
  const logged = await pdSets();
  expect(logged).toHaveLength(1);
  expect(logged[0].reps).toBe(8);
  expect(logged[0].weight).toBe(40); // the pre-filled target was what he lifted
  expect(logged[0].heavy).toBeUndefined();
});

// THE ANCHOR'S PAIR (round 3): the lateral raise rides the pull-up's rest on
// the same clock. It is a working set with its own target — read against the
// same week type, reps-first (a small lift) — and it logs the reps actually
// done through the REPS DONE row, never an anchor's reps-left question.
test('the anchor pair: laterals in the pull-up rest, own target, reps done logged', async ({ page }) => {
  const m = thisMondayLocal();
  const day = (d) => new Date(m.getTime() - d * 864e5 + 36e5).toISOString();
  const lat = (weight, reps, heavy) =>
    Array.from({ length: 5 }, () => ({ weight, reps, done: true, ...(heavy ? { heavy } : {}) }));
  const entry = (date, logs) => ({
    name: 'Density 40 · Full Body I', type: 'strength', programId: 'd40-a1', date,
    duration: '40 min', totalWeight: 0, sets: 5, newPRs: [],
    exercises: [{ name: 'DB Lateral Raise', sets: 5, logs }],
  });
  await openProgram(page, {
    startWeeksAgo: 0,
    history: [entry(day(14), lat(10, 12)), entry(day(7), lat(14, 8, true)), begun(m)],
  });
  await page.locator('[data-d40="d40-a1"]').click();
  await page.locator('#sp-start').click();
  for (let i = 0; i < 60; i++) {
    const name = (await page.locator('#rp-exname').textContent()) || '';
    if (name === 'DB Lateral Raise') break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-exname')).toHaveText('DB Lateral Raise');
  // the pair rides the anchor's piece, straight after the second minute's
  // pull-ups (the even minutes, 2026-11-16)
  await expect(page.locator('#rp-session-name')).toContainText('THE ANCHOR');
  await expect(page.locator('#rp-meta')).toContainText('PAIR · ROUND 2 OF 8');
  // reps first: one more rep at the same weight, never a +2.5 on 10 kg
  await expect(page.locator('#rp-context')).toContainText('LAST 10×12');
  await expect(page.locator('#rp-context')).toContainText(/TARGET 10\s*(kg|lbs) × 13/);
  // QA round ★5: REPS DONE starts at the suggested reps (13), the dial at
  // the suggested weight (10) — then logs what he actually did
  const row = page.locator('#rp-anchor-reps');
  await expect(row).toBeVisible();
  await expect(page.locator('#rp-ar-val')).toHaveText('13');
  await expect(page.locator('#rp-w-val')).toHaveText('10');
  await page.locator('#rp-ar-minus').click();
  await page.locator('#rp-ar-minus').click();
  await expect(page.locator('#rp-ar-val')).toHaveText('11');
  const latSets = () =>
    page.evaluate(() =>
      (JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}').liftSets || []).filter(
        (s) => s.exId === 'db-lateral-raise',
      ),
    );
  await page.locator('#rp-skip').click();
  // straight back to the next pull-up minute
  await expect(page.locator('#rp-exname')).toHaveText('Strict Pull-Up');
  await expect(page.locator('#rp-meta')).toContainText('MIN 3 OF 8');
  await expect.poll(async () => (await latSets()).length).toBe(1);
  expect((await latSets())[0].reps).toBe(11);
});

// ── THE MORNING BACK CHECK (2026-10-10, physio QA) ──────────────────────────
// With a degenerative disc the answer to the last session arrives the NEXT
// MORNING. One tap — GOOD / STIFFER / PAIN WORSE / INTO A LEG, plus "slept
// under 5 h" — sets today's dose: amber serves the lighter day, a short
// night alone the tired day (full volume, no impact or maxing), red only the
// Daily Reset. Round 2: the check sits on EVERY training preview, not just
// today's card. The clock is pinned so "today" is the day under test.
const localDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const WED = new Date(2026, 9, 14, 7, 30); // a Wednesday: the squat day
// a Saturday: the suicides & carries day (Back & Hips until 2026-12-02)
const SAT = new Date(2026, 9, 17, 7, 30);
const daysBefore = (when, n) => localDay(new Date(when.getTime() - n * 864e5));

// earlier mornings' answers, seeded before the app boots
async function seedBackChecks(page, checks) {
  await page.addInitScript((c) => {
    localStorage.setItem('kilos-back-checks', JSON.stringify(c));
  }, checks);
}

async function openToday(page, when) {
  await page.clock.setFixedTime(when);
  // trained yesterday, so the gap advice stays out of it (a 3+ day gap would
  // lead with the SHORT day on its own) — and the block counts as begun
  const monday = new Date(when);
  monday.setHours(1, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const yesterday = new Date(when.getTime() - 864e5);
  const entry = (date, extra) => ({
    name: 'Rehab · Back & Hips', type: 'rehab', rehabId: 'daily', date: date.toISOString(),
    duration: '35 min', totalWeight: 0, sets: 20, newPRs: [], exercises: [], ...extra,
  });
  await openProgram(page, {
    startWeeksAgo: 0,
    history: [entry(monday, { type: 'strength', programId: 'd40-a1', rehabId: undefined }), entry(yesterday)],
  });
  await page.locator('#rh-today-btn').click();
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
}

test('the back check sits on today\'s lift card, and STIFFER serves the lighter day', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openToday(page, WED);
  await expect(page.locator('#sp-title')).toHaveText('FULL BODY II');
  const check = page.locator('#sp-backcheck');
  await expect(check).toBeVisible();
  // four answers, in the order a morning reads them, plus the sleep toggle
  await expect(check.locator('.sp-back-btn')).toHaveText([
    'GOOD',
    'STIFFER',
    'PAIN WORSE',
    'INTO A LEG',
  ]);
  await expect(page.locator('#sp-back-sleep')).toBeVisible();
  // Wednesday has first-hour work since 2026-12-02 (the thruster and burpee
  // metcon — its own test below), so the morning-rule toggle shows; with no
  // stiff history there is no deload offer
  await expect(page.locator('#sp-back-early')).toBeVisible();
  await expect(page.locator('#sp-back-deload')).toBeHidden();
  // not checked in yet (QA round ★2): it asks, Start is the normal Start,
  // and until he answers the metcon sits out. 2026-12-02: Wednesday's power
  // block left — the note names what the day holds back
  await expect(page.locator('#sp-back-note')).toHaveText(
    'One tap first — until you answer, the metcon sits out.',
  );
  await expect(page.locator('#sp-start .sp-start-text')).toHaveText('START');
  const list = page.locator('#sp-list');
  await expect(list).not.toContainText(/Four|Thrusters|Burpees|Tabata/i); // the week's metcon
  await expect(list).toContainText('Front Squat'); // the work stays
  await expect(list).toContainText('Box Step-Up');
  const mins = async () =>
    Number(((await page.locator('#sp-meta').textContent()) || '').match(/~(\d+) MIN/)?.[1]);
  const unchecked = await mins();
  // GOOD brings the whole day back
  await check.locator('[data-back="good"]').click();
  await expect(page.locator('#sp-back-note')).toHaveText('');
  // no power lift anywhere on Wednesday since 2026-12-02
  await expect(list).not.toContainText(/DB Push Press|DB Hang Power Clean/);
  await expect(list).not.toContainText(/Broad Jump|Pogo Hop/);
  // week 1's metcon closes the day: the four-minute AMRAP (2026-12-02)
  await expect(list).toContainText('FOUR — AMRAP 4');
  const full = await mins();
  expect(full).toBeGreaterThan(unchecked);

  await check.locator('[data-back="stiff"]').click();
  await expect(check.locator('[data-back="stiff"]')).toHaveAttribute('aria-pressed', 'true');
  // QA round: the note lists only what THIS day changes
  await expect(page.locator('#sp-back-note')).toHaveText(
    'A shorter, lighter day: the front squat a DB split squat, the step-ups a glute bridge.',
  );
  // amber: no metcon — the squat swapped to split squats, the superset's
  // step-ups to glute bridges, the empty-bar warm-up to a box squat
  await expect(list).not.toContainText(/Four|Thrusters|Burpees|Tabata/i); // the week's metcon
  await expect(list).not.toContainText('Front Squat');
  await expect(list).not.toContainText('Box Step-Up');
  await expect(list).toContainText('Heavy DB Split Squat');
  await expect(list).toContainText('Glute Bridge');
  await expect(list).toContainText('Box Squat');
  expect(await mins()).toBeLessThan(full);
  // the check is stored for TODAY, so every screen reads the same answer
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('kilos-back-checks')));
  expect(stored).toEqual([{ date: localDay(WED), back: 'stiff' }]);

  // and Start runs what the card shows: the anchor serves the split squat
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await page.locator('#rp-overview-btn').click();
  await expect(page.locator('#rpo-list')).toContainText('Heavy DB Split Squat');
  await expect(page.locator('#rpo-list')).toContainText('Glute Bridge');
  await expect(page.locator('#rpo-list')).not.toContainText(/Thrusters|Burpees/);
  expect(errors).toEqual([]);
});

// Both red answers — pain worse than usual, or anything into a leg — serve
// nothing but the Daily Reset, with the red-flag list on screen.
for (const [back, label] of [
  ['worse', 'PAIN WORSE'],
  ['leg', 'INTO A LEG'],
]) {
  test(`${label} turns today into the Daily Reset`, async ({ page }) => {
    await openToday(page, WED);
    const check = page.locator('#sp-backcheck');
    await check.locator(`[data-back="${back}"]`).click();
    await expect(check.locator(`[data-back="${back}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#sp-start .sp-start-text')).toHaveText('DAILY RESET');
    // the red-flag list is on screen, not buried in a menu
    await expect(page.locator('#sp-back-note')).toContainText('Rest today');
    await expect(page.locator('#sp-back-note')).toContainText('leg weakness');
    // round 4: the true emergencies say so, and the leg-direction rule is there
    await expect(page.locator('#sp-back-note')).toContainText(
      'EMERGENCY DEPARTMENT NOW for numbness in the groin or saddle area',
    );
    await expect(page.locator('#sp-back-note')).toContainText(
      'Stop anything that sends symptoms further down the leg',
    );
    await page.locator('#sp-start').click();
    await expect(page.locator('#rehab-player')).toHaveClass(/open/);
    // the Daily Reset opens on its cat-camel — never the squat day
    await expect(page.locator('#rp-exname')).toHaveText('Cat-Camel');
    const state = await page.evaluate(() => JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}'));
    expect(JSON.stringify(state)).toContain('reset');
    expect(JSON.stringify(state)).not.toContain('d40-b1');
  });
}

// A good back after a short night is the TIRED day, not amber: the volume
// stays, the impact and the maxing go. On Saturday every `finisher` block
// goes — the carry sits in one, so it goes too — and since 2026-10-20 the
// extras (`cast`: the leg raises) sit out as well. 2026-12-02: Saturday is
// the suicides & carries training day (Back & Hips left the week); the
// suicides took the sprints' place.
test('Saturday carries the check too; a short night alone is the tired day', async ({ page }) => {
  await openToday(page, SAT);
  await expect(page.locator('#sp-title')).toHaveText('SUICIDES & CARRIES');
  const check = page.locator('#sp-backcheck');
  await expect(check).toBeVisible();
  const list = page.locator('#sp-list');
  await expect(list).toContainText('Farmer Carry'); // Saturday's carry
  await expect(list).toContainText('Back Extension');
  // unchecked: no suicides until he answers (QA round ★2)
  await expect(list).not.toContainText(/Suicides/);
  await check.locator('[data-back="good"]').click();
  await expect(check.locator('[data-back="good"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(list).toContainText('Farmer Carry');
  await expect(list).toContainText('Lying Leg Raise'); // Saturday's leg raises
  await expect(page.locator('#sp-back-note')).toHaveText('');
  // the suicides sit right after the core primer: three build rounds, five
  // runs in weeks 1–4
  await expect(list).toContainText(
    /SUICIDES — SUICIDES \d+ · 8 ROUNDS \(3 TO BUILD\)\s*Suicides/,
  );
  await page.locator('#sp-back-sleep').click();
  await expect(page.locator('#sp-back-sleep')).toHaveAttribute('aria-pressed', 'true');
  // the tired day is real — it says so (QA round copy), naming the day's
  // explosive work
  await expect(page.locator('#sp-back-note')).toHaveText(
    'A short night: one round lighter, a rep further from failure, no suicides or max sets. The heavy back lifts hold their weight.',
  );
  await expect(list).not.toContainText('Farmer Carry');
  await expect(list).not.toContainText('Suitcase Carry');
  // no suicides on a short night — ballistic work waits for a rested day
  await expect(list).not.toContainText(/Suicides/);
  // the core primer always stays, as written (the hollow hold, not its
  // McGill stand-in — the back is fine)
  await expect(list).toContainText('Hollow Hold');
  await expect(list).toContainText('Side Plank');
  await expect(list).not.toContainText('McGill Curl-Up');
  // the extras sit out: the leg raises
  await expect(list).not.toContainText('Lying Leg Raise');
  // the back extension is served as written — reps, not the amber hold
  await expect(list).toContainText('Back Extension');
  await expect(page.locator('#sp-start .sp-start-text')).toHaveText('START');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('kilos-back-checks')));
  expect(stored).toEqual([{ date: localDay(SAT), back: 'good', shortSleep: true }]);
});

test('a short night on the squat day keeps the squat, drops the metcon', async ({ page }) => {
  await openToday(page, WED);
  await page.locator('#sp-back-sleep').click();
  await expect(page.locator('#sp-back-note')).toContainText('A short night');
  const list = page.locator('#sp-list');
  await expect(list).not.toContainText(/Four|Thrusters|Burpees|Tabata/i); // the week's metcon
  // the squat stays — not swapped, one working set lighter (round 5; build
  // + two since the three-set cap) — and so does the superset
  // + two since the three-set cap). The label is WALL CLOCK: two working
  // rounds at 2:30 plus the build round on its own 2:00 = 7 minutes
  await expect(list).toContainText(/THE ANCHOR — E2:30 7 · 3 ROUNDS \(1 TO BUILD\)\s*Front Squat/);
  // the superset stays, one round lighter on a short night (round 4)
  await expect(list).toContainText('STEP-UP & CURL — SETS · 2 ROUNDS');
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await page.locator('#rp-overview-btn').click();
  const ov = page.locator('#rpo-list');
  await expect(ov).toContainText('Front Squat');
  await expect(ov).toContainText('3 rounds (1 to build)'); // one set lighter
  await expect(ov).not.toContainText(/Four|Thrusters|Burpees|Tabata/i);
});

// EVERY START ASKS (round 2): browsing another day's card used to skip the
// check, which was a way around it. Now any training session's preview
// carries it — and the answer shapes that session too.
test('the check sits on another day\'s card too, and shapes it', async ({ page }) => {
  await page.clock.setFixedTime(WED);
  await openProgram(page, { startWeeksAgo: 0 });
  await page.locator('[data-d40="d40-a1"]').click(); // Monday's card on a Wednesday
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
  const check = page.locator('#sp-backcheck');
  await expect(check).toBeVisible();
  // the preview's own Back button is untouched by it
  await expect(page.locator('#sp-back')).toBeVisible();
  const list = page.locator('#sp-list');
  await expect(list).toContainText('Romanian Deadlift');
  await check.locator('[data-back="stiff"]').click();
  // amber Monday: the RDL becomes a glute bridge
  await expect(list).not.toContainText('Romanian Deadlift');
  await expect(list).toContainText('Glute Bridge');
  await page.locator('#sp-back').click();
  // the Sunday rest day is a training session too
  await page.locator('[data-rehab="sunday"]').click();
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
  await expect(check).toBeVisible();
  await expect(check.locator('[data-back="stiff"]')).toHaveAttribute('aria-pressed', 'true');
});

// THE MORNING AFTER A RED ONE starts amber until he says otherwise.
test('a red yesterday with no answer today carries over as amber', async ({ page }) => {
  await seedBackChecks(page, [{ date: daysBefore(WED, 1), back: 'worse' }]);
  await openToday(page, WED);
  const note = page.locator('#sp-back-note');
  await expect(note).toContainText('Yesterday was rough, so today starts lighter');
  await expect(note).toContainText('A shorter, lighter day');
  const list = page.locator('#sp-list');
  await expect(list).not.toContainText('Front Squat');
  await expect(list).toContainText('Heavy DB Split Squat');
  // no answer is pressed — it is a carry-over, not today's answer
  await expect(page.locator('#sp-backcheck [aria-pressed="true"]')).toHaveCount(0);
  await expect(page.locator('#sp-start .sp-start-text')).toHaveText('START');
  // GOOD today lifts it — the front squat and the metcon come back
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await expect(note).toHaveText('');
  await expect(list).toContainText('Front Squat');
  await expect(list).toContainText('FOUR — AMRAP 4');
});

// round 5: the carried amber outranks a short night — a rough yesterday
// is still the lighter day even when today only says "slept under 5 h"
test('a red yesterday plus a short night today is still amber', async ({ page }) => {
  await seedBackChecks(page, [
    { date: daysBefore(WED, 1), back: 'worse' },
    { date: localDay(WED), shortSleep: true },
  ]);
  await openToday(page, WED);
  const note = page.locator('#sp-back-note');
  await expect(note).toContainText('Yesterday was rough, so today starts lighter');
  await expect(note).toContainText('A shorter, lighter day');
  await expect(note).not.toContainText('A short night');
  await expect(page.locator('#sp-list')).toContainText('Heavy DB Split Squat');
});

// ESCALATION (physio QA): repeated bad mornings are a clinician's job.
test('three red mornings in two weeks say to see a physio', async ({ page }) => {
  await seedBackChecks(page, [
    { date: daysBefore(WED, 20), back: 'worse' }, // outside the window
    { date: daysBefore(WED, 9), back: 'worse' },
    { date: daysBefore(WED, 5), back: 'sore' }, // the pre-round-2 red counts
    { date: daysBefore(WED, 3), back: 'worse' },
  ]);
  await openToday(page, WED);
  const note = page.locator('#sp-back-note');
  await expect(note).toContainText('3 rough mornings in the last two weeks');
  await expect(note).toContainText('book a physio');
  // it rides along with today's answer too
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await expect(note).toContainText('book a physio');
});

test('leg symptoms twice in two weeks say to see a physio', async ({ page }) => {
  await seedBackChecks(page, [
    { date: daysBefore(WED, 8), back: 'leg' },
    { date: daysBefore(WED, 3), back: 'leg' },
  ]);
  await openToday(page, WED);
  await expect(page.locator('#sp-back-note')).toContainText('book a physio');
});

test('one rough morning is not an escalation', async ({ page }) => {
  await seedBackChecks(page, [{ date: daysBefore(WED, 4), back: 'worse' }]);
  await openToday(page, WED);
  await expect(page.locator('#sp-back-note')).not.toContainText('physio');
});

// THE LOAD GATE (2026-10-10, physio QA; split in round 3). A SPINE-LOADED
// lift (front squat, RDL, the split squats, the front-rack lunge) rises only
// on a Good morning AND only when the first back check after its last session
// wasn't stiff or worse. Every other lift rises unless today is amber or red —
// a short night or a skipped check no longer freezes the arms for weeks.
// Read on Monday's lat pulldown (not spine-loaded: 40 × 10 every set last
// time) and Wednesday's DB split squat (spine-loaded: 30 × 8 last time).
// 2026-12-02: Wings is a six-minute EMOM now (still the row, three rounds),
// and the spine-loaded reps-first read moves to Friday's front-rack lunge —
// the Bulgarian's replacement (his call: dynamic over static).
const lastWeekMon = () => new Date(thisMondayLocal().getTime() - 7 * 864e5 + 36e5);
async function supersetContext(
  page,
  // QA round: Monday's Wings leads with the chest-supported row (not spine-loaded)
  {
    sessionId = 'd40-a1',
    exName = 'Chest-Supported DB Row',
    // every superset runs three rounds since the three-set cap (2026-11-10)
    rounds = 3,
    logs,
    history,
    checks = [],
  },
) {
  await page.addInitScript((c) => {
    if (c.length) localStorage.setItem('kilos-back-checks', JSON.stringify(c));
  }, checks);
  const m = thisMondayLocal();
  const entry = (date, l, extra = {}) => ({
    name: 'Density 40', type: 'strength', programId: sessionId, date: date.toISOString(),
    duration: '40 min', totalWeight: 0, sets: l.length, newPRs: [],
    exercises: [{ name: exName, sets: l.length, logs: l }],
    ...extra,
  });
  await openProgram(page, {
    startWeeksAgo: 0, // week 1: every superset runs straight SETS
    history: [...(history ? history(entry) : [entry(lastWeekMon(), logs)]), begun(m)],
  });
  await page.locator(`[data-d40="${sessionId}"]`).click();
  await page.locator('#sp-start').click();
  const first = new RegExp(`ROUND 1 OF ${rounds}`);
  for (let i = 0; i < 80; i++) {
    const name = (await page.locator('#rp-exname').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (name === exName && first.test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-exname')).toHaveText(exName);
  await expect(page.locator('#rp-meta')).toContainText(`ROUND 1 OF ${rounds}`);
  return page.locator('#rp-context');
}
const today = () => localDay(new Date());
const after = (d, n) => localDay(new Date(d.getTime() + n * 864e5));
const pd = (weight = 40, reps = 10) =>
  Array.from({ length: 3 }, () => ({ weight, reps, done: true }));
const pulldownContext = (page, checks, rounds) =>
  supersetContext(page, {
    logs: pd(),
    // a tired morning runs every superset one round lighter (round 4)
    // Wings: three rounds, one fewer on a short night
    rounds: rounds ?? (checks?.some((c) => c.shortSleep) ? 2 : 3),
    checks: (checks || []).map((c) => ({ date: today(), ...c })),
  });
const splitContext = (page, checks) =>
  supersetContext(page, {
    rounds: checks.some((c) => c.date === today() && c.shortSleep) ? 2 : 3,
    sessionId: 'd40-c1',
    exName: 'DB Front-Rack Reverse Lunge',
    logs: Array.from({ length: 3 }, () => ({ weight: 30, reps: 8, done: true })),
    checks,
  });

test('the load gate: no check-in today, a non-spine lift still rises', async ({ page }) => {
  const ctx = await pulldownContext(page, null);
  await expect(ctx).toContainText('LAST 40×10');
  await expect(ctx).toContainText(/TARGET 42\.5\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('HOLD');
});

// A stiffer morning is the AMBER day (round 2): the short dose (Wings runs
// one round) and loads EASE ~10% — never a target, never a rise.
test('the load gate: a stiffer morning eases the load, never raises it', async ({ page }) => {
  const ctx = await pulldownContext(page, [{ back: 'stiff' }], 1);
  await expect(ctx).toContainText(/EASE 35\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('TARGET');
});

// A good back after a short night is the TIRED day: full volume, and since
// round 3 a non-spine lift may still rise on it.
test('the load gate: a short night no longer freezes a non-spine lift', async ({ page }) => {
  const ctx = await pulldownContext(page, [{ back: 'good', shortSleep: true }]);
  await expect(ctx).toContainText(/TARGET 42\.5\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('HOLD');
});

test('the load gate: a Good check-in opens the +2.5 target', async ({ page }) => {
  const ctx = await pulldownContext(page, [{ back: 'good' }]);
  await expect(ctx).toContainText(/TARGET 42\.5\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('HOLD');
});

// The split squats (round 4, TIRED_RISE): his main leg-growth lifts,
// unilateral and light on the disc — on a short night or an unchecked
// morning they may still rise, but only if the morning after their last
// session was fine. They progress reps-first (round 4), and a HOLD keeps the
// reps target: 'HOLD 30 × 9'.
// QA round: TIRED_RISE is gone — every spine-loaded lift (the split squats
// included) rises ONLY on a Good morning whose morning-after was fine; an
// unchecked or short-night morning HOLDS it, still asking for the next rep.
test('the load gate: a split squat HOLDS on an unchecked morning', async ({ page }) => {
  const ctx = await splitContext(page, []);
  await expect(ctx).toContainText('LAST 30×8');
  await expect(ctx).toContainText(/HOLD 30\s*(kg|lbs) × 9/);
  await expect(ctx).not.toContainText('TARGET');
});

test('the load gate: a split squat HOLDS on a short night', async ({ page }) => {
  const ctx = await splitContext(page, [{ date: today(), back: 'good', shortSleep: true }]);
  await expect(ctx).toContainText(/HOLD 30\s*(kg|lbs) × 9/);
});

// …and a lift he flared on (the player's "back flared" stop marks THAT
// day's check) holds next time, even after a fine morning-after (QA round)
test('the load gate: a split squat he flared on last time HOLDS', async ({ page }) => {
  const ctx = await splitContext(page, [
    { date: localDay(lastWeekMon()), back: 'worse', flare: 'db-front-rack-lunge' },
    { date: after(lastWeekMon(), 1), back: 'good' },
    { date: today(), back: 'good' },
  ]);
  await expect(ctx).toContainText(/HOLD 30\s*(kg|lbs) × 9/);
});

test('the load gate: a split squat HOLDS when the morning after it was stiff', async ({ page }) => {
  // Good today — but the disc's answer to last week's split squats, the
  // next morning, was stiff. The held lift keeps its reps target.
  const ctx = await splitContext(page, [
    { date: after(lastWeekMon(), 1), back: 'stiff' },
    { date: today(), back: 'good' },
  ]);
  await expect(ctx).toContainText(/HOLD 30\s*(kg|lbs) × 9/);
  await expect(ctx).not.toContainText('TARGET');
});

test('the load gate: a split squat rises on Good after a fine morning-after', async ({ page }) => {
  const ctx = await splitContext(page, [
    { date: after(lastWeekMon(), 1), back: 'good' },
    { date: today(), back: 'good' },
  ]);
  await expect(ctx).toContainText(/TARGET 30\s*(kg|lbs) × 9/);
  await expect(ctx).not.toContainText('HOLD');
});

// The heavy axial lifts wait for a GOOD morning: the RDL (with its own ≥2
// reps-left rule) holds on an unchecked or short-night morning.
const rdlContext = (page, checks) =>
  supersetContext(page, {
    exName: 'Romanian Deadlift',
    rounds: checks.some((c) => c.shortSleep) ? 2 : 3,
    history: (entry) => [
      entry(lastWeekMon(), Array.from({ length: 3 }, () => ({ weight: 60, reps: 8, done: true })), {
        rdlRIR: 2,
      }),
    ],
    checks,
  });
test('the load gate: the RDL HOLDS without a Good morning', async ({ page }) => {
  const ctx = await rdlContext(page, []);
  await expect(ctx).toContainText('LAST 60×8');
  await expect(ctx).toContainText(/HOLD 60\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('TARGET');
});
test('the load gate: the RDL HOLDS on a short night', async ({ page }) => {
  const ctx = await rdlContext(page, [{ date: today(), back: 'good', shortSleep: true }]);
  await expect(ctx).toContainText(/HOLD 60\s*(kg|lbs)/);
});
test('the load gate: the RDL rises on a Good morning with 2 reps left last time', async ({ page }) => {
  const ctx = await rdlContext(page, [{ date: today(), back: 'good' }]);
  await expect(ctx).toContainText(/TARGET 62\.5\s*(kg|lbs)/);
});

// THE STALL RULE (round-3 coach QA): two FULL-DOSE sessions running short of
// the reps at the same top weight reset ~10% (at least 2.5 kg) and build back
// — a HOLD forever was the alternative. Load-first lifts only.
test('the stall rule: two full sessions short at the same weight RESET ~10%', async ({ page }) => {
  const ctx = await supersetContext(page, {
    history: (entry) => [
      entry(new Date(lastWeekMon().getTime() - 7 * 864e5), pd(40, 8)),
      entry(lastWeekMon(), pd(40, 8)),
    ],
    checks: [{ date: today(), back: 'good' }],
  });
  await expect(ctx).toContainText('LAST 40×8');
  await expect(ctx).toContainText(/RESET 35\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('TARGET');
});

test('the stall rule: a tired day is never the yardstick — no RESET', async ({ page }) => {
  const ctx = await supersetContext(page, {
    history: (entry) => [
      entry(new Date(lastWeekMon().getTime() - 7 * 864e5), pd(40, 8)),
      // the most recent miss was on a short night — not a full dose
      entry(lastWeekMon(), pd(40, 8), { tired: true }),
    ],
    checks: [{ date: today(), back: 'good' }],
  });
  await expect(ctx).not.toContainText('RESET');
  await expect(ctx).toContainText(/TARGET 40\s*(kg|lbs)/);
});

// THE ANCHOR'S OWN GATE (round 2): a heavy lift rises only with his explicit
// "≥2 reps left" on last time's final set — a skipped answer (null) is not a
// yes, and neither is 1. Read on Wednesday's front squat, 60 × 5 last week.
async function squatAnchor(page, { anchorRIR, back = 'good', shortSleep = false } = {}) {
  await page.clock.setFixedTime(WED);
  await page.addInitScript(
    ({ day, b, ss }) => {
      localStorage.setItem(
        'kilos-back-checks',
        JSON.stringify([{ date: day, back: b, ...(ss ? { shortSleep: true } : {}) }]),
      );
    },
    { day: localDay(WED), b: back, ss: shortSleep },
  );
  // a tired day runs the anchor one working set lighter (round 5) — three
  // working sets since the three-set cap (2026-11-10), two on a short night
  const of = shortSleep ? 2 : 3;
  const monday = new Date(WED);
  monday.setHours(1, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const lastWed = new Date(WED.getTime() - 7 * 864e5);
  await openProgram(page, {
    startWeeksAgo: 0,
    history: [
      {
        name: 'Density 40 · Full Body II', type: 'strength', programId: 'd40-b1',
        date: lastWed.toISOString(), duration: '40 min', totalWeight: 0, sets: 4, newPRs: [],
        exercises: [{
          name: 'Front Squat', sets: 4,
          logs: Array.from({ length: 4 }, () => ({ weight: 60, reps: 5, done: true })),
        }],
        ...(anchorRIR != null ? { anchorRIR } : {}),
      },
      // Monday trained, so the block counts as begun and there is no gap
      { name: 'Pull', type: 'strength', programId: 'd40-a1', date: monday.toISOString(),
        duration: '30 min', totalWeight: 0, sets: 4, newPRs: [], exercises: [] },
    ],
  });
  await page.locator('[data-d40="d40-b1"]').click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  // skip to the anchor's first WORKING set (past its unlogged build round)
  for (let i = 0; i < 60; i++) {
    const head = (await page.locator('#rp-session-name').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (/^THE ANCHOR/.test(head) && new RegExp(`SET 1 OF ${of}`).test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-session-name')).toContainText('THE ANCHOR · E2:30');
  await expect(page.locator('#rp-exname')).toHaveText('Front Squat');
  // QA round: a working anchor set reads SET n OF m (build rounds excluded)
  await expect(page.locator('#rp-meta')).toContainText(`SET 1 OF ${of}`);
  await expect(page.locator('#rp-context')).toContainText('LAST 60×5');
  return page.locator('#rp-context');
}

test('the anchor gate: no reps-left record last time, the squat HOLDS', async ({ page }) => {
  const ctx = await squatAnchor(page, {});
  await expect(ctx).toContainText(/HOLD 60\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('TARGET');
});

test('the anchor gate: only 1 rep left last time, the squat HOLDS', async ({ page }) => {
  const ctx = await squatAnchor(page, { anchorRIR: 1 });
  await expect(ctx).toContainText(/HOLD 60\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('TARGET');
});

test('the anchor gate: 2 reps left on a Good morning opens the target', async ({ page }) => {
  const ctx = await squatAnchor(page, { anchorRIR: 2 });
  await expect(ctx).toContainText(/TARGET 62\.5\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('HOLD');
});

// QA round: a short night holds the squat again, even with GOOD tapped and
// ≥2 reps left — the heavy back lifts rise only on a fully green morning
test('the anchor gate: Good + a short night HOLDS the squat', async ({ page }) => {
  const ctx = await squatAnchor(page, { anchorRIR: 2, shortSleep: true });
  await expect(ctx).toContainText(/HOLD 60\s*(kg|lbs)/);
  await expect(ctx).not.toContainText('TARGET');
});

// THE REPS HE DID (2026-10-10, coach QA): a heavy-lift set used to log its
// target whether or not it happened. Now a working anchor set shows REPS
// DONE, starting at the target, and logs whatever he sets it to.
test('a heavy-lift set logs the reps done, not the target', async ({ page }) => {
  await page.clock.setFixedTime(WED);
  await openProgram(page, { startWeeksAgo: 0 });
  await page.locator('[data-d40="d40-b1"]').click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  const row = page.locator('#rp-anchor-reps');
  // the build round is unlogged — no reps row there
  for (let i = 0; i < 60; i++) {
    const head = (await page.locator('#rp-session-name').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (/^THE ANCHOR/.test(head) && /WARM-UP/.test(meta)) break;
    await expect(row).toBeHidden(); // nothing before the anchor carries it
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-meta')).toContainText('WARM-UP');
  await expect(row).toBeHidden();
  await page.locator('#rp-skip').click();
  // the first working set: the row, at the target
  await expect(page.locator('#rp-meta')).toContainText('SET 1 OF 3');
  await expect(row).toBeVisible();
  await expect(row).toContainText('REPS DONE');
  await expect(page.locator('#rp-ar-val')).toHaveText('5');
  await page.locator('#rp-ar-minus').click();
  await expect(page.locator('#rp-ar-val')).toHaveText('4');
  await page.locator('#rp-ar-plus').click();
  await page.locator('#rp-ar-plus').click();
  await expect(page.locator('#rp-ar-val')).toHaveText('6');
  await page.locator('#rp-ar-minus').click();
  await page.locator('#rp-ar-minus').click();
  await page.locator('#rp-ar-minus').click();
  await expect(page.locator('#rp-ar-val')).toHaveText('3');
  // moving on logs the set with the reps he set
  await page.locator('#rp-skip').click();
  await expect(page.locator('#rp-meta')).toContainText('SET 2 OF 3');
  const sets = () =>
    page.evaluate(() =>
      (JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}').liftSets || []).filter(
        (s) => s.exId === 'front-squat',
      ),
    );
  await expect.poll(async () => (await sets()).length).toBe(1);
  expect((await sets())[0].reps).toBe(3);
  // the next set starts back at its target
  await expect(row).toBeVisible();
  await expect(page.locator('#rp-ar-val')).toHaveText('5');
});

// ── ROUND 3 ─────────────────────────────────────────────────────────────────
// Dips & Arms since 2026-12-02 (Back & Hips: Arms + leg raises before)
const TUE = new Date(2026, 9, 13, 7, 30);
const FRI = new Date(2026, 9, 16, 7, 30); // the press day
const SUN = new Date(2026, 9, 18, 7, 30); // a rest day — the WOD opened from the library

// THE MORNING RULE (round-3 physio QA): within an hour of waking the discs
// are fully hydrated and bending stress peaks. 2026-10-20: it also eases the
// hollow hold to its McGill curl-up and sits the leg raises out (the two
// flexed-pelvis core moves). 2026-12-02: the folds moved to Night Back (an
// evening routine), so the scheduled day it reaches is Saturday — the core
// primer's hollow hold eases, the leg raises sit out, the back extensions
// hold instead of repping. And the note must say THAT, not Monday's RDL.
test('UP UNDER 1 HR doses Saturday, and a refresh keeps it', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openToday(page, SAT);
  await expect(page.locator('#sp-title')).toHaveText('SUICIDES & CARRIES');
  const early = page.locator('#sp-back-early');
  await expect(early).toBeVisible();
  await expect(early).toHaveText('UP UNDER 1 HR');
  await expect(early).toHaveAttribute('aria-pressed', 'false');
  // it sits with the sleep toggle
  await expect(page.locator('.sp-back-toggles #sp-back-early')).toHaveCount(1);
  await expect(page.locator('.sp-back-toggles #sp-back-sleep')).toHaveCount(1);
  const list = page.locator('#sp-list');
  await expect(list).toContainText('Hollow Hold');
  await expect(list).toContainText('Lying Leg Raise');
  await expect(list).toContainText('Back Extension');
  await expect(list).not.toContainText('McGill Curl-Up');

  await early.click();
  await expect(early).toHaveAttribute('aria-pressed', 'true');
  // the note never names a lift the day doesn't have
  await expect(page.locator('#sp-back-note')).toContainText('Up under an hour');
  await expect(page.locator('#sp-back-note')).not.toContainText('RDL');
  // the hollow hold eases to the McGill curl-up, the leg raises sit out
  await expect(list).not.toContainText('Hollow Hold');
  await expect(list).not.toContainText('Lying Leg Raise');
  await expect(list).toContainText('McGill Curl-Up');
  // nothing else changes: the other primer holds, the back extension (as a
  // hold) and the carries stay
  await expect(list).toContainText('Side Plank');
  await expect(list).toContainText('Bird Dog');
  await expect(list).toContainText('Back Extension');
  await expect(list).toContainText('Farmer Carry');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('kilos-back-checks')));
  expect(stored).toEqual([{ date: localDay(SAT), early: true }]);

  // Start runs what the card shows
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await page.locator('#rp-overview-btn').click();
  await expect(page.locator('#rpo-list')).toContainText('McGill Curl-Up');
  await expect(page.locator('#rpo-list')).not.toContainText('Hollow Hold');
  await expect(page.locator('#rpo-list')).not.toContainText('Lying Leg Raise');
  expect(errors).toEqual([]);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}'),
  );
  expect(saved.noFolds).toBe(true);

  // crash-safety: the same dosed run comes back, not salvaged — the restore
  // rebuilds the queue with saved.noFolds and the fingerprint matches
  await page.reload();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await expect(page.locator('#rp-meta')).not.toHaveText('');
  const after2 = await page.evaluate(() => ({
    saved: JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}'),
    hist: JSON.parse(localStorage.getItem('workoutHistory') || '[]'),
  }));
  expect(after2.saved.noFolds).toBe(true);
  expect(after2.hist.filter((h) => h.programId === 'd40-sat' && h.date > localDay(SAT)).length).toBe(0);
});

// After a refresh the in-player overview must be built from the DOSED
// session, like the queue — a restored morning-rule (or short / amber) run
// must never list blocks it won't serve (bug found and fixed in round 6).
// 2026-12-02: read on Saturday (see above).
test('after a refresh, the overview still matches the dosed run (morning rule)', async ({ page }) => {
  await openToday(page, SAT);
  await page.locator('#sp-back-early').click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await page.reload();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await page.locator('#rp-overview-btn').click();
  // the morning rule's curl-up for the hollow hold, no leg raises
  await expect(page.locator('#rpo-list')).toContainText('McGill Curl-Up');
  await expect(page.locator('#rpo-list')).not.toContainText('Lying Leg Raise', { timeout: 2000 });
});

test('UP UNDER 1 HR is hidden on a day with no folds', async ({ page }) => {
  await openToday(page, FRI);
  await expect(page.locator('#sp-title')).toHaveText('FULL BODY III');
  await expect(page.locator('#sp-backcheck')).toBeVisible();
  await expect(page.locator('#sp-back-sleep')).toBeVisible();
  await expect(page.locator('#sp-back-early')).toBeHidden();
  await expect(page.locator('#sp-back-deload')).toBeHidden();
});

// 2026-12-02: Tuesday is Dips & Arms — an amber morning is its short dose:
// two dip sets, one trip through the Upper EMOM, the Pallof sits out, and
// the note has nothing day-specific to list
test('an amber Tuesday runs the short dose — two dip sets, one Upper EMOM round', async ({ page }) => {
  await openToday(page, TUE);
  await expect(page.locator('#sp-title')).toHaveText('DIPS & ARMS');
  await page.locator('#sp-backcheck [data-back="stiff"]').click();
  await expect(page.locator('#sp-back-note')).toHaveText('A shorter, lighter day.');
  const list = page.locator('#sp-list');
  await expect(list).toContainText(/UPPER EMOM — EMOM \d+ · 1 ROUND\b/);
  await expect(list).toContainText('Ring Dip');
  await expect(list).toContainText('Lat Pulldown');
  await expect(list).not.toContainText('Pallof Press');
});

// PERSISTENT STIFFNESS (round-3 physio QA): five stiff-or-worse mornings in
// two weeks is a load problem — the check offers a deload week, one tap.
test('five stiff mornings in two weeks offer DELOAD THIS WEEK, and one tap runs it', async ({
  page,
}) => {
  await seedBackChecks(
    page,
    [2, 4, 6, 8, 10].map((n) => ({ date: daysBefore(TUE, n), back: 'stiff' })),
  );
  await openToday(page, TUE);
  const btn = page.locator('#sp-back-deload');
  await expect(btn).toBeVisible();
  await expect(btn).toHaveText('DELOAD THIS WEEK');
  await expect(page.locator('#sp-back-note')).toContainText(
    'A run of stiff mornings or short nights — a lighter week would help.',
  );
  // the full day is what it leads with until he taps it
  await expect(page.locator('#sp-dose-full')).toHaveAttribute('aria-pressed', 'true');
  await btn.click();
  // the deload is on, today is the short dose, and the offer is gone
  await expect(page.locator('#sp-dose-short')).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toBeHidden();
  await expect(page.locator('#sp-back-note')).not.toContainText('A run of stiff mornings');
  // the deload says what it is
  await expect(page.locator('#sp-back-note')).toContainText(
    'Deload week: every session leads with its short version.',
  );
  const deload = await page.evaluate(() => JSON.parse(localStorage.getItem('kilos-deload')));
  expect(deload?.monday).toBeTruthy();
});

test('four stiff mornings are not yet a deload', async ({ page }) => {
  await seedBackChecks(
    page,
    [2, 4, 6, 8].map((n) => ({ date: daysBefore(TUE, n), back: 'stiff' })),
  );
  await openToday(page, TUE);
  await expect(page.locator('#sp-back-deload')).toBeHidden();
});

test('three red mornings say physio, never deload', async ({ page }) => {
  await seedBackChecks(page, [
    ...[2, 4, 6].map((n) => ({ date: daysBefore(TUE, n), back: 'worse' })),
    ...[3, 5].map((n) => ({ date: daysBefore(TUE, n), back: 'stiff' })),
  ]);
  await openToday(page, TUE);
  await expect(page.locator('#sp-back-note')).toContainText('book a physio');
  await expect(page.locator('#sp-back-deload')).toBeHidden();
});

// THE BONUS WOD WAITS FOR A GOOD MORNING (round-3 physio QA): it is scored
// and raced — an amber or tired morning runs the Easy Back instead.
test('the Bonus WOD waits for a Good morning — amber or tired runs the Easy Back', async ({ page }) => {
  await page.clock.setFixedTime(SUN);
  await openProgram(page, { startWeeksAgo: 0 });
  await page.locator('[data-rehab="wod"]').click();
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
  const check = page.locator('#sp-backcheck');
  const note = page.locator('#sp-back-note');
  const WAITS = 'The Bonus WOD waits for a Good morning — today runs the Easy Back.';
  // QA round ★2: unanswered, it waits too
  await expect(page.locator('#sp-title')).toHaveText('EASY BACK');
  await expect(note).toContainText(WAITS);

  await check.locator('[data-back="stiff"]').click();
  await expect(page.locator('#sp-title')).toHaveText('EASY BACK');
  await expect(note).toContainText(WAITS);
  await expect(page.locator('#sp-list')).toContainText('McGill Curl-Up');

  // a Good morning brings it back
  await check.locator('[data-back="good"]').click();
  await expect(page.locator('#sp-title')).toHaveText('THE BONUS WOD');
  await expect(note).not.toContainText('waits for a Good morning');

  // a short night on a good back waits too
  await page.locator('#sp-back-sleep').click();
  await expect(page.locator('#sp-title')).toHaveText('EASY BACK');
  await expect(note).toContainText(WAITS);
  // and Start runs the Easy Back, not the WOD
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await expect(page.locator('#rp-exname')).toHaveText('T-Spine Reach');
});

// THE WEEK PLAN'S CHIPS GO THROUGH THE PREVIEW (round-3 QA): a chip must
// never be a way around a red or amber morning. The #week-plan host isn't in
// the shipped markup any more, so the test mounts it before the page opens.
test('a week-plan chip opens the session preview, not the player', async ({ page }) => {
  await page.clock.setFixedTime(TUE);
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const host = document.createElement('div');
      host.id = 'week-plan';
      (document.getElementById('rehab-page') || document.body).prepend(host);
    });
  });
  await openProgram(page, { startWeeksAgo: 0 });
  const chip = page.locator('.wp-chip[data-action="session:d40-b1"]').first();
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
  await expect(page.locator('#sp-title')).toHaveText('FULL BODY II');
  await expect(page.locator('#sp-backcheck')).toBeVisible();
  await expect(page.locator('#rehab-player')).not.toHaveClass(/open/);
  // and the preview's answer applies: amber from the chip is still amber
  await page.locator('#sp-backcheck [data-back="stiff"]').click();
  await expect(page.locator('#sp-list')).not.toContainText('Front Squat');
});

// THE PULL-UP PACK (round-3 coach QA; round 4: earned). Monday's pull-ups are
// an EMOM 8 of clusters since 2026-11-16: the rung climbs 3 → 4 → 5 a minute
// from his logs, and from week 9 the pack goes on only after a Monday where
// every minute hit 5 — and only then does a pull-up Monday ask what was in
// it, so the chart reads body + pack instead of guessing. A cluster asks no
// reps-left question. Never asked before week 9.
const pullUpSession = (date, reps) => ({
  name: 'Density 40 · Full Body I', type: 'strength', programId: 'd40-a1', date,
  duration: '40 min', totalWeight: 0, sets: reps.length, newPRs: [],
  exercises: [{ name: 'Strict Pull-Up', sets: reps.length, logs: reps.map((r) => ({ weight: 0, reps: r, done: true })) }],
});
async function openMonday(page, weeksAgo, pullReps) {
  const m = new Date();
  m.setHours(0, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  const lastMon = new Date(m.getTime() - 7 * 864e5 + 36e5).toISOString();
  await openProgram(page, {
    startWeeksAgo: weeksAgo,
    history: [
      ...(pullReps ? [pullUpSession(lastMon, pullReps)] : []),
      { name: 'Pull', type: 'strength', programId: 'd40-b1', date: new Date(m.getTime() + 36e5).toISOString(),
        duration: '30 min', totalWeight: 0, sets: 4, newPRs: [], exercises: [] },
    ],
  });
  await page.locator('[data-d40="d40-a1"]').click();
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
}
async function toFirstPullUpMinute(page) {
  for (let i = 0; i < 40; i++) {
    const name = (await page.locator('#rp-exname').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (name === 'Strict Pull-Up' && /MIN 1 OF 8/.test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-meta')).toContainText('MIN 1 OF 8');
}
async function finishAfterOnePullUpMinute(page, { started = false } = {}) {
  if (!started) await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await toFirstPullUpMinute(page);
  await page.locator('#rp-skip').click(); // logs the first pull-up minute
  await page.locator('#rp-overview-btn').click();
  await page.locator('#rpo-finish').click();
  await page.locator('#btn-rhfinish-yes').click();
}
const lastPack = (page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('workoutHistory') || '[]').findLast(
        (h) => h.programId === 'd40-a1',
      )?.pullupPackKg,
  );
const EVERY_FIVE = Array(8).fill(5);

test('week 9, pack earned: back to 3 a minute and the pack weight is logged', async ({
  page,
}) => {
  await openMonday(page, 8, EVERY_FIVE); // every minute at 5 — earned
  // the first pack day restarts the rung at 3 a minute
  await expect(page.locator('#sp-list')).toContainText(/Strict Pull-Up\s*×3/);
  await page.locator('#sp-start').click();
  await toFirstPullUpMinute(page);
  await expect(page.locator('#rp-cue')).toContainText('Pack on — start at 2.5 kg');
  await page.locator('#rp-overview-btn').click();
  await page.locator('#rpo-close').click();
  await finishAfterOnePullUpMinute(page, { started: true });
  // a cluster has no reps-left question: the pack prompt is the first ask
  await expect(page.locator('#bm-score')).toHaveClass(/open/);
  await expect(page.locator('#bm-score-title')).toHaveText('PULL-UPS — PACK WEIGHT');
  await expect(page.locator('#bm-unit')).toHaveText('kg');
  await expect(page.locator('#bm-val')).toHaveText('—'); // blank, never a guess
  await page.locator('#bm-plus').click();
  await expect(page.locator('#bm-val')).toHaveText('2.5');
  await page.locator('#bm-plus').click(); // the prompt steps 2.5 kg
  await expect(page.locator('#bm-val')).toHaveText('5');
  await page.locator('#bm-score-save').click();
  await expect.poll(() => lastPack(page)).toBe(5);
});

test('week 9, pack NOT earned: bodyweight, chasing 5s, and no prompt at all', async ({ page }) => {
  await openMonday(page, 8, [5, 5, 5, 5, 4, 4, 4, 4]); // the 5s weren't owned
  // the rung is earned too: one over the weakest minute last Monday
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  await expect(page.locator('#rpo-list')).toContainText(/Strict Pull-Up\s*5/);
  await page.locator('#rpo-close').click();
  await toFirstPullUpMinute(page);
  await expect(page.locator('#rp-cue')).toContainText(
    'No pack yet — bodyweight, chasing 5 every minute. Own them all and it goes on.',
  );
  await page.locator('#rp-skip').click();
  await page.locator('#rp-overview-btn').click();
  await page.locator('#rpo-finish').click();
  await page.locator('#btn-rhfinish-yes').click();
  // no reps-left question (a cluster) and no pack prompt (not earned)
  await page.waitForTimeout(1200);
  await expect(page.locator('#bm-score')).not.toHaveClass(/open/);
  expect(await lastPack(page)).toBeUndefined();
});

test('week 8: no pack prompt — even with every 5 owned', async ({ page }) => {
  await openMonday(page, 7, EVERY_FIVE);
  await finishAfterOnePullUpMinute(page);
  await page.waitForTimeout(1200);
  await expect(page.locator('#bm-score')).not.toHaveClass(/open/);
  expect(await lastPack(page)).toBeUndefined();
});

// THE LADDERS ARE EARNED (round 4): a rung is never more than one rep over
// the weakest minute last time on that day.
test('the ladder is capped at one over the weakest minute last time', async ({ page }) => {
  await openMonday(page, 6, [4, 4, 4, 4, 3, 3, 3, 3]);
  await expect(page.locator('#sp-list')).toContainText(/Strict Pull-Up\s*×4/);
});

// every minute owned at 4 → 5 a minute
test('the ladder climbs a rep a minute when every minute was owned', async ({ page }) => {
  await openMonday(page, 0, Array(8).fill(4));
  await expect(page.locator('#sp-list')).toContainText(/Strict Pull-Up\s*×5/);
});

test('with no history on the day, the pull-ups start at 3 a minute', async ({ page }) => {
  await openMonday(page, 6, null);
  await expect(page.locator('#sp-list')).toContainText(/Strict Pull-Up\s*×3/);
});

// a four-set Monday from before the EMOM (7s and 6s) must not open the
// clusters at 5 a minute — fewer than six logged minutes never steers it
test('an old four-set Monday does not steer the cluster rung', async ({ page }) => {
  await openMonday(page, 6, [7, 7, 6, 6]);
  await expect(page.locator('#sp-list')).toContainText(/Strict Pull-Up\s*×3/);
});

// the calendar's one phase flag is the earned pack (round 3); week 5's old
// pull-up step is gone
test('the calendar flags week 9 as the pack, and nothing at week 5', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 8 });
  await expect(page.locator('.blk-name')).toContainText('WK 9/12');
  await expect(page.locator('.cal-week.cal-now')).toContainText(
    'PHASE 3 — Monday pull-ups earn the pack',
  );
  await expect(page.locator('#rehab-page')).not.toContainText('PHASE 2');
});

// 2026-12-02 (his call: "ok if we fill up Thursday"): Thursday is the back
// & shoulders day — the second pull day, nothing that loads the back
test('Thursday: the back & shoulders day', async ({ page }) => {
  const THU = new Date(2026, 9, 15, 7, 30);
  await page.clock.setFixedTime(THU);
  await openProgram(page, { startWeeksAgo: 0 });
  const today = page.locator('#rh-today-btn');
  await expect(today).toContainText('Back & Shoulders');
  await expect(today).not.toContainText('Optional');
  await today.click();
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
  await expect(page.locator('#sp-title')).toHaveText('BACK & SHOULDERS');
  const list = page.locator('#sp-list');
  await expect(list).toContainText('Strict Pull-Up');
  await expect(list).toContainText('Lat Pulldown');
  await expect(list).toContainText('Incline Y-Raise');
  await expect(list).not.toContainText(/Back Extension|Romanian Deadlift|Front Squat/);
});

// ROUND 4: the morning rule reaches Monday — a loaded hinge in the first
// waking hour is the week's riskiest bend, so the RDL bridges and its ramp
// drops. Tuesday, Thursday and Friday have nothing to swap, so the toggle
// hides (2026-12-02: Wednesday's metcon sits out in the first waking hour).
test('UP UNDER 1 HR on a Monday: the RDL becomes a glute bridge', async ({ page }) => {
  const MON = new Date(2026, 9, 12, 7, 30);
  await page.clock.setFixedTime(MON);
  await openProgram(page, { startWeeksAgo: 0 });
  await page.locator('[data-d40="d40-a1"]').click();
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
  await expect(page.locator('#sp-title')).toHaveText('FULL BODY I');
  const early = page.locator('#sp-back-early');
  await expect(early).toBeVisible();
  const list = page.locator('#sp-list');
  await expect(list).toContainText('Romanian Deadlift');
  await expect(list).toContainText('warm-up ramp');
  await early.click();
  await expect(early).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#sp-back-note')).toContainText(
    'Up under an hour: the RDL becomes a glute bridge — or train later and untick this.',
  );
  await expect(list).not.toContainText('Romanian Deadlift');
  await expect(list).toContainText('Glute Bridge');
  // the rest of Monday is as written
  await expect(list).toContainText('Strict Pull-Up');
  await expect(list).toContainText('Chest-Supported DB Row');
  // untick it and the hinge is back
  await early.click();
  await expect(list).toContainText('Romanian Deadlift');
});

// Thursday was a rest day with nothing for the morning rule to touch; since
// 2026-12-02 it is Back & Shoulders, and its hollow hold — the one hold with
// the low back flattened — eases to the McGill curl-up in the first hour
test('UP UNDER 1 HR on Thursday eases the hollow hold to the curl-up', async ({ page }) => {
  await openToday(page, new Date(2026, 9, 15, 7, 30));
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await expect(page.locator('#sp-back-sleep')).toBeVisible();
  const list = page.locator('#sp-list');
  await expect(list).toContainText('Hollow Hold');
  const early = page.locator('#sp-back-early');
  await expect(early).toBeVisible();
  await early.click();
  await expect(list).not.toContainText('Hollow Hold');
  await expect(list).toContainText('McGill Curl-Up');
});

// 2026-12-02: the thruster and the burpee (his call) never run in the first
// waking hour — Wednesday's whole metcon slot sits out, and the note says so
// rather than naming Monday's RDL
test('UP UNDER 1 HR on Wednesday sits the metcon out', async ({ page }) => {
  await openToday(page, WED);
  await page.locator('#sp-backcheck [data-back="good"]').click();
  const list = page.locator('#sp-list');
  await expect(list).toContainText('FOUR — AMRAP 4');
  const early = page.locator('#sp-back-early');
  await expect(early).toBeVisible();
  await early.click();
  await expect(list).not.toContainText(/Four|Thrusters|Burpees|Tabata/i);
  await expect(list).toContainText('Front Squat');
  await expect(page.locator('#sp-back-note')).not.toContainText('RDL');
});

// round 5: the back session's preview names its first act. 2026-12-02: no
// Back & Hips day on the calendar any more — read on the Easy Back, opened
// from the library
test('the Easy Back preview opens on OPEN UP, THEN BRACE', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 0 });
  await page.locator('[data-rehab="sunday"]').click();
  await expect(page.locator('#session-preview')).toHaveClass(/open/);
  await expect(page.locator('#sp-list .sp-row-kicker').first()).toHaveText('OPEN UP, THEN BRACE');
});

// ROUND 6: a flare mid-session is one tap from the overview — it marks
// today red (with the movement that flared), saves what was done, and ends.
test('Back flared — stop here: saves the sets, marks today red, ends the run', async ({ page }) => {
  await openToday(page, WED);
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  for (let i = 0; i < 4; i++) {
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  const ex = await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}');
    return st.sessionId;
  });
  expect(ex).toBe('d40-b1');
  await page.locator('#rp-overview-btn').click();
  const flare = page.locator('#rpo-flare');
  await expect(flare).toHaveText('Back flared — stop here');
  // QA round ★6: two taps — the first only arms it
  await flare.click();
  await expect(flare).toHaveText('Tap again to stop — back flared');
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await flare.click();
  await expect(page.locator('#rehab-player')).not.toHaveClass(/open/);
  // the summary says it stopped, shows the warning signs, and asks nothing
  await expect(page.locator('#wsum-eyebrow')).toHaveText('STOPPED — BACK FLARED');
  await expect(page.locator('#wsum-flare')).toBeVisible();
  await expect(page.locator('#wsum-flare')).toContainText('EMERGENCY DEPARTMENT NOW');
  await page.waitForTimeout(1200);
  await expect(page.locator('#bm-score')).not.toHaveClass(/open/);
  const after = await page.evaluate(() => ({
    checks: JSON.parse(localStorage.getItem('kilos-back-checks') || '[]'),
    hist: JSON.parse(localStorage.getItem('workoutHistory') || '[]'),
  }));
  const todayCheck = after.checks.find((c) => c.date === localDay(WED));
  expect(todayCheck.back).toBe('worse');
  expect(typeof todayCheck.flare).toBe('string');
  expect(todayCheck.flare.length).toBeGreaterThan(0);
  const run = after.hist.find(
    (h) => h.programId === 'd40-b1' && localDay(new Date(h.date)) === localDay(WED),
  );
  expect(run?.endedEarly).toBe(true);
});

// THE LADDER CAP (round 6 mechanism, now only on the pull-up anchor): a
// rung is one over the weakest minute last time — but never past the
// cluster's cap of 5 a minute (past that, the pack is the lever)
test('the pull-up ladder never climbs past its cap of 5 a minute', async ({ page }) => {
  await openMonday(page, 6, EVERY_FIVE); // week 7, every minute at 5
  await expect(page.locator('#sp-list')).toContainText(/Strict Pull-Up\s*×5/);
  await expect(page.locator('#sp-list')).not.toContainText(/Strict Pull-Up\s*×6/);
});

// NO SLIDERS (his kit): the hamstring curl is a cable curl — Wednesday 8/leg
// in the superset, reps-first like the other small lifts
test('Wednesday\'s cable leg curl earns reps first', async ({ page }) => {
  const ctx = await supersetContext(page, {
    sessionId: 'd40-b1',
    exName: 'Cable Leg Curl',
    // 45-min round: Wednesday's curl is 10/leg — every set hit last time
    logs: Array.from({ length: 3 }, () => ({ weight: 20, reps: 10, done: true })),
    checks: [{ date: today(), back: 'good' }],
  });
  await expect(ctx).toContainText('LAST 20×10');
  await expect(ctx).toContainText(/TARGET 20\s*(kg|lbs) × 11/);
  await expect(page.locator('#rp-meta')).toContainText('10/leg');
});

// SPRINT ROUND: Saturday's speed work, never scored. 2026-12-02 (his call):
// suicides replace the sprints — three build rounds on 90 s (jog + drills,
// an easy one, one at the day's effort), then one every 75 s, effort ~70% in
// weeks 1–4. A stiff morning drops them.
test('Saturday runs its suicides after the core primer, and amber drops them', async ({ page }) => {
  await openToday(page, SAT);
  const list = page.locator('#sp-list');
  // unanswered: no suicides yet (QA round ★2)
  await expect(list).not.toContainText('SUICIDES —');
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await expect(list).toContainText('SUICIDES —');
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  // past the GET SET step to the first build round
  for (let i = 0; i < 80; i++) {
    const head = (await page.locator('#rp-session-name').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (/^SUICIDES/.test(head) && /WARM-UP 1 OF/.test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(40);
  }
  await expect(page.locator('#rp-session-name')).toContainText('SUICIDES');
  await expect(page.locator('#rp-exname')).toHaveText('Suicides');
  // three build rounds come first on 90 s, unlogged
  await expect(page.locator('#rp-meta')).toContainText('WARM-UP 1 OF 3');
  await expect(page.locator('#rp-cue')).toContainText('Jog');
  await expect(page.locator('#rp-time')).toHaveText('1:30');
  await page.locator('#rp-skip').click();
  await expect(page.locator('#rp-meta')).toContainText('WARM-UP 2 OF 3');
  await expect(page.locator('#rp-cue')).toContainText('60%');
  await page.locator('#rp-skip').click();
  await expect(page.locator('#rp-meta')).toContainText('WARM-UP 3 OF 3');
  await page.locator('#rp-skip').click();
  await expect(page.locator('#rp-meta')).toContainText('MIN 4 OF 8');
  // the foot touch is the rule, and the week's effort is named
  await expect(page.locator('#rp-cue')).toContainText('FOOT');
  await expect(page.locator('#rp-cue')).toContainText('Effort ~70%');
  // nothing to weigh on a run
  await expect(page.locator('#rp-lift .rp-weight-row')).toBeHidden();
  // no score prompt at the end of it — the next step is the carries (they
  // come before the back extensions since 2026-12-02: every carry starts
  // with a pickup, and a pickup wants fresh extensors)
  for (let i = 0; i < 8; i++) {
    if ((await page.locator('#rp-exname').textContent()) !== 'Suicides') break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(40);
  }
  await expect(page.locator('#rp-exname')).toHaveText('Farmer Carry');
  await expect(page.locator('#bm-score')).not.toHaveClass(/open/);
});

// RAIN (2026-12-02, his ask): the suicides swap to high knees or shadow
// boxing in the garage — for THAT DAY only. The swap lives in a day-stamped
// map, never the persistent one, and the sheet says so.
test('a rain swap on the suicides lasts the day only', async ({ page }) => {
  await openToday(page, SAT);
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await page.locator('#sp-start').click();
  for (let i = 0; i < 80; i++) {
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if ((await page.locator('#rp-exname').textContent()) === 'Suicides' && /MIN 4 OF 8/.test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(40);
  }
  await expect(page.locator('#rp-meta')).toContainText('MIN 4 OF 8');
  await page.locator('#rp-swap').click();
  await expect(page.locator('#rp-swap-sheet')).toHaveClass(/open/);
  await expect(page.locator('#rp-swap-list')).toContainText('High Knees');
  await expect(page.locator('#rp-swap-list')).toContainText('Shadow Boxing');
  await expect(page.locator('#rp-swap-list .rps-note')).toContainText('Today only');
  await page.locator('#rp-swap-list [data-ex="high-knees"]').click();
  await expect(page.locator('#rp-exname')).toHaveText('High Knees');
  const stored = await page.evaluate(() => ({
    day: JSON.parse(localStorage.getItem('kilos-ex-swaps-day') || 'null'),
    kept: JSON.parse(localStorage.getItem('kilos-ex-swaps') || '{}'),
  }));
  expect(stored.day).toEqual({ day: localDay(SAT), map: { suicide: 'high-knees' } });
  expect(stored.kept.suicide).toBeUndefined();
});

test('a stiff Saturday has no suicides', async ({ page }) => {
  await openToday(page, SAT);
  await page.locator('#sp-backcheck [data-back="stiff"]').click();
  await expect(page.locator('#sp-list')).not.toContainText(/Suicides/);
});

// THE EMOM DAY: from week 2 one lift day a week runs its supersets as an
// EMOM (Mon → Wed → Fri). Same exercises, same sets — and (QA round) its
// minutes are real working sets: REPS DONE row, confirmed reps and the heavy
// flag logged, never "eased". 2026-12-02: Monday's pieces run on clocks
// already, so the EMOM day reshapes Wednesday's and Friday's SETS — read on
// week 6 Wednesday, where it lands on the step-ups' heavy week.
// THE FOUR-WEEK LOOP (2026-12-02) retired the EMOM day: Wednesday serves a
// different piece each week of the month — Step-Up & Curl, Lunge & Curl, the
// Step-Up EMOM, the heavy week. Week 3 is the EMOM: the stations run on the
// clock (90 s a step-up minute, 1:45 for the curl), and a working minute
// still confirms its reps before they enter history.
test('week 3 Wednesday is the Step-Up EMOM — stations on the clock, reps confirmed', async ({ page }) => {
  // trained yesterday too, so no week-away easing colours the logged sets
  const m = thisMondayLocal();
  await openProgram(page, {
    startWeeksAgo: 2,
    history: [
      { ...begun(new Date(m.getTime() - 14 * 864e5)) },
      { ...begun(m), date: new Date(Date.now() - 864e5).toISOString() },
    ],
  });
  await expect(page.locator('.blk-name')).toContainText('WK 3/12');
  await page.locator('[data-d40="d40-b1"]').click();
  await page.locator('#sp-backcheck [data-back="good"]').click();
  const list = page.locator('#sp-list');
  // wall clock: three rounds of 90 + 105 s = ~10 minutes
  await expect(list).toContainText('STEP-UP EMOM — EMOM 10 · 3 ROUNDS');
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  for (let i = 0; i < 80; i++) {
    const name = (await page.locator('#rp-exname').textContent()) || '';
    const head = (await page.locator('#rp-session-name').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (name === 'Box Step-Up' && /^STEP-UP EMOM/.test(head) && /MIN 1 OF 6/.test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(40);
  }
  await expect(page.locator('#rp-session-name')).toContainText('STEP-UP EMOM · EMOM 10');
  // a working minute: REPS DONE at the prescription, 8 a leg
  await expect(page.locator('#rp-anchor-reps')).toBeVisible();
  await expect(page.locator('#rp-ar-val')).toHaveText('8');
  await page.locator('#rp-ar-minus').click();
  await page.locator('#rp-skip').click(); // the minute logs itself on the way past
  const sets = await page.evaluate(() =>
    (JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}').liftSets || []).filter(
      (s) => s.exId === 'box-step-up',
    ),
  );
  expect(sets).toHaveLength(1);
  expect(sets[0].reps).toBe(7);
  expect(sets[0].heavy).toBeUndefined();
  expect(sets[0].eased).toBeUndefined();
});

test('week 2 Wednesday is Lunge & Curl, straight sets — no EMOM', async ({ page }) => {
  await openProgram(page, { startWeeksAgo: 1 });
  await page.locator('[data-d40="d40-b1"]').click();
  await expect(page.locator('#sp-list')).toContainText('LUNGE & CURL — SETS · 3 ROUNDS');
  await expect(page.locator('#sp-list')).not.toContainText('STEP-UP EMOM');
});

// ★6: the first tap disarms itself after three seconds
test('Back flared: one tap alone stops nothing and disarms after 3 s', async ({ page }) => {
  await openToday(page, WED);
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-skip').click();
  await page.locator('#rp-overview-btn').click();
  const flare = page.locator('#rpo-flare');
  await flare.click();
  await expect(flare).toHaveText('Tap again to stop — back flared');
  await expect(flare).toHaveText('Back flared — stop here', { timeout: 4500 });
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  const check = await page.evaluate(() => JSON.parse(localStorage.getItem('kilos-back-checks')));
  expect(check.find((c) => c.date === localDay(WED)).back).toBe('good');
});

// ── QA ROUND REGRESSIONS ────────────────────────────────────────────────────
// ★1 DOSES COMPOSE: a run built from two doses (a short day on a short night,
// a short day before the check is answered) must restore after a reload to
// the exact same queue — the old single-valued dose retired it as stale.
async function startDosed(page, when, { answer, shortSleep, early }) {
  await openToday(page, when);
  const check = page.locator('#sp-backcheck');
  if (answer) await check.locator(`[data-back="${answer}"]`).click();
  if (shortSleep) await page.locator('#sp-back-sleep').click();
  if (early) await page.locator('#sp-back-early').click();
  await page.locator('#sp-dose-short').click();
  await expect(page.locator('#sp-dose-short')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  for (let i = 0; i < 5; i++) {
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
}
const runState = (page) =>
  page.evaluate(() => ({
    st: JSON.parse(localStorage.getItem('kilos-rehab-state') || '{}'),
    hist: JSON.parse(localStorage.getItem('workoutHistory') || '[]'),
  }));
for (const [label, when, opts, dose, title] of [
  ['short + tired', WED, { answer: 'good', shortSleep: true }, 'short+tired', 'SHORT VERSION · SHORT-NIGHT VERSION'],
  ['short + unchecked', WED, {}, 'short+unchecked', 'SHORT VERSION · NOT CHECKED IN YET'],
  // 2026-12-02: Saturday carries the morning toggle now (Tuesday has none)
  ['short + unchecked + morning rule', SAT, { early: true }, 'short+unchecked', 'SHORT VERSION · NOT CHECKED IN YET'],
]) {
  test(`a ${label} run restores to the same queue after a reload`, async ({ page }) => {
    await startDosed(page, when, opts);
    const before = await runState(page);
    expect(before.st.dose).toBe(dose);
    if (opts.early) expect(before.st.noFolds).toBe(true);
    const meta = await page.locator('#rp-meta').textContent();
    const name = await page.locator('#rp-exname').textContent();
    // the overview title says what the run IS
    await page.locator('#rp-overview-btn').click();
    await expect(page.locator('#rpo-title')).toContainText(title);
    await page.locator('#rpo-close').click();

    await page.reload();
    await expect(page.locator('#rehab-player')).toHaveClass(/open/);
    await expect(page.locator('#rp-exname')).toHaveText(name || '');
    await expect(page.locator('#rp-meta')).toHaveText(meta || '');
    const after = await runState(page);
    expect(after.st.queueSig).toBe(before.st.queueSig);
    expect(after.st.dose).toBe(dose);
    expect(after.st.idx).toBe(before.st.idx);
    // nothing was retired as interrupted
    expect(after.hist.filter((h) => h.interrupted || h.salvaged)).toHaveLength(0);
    await page.locator('#rp-overview-btn').click();
    await expect(page.locator('#rpo-title')).toContainText(title);
  });
}

test('the overview title says FULL SESSION on a full Good day', async ({ page }) => {
  await openToday(page, WED);
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  await expect(page.locator('#rpo-title')).toContainText('· FULL SESSION');
});

// ★2: a RED morning previews what Start will run — the Daily Reset
test('a red morning previews the Daily Reset itself, not the day', async ({ page }) => {
  await openToday(page, WED);
  await page.locator('#sp-backcheck [data-back="worse"]').click();
  await expect(page.locator('#sp-title')).toHaveText('DAILY RESET');
  await expect(page.locator('#sp-list')).toContainText('Cat-Camel');
  await expect(page.locator('#sp-list')).not.toContainText('Front Squat');
  // GOOD puts the day back
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await expect(page.locator('#sp-title')).toHaveText('FULL BODY II');
});

// ★5: REPS DONE survives a refresh mid-minute
test('the REPS DONE value survives a refresh', async ({ page }) => {
  await openToday(page, WED);
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await page.locator('#sp-start').click();
  for (let i = 0; i < 60; i++) {
    const head = (await page.locator('#rp-session-name').textContent()) || '';
    const meta = (await page.locator('#rp-meta').textContent()) || '';
    if (/^THE ANCHOR/.test(head) && /SET 1 OF 3/.test(meta)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-meta')).toContainText('SET 1 OF 3');
  await page.locator('#rp-ar-minus').click();
  await page.locator('#rp-ar-minus').click();
  await expect(page.locator('#rp-ar-val')).toHaveText('3');
  await expect
    .poll(async () => (await runState(page)).st.arSaved?.reps)
    .toBe(3);
  await page.reload();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await expect(page.locator('#rp-meta')).toContainText('SET 1 OF 3');
  await expect(page.locator('#rp-ar-val')).toHaveText('3');
});
