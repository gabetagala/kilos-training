import { describe, expect, it } from 'vitest';
import {
  applyPhase,
  BLOCK_WEEKS,
  isEmomDay,
  blockState,
  currentWeek,
  DELOAD_CHECKPOINTS,
  isDeloadCheckpoint,
  isTestWeek,
  mondayOf,
  phaseOf,
  phaseSwaps,
  applyAmber,
  applyFormats,
  applyPieceFormat,
  applyShort,
  applyTired,
  descendingReps,
  formatsFor,
  heavyReps,
  pieceFormatFor,
  OPEN_PACE_BANNED,
  TEST_WEEKS,
  testsForWeek,
  weekStart,
} from '../../src/workout/block.js';
import {
  BENCHMARK_SESSIONS,
  DENSITY40_SESSIONS,
  getProgramSession,
  PROGRAM_EXERCISES,
} from '../../src/workout/program.js';
import {
  buildStepQueue,
  estimateSessionSecs,
  getRehabSession,
  sessionBlocks,
  sessionOverview,
} from '../../src/workout/rehab.js';

const MON = '2026-08-10T00:00:00.000Z'; // a Monday

describe('block weeks', () => {
  it('counts weeks from the block start, Monday-anchored', () => {
    expect(currentWeek(MON, new Date('2026-08-10T09:00:00'))).toBe(1);
    expect(currentWeek(MON, new Date('2026-08-16T23:00:00'))).toBe(1); // Sunday
    expect(currentWeek(MON, new Date('2026-08-17T06:00:00'))).toBe(2);
    expect(currentWeek(MON, new Date('2026-10-26T06:00:00'))).toBe(12);
  });

  it('handles a mid-week start by snapping to that week Monday', () => {
    // starting on a Wednesday still makes that whole week week 1
    expect(currentWeek('2026-08-12T00:00:00.000Z', new Date('2026-08-10T08:00:00'))).toBe(1);
    expect(currentWeek('2026-08-12T00:00:00.000Z', new Date('2026-08-17T08:00:00'))).toBe(2);
  });

  it('returns null before the block starts and keeps counting after it ends', () => {
    expect(currentWeek(null)).toBeNull();
    expect(currentWeek(MON, new Date('2026-08-01'))).toBeNull();
    // past 12 it must NOT wrap — a long block shouldn't silently reset progress
    expect(currentWeek(MON, new Date('2026-11-09'))).toBe(14);
  });

  it('mondayOf and weekStart agree', () => {
    expect(mondayOf(new Date('2026-08-15')).getDay()).toBe(1);
    expect(weekStart(MON, 1).toDateString()).toBe(mondayOf(new Date(MON)).toDateString());
    expect(weekStart(MON, 5).getDay()).toBe(1);
  });
});

describe('phases', () => {
  it('splits 12 weeks into three 4-week phases', () => {
    expect([1, 2, 3, 4].map(phaseOf)).toEqual([1, 1, 1, 1]);
    expect([5, 6, 7, 8].map(phaseOf)).toEqual([2, 2, 2, 2]);
    expect([9, 10, 11, 12].map(phaseOf)).toEqual([3, 3, 3, 3]);
  });

  it('phase 1 changes nothing — it is the program as written', () => {
    expect(phaseSwaps(1)).toEqual({});
    for (const s of DENSITY40_SESSIONS) expect(applyPhase(s, 1)).toBe(s);
  });

  // Rotation is only safe because it never touches what's being measured.
  it('never rotates the three anchors', () => {
    // the FIXED anchors since 2026-10-10 (main.js ANCHOR_IDS)
    const ANCHORS = ['pull-up-bw', 'front-squat', 'incline-db-press'];
    for (const p of [1, 2, 3]) {
      for (const from of Object.keys(phaseSwaps(p))) {
        expect(ANCHORS, `phase ${p} swaps ${from}`).not.toContain(from);
      }
    }
  });

  it('only ever swaps to an alternate the slot actually sanctioned', () => {
    // a phase must not be able to smuggle in an exercise the program didn't
    // allow for that slot — the swap layer enforces it, this proves the maps
    // are consistent with it
    for (const p of [2, 3]) {
      for (const [from, to] of Object.entries(phaseSwaps(p))) {
        expect(PROGRAM_EXERCISES[to], `${to} is not a known exercise`).toBeTruthy();
        const usedSomewhere = DENSITY40_SESSIONS.some((s) =>
          JSON.stringify(s).includes(`"${from}"`),
        );
        expect(usedSomewhere, `${from} isn't in any session`).toBe(true);
      }
    }
  });

  // The step is a fifth ANCHOR set (2026-08-10) — see block.js for why it moved
  // off the quartets. The anchor rotates, so the assertion has to hold for
  // every variant, not just the one week 1 happens to serve.
  // The anchor is its own named piece on a 3-minute clock now, so its sets are
  // its rounds — and reading them by piece name keeps a quartet that happens to
  // serve the same movement out of the count.
  // Round 3: the pair (laterals in the anchor's rest) rides the same piece
  // and counts as its own set — it is not an anchor set, so it is read apart.
  const anchorQueue = (id, phase, variant) =>
    buildStepQueue(applyPhase(getProgramSession(id), phase), {}, variant).filter(
      (s) => s.piece === 'The Anchor' && s.countsAsSet,
    );
  const anchorSets = (id, phase, variant) =>
    anchorQueue(id, phase, variant).filter((s) => !s.pair).length;
  const pairSets = (id, phase, variant) =>
    anchorQueue(id, phase, variant).filter((s) => s.pair).length;

  // The anchor ROUND steps are retired (2026-08-11, EMOM40): a fifth round
  // costs minutes the 40-cap doesn't have. Phases must leave the anchors
  // alone — progression there is load and reps, not clock length.
  // Round 2 (2026-10-10): Friday's incline press runs 1 build + 3 working
  // sets — its own count, but still one a phase never moves.
  // Round 3: Monday and Friday carry a lateral-raise PAIR on every working
  // round — one pair per working set, none on Wednesday's squat.
  // 2026-11-10 (the three-set cap): every anchor runs 3 working sets except
  // Monday's pull-ups at 4 (no build round) — the lats' one "if we really
  // need it".
  it('phases leave the anchor round-counts alone, in every variant', () => {
    // Monday's anchor is an EMOM 8 of pull-up clusters (2026-11-16), its
    // laterals on the even minutes — four of them, as before
    const SETS = { 'd40-a1': 8, 'd40-b1': 3, 'd40-c1': 3 };
    const PAIRS = { 'd40-a1': 4, 'd40-b1': 0, 'd40-c1': 3 };
    for (const [id, n] of Object.entries(SETS)) {
      for (const v of [0, 1, 2, 3]) {
        for (const ph of [1, 2, 3]) {
          expect(anchorSets(id, ph, v), `${id} p${ph} v${v}`).toBe(n);
          expect(pairSets(id, ph, v), `${id} pair p${ph} v${v}`).toBe(PAIRS[id]);
        }
      }
    }
  });

  // Friday's strict pull-ups used to step by PHASE (4 → 5 → 6, `phaseReps`).
  // Round 2 (2026-10-10) moved them onto the WEEKLY ladder (`weekReps`,
  // 4,4,5,5,6,6,7,7,7,7,8,8) — a rep under Monday's — so a phase no longer
  // touches any session. The fixed count still can't decay into warm-up grade:
  // the week steps it instead, with the set count unchanged.
  // Round 5: the one lift-day phase step was Friday's JUMPS — skater bounds
  // 3 → 4 a side from phase 2, broad jumps 3 → 4 in phase 3 — same rounds,
  // same sets. 2026-10-20 (his call; review: heavier doubles late):
  // Wednesday's jumps became the DB POWER lifts, the hang power clean and
  // push press, pinned triples to heavier pinned doubles in phase 3. Friday
  // kept its jumps (2026-11-03). Monday is untouched by any phase.
  // 2026-12-02: Wednesday's power block left with the 30-minute day (it was
  // the fifth block), so Friday's jumps are the only phased power work — two
  // rounds now. Monday and Wednesday are untouched by any phase (Tuesday's
  // Pallof and Saturday's extensions step by phase: own tests); Thursday's
  // closing core holds step too (the review, same day) and nothing else.
  it('phases step only the power work: Friday more jumps; Mon and Wed untouched', () => {
    for (const id of ['d40-a1', 'd40-b1']) {
      const s = getProgramSession(id);
      for (const p of [1, 2, 3]) expect(applyPhase(s, p), `${id} p${p}`).toBe(s);
    }
    const thu = getProgramSession('d40-thu');
    expect(applyPhase(thu, 1)).toBe(thu);
    for (const [p, secs] of [[2, 40], [3, 45]]) {
      const before = thu.blocks;
      const after = applyPhase(thu, p).blocks;
      const changed = after.filter(
        (b, i) => JSON.stringify(b) !== JSON.stringify(before[i]),
      );
      // only the closing core holds step: the side plank by clock, the
      // hollow hold and bird dog by position (their phase notes)
      expect(changed.map((b) => b.ex), `thu p${p}`).toEqual([
        'hollow-hold',
        'side-plank',
        'bird-dog',
      ]);
      expect(changed[1].holdSecs, `thu p${p}`).toBe(secs);
      expect(changed[0].holdSecs, `thu p${p}`).toBe(30);
    }
    // no power block left anywhere else
    for (const s of DENSITY40_SESSIONS) {
      expect(s.blocks.some((b) => b.name === 'Power'), s.id).toBe(false);
    }
    // Friday: the jumps
    const fri = getProgramSession('d40-c1');
    expect(applyPhase(fri, 1)).toBe(fri);
    const jumps = (p) => applyPhase(fri, p).blocks.find((b) => b.name === 'Jumps');
    expect(jumps(2).members.map((m) => m.reps)).toEqual(['3', '4/side']);
    expect(jumps(3).members.map((m) => m.reps)).toEqual(['4', '4/side']);
    // same rounds and sets, still pinned (never descended or maxed)
    for (const p of [2, 3]) {
      expect(jumps(p).rounds).toBe(2);
      expect(jumps(p).members.every((m) => m.fixedReps)).toBe(true);
      const q = buildStepQueue(applyPhase(fri, p)).filter((st) => st.piece === 'Jumps');
      expect(q, `p${p}`).toHaveLength(4);
    }
    // the broad jump says to ease into it
    expect(fri.blocks.find((b) => b.name === 'Jumps').members[0].note).toMatch(
      /Weeks 1–2 at about 80%/,
    );
  });

  // PHASE FIRST, DOSE SECOND (round 5): the player re-applies the phase to a
  // session the preview already dosed — that must never undo the dose
  it('applyPhase is a no-op on an already-dosed session', () => {
    const daily = getRehabSession('daily');
    const fri = getProgramSession('d40-c1');
    for (const dosed of [
      applyShort(daily),
      applyAmber(daily),
      applyTired(daily),
      applyShort(fri),
      applyTired(fri),
    ]) {
      for (const p of [2, 3]) expect(applyPhase(dosed, p), `${dosed.dose} p${p}`).toBe(dosed);
    }
    // the right order still phases first, then doses (Saturday's extension:
    // 15 in phase 3)
    const right = applyShort(applyPhase(daily, 3));
    const satExt = buildStepQueue(right, {}, 2).find(
      (st) => st.exId === 'back-extension' && st.kind === 'work',
    );
    expect(satExt.reps).toBe('15');
  });

  // 2026-12-02: the pull-ups left Friday for Thursday's anchor, same climb
  it('steps the Thursday pull-ups by week (4,4,5,5,6,6,7,7,7,7,8,8), sets unchanged', () => {
    const pulls = (w) =>
      buildStepQueue(applyFormats(applyPhase(getProgramSession('d40-thu'), phaseOf(w)), w)).filter(
        (s) => s.exId === 'pull-up-bw' && !s.pair && s.countsAsSet,
      );
    const reps = Array.from({ length: 12 }, (_, i) => pulls(i + 1)[0].reps);
    expect(reps).toEqual(['4', '4', '5', '5', '6', '6', '7', '7', '7', '7', '8', '8']);
    for (let w = 1; w <= 12; w++) {
      const p = pulls(w);
      expect(p, `wk${w}`).toHaveLength(3);
      expect(new Set(p.map((x) => x.reps)).size, `wk${w}`).toBe(1);
    }
  });

  it('the phaseReps mechanism still steps a member that declares it', () => {
    const s = {
      id: 'x',
      blocks: [
        {
          mode: 'circuit',
          rounds: 3,
          members: [
            { ex: 'pull-up-bw', reps: '4', phaseReps: { 2: '5', 3: '6' } },
            { ex: 'push-up', reps: '10' },
          ],
        },
      ],
    };
    expect(applyPhase(s, 1)).toBe(s);
    expect(applyPhase(s, 2).blocks[0].members[0].reps).toBe('5');
    expect(applyPhase(s, 3).blocks[0].members[0].reps).toBe('6');
    // idempotent, and the other member is left alone
    expect(applyPhase(applyPhase(s, 3), 3).blocks[0].members[0].reps).toBe('6');
    expect(applyPhase(s, 3).blocks[0].members[1].reps).toBe('10');
    expect(applyPhase(s, 3).blocks[0].rounds).toBe(3);
  });

  // ROUND 4: Back & Hips stops being identical in weeks 1 and 12 — the back
  // extension steps by PHASE. 2026-10-21 (his call, "just tell me how
  // many"): a number at your pace, Saturday 12 → 14 → 15. (Thursday's
  // 10 → 12 → 12 left with Thursday on 2026-11-10 — a rest day now.) 2026-10-20: the core holds
  // step by position (Tuesday's side plank also by the clock; the hollow
  // hold and bird dog sit at their 30 s cap from week 1 since 2026-10-21),
  // the leg raises 10 → 12 (and stop there). The hip IR is two 45 s holds a
  // side every phase. Absolute targets.
  it('steps the back extension by phase: Sat reps 12/14/15, none on Tuesday', () => {
    const daily = getRehabSession('daily');
    expect(applyPhase(daily, 1)).toBe(daily);
    const ext = (s, v) =>
      buildStepQueue(s, {}, v).filter((st) => st.exId === 'back-extension' && st.kind === 'work');
    for (const [ph, satReps] of [
      [1, '12'],
      [2, '14'],
      [3, '15'],
    ]) {
      const s = applyPhase(daily, ph);
      expect(applyPhase(s, ph).blocks, `p${ph}`).toEqual(s.blocks);
      for (let w = 0; w < 4; w++) {
        // never the morning after Monday's RDL — so never Tuesday
        expect(ext(s, w * 4), `p${ph} tue`).toEqual([]);
        const sat = ext(s, w * 4 + 2);
        expect(sat.map((st) => st.reps), `p${ph} sat`).toEqual([satReps, satReps, satReps]);
        // a number and a Done: no clock, no tempo, nothing to weigh
        for (const st of sat) {
          expect(st, `p${ph} w${w}`).toMatchObject({ manual: true, secs: null, logWeight: false });
          expect(st.tempo, `p${ph} w${w}`).toBeUndefined();
        }
      }
      // the step never leaks its own spec into the served block
      expect(ext(s, 2).every((st) => st.countsAsSet)).toBe(true);
      // the core holds: Tuesday's full version steps its seconds (hollow /
      // side plank / bird dog); Saturday's primer keeps its own — straight
      // holds, no rep-holds, on any day
      for (const v of [0, 2]) {
        expect(sessionBlocks(s, v).some((b) => b.mode === 'reps'), `p${ph} v${v}`).toBe(false);
      }
      const holdSecs = (v) =>
        sessionBlocks(s, v)
          .filter((b) => ['hollow-hold', 'side-plank', 'bird-dog'].includes(b.ex))
          .map((b) => b.holdSecs);
      expect(holdSecs(0), `p${ph} tue`).toEqual({ 1: [30, 30, 30], 2: [30, 40, 30], 3: [30, 45, 30] }[ph]);
      expect(holdSecs(2), `p${ph} sat`).toEqual([15, 20, 15]);
      // the leg raises (Tue + Sat) step by reps, 10 → 12, never past 12
      const repsOf = (v, ex) => sessionBlocks(s, v).find((b) => b.ex === ex)?.reps;
      for (const v of [0, 2]) {
        expect(repsOf(v, 'lying-leg-raise'), `p${ph} v${v}`).toBe({ 1: '10', 2: '12', 3: '12' }[ph]);
      }
      // the hip IR (every day): two 45 s holds a side, the same every phase
      for (const v of [0, 2]) {
        const hir = buildStepQueue(s, {}, v).filter(
          (st) => st.exId === 'hip-internal-rotation' && st.kind === 'work',
        );
        expect(hir.map((st) => [st.side, st.secs]), `p${ph} v${v}`).toEqual([
          ['LEFT', 45],
          ['LEFT', 45],
          ['RIGHT', 45],
          ['RIGHT', 45],
        ]);
      }
    }
  });

  it('applyPhase is safe on every session and benchmark', () => {
    for (const s of [...DENSITY40_SESSIONS, ...BENCHMARK_SESSIONS]) {
      for (const p of [1, 2, 3]) {
        const out = applyPhase(s, p);
        expect(out.blocks.length, `${s.id} p${p}`).toBe(s.blocks.length);
        expect(() => buildStepQueue(out)).not.toThrow();
      }
    }
  });
});

describe('tests and deload checkpoints', () => {
  it('schedules the hard tests far enough apart to beat their own noise', () => {
    // Fight Gone Bad's SEM is 6% — the only published noise floor for a metcon.
    // The maximal tests need 6+ weeks between them; the submaximal one is
    // clean enough to run monthly.
    expect(testsForWeek(1)).toContain('bm-three');
    expect(testsForWeek(6)).toContain('bm-three');
    expect(testsForWeek(12)).toContain('bm-three');
    const three = Object.entries(TEST_WEEKS)
      .filter(([, ids]) => ids.includes('bm-three'))
      .map(([w]) => Number(w));
    // The DIAGNOSTIC comparison is week 1 vs week 12 — eleven weeks, far
    // beyond any plausible noise floor. The week-6 retest sits 5 weeks in,
    // which is deliberately a MOTIVATIONAL read, not a diagnostic one: at a
    // metcon's ~5-10% measurement error, five weeks of trained progress may
    // not clear it. That's why the app gates the delta on the noise band
    // rather than reporting every change as progress.
    expect(three.at(-1) - three[0]).toBeGreaterThanOrEqual(11);
    for (let i = 1; i < three.length; i++) {
      expect(three[i] - three[i - 1]).toBeGreaterThanOrEqual(5);
    }
    // the cheap one runs every 4 weeks
    expect(
      Object.entries(TEST_WEEKS)
        .filter(([, ids]) => ids.includes('bm-control'))
        .map(([w]) => Number(w)),
    ).toEqual([1, 4, 8, 12]);
  });

  it('every scheduled test id is a real benchmark', () => {
    const ids = new Set(BENCHMARK_SESSIONS.map((b) => b.id));
    for (const list of Object.values(TEST_WEEKS)) {
      for (const id of list) expect(ids.has(id), id).toBe(true);
    }
  });

  it('puts a checkpoint at each phase boundary, and it is only a question', () => {
    expect(DELOAD_CHECKPOINTS).toEqual([4, 8]);
    expect(isDeloadCheckpoint(4)).toBe(true);
    expect(isDeloadCheckpoint(8)).toBe(true);
    expect(isDeloadCheckpoint(5)).toBe(false);
    // deliberately NOT week 12 — the block ends with a test, not a taper
    expect(isDeloadCheckpoint(12)).toBe(false);
  });

  it('flags test weeks', () => {
    expect([1, 4, 6, 8, 12].every(isTestWeek)).toBe(true);
    expect([2, 3, 5, 7, 9, 10, 11].some(isTestWeek)).toBe(false);
  });
});

describe('blockState', () => {
  it('resolves everything the app needs from one date', () => {
    const s = blockState(MON, new Date('2026-09-09')); // week 5
    expect(s.week).toBe(5);
    expect(s.phase).toBe(2);
    expect(s.phaseName).toBe('PRESS');
    // PHASE_SWAPS retired 2026-08-10 — weekly rotation superseded it, so a
    // phase carries no swaps of its own; the channel is the athlete's now
    expect(s.swaps).toEqual({});
    expect(s.tests).toEqual([]);
    expect(s.deloadCheckpoint).toBe(false);
    expect(s.complete).toBe(false);
  });

  it('still runs the program when no block has started', () => {
    // a block is an overlay on the week, never a gate on training
    const s = blockState(null);
    expect(s.week).toBeNull();
    expect(s.phase).toBe(1);
    expect(s.swaps).toEqual({});
    expect(s.tests).toEqual([]);
  });

  it('marks the block complete past week 12 without breaking', () => {
    const s = blockState(MON, new Date('2026-11-09'));
    expect(s.complete).toBe(true);
    expect(s.weekInBlock).toBe(BLOCK_WEEKS); // clamped for display
    expect(s.phase).toBe(3);
  });
});

// ── Format rotation ─────────────────────────────────────────────────────────
// The one kind of week-to-week variety that is free: same movements, same
// sets, different delivery. These guard the two properties that make it free
// — the set count never moves, and a self-paced clock never reaches a
// movement that degrades dangerously without one.
// THE EFFORT TARGET (2026-10-10, coach QA): every working superset set says
// how hard to go, right under the movement name — 1–2 reps left, HEAVY on a
// heavy week, MAX SET on the last round of a rep-out. Warm-ups say nothing.
describe('the effort target on every set', () => {
  const metas = (id, week, ex) =>
    buildStepQueue(applyFormats(getProgramSession(id), week), {}, week - 1)
      .filter((s) => s.exId === ex && s.kind === 'work')
      .map((s) => s.meta);
  // 2026-12-02: Monday's pieces run on clocks now (the Hinge E2:30, Wings an
  // EMOM), so the superset targets are read where SETS still rotate —
  // Wednesday's Step-Up & Curl and Friday's Legs & Push-Ups, 3 rounds each.
  it('plain weeks ask for 1–2 reps left, every round', () => {
    const m = metas('d40-b1', 1, 'box-step-up');
    expect(m).toHaveLength(3);
    for (const x of m) expect(x).toMatch(/^1–2 LEFT · ROUND/);
  });
  it('a heavy week says HEAVY too', () => {
    // Wednesday's Step-Up & Curl goes heavy in week 2 — read on the step-up
    // (Friday's lunge lost its heavy week in the review, 2026-12-02)
    const m = metas('d40-b1', 2, 'box-step-up');
    expect(m).toHaveLength(3);
    for (const x of m) expect(x).toMatch(/^HEAVY · 1–2 LEFT · ROUND/);
  });
  it('the last round of a rep-out week says MAX SET, the rest 1–2 LEFT', () => {
    // Friday's rep-out week (wk 2 — SETS ↔ LAST SET MAX since the review):
    // the lunge is banned from it (front-rack load), so the push-up maxes
    const m = metas('d40-c1', 2, 'elevated-pushup');
    for (const x of metas('d40-c1', 2, 'db-front-rack-lunge')) {
      expect(x).not.toMatch(/MAX SET/);
    }
    expect(m.at(-1)).toMatch(/^MAX SET · ROUND 3 OF 3/);
    for (const x of m.slice(0, -1)) expect(x).toMatch(/^1–2 LEFT/);
  });
  it('the anchor pair says PAIR, never an effort target of its own', () => {
    for (const w of [1, 2, 3]) {
      const m = metas('d40-a1', w, 'db-lateral-raise');
      expect(m, `wk${w}`).toHaveLength(4);
      // the even minutes of the pull-up EMOM (2026-11-16)
      m.forEach((x, i) => expect(x, `wk${w}`).toBe(`PAIR · ROUND ${2 * (i + 1)} OF 8`));
    }
  });
  // round 4: HEAVY leads only on a member the week made heavier — the pinned
  // RDL and the bodyweight push-up never say HEAVY
  // 2026-12-02: the RDL runs alone on an E2:30 clock — its own "2–3 LEFT"
  // still leads every minute, in every week, and never turns HEAVY
  it('HEAVY rides only the members a heavy week actually changed', () => {
    for (let w = 1; w <= 12; w++) {
      const q = buildStepQueue(applyFormats(getProgramSession('d40-a1'), w), {}, w - 1);
      const rdl = q.filter((s) => s.exId === 'rdl' && s.kind === 'work' && s.countsAsSet);
      expect(rdl, `wk${w}`).toHaveLength(3);
      for (const s of rdl) {
        expect(s.meta, `wk${w}`).toMatch(/^2–3 LEFT · MIN/);
        expect(s.meta, `wk${w}`).not.toMatch(/HEAVY/);
      }
    }
    // Wednesday week 2: the step-up goes HEAVY; Friday never does now — its
    // lunge lost the heavy week (review), and the push-up is bodyweight
    const wq2 = buildStepQueue(applyFormats(getProgramSession('d40-b1'), 2), {}, 1);
    for (const s of wq2.filter((x) => x.exId === 'box-step-up' && x.kind === 'work' && x.countsAsSet)) {
      expect(s.meta).toMatch(/^HEAVY · 1–2 LEFT · ROUND/);
    }
    for (let w = 1; w <= 12; w++) {
      const fq = buildStepQueue(applyFormats(getProgramSession('d40-c1'), w), {}, w - 1);
      for (const s of fq.filter((x) => ['db-front-rack-lunge', 'elevated-pushup'].includes(x.exId) && x.kind === 'work')) {
        expect(`${s.meta} ${s.pieceFormat ?? ''}`, `fri wk${w}`).not.toMatch(/HEAVY/);
      }
    }
    // the cable leg curl: HEAVY exactly when the week made it heavy
    for (let w = 2; w <= 12; w++) {
      const wq = buildStepQueue(applyFormats(getProgramSession('d40-b1'), w), {}, (w - 1) % 4);
      for (const s of wq.filter((x) => x.exId === 'cable-leg-curl' && x.kind === 'work')) {
        // a superset set says it in its meta; an EMOM-day minute in the
        // piece's header (EMOM · HEAVY)
        const said = s.emom ? /HEAVY/.test(s.pieceFormat) : /HEAVY/.test(s.meta);
        expect(said, `wk${w}`).toBe(!!s.heavy);
      }
    }
  });
  it('warm-up moves carry no effort target', () => {
    const q = buildStepQueue(getProgramSession('d40-a1'));
    for (const s of q.filter((x) => x.warmup)) {
      expect(s.meta).not.toMatch(/LEFT|MAX SET|HEAVY/);
    }
  });
});

describe('format rotation', () => {
  // Every quartet lives inside a `{ rotate: [...] }` pool now, so a piece is
  // found by walking the pool. `variant` picks which week's shape to inspect.
  const pieceIn = (id, name, variant = 0) =>
    getProgramSession(id)
      .blocks.flatMap((b) => b.rotate || [b])
      .filter((b) => b?.name === name)[variant];

  // 2026-12-02: Monday's pieces run on clocks now; the SETS that rotate are
  // Friday's Legs & Push-Ups and Wednesday's Step-Up & Curl — one per day,
  // so no day can go heavy (or rep-out) on two supersets at once
  it('rotates a piece through its declared formats, week by week', () => {
    // Legs & Push-Ups (Fri): SETS ↔ LAST SET MAX — no heavy week since the
    // review (2026-12-02: slow heavy lowering the day before Saturday's turns
    // and extensions). Hypertrophy work is never rushed, so it never goes FOR
    // TIME (2026-10-10, coach QA). The exercises never change (his rule).
    const legs = pieceIn('d40-c1', 'Legs & Push-Ups');
    const all = ['sets', 'sets-repout'];
    expect(legs.formats).toEqual(all);
    expect(formatsFor(legs)).toEqual(all);
    expect([1, 2, 3, 4].map((w) => pieceFormatFor(legs, w))).toEqual([
      ...all,
      ...all,
    ]);
    // Wednesday's Step-Up & Curl: no rep-out week (2026-12-02 — a max set on
    // a loaded leg, twenty minutes in, was the end-of-day grind), and its
    // `formatOffset` still staggers it — week 1 is plain
    const step = pieceIn('d40-b1', 'Step-Up & Curl');
    expect(formatsFor(step)).toEqual(['sets', 'sets-heavy']);
    expect([1, 2, 3, 4].map((w) => pieceFormatFor(step, w))).toEqual([
      'sets',
      'sets-heavy',
      'sets',
      'sets-heavy',
    ]);
    // one rotating superset per day — nothing to stagger within a day
    for (const sess of DENSITY40_SESSIONS) {
      const rotating = sess.blocks
        .flatMap((x) => x.rotate || [x])
        .filter((x) => x?.formats?.length);
      expect(rotating.length, sess.id).toBeLessThanOrEqual(1);
    }
  });

  // WEEK 1 IS PLAIN (2026-10-10, physio QA): nothing is met for the first
  // time in a HEAVY or LAST-SET-MAX week — first exposure is technique load.
  it('week 1 serves plain SETS on every format-rotating piece, whatever the offset', () => {
    let pieces = 0;
    for (const s of DENSITY40_SESSIONS) {
      for (const b of s.blocks.flatMap((x) => x.rotate || [x])) {
        if (!b?.formats?.length) continue;
        pieces += 1;
        expect(pieceFormatFor(b, 1), `${s.id}/${b.name}`).toBe('sets');
        // the session the player builds in week 1 carries no format label,
        // no heavy rewrite and no rep-out note
        const shaped = applyFormats(s, 1)
          .blocks.flatMap((x) => x.rotate || [x])
          .find((x) => x?.name === b.name);
        expect(shaped.formatLabel, `${s.id}/${b.name}`).toBe('SETS');
        for (const m of shaped.members) {
          expect(m.heavy, `${s.id}/${b.name}/${m.ex}`).toBeUndefined();
          expect(m.lastRoundNote, `${s.id}/${b.name}/${m.ex}`).toBeUndefined();
        }
      }
    }
    // Step-Up & Curl and Legs & Push-Ups (2026-12-02)
    expect(pieces).toBe(2);
  });

  // 2026-12-02: read on Friday's Legs & Push-Ups — the lunge is loadable,
  // the push-up is bodyweight
  it('a heavy week keeps every set and only lightens loadable reps', () => {
    const lp = pieceIn('d40-c1', 'Legs & Push-Ups');
    const heavy = applyPieceFormat(lp, 'sets-heavy');
    expect(heavy.rounds).toBe(lp.rounds);
    expect(heavy.members.map((m) => m.ex)).toEqual(lp.members.map((m) => m.ex));
    for (const [i, m] of heavy.members.entries()) {
      const was = lp.members[i];
      if (m.heavy) {
        expect(Number.parseInt(m.reps, 10)).toBeLessThan(
          Number.parseInt(was.reps, 10),
        );
      } else {
        expect(m.reps).toBe(was.reps); // bands, bodyweight
      }
    }
    expect(heavy.members.find((m) => m.ex === 'elevated-pushup').heavy).toBeUndefined();
    // 8/leg × 0.7 — the per-leg suffix survives
    expect(heavy.members.find((m) => m.ex === 'db-front-rack-lunge').reps).toBe('6/leg');
    // the power work is driven, never a slow-lowered heavy set — Friday's
    // bodyweight jumps are pinned, so a heavy week never cuts them
    const jumps = getProgramSession('d40-c1').blocks.find((b) => b.name === 'Jumps');
    expect(jumps.members.every((m) => m.fixedReps)).toBe(true);
    const hp = applyPieceFormat(jumps, 'emom-heavy');
    for (const m of hp.members) {
      expect(m.heavy, m.ex).toBeUndefined();
      expect(m.reps, m.ex).toBe(jumps.members.find((x) => x.ex === m.ex).reps);
    }
    // …and even unpinned, the explosive lifts are excluded from a heavy
    // week by name (the hang power clean joined the list)
    for (const ex of ['db-hang-clean', 'db-hang-snatch', 'db-push-press']) {
      const piece = { mode: 'emom', isPiece: true, rounds: 3, members: [{ ex, reps: '5' }] };
      const m = applyPieceFormat(piece, 'emom-heavy').members[0];
      expect(m.heavy, ex).toBeUndefined();
      expect(m.reps, ex).toBe('5');
    }
    // the hamstring curl is on the cable (no sliders): Wednesday's is
    // loadable and goes heavy (10/leg → 7/leg), and so do the weighted
    // step-ups that replaced the split squats (2026-12-02)
    const wed = applyPieceFormat(pieceIn('d40-b1', 'Step-Up & Curl'), 'sets-heavy');
    expect(wed.members.find((m) => m.ex === 'cable-leg-curl')).toMatchObject({
      reps: '7/leg',
      heavy: true,
    });
    expect(wed.members.find((m) => m.ex === 'box-step-up')).toMatchObject({
      reps: '6/leg',
      heavy: true,
    });
    // the slider curl and the calf raise (2026-12-02) are served nowhere
    expect(JSON.stringify(DENSITY40_SESSIONS)).not.toContain('slider-leg-curl');
    expect(JSON.stringify(DENSITY40_SESSIONS)).not.toContain('db-calf-raise');
    // the heavy note says what to do (round 4): fewer reps, heavier only
    // when the app says TARGET, slow on the way down
    expect(heavy.members.find((m) => m.ex === 'db-front-rack-lunge').note).toBe(
      'Heavy week — fewer reps; go heavier when the app says TARGET. Slow on the way down.',
    );
    expect(heavyReps('6/side')).toBe('4/side');
    expect(heavyReps('3')).toBeNull();
  });

  // The safety gate. for-time removes the rest floor that makes EMOM the
  // default here, and fatigue is what turns a hinged row or a raced carry
  // into lumbar flexion — so those pieces can only ever run on forced rest.
  // 2026-12-02: retargeted to the new week — Friday's jumps (Wednesday's
  // power block left), Friday's lunges, Monday's lone hinge, Tuesday's dips
  it('filters self-paced formats off pieces that need forced rest', () => {
    // The gate holds even if a piece ever declared fortime: a banned
    // movement filters it back out.
    const jumps = getProgramSession('d40-c1').blocks.find((b) => b.name === 'Jumps');
    expect(formatsFor(jumps)).not.toContain('fortime');
    expect(
      formatsFor({ ...jumps, formats: ['emom', 'fortime'] }),
    ).not.toContain('fortime');
    const legs = pieceIn('d40-c1', 'Legs & Push-Ups'); // the front-rack lunge
    expect(
      formatsFor({ ...legs, formats: ['sets', 'fortime'] }),
    ).not.toContain('fortime');
    const hinge = pieceIn('d40-a1', 'Hinge'); // the RDL
    expect(
      formatsFor({ ...hinge, formats: ['sets', 'fortime'] }),
    ).not.toContain('fortime');
    // the front squat (Wednesday's anchor) — the one axial lift in the week
    const squat = getProgramSession('d40-b1')
      .blocks.flatMap((b) => b.rotate || [b])
      .find((b) => b?.anchor);
    expect(squat.members[0].ex).toBe('front-squat');
    expect(
      formatsFor({ ...squat, formats: ['sets', 'fortime'] }),
    ).not.toContain('fortime');
    // Tuesday's ring dips fail at the shoulder — banned too
    const dips = getProgramSession('d40-tue')
      .blocks.flatMap((b) => b.rotate || [b])
      .find((b) => b?.anchor);
    expect(dips.members[0].ex).toBe('ring-dip');
    expect(
      formatsFor({ ...dips, formats: ['sets', 'fortime'] }),
    ).not.toContain('fortime');
    // his call (2026-12-02): the thruster and the burpee, five a minute on a
    // forced-rest clock and never raced
    expect(OPEN_PACE_BANNED).toContain('db-thruster');
    expect(OPEN_PACE_BANNED).toContain('burpee');
    // 2026-10-10 (physio QA): a raced two-hand carry is still a raced pickup
    expect(OPEN_PACE_BANNED).toContain('farmer-carry');
    // round 4: the loaded DB split squat joins its rear-foot cousin
    expect(OPEN_PACE_BANNED).toContain('db-split-squat');
    expect(OPEN_PACE_BANNED).toContain('rfe-split-squat');
    // sprint round: a sprint lives only on a forced-rest clock
    expect(OPEN_PACE_BANNED).toContain('sprint');
    expect(
      formatsFor({ members: [{ ex: 'sprint', secs: 6 }], formats: ['emom', 'fortime'] }),
    ).toEqual(['emom']);
    expect(
      formatsFor({
        members: [{ ex: 'farmer-carry', secs: 40 }],
        formats: ['emom', 'fortime'],
      }),
    ).toEqual(['emom']);
    // and no lift-day piece declares FOR TIME at all any more
    for (const s of DENSITY40_SESSIONS) {
      for (const b of s.blocks.flatMap((x) => x.rotate || [x])) {
        expect(b?.formats || [], `${s.id}/${b?.name}`).not.toContain('fortime');
      }
    }
  });

  it('no self-paced piece ever contains a banned movement, in any week', () => {
    for (const s of DENSITY40_SESSIONS) {
      for (let w = 1; w <= 12; w++) {
        const shaped = applyFormats(applyPhase(s, phaseOf(w)), w);
        for (const b of shaped.blocks.flatMap((x) => x.rotate || [x])) {
          if (!['fortime', 'amrap'].includes(b?.mode)) continue;
          for (const m of b.members || []) {
            expect(OPEN_PACE_BANNED, `${s.id} wk${w} ${m.ex}`).not.toContain(m.ex);
          }
        }
      }
    }
  });

  // THE INVARIANT. If this breaks, format rotation stops being free and
  // starts silently rewriting the athlete's weekly dose.
  it('every format delivers the SAME number of sets per movement', () => {
    for (const s of DENSITY40_SESSIONS) {
      for (const b of s.blocks.flatMap((x) => x.rotate || [x])) {
        if (!b?.formats?.length) continue;
        const counts = formatsFor(b).map((f) => {
          const q = buildStepQueue({ ...s, blocks: [applyPieceFormat(b, f)] });
          const t = {};
          for (const st of q) {
            if (st.kind === 'work' && st.countsAsSet) t[st.exId] = (t[st.exId] || 0) + 1;
          }
          return JSON.stringify(t);
        });
        expect(new Set(counts).size, `${s.id}/${b.name} set counts differ by format`).toBe(1);
      }
    }
  });

  // Every slot prescribes ONE number now (2026-08-10), and the descent is
  // CENTERED on it: a straight fall from N delivered 19–30% fewer reps than
  // N-every-round, invisibly to any set-counting audit. Odd round-counts are
  // volume-exact; even ones land within two reps.
  it('a descending scheme is centered on the number, one rep per round', () => {
    expect(descendingReps('10', 5)).toEqual(['12', '11', '10', '9', '8']);
    expect(descendingReps('20', 3)).toEqual(['21', '20', '19']);
    // the per-side suffix survives, or the player would lose which side it is
    expect(descendingReps('10/side', 3)).toEqual(['11/side', '10/side', '9/side']);
    // a prescription smaller than the round count stays flat — a 5-rep opener
    // on a 3-rep prescription is a different workout, not a variation
    expect(descendingReps('3', 5)).toBeNull();
    expect(descendingReps('20', 1)).toBeNull();
  });

  it('descending reps reach the queue, still as the same set count', () => {
    // No lift-day piece declares EMOM ↓ since the 2026-10-10 rework, but the
    // mechanism stays proven: an EMOM piece with a loaded station and a timed
    // carry, as the old Forge was
    const piece = {
      mode: 'emom',
      name: 'X',
      rounds: 4,
      members: [
        { ex: 'db-front-rack-lunge', reps: '8' },
        { ex: 'suitcase-carry', secs: 45 },
      ],
    };
    const desc = applyPieceFormat(piece, 'emom-desc');
    const q = buildStepQueue({ id: 'x', blocks: [desc] });
    const lunge = q.filter((s) => s.exId === 'db-front-rack-lunge' && s.countsAsSet);
    expect(lunge).toHaveLength(4); // unchanged — 4 rounds
    expect(lunge.map((s) => s.reps)).toEqual(['9', '8', '7', '6']);
    // timed work never descends
    const carry = q.filter((s) => s.exId === 'suitcase-carry' && s.countsAsSet);
    expect(carry.every((s) => s.workSecs === 45)).toBe(true);
    // and a fixed-dose piece (Friday's Jumps — max-intent broad jumps and
    // bounds) never descends either — its dose is quality-capped
    const power = getProgramSession('d40-c1').blocks.find((b) => b.name === 'Jumps');
    for (const m of applyPieceFormat(power, 'emom-desc').members) {
      expect(m.repsPerRound, m.ex).toBeUndefined();
    }
  });

  // THE REP-OUT WEEK only ever asks a SAFE movement to go near failure: the
  // pinned hinge, timed work and anything on the open-pace ban keep their
  // number, because a rep-out is the closest thing to an open clock a
  // giant set has.
  // a rep-out week nobody in the piece may take is a label, not a format
  // (round 4): formatsFor drops it
  it('formatsFor drops LAST SET MAX when no member could take it', () => {
    const banned = {
      formats: ['sets', 'sets-heavy', 'sets-repout'],
      members: [
        { ex: 'rfe-split-squat', reps: '8/leg' },
        { ex: 'chest-supported-row', reps: '10' },
      ],
    };
    expect(formatsFor(banned)).toEqual(['sets', 'sets-heavy']);
    // a pinned or timed member can't take it either
    expect(
      formatsFor({
        formats: ['sets', 'sets-repout'],
        members: [{ ex: 'push-up', reps: '10', fixedReps: true }, { ex: 'plank', secs: 30 }],
      }),
    ).toEqual(['sets']);
    // one safe member keeps it
    expect(
      formatsFor({ ...banned, members: [...banned.members, { ex: 'cable-leg-curl', reps: '8/leg' }] }),
    ).toEqual(['sets', 'sets-heavy', 'sets-repout']);
    // and every real piece that declares it still has someone to take it
    for (const s of DENSITY40_SESSIONS) {
      for (const b of s.blocks.flatMap((x) => x.rotate || [x])) {
        if (!b?.formats?.includes('sets-repout')) continue;
        expect(formatsFor(b), `${s.id}/${b.name}`).toContain('sets-repout');
      }
    }
  });

  // 2026-12-02: Friday's Legs & Push-Ups is the one piece with a rep-out
  // week now — the front-rack lunge is banned from it, the push-up takes it
  it('the rep-out week only reaches movements that fail safely', () => {
    const legs = applyPieceFormat(pieceIn('d40-c1', 'Legs & Push-Ups'), 'sets-repout');
    expect(legs.members.map((m) => m.ex)).toEqual(['db-front-rack-lunge', 'elevated-pushup']);
    expect(legs.members.find((m) => m.ex === 'db-front-rack-lunge').lastRoundNote).toBeUndefined();
    expect(legs.members.find((m) => m.ex === 'elevated-pushup').lastRoundNote).toMatch(/LAST SET/);
    // Monday's hinge and Wednesday's step-ups never meet a rep-out week
    expect(pieceIn('d40-a1', 'Hinge').formats).toBeUndefined();
    expect(formatsFor(pieceIn('d40-b1', 'Step-Up & Curl'))).not.toContain('sets-repout');
    // and it reaches the queue on the last round only
    const q = buildStepQueue({ id: 'x', blocks: [legs] });
    const push = q.filter((s) => s.exId === 'elevated-pushup' && s.countsAsSet);
    expect(push.map((s) => /LAST SET/.test(s.cueNote || ''))).toEqual([
      false,
      false,
      true,
    ]);
  });

  // THE SUPERSET TARGET (2026-10-09): superset sets earn a load target and
  // log real reps, read against the last session of the SAME week type —
  // which only works if the step says what it is.
  // 2026-12-02: read on Wednesday's step-ups (SETS in week 1, heavy in week
  // 2) and Friday's push-ups (rep-out in week 2)
  it('superset sets are tagged for targets, heavy weeks say so', () => {
    const b1 = getProgramSession('d40-b1');
    const sets = buildStepQueue(applyFormats(b1, 1), {}, 0); // SETS
    const step = (q) => q.filter((s) => s.exId === 'box-step-up' && s.countsAsSet);
    expect(step(sets)).toHaveLength(3);
    expect(step(sets).every((s) => s.build && !s.heavy)).toBe(true);
    // the heavy week, read on Wednesday's step-up (week 2)
    const heavy = buildStepQueue(applyFormats(b1, 2), {}, 1);
    const up = heavy.filter((s) => s.exId === 'box-step-up' && s.countsAsSet);
    expect(up).toHaveLength(3);
    expect(up.every((s) => s.build && s.heavy)).toBe(true);
    expect(up[0].reps).toBe('6/leg'); // 8/leg × 0.7
    // Friday's bodyweight push-up never goes heavy, in any week
    const c1 = getProgramSession('d40-c1');
    for (let w = 1; w <= 12; w++) {
      const q = buildStepQueue(applyFormats(c1, w), {}, w - 1);
      for (const s of q.filter((x) => x.exId === 'elevated-pushup' && x.kind === 'work')) {
        expect(s.heavy, `wk${w}`).toBeUndefined();
      }
    }
    // the warm-up is never a working set
    const warm = sets.filter((s) => s.warmup && s.kind === 'work');
    expect(warm.length).toBeGreaterThan(0);
    expect(warm.every((s) => !s.build && s.countsAsSet === false)).toBe(true);
    // a rep-out week is still a target week — the last round just keeps going
    // (read on the push-up — the banned lunge never reps out)
    const ro = buildStepQueue(applyFormats(c1, 2), {}, 1); // LAST SET MAX
    const roPush = ro.filter((s) => s.exId === 'elevated-pushup' && s.countsAsSet);
    expect(roPush.every((s) => s.build && !s.heavy)).toBe(true);
    expect(roPush.map((s) => /LAST SET/.test(s.cueNote || ''))).toEqual([
      false,
      false,
      true,
    ]);
    // and the last round says MAX SET — the estimate budgets it longer
    expect(roPush.map((s) => !!s.maxSet)).toEqual([false, false, true]);
  });

  // HONEST MINUTES (2026-10-09): a paced set is estimated at its own tempo,
  // so a slow-eccentric superset can't hide behind a flat 35 seconds.
  it('session estimates count a paced set at its own tempo', () => {
    const one = (ex, reps) =>
      estimateSessionSecs({
        id: 'x',
        blocks: [{ mode: 'circuit', rounds: 1, members: [{ ex, reps }] }],
      });
    // pulldown: 10 reps × 4s + 10s around the set (+ the 10s get-set)
    expect(one('lat-pulldown', '10')).toBe(10 + 50);
    // a band pull-apart at 3s a rep: 15 × 3 + 10
    expect(one('band-pull-apart', '15')).toBe(10 + 55);
    // anything unpaced keeps the 35s floor
    expect(one('push-up', '15')).toBe(10 + 35);
  });

  // THE MAX SET IS BUDGETED (round 3, coach QA): the rep-out week's last
  // round runs past the number, so the estimate pays ~5 more reps for a
  // paced set and 15 s more for an unpaced one.
  it('session estimates budget a MAX SET past its prescription', () => {
    const one = (ex, reps, lastRoundNote) =>
      estimateSessionSecs({
        id: 'x',
        blocks: [
          {
            mode: 'circuit',
            isPiece: true,
            rounds: 1,
            members: [{ ex, reps, ...(lastRoundNote ? { lastRoundNote } : {}) }],
          },
        ],
      });
    const NOTE = 'LAST SET — keep going.';
    // pulldown (4 s a rep): (10 + 5) × 4 + 10
    expect(one('lat-pulldown', '10', NOTE) - one('lat-pulldown', '10')).toBe(5 * 4);
    // an unpaced push-up: the 35 s floor + 15
    expect(one('push-up', '15', NOTE) - one('push-up', '15')).toBe(15);
    // and the whole rep-out week costs more than the plain one on Friday
    // (2026-12-02: Monday's pieces run on clocks, Friday's still rep out)
    const c1 = getProgramSession('d40-c1');
    expect(estimateSessionSecs(applyFormats(c1, 2), 1)).toBeGreaterThan(
      estimateSessionSecs(applyFormats(c1, 1), 1),
    );
  });

  // EVERY BLOCK THAT CHANGES STATION COSTS REAL TIME (2026-10-10): the walk,
  // the re-plate, the re-pin. `changeoverSecs` lands on the block's first
  // step and the estimate counts it — a "39-minute" day that runs 46 is the
  // one that gets skipped.
  it('session estimates count each block\'s changeover', () => {
    const block = { mode: 'circuit', rounds: 1, members: [{ ex: 'push-up', reps: '15' }] };
    const base = estimateSessionSecs({ id: 'x', blocks: [block] });
    const withCo = estimateSessionSecs({
      id: 'x',
      blocks: [{ ...block, changeoverSecs: 45 }],
    });
    expect(withCo - base).toBe(45);
    // it rides the block's first step only, never every round
    const q = buildStepQueue({
      id: 'x',
      blocks: [{ ...block, rounds: 3, changeoverSecs: 45 }],
    });
    expect(q.filter((st) => st.changeover)).toHaveLength(1);
    expect(q[0].changeover).toBe(45);
    // the real days declare them: the anchor's set-up minute and every
    // piece's walk (2026-12-02: ≥30 s now — Tuesday's pulley is rigged
    // during the dips); Saturday, with no anchor, the walk out to the lines
    // and back in to the bench
    for (const s of DENSITY40_SESSIONS) {
      const q2 = buildStepQueue(s);
      const total = q2.reduce((t, st) => t + (st.changeover || 0), 0);
      expect(total, s.id).toBeGreaterThanOrEqual(s.noAnchor ? 60 : 60 + 30);
    }
    const mon = buildStepQueue(getProgramSession('d40-a1'));
    const rampStep = mon.find((st) => st.phase === 'RAMP');
    const rampFirst = mon[mon.findIndex((st) => st.bi === rampStep.bi)];
    expect(rampFirst.changeover).toBe(45);
  });

  // The mechanism, should a piece ever declare FOR TIME again — Wings itself
  // never does (coach QA: hypertrophy work is never rushed).
  it('a superset going FOR TIME keeps its rounds and members', () => {
    const wings = pieceIn('d40-a1', 'Wings');
    const ft = applyPieceFormat(wings, 'fortime');
    expect(ft.mode).toBe('fortime');
    const q = buildStepQueue({ id: 'x', blocks: [ft] });
    // 2 members × 3 rounds (2026-12-02: the pull-aparts left Wings)
    expect(q.filter((s) => s.countsAsSet)).toHaveLength(6);
    expect(q.every((s) => s.kind !== 'rest')).toBe(true); // no prescribed rest
    expect(q.find((s) => s.kind === 'work').piece).toBe('Wings');
  });

  it('leaves pieces with no declared formats completely alone', () => {
    // The stretches and the ramp declare no formats, so applyFormats must not
    // touch them — it only rewrites blocks that opted in.
    const s = getProgramSession('d40-b1');
    const inert = {
      ...s,
      blocks: s.blocks.filter((b) => !b.rotate && !b.formats),
    };
    for (let w = 1; w <= 12; w++) {
      expect(applyFormats(inert, w)).toEqual(inert);
    }
  });
});

// ── THE WEEKLY REP STEP (2026-10-10, coach QA) ──────────────────────────────
// "The pull-up anchor never progresses." Single numbers, as he asked — the
// app steps them by block week (`weekReps`, `weekNotes`), he never reads a
// range.
describe('weekly rep steps', () => {
  // the anchor's own sets — the pair rides the same piece and is read apart
  const anchorSets = (week) =>
    buildStepQueue(applyFormats(getProgramSession('d40-a1'), week)).filter(
      (s) => s.piece === 'The Anchor' && s.countsAsSet && !s.pair,
    );

  // 2026-11-16: Monday's pull-ups became a CLUSTER EMOM — the calendar no
  // longer steps them. The program serves 3 a minute every week; the rung
  // (3 → 4 → 5) and the pack are earned from his logs in main.js.
  it('serves Monday\'s pull-ups as an EMOM 8 of threes, each minute half a set', () => {
    for (let w = 1; w <= 12; w++) {
      const sets = anchorSets(w);
      expect(sets, `wk${w}`).toHaveLength(8);
      expect(sets.map((s) => s.reps), `wk${w}`).toEqual(Array(8).fill('3'));
      expect(sets.map((s) => s.meta), `wk${w}`).toEqual(
        Array.from({ length: 8 }, (_, i) => `MIN ${i + 1} OF 8`),
      );
      // eight minutes credit four hard sets — lats hold 10 a week
      expect(sets.every((s) => s.cluster && s.credit === 0.5), `wk${w}`).toBe(true);
      expect(sets[0].pieceFormat, `wk${w}`).toBe('EMOM 8');
    }
    const pull = getProgramSession('d40-a1')
      .blocks.flatMap((b) => b.rotate || [b])
      .find((b) => b?.anchor).members[0];
    expect(pull).toMatchObject({ ladderCap: 5, pack: { from: 9, top: 5, restart: 3 } });
    expect(pull.weekReps).toBeUndefined();
  });

  // Round 3 (coach QA): the pack is EARNED — weeks 9–12 make it conditional
  // on owning every 8 in week 8, with bodyweight 8s as the honest fallback.
  // the pack notes are written by the earned ladder in main.js now (they
  // read his logs); the program's own cue is the cluster rule, every week
  it('every week cues the cluster: crisp threes, never close to failure', () => {
    for (let w = 1; w <= 12; w++) {
      const note = anchorSets(w)[0].cueNote;
      expect(note, `wk${w}`).toMatch(/^Strict, dead-hang, zero swing\. Three crisp reps/);
      expect(note, `wk${w}`).toMatch(/never close to failure/);
    }
  });

  // 2026-12-02: the dips left Friday's superset to open Tuesday — the same
  // weekly climb, as the anchor
  it('steps Tuesday\'s ring dips by week, on the anchor, sets unchanged', () => {
    const dips = (w) =>
      buildStepQueue(applyFormats(getProgramSession('d40-tue'), w)).filter(
        (s) => s.exId === 'ring-dip' && s.countsAsSet && !s.pair,
      );
    const reps = Array.from({ length: 12 }, (_, i) => dips(i + 1)[0].reps);
    expect(reps).toEqual(['5', '5', '6', '6', '6', '7', '7', '7', '8', '8', '8', '8']);
    for (let w = 1; w <= 12; w++) expect(dips(w), `wk${w}`).toHaveLength(3);
  });

  it('wraps past week 12 and leaves members without weekReps alone', () => {
    const at = (w) => anchorSets(w)[0].reps;
    expect(at(13)).toBe(at(1));
    expect(at(14)).toBe(at(2));
    // Tuesday's pulldown has no weekReps — every week serves its own 10,
    // never a stepped number (2026-12-02: it was Wings' / Friday's)
    for (const w of [1, 3, 4]) {
      const pd = buildStepQueue(applyFormats(getProgramSession('d40-tue'), w)).filter(
        (s) => s.exId === 'lat-pulldown' && s.countsAsSet,
      );
      expect(pd, `wk${w}`).toHaveLength(3);
      expect(pd.every((s) => s.reps === '10'), `wk${w}`).toBe(true);
    }
  });
});

// ── THE EMOM DAY (his ask: "a day in a week where it's still a full EMOM like
// before … constantly varied, as long as we hit everything") ───────────────
describe('the EMOM day', () => {
  it('from week 2, one lift day a week — Mon, Wed, Fri in turn', () => {
    const days = Array.from({ length: 12 }, (_, i) =>
      ['d40-a1', 'd40-b1', 'd40-c1'].filter((id) => isEmomDay(id, i + 1)),
    );
    expect(days[0]).toEqual([]); // week 1 is plain everywhere
    for (let w = 2; w <= 12; w++) {
      expect(days[w - 1], `wk${w}`).toEqual([['d40-a1', 'd40-b1', 'd40-c1'][(w - 2) % 3]]);
    }
    expect(isEmomDay('d40-a1', null)).toBe(false);
    expect(isEmomDay('daily', 2)).toBe(false);
  });

  // 2026-12-02: Monday's pieces are EMOMs already (the Hinge on E2:30, Wings
  // a minute a station), so its EMOM day changes nothing; Wednesday's and
  // Friday's SETS are what the day reshapes
  it('runs every working superset as an EMOM — same exercises, same sets', () => {
    const sets = (s) =>
      s.blocks
        .flatMap((b) => b.rotate || [b])
        .filter((b) => b?.isPiece && !b.warmup && !b.anchor && b.mode === 'circuit')
        .map((b) => b.name);
    expect(sets(getProgramSession('d40-a1'))).toEqual([]);
    for (const [id, week] of [['d40-b1', 3], ['d40-c1', 4]]) {
      const base = getProgramSession(id);
      const plain = applyFormats(base, 1);
      const emom = applyFormats(base, week);
      const reshaped = sets(base);
      expect(reshaped.length, id).toBeGreaterThan(0);
      const pieces = (s) =>
        s.blocks
          .flatMap((b) => b.rotate || [b])
          .filter((b) => b?.isPiece && reshaped.includes(b.name));
      for (const b of pieces(emom).filter((x) => x.members && !x.ballistic)) {
        expect(b, `${id} ${b.name}`).toMatchObject({
          mode: 'emom',
          formatLabel: expect.stringMatching(/^EMOM( · HEAVY)?$/),
          intervalSecs: 60,
          emomDay: true,
        });
        for (const k of ['formats', 'formatOffset', 'restSecs', 'betweenSecs']) {
          expect(b[k], `${id} ${b.name} ${k}`).toBeUndefined();
        }
        for (const m of b.members) {
          expect(m.lastRoundNote, `${id} ${m.ex}`).toBeUndefined();
          // heavy only when the EMOM day lands on the piece's heavy week
          if (b.formatLabel === 'EMOM') expect(m.heavy, `${id} ${m.ex}`).toBeUndefined();
          // a per-leg / per-side minute gets 90 s, the rest the block's 60
          expect(m.intervalSecs, `${id} ${m.ex}`).toBe(
            /\/(leg|side|arm)/.test(String(m.reps)) ? 90 : undefined,
          );
        }
      }
      // the set count per movement is identical to the plain week
      const tally = (s) => {
        const t = {};
        for (const st of buildStepQueue(s, {}, week - 1)) {
          if (st.kind === 'work' && st.countsAsSet) t[st.exId] = (t[st.exId] || 0) + 1;
        }
        return t;
      };
      const t1 = tally(plain);
      const tw = tally(emom);
      for (const ex of Object.keys(t1).filter((x) => !['pull-up-bw', 'ring-dip'].includes(x))) {
        expect(tw[ex], `${id} ${ex}`).toBe(t1[ex]);
      }
      // the anchor and the warm-up are untouched
      const anchor = (s) => s.blocks.flatMap((b) => b.rotate || [b]).find((b) => b?.anchor);
      expect(anchor(emom).mode).toBe('emom');
      expect(anchor(emom).emomDay).toBeUndefined();
      // QA round: the EMOM day's sets are real working sets — tagged `build`
      // (they log the confirmed reps and earn targets), never "no yardstick"
      const q = buildStepQueue(emom, {}, week - 1);
      const ed = q.filter(
        (st) =>
          st.emom &&
          st.piece &&
          !st.anchor &&
          !st.pair &&
          st.countsAsSet &&
          pieces(emom).some((b) => b.emomDay && b.name === st.piece),
      );
      expect(ed.length, id).toBeGreaterThan(0);
      expect(ed.every((st) => st.build), id).toBe(true);
      expect(ed.some((st) => st.noYardstick), id).toBe(false);
    }
  });

  it('the per-leg minute is 90 s on the clock, the label and the overview', () => {
    // Wednesday week 3: Step-Up & Curl = 8/leg step-up (90 s) + 10/leg
    // cable curl (90 s), three rounds → 9 min (2026-12-02: the step-ups
    // replaced the split squats)
    const wed = applyFormats(getProgramSession('d40-b1'), 3);
    const q = buildStepQueue(wed, {}, 2).filter((st) => st.piece === 'Step-Up & Curl');
    expect(q.map((st) => st.secs)).toEqual([90, 90, 90, 90, 90, 90]);
    expect(q[0].pieceFormat).toMatch(/^EMOM( · HEAVY)? 9$/);
    const row = sessionOverview(wed, {}, 2).find((r) => r.title === 'Step-Up & Curl');
    expect(row.detail).toMatch(/^EMOM( · HEAVY)? 9 · 3 rounds/);
  });

  // the RDL keeps its rest floor on the EMOM day: start to start it comes
  // round after its own minute AND the calf raise's 90 s
  it('spine-loaded sets stay at least 2:30 apart on every EMOM day', () => {
    // 2026-12-02: Friday's front-rack lunge joins (load held in front of the
    // spine is spine load)
    const SPINE = [
      'rdl',
      'front-squat',
      'rfe-split-squat',
      'db-split-squat',
      'db-front-rack-lunge',
    ];
    for (let week = 2; week <= 12; week++) {
      for (const s of DENSITY40_SESSIONS) {
        if (!isEmomDay(s.id, week)) continue;
        const last = new Map();
        let t = 0;
        for (const st of buildStepQueue(applyFormats(s, week), {}, week - 1)) {
          if (st.kind === 'work' && SPINE.includes(st.exId) && st.phase !== 'RAMP') {
            if (last.has(st.exId)) {
              expect(t - last.get(st.exId), `${s.id} wk${week} ${st.exId}`).toBeGreaterThanOrEqual(150);
            }
            last.set(st.exId, t);
          }
          t += st.secs ?? 35;
        }
      }
    }
  });
});

describe('the EMOM day keeps the heavy week', () => {
  // the rotation lands on the step-ups' heavy weeks — the EMOM day must
  // deliver them as EMOM · HEAVY, never silently drop them. (2026-12-02:
  // Wings left the rotation; Friday's EMOM days, weeks 4/7/10, fall on its
  // plain weeks, so Wednesday's weeks 6 and 12 carry the check.)
  it('Step-Up & Curl (Wed wk 6 and 12) goes EMOM · HEAVY', () => {
    for (const [id, week, name] of [
      ['d40-b1', 6, 'Step-Up & Curl'],
      ['d40-b1', 12, 'Step-Up & Curl'],
    ]) {
      expect(isEmomDay(id, week)).toBe(true);
      const b = applyFormats(getProgramSession(id), week)
        .blocks.flatMap((x) => x.rotate || [x])
        .find((x) => x?.name === name);
      expect(b.mode).toBe('emom');
      expect(b.formatLabel).toBe('EMOM · HEAVY');
      expect(b.members.some((m) => m.heavy)).toBe(true);
    }
  });
});
