// The trunk and back pieces shared by the training days (program.js) and the
// back sessions (rehab.js). Pure data, no imports — it sits under both files
// so neither has to import the other's internals.
//
// Moved here 2026-12-02 when the Back & Hips days left the week (his call:
// "break down my rehab"): Tuesday keeps the Pallof press, Saturday keeps the
// core primer, the back extensions, the carries and the leg raises, and the
// rest of the medicine runs as Night Back (rehab.js). Every comment below is
// the block's own history, carried over unchanged.

// ── THE McGILL PRIMER ───────────────────────────────────────────────────────
// 2026-10-10 (physio QA): the Big 3 moved from the END of the session — where
// bracing was practised tired, after the finisher — to the MIDDLE, right
// before the back extension: one set of each at its own protocol (10 s holds,
// 3 s re-brace), every Back & Hips day and Sunday. It primes; it doesn't cap.
export const CORE_CAP = (ex, extra = {}) => ({
  ex,
  mode: 'reps',
  repScheme: [4],
  holdSecs: 10,
  resetSecs: 3,
  restSecs: 15,
  ...extra,
});


// ANTI-ROTATION (his "something core focused"): Sunday 2 × 8 a side with a
// three-second hold (ten a side in phase 3); Tuesday one set of 8 — its
// minutes already hold two McGill sets.
export const PALLOF = {
  // a short / amber day keeps the McGill primer and lets this sit out
  cast: true,
  ex: 'pallof-press',
  mode: 'tempo',
  sets: 2,
  reps: 8,
  phaseBlockReps: { 3: 10 },
  perSide: true,
  switchSecs: 8,
  restSecs: 20,
  tempo: [
    ['PRESS', 1],
    ['HOLD', 3],
    ['BACK', 1],
  ],
};


// THE CORE HOLDS (2026-10-20, his ask: "longer holds instead of chopped",
// the hollow hold in for the curl-up, "harder"). Straight holds, and they get
// harder by POSITION, not by an ever-longer clock (review: hollow and bird dog
// cap at 30 s, the side plank at 45 s): phase 2 straightens the hollow and
// stacks the side plank, phase 3 goes straight-leg arms-overhead, raises the
// top leg, adds squares to the bird dog.
//   Tue      the full version (3 hollow, 2 side plank, 2 bird dog)
//   Thu, Sun one set of each (Sunday is the rest day, a day after Saturday)
//   Sat      a short PRIMER before the sprints: switch the trunk on, don't
//            tire it — the carries and leg raises do Saturday's core work
// A stiff morning eases every hold to its McGill 10-second version
// (`amberBlock`); "up under 1 hr" does the same for the hollow hold
// (`morning`), the one hold with the low back flattened.
export const HOLD = (ex, sets, holdSecs, phaseHoldSecs, extra = {}) => ({
  ex,
  mode: 'hold',
  sets,
  holdSecs,
  ...(phaseHoldSecs ? { phaseHoldSecs } : {}),
  restSecs: 20,
  phase: 'HOLD',
  ...extra,
});
const HOLLOW_NOTES = {
  note: 'Knees bent, arms by your sides.',
  phaseNote: {
    2: 'Legs straighter now: as straight as the low back stays flat.',
    3: 'Legs straight, arms overhead.',
  },
};
const SIDE_NOTES = {
  note: 'Feet staggered, hips tall.',
  phaseNote: { 2: 'Feet stacked.', 3: 'Feet stacked, top leg raised.' },
};
const BIRD_NOTES = {
  note: 'Reach long and hold still.',
  phaseNote: {
    2: 'Hold, then draw three small squares with the hand and the foot.',
    3: 'Slower squares, with a light wrist or ankle weight if you have one.',
  },
};
const SIDE_AMBER = CORE_CAP('side-plank', {
  repScheme: [3],
  perSide: true,
  switchSecs: 8,
});
const BIRD_AMBER = CORE_CAP('bird-dog', {
  repScheme: [3],
  perSide: true,
  switchSecs: 8,
});
export const hollow = (sets, secs, phaseSecs, amber) =>
  HOLD('hollow-hold', sets, secs, phaseSecs, {
    ...HOLLOW_NOTES,
    amberBlock: amber,
    morning: true,
  });
export const side = (sets, secs, phaseSecs) =>
  HOLD('side-plank', sets, secs, phaseSecs, {
    ...SIDE_NOTES,
    perSide: true,
    switchSecs: 8,
    restSecs: 15,
    amberBlock: SIDE_AMBER,
  });
export const bird = (sets, secs, phaseSecs) =>
  HOLD('bird-dog', sets, secs, phaseSecs, {
    ...BIRD_NOTES,
    perSide: true,
    switchSecs: 5,
    restSecs: 10,
    amberBlock: BIRD_AMBER,
  });

const PRIMER =
  'A primer: switch the trunk on, don’t tire it. The sprints come next.';
export const CORE_PRIMER = [
  {
    ...hollow(1, 15, null, CORE_CAP('mcgill-curlup')),
    note: PRIMER,
    phaseNote: undefined,
  },
  { ...side(1, 20, null), note: PRIMER, phaseNote: undefined },
  { ...bird(1, 15, null), note: PRIMER, phaseNote: undefined },
];
// leg raises, Tue and Sat (his ask; the cable crunch left out for the disc).
// Knees bent to start, stopping before the tailbone lifts, three seconds
// down; harder by straightening the legs, never past 12 reps.
export const LEG_RAISE = {
  ex: 'lying-leg-raise',
  mode: 'lift',
  sets: 3,
  reps: '10',
  phaseBlockReps: { 2: '12', 3: '12' },
  note: 'Knees bent, three seconds down.',
  phaseNote: {
    2: 'Legs straighter now, three seconds down.',
    3: 'Legs straight, three seconds down, stopping before the tailbone lifts.',
  },
  logWeight: false,
  restSecs: 30,
};


// BACK EXTENSIONS (physio QA, major): 40 reps to a burn four days a week —
// rest day included — never let the extensors recover. They ran Thu + Sat
// until 2026-11-10, when Thursday became a rest day: now SATURDAY ONLY. It
// can't move to Tuesday — never the morning after the RDL. A number at your
// pace, no count and no clock (2026-10-21, his call: "just tell me how
// many"); an amber morning, or the morning rule, serves the hold instead.
const EXT_HOLD = {
  cue: 'Hips on the bench end, ankles pinned, lift to straight and STAY there — glutes tight, ribs down, breathe. Never past straight.',
  how: 'No reps — hold level with the floor for the clock. Shaking is fine; the low back rounding ends the set.',
};
export const BACK_EXTENSION_HOLD = (holdSecs, sets = 3) => ({
  ex: 'back-extension',
  mode: 'hold',
  sets,
  holdSecs,
  restSecs: 30,
  phase: 'HOLD',
  ...EXT_HOLD,
});
export const BACK_EXTENSION = {
  ex: 'back-extension',
  mode: 'lift',
  sets: 3,
  reps: '12',
  // it progresses (round-3 physio QA): 12 → 14 → 15 by phase
  phaseBlockReps: { 2: '14', 3: '15' },
  logWeight: false,
  note: 'Lift to straight, never past it. Your pace.',
  estSecs: 45,
  restSecs: 45,
  amberBlock: BACK_EXTENSION_HOLD(20),
  changeoverSecs: 30, // Saturday: back inside from the sprints
  // the morning rule holds instead of repping (round-5 physio QA: 3 × 12–15
  // from a hinged bottom is the bend the rule exists to avoid)
  morning: true,
};

// THE CARRIES (Saturday). Two two-hand sets, then one suitcase set a side
// (round 5). ONE HAND, EACH SIDE (round-5 physio QA): with a double curve the
// suitcase carry is the trunk's anti-lean training — McGill's own tool.
export const FARMER_CARRY = {
  ex: 'farmer-carry',
  mode: 'hold',
  sets: 2,
  holdSecs: 40,
  restSecs: 40,
  phase: 'CARRY',
  note: 'Short quick steps. Tall for all 40 s? Heavier DBs next time.',
};
export const SUITCASE_CARRY = {
  ex: 'suitcase-carry',
  mode: 'hold',
  sets: 1,
  holdSecs: 40,
  perSide: true,
  switchSecs: 30,
  restSecs: 40,
  phase: 'CARRY',
  note: 'Short quick steps; switch hands when the app says.',
};
