// Exercise-name → displayed muscle group resolution — pure, no DOM.
// The Home muscle-status row, Quick Start chips, and the rest-day suggestion
// all resolve through HERE, so an exercise the DB doesn't know by exact name
// (the whole guided program, for a start) still lands in a displayed group.

// Explicit map for every program.js / rehab.js exercise name. Kept by hand:
// these names are ours, so exactness is cheap and unambiguous.
export const MUSCLE_ALIASES = {
  // program.js — Density 40
  'Weighted Pull-Up': 'Back',
  'Strict Pull-Up': 'Back',
  'Lat Pulldown': 'Back',
  '1-Arm Cable Row': 'Back',
  'Chest-Supported DB Row': 'Back',
  'Ring Row': 'Back',
  'Rope Face Pull': 'Shoulders',
  'Band Pull-Apart': 'Shoulders',
  'DB Lateral Raise': 'Shoulders',
  'Cable Lateral Raise': 'Shoulders',
  'Band Lateral Raise': 'Shoulders',
  'Front Squat': 'Legs',
  'Heavy DB Split Squat': 'Legs',
  'Rear-Foot-Elevated Split Squat': 'Legs',
  'Barbell Floor Press': 'Chest',
  'DB Floor Press': 'Chest',
  '30° Incline DB Press': 'Chest',
  'DB Bench Press': 'Chest',
  'Feet-Elevated Push-Up': 'Chest',
  'Ring Dip': 'Chest',
  'DB Calf Raise': 'Legs',
  'Slider Leg Curl': 'Legs',
  'Lying DB Triceps Extension': 'Triceps',
  'Incline Y-Raise': 'Shoulders',
  'Low-to-High Band Fly': 'Chest',
  '1-Arm Low-Cable Fly': 'Chest',
  'Rope Pushdown': 'Triceps',
  'Overhead Rope Extension': 'Triceps',
  'DB Hammer Curl': 'Biceps',
  'DB Supinated Curl': 'Biceps',
  'DB Reverse Curl': 'Biceps',
  'DB Wrist Curl': 'Biceps',
  'Reverse Wrist Curl': 'Biceps',
  'Suitcase Carry': 'Core',
  'Farmer Carry': 'Core',
  // CrossFit movements + cardio stations (2026-08-10). The cardio ones all
  // display as Legs except the crawl — nobody thinks of a bear crawl as a leg
  // day, and the muscle row should agree with them.
  'DB Push Press': 'Shoulders',
  'DB Hang Power Snatch': 'Shoulders',
  'DB Front-Rack Reverse Lunge': 'Legs',
  'Bear Crawl': 'Core',
  'Jumping Jack': 'Legs',
  'Shadow Boxing': 'Shoulders',
  'DB Kickback': 'Triceps',
  'Diamond Push-Up': 'Triceps',
  'DB Hang Clean & Press': 'Shoulders',
  'DB Hang Power Clean': 'Legs',
  'Reverse Lunge': 'Legs',
  'High Knees': 'Legs',
  Sprint: 'Legs',
  Suicides: 'Legs',
  'DB Thruster': 'Legs',
  Burpee: 'Legs',
  'Hand-Release Push-Up': 'Chest',
  'Archer Push-Up': 'Chest',
  'Pike Push-Up': 'Shoulders',
  'Single-Leg Box Squat': 'Legs',
  'DB Curl to Press': 'Biceps',
  'Strict Chin-Up': 'Back',
  'DB Reverse Lunge': 'Legs',
  'Lateral Shuffle': 'Legs',
  'Cable Leg Curl': 'Legs',
  'Skater Bound': 'Legs',
  // BLOCK-01 benchmark movements
  'Box Step-Up': 'Legs',
  'Box Squat': 'Legs',
  'Push-Up': 'Chest',
  // rehab.js
  'Cat-Camel': 'Core',
  'Seated Good Morning': 'Legs',
  'T-Spine Reach': 'Back',
  'Pogo Hop': 'Legs',
  'Broad Jump': 'Legs',
  'Explosive Push-Up': 'Chest',
  'Romanian Deadlift': 'Legs',
  'Glute Bridge': 'Legs',
  'Glute Kickback': 'Legs',
  'Single-Leg Bridge': 'Legs',
  'Dead Hang': 'Back',
  'McGill Curl-Up': 'Core',
  'Side Plank': 'Core',
  'Bird Dog': 'Core',
  'Hollow Hold': 'Core',
  'Lying Leg Raise': 'Core',
  'Pallof Press': 'Core',
  'Hamstring Stretch': 'Legs',
  'Hip Flexor Stretch': 'Legs',
  // rehab.js — Lower Back & Hips. The hip work all displays as Legs; only the
  // three trunk movements are Core/Back, which is what the muscle row wants.
  'Hip Internal Rotation': 'Legs',
  'Hip Airplane': 'Legs',
  'Side Hip Abduction': 'Legs',
  'Side Hip Adduction': 'Legs',
  'Hip Flexor Lift': 'Legs',
  'QL Plank': 'Core',
  Plank: 'Core',
  'Back Extension': 'Back',
  'Wall Groin Stretch': 'Legs',
  '90/90 Push Up': 'Legs',
  'Couch Stretch': 'Legs',
  'Elephant Walk': 'Legs',
};

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/\bdb\b/g, 'dumbbell')
    .replace(/\bbb\b/g, 'barbell')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// Resolve to a displayed group or null. `db` is EXERCISES_DB.
export function resolveMuscleGroup(exName, db) {
  if (!exName) return null;
  if (MUSCLE_ALIASES[exName]) return MUSCLE_ALIASES[exName];
  const exact = db.find((e) => e.name === exName);
  if (exact?.group) return exact.group;
  const n = norm(exName);
  const fuzzy = db.find((e) => norm(e.name) === n);
  if (fuzzy?.group) return fuzzy.group;
  // Olympic/compound groups fold into their dominant displayed group.
  const aliasFuzzy = Object.keys(MUSCLE_ALIASES).find((k) => norm(k) === n);
  if (aliasFuzzy) return MUSCLE_ALIASES[aliasFuzzy];
  return null;
}

// Which history entries count for muscle recency: strength always; rehab only
// through its LOGGED exercises (the RDL — timed holds don't claim a group).
export function loggedExercisesOf(entry) {
  if (!entry?.exercises) return [];
  if (entry.type === 'strength') return entry.exercises;
  if (entry.type === 'rehab') {
    return entry.exercises.filter((ex) => ex.logs?.length);
  }
  return [];
}
