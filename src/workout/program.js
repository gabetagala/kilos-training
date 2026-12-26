import {
  BACK_EXTENSION,
  bird,
  CORE_CAP,
  CORE_PRIMER,
  FARMER_CARRY,
  hollow,
  LEG_RAISE,
  PALLOF,
  SUITCASE_CARRY,
  side,
} from './coreBlocks.js';

// Density 40 — "Armored V-Taper" — the built-in lifting program as guided sessions.
// Designed 2026-07-20 by the multi-agent research→draft→audit→synthesis run;
// full document + rationale in TRAINING.md. Static data only; the step engine
// lives in rehab.js (shared with the rehab protocol).
//
// Session shape: one spine-loaded lift first (straight sets, long rests),
// then density formats (supersets/circuits) on cables/DBs/bands/bodyweight
// only. A→B→C rotating queue; the player's cursor lives in main.js.

export const PROGRAM_EXERCISES = {
  'pull-up': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 3],
    ],
    name: 'Weighted Pull-Up',
    feel: 'Lats — elbows driving to your ribs',
    avoid: 'Swinging, cutting the bottom short',
    cue: 'Strict, dead-hang stretch every rep, zero swing. Load with the backpack.',
    why: 'The V-taper builder — lats and grip, spine unloaded.',
    yt: 'strict weighted pull up form',
  },
  'cable-row-1arm': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: '1-Arm Cable Row',
    pulley: true,
    feel: 'Lat + mid-back on the working side',
    avoid: 'Torso twisting to yank the stack',
    cue: 'Split stance, hips hinged, spine long, free hand braced. Right side first.',
    why: 'Back thickness with zero seated flexion.',
    yt: 'single arm standing cable row',
  },
  'db-lateral-raise': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'DB Lateral Raise',
    feel: 'Side delt floating the weight out',
    avoid: 'Shrugging traps, swinging hips',
    cue: 'Soft elbows, lead with the knuckles, ribs down. No swing.',
    why: 'Side delts = shoulder width = the taper.',
    yt: 'dumbbell lateral raise form',
  },
  'rope-pushdown': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'Rope Pushdown',
    pulley: true,
    feel: 'Triceps only — elbows pinned still',
    avoid: 'Shoulders rolling in to press',
    cue: 'Elbows pinned, split the rope at the bottom, slow return.',
    why: 'Triceps are two-thirds of arm size.',
    yt: 'rope pushdown form',
  },
  'hammer-curl': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'DB Hammer Curl',
    feel: 'Forearm + biceps, wrist locked',
    avoid: 'Elbows drifting, body English',
    cue: 'Thumbs up, strict, no lean-back.',
    why: 'Brachioradialis — the visible forearm mass.',
    yt: 'hammer curl form',
  },
  'suitcase-carry': {
    name: 'Suitcase Carry',
    feel: 'The side AWAY from the weight bracing',
    avoid: 'Leaning into or away from the load',
    cue: 'One DB off the bench, never the floor. Tall, level hips — don’t lean toward it or away.',
    why: 'Walking side plank — obliques, grip, posture.',
    yt: 'suitcase carry form',
    how: 'Walk tall for the clock, one hand then the other. Set the DB down the moment you lean.',
  },
  'reverse-wrist-curl': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 1],
    ],
    name: 'Reverse Wrist Curl',
    feel: 'Top of the forearm lifting the knuckles',
    avoid: 'Going heavy — this one stays light',
    cue: 'Light DBs, knuckles up, slow both ways.',
    why: 'Forearm extensors — the top of the "Popeye" look.',
    yt: 'reverse wrist curl',
  },
  // ── Benchmark movements (2026-08-07) ──────────────────────────────────────
  // Both exist for the BLOCK-01 tests. Chosen because their failure mode under
  // fatigue is NOT spinal: the step-up fails at the legs and lungs with an
  // upright torso, the push-up fails at the chest with the hips sagging into
  // extension. That's what makes a genuine max effort defensible here — and a
  // test you can't safely max on isn't a test.
  'box-step-up': {
    // weighted on Wednesday since 2026-12-02 (it replaced the DB split squat,
    // his call): the tempo is the rep counter for a loaded set
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'Box Step-Up',
    feel: 'The top leg driving you up — the bottom one just follows',
    avoid: 'Pushing off the back foot, or leaning forward to get up',
    cue: 'Whole foot on the box, stand tall through the top leg, step down under control. Torso stays upright — a forward lean means the box is too high.',
    why: 'The best engine builder in the garage: upright, unilateral, and zero spine flexion even when you are wrecked.',
    how: 'Steady, even steps to the beep — no counting, no rush. Swap the lead leg at halfway.',
    yt: 'weighted box step up form',
  },
  'box-squat': {
    name: 'Box Squat',
    feel: 'Quads and glutes, torso tall, weight through the heels',
    avoid:
      'Flopping onto the box, or letting the hips tuck under at the bottom',
    cue: 'Sit back until your backside TOUCHES the box, then stand. Touch, never rest. Chest up the whole way.',
    // The box isn't a scaling aid — it's the safety mechanism. Fatigue drives
    // posterior pelvic tilt at the bottom of an air squat (loaded flexion,
    // exactly what a DDD spine can't spend cycles on). A fixed box defines
    // depth mechanically, so rep 200 has the same depth as rep 1 no matter
    // how wrecked you are. That's what makes a bodyweight test safe to max on.
    why: 'The box fixes your depth, so fatigue can never tuck your pelvis under — and it makes every rep the same rep, which is what a benchmark needs.',
    yt: 'box squat bodyweight form',
  },
  'push-up': {
    name: 'Push-Up',
    feel: 'Chest and triceps, body one straight line',
    avoid: 'Hips sagging — the set ends at the first sagging rep',
    cue: 'Hands under the shoulders, ribs down, glutes on. Full lockout at the top.',
    why: 'Pressing volume with near-zero spine load — the benchmark rep that never gets dangerous.',
    yt: 'push up form',
  },
  'front-squat': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'Front Squat',
    feel: 'Quads, torso tall, elbows high',
    avoid: 'Elbows dropping, heels lifting',
    cue: 'Collars on, brace before you descend. Down only until just before your pelvis tucks — pins set there. Crisp speed; a grinding rep ends the set.',
    why: 'Legs + upright torso = least spine cost per unit of leg work.',
    yt: 'front squat cross arm form',
  },
  'rfe-split-squat': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'Rear-Foot-Elevated Split Squat',
    feel: 'Front-leg quad + glute doing it all',
    avoid: 'Pushing off the back foot',
    cue: 'Rear foot on the box, DBs at sides. Ribs down, squeeze the back glute.',
    why: 'Single-leg strength — quads and glutes, one side at a time.',
    yt: 'rear foot elevated split squat',
  },
  'face-pull': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 1],
    ],
    name: 'Rope Face Pull',
    pulley: true,
    feel: 'Rear delts pulling the rope apart',
    avoid: 'Turning it into a row — thumbs back',
    cue: 'Pull to the eyebrows, elbows high, thumbs back. Light and strict.',
    why: 'Rear delts + healthy shoulders behind all the pressing.',
    yt: 'rope face pull form',
  },
  'wrist-curl': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 1],
    ],
    name: 'DB Wrist Curl',
    feel: 'Underside of the forearm squeezing',
    avoid: 'Fingers opening at the bottom',
    cue: 'Kneel tall beside the bench, forearms flat on it, wrists off the edge, palms up. Full roll, slow.',
    why: 'Forearm flexors — the underside mass.',
    yt: 'dumbbell wrist curl',
  },
  'band-lateral-raise': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'Band Lateral Raise',
    feel: 'Side delt fighting the band out wide',
    avoid: 'Speed — the band rewards control',
    cue: 'Stand on the band, lead with the knuckles, constant tension.',
    why: 'Extra side-delt volume with zero setup.',
    yt: 'resistance band lateral raise',
  },
  'floor-press': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'Barbell Floor Press',
    feel: 'Chest + triceps, upper arms grounded',
    avoid: 'Bouncing the elbows off the floor',
    cue: 'Bar off the LOW safeties, dead-stop each rep, ribs down. Roll to your side to get up.',
    why: 'Heavy pressing, solo-safe by design. Becomes incline DB when the bench lands.',
    yt: 'barbell floor press form',
  },
  'lat-pulldown': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 3],
    ],
    name: 'Lat Pulldown',
    pulley: true,
    feel: 'Lats — chest tall, bar to collarbone',
    avoid: 'Leaning back to heave it down',
    cue: 'Overhand, just outside shoulders, full stretch + 1-s pause at the top.',
    why: 'More lat width volume at zero spine cost.',
    yt: 'lat pulldown form',
  },
  'elevated-pushup': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'Feet-Elevated Push-Up',
    feel: 'Upper chest + shoulders pressing',
    avoid: 'Hips sagging — brace like a plank',
    cue: 'Feet on the box, ribs down. The set ends at the first hip-sag rep.',
    why: 'Upper chest with no load on the spine.',
    yt: 'feet elevated push up',
  },
  'band-fly': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'Low-to-High Band Fly',
    feel: 'Upper chest sweeping up and across',
    avoid: 'Arms bending into a press',
    cue: 'Band under the rack foot, sweep low to high, ribs down, no lean-back.',
    why: 'Upper-chest isolation from the equipment you have.',
    yt: 'low to high band fly',
  },
  'supinated-curl': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'DB Supinated Curl',
    feel: 'Biceps — palm turning up on the lift',
    avoid: 'Shoulders creeping into the curl',
    cue: 'Palms up the whole rep, strict, full stretch.',
    why: 'Biceps peak to pair with the hammer work.',
    yt: 'supinated dumbbell curl',
  },
  'overhead-triceps': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 3],
    ],
    name: 'Overhead Rope Extension',
    pulley: true,
    feel: 'Triceps long head, arms overhead',
    avoid: 'Ribs flaring — stay stacked',
    cue: 'Facing away from the low pulley, elbows by the ears. Ribs down, glutes on — no arch.',
    why: 'Long-head triceps at full stretch — the arm-size move.',
    yt: 'overhead rope tricep extension',
  },
  'farmer-carry': {
    name: 'Farmer Carry',
    feel: 'Grip, traps and trunk all bracing',
    avoid: 'Rushing — walk tall and controlled',
    cue: 'Both DBs, picked up off the bench — never the floor. Tall posture; set them down the moment it degrades.',
    why: 'Grip, traps, engine — the athletic finisher.',
    how: 'Walk tall for the clock. DBs off the bench — set them down the moment your posture slips.',
    yt: 'farmers carry form',
  },

  // ── Sanctioned alternates (TRAINING.md swap lists) — selectable in-player ──
  'pull-up-bw': {
    logReps: true,
    repTempo: [
      ['UP', 1],
      ['DOWN', 3],
    ],
    name: 'Strict Pull-Up',
    feel: 'Lats from a dead hang, no kip',
    avoid: 'Chin-poking half reps',
    cue: 'Dead-hang stretch every rep, zero swing. Log the reps — own every 8 before the pack goes on.',
    why: 'The earn-it step before weighted — same lats, same grip.',
    yt: 'strict pull up form',
  },
  // ── The 2026-10-10 rework (coach + physio QA) ─────────────────────────────
  'db-calf-raise': {
    repTempo: [
      ['UP', 1],
      ['HOLD', 1],
      ['DOWN', 2],
    ],
    name: 'DB Calf Raise',
    feel: 'Calves, all the way up and all the way down',
    avoid: 'Bouncing out of the bottom',
    cue: 'Box flush against the rack, ball of one foot on the edge, DB in that hand, other hand on the rack. All the way up, sink into the stretch, pause.',
    why: 'Calves — two minutes, no load on the spine.',
    yt: 'dumbbell calf raise off step',
  },
  // his hamstring curl (2026-10-10: no sliders at home) — standing, ankle
  // strap on the pulley, one leg at a time. Spine-quiet, loadable, reps-first.
  'cable-leg-curl': {
    repTempo: [
      ['CURL', 1],
      ['DOWN', 2],
    ],
    name: 'Cable Leg Curl',
    pulley: true,
    feel: 'The back of the thigh pulling the heel to the glute',
    avoid: 'Hips swinging forward, or leaning on the rack',
    cue: 'Ankle strap on the low pulley, face the stack, hands on the rack, knees side by side. Curl the heel to the glute, slow down.',
    why: 'Hamstrings through knee bend — what the RDL can’t give, with zero load on the spine.',
    yt: 'standing cable leg curl ankle strap',
  },
  'slider-leg-curl': {
    repTempo: [
      ['OUT', 3],
      ['IN', 1],
    ],
    name: 'Slider Leg Curl',
    feel: 'The backs of the thighs pulling the heels in',
    avoid: 'Hips dropping, or the low back arching',
    logReps: true,
    cue: 'On your back, heels on sliders (or a towel on a smooth floor), hips up — glutes squeezed, ribs down. Slide out slowly, pull back in. Can’t pull back yet? Lower the hips and reset.',
    scale:
      'Easier: slide out only, drop the hips, reset · Harder: both legs → one leg out, two back → single leg',
    why: 'Hamstrings through the knee, spine flat on the floor.',
    yt: 'slider hamstring curl',
  },
  'lying-db-extension': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'Lying DB Triceps Extension',
    feel: 'The back of the arm stretching, then locking out',
    avoid: 'Elbows flaring out wide',
    cue: 'Sit with the DBs on your thighs, roll back onto the bench, arms up. Bend only at the elbow, lower beside your head, press back up.',
    why: 'Long-head triceps at full stretch, lying flat.',
    yt: 'lying dumbbell triceps extension',
  },
  'incline-y-raise': {
    repTempo: [
      ['UP', 1],
      ['HOLD', 1],
      ['DOWN', 2],
    ],
    name: 'Incline Y-Raise',
    feel: 'Low traps and rear delts, between the shoulder blades',
    avoid: 'Shrugging, or lifting the chest off the bench',
    cue: 'Chest on the incline bench, light DBs, thumbs up. Raise into a Y, squeeze, lower slow.',
    why: 'An upper back that holds a baby without slumping.',
    yt: 'incline dumbbell y raise',
  },
  // ── Rings (2026-10-09, his new kit — hung at a FIXED height, dip height) ──
  // Both are spine-quiet: the dip is supported upright, the row is a plank
  // that pulls. The dip's failure mode is the SHOULDER, not the back, so it is
  // OPEN_PACE_BANNED all the same: every dip stays strict.
  'ring-dip': {
    logReps: true,
    repTempo: [
      ['DOWN', 3],
      ['UP', 1],
    ],
    name: 'Ring Dip',
    feel: 'Chest and triceps',
    avoid: 'Shoulders rolling forward',
    cue: 'Rings tight to your sides, three seconds down until your upper arms are level with the floor. Stop at the first rep you can’t control.',
    why: 'Chest and triceps — the rings make every rep earn its stability.',
    yt: 'strict ring dip form',
  },
  'ring-row': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    logReps: true,
    name: 'Ring Row',
    feel: 'Upper back, blades squeezing',
    avoid: 'Hips sagging',
    cue: 'Body one straight line, pull the rings to your ribs, lower slow. Walk the feet forward to make it harder.',
    why: 'Upper-back thickness with the spine braced like a plank and nothing loading it.',
    yt: 'ring row form',
  },
  'db-split-squat': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'Heavy DB Split Squat',
    feel: 'Front-leg quad + glute under load',
    avoid: 'The knee caving inward',
    cue: 'DBs at sides, right leg first. Torso tall, knee tracks the toes.',
    why: 'The front squat’s zero-penalty swap — same legs, half the axial load.',
    yt: 'dumbbell split squat form',
  },
  'db-floor-press': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'DB Floor Press',
    feel: 'Chest + triceps, elbows to the floor',
    avoid: 'Arching — the floor is the point',
    cue: 'Sit with DBs on thighs, roll back as one unit. Exit: lower DBs, roll to your side.',
    why: 'Press heavy with no bench and no spotter risk.',
    yt: 'dumbbell floor press form',
  },
  'incline-db-press': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: '30° Incline DB Press',
    feel: 'Upper chest pressing up and in',
    avoid: 'Elbows flaring straight out',
    cue: 'Moderate arch only, ribs down. Start ~20–25% under your floor press.',
    why: 'The upper-chest slot the program is built toward — needs the bench.',
    yt: 'incline dumbbell press 30 degrees',
  },
  // Tuesday's loadable chest (round-3 coach QA): the push-ups had no
  // overload path, and a flat bench keeps the stretch the floor press cuts off
  'db-bench-press': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'DB Bench Press',
    feel: 'Chest stretching at the bottom, squeezing at the top',
    avoid: 'Bouncing out of the bottom, elbows flared wide',
    cue: 'Sit with the DBs on your thighs, roll back, feet planted, ribs down. Lower to a deep stretch, press up and in. Done: DBs back to the thighs and sit up.',
    why: 'Chest size — the full stretch, loaded, with the back on the bench.',
    yt: 'dumbbell bench press form',
  },
  'chest-supported-row': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'Chest-Supported DB Row',
    feel: 'Mid-back squeezing, chest glued down',
    avoid: 'Chest lifting off the pad',
    cue: 'Chest on the 30–45° bench, spine fully unloaded. Pull to the hips.',
    why: 'Row rotation once the bench arrives — zero brace cost.',
    yt: 'chest supported dumbbell row',
  },
  'cable-lateral-raise': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'Cable Lateral Raise',
    pulley: true,
    feel: 'Constant tension on the side delt',
    avoid: 'Leaning away to cheat the start',
    cue: 'Cable behind the body, lean slightly away, lead with the knuckles.',
    why: 'Constant tension the DBs can’t give — same taper target.',
    yt: 'cable lateral raise form',
  },
  'reverse-curl': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'DB Reverse Curl',
    feel: 'Top of forearm + upper arm lifting',
    avoid: 'Wrists breaking backward',
    cue: 'Knuckles up, strict, wrists straight — no lean-back.',
    why: 'Brachioradialis from the other side — forearm rotation option.',
    yt: 'dumbbell reverse curl form',
  },
  'cable-fly-low': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: '1-Arm Low-Cable Fly',
    pulley: true,
    feel: 'Chest sweeping across the body',
    avoid: 'Pressing instead of hugging',
    cue: 'Low pulley, step forward, sweep low-to-high. Ribs down, no lean-back.',
    why: 'The band fly’s rotation — smoother resistance curve.',
    yt: 'single arm low cable fly',
  },
  'band-pull-apart': {
    repTempo: [
      ['UP', 1],
      ['DOWN', 2],
    ],
    name: 'Band Pull-Apart',
    feel: 'Rear delts pulling the band wide',
    avoid: 'Shrugging as it opens',
    cue: 'Arms long, squeeze the shoulder blades, control the return.',
    why: 'Rear delts + posture — the face pull’s no-cable twin.',
    yt: 'band pull apart form',
  },

  // ── CrossFit-flavoured, DDD-legal (2026-08-10) ────────────────────────────
  // He asked for CrossFit movements. These four clear the bar the rest of the
  // program is held to: the spine stays stacked and neutral, and there is no
  // rep where FATIGUE produces loaded lumbar flexion. What stays banned is
  // unchanged and not up for negotiation — thrusters, wall balls, burpees,
  // GHD, toes-to-bar, kipping anything, box jumps, barbell snatch and clean.
  // (2026-12-02: the DB thruster and the burpee came back on his call, on
  // carve-out terms — see 'db-thruster'. The rest of this list stands.)
  'db-push-press': {
    name: 'DB Push Press',
    feel: 'Legs launching it, shoulders finishing it',
    avoid: 'Arching the low back to get under the weight',
    cue: 'DBs at the shoulders, ribs down. Short dip from the KNEES, drive, punch overhead. The dip is legs — the spine never moves.',
    why: 'Overhead power with a stacked spine: the dip is knees and hips, so the load stays axial and neutral instead of bending anything.',
    yt: 'dumbbell push press form',
  },
  'db-hang-snatch': {
    name: 'DB Hang Power Snatch',
    feel: 'Hips snapping, the bell floating up',
    avoid: 'Dipping below the knee, or rounding to reach it',
    cue: 'ONE DB, start from the HANG — above the knee, never the floor. Short hinge, snap the hips, punch it overhead. Light. The set ends the moment the back rounds.',
    // HONEST NOTE: the one movement here sitting closest to the line. It is in
    // because it is a HANG variant with one light DB — the hinge is shallow,
    // the spine stays neutral, and it never goes on an open clock (it is in
    // OPEN_PACE_BANNED). The from-the-floor and barbell versions stay
    // contraindicated, and the NEVER list in verify-program.mjs still bans them.
    why: 'The one genuinely explosive full-body movement the program can safely hold — hip power under speed, with the range kept above the knee.',
    yt: 'dumbbell hang power snatch form',
  },
  'db-front-rack-lunge': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'DB Front-Rack Reverse Lunge',
    feel: 'Front leg loaded, torso locked upright',
    avoid: 'Tipping forward, or letting the back knee crash down',
    cue: 'DBs at the shoulders, chest tall. Step BACK, touch the knee light, drive out of the front heel. Elbows stay up.',
    why: 'Loaded single-leg work where the front rack forces an upright torso — the position does the spine-safety for you.',
    yt: 'dumbbell front rack reverse lunge',
  },
  'bear-crawl': {
    name: 'Bear Crawl',
    feel: 'Shoulders working, midline fighting the twist',
    avoid: 'Hips swinging side to side, or riding up high',
    cue: 'Knees an inch off the floor, hips low and level. Opposite hand and foot, short steps — a glass of water on your back would not spill.',
    why: 'Anti-rotation core under load with a flat spine, and it smokes the shoulders — the safest midline piece in the metcon canon.',
    yt: 'bear crawl form',
  },

  // ── The cardio stations (2026-08-10) ──────────────────────────────────────
  // Every quartet closes on one of these: the minute that makes it a workout
  // instead of a list of sets. All of them are UPRIGHT and unloaded — a DDD
  // spine pays nothing for them, and none can turn into loaded lumbar flexion
  // when the clock is running and he is breathing hard. That rules out the
  // obvious ones: no burpees (the highest flexion-cycle count per minute in
  // the whole metcon canon), no mountain climbers, no sit-ups.
  'diamond-pushup': {
    name: 'Diamond Push-Up',
    feel: 'All of it in the back of the arms',
    avoid: 'Hips sagging, elbows flaring wide',
    cue: 'Thumbs and index fingers touch under your chest. Elbows track back, body one plank — first hip-sag rep ends the set.',
    why: 'The no-equipment triceps builder — the push-up family already proved itself spine-safe here, and the narrow hands put the load where he wants it.',
    yt: 'diamond push up form',
  },
  'db-hang-clean-press': {
    name: 'DB Hang Clean & Press',
    feel: 'One flowing shot: hips snap, bells ride up, press to lockout',
    avoid: 'Bending past the knees, pressing with a soft brace',
    cue: 'Bells at the hips, hinge only to the knee — snap the hips, ride the bells to the shoulders, press out. One flow, every rep crisp.',
    why: 'The hang clean carve-out, same terms as the hang snatch: above the knee, light DBs, forced-rest clocks only — never a barbell, never from the floor, never open pace.',
    yt: 'dumbbell hang clean and press',
  },
  // Wednesday's power lift since 2026-10-20 (review: the clean & press capped
  // the clean at what he can press, too light to train power)
  'db-hang-clean': {
    name: 'DB Hang Power Clean',
    feel: 'Hips snapping the bells up, a soft catch at the shoulders',
    avoid: 'Bending past the knees, curling the bells up with the arms',
    cue: 'Bells at the hips, hinge only to the knee. Snap the hips, pull high, catch at the shoulders in a quarter squat.',
    why: 'Hip power with a load heavier than he can press, from the hang only: the same carve-out terms as the snatch, never from the floor, never open pace.',
    yt: 'dumbbell hang power clean',
  },
  'db-kickback': {
    name: 'DB Kickback',
    feel: 'The back of the arm locking out hard',
    avoid: 'Swinging the weight, elbow drifting down',
    cue: 'Chest on the incline bench — same setup as the row. Elbow pinned high, kick the DB back to a full lockout, squeeze, lower slow.',
    why: "The no-pulley triceps isolator: chest-supported so the spine carries nothing, from his old programming's BBG arm days.",
    yt: 'chest supported db kickback',
  },
  'shadow-boxing': {
    name: 'Shadow Boxing',
    feel: 'Hips driving every punch, shoulders burning by round six',
    avoid: 'Arm-only punches, holding your breath',
    cue: 'Stance tall, fists at the chin. Jab-cross with the hips, exhale on every punch. Real punches at air — not a wave.',
    why: "The breakout home-conditioning movement for a reason: zero equipment, zero floor space, spine-neutral, and a heart rate that climbs as fast as you're willing to throw.",
    yt: 'shadow boxing basics beginners',
  },
  'jumping-jack': {
    name: 'Jumping Jack',
    feel: 'Everything moving, breathing up fast',
    avoid: 'Heavy, flat-footed landings',
    cue: 'Tall and easy. Land soft through the whole foot, arms all the way up. Set a rhythm you can hold for the whole minute.',
    why: 'The cheapest honest minute of cardio there is — no equipment, no spine cost, and it never gets technical when you are tired.',
    yt: 'jumping jacks form',
  },
  'reverse-lunge': {
    name: 'Reverse Lunge',
    feel: 'Front leg working, back knee dropping under control',
    avoid: 'Torso tipping forward, back knee slamming down',
    cue: 'Step BACK, not forward — chest tall the whole way. Touch the back knee down light, drive out of the front heel.',
    why: 'Stepping back keeps the torso upright and the shin quiet, so the legs get a hard minute and the low back never enters the movement.',
    yt: 'reverse lunge form',
  },
  'high-knees': {
    name: 'High Knees',
    feel: 'Hip flexors burning, lungs opening',
    avoid: 'Leaning back, or thumping the heels down',
    cue: 'Run tall on the spot, knees to hip height, quick off the floor. Arms driving.',
    why: 'Heart rate and hip flexors in the same minute, standing straight up — and the hip flexors are already a target of the back program.',
    yt: 'high knees exercise form',
  },
  // Saturday's sprints (2026-10-10, his ask: "conditioning — weekly sprints")
  sprint: {
    name: 'Sprint',
    feel: 'Fast and tall — hips driving, arms pumping',
    avoid: 'Straining at the start, or leaning back to slow down',
    cue: 'Flat ground. Ease off after — never brake hard.',
    why: 'Top speed — the athletic quality nothing else in the week trains, on a straight, upright spine.',
    how: 'Fast but smooth at the effort the note gives — never a lunge for the line. Walk back; the next one starts on the clock.',
    scale:
      'No room to run? High knees in place for the same seconds. Easier: 80% for the whole phase.',
    yt: 'sprint technique acceleration',
  },
  // SATURDAY'S SUICIDES (2026-12-02, his call: "not sure I'm there yet" for
  // sprints, and he likes suicides). Shuttles of 5, 10 and 15 m never reach
  // top speed, which is where hamstring pulls happen; what's new is the turns.
  // THE FOOT TOUCH IS THE RULE: bending to touch the line with a hand, fast and
  // tired, again and again, is the fatigued flexion this program never allows.
  // `artFrom`: shows the sprint's picture until its own art is generated.
  suicide: {
    name: 'Suicides',
    artFrom: 'sprint',
    // a rain swap (high knees, shadow boxing) lasts that day only (main.js)
    swapToday: true,
    feel: 'Quick feet, hard turns, lungs open',
    avoid: 'Bending down to touch the line with your hand, or skidding into a turn',
    cue: 'Lines at 5, 10 and 15 m. Out and back to each. Brace, chop three short steps into every line, touch it with your FOOT, chest up, and turn the other way each time.',
    why: 'Speed and engine in runs too short to reach top speed — where hamstring pulls happen — on an upright spine. The foot touch keeps the turns out of your back.',
    how: 'Run it at the effort the note gives, never all-out. You finish where you started; rest what is left of the clock.',
    scale:
      'Raining? Tap Swap for high knees or shadow boxing — that day only. Easier: lines at 3, 6 and 9 m.',
    yt: 'suicide sprint drill',
  },
  // ── THE THRUSTER AND THE BURPEE (2026-12-02, HIS CALL) ────────────────────
  // Banned since 2026-07 as loaded or dynamic flexion that worsens with
  // fatigue. Asked again with his back feeling better, offered box versions
  // first, and his answer was "do real ones" — so they are in, on the terms
  // every risky lift here already runs on: light DBs, five reps on an EMOM
  // (never for time, never an AMRAP — OPEN_PACE_BANNED), Good mornings only
  // (Wednesday's metcon slot is a finisher: amber, tired, short and
  // unchecked mornings all drop it), never in the first waking hour
  // (`morning` on the slot), once a month each in the rotating pool. The
  // rollback is the program's own rule 7: two flare-ups on one → its listed
  // swap for the rest of the block (push press: the thruster without the
  // squat; jumping jacks: the burpee without the floor).
  'db-thruster': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'DB Thruster',
    artFrom: 'db-hang-clean-press',
    feel: 'Legs driving the bells up — one push from the squat to lockout',
    avoid: 'The low back rounding at the bottom, or arching to finish the press',
    cue: 'Light DBs at the shoulders, chest tall. Brace hard before every rep. Squat only as deep as your back stays flat, then drive up and press in one move. Ribs down at the top.',
    why: 'The CrossFit classic, his call — on carve-out terms: light DBs, five a minute, never for time. Depth stops where the back stays flat.',
    how: 'Five smooth reps at the top of the minute, then rest the minute. Any back pull ends it for the day.',
    scale:
      'Back talking? Tap Swap for the push press — the thruster without the squat. Two flare-ups → the push press for the rest of the block.',
    yt: 'dumbbell thruster form',
  },
  burpee: {
    name: 'Burpee',
    artFrom: 'push-up',
    feel: 'Down, up, jump — the whole body, lungs open',
    avoid: 'Flopping to the floor with a rounded back, or rushing a sloppy rep',
    cue: 'Brace hard. Squat down with a flat back, hands down, jump the feet back to a plank, lower as ONE straight line — hips never sag — push up, feet in, stand up through the legs, small jump.',
    why: 'The CrossFit classic, his call — five a minute at a steady pace, never raced, so the back stays flat on every rep.',
    how: 'Five steady reps at the top of the minute, then rest. Never for time, never a max set.',
    scale:
      'Back talking? Tap Swap for jumping jacks — the burpee without the floor. Two flare-ups → jacks for the rest of the block.',
    yt: 'burpee proper form',
  },
  'skater-bound': {
    name: 'Skater Bound',
    feel: 'Pushing side to side, catching on one leg',
    avoid: 'Crossing the feet, or landing with a collapsing knee',
    cue: 'Bound sideways, land on one leg and stick it for a beat. Chest tall, knee tracking over the toe.',
    why: 'The only side-to-side minute in the program — hip stability in the plane the rest of the week never trains.',
    yt: 'skater bounds exercise',
  },

  // ── THE FOUR-WEEK LOOP (2026-12-02, his ask: "more dynamic … try not to
  // repeat any workout for 1 month … but it still hits my goals"). Five new
  // moves for the same muscles, from the gear he has — barbell, DBs, plates,
  // the rig and its pulley, the bar, the rings, the box. No new equipment.
  'hand-release-pushup': {
    name: 'Hand-Release Push-Up',
    artFrom: 'push-up',
    feel: 'Chest and triceps from a dead stop, every rep',
    avoid: 'Hips sagging, or the chest and hips reaching the floor at different times',
    cue: 'Lower as one plank until your chest touches down, lift the hands an inch, place them, press up as one straight line. No bounce.',
    why: 'The dead stop takes the bounce away, so every rep starts from zero — a harder push-up than the floor version, with nothing loading the back.',
    how: 'Twelve smooth? Wear the backpack.',
    yt: 'hand release push up',
  },
  'curl-to-press': {
    repTempo: [
      ['CURL', 1],
      ['PRESS', 1],
      ['DOWN', 2],
    ],
    name: 'DB Curl to Press',
    artFrom: 'supinated-curl',
    feel: 'Biceps on the way up, shoulders finishing it',
    avoid: 'Leaning back to get the press up, ribs flaring',
    cue: 'Stand tall, glutes squeezed, ribs down. Curl both DBs palms up, then press them overhead from there. Lower to the shoulders, then all the way down.',
    why: 'A real biceps set that finishes as a press — one flowing move instead of two singles. Light enough that the ribs stay down on every rep.',
    yt: 'dumbbell curl to press',
  },
  'chin-up': {
    logReps: true,
    repTempo: [
      ['UP', 1],
      ['DOWN', 3],
    ],
    name: 'Strict Chin-Up',
    artFrom: 'pull-up-bw',
    feel: 'Lats and biceps together, palms facing you',
    avoid: 'Swinging, or half reps that stop short of the dead hang',
    cue: 'Palms toward you, shoulder width. Dead hang, ribs down, pull the chest to the bar. Lower for three seconds, all the way.',
    why: 'The pull-up with the palms turned — same lats, more biceps, and a different grip from the two pull-up days.',
    yt: 'strict chin up form',
  },
  'db-reverse-lunge': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'DB Reverse Lunge',
    artFrom: 'db-front-rack-lunge',
    feel: 'Front leg doing the work, torso tall',
    avoid: 'Tipping forward, or letting the back knee crash down',
    cue: 'Right leg first — left matches its reps. DBs at your sides, chest tall. Step BACK, touch the knee down light, drive out of the front heel.',
    why: 'The front-rack lunge with the DBs at your sides: same quads and glutes, stepping, and nothing held in front of the spine.',
    yt: 'dumbbell reverse lunge',
  },
  'lateral-shuffle': {
    name: 'Lateral Shuffle',
    artFrom: 'skater-bound',
    feel: 'Hips low, feet quick, lungs going',
    avoid: 'Crossing the feet, or bending at the back instead of the knees',
    cue: 'Athletic stance, chest up. Shuffle 5 m, touch the line with your hand by bending the KNEES, shuffle back. Feet never cross.',
    why: 'Side-to-side engine work on your feet — the plane the rest of the week barely trains, with an upright back.',
    yt: 'lateral shuffle drill',
  },

  // ── THE ATHLETIC SWAPS (2026-12-26, his ask: "really good bodyweight … I
  // wanna be athletic … but be buff"). Harder bodyweight for work the week
  // already had: no added sets, no added minutes, no new gear.
  //
  // A HIGH BOX, NOT A PISTOL: the bottom of a full pistol rounds the low back,
  // the one thing this spine doesn't get. The box stops the hips above it.
  'single-leg-box-squat': {
    repTempo: [
      ['DOWN', 3],
      ['UP', 1],
    ],
    name: 'Single-Leg Box Squat',
    artFrom: 'box-squat',
    feel: 'One leg doing all of it — quad and glute, foot gripping the floor',
    avoid: 'Dropping onto the box, or the knee caving in',
    cue: 'Right leg first — left matches its reps. Other foot just off the floor, arms forward, chest tall. Sit back slowly, touch the box, stand up. Back stays flat.',
    how: 'Start with a high box or the bench. Six smooth a leg? Lower it a little, but never so low that your hips tuck under.',
    scale:
      'Easier: a higher box, or fingertips on the rack · Harder: a lower box, then one light DB at the chest',
    why: 'Single-leg strength and balance — what running, cutting and climbing are made of.',
    yt: 'single leg box squat form',
  },
  'pike-pushup': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'Pike Push-Up',
    artFrom: 'push-up',
    feel: 'Shoulders and triceps pressing the floor away',
    avoid: 'Rounding the back to get the hips up, or the elbows flaring',
    cue: 'Hips high, knees SOFT, back flat. Lower the top of your head to the floor in front of your hands, then press back up.',
    how: 'Tight hamstrings? Bend the knees more — a flat back matters, straight legs don’t.',
    scale: 'Easier: hands on the box, or a shorter range · Harder: feet on a low box',
    why: 'Overhead strength from bodyweight — the start of the handstand push-up.',
    yt: 'pike push up form',
  },
  'archer-pushup': {
    repTempo: [
      ['DOWN', 2],
      ['UP', 1],
    ],
    name: 'Archer Push-Up',
    artFrom: 'push-up',
    feel: 'One side of the chest doing most of the press',
    avoid: 'Hips twisting or sagging toward the working arm',
    cue: 'Hands wide. Lower toward one hand while the other arm goes straight, press back up, then the other side. Body one plank.',
    scale: 'Easier: hands on the box · Harder: feet on the box',
    why: 'The step after twelve clean push-ups — nearly one arm, no weight needed.',
    yt: 'archer push up form',
  },
};

// ── Shared blocks ───────────────────────────────────────────────────────────
// These four moved out of the daily rehab on 2026-08-07 (see rehab.js header
// for the why). Defined once here and spliced into the halves below so the
// dose is auditable in one place.

// Tempo pattern for the glute bridge: [label, seconds] per sub-phase.
// The eccentric is the point — a 1s lower reads as a drop, not a lower.
const BRIDGE_TEMPO = [
  ['LIFT', 1],
  ['SQUEEZE', 2],
  ['LOWER', 2],
];

// The standalone RDL_BLOCK is GONE (2026-08-10 fix round) — nothing imported
// it, and its comment described a 3×/week hinge across sessions that no
// longer exist. The hinge ships exclusively as the HINGE() station inside the
// Mon/Fri pieces (2×/week — asserted in tests/unit/rehab.test.js), where its
// rest is interval × stations and its reps are pinned by fixedReps. The one
// rule that survives it: the hinge never shares a day with the FRONT SQUAT,
// the only genuinely axial anchor in the week — so Wednesday has no RDL.

// Glute prep — one hip at a time, continuous tempo reps. 2×/week on the leg
// halves (was 7× inside the rehab, which is a lot for an activation drill
// sitting next to 10+ weekly sets of squat/split/hinge).
export const BRIDGE_BLOCK = {
  ex: 'single-leg-bridge',
  mode: 'tempo',
  sets: 2,
  reps: 8,
  tempo: BRIDGE_TEMPO,
  perSide: true,
  switchSecs: 8,
  restSecs: 25,
};

// The cool-down. Warm tissue, after the work — never cold before it.
export const STRETCH_BLOCKS = [
  {
    ex: 'hamstring-stretch',
    mode: 'hold',
    sets: 2,
    holdSecs: 30,
    perSide: true,
    switchSecs: 8,
    restSecs: 10,
  },
  {
    ex: 'hip-flexor-stretch',
    mode: 'hold',
    sets: 2,
    holdSecs: 30,
    perSide: true,
    switchSecs: 8,
    restSecs: 10,
  },
];

// The Power Primer, folded into the two accessory halves 2026-08-07 (his
// call) instead of owning its own day. Same movements, same tiny dose, same
// rules: ballistic, never tempo-paced, never near fatigue, quiet-back days
// only — it opens the session so it lands fresh. Exercise defs live in
// REHAB_EXERCISES; the step engine is built from both maps so the ids
// resolve. The standalone 'power' session in rehab.js reuses this array.
// The primer is three minutes' worth of work in a six-minute window — bounce,
// leap, throw the floor away, one per minute, twice through. EMOM suits
// ballistic work better than anything: the interval forces the rest that keeps
// every rep crisp, which is the whole rule for this block (stop while springy,
// never near fatigue).
export const POWER_BLOCKS = [
  {
    mode: 'emom',
    name: 'The Spring',
    rounds: 2,
    members: [
      { ex: 'pogo-hop', secs: 15, phase: 'BOUNCE', logWeight: false },
      { ex: 'broad-jump', reps: '3', logWeight: false },
      { ex: 'power-pushup', reps: '3', logWeight: false },
    ],
  },
];

// The heavy slot: one movement, every three minutes, four working rounds plus
// however many build rounds that lift needs. THE WARM-UP IS ON THE SAME CLOCK
// (his call, 2026-08-10) — a tap-through ramp in front of a timer meant the
// heavy block started twice. Now it starts once. Build rounds are unlogged and
// do not count as sets, so they can never reach the volume audit or a PR.
//
// `warmupRounds` is per-lift because the need is per-lift: ONE round while he
// is lifting light (2026-08-10 — "I lift very light at the moment"), and ZERO
// for bodyweight pull-ups, which have nothing to build up to.
// THE INTERVAL FOLLOWS THE MOVEMENT (2026-08-10, his call). A barbell squat or
// floor press earns three minutes: heavy, technical, and a rushed rep is the
// exact failure this program exists to avoid. A bodyweight pull-up or a DB push
// press does not — it is quick to set up, the spine stays stacked, and ninety
// seconds of rest is plenty. So each spec may name its own `intervalSecs`.
//
// The 2:00 rest floor (TRAINING.md IRON RULE 2) still binds everything on the
// SPINE_LOADED list, and E2M cannot clear it — which is exactly why the two
// lifts that drop to two minutes are the two that aren't on it.
//
// THREE WORKING SETS, EVERY ANCHOR (2026-11-10, his call: "the most I can do
// is 3 sets, 4 if we really need — after that my body just gives out"). The
// fourth and fifth sets were costing more than they bought.
//
// …OR A CLUSTER EMOM (2026-11-16): `cluster` runs the lift as small sets on
// a one-minute clock, never near failure. Each minute is half a hard set —
// the volume audit credits it 0.5 — and every dose that trims the anchor
// (short, tired) trims two minutes where it would trim one set.
const ANCHOR = (
  specs,
  { warmupRounds = 1, intervalSecs = 180, sets = 3, cluster = false } = {},
) => ({
  rotate: specs.map(({ alts, intervalSecs: own, pair, warmupIntervalSecs, ...m }) => {
    const iv = own ?? intervalSecs;
    return {
      mode: 'emom',
      name: 'The Anchor',
      // "E2:30" for a two-and-a-half-minute clock — "E2.5M" read like a typo;
      // a one-minute clock is just an EMOM
      formatLabel:
        iv === 60
          ? 'EMOM'
          : iv % 60
            ? `E${Math.floor(iv / 60)}:${String(iv % 60).padStart(2, '0')}`
            : `E${iv / 60}M`,
      intervalSecs: iv,
      anchor: true,
      ...(cluster ? { cluster: true } : {}),
      warmupRounds,
      // a build round may run a shorter clock than the working sets: two
      // light ramp sets don't need the heavy set's rest floor (2026-12-02)
      ...(warmupIntervalSecs ? { warmupIntervalSecs } : {}),
      rounds: warmupRounds + sets,
      // loading the bar / setting the bench before the first set
      changeoverSecs: 60,
      // block-level, so an alt swap of the lift never drops it
      ...(pair ? { pair } : {}),
      members: [{ ...m, alts }],
    };
  }),
});

// What an amber morning's glute bridge says, wherever it stands in for a hinge
// or a split squat.
const BRIDGE_NOTE =
  'Ribs down, squeeze 2 s at the top — glutes, not the low back.';

// The hinge. Monday only (2026-10-10), never on the squat day, always a flat 8 — its dose is symptom-gated, never descended or maxed out.
const HINGE = (note) => ({
  ex: 'rdl',
  reps: '8',
  fixedReps: true,
  // the effort this hinge asks for — more in reserve than the accessories
  effort: '2–3 LEFT',
  note,
  // an amber morning bridges instead of hinging
  amberEx: 'glute-bridge',
  amberReps: '12',
  amberNote: BRIDGE_NOTE,
  // THE MORNING RULE reaches the lift day (round-3 physio QA): a loaded
  // hinge in the first waking hour is the week's riskiest bend — "up under
  // 1 hr" bridges instead, the same swap an amber morning makes
  morning: true,
});
// Its unlogged ramp: one easy set before the first working set (2026-10-10,
// physio QA — "set 1 at working weight inside a superset" had no ramp at all).
const HINGE_RAMP = {
  mode: 'ramp',
  amberDrop: true, // an amber morning has no RDL to ramp into
  morning: true, // …nor does an early one
  changeoverSecs: 45,
  ex: 'rdl',
  note: 'One easy set of 5 at about half your working weight — groove the hinge. Not logged.',
};

// ── The three days ──────────────────────────────────────────────────────────
// REWORKED 2026-10-10 after two independent reviews (S&C coach + spine
// physio). The shape:
//
//   Mon  warm-up → pull-up anchor (an EMOM 8 since 2026-11-16) → (RDL ramp)
//        Hinge & Calf → Wings
//   Wed  warm-up → Power (DB hang power clean + push press) → front squat
//        anchor → Split Squat & Curl → metcon
//   Fri  warm-up → Jumps (broad jump + skater bound) → incline press anchor →
//        Dip, Pull, Curl → Legs & Back
// (round 2, after the final independent QA: one RDL a week — Monday, fresh,
// on its own load rule; Friday's hinge became hamstring curls; no second
// front-rack exercise on squat day. 2026-10-20: Wednesday's jumps became a
// DB power clean. 2026-11-03, his call: Friday keeps its jumps — "actually
// pretty fun".)
//
// THE ANCHORS ARE FIXED (coach QA, critical): a lift that comes round once a
// month can't progress — the front squat got three sessions a block. Each day
// now owns one lift for all 12 weeks; variety lives in the accessories'
// delivery and the finishers. This reverses his 2026-08-10 "every slot
// rotates" call, deliberately, with the reviews' reasoning.
//
// ISOLATION MOVED TO THE BACK & HIPS DAYS (rehab.js pumps, Tue/Thu): curls,
// triceps, extra laterals, rows and calves — spine-quiet real sets that buy the
// lift days their minutes. Lift days carry compounds, legs and power.
//
// SINGLE NUMBERS, STEPPED BY THE APP (his rule): `weekReps` steps the
// bodyweight anchors week by week; isolation progresses reps-first in the
// player (progression.js). Week 1 always runs plain SETS.
//
// EVERY DAY OPENS WITH ITS OWN WARM-UP: heat, cat-camel, then the brace (bird
// dog) and whatever the day loads first — the empty bar on squat day.

// A warm-up move: timed, unlogged, never a set.
const WARM = (ex, secs, note, phase = 'GO') => ({
  ex,
  secs,
  phase,
  note,
  logWeight: false,
  countsAsSet: false,
});
// A warm-up move done by COUNT (2026-11-03, his ask): "five easy reps" on a
// 40-second clock never made sense, so it is the number, then Done. Unlogged
// and never a set, like the timed ones; `estSecs` keeps the day's estimate at
// what the old timer gave it.
const WARM_REPS = (ex, reps, note, estSecs) => ({
  ex,
  reps,
  note,
  estSecs,
  logWeight: false,
  countsAsSet: false,
});
// A per-side warm-up hold: a timer a side, a switch between (one 30-second
// clock for "fifteen seconds a side" never said when to switch)
const WARM_SIDES = (ex, secs, note, phase = 'HOLD') => [
  { ...WARM(ex, secs, note, phase), side: 'LEFT' },
  { ...WARM(ex, secs, note, phase), side: 'RIGHT' },
];
const WARMUP = (name, members) => ({
  mode: 'circuit',
  name,
  warmup: true,
  rounds: 1,
  betweenSecs: 5,
  members,
});
const CAT_CAMEL = WARM(
  'cat-camel',
  40,
  'Six slow cycles — round, then arch, in an easy range; never push either end. Breathe with it.',
  'BREATHE',
);
const BIRD_DOG_WARM = WARM_REPS(
  'bird-dog',
  '4/side',
  'Alternate sides, a five-second hold each, hips level — switch the brace on before anything loads.',
  40,
);

// ── THE WARM-UPS ROTATE (2026-10-10, round 3 — his "constantly varied" ask) ──
// Four per lift day, one per week (variant = week − 1), the same job each
// time: a pulse raiser, the cat-camel (the back's daily primer stays), a
// day-specific prep, and the last move grooves the day's first pattern —
// the hang and the hinge Monday, the squat and a light clean Wednesday, the
// springs and the shoulders Friday. Regular movements, plain names, every
// one already in the app. The light clean and the pogo hops are `ballistic`
// (amber/short/tired drop them); the empty-bar squat swaps to a box squat on
// an amber morning.
const PULSE = {
  jacks: WARM('jumping-jack', 40, 'Easy pace — warm, not winded.'),
  knees: WARM('high-knees', 40, 'Easy pace — warm, not winded.'),
};
// the springs, then two easy broad jumps as their own count (2026-11-03:
// they used to share the pogo's 20 seconds)
const POGO = {
  ...WARM(
    'pogo-hop',
    20,
    'Easy bounces — warm the springs before the jumps.',
    'BOUNCE',
  ),
  ballistic: true,
};
const BROAD_JUMP_WARM = {
  ...WARM_REPS(
    'broad-jump',
    '2',
    'Two easy broad jumps, about half effort — the max ones come next.',
    15,
  ),
  ballistic: true,
};
const BAR_SQUAT = {
  ...WARM_REPS(
    'front-squat',
    '5',
    'Empty bar, five easy reps — elbows high, groove the pattern.',
    40,
  ),
  amberEx: 'box-squat',
  amberNote: 'Bodyweight to the box, five slow reps — groove it.',
};
const GLUTE_BRIDGE_WARM = WARM_REPS(
  'glute-bridge',
  '10',
  'Ten slow bridges, a squeeze at the top — glutes on before anything hinges.',
  40,
);
const DEAD_HANG_WARM = WARM(
  'dead-hang',
  30,
  'Relaxed hang, then pull the shoulders down for the last ten seconds.',
  'HOLD',
);
const PULL_APART_WARM = WARM(
  'band-pull-apart',
  30,
  'Light band, easy reps — wake the upper back up.',
);
// THE CRAWL WARM-UP (2026-12-26): Tuesday and Thursday open with bear crawls
// where the high knees or jacks were — warm wrists, shoulders and trunk, and
// crawling every week instead of one Saturday in four. After the cat-camel, so
// the back moves before it braces. Every version keeps its day's prep.
// ON THE SPOT (his note, same day: not much space to move) — a mat is enough.
const CRAWL_WARM = WARM(
  'bear-crawl',
  40,
  'On the spot, no travelling. Knees an inch up, hips level — lift opposite hand and foot an inch, set them down, switch.',
);
const withCrawl = (w) => ({
  ...w,
  members: [CAT_CAMEL, CRAWL_WARM, ...w.members.slice(2)],
});
const MON_WARMUPS = [
  WARMUP('Warm-Up', [PULSE.jacks, CAT_CAMEL, BIRD_DOG_WARM, PULL_APART_WARM]),
  WARMUP('Warm-Up', [
    PULSE.knees,
    CAT_CAMEL,
    GLUTE_BRIDGE_WARM,
    DEAD_HANG_WARM,
  ]),
  WARMUP('Warm-Up', [
    PULSE.jacks,
    CAT_CAMEL,
    WARM(
      'ring-row',
      30,
      'Easy ring rows, squeeze the shoulder blades together.',
    ),
    GLUTE_BRIDGE_WARM,
  ]),
  WARMUP('Warm-Up', [PULSE.knees, CAT_CAMEL, BIRD_DOG_WARM, DEAD_HANG_WARM]),
];
const WED_WARMUPS = [
  WARMUP('Warm-Up', [
    PULSE.knees,
    CAT_CAMEL,
    BIRD_DOG_WARM,
    BAR_SQUAT,
  ]),
  WARMUP('Warm-Up', [
    PULSE.jacks,
    CAT_CAMEL,
    GLUTE_BRIDGE_WARM,
    BAR_SQUAT,
  ]),
  WARMUP('Warm-Up', [
    PULSE.knees,
    CAT_CAMEL,
    WARM_REPS(
      'hip-internal-rotation',
      '5/side',
      'Five slow lifts a side — hips loose before they squat.',
      40,
    ),
    BAR_SQUAT,
  ]),
  WARMUP('Warm-Up', [
    PULSE.jacks,
    CAT_CAMEL,
    ...WARM_SIDES('side-plank', 15, 'Fifteen seconds, hips high.'),
    BAR_SQUAT,
  ]),
];
// Friday ends every warm-up on the springs and two easy broad jumps (the max
// ones come next) and preps the shoulders the press and the dips are about to
// load
const FRI_WARMUPS = [
  WARMUP('Warm-Up', [
    PULSE.jacks,
    CAT_CAMEL,
    PULL_APART_WARM,
    POGO,
    BROAD_JUMP_WARM,
  ]),
  WARMUP('Warm-Up', [
    PULSE.knees,
    CAT_CAMEL,
    WARM_REPS(
      'push-up',
      '8',
      'Eight easy push-ups — shoulders warm for the press.',
      30,
    ),
    POGO,
    BROAD_JUMP_WARM,
  ]),
  WARMUP('Warm-Up', [
    PULSE.jacks,
    CAT_CAMEL,
    WARM(
      'band-lateral-raise',
      30,
      'Light band, easy reps — wake the delts up.',
    ),
    POGO,
    BROAD_JUMP_WARM,
  ]),
  WARMUP('Warm-Up', [
    PULSE.knees,
    CAT_CAMEL,
    DEAD_HANG_WARM,
    POGO,
    BROAD_JUMP_WARM,
  ]),
];
// TUESDAY (2026-12-02, the dips day): every warm-up ends on easy push-ups —
// the shoulders the dips are about to load
const PUSH_UP_WARM = WARM_REPS(
  'push-up',
  '8',
  'Eight easy push-ups — shoulders warm for the dips.',
  30,
);
const TUE_WARMUPS = [
  WARMUP('Warm-Up', [PULSE.jacks, CAT_CAMEL, BIRD_DOG_WARM, PUSH_UP_WARM]),
  WARMUP('Warm-Up', [PULSE.knees, CAT_CAMEL, PULL_APART_WARM, PUSH_UP_WARM]),
  WARMUP('Warm-Up', [
    PULSE.jacks,
    CAT_CAMEL,
    WARM(
      'band-lateral-raise',
      30,
      'Light band, easy reps — wake the delts up.',
    ),
    PUSH_UP_WARM,
  ]),
  WARMUP('Warm-Up', [PULSE.knees, CAT_CAMEL, GLUTE_BRIDGE_WARM, PUSH_UP_WARM]),
].map(withCrawl);
// THURSDAY (2026-12-02, the second pull day): Monday's four warm-ups, two
// weeks out of step, so the two pull days never open the same way
const THU_WARMUPS = [...MON_WARMUPS.slice(2), ...MON_WARMUPS.slice(0, 2)].map(withCrawl);

// SATURDAY (2026-12-02): pulse, the cat-camel and one hip or back prep, then
// the core primer — the suicides carry their own warm-up rounds (jog, drills,
// two build runs), so these stay short
const SAT_WARMUPS = [
  WARMUP('Warm-Up', [PULSE.knees, CAT_CAMEL, GLUTE_BRIDGE_WARM]),
  WARMUP('Warm-Up', [
    PULSE.jacks,
    CAT_CAMEL,
    WARM_REPS(
      'hip-internal-rotation',
      '5/side',
      'Five slow lifts a side — hips loose before they turn.',
      40,
    ),
  ]),
  WARMUP('Warm-Up', [PULSE.knees, CAT_CAMEL, PULL_APART_WARM]),
  WARMUP('Warm-Up', [PULSE.jacks, CAT_CAMEL, DEAD_HANG_WARM]),
];

// THE SUICIDES (2026-12-02, his call — they replace the sprints). Lines at 5,
// 10 and 15 m, one suicide every 75 s. Effort climbs by phase (~70% → ~80% →
// ~90%, never all-out) and phase 2 adds one. `w` is the block week, 0-based.
// Rain: the alts — high knees or shadow boxing, same clock — and a rain swap
// lasts THAT DAY ONLY (`swapToday` on the exercise; main.js).
// the TURNS cap the effort (review, 2026-12-02): a 180° plant is where
// braking load peaks — ~80% at most, and phase 3 is faster exits, not harder
// plants
const SUICIDE_EFFORT = ['~70%', '~80%', '~80% — fast exits'];
// THE FOUR-WEEK LOOP (2026-12-02): the suicides run every Saturday, and three
// weeks in four a partner move rides every OTHER working round — the run,
// then 20 s of the partner, then the rest, inside the same 75 seconds (the
// anchors' `pair` mechanism), so the engine work grows and the clock
// doesn't. Every other (review): the 75 s clock exists for the quality of
// the turns, so each partner round is followed by a full-rest round. None of them
// shares a movement with that week's Wednesday metcon (the finisher-repeat
// rule): the pool is lined up week for week.
const SUICIDE_PARTNERS = [
  null,
  {
    name: 'Suicides & Crawls',
    ex: 'bear-crawl',
    reps: '20s',
    note: 'Straight from the run: bear crawl for 20 seconds, knees an inch up, hips level. Then rest what’s left.',
  },
  {
    name: 'Suicides & Jacks',
    ex: 'jumping-jack',
    reps: '20s',
    note: 'Straight from the run: jumping jacks for 20 seconds, quick and light. Then rest what’s left.',
  },
  {
    name: 'Suicides & Shuffles',
    ex: 'lateral-shuffle',
    reps: '20s',
    note: 'Straight from the run: shuffle 5 m and back for 20 seconds, touching each line by bending the KNEES. Then rest what’s left.',
  },
];
const SUICIDES = (w) => {
  const phase = w < 4 ? 1 : w < 8 ? 2 : 3;
  const n = phase === 1 ? 5 : 6;
  const effort = SUICIDE_EFFORT[phase - 1];
  const partner = SUICIDE_PARTNERS[w % 4];
  return {
    mode: 'emom',
    name: partner?.name || 'Suicides',
    formatLabel: 'SUICIDES',
    intervalSecs: 75,
    // the run gets the first 30 s (~20 s of running, the walk to the spot),
    // the partner the other 45 — ~20 s of work, then the rest
    ...(partner
      ? {
          pair: {
            ex: partner.ex,
            reps: partner.reps,
            at: 30,
            every: 2,
            // ~20 s of work, ~25 s of air before the next run
            workSecs: 20,
            logWeight: false,
            note: partner.note,
          },
        }
      : {}),
    // three warm-up rounds on a 90 s clock: jog + drills, one easy suicide,
    // one at today's effort
    warmupRounds: 3,
    warmupIntervalSecs: 90,
    rounds: 3 + n,
    changeoverSecs: 30, // shoes on, out the door
    members: [
      {
        ex: 'suicide',
        reps: '1',
        // the warm-up rounds are a jog and two build runs, not a count
        warmupReps: 'easy',
        // ~20 s of running a round (60 m, five turns)
        estSecs: 20,
        logWeight: false,
        warmupNotes: [
          'Jog easy, then leg swings and A-skips — ten each leg. Set the lines: 5, 10, 15 m.',
          'One easy suicide at ~60%. Practise the foot touch at every line.',
          `One at today’s effort (${effort}).`,
        ],
        note: `Out and back to 5, 10, 15 m. Brace, chop three steps into each line, touch it with your FOOT — turn left, then right, alternating. Effort ${effort}.`,
        alts: [
          { ex: 'high-knees', secs: 20, logWeight: false },
          { ex: 'shadow-boxing', secs: 20, logWeight: false },
        ],
      },
    ],
  };
};

// A superset / giant set: members back to back, then the rest on the timer.
// `isPiece` is the slot's identity for the short and amber days.
// Every block that changes station costs real time — `changeoverSecs` is the
// walk, the re-plate, the re-pin, counted honestly in the estimate.
const SET = (name, rounds, members, opts = {}) => ({
  mode: 'circuit',
  name,
  isPiece: true,
  rounds,
  betweenSecs: 10,
  restSecs: 60,
  formatLabel: 'SETS',
  changeoverSecs: 45,
  ...opts,
  members,
});

// Wednesday's metcon pool (see the session): one per week, rotating.
// FOUR MINUTES EACH (2026-12-02, the 30-minute day): the pieces are the
// day's finish now, not a fifth block — renamed where the name was the
// clock, so a 4-minute score never sits next to a 7-minute one.
// no push-ups (2026-10-20): Mon and Tue already press chest, Fri again —
// ring rows keep the metcon full-body without a third chest day running
const WED_METCONS = [
  {
    mode: 'amrap',
    name: 'Four',
    capSecs: 4 * 60,
    note: 'As many rounds as you can in four minutes — smooth beats fast. Score = rounds.',
    // 2026-12-02: the step-ups became Wednesday's main lift and the ring rows
    // left (he doesn't enjoy them) — upright, unloaded, safe to race
    members: [
      { ex: 'jumping-jack', reps: '20', logWeight: false },
      { ex: 'band-pull-apart', reps: '10', logWeight: false },
      { ex: 'high-knees', reps: '20', logWeight: false },
    ],
  },
  // THE THRUSTER AND THE BURPEE (2026-12-02, his call — see 'db-thruster'):
  // five at a time on a forced-rest clock, never raced. Thrusters third
  // (review): a loaded squat never follows heavy legs — the heavy step-ups
  // are week 4 of the four-week loop (4, 8, 12), the thrusters 3, 7, 11
  {
    mode: 'emom',
    name: 'Burpees',
    formatLabel: 'EMOM',
    rounds: 4,
    note: 'Five burpees at the top of every minute, then rest. Steady, flat back — never raced.',
    members: [
      {
        ex: 'burpee',
        reps: '5',
        fixedReps: true,
        logWeight: false,
        alts: [{ ex: 'jumping-jack', reps: '20', logWeight: false }],
      },
    ],
  },
  {
    mode: 'emom',
    name: 'Thrusters',
    formatLabel: 'E75S',
    rounds: 2,
    // a 75-second clock a station (review, 2026-12-02): the thrusters come
    // round every 2:30 — the floor every front-racked squat here keeps
    intervalSecs: 75,
    note: 'Five thrusters, then fifteen pull-aparts, a station every 75 seconds — rest what’s left of each.',
    members: [
      {
        ex: 'db-thruster',
        reps: '5',
        fixedReps: true,
        note: 'Light DBs. Only as deep as your back stays flat. Ribs down at the top.',
        alts: [{ ex: 'db-push-press', reps: '5', fixedReps: true }],
      },
      { ex: 'band-pull-apart', reps: '15', logWeight: false },
    ],
  },
  {
    mode: 'tabata',
    name: 'Tabata: Jumping Jacks',
    ex: 'jumping-jack',
    note: 'Eight rounds of twenty seconds all-out, ten off. Score = your worst round.',
  },
];

// MONTH 2 ON (2026-12-02, his "go" on the call): the thruster and the burpee
// step up from once a month each to one of them every week — the same
// carve-out terms (five a rep station, forced rest, Good mornings only, out
// of the first waking hour, never after the heavy step-ups), the same
// rollback: two flare-ups and the swap stands for the rest of the block.
const BURPEE_5 = WED_METCONS[1].members[0];
const MONTH2_METCONS = [
  {
    mode: 'emom',
    name: 'Burpees & Pull-Aparts',
    formatLabel: 'EMOM',
    rounds: 2,
    note: 'Five burpees, then fifteen pull-aparts, a station a minute — rest what’s left of each. Steady, never raced.',
    members: [BURPEE_5, { ex: 'band-pull-apart', reps: '15', logWeight: false }],
  },
  WED_METCONS[1],
  WED_METCONS[2],
  // week 8 and 12 follow the HEAVY step-ups: burpees, never the thrusters
  {
    mode: 'emom',
    name: 'Burpees & Jacks',
    formatLabel: 'EMOM',
    rounds: 2,
    note: 'Five burpees, then twenty jumping jacks, a station a minute — rest what’s left of each. Steady, never raced.',
    members: [BURPEE_5, { ex: 'jumping-jack', reps: '20', logWeight: false }],
  },
];
const WED_METCON_WEEKS = Array.from({ length: 12 }, (_, i) =>
  i < 4 ? WED_METCONS[i] : MONTH2_METCONS[i % 4],
);

const DIP_WEEK_REPS = ['5', '5', '6', '6', '6', '7', '7', '7', '8', '8', '8', '8'];
const PULLUP_WEEK_REPS = ['4', '4', '5', '5', '6', '6', '7', '7', '7', '7', '8', '8'];

// ── THE FOUR-WEEK LOOP (2026-12-02) ─────────────────────────────────────────
// His ask: "make the workouts more dynamic but hit the same way + build my
// engine and body, and try not to repeat any workout for 1 month … like
// CrossFit, BUT it still hits my goals". No new gear.
//
// THE ANCHORS STAY (coach QA, critical — see "THE ANCHORS ARE FIXED" below):
// a lift that changes every week can't be tracked (Baz-Valle 2019: varied
// selection, same growth, a fifth of the strength gain on the tested lift).
// Everything AFTER the anchor rotates instead: each lift day has a pool of
// four pieces, served one per block week, so a month never repeats a day and
// the next month brings the same four back to beat.
//
// EVERY WEEK CLEARS EVERY TARGET. Each version trains the same muscles at the
// same set count, swapping movements for close cousins — a few move a muscle
// by half a set or a set and a half (explosive push-ups count half; a kickback
// is no chest), so the verifier audits every week of the block against the
// weekly targets: a version that drops a muscle below its floor fails the
// build, not the athlete. The engine
// lives inside the pieces: cardio stations fill what used to be rest, and a
// for-time week runs where every movement may legally go unpaced.
//
// Version A is the piece the day had before the loop, unchanged, so week 1
// is the program he already knows.
const PUSHUP_NOTE = 'The set ends at the first hip-sag rep. Twelve smooth? Wear the backpack.';
const ROW = { ex: 'chest-supported-row', reps: '10', alts: [{ ex: 'ring-row', reps: '10' }] };

// MONDAY, after the pull-up cluster and the RDL: rows and push-ups, about six
// minutes. No engine station fits — the day's other two blocks own the clock.
const WINGS = {
  mode: 'emom',
  name: 'Wings',
  isPiece: true,
  formatLabel: 'EMOM',
  rounds: 3,
  changeoverSecs: 45,
  members: [
    // the row lives here now and the pulldown moved to Friday (round-6
    // coach QA): Monday carried 8 of the week's 11 lat sets
    ROW,
    // feet up from week 1 (round-4 coach QA: floor push-ups are too far
    // from failure for a man with strict ring dips to count as chest)
    {
      ex: 'elevated-pushup',
      reps: '12',
      logWeight: false,
      note: 'Twelve smooth on every round? Tap Swap for archer push-ups.',
      // earned, and his tap (2026-12-26): the swap stays until he undoes it
      alts: [
        {
          ex: 'archer-pushup',
          reps: '5/side',
          logWeight: false,
          note: 'Five a side, alternating. The first hip twist or sag ends the set.',
        },
      ],
    },
  ],
};
const MON_WODS = [
  WINGS,
  // B — a superset with real rest: the set can go closer to failure
  SET(
    'Row & Release',
    3,
    [
      ROW,
      { ex: 'hand-release-pushup', reps: '12', logWeight: false, note: PUSHUP_NOTE },
    ],
    { betweenSecs: 15, restSecs: 60 },
  ),
  // C — the push-ups go explosive (half chest credit, like every ballistic
  // press here); the row takes two more reps
  {
    mode: 'emom',
    name: 'Clap & Row',
    isPiece: true,
    formatLabel: 'EMOM',
    rounds: 3,
    changeoverSecs: 45,
    members: [
      {
        ex: 'power-pushup',
        reps: '6',
        fixedReps: true,
        logWeight: false,
        // explosive: a stiff, tired, short or unchecked morning drops it
        ballistic: true,
        note: 'Six fast ones — hands leave the floor. Stop the set when the pop fades.',
      },
      { ...ROW, reps: '12' },
    ],
  },
  // D — the same pair, reps stepping down each round: hardest while fresh
  // (a reduced day serves it flat — under the A name it then is)
  { ...WINGS, name: 'Wings Ladder', plainName: 'Wings', formats: ['emom-desc'] },
];

// TUESDAY, after the ring dips: lats, chest, triceps, biceps, rear delts —
// fifteen sets every week, in four shapes.
// THE PIKE PUSH-UP (2026-12-26): the week's overhead press, in for the diamonds
// two weeks in four (the EMOM and the giant set). Never in the for-time week:
// tired and raced, the back rounds to keep the hips up.
const PIKE = {
  ex: 'pike-pushup',
  reps: '8',
  logWeight: false,
  note: 'Hips high, knees soft, back flat. Stop a rep before your form breaks.',
  // shoulders cooked from the dips, or no head room: the diamonds it replaced
  alts: [{ ex: 'diamond-pushup', reps: '10', logWeight: false }],
};
const UPPER_EMOM = {
  mode: 'emom',
  name: 'Upper EMOM',
  isPiece: true,
  formatLabel: 'EMOM',
  rounds: 3,
  // the pulley is rigged during the dips — no walk to set it up
  changeoverSecs: 30,
  members: [
    { ex: 'lat-pulldown', reps: '10' },
    // push-ups for the band fly and diamond push-ups for the lying extension
    // (2026-12-02, his call: fewer "singular movements") — feet up (review):
    // floor push-ups sit too far from failure to count as chest
    { ex: 'elevated-pushup', reps: '12', logWeight: false, note: PUSHUP_NOTE },
    // palms up (review): the week's curls were hammer and reverse only
    { ex: 'supinated-curl', reps: '10' },
    PIKE,
    {
      ex: 'band-pull-apart',
      reps: '15',
      logWeight: false,
      note: 'Arms long, squeeze the shoulder blades. The band is the load knob.',
    },
  ],
};
const TUE_WODS = [
  UPPER_EMOM,
  // B — THE ENGINE WEEK: every movement here may legally go unpaced (no
  // row, no loaded lunge, nothing in OPEN_PACE_BANNED), so it runs for time
  // with a cardio station where the rest used to be
  {
    mode: 'fortime',
    name: 'Upper For Time',
    // a reduced day runs it on a clock (block.js `onClock`), under this name
    plainName: 'Upper Rounds',
    isPiece: true,
    rounds: 3,
    changeoverSecs: 30,
    members: [
      { ex: 'lat-pulldown', reps: '10' },
      { ex: 'hand-release-pushup', reps: '12', logWeight: false, note: PUSHUP_NOTE },
      { ex: 'hammer-curl', reps: '10' },
      {
        ex: 'diamond-pushup',
        reps: '10',
        logWeight: false,
        note: 'Elbows back, body one plank. The first hip sag ends the set.',
      },
      { ex: 'band-pull-apart', reps: '15', logWeight: false },
      {
        ex: 'shadow-boxing',
        secs: 30,
        logWeight: false,
        note: 'Thirty seconds, hands up, light feet — then straight into the next round.',
      },
    ],
  },
  // C — one giant set with real rest; chin-ups for the pulldown, a curl
  // that finishes as a press
  SET(
    'Upper Giant Set',
    3,
    [
      {
        ex: 'chin-up',
        reps: '5',
        logWeight: false,
        note: 'Strict, dead hang, palms toward you. Five clean — never a grinder.',
        alts: [{ ex: 'lat-pulldown', reps: '10' }],
      },
      { ex: 'curl-to-press', reps: '8' },
      { ex: 'elevated-pushup', reps: '12', logWeight: false, note: PUSHUP_NOTE },
      PIKE,
      { ex: 'band-pull-apart', reps: '15', logWeight: false },
    ],
    { betweenSecs: 10, restSecs: 60, changeoverSecs: 30 },
  ),
  // D — reps step down each round; reverse curls and kickbacks for the
  // supinated curl and the diamonds
  {
    mode: 'emom',
    name: 'Upper Ladder',
    plainName: 'Upper Flat',
    isPiece: true,
    formatLabel: 'EMOM',
    formats: ['emom-desc'],
    rounds: 3,
    changeoverSecs: 30,
    members: [
      { ex: 'lat-pulldown', reps: '10' },
      { ex: 'elevated-pushup', reps: '12', logWeight: false, note: PUSHUP_NOTE },
      { ex: 'reverse-curl', reps: '10' },
      { ex: 'db-kickback', reps: '12' },
      { ex: 'band-pull-apart', reps: '15', logWeight: false },
    ],
  },
];

// WEDNESDAY, after the front squat: quads, glutes and hamstrings. The cable
// leg curl stays in every version — the hamstrings sit at their weekly
// target exactly, and it is the only curl in the week.
const STEP_UP = {
  ex: 'box-step-up',
  reps: '8/leg',
  note: 'DBs at your sides, whole foot on the box. Drive through the top leg — the bottom foot just follows.',
  // the split squat it replaced, a tap away (no box to hand, or a day the old
  // one suits better)
  alts: [{ ex: 'db-split-squat', reps: '8/leg' }],
  amberEx: 'glute-bridge',
  amberReps: '12',
  amberNote: BRIDGE_NOTE,
};
// the cable leg curl (no sliders at home, 2026-10-10) — 10 a leg,
// reps-first climbs it to 13 before the stack moves
const LEG_CURL = { ex: 'cable-leg-curl', reps: '10/leg' };
// DBs AT THE SIDES (physio QA): the front squat already holds a rack — a
// second front-rack exercise loads the same sore mid-back twice
const STEP_UP_SET = (name, opts = {}) =>
  SET(name, 3, [STEP_UP, LEG_CURL], {
    betweenSecs: 15,
    // 60 s (2026-12-02, was 75): the step-up isn't spine-loaded, and a set a
    // leg, the curls and the rest still put its sets ~3:00 apart
    restSecs: 60,
    // the DBs are already out from the warm-up's bar squat — a short walk
    changeoverSecs: 30,
    ...opts,
  });
const WED_WODS = [
  STEP_UP_SET('Step-Up & Curl'),
  // B — reverse lunges, DBs at the sides: same quads, more glutes, stepping
  SET(
    'Lunge & Curl',
    3,
    [
      {
        ex: 'db-reverse-lunge',
        reps: '8/leg',
        amberEx: 'glute-bridge',
        amberReps: '12',
        amberNote: BRIDGE_NOTE,
        alts: [{ ex: 'db-split-squat', reps: '8/leg' }],
      },
      LEG_CURL,
    ],
    // 70 s: the lunge holds DBs (spine-loaded), so its sets stay 2:30 apart
    { betweenSecs: 15, restSecs: 70, changeoverSecs: 30 },
  ),
  // C — the step-ups on a clock: a minute and a half a station
  {
    mode: 'emom',
    name: 'Step-Up EMOM',
    isPiece: true,
    formatLabel: 'EMOM',
    intervalSecs: 90,
    rounds: 3,
    changeoverSecs: 30,
    // the curl gets 1:45 (review): reps-first climbs it to 13 a leg — 78 s
    // of work, inside 75% of the station only on the longer clock
    members: [STEP_UP, { ...LEG_CURL, intervalSecs: 105 }],
  },
  // D — the heavy week: fewer reps under more load, three seconds down. No
  // rep-out: a max set on loaded legs twenty minutes in is the grind the
  // 30-minute day exists to remove. Its metcon is never the thrusters
  STEP_UP_SET('Heavy Step-Ups', { formats: ['sets-heavy'], plainName: 'Step-Ups & Curls' }),
];

// THURSDAY, after the pull-ups: lats, upper back, rear delts, biceps,
// forearms, side delts. A hammer or reverse curl stays in every version —
// the forearms clear their target by one set and a half.
const BACK_EMOM_MEMBERS = [
  { ex: 'lat-pulldown', reps: '10' },
  { ex: 'chest-supported-row', reps: '10' },
  {
    ex: 'incline-y-raise',
    reps: '10',
    note: 'Chest on the bench, thumbs up, arms in a Y. Light — the rear delts tire fast.',
  },
  { ex: 'hammer-curl', reps: '10' },
  { ex: 'band-lateral-raise', reps: '15', logWeight: false, note: 'Strict, a beat at the top.' },
];
const BACK_EMOM = {
  mode: 'emom',
  name: 'Back EMOM',
  isPiece: true,
  formatLabel: 'EMOM',
  rounds: 3,
  changeoverSecs: 45,
  members: BACK_EMOM_MEMBERS,
};
const THU_WODS = [
  BACK_EMOM,
  // B — one giant set with real rest; reverse curls and DB laterals
  SET(
    'Back Giant Set',
    3,
    [
      BACK_EMOM_MEMBERS[0],
      BACK_EMOM_MEMBERS[1],
      BACK_EMOM_MEMBERS[2],
      { ex: 'reverse-curl', reps: '10' },
      { ex: 'db-lateral-raise', reps: '12', note: 'Strict, a beat at the top.' },
    ],
    // 30 s after the round: five different muscles in a row is already the
    // rest each one gets — the row comes round every ~3:30 (30-minute cap)
    { betweenSecs: 10, restSecs: 30, changeoverSecs: 30 },
  ),
  // C — THE ENGINE WEEK, in two parts: the rows can't go unpaced
  // (OPEN_PACE_BANNED), so they run on a clock first; the rest goes for time
  // (THU_ENGINE below) with high knees where the rest used to be
  {
    mode: 'emom',
    name: 'Row & Raise',
    isPiece: true,
    formatLabel: 'EMOM',
    rounds: 3,
    changeoverSecs: 30,
    members: [BACK_EMOM_MEMBERS[1], BACK_EMOM_MEMBERS[4]],
  },
  // D — reps step down each round
  { ...BACK_EMOM, name: 'Back Ladder', plainName: 'Back Flat', formats: ['emom-desc'] },
];
// the engine week's second half — a null sits the slot out the other weeks
const THU_ENGINE = [
  null,
  null,
  {
    mode: 'fortime',
    name: 'Back For Time',
    plainName: 'Back Rounds',
    isPiece: true,
    rounds: 3,
    changeoverSecs: 15,
    members: [
      BACK_EMOM_MEMBERS[0],
      BACK_EMOM_MEMBERS[2],
      BACK_EMOM_MEMBERS[3],
      {
        ex: 'high-knees',
        secs: 25,
        logWeight: false,
        note: 'Twenty-five seconds, knees to hip height — then straight into the next round.',
      },
    ],
  },
  null,
];

// FRIDAY, after the incline press: quads, glutes, chest — a lunge and a
// push-up in every version.
const FR_LUNGE = {
  ex: 'db-front-rack-lunge',
  reps: '8/leg',
  note: 'Right leg first — left matches its reps. Elbows up, step BACK. Upper back tiring? Rest the DBs on your shoulders between legs.',
  // amber (round-4 physio QA): a stiff morning takes the rack off the
  // mid-back — DBs at the sides, shorter range
  amberEx: 'db-split-squat',
  amberReps: '8/leg',
  amberNote: 'DBs at your sides, a shorter range, 3–4 reps left. Any back pull ends the set.',
  alts: [
    { ex: 'rfe-split-squat', reps: '8/leg' },
    { ex: 'db-split-squat', reps: '8/leg' },
  ],
};
// THE SINGLE-LEG BOX SQUAT (2026-12-26): the hard bodyweight squat, two weeks
// in four — the lunges keep the other two and their load. Nothing on the back,
// so a stiff morning may keep it, on a higher box.
const SL_SQUAT = {
  ex: 'single-leg-box-squat',
  reps: '6/leg',
  logWeight: false,
  intervalSecs: 90,
  note: 'Right leg first — left matches its reps. Three seconds down, touch the box, stand.',
  amberEx: 'box-squat',
  amberReps: '12',
  amberNote: 'Both legs, bodyweight, slow. Any back pull ends the set.',
  alts: [{ ex: 'db-reverse-lunge', reps: '8/leg' }],
};
const FRI_WODS = [
  // FRONT-RACK REVERSE LUNGES (2026-12-02, his call: the Bulgarian felt
  // static). 20 s between: the DBs go down, the feet go up on the box. 70 s
  // rest keeps the lunge (spine-loaded: a front rack) 2:30 apart. NO HEAVY
  // WEEK (review): slow heavy lowering the day before Saturday's turns
  SET(
    'Legs & Push-Ups',
    3,
    [FR_LUNGE, { ex: 'elevated-pushup', reps: '12', logWeight: false, note: 'Twelve smooth? Wear the backpack.' }],
    { betweenSecs: 20, restSecs: 70 },
  ),
  // B — on a clock: the single-leg squat gets a minute and a half (a leg
  // each), the push-ups a minute
  {
    mode: 'emom',
    name: 'Single-Leg EMOM',
    isPiece: true,
    formatLabel: 'EMOM',
    rounds: 3,
    changeoverSecs: 45,
    members: [
      SL_SQUAT,
      {
        ex: 'diamond-pushup',
        reps: '12',
        logWeight: false,
        note: 'Elbows back, body one plank. The first hip sag ends the set.',
      },
    ],
  },
  // C — DBs at the sides, the push-ups from a dead stop, the last set max
  SET(
    'Lunge & Release',
    3,
    [
      {
        ex: 'db-reverse-lunge',
        reps: '8/leg',
        amberEx: 'db-split-squat',
        amberReps: '8/leg',
        amberNote: 'An easy weight, a shorter range, 3–4 reps left. Any back pull ends the set.',
        alts: [{ ex: 'db-split-squat', reps: '8/leg' }],
      },
      { ex: 'hand-release-pushup', reps: '12', logWeight: false, note: PUSHUP_NOTE },
    ],
    // 70 s keeps the lunge (DBs in hand: spine-loaded) 2:30 apart. LAST SET
    // MAX: the push-ups' third round goes to a rep before form breaks (his
    // "somewhere I can put more effort", 2026-10-09) — the lunge never does
    { betweenSecs: 20, restSecs: 70, formats: ['sets-repout'] },
  ),
  // D — THE ENGINE WEEK: forty seconds of high knees closes every round
  {
    mode: 'emom',
    name: 'Legs & Lungs',
    isPiece: true,
    formatLabel: 'EMOM',
    rounds: 3,
    changeoverSecs: 45,
    members: [
      SL_SQUAT,
      { ex: 'elevated-pushup', reps: '12', logWeight: false, note: PUSHUP_NOTE },
      {
        ex: 'high-knees',
        secs: 40,
        logWeight: false,
        note: 'Forty seconds, knees to hip height, arms driving.',
      },
    ],
  },
];

export const DENSITY40_SESSIONS = [
  {
    id: 'd40-a1',
    name: 'Full Body I',
    freq: 'Mon · pull anchor',
    blurb:
      'Pull day. Strict pull-ups as an EMOM, three crisp reps a minute with laterals on the even minutes, the week’s one RDL while you’re fresh, then rows and push-ups — a different piece each week of the month.',
    blocks: [
      // a different warm-up each week, same job (round 3, his ask)
      { rotate: MON_WARMUPS },
      // PULL-UPS AS AN EMOM (2026-11-16, his call: "for every workout I can
      // only really do 3 sets max, unless it's a pure EMOM, so it's fine").
      // What wrecks him is sets taken near failure, not the number of sets:
      // the same reps in small sets, far from failure, recover far faster
      // (Morán-Navarro 2017: 6×5 vs 3×10 at the same load, a day or two
      // quicker). This was the one lift over his three-set cap — four sets of
      // 5–8 on E2M — and it is bodyweight, no setup, spine stacked: the lift
      // clusters suit best. Same eight minutes, 24–40 reps against the old
      // 20–32, and no minute ever near failure.
      ANCHOR(
        [
          {
            ex: 'pull-up-bw',
            reps: '3',
            intervalSecs: 60,
            // the rung is EARNED, a rep a minute at a time: every minute clean
            // at 3 → 4 a minute; at 4 → 5. Past 5 the pack is the lever.
            ladderCap: 5,
            // the pack, from week 9, is earned too: one Monday with every
            // minute at 5 — then 2.5 kg on and back to 3 a minute
            pack: { from: 9, top: 5, restart: 3 },
            note: 'Strict, dead-hang, zero swing. Three crisp reps, then rest the minute — never close to failure. A minute that falls short holds the rung.',
            // a pulldown EMOM is a cluster too: a moderate stack, five a minute
            // FAST FIRST (2026-12-26): the week's explosive pull, on the two
            // freshest minutes — same reps, same clock, still strict
            openRounds: 2,
            openNote:
              'FAST minute: pull as hard as you can, chest toward the bar, then lower slowly. No kip, no swing. Then rest the minute.',
            alts: [{ ex: 'lat-pulldown', reps: '5' }],
            // the side delts ride the EVEN minutes — four sets, as before
            pair: {
              ex: 'db-lateral-raise',
              reps: '12',
              // 15 s holds five strict reps; the laterals end ~0:45, leaving
              // a real changeover back to the bar
              at: 15,
              every: 2,
              note: 'Right after the pull-ups, every other minute. Strict, a beat at the top.',
            },
          },
        ],
        // eight one-minute clusters count as four hard sets in the volume
        // audit (lats hold 10 a week) — see `cluster` in ANCHOR
        { warmupRounds: 0, sets: 8, cluster: true },
      ),
      // THE ONE HINGE DAY (2026-10-10, both final reviews): the RDL comes
      // before the shoulder work — fresh grip, fresh back — and it is the
      // week's only RDL. Its load moves on its own rule (main.js): only on a
      // Good morning, only with ≥2 reps left last time, at most every other
      // week. On an amber morning it becomes a glute bridge.
      HINGE_RAMP,
      // THE 30-MINUTE DAY (2026-12-02): the hinge runs alone on a
      // two-and-a-half-minute clock — IRON RULE 2's 2:30 floor, an 8-rep set
      // leaves ~2:00 of rest — and the superset's walk-and-wait time goes. The
      // calf raises left with the "singular movements" (his call, same day):
      // the jumps, pogo hops and suicides train the calves now. Fixed reps,
      // never heavy or maxed: the hinge is back medicine first.
      {
        mode: 'emom',
        name: 'Hinge',
        isPiece: true,
        formatLabel: 'E2:30',
        intervalSecs: 150,
        rounds: 3,
        changeoverSecs: 30,
        members: [
          HINGE('Never a grind — the load moves only when the app says so.'),
        ],
      },
      // THE FINISH: a different rows-and-push-ups piece each week of the
      // month (the four-week loop, above)
      { rotate: MON_WODS },
    ],
  },
  {
    // TUESDAY (2026-12-02, his call: "if this is how short my workouts are I
    // can easily do this every day" — the Back & Hips day became a training
    // day; its medicine moved to Night Back, rehab.js). The dips moved here
    // from Friday, first and fresh: a 5–8 rep skill lift that round-3 QA said
    // can't come after thirty minutes of work.
    id: 'd40-tue',
    name: 'Dips & Arms',
    freq: 'Tue · dips anchor',
    blurb:
      'Upper day. Ring dips with laterals in their rest, then lats, chest, arms and rear delts — an EMOM, a for-time week, a giant set or a ladder, a different one each week — then the Pallof press. Nothing loads the back.',
    blocks: [
      { rotate: TUE_WARMUPS },
      // two minutes a set: bodyweight, spine stacked — E2M clears the floor
      ANCHOR(
        [
          {
            ex: 'ring-dip',
            reps: '5',
            weekReps: DIP_WEEK_REPS,
            note: 'Can’t get every rep clean? Do the rest as 3-second lowering-only reps.',
            alts: [{ ex: 'elevated-pushup', reps: '12', logWeight: false }],
            pair: {
              ex: 'db-lateral-raise',
              reps: '12',
              at: 40,
              note: 'Right after the dips. Strict, a beat at the top — then rest.',
            },
          },
        ],
        { warmupRounds: 0, intervalSecs: 120 },
      ),
      // the upper piece — a different one each week of the month
      { rotate: TUE_WODS },
      // anti-rotation, two sets of 8 a side — a short day lets it sit out
      PALLOF,
    ],
  },
  {
    id: 'd40-b1',
    name: 'Full Body II',
    freq: 'Wed · squat anchor',
    blurb:
      'Leg day. The front squat, then step-ups or lunges with cable leg curls — a different piece each week — and a four-minute metcon that changes every week too.',
    blocks: [
      // a different warm-up each week, same job (round 3, his ask)
      { rotate: WED_WARMUPS },
      // THE POWER BLOCK LEFT (2026-12-02, the 30-minute day): it was the
      // fifth block. Friday's jumps and Saturday's suicides carry the week's
      // speed work; the hang clean stays in the library.
      ANCHOR([
        {
          ex: 'front-squat',
          reps: '5',
          // THE MORNING RULE (2026-12-02, review): BLOCK-01 §5 says the
          // front squat wants ~60 min upright — "up under 1 hr" serves the
          // DB split squat, the same swap a stiff morning makes
          morning: true,
          // 2:30 still clears the rest floor: a ~20 s set leaves 2:10
          intervalSecs: 150,
          // the build round's two light sets fit two minutes (2026-12-02:
          // the 30-minute cap)
          warmupIntervalSecs: 120,
          note: '2–4 reps left in the tank, every set. A grinding rep ends the set.',
          warmupNote:
            'Build round: ~50% ×5, then ~70% ×3 — working weight next round.',
          // a stiff-back morning swaps to the split squat: the front rack
          // also loads a sore mid-back
          amberEx: 'db-split-squat',
          amberReps: '6/leg',
          amberNote:
            'DBs at your sides, an easy weight, 3–4 reps left. Any back pull ends the set.',
          alts: [{ ex: 'db-split-squat', reps: '6/leg' }],
        },
      ]),
      // WEIGHTED STEP-UPS (2026-12-02, his call: the split squats felt
      // static — "I'm used to dynamic, functional movements"), now one of four
      // leg pieces, a different one each week of the month
      { rotate: WED_WODS },
      // THE METCON (2026-10-11, his ask: "are we missing metcons?" — the
      // week's only required one was a 4-minute Tabata). A rotating 4–8
      // minute piece closes the leg day, CrossFit-style: AMRAP, EMOM, a
      // descending for-time, a Tabata — a different format every week.
      // Regular movements only, nothing loaded on the spine, nothing that
      // flexes it under fatigue (push-ups end at the first hip sag, step-ups
      // stay upright). Saturday's sprints never share a movement with it.
      // `morning` (2026-12-02): with the thruster and the burpee in the pool,
      // the whole slot sits out in the first waking hour
      { finisher: true, conditioning: true, morning: true, rotate: WED_METCON_WEEKS },
    ],
  },
  {
    // THURSDAY (2026-12-02, his call: "ok if we fill up Thursday" — the
    // upper volume is the goal). The second pull day: the pull-ups moved here
    // from Friday (same weekly rep climb), so Thursday pulls and Friday's
    // incline press stays fresh. No pressing, nothing loads the back.
    id: 'd40-thu',
    name: 'Back & Shoulders',
    freq: 'Thu · pull-up anchor',
    blurb:
      'Second pull day. Strict pull-ups with laterals in their rest, then pulldowns, rows, raises and curls — an EMOM, a giant set, a for-time week or a ladder — then the three core holds. Nothing loads the back.',
    blocks: [
      { rotate: THU_WARMUPS },
      ANCHOR(
        [
          {
            ex: 'pull-up-bw',
            reps: '4',
            weekReps: PULLUP_WEEK_REPS,
            note: 'Strict, dead-hang, zero swing. A rep under Monday’s ladder, at bodyweight all block.',
            alts: [{ ex: 'lat-pulldown', reps: '8' }],
            // the side delts ride the pull-ups' rest, like Monday's
            pair: {
              ex: 'db-lateral-raise',
              reps: '12',
              at: 40,
              note: 'Right after the pull-ups. Strict, a beat at the top — then rest.',
            },
          },
        ],
        { warmupRounds: 0, intervalSecs: 120 },
      ),
      // the back piece — a different one each week of the month; the
      // engine week adds a for-time half
      { rotate: THU_WODS },
      { rotate: THU_ENGINE },
      // THE CORE HOLDS (2026-12-02, review): one of each, so the trunk work
      // runs Thursday and Saturday whether or not Night Back happens — it is
      // optional, and the back work that depended on it fading out is the
      // November lesson. Phase-stepped like Night Back's.
      hollow(1, 30, null, CORE_CAP('mcgill-curlup')),
      side(1, 30, { 2: 40, 3: 45 }),
      bird(1, 30, null),
    ],
  },
  {
    id: 'd40-c1',
    name: 'Full Body III',
    freq: 'Fri · press anchor',
    blurb:
      'Press day. Jumps and bounds, the incline press with laterals in its rest, then single-leg work and push-ups while the legs are fresh — a different piece each week. No hinge today: Monday has it.',
    blocks: [
      // a different warm-up each week, same job (round 3, his ask)
      { rotate: FRI_WARMUPS },
      // JUMPS (coach QA: "athleticism is one block a week"): max-intent broad
      // jumps and the program's only side-to-side power — unloaded, forced
      // rest, stopped while still springy. Kept 2026-11-03 when Wednesday's
      // went to the DB clean (his call: "actually pretty fun").
      {
        mode: 'emom',
        name: 'Jumps',
        isPiece: true,
        ballistic: true,
        prime: true, // a short day spends these minutes first
        // a 45 s clock (round-3 plan QA): each movement gets 90 s to its next
        // set. TWO ROUNDS since 2026-12-02 — the 30-minute day; the contacts
        // still grow by phase
        rounds: 2,
        intervalSecs: 45,
        changeoverSecs: 20,
        members: [
          {
            ex: 'broad-jump',
            reps: '3',
            // the contacts grow by phase (round-4 coach QA), the clock doesn't
            phaseReps: { 3: '4' },
            logWeight: false,
            fixedReps: true,
            note: 'Near-max, stick every landing. Remember your best: the app asks after. Weeks 1–2 at about 80%, learn the landing first.',
          },
          {
            ex: 'skater-bound',
            reps: '3/side',
            phaseReps: { 2: '4/side', 3: '4/side' },
            logWeight: false,
            fixedReps: true,
            note: 'Bound sideways, stick each landing on one leg for a beat.',
          },
        ],
      },
      ANCHOR(
        [
          {
            ex: 'incline-db-press',
            reps: '8',
            intervalSecs: 150,
            warmupNote:
              'Build round: ~50% ×8, then ~75% ×3 — working weight next round.',
            alts: [
              { ex: 'db-floor-press', reps: '8' },
              { ex: 'floor-press', reps: '6' },
            ],
            // the side delts ride the press's rest (round 3) — the cable
            // lateral left Legs & Back for it, two minutes back on Friday
            pair: {
              ex: 'db-lateral-raise',
              reps: '12',
              at: 50,
              note: 'Right after the press. Strict, a beat at the top — then rest.',
            },
          },
        ],
      ),
      // LEGS RIGHT AFTER THE PRESS (2026-11-10, his call: "I'd rather have big
      // compounds at the start … so I do them with the highest energy").
      // A different legs-and-push-ups piece each week of the month.
      { rotate: FRI_WODS },
      // (the dips, pull-ups and calves left Friday on 2026-12-02: the dips
      // open Tuesday, the pull-ups open Thursday, the calves ride Monday's
      // hinge and Thursday's pull-ups)
    ],
  },
  {
    // SATURDAY (2026-12-02): the Back & Hips day became a training day. The
    // suicides replace the sprints (his call), and the back extensions, the
    // carries and the leg raises stay where the physio QA put them — the
    // extensions Saturday only, never the morning after Monday's RDL. The
    // openers and the folds moved to Night Back (rehab.js).
    // THE SKIP DAY (2026-12-02, his call): the one day a busy week may drop.
    // It is the only day without a main lift, and the audited week proves
    // every target without it except forearms, which keep the MEV floor
    // (verify-program.mjs, SKIP_WEEK_SHORT). A busy Saturday moves to Sunday
    // first — the calendar opens any day's session — and the streak walks
    // past a missed one (REST_WEEKDAYS).
    id: 'd40-sat',
    name: 'Suicides & Carries',
    freq: 'Sat · conditioning · the skip day',
    skippable: true,
    blurb:
      'Conditioning day. A short core primer, suicides on a 75-second clock — three weeks in four with a partner move every other round (rain: high knees or shadow boxing) — carries, back extensions and leg raises. The one day you can skip: busy Saturday, do it Sunday; miss both and the week still hits its targets.',
    // the conditioning day: no heavy lift to anchor it — the suicides are its
    // main piece, the back extensions its strength work
    noAnchor: true,
    blocks: [
      { rotate: SAT_WARMUPS },
      // the trunk switched on before the runs — not tired
      ...CORE_PRIMER,
      // `ballistic` + `finisher`: a stiff, short-night or short morning
      // skips them, exactly as it skipped the sprints
      {
        finisher: true,
        conditioning: true,
        ballistic: true,
        rotate: Array.from({ length: 12 }, (_, w) => SUICIDES(w)),
      },
      // CARRIES BEFORE THE EXTENSIONS (review, 2026-12-02): every carry
      // starts with a pickup, and a pickup wants fresh back extensors
      { ...FARMER_CARRY, finisher: true },
      { ...SUITCASE_CARRY, finisher: true },
      BACK_EXTENSION,
      // a flexed-pelvis move sits out in the first waking hour
      { ...LEG_RAISE, cast: true, morning: true },
    ],
  },
];

// ── BENCHMARKS (BLOCK-01, 2026-08-07) ───────────────────────────────────────
// Three tests, three time domains, three retest cadences. See BLOCK-01.md §4
// for the full rationale; the short version:
//
// ONE BENCHMARK IS NOT A FITNESS SCORE. Grace (~3 min) is 77% explained by
// whole-body strength; Fight Gone Bad (17 min) is 59–72% explained by aerobic
// measures; Cindy (20 min) had NO significant physiological predictors at all
// — a long AMRAP is not automatically an engine test, it can just be a pacing
// test. So: a maximal test, a self-terminating test, and a cheap low-noise
// submaximal test that catches the trend between them.
//
// EVERY MOVEMENT HERE FAILS SOMEWHERE THAT ISN'T THE SPINE — step-ups fail at
// the legs and lungs with an upright torso, carries fail at the grip, push-ups
// fail at the chest with the hips sagging into extension. There is no rep in
// any of these where fatigue produces loaded lumbar flexion. That is the whole
// design: a test you cannot safely max on is not a test.
//
// All three are morning-safe. The morning rule is about BENDING, not load —
// overnight the discs superhydrate, which makes them stiffer in compression
// but more vulnerable in bending. Axial load on a neutral spine is exactly
// what a morning disc handles best.
//
// Retest cadence is set by noise, not enthusiasm. Fight Gone Bad's SEM is 6%
// — the only published noise floor for a metcon — so a hard test needs a long
// gap to beat measurement error, while the submaximal test can run monthly.
export const BENCHMARK_SESSIONS = [
  {
    id: 'bm-three',
    name: 'The Three',
    freq: 'Week 1 + 6 + 12',
    benchmark: true,
    scoreType: 'rounds',
    blurb:
      'Twenty minutes, three movements, no equipment to set up. As many rounds as you can hold together.',
    note: 'Pace it — this is won in the last five minutes, not the first five. Break the push-ups BEFORE you have to.',
    blocks: [
      {
        mode: 'amrap',
        name: 'The Three',
        capSecs: 1200,
        members: [
          { ex: 'pull-up-bw', reps: '5' },
          { ex: 'push-up', reps: '10' },
          { ex: 'box-squat', reps: '15' },
        ],
        note: 'Strict pull-ups only — no kip, ever. Squats TOUCH the box every rep.',
      },
    ],
  },
  {
    id: 'bm-descent',
    name: 'Descent',
    freq: 'Week 1 + 6 + 12',
    benchmark: true,
    scoreType: 'time',
    blurb:
      'Twenty-one, fifteen, nine. Squats and push-ups, for time. Short, nasty, over in about five minutes.',
    note: 'A different engine than The Three: this one is a sprint, and a 20-min AMRAP will not tell you how you would do here.',
    blocks: [
      {
        mode: 'fortime',
        name: 'Descent',
        repScheme: [21, 15, 9],
        members: [
          { ex: 'box-squat', logWeight: false },
          { ex: 'push-up', logWeight: false },
        ],
      },
    ],
  },
  {
    id: 'bm-control',
    name: 'The Control',
    freq: 'Every 4 weeks',
    benchmark: true,
    scoreType: 'hr',
    blurb:
      'Three minutes of steady step-ups, then stand still and read your pulse a minute later. The cheapest honest signal you have.',
    // Grounded in the YMCA / Queen\'s College step tests (reliability 0.92).
    // Deliberately NOT using their VO2max formulas — the box height won\'t
    // match theirs, so the normative equations don\'t apply. This is a
    // within-person tracker: same box, same cadence, same pack, same time of
    // day. Improving recovery HR at identical work is a clean read on cardiac
    // fitness, and unlike a max test it isn\'t confounded by how much grit you
    // had that morning. It is also the ONLY test here sensitive enough to show
    // a change inside four weeks — the other two need 8-12 to beat their noise.
    note: 'Same box, same pack, same time of day, every time — or the number means nothing.',
    blocks: [
      {
        ex: 'box-step-up',
        mode: 'hold',
        sets: 1,
        holdSecs: 180,
        phase: 'STEADY',
        note: 'Steady metronome pace, whole foot on the box, torso tall. Not a sprint — the pace is fixed so the score is your heart, not your effort.',
      },
      {
        ex: 'box-step-up',
        mode: 'hold',
        sets: 1,
        holdSecs: 60,
        phase: 'STAND STILL',
        note: 'Stand still. At the beep, take your pulse for 15s and multiply by 4 — that is your score. Lower is fitter.',
      },
    ],
  },
];

export const getBenchmark = (id) =>
  BENCHMARK_SESSIONS.find((s) => s.id === id) || null;

export const getProgramSession = (id) =>
  DENSITY40_SESSIONS.find((s) => s.id === id) || null;

// ── The week template (TRAINING.md "week at a glance") ───────────────────────
// Index = JS getDay() (0=Sun … 6=Sat). A 'lift' with a `session` is pinned to
// that exact day; a bare 'lift' falls back to the rotating queue.
// 'walk'/'engine' are manual mark-done items.
//
// SIX SHORT DAYS (2026-12-02, his call: "if this is how short my workouts
// are I can easily do this every day"). Every day is 30 minutes at most, in
// the CrossFit shape he asked for — warm-up, strength, main piece, finish —
// and the Back & Hips days became training days, their medicine moved to
// Night Back (rehab.js), a fixed routine for any night, aimed at five (four until 2026-12-08):
//
//   Mon pull + hinge · Tue dips & arms · Wed legs · Thu back & shoulders ·
//   Fri press + legs · Sat suicides & carries · SUN REST
//
// The 2026-11-10 lesson still stands — six training days at ~272 min/week
// broke him. This week is ~170 min, Tuesday and Thursday load nothing on
// the spine, and Sunday is a real rest day. ROLLBACK RULE (agreed): if
// Thursday gets skipped two weeks running, or the anchors stall twice in a
// row, Thursday goes back to rest. (Saturday left the rule the same day: it
// became the planned skip day — skipping it is the plan, not a warning.)
//
// Sunday and the skip day don't break the streak (REST_WEEKDAYS, streak.js);
// a Saturday done is still a day trained. Night Back is
// not on this calendar: it is the evening's optional item (main.js), and the
// audited week proves every volume target without it.
export const WEEK_PLAN = [
  /* Sun */ [{ type: 'walk' }],
  /* Mon */ [{ type: 'lift', session: 'd40-a1' }],
  /* Tue */ [{ type: 'lift', session: 'd40-tue' }],
  /* Wed */ [{ type: 'lift', session: 'd40-b1' }],
  /* Thu */ [{ type: 'lift', session: 'd40-thu' }],
  /* Fri */ [{ type: 'lift', session: 'd40-c1' }],
  /* Sat */ [{ type: 'lift', session: 'd40-sat' }],
];

// The days a busy week may drop — Saturday's conditioning day (2026-12-02).
export const SKIPPABLE_SESSIONS = new Set(
  DENSITY40_SESSIONS.filter((s) => s.skippable).map((s) => s.id),
);

// The planned rest days — a weekday with no required session on it. A missed
// rest day is the plan working, so the streak walks straight past it; so is
// a missed skip day.
const OPTIONAL_REST = new Set(['sunday']);
export const REST_WEEKDAYS = WEEK_PLAN.map((items, day) =>
  items.some(
    (i) =>
      (i.type === 'lift' && !SKIPPABLE_SESSIONS.has(i.session)) ||
      (i.type === 'rehab' && !OPTIONAL_REST.has(i.session)),
  )
    ? -1
    : day,
).filter((d) => d >= 0);

