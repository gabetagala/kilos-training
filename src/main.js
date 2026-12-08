import './muteAutomation.js'; // must run before any audio is created
import {
  COACHES_DATA,
  EXERCISES_DB,
  FAMOUS_WODS,
  LEGENDS_DATA,
  MUSCLES,
  SHUFFLE_PLANS,
} from './data.js';
import { initMonitoring, reportError } from './monitoring.js';
import {
  EQUIPMENT_TIERS,
  getActiveProfile,
  getProfile,
  resolveExercise,
  saveProfile,
} from './personalization.js';
import { buildShareData, renderShareCard } from './shareCard.js';
import {
  ACTIVE_SYNC_KEY,
  deleteAccount,
  getSession,
  hasPendingSync,
  isConfigured,
  mergeEnded,
  pullAndMerge,
  pushData,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  supabase,
} from './supabase.js';
import { announceCue, TTS_ONLY } from './workout/announce.js';
import {
  compareBenchmark,
  formatBenchmarkScore,
  scoreFromRun,
} from './workout/benchmark.js';
import {
  applyAmber,
  applyTired,
  applyNoFolds,
  applyUnchecked,
  hasDose,
  hasMorningWork,
  applyFormats,
  applyPhase,
  applyRamp,
  applyShort,
  BLOCK_WEEKS,
  blockState,
  currentWeek,
  isDeloadCheckpoint,
  PHASE_NAMES,
  phaseOf,
  phaseSwaps,
  RAMP_WEEKS,
  rampWeek,
  rawWeek,
  restartStartISO,
  rotationWeek,
  TEST_WEEKS,
  testsForWeek,
  weekStart,
} from './workout/block.js';
import { addCheckin, bodyKgAsOf, checkinStatus } from './workout/checkin.js';
import {
  comebackAdvice,
  daysSince,
  lastSessionDate,
} from './workout/comeback.js';
import { FORM_CUES, pickFormCue } from './workout/formCues.js';
import { loggedExercisesOf, resolveMuscleGroup } from './workout/muscles.js';
import {
  BENCHMARK_SESSIONS,
  DENSITY40_SESSIONS,
  getBenchmark,
  getProgramSession,
  PROGRAM_EXERCISES,
  REST_WEEKDAYS,
  WEEK_PLAN,
} from './workout/program.js';
import {
  allRepsMet,
  bestE1RM,
  estimate1RM,
  estimateKcal,
  rampWeight,
  REPS_FIRST,
  suggestRepsFirst,
  repTargetTop,
  suggestNextWeight,
} from './workout/progression.js';
import {
  buildStepQueue,
  estimateSessionMins,
  estimateSessionSecs,
  getRehabSession,
  nextWorkLabel,
  REHAB_EXERCISES,
  REHAB_SESSIONS,
  sessionBlocks,
  sessionOverview,
  sessionVariantCount,
  tempoStateAt,
  variantLabel,
} from './workout/rehab.js';
import { PROGRAM_DEMOS, REHAB_DEMOS } from './workout/rehabDemos.js';
import { currentStreak, longestStreak } from './workout/streak.js';
import { NUM_SLUGS, tempoBeatSlug } from './workout/tempoCues.js';
import { mayInterject, ttsWindowMs } from './workout/voiceMic.js';
import { OPTIONAL_SESSIONS } from './workout/volume.js';

// ─── STORAGE ──────────────────────────────────────────────────────────────────
const get = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null');
  } catch {
    return null;
  }
};
// Local calendar-day key — THE week/day identity everywhere (strip, plan,
// check-ins). One definition so Home and Program can never disagree again.
const dateKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// PR tiles are tiny — but truncating to the LAST word turns "Romanian
// Deadlift" into a conventional-deadlift claim. Curated names for the
// program lifts; ambiguous last words keep their qualifier.
const PR_SHORT_NAMES = {
  'Romanian Deadlift': 'ROMANIAN DL',
  'Front Squat': 'FRONT SQUAT',
  'Barbell Floor Press': 'FLOOR PRESS',
  'DB Floor Press': 'DB FLOOR PRESS',
  'Weighted Pull-Up': 'WTD PULL-UP',
  'Strict Pull-Up': 'PULL-UP',
  '30° Incline DB Press': 'INCLINE DB',
};
const PR_AMBIGUOUS = new Set([
  'squat',
  'press',
  'deadlift',
  'row',
  'curl',
  'raise',
  'pulldown',
  'bridge',
]);
function prShortName(name) {
  if (PR_SHORT_NAMES[name]) return PR_SHORT_NAMES[name];
  const words = String(name).trim().split(/\s+/);
  const last = words[words.length - 1];
  if (words.length >= 2 && PR_AMBIGUOUS.has(last.toLowerCase())) {
    return `${words[words.length - 2]} ${last}`;
  }
  return last;
}

const set = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};

// Escape user-entered text before it goes into innerHTML — custom workout / WOD
// names can contain <, >, & and would otherwise break layout or inject markup.
const escapeHtml = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );

// ─── PERSISTENCE KEYS ────────────────────────────────────────────────────────
const ACTIVE_STATE_KEY = 'kilos-active-state';

function saveActiveState() {
  if (!activeWorkout) {
    try {
      localStorage.removeItem(ACTIVE_STATE_KEY);
    } catch {}
    return;
  }
  set(ACTIVE_STATE_KEY, {
    activeWorkout,
    currentExIdx,
    currentSetIdx,
    workoutStartTime,
    totalWeightMoved,
    sessionSets,
    cfCurrentRound,
    cfRoundsCompleted,
    cfRoundLog,
    cfMovementsDone: [...cfMovementsDone],
    // Rest/work timer snapshot — so a mid-rest refresh restores the live
    // countdown (fast-forwarded by real elapsed time), not just the workout.
    timerRunning,
    timerPhase,
    timerTotal,
    timerSeconds,
    cardioElapsed,
    timerSavedAt: Date.now(),
  });
}

function loadActiveState() {
  const s = get(ACTIVE_STATE_KEY);
  if (!s?.activeWorkout) return false;
  // Schema guard: a drifted or corrupt snapshot must not brick boot — a
  // strength workout without a real exercises array can't render.
  const w = s.activeWorkout;
  if (
    !CF_TYPES.has(w.type) &&
    w.type !== 'cardio' &&
    !Array.isArray(w.exercises)
  ) {
    return false;
  }
  activeWorkout = s.activeWorkout;
  currentExIdx = s.currentExIdx || 0;
  currentSetIdx = s.currentSetIdx || 0;
  workoutStartTime = s.workoutStartTime || Date.now();
  totalWeightMoved = s.totalWeightMoved || 0;
  sessionSets = s.sessionSets || 0;
  cfCurrentRound = s.cfCurrentRound || 0;
  cfRoundsCompleted = s.cfRoundsCompleted || 0;
  cfRoundLog = s.cfRoundLog || [];
  cfMovementsDone = new Set(s.cfMovementsDone || []);
  // Stash the timer snapshot; restoreTimer() replays it once the active
  // screen has rendered (it needs the #ring-time DOM to exist).
  _pendingTimer =
    s.timerRunning || s.timerTotal > 0 || s.cardioElapsed > 0
      ? {
          running: !!s.timerRunning,
          phase: s.timerPhase || 'work',
          total: s.timerTotal || 0,
          seconds: s.timerSeconds || 0,
          cardioElapsed: s.cardioElapsed || 0,
          savedAt: s.timerSavedAt || Date.now(),
        }
      : null;
  return true;
}

// ─── STATE ────────────────────────────────────────────────────────────────────
let activeWorkout = null;
let currentExIdx = 0;
let currentSetIdx = 0;
let timerInterval = null;
let timerSeconds = 0;
let timerTotal = 0;
let timerPhase = 'work';
let timerRunning = false;
let _pendingTimer = null; // timer snapshot from a restored session (see restoreTimer)
let workoutStartTime = null;
let totalWeightMoved = 0;
let sessionSets = 0;
let buildExercises = [];
let selectedMuscles = [];
let selectedShuffleMuscle = null;
let buildMode = 'strength'; // 'strength' | 'cardio' | 'crossfit'
let newPRsThisSession = [];
let exSearchMode = 'add'; // 'add' | 'swap'
let timerHiddenAt = null;
let lastFinishedWorkout = null;
let lastFinishedEntry = null;

// ── Share card state ──────────────────────────────────────────────────────────
let currentShareData = null;
let currentShareStyle = 'editorial';
let currentShareColor = '#FFFFFF';
let currentShareBgImage = null;

// ── CrossFit build state ──────────────────────────────────────────────────────
let cfFormat = 'emom'; // 'emom' | 'amrap' | 'rounds' | 'fortime'
let cfMovements = []; // [{name, reps}]

// ── CrossFit active state ─────────────────────────────────────────────────────
let cfCurrentRound = 0;
let cfRoundsCompleted = 0;
let cfMovementsDone = new Set(); // indices complete in current round
let cfRoundLog = []; // [bool] one per EMOM round

// ─── UNIT SYSTEM ─────────────────────────────────────────────────────────────
const UNIT_KEY = 'kilos-unit';
function getUnit() {
  return get(UNIT_KEY) || 'lbs'; // lbs is the default; kg is opt-in via Profile
}
function isLbs() {
  return getUnit() === 'lbs';
}
// Weights are unit-agnostic numbers: a lift you log as "100" reads as 100
// whether the label says kg or lbs. Plates are plates — switching the unit in
// the profile relabels everything, it never re-does the math (converting a
// clean 100 into 220.5 was the annoyance). Both helpers stay as pass-throughs
// so every call site (logging, history, PRs, stepper) keeps the number intact.
function toDisplayWeight(kg) {
  return kg;
}
function fromDisplayWeight(val) {
  return val;
}
function weightUnit() {
  return isLbs() ? 'lbs' : 'kg';
}
// One thousands format everywhere a weight/volume renders (f28).
const fmtNum = (n) => Number(n).toLocaleString();

// ─── AUDIO ────────────────────────────────────────────────────────────────────
let audioCtx;
function beep(freq, duration) {
  try {
    if (!audioCtx || audioCtx.state === 'closed')
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    // iOS/PWA parks the context after a lock/background stretch — and marks it
    // 'interrupted', NOT 'suspended', when the PWA is backgrounded. Anything
    // short of 'running' needs a wake or the beep is silent.
    if (audioCtx.state !== 'running') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audioCtx.currentTime + duration,
    );
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {}
}
// Tempo sound kit — per the audio research: one uniform harmonic-rich tick
// (900Hz triangle + 1800Hz body, the same family as the liked countdown), and
// a two-note rising "da-DUM" accent for the drive. Meaning lives in rhythm,
// timbre and voice — never in pitch steps.
function ensureCtx() {
  if (!audioCtx || audioCtx.state === 'closed')
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state !== 'running') audioCtx.resume(); // incl. iOS 'interrupted'
  return audioCtx;
}
function tickNote(t, freq, dur, gain, type = 'triangle') {
  const ctx = ensureCtx();
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.connect(g);
  g.connect(ctx.destination);
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.start(t);
  osc.stop(t + dur);
}
function clickTick() {
  try {
    const t = ensureCtx().currentTime;
    tickNote(t, 900, 0.1, 0.25, 'triangle');
    tickNote(t, 1800, 0.1, 0.08, 'sine');
  } catch {}
}
function clickTickDouble() {
  try {
    const t = ensureCtx().currentTime;
    tickNote(t, 900, 0.05, 0.22, 'triangle');
    tickNote(t + 0.12, 900, 0.05, 0.22, 'triangle');
  } catch {}
}
function driveAccent() {
  try {
    const t = ensureCtx().currentTime;
    tickNote(t, 900, 0.06, 0.3, 'triangle');
    tickNote(t + 0.09, 1350, 0.2, 0.4, 'triangle');
    tickNote(t + 0.09, 2700, 0.2, 0.1, 'sine');
  } catch {}
}

['touchstart', 'click'].forEach((e) => {
  document.addEventListener(
    e,
    () => {
      if (!audioCtx)
        try {
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        } catch {}
    },
    { once: true },
  );
});

// ─── PR HELPERS ───────────────────────────────────────────────────────────────
function getPRMap() {
  return get('prMap') || {};
}

function checkAndUpdatePR(exerciseName, weight) {
  if (!weight || weight <= 0) return false;
  const map = getPRMap();
  const prev = map[exerciseName] || 0;
  if (weight > prev) {
    map[exerciseName] = weight;
    set('prMap', map);
    // Only signal "new PR" if there was a previous record to beat.
    // First-ever set just establishes the baseline — no celebration.
    return prev > 0;
  }
  return false;
}

// Volume PR — fires when weight × reps beats the previous best single-set volume.
// Catches progression that weight-only tracking misses (same weight, more reps = real gain).
function checkAndUpdateVolPR(exerciseName, weight, reps) {
  if (!weight || !reps || weight <= 0 || reps <= 0) return false;
  const vol = weight * reps;
  const map = get('volPRMap') || {};
  const prev = map[exerciseName] || 0;
  if (vol > prev) {
    map[exerciseName] = vol;
    set('volPRMap', map);
    return prev > 0; // Only celebrate when beating an existing record
  }
  return false;
}

// Rebuild the all-time weight PR and volume PR for one exercise from committed
// history plus this session's still-done sets. Called when a logged set is
// undone, so a mis-tap can't leave a phantom PR in prMap/volPRMap (which sync to
// the cloud) that poisons every future PR check.
function recomputePRsForExercise(exerciseName) {
  let bestW = 0;
  let bestVol = 0;
  const consider = (l) => {
    const w = parseFloat(l.weight) || 0;
    const r = parseInt(l.reps, 10) || 0;
    if (w > bestW) bestW = w;
    if (w > 0 && r > 0 && w * r > bestVol) bestVol = w * r;
  };
  // Committed history — persisted logs are what actually happened.
  for (const h of get('workoutHistory') || []) {
    for (const e of h.exercises || []) {
      if (e.name === exerciseName) (e.logs || []).forEach(consider);
    }
  }
  // Current session — only sets still marked done.
  for (const e of activeWorkout?.exercises || []) {
    if (e.name === exerciseName) {
      for (const l of e.logs || []) if (l.done) consider(l);
    }
  }
  const prMap = getPRMap();
  if (bestW > 0) prMap[exerciseName] = bestW;
  else delete prMap[exerciseName];
  set('prMap', prMap);
  const volMap = get('volPRMap') || {};
  if (bestVol > 0) volMap[exerciseName] = bestVol;
  else delete volMap[exerciseName];
  set('volPRMap', volMap);
}

// ─── COUNT-UP ─────────────────────────────────────────────────────────────────
// Animates a number from 0 → target with an ease-out so hero stats "snap into
// place" — the premium reveal. Snaps instantly under prefers-reduced-motion.
// Decimals inferred from the target; thousands grouped. Used only on earned/
// summary moments, never in the live logging loop.
function countUp(el, target, duration = 720) {
  if (!el) return;
  const dec = Number.isInteger(target) ? 0 : 1;
  const fmt = (n) => Number(n.toFixed(dec)).toLocaleString();
  const reduce = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  )?.matches;
  if (reduce || !(target > 0)) {
    el.textContent = fmt(Math.max(target, 0));
    return;
  }
  const start = performance.now();
  const ease = (t) => 1 - (1 - t) ** 4; // easeOutQuart — confident, no bounce
  requestAnimationFrame(function tick(now) {
    const p = Math.min((now - start) / duration, 1);
    el.textContent = fmt(target * ease(p));
    if (p < 1) requestAnimationFrame(tick);
  });
}

// Count up every [data-count] number inside the post-workout summary.
function animateSummaryNumbers() {
  document.querySelectorAll('#workout-summary [data-count]').forEach((el) => {
    const target = parseFloat(el.dataset.count);
    if (!Number.isNaN(target)) countUp(el, target);
  });
}

function showPRToast(exerciseName, weight, reps, type = 'weight') {
  const toast = document.getElementById('pr-toast');
  toast.querySelector('.pr-toast-icon').textContent =
    type === 'volume' ? 'VOL' : 'PR';
  toast.querySelector('.pr-toast-label').textContent =
    type === 'volume' ? 'VOLUME RECORD' : 'NEW PERSONAL RECORD';
  toast.querySelector('.pr-toast-text').textContent =
    `${exerciseName} — ${toDisplayWeight(weight)}${weightUnit()} × ${reps}`;
  toast.classList.add('show');
  if (navigator.vibrate) navigator.vibrate([50, 30, 100]);
  beep(660, 0.15);
  setTimeout(() => beep(880, 0.15), 160);
  setTimeout(() => {
    toast.classList.remove('show');
  }, 2800);

  // PR Celebration flash — bigger moment for weight PRs
  if (type === 'weight') showPRCelebration(exerciseName, weight, reps);
}

let _prCelebrateTimer = null;
function showPRCelebration(exerciseName, weight, reps) {
  const overlay = document.getElementById('pr-celebrate');
  const weightEl = document.getElementById('prc-weight');
  document.getElementById('prc-unit').textContent = `${weightUnit()} × ${reps}`;
  document.getElementById('prc-ex').textContent = exerciseName.toUpperCase();
  overlay.classList.add('open');
  // The brass number counts up as the light-bloom pulses out behind it.
  countUp(weightEl, parseFloat(weight), 760);
  if (_prCelebrateTimer) clearTimeout(_prCelebrateTimer);
  _prCelebrateTimer = setTimeout(() => overlay.classList.remove('open'), 3500);
}

document.getElementById('prc-dismiss').addEventListener('click', () => {
  document.getElementById('pr-celebrate').classList.remove('open');
  if (_prCelebrateTimer) clearTimeout(_prCelebrateTimer);
});

document.getElementById('prc-share').addEventListener('click', () => {
  document.getElementById('pr-celebrate').classList.remove('open');
  if (_prCelebrateTimer) clearTimeout(_prCelebrateTimer);
  // Build share card and open immediately if we have workout state
  if (activeWorkout) {
    const elapsed = Math.floor((Date.now() - workoutStartTime) / 1000);
    const dur = `${Math.floor(elapsed / 60)}:${(elapsed % 60).toString().padStart(2, '0')}`;
    currentShareData = buildShareData({
      workout: activeWorkout,
      cfRoundsCompleted:
        activeWorkout.type === 'amrap' ? cfRoundsCompleted : cfCurrentRound,
      duration: dur,
      streak: currentStreak(
        get('workoutHistory') || [],
        undefined,
        REST_WEEKDAYS,
      ),
    });
    currentShareStyle = get('kilos-share-style') || 'editorial';
    currentShareColor = get('kilos-share-color') || '#FFFFFF';
    currentShareBgImage = null;
    document.getElementById('share-modal').classList.add('open');
    _renderShareCanvas();
  }
});

// ─── PLATE CALCULATOR ─────────────────────────────────────────────────────────
function calcPlates(targetKg) {
  const barKg = 20; // Standard Olympic bar
  if (targetKg <= barKg) return { perSide: [], remainder: targetKg };
  const plates = [25, 20, 15, 10, 5, 2.5, 1.25];
  let remaining = (targetKg - barKg) / 2;
  const perSide = [];
  for (const plate of plates) {
    while (remaining >= plate - 0.001) {
      perSide.push(plate);
      remaining = Math.round((remaining - plate) * 1000) / 1000;
    }
  }
  return { perSide, remainder: Math.round(remaining * 1000) / 1000 };
}

function renderPlateCalc() {
  const raw = parseFloat(document.getElementById('plate-input').value);
  const res = document.getElementById('plate-result');
  if (!raw || raw <= 0) {
    res.innerHTML = '';
    return;
  }
  const kg = isLbs() ? raw / 2.205 : raw;
  const { perSide, remainder } = calcPlates(Math.round(kg * 2) / 2);
  const barLine = `<div class="pc-row"><span class="pc-label">Bar</span><span class="pc-val">20 kg</span></div>`;
  const plateLine = perSide.length
    ? perSide
        .map(
          (p) =>
            `<div class="pc-row"><span class="pc-label">Each side</span><span class="pc-val">${p} kg</span></div>`,
        )
        .join('')
    : '';
  const totalLine = `<div class="pc-row pc-total"><span class="pc-label">Total</span><span class="pc-val">${Math.round(kg * 2) / 2} kg${isLbs() ? ` (${raw} lbs)` : ''}</span></div>`;
  const warnLine =
    remainder > 0.1
      ? `<div class="pc-warn">Can't make exact weight — nearest: ${Math.round((Math.round(kg * 2) / 2) * 100) / 100} kg</div>`
      : '';
  res.innerHTML = barLine + plateLine + totalLine + warnLine;
}

// Unit (kg/lb) lives in the Profile sheet now — removed from the set-log header.
// Plate calculator also removed from the toolbar (kept dormant); guard so the
// missing button doesn't throw at load.
document.getElementById('btn-plate-calc')?.addEventListener('click', () => {
  document.getElementById('plate-input').value = '';
  document.getElementById('plate-result').innerHTML = '';
  document.getElementById('plate-unit-label').textContent = weightUnit();
  document.getElementById('plate-modal').classList.add('open');
  setTimeout(() => document.getElementById('plate-input').focus(), 120);
});
document
  .getElementById('plate-input')
  .addEventListener('input', renderPlateCalc);
document.getElementById('btn-close-plate').addEventListener('click', () => {
  document.getElementById('plate-modal').classList.remove('open');
});

// ─── PREVIOUS SESSION RECALL ──────────────────────────────────────────────────
function getLastSession(exerciseName) {
  const history = get('workoutHistory') || [];
  for (let i = history.length - 1; i >= 0; i--) {
    const ex = history[i].exercises?.find((e) => e.name === exerciseName);
    if (ex?.logs?.length) return ex.logs;
  }
  return null;
}

// The last session's sets of the SAME week type (2026-10-09). A heavy week's
// 7 reps at more load must never be the yardstick for a 10-rep week, or the
// target asks for the heavy weight at full reps — and the other way round.
// Logs without the flag are ordinary weeks (everything logged before it).
// …and skips EASED sets (2026-10-10, physio QA): an amber or comeback day
// logs ~90% loads, and easing from an eased day ratchets 60 → 55 → 50.
// The last `n` such sessions, newest first — with the date each one ran.
function getSessionsLike(exerciseName, heavy, n) {
  const out = [];
  const history = get('workoutHistory') || [];
  for (let i = history.length - 1; i >= 0 && out.length < n; i--) {
    const ex = history[i].exercises?.find((e) => e.name === exerciseName);
    const logs = ex?.logs?.filter((l) => !!l.heavy === !!heavy && !l.eased);
    if (logs?.length) {
      const h = history[i];
      out.push(
        Object.assign(logs, {
          date: h.date,
          // a full-dose day: the only kind a stall can be judged on
          full: !(h.short || h.amber || h.tired || h.ramp),
        }),
      );
    }
  }
  return out;
}

// THE SPINE-LOADED LIFTS (2026-10-10, round-3 QA): the ones a disc answers
// for. Their load rises only on a Good morning AND only if the morning after
// their last session was not stiff or worse — the disc's real answer to a
// squat arrives the next day. Everything else (curls, raises, rows, the
// press, the pulldown) rises unless today is amber or red: a short night or
// a skipped check no longer freezes the arms for weeks.
const SPINE_LIFTS = new Set([
  'front-squat',
  'rdl',
  'db-split-squat',
  'rfe-split-squat',
  'db-front-rack-lunge',
  // the four-week loop (2026-12-02): DBs in hand, the split squat's cousin
  'db-reverse-lunge',
]);
// The first back answer within 48 h of the last session counts as its
// morning-after; none at all → today's own check decides (round-3 plan QA).
function morningAfterOK(lastDateISO, exId) {
  if (!lastDateISO) return true;
  const checks = get(BACK_CHECK_KEY) || [];
  // a lift he FLARED on (the player's "back flared" stop) holds next time
  const flaredOn = checks.find(
    (e) => e.date === dayKey(new Date(lastDateISO)) && e.flare === exId,
  );
  if (flaredOn) return false;
  for (const add of [1, 2]) {
    const d = new Date(lastDateISO);
    d.setDate(d.getDate() + add);
    const c = checks.find((e) => e.date === dayKey(d) && e.back);
    if (c) return !(c.back === 'stiff' || RED_BACK.has(c.back));
  }
  return true;
}
// The RDL's own rule (2026-10-10, both final reviews): weight goes up only
// with ≥2 reps left last time, and never two exposures running.
function lastRDLRIR() {
  const hist = get('workoutHistory') || [];
  for (let i = hist.length - 1; i >= 0; i--) {
    if (hist[i].rdlRIR != null) return hist[i].rdlRIR;
  }
  return null;
}
function rdlRoseLastTime() {
  const tops = [];
  const hist = get('workoutHistory') || [];
  for (let i = hist.length - 1; i >= 0 && tops.length < 2; i--) {
    const ex = hist[i].exercises?.find((e) => e.name === 'Romanian Deadlift');
    const w = ex?.logs
      ?.filter((l) => !l.eased)
      .map((l) => parseFloat(l.weight) || 0);
    if (w?.length) tops.push(Math.max(...w));
  }
  return tops.length === 2 && tops[0] > tops[1];
}

// ─── NAVIGATION ───────────────────────────────────────────────────────────────
const SCREEN_ORDER = ['home', 'train', 'history', 'coaches', 'build', 'active'];

// Where the user was before entering the active session, so Exit returns there
// (they usually launch from Train). Falls back to Home.
let preActiveScreen = 'home';
function exitActiveScreen() {
  // Non-destructive: the session stays in localStorage and is reachable via
  // Resume. Just slide back to where they came from.
  goScreen(preActiveScreen || 'home');
}

function goScreen(id) {
  const currentEl = document.querySelector('.screen.active');
  const nextEl = document.getElementById(id);
  if (!nextEl || currentEl?.id === id) return;
  if (id === 'active' && ['home', 'train', 'history'].includes(currentEl?.id)) {
    preActiveScreen = currentEl.id;
  }

  const ci = SCREEN_ORDER.indexOf(currentEl?.id ?? '');
  const ni = SCREEN_ORDER.indexOf(id);
  const forward = ni >= ci; // higher tab index = slide right in, old slides left out

  // 1. Stage the entering screen off-screen (no transition yet — just position)
  nextEl.classList.remove(
    's-enter-right',
    's-enter-left',
    's-exit-left',
    's-exit-right',
  );
  nextEl.classList.add(forward ? 's-enter-right' : 's-enter-left');

  // 2. Force a paint so the browser registers the starting position
  void nextEl.offsetWidth;

  // 3. Exit current screen
  if (currentEl) {
    currentEl.classList.remove('active');
    currentEl.classList.add(forward ? 's-exit-left' : 's-exit-right');
    // Clean up exit class after transition completes
    currentEl.addEventListener(
      'transitionend',
      () => {
        currentEl.classList.remove('s-exit-left', 's-exit-right');
      },
      { once: true },
    );
  }

  // 4. Activate next screen — CSS transitions fire from staged position → translateX(0)
  nextEl.classList.remove('s-enter-right', 's-enter-left');
  nextEl.classList.add('active');

  // 5. Update nav indicator
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.screen === id);
  });

  // Hide the floating feedback button on the active screen — it overlaps the
  // set-log controls (done / ± steppers) and isn't needed mid-set.

  // 6. Render content
  renderScreen(id);
}

// Per-screen content render. The ONE place tab content is (re)built, so tap-nav
// (goScreen) and swipe-nav (the pager's settle) can never diverge — swiping to a
// tab used to commit .active without rendering, leaving stale content (e.g. a
// Resume button that didn't reflect a live session).
function renderScreen(id) {
  if (id === 'home') renderHome();
  else if (id === 'train') renderTrain();
  else if (id === 'history') {
    renderHistory();
    renderProfilePane();
  } else if (id === 'coaches') renderCoaches();
  else if (id === 'build') renderBuild();
  else if (id === 'active') renderActiveScreen();
}
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    // A page-overlay (the program page, previews, pickers) sits ABOVE the
    // screens — on laptop, tapping HOME/TRAIN/ATHLETE switched the screen
    // underneath and nothing visibly changed (his catch, 2026-08-12).
    for (const pg of document.querySelectorAll('.page-overlay.open')) {
      pg.classList.remove('open');
    }
    goScreen(btn.dataset.screen);
  });
});

// Home's poster type is measured to fit its column (fitLineFont bakes a px
// size in), so resizing a laptop window — or crossing the 1000px layout
// breakpoint — leaves it fitted to a width that no longer exists. Re-fit the
// two poster lines only; never re-render mid-session.
let refitTimer;
window.addEventListener('resize', () => {
  clearTimeout(refitTimer);
  refitTimer = setTimeout(() => {
    renderDayHero();
    renderTodayCard();
  }, 150);
});
for (const [btnId, listId] of [['rh-toggle-moves', 'rehab-ex-list']]) {
  document.getElementById(btnId)?.addEventListener('click', () => {
    const list = document.getElementById(listId);
    const open = list.style.display !== 'none';
    list.style.display = open ? 'none' : '';
    const btn = document.getElementById(btnId);
    btn.setAttribute('aria-expanded', String(!open));
    btn.querySelector('.rh-toggle-arrow').textContent = open ? '→' : '↓';
  });
}

// ─── TRAIN ────────────────────────────────────────────────────────────────────
// One source of truth for "is something in progress?" — the classic loop's
// live workout OR a paused guided session. Home's strip, Train's Resume and
// the begin-workout guard all read THIS, so they can never disagree.
function activeSessionInfo() {
  if (activeWorkout) {
    return { kind: 'classic', name: activeWorkout.name };
  }
  // rhRestorable is the one gate for paused guided runs: a save whose queue
  // no longer matches the program is salvaged into history here rather than
  // offered as a Resume that would land mid-way through a different workout.
  const restorable = rhRestorable();
  if (restorable) {
    return {
      kind: 'guided',
      name: restorable.session.name,
      session: restorable.session,
      saved: restorable.saved,
    };
  }
  return null;
}
function resumeActiveSession() {
  const info = activeSessionInfo();
  if (!info) return;
  if (info.kind === 'classic') goScreen('active');
  else openRehabPlayer(info.session, info.saved);
}

// The movement launcher (Quick Start / Legends / CrossFit / Custom / Resume).
function renderTrain() {
  const info = activeSessionInfo();
  const sub = document.getElementById('resume-sub');
  if (sub) sub.textContent = info ? info.name : 'No active session';
  const resumeBtn = document.getElementById('btn-resume');
  if (resumeBtn) {
    resumeBtn.style.display = info ? '' : 'none';
    resumeBtn.classList.toggle('resume-active', !!info);
    // Stays last in the index (#6) even mid-session — never jumps to the top.
    resumeBtn.style.order = '';
  }
}

// ─── HOME ─────────────────────────────────────────────────────────────────────
// The day-glance hero replaced the rotating one-liner: the date is the
// headline, the sentence is data-driven (done / next / week standing) —
// same quiet-confidence rules: earned, never loud, never guilt.

// Day-glance hero: the date as the headline, the day as a sentence.
function renderDayHero() {
  const now = new Date();
  // The sentence is fixed for the day-part: salutation + what today HOLDS.
  // Progress lives in the grid and the action line — the greeting never
  // changes because you trained or reloaded.
  const sumEl = document.getElementById('day-summary');
  if (!sumEl) return;
  const name = getUserName() || 'Athlete';
  const hour = now.getHours();
  const salut = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening';
  // The greeting IS the poster: two full-width lines, details drop below.
  const helloEl = document.getElementById('dg-hello');
  if (helloEl) {
    // Reveal only on the first paint of the app, not on every re-render/return.
    const rc = helloEl.dataset.revealed ? '' : ' dg-reveal';
    helloEl.dataset.revealed = '1';
    // Title case, not shouting caps — "Afternoon, Gabe."
    const capName = name.charAt(0).toUpperCase() + name.slice(1);
    // ONE line on a laptop (2026-08-12, his fix): "Morning, Gabe." across
    // the poster — the whole second line's height goes to the calendar
    // squares, which is what he wants big. The phone keeps the stacked pair.
    helloEl.innerHTML = isLaptop()
      ? `<span class="dg-line${rc}" id="dg-l1">${salut}, ${capName}.</span>`
      : `
      <span class="dg-line${rc}" id="dg-l1">${salut},</span>
      <span class="dg-line${rc}" id="dg-l2">${capName}.</span>`;
    // 72px is a headline on a 390px phone; on a laptop poster it looks timid
    // — the single line fits itself to the poster width under a 118 cap.
    const helloMax = isLaptop() ? (window.innerHeight < 860 ? 76 : 118) : 72;
    const l1 = document.getElementById('dg-l1');
    const l2 = document.getElementById('dg-l2');
    fitLineFont(l1, helloMax, 42);
    if (l2) {
      fitLineFont(l2, helloMax, 42);
      const unified = Math.min(
        parseFloat(l1?.style.fontSize) || helloMax,
        parseFloat(l2?.style.fontSize) || helloMax,
      );
      if (l1) l1.style.fontSize = `${unified}px`;
      l2.style.fontSize = `${unified}px`;
    }
  }
  const b = (t) => `<strong>${t}</strong>`;
  const history = get('workoutHistory') || [];
  let line;
  if (!history.length) {
    line = `Day one — ${b('rehab + guided lifting')} is ready.`;
  } else {
    // required work only — the Bonus WOD / Open Up / The Long Way are not
    // today's ask, and "55 min all in" on the rest day would defeat it
    const plan = todayPlan().filter((i) => i.sessionId && !i.optional);
    const mins = plan.reduce((sum, i) => {
      const sess = getGuidedSession(i.sessionId);
      return (
        sum + (sess ? estimateSessionMins(sess, rehabVariantIdx(sess.id)) : 0)
      );
    }, 0);
    const labels = plan.map((i) => b(i.label)).join(' + ');
    // AFTER A GAP, THE GAP IS THE HEADLINE (2026-09-23). The minutes matter
    // less than knowing there is nothing to make up — the sentence he'd
    // otherwise have to ask someone for.
    const gap = comebackNow();
    line = !plan.length
      ? `Nothing on the plan — an off day, on purpose.`
      : gap.level === 'carry-on'
        ? `${b(gap.headline)} — nothing to make up. ${labels} today, as written.`
        : gap.dose === 'short'
          ? `${b(gap.headline)} — take the ${b('short version')} of ${labels} today.`
          : `${labels} on today's plan — about ${b(`${mins} min`)} all in.`;
  }
  sumEl.innerHTML = line;
}

// The month at a glance: one box per day, filled when you trained.
let _mgDays = {}; // dateKey → { name, meta } for the day-tap tooltip
function renderMonthGrid() {
  const el = document.getElementById('month-grid');
  if (!el) return;
  const history = get('workoutHistory') || [];
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayK = dateKey(now);
  const daysIn = new Date(year, month + 1, 0).getDate();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7; // Mon-first
  const doneKeys = new Set(history.map((h) => dateKey(new Date(h.date))));
  // Per-day summary for the tap tooltip (last session that day wins).
  _mgDays = {};
  for (const h of history) {
    const k = dateKey(new Date(h.date));
    const meta = [h.sets ? `${h.sets} SETS` : null, h.duration || null]
      .filter(Boolean)
      .join(' · ');
    _mgDays[k] = { name: (h.name || 'Session').toUpperCase(), meta };
  }
  let trained = 0;
  const cells = [];
  for (let i = 0; i < offset; i++)
    cells.push('<span class="mg-cell ghost"></span>');
  for (let d = 1; d <= daysIn; d++) {
    const k = dateKey(new Date(year, month, d));
    let cls = 'ahead';
    if (k <= todayK && doneKeys.has(k)) {
      cls = 'on';
      trained++;
    } else if (k === todayK) cls = 'now';
    else if (k < todayK) cls = 'off';
    cells.push(
      `<span class="mg-cell ${cls}" data-k="${k}" data-d="${d}" data-cls="${cls}"></span>`,
    );
  }
  const monName = now
    .toLocaleDateString('en-US', { month: 'long' })
    .toUpperCase();
  const jan1 = new Date(year, 0, 1);
  // Whole days from Jan 1, date-only — including the time-of-day in (now - jan1)
  // made Math.ceil round the week number up by one every Sunday afternoon.
  const dayIdx = Math.round(
    (new Date(year, now.getMonth(), now.getDate()) - jan1) / 864e5,
  );
  const week = Math.ceil((dayIdx + ((jan1.getDay() + 6) % 7) + 1) / 7);
  el.innerHTML = `
    <div class="mg-caption"><span>${monName} — W${week}</span><span>${trained} TRAINED</span></div>
    <div class="mg-grid">${cells.join('')}</div>`;
}

// ── Calendar day tap → floating micro-card with that day's summary ────────────
let _mgTipTimer = null;
function mgHideTip() {
  document.getElementById('mg-tip')?.classList.remove('show');
}
function mgShowTip(cell) {
  const hero = document.querySelector('.home-hero');
  if (!hero) return;
  let tip = document.getElementById('mg-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'mg-tip';
    hero.appendChild(tip);
  }
  const { k, cls } = cell.dataset;
  const [y, m, d] = k.split('-').map(Number);
  const wd = new Date(y, m - 1, d)
    .toLocaleDateString('en-US', { weekday: 'short' })
    .toUpperCase();
  const day = _mgDays[k];
  let title;
  let sub;
  if (cls === 'on' && day) {
    title = day.name;
    sub = day.meta || 'DONE';
  } else if (cls === 'now') {
    title = day ? day.name : 'TODAY';
    sub = day ? day.meta || 'DONE' : 'NOT LOGGED YET';
  } else if (cls === 'off') {
    title = 'REST';
    sub = 'NO SESSION';
  } else {
    title = 'UPCOMING';
    sub = '';
  }
  tip.innerHTML =
    `<div class="mg-tip-date">${wd} ${d}</div>` +
    `<div class="mg-tip-title">${escapeHtml(title)}</div>` +
    (sub ? `<div class="mg-tip-sub">${escapeHtml(sub)}</div>` : '');
  const hr = hero.getBoundingClientRect();
  const cr = cell.getBoundingClientRect();
  tip.style.left = `${cr.left - hr.left + cr.width / 2}px`;
  tip.style.top = `${cr.top - hr.top}px`;
  // clamp horizontally so the card never bleeds past the hero edges
  tip.classList.add('show');
  const tr = tip.getBoundingClientRect();
  let shift = 0;
  if (tr.left < hr.left + 8) shift = hr.left + 8 - tr.left;
  else if (tr.right > hr.right - 8) shift = hr.right - 8 - tr.right;
  if (shift) tip.style.left = `${cr.left - hr.left + cr.width / 2 + shift}px`;
  if (navigator.vibrate) navigator.vibrate(8);
  clearTimeout(_mgTipTimer);
  _mgTipTimer = setTimeout(mgHideTip, 2800);
}
{
  const grid = document.getElementById('month-grid');
  grid?.addEventListener('click', (e) => {
    const cell = e.target.closest('.mg-cell');
    if (!cell || cell.classList.contains('ghost') || !cell.dataset.k) {
      mgHideTip();
      return;
    }
    mgShowTip(cell);
  });
  // Tap anywhere off the grid dismisses the card.
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#month-grid') && !e.target.closest('#mg-tip'))
      mgHideTip();
  });
}

function renderHome() {
  renderDayHero();
  renderMonthGrid();
  renderTodayCard();
  renderRecent();
  renderHistory(); // PR board lives on Home now (the personal hub)
  updateStreak();
  renderRestDayCard();
  renderDataNotice();
}

function updateStreak() {
  const history = get('workoutHistory') || [];
  const streak = currentStreak(history, undefined, REST_WEEKDAYS);
  // High-water mark: persist so a record survives history pruning and the
  // 90-day look-back cap once it's been earned.
  const best = Math.max(
    get('bestStreak') || 0,
    longestStreak(history, REST_WEEKDAYS),
  );
  set('bestStreak', best);

  const chip = document.getElementById('streak-count');
  // Earned elements only: no chip until there's a chain worth naming.
  if (streak >= 2) {
    chip.style.display = '';
    chip.textContent =
      best > streak
        ? `${streak} day streak · best ${best}`
        : `${streak} day streak`;
  } else if (best >= 3) {
    chip.style.display = '';
    chip.textContent = `Best ${best} · go again`; // loss-aversion nudge
  } else {
    chip.style.display = 'none';
  }
  chip.className = `streak-chip${streak >= 7 ? ' hot' : streak >= 3 ? ' warm' : ''}`;
}

function renderRecent() {
  const history = get('workoutHistory') || [];
  const el = document.getElementById('recent-list');
  if (!history.length) {
    el.innerHTML = `
      <div class="recent-empty">
        <div class="re-fig">00</div>
        <div class="re-cap">No sessions logged</div>
        <div class="re-sub">Your training history writes itself here. Start your first session — it takes one tap.</div>
      </div>`;
    return;
  }
  // Daily rehab would occupy every slot — keep the latest rehab entry as one
  // row and fill the rest with actual lifts/WODs by recency.
  const nonRehab = history.filter((h) => h.type !== 'rehab');
  const latestRehab = [...history].reverse().find((h) => h.type === 'rehab');
  const pool = [...nonRehab.slice(-4), ...(latestRehab ? [latestRehab] : [])];
  pool.sort((a, b) => new Date(a.date) - new Date(b.date));
  el.innerHTML = pool
    .slice(-5)
    .reverse()
    .map((h) => {
      const ds = new Date(h.date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const isCFh = CF_TYPES.has(h.type);
      const isRehab = h.type === 'rehab';
      const typeTag = isCFh
        ? h.type.toUpperCase().slice(0, 3)
        : isRehab
          ? 'RHB'
          : h.type === 'cardio'
            ? 'CDO'
            : 'STR';
      // The big number is ENERGY now (2026-08-12, his ask) — an honest
      // MET-based estimate, tilde included. CF benchmarks keep their score:
      // rounds ARE the result there.
      const kcal = isCFh ? null : estimateKcal(h, bodyKgAt(h.date));
      const bigNum = isCFh
        ? h.cfRoundsCompleted != null
          ? h.cfRoundsCompleted
          : h.duration || '—'
        : kcal
          ? `~${fmtNum(kcal)}`
          : h.sets || 0;
      const bigUnit = isCFh
        ? h.type === 'amrap'
          ? 'rounds'
          : 'done'
        : kcal
          ? 'kcal · est'
          : isRehab
            ? 'holds'
            : 'sets';
      const meta = isCFh
        ? `${ds} · ${h.type.toUpperCase()} · ${h.duration || '—'}`
        : isRehab
          ? `${ds} · ${h.duration || '0:00'}`
          : h.type === 'cardio'
            ? `${ds} · ${h.distance || '—'} dist`
            : `${ds} · ${h.sets || 0} sets · ${h.duration || '0:00'}`;
      return `<div class="recent-card" data-ridx="${history.indexOf(h)}">
      <div class="rc-left">
        <div class="rc-name"><span class="rc-type">${typeTag}</span><span class="rc-name-text">${escapeHtml(h.name)}</span></div>
        <div class="rc-meta">${meta}</div>
      </div>
      <div>
        <div class="rc-big">${bigNum}</div>
        <div class="rc-big-unit">${bigUnit}</div>
      </div>
    </div>`;
    })
    .join('');
  el.querySelectorAll('.recent-card[data-ridx]').forEach((card) => {
    card.addEventListener('click', () => {
      expandedHistory.clear();
      expandedHistory.add(Number(card.dataset.ridx));
      goScreen('history');
    });
  });
}

// ─── PAGE OVERLAYS (Quick Start / Legends / CrossFit) ─────────────────────────
function openPage(id) {
  document.getElementById(id).classList.add('open');
}
function closePage(id) {
  document.getElementById(id).classList.remove('open');
}

// Hero expansion: open a page-overlay by unfolding it from the tapped element
// (scale + fade from that vertical origin) rather than the flat slide. Falls
// back to the normal slide with no origin or under reduced-motion.
function heroExpandPage(pageEl, originEl) {
  if (!pageEl) return;
  const reduce = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  )?.matches;
  // Never expand-fade OVER another open overlay: the fade starts transparent,
  // the page beneath shows through mid-animation, and it reads as the screen
  // loading twice (his catch, 2026-08-12). The plain slide keeps full opacity.
  const overOverlay = [...document.querySelectorAll('.page-overlay.open')].some(
    (pg) => pg !== pageEl,
  );
  if (!originEl || reduce || overOverlay) {
    pageEl.classList.add('open');
    return;
  }
  const r = originEl.getBoundingClientRect();
  const oy = ((r.top + r.height / 2) / window.innerHeight) * 100;
  pageEl.style.setProperty('--sp-oy', `${Math.max(20, Math.min(80, oy))}%`);
  pageEl.classList.add('pg-expand', 'open');
  pageEl.addEventListener(
    'animationend',
    function done() {
      pageEl.classList.remove('pg-expand');
      pageEl.removeEventListener('animationend', done);
    },
    { once: true },
  );
}

// ── Swipe from the left edge to go back (any open .page-overlay) ──────────────
// Mirrors iOS's native back gesture: start within the left edge, drag right; the
// page follows the finger and dismisses past a third of the width (else snaps
// back). All page backs are just closePage(), so removing .open matches exactly.
{
  let sw = null;
  const EDGE = 28; // px from the left where the gesture may start
  window.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      // A page-overlay wins; otherwise the active session screen is swipeable
      // (its nav is hidden, so the edge gesture is the way back).
      const overlay = document.querySelector('.page-overlay.open');
      const activeScreen =
        !overlay && document.querySelector('.screen.active')?.id === 'active'
          ? document.getElementById('active')
          : null;
      const target = overlay || activeScreen;
      if (!target) return;
      const t = e.touches[0];
      if (t.clientX > EDGE) return;
      sw = {
        target,
        kind: overlay ? 'overlay' : 'active',
        x0: t.clientX,
        y0: t.clientY,
        dx: 0,
        on: false,
      };
    },
    { passive: true },
  );
  // .screen.active forces `transform: none !important`, so moving #active needs
  // an !important inline write; page-overlays take a plain one.
  const setX = (sw, px) => {
    if (sw.kind === 'active') {
      sw.target.style.setProperty(
        'transform',
        `translateX(${px}px)`,
        'important',
      );
    } else {
      sw.target.style.transform = `translateX(${px}px)`;
    }
  };
  window.addEventListener(
    'touchmove',
    (e) => {
      if (!sw) return;
      const t = e.touches[0];
      const dx = t.clientX - sw.x0;
      const dy = t.clientY - sw.y0;
      if (!sw.on) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          sw = null; // vertical intent — let the page scroll
          return;
        }
        sw.on = true;
        sw.target.style.transition = 'none';
      }
      sw.dx = Math.max(0, dx);
      setX(sw, sw.dx);
      if (e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  const end = () => {
    if (!sw) return;
    const { target, kind, dx, on } = sw;
    sw = null;
    if (!on) return;
    target.style.transition = ''; // restore the CSS slide
    target.style.removeProperty('transform'); // back to CSS rest position
    if (dx > target.offsetWidth * 0.32) {
      if (kind === 'overlay') target.classList.remove('open');
      else exitActiveScreen();
    }
  };
  window.addEventListener('touchend', end, { passive: true });
  window.addEventListener('touchcancel', end, { passive: true });
}

// ── Swipe left/right anywhere to move between the tab screens ─────────────────
// Home ⇆ Train ⇆ Athlete. Only when a plain tab screen is showing (no overlay,
// player, or modal) and the gesture is clearly horizontal, so vertical scrolling
// is untouched. Hands off to goScreen, which runs the existing slide animation.
const NAV_TABS = ['home', 'train', 'history'];
{
  let ts = null;
  let paging = false; // settle in flight — ignore new gestures until it commits
  const blocked = () =>
    document.querySelector('.page-overlay.open') ||
    document.querySelector('.modal-overlay.open') ||
    document.getElementById('rehab-player')?.classList.contains('open') ||
    document.getElementById('workout-summary')?.classList.contains('open');
  const clear = (n) => {
    if (!n) return;
    // Kill transitions while we strip the inline styles, or the base .screen
    // transition animates the outgoing screen back across the viewport (the
    // ghosty "transition" after the swipe). Reflow, then restore.
    n.style.transition = 'none';
    n.style.removeProperty('transform');
    n.style.removeProperty('opacity');
    n.style.removeProperty('pointer-events');
    n.style.removeProperty('z-index');
    void n.offsetWidth;
    n.style.transition = '';
  };
  // Continue from the dragged position to the resting position — the SAME
  // motion, no separate cross-fade — then commit the active screen.
  function settle(s, complete) {
    const { el, incoming, dir, w } = s;
    const dur = 300;
    const tr = `transform ${dur}ms cubic-bezier(.25,.72,.35,1)`;
    paging = true;
    // Refresh the incoming tab's content before it slides in — swiping commits
    // .active without going through goScreen, so without this it would show
    // stale content (same render dispatch tap-nav uses).
    if (complete && incoming) renderScreen(incoming.id);
    if (el) el.style.transition = tr;
    if (incoming) incoming.style.transition = tr;
    if (complete && incoming) {
      el.style.setProperty(
        'transform',
        `translate3d(${dir * w}px,0,0)`,
        'important',
      );
      incoming.style.setProperty(
        'transform',
        'translate3d(0,0,0)',
        'important',
      );
    } else {
      if (el)
        el.style.setProperty('transform', 'translate3d(0,0,0)', 'important');
      if (incoming)
        incoming.style.setProperty(
          'transform',
          `translate3d(${-dir * w}px,0,0)`,
          'important',
        );
    }
    // Land the tab-bar switcher immediately (its pill morph rides the settle);
    // the screen's .active swap waits for the slide to finish to avoid a jump.
    const finalId = complete && incoming ? incoming.id : el.id;
    for (const b of document.querySelectorAll('.nav-btn'))
      b.classList.toggle('active', b.dataset.screen === finalId);
    setTimeout(() => {
      if (complete && incoming) {
        el.classList.remove('active');
        incoming.classList.add('active');
      }
      clear(el);
      clear(incoming);
      paging = false;
    }, dur + 30);
  }
  window.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1 || paging || blocked()) return;
      const el = document.querySelector('.screen.active');
      if (!el || !NAV_TABS.includes(el.id)) return;
      ts = {
        x0: e.touches[0].clientX,
        y0: e.touches[0].clientY,
        el,
        active: el.id,
        decided: false,
        horiz: false,
        dir: 0,
        incoming: null,
        w: el.offsetWidth || window.innerWidth || 390,
        dx: 0,
        t0: performance.now(),
        navTarget: el.id,
      };
    },
    { passive: true },
  );
  window.addEventListener(
    'touchmove',
    (e) => {
      if (!ts) return;
      const t = e.touches[0];
      const dx = t.clientX - ts.x0;
      const dy = t.clientY - ts.y0;
      if (!ts.decided) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        ts.decided = true;
        ts.horiz = Math.abs(dx) > Math.abs(dy) * 1.2; // sideways, not a scroll
        if (!ts.horiz) {
          ts = null; // vertical — let the screen scroll, drop the gesture
          return;
        }
        // Stage: lock the current screen and bring in the neighbour off-screen.
        ts.dir = dx < 0 ? -1 : 1;
        const i = NAV_TABS.indexOf(ts.active);
        const ni = dx < 0 ? i + 1 : i - 1;
        ts.incoming =
          ni >= 0 && ni < NAV_TABS.length
            ? document.getElementById(NAV_TABS[ni])
            : null;
        ts.el.style.transition = 'none';
        ts.el.style.setProperty('z-index', '3');
        if (ts.incoming) {
          ts.incoming.style.transition = 'none';
          ts.incoming.style.setProperty('opacity', '1', 'important');
          ts.incoming.style.setProperty('pointer-events', 'none', 'important');
          ts.incoming.style.setProperty('z-index', '3');
        }
      }
      if (!ts.horiz) return;
      e.preventDefault(); // lock the axis — purely left/right, no vertical scroll
      ts.dx = dx;
      const w = ts.w;
      if (ts.incoming) {
        // True 1:1 pager — both screens track the thumb together (GPU layer).
        ts.el.style.setProperty(
          'transform',
          `translate3d(${dx}px,0,0)`,
          'important',
        );
        ts.incoming.style.setProperty(
          'transform',
          `translate3d(${-ts.dir * w + dx}px,0,0)`,
          'important',
        );
        // Move the tab-bar switcher live: once you're past the commit point the
        // destination pill takes over (its own morph animates it); reverts if you
        // pull back. Same threshold as the release commit, so it stays in sync.
        const wantId = Math.abs(dx) > w * 0.4 ? ts.incoming.id : ts.active;
        if (wantId !== ts.navTarget) {
          ts.navTarget = wantId;
          for (const b of document.querySelectorAll('.nav-btn'))
            b.classList.toggle('active', b.dataset.screen === wantId);
        }
      } else {
        // No neighbour — rubber-band resistance, then snap back.
        const r = dx * 0.2 * (1 - Math.min(Math.abs(dx) / w, 0.6));
        ts.el.style.setProperty(
          'transform',
          `translate3d(${r}px,0,0)`,
          'important',
        );
      }
    },
    { passive: false },
  );
  const onEnd = () => {
    if (!ts) return;
    const s = ts;
    ts = null;
    if (!s.horiz) return;
    const dt = performance.now() - s.t0;
    const v = s.dx / Math.max(dt, 1); // px/ms — a fast flick commits on less travel
    const complete =
      !!s.incoming &&
      (Math.abs(s.dx) > s.w * 0.4 ||
        (Math.abs(s.dx) > 40 && Math.abs(v) > 0.5));
    settle(s, complete);
  };
  window.addEventListener('touchend', onEnd, { passive: true });
  window.addEventListener('touchcancel', onEnd, { passive: true });
}

// ── Quick Start page ──────────────────────────────────────────────────────────
const QS_MUSCLES = Object.keys(SHUFFLE_PLANS);

function getMuscleDaysAgo(muscle) {
  const history = get('workoutHistory') || [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    const hasMusc = loggedExercisesOf(h).some(
      (ex) =>
        resolveMuscleGroup(ex.name, EXERCISES_DB)?.toLowerCase() ===
        muscle.toLowerCase(),
    );
    if (hasMusc) {
      const d = new Date(h.date);
      d.setHours(0, 0, 0, 0);
      return Math.round((today - d) / 864e5);
    }
  }
  return null;
}

function renderQSPage() {
  const el = document.getElementById('qs-page-chips');
  el.innerHTML = QS_MUSCLES.map((m) => {
    const days = getMuscleDaysAgo(m);
    let badge = '',
      cls = '';
    if (days === null) {
      cls = 'qs-fresh';
      badge = '<span class="qs-chip-badge">fresh</span>';
    } else if (days === 0) {
      cls = 'qs-hot';
      badge = '<span class="qs-chip-badge">today</span>';
    } else if (days <= 2) {
      cls = 'qs-warm';
      badge = `<span class="qs-chip-badge">${days}d ago</span>`;
    } else {
      cls = 'qs-ready';
      badge = `<span class="qs-chip-badge">${days}d</span>`;
    }
    return `<button class="qs-page-chip ${cls}" data-muscle="${m}">${m}${badge}</button>`;
  }).join('');
  el.querySelectorAll('.qs-page-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      closePage('qs-page');
      quickStartWorkout(chip.dataset.muscle);
    });
  });
}
document
  .getElementById('qs-back')
  .addEventListener('click', () => closePage('qs-page'));
document.getElementById('btn-qs-open').addEventListener('click', () => {
  renderQSPage();
  openPage('qs-page');
});

// ── Legends page ──────────────────────────────────────────────────────────────
let selectedLegendId = null;

function renderLegendsPage() {
  const legends = LEGENDS_DATA.filter((l) => l.id !== 'zyzz');
  if (!selectedLegendId) selectedLegendId = legends[0]?.id;

  const tabsEl = document.getElementById('legends-page-tabs');
  const eraEl = document.getElementById('legends-page-era');
  const contentEl = document.getElementById('legends-page-content');

  tabsEl.innerHTML = legends
    .map(
      (l) => `
    <button class="legend-tab${selectedLegendId === l.id ? ' active' : ''}" data-lid="${l.id}" title="${l.name}${l.era ? ` · ${l.era}` : ''}">
      <span class="lt-name">${l.name.split(' ').pop()}</span>
      ${l.era ? `<span class="lt-era">${l.era.replace(/[()]/g, '').split(' ')[0]}</span>` : ''}
    </button>
  `,
    )
    .join('');
  tabsEl.querySelectorAll('.legend-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedLegendId = btn.dataset.lid;
      renderLegendsPage();
    });
  });

  const legend = legends.find((l) => l.id === selectedLegendId);
  if (!legend) return;
  eraEl.textContent = legend.era || '';
  contentEl.innerHTML = legend.workouts
    .map(
      (w) => `
    <div class="legend-wcard" data-lid="${legend.id}" data-wname="${w.name}">
      <div class="lwc-left">
        <div class="lwc-name">${w.name}</div>
        <div class="lwc-exlist">${w.exercises
          .slice(0, 4)
          .map((e) => e.name)
          .join(' · ')}${w.exercises.length > 4 ? ' …' : ''}</div>
        <div class="lwc-meta">${w.badge} · ${w.exercises.length} exercises</div>
      </div>
      <div class="lwc-right">
        <div class="lwc-sets">${w.exercises.reduce((s, e) => s + e.sets, 0)}</div>
        <div class="lwc-sets-lbl">sets</div>
      </div>
    </div>
  `,
    )
    .join('');
  contentEl.querySelectorAll('.legend-wcard').forEach((card) => {
    card.addEventListener('click', () => {
      closePage('legends-page');
      startLegendWorkout(card.dataset.lid, card.dataset.wname);
    });
  });
}

function startLegendWorkout(legendId, workoutName) {
  const legend = LEGENDS_DATA.find((l) => l.id === legendId);
  const workout = legend?.workouts.find((w) => w.name === workoutName);
  if (!workout) return;
  const profile = getActiveProfile();
  const exercises = dedupeExercises(
    workout.exercises.map((e) => {
      const resolved = resolveExercise(e.name, profile);
      return {
        name: resolved.name,
        originalName: resolved.reason !== 'none' ? resolved.original : null,
        sets: e.sets,
        reps: String(e.reps),
        rest: e.rest || 90,
        logs: Array.from({ length: e.sets }, () => ({
          weight: '',
          reps: '',
          done: false,
        })),
      };
    }),
  );
  beginWorkout(workout.name, 'strength', exercises);
}

document
  .getElementById('legends-back')
  .addEventListener('click', () => closePage('legends-page'));
document.getElementById('btn-legends-open').addEventListener('click', () => {
  renderLegendsPage();
  openPage('legends-page');
});

// ── CrossFit page ─────────────────────────────────────────────────────────────
function renderCFPage() {
  const el = document.getElementById('cf-page-content');
  const byCategory = {};
  FAMOUS_WODS.forEach((w) => {
    byCategory[w.category] = byCategory[w.category] || [];
    byCategory[w.category].push(w);
  });

  el.innerHTML = Object.entries(byCategory)
    .map(
      ([cat, wods]) => `
    <div class="section-label" style="margin-bottom:12px">${cat === 'Girls' ? 'The Girls' : cat === 'Hero' ? 'Hero WODs' : cat}</div>
    ${wods
      .map((w) => {
        const movLine = (w.movements || [])
          .slice(0, 3)
          .map((m) => (m.reps ? `${m.reps} ${m.name}` : m.name))
          .join(' · ');
        return `<div class="legend-wcard" data-wod="${w.name}">
        <div class="lwc-left">
          <div class="lwc-name">${w.name}</div>
          <div class="lwc-exlist">${movLine}</div>
          <div class="lwc-meta">${
            w.description
              ?.toLowerCase()
              .includes(String(w.badge || '').toLowerCase())
              ? w.description
              : [w.badge, w.description].filter(Boolean).join(' · ')
          }</div>
        </div>
        <div class="lwc-right">
          <div class="lwc-sets">${w.movements?.length || 0}</div>
          <div class="lwc-sets-lbl">${(w.movements?.length || 0) === 1 ? 'move' : 'moves'}</div>
        </div>
      </div>`;
      })
      .join('')}
    <div style="height:20px"></div>
  `,
    )
    .join('');

  el.querySelectorAll('.legend-wcard[data-wod]').forEach((card) => {
    card.addEventListener('click', () => {
      const wod = FAMOUS_WODS.find((w) => w.name === card.dataset.wod);
      if (!wod) return;
      closePage('cf-page');
      beginCFWorkout(wod.name, wod);
    });
  });
}

document
  .getElementById('cf-back')
  .addEventListener('click', () => closePage('cf-page'));
document.getElementById('btn-cf-open').addEventListener('click', () => {
  renderCFPage();
  openPage('cf-page');
});

// ─── REHAB — guided back-protocol player ──────────────────────────────────────
// Follow-along mode: each step shows a built-in animated demo, the cue, and a
// countdown that auto-advances (holds, re-braces, side switches, rests). RDL
// sets are self-paced with a weight stepper. Everything is offline — demos are
// inline SVG, no video, no network. Crash-safe via kilos-rehab-state.
//
// Audio language (each phase sounds different, so you never have to look):
//   rising 3-2-1 ticks  → only ever counts you INTO work
//   high double beep    → work starts
//   single low tone     → rest starts (release)
//   double mid tone     → switch sides
//   soft tick           → each tempo rep boundary
//   rising triple       → session complete
// Plus spoken cues (speechSynthesis) — "Left side — hold", "Rest", rep counts —
// toggleable via the speaker button, persisted in kilos-rehab-voice.
const REHAB_STATE_KEY = 'kilos-rehab-state';
// ── Cross-device handoff (2026-08-15, his ask): leave a workout on the
// phone, the laptop offers to resume it. The paused state rides the cloud
// row as a last-writer-wins envelope; this id tells our own echo apart
// from another device's save.
const DEVICE_ID_KEY = 'kilos-device-id';
const rhDeviceId = (() => {
  let id = get(DEVICE_ID_KEY);
  if (!id) {
    id = Math.random().toString(36).slice(2, 10);
    set(DEVICE_ID_KEY, id);
  }
  return id;
})();
// Debounced background push — the logging loop NEVER waits on the network;
// a quiet 5s after the last save is plenty for a between-sets handoff.
let rhActiveSyncTimer = null;
// Every run gets a NONCE at first open — the template sessionId can't tell
// two same-day runs of the one daily session apart, and every cross-device
// rule below (tombstone-beats-its-own-run, same-run adoption) hangs off it.
let rhRunId = null;
// The envelope write, with one guard: a persist while the player is CLOSED
// is housekeeping (unload, background re-save), not fresher truth — it must
// never overwrite a foreign envelope, or a laptop tab quietly unloading
// would bury the phone's finish tombstone and resurrect a dead run.
// opts.force is for EXPLICIT user actions (discard): those speak for the
// run no matter which device parked it. opts.runId names the run a
// tombstone ends — that identity is what outranks wall clocks in the LWW.
function rhWriteEnvelope(state, opts = {}) {
  const cur = get(ACTIVE_SYNC_KEY);
  const playerOpen = !!document
    .getElementById('rehab-player')
    ?.classList.contains('open');
  if (!opts.force && !playerOpen && cur && cur.deviceId !== rhDeviceId) return;
  const runId = state?.runId ?? opts.runId ?? rhRunId ?? null;
  set(ACTIVE_SYNC_KEY, {
    state,
    runId,
    deviceId: rhDeviceId,
    updatedAt: Date.now(),
    // a tombstone is one slot and the next run overwrites it in seconds —
    // `ended` carries every finished/discarded run forward (see supabase.js)
    ended: mergeEnded(cur?.ended, state == null && runId ? [runId] : []),
  });
}
function rhQueueActiveSync() {
  // no currentUser gate: pushData no-ops without a session, and gating here
  // raced the async sign-in state at boot (adopted runs never queued)
  if (rhActiveSyncTimer) clearTimeout(rhActiveSyncTimer);
  rhActiveSyncTimer = setTimeout(() => {
    rhActiveSyncTimer = null;
    pushData();
  }, 5000);
}
const REHAB_RDL_KEY = 'kilos-rehab-rdl-kg';
const REHAB_VOICE_KEY = 'kilos-rehab-voice';
const GUIDED_WEIGHTS_KEY = 'kilos-guided-weights';

// One guided player, two programs: the rehab protocol + Density 40.
const GUIDED_EXERCISES = { ...REHAB_EXERCISES, ...PROGRAM_EXERCISES };
const GUIDED_DEMOS = { ...REHAB_DEMOS, ...PROGRAM_DEMOS };
const getGuidedSession = (id) =>
  phased(getRehabSession(id) || getProgramSession(id) || getBenchmark(id));

// Which rotation of a session runs next: one step per completed run, so A/B
// days alternate by sessions DONE, not by calendar — a missed day never
// swallows a variant. ('hinge' counts as legacy runs of the old split session
// so the cadence carries over.) Non-rehab sessions resolve to 0 = fixed.
// ── Benchmark history ───────────────────────────────────────────────────────
// Kept in its own key rather than derived from workoutHistory: a benchmark
// score is not a set, and the 'hr' test has no score the player can observe
// (the athlete takes their own pulse). Newest first.
const BENCHMARK_KEY = 'kilos-benchmarks';
let pendingBenchmarkPrompt = null; // an 'hr' test waiting on the athlete's pulse
let bmScoreVal = 100;
const benchmarkRuns = (id) =>
  (get(BENCHMARK_KEY) || [])
    .filter((r) => r.id === id && r.score != null)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

function saveBenchmarkRun(id, score) {
  if (score == null) return;
  const all = get(BENCHMARK_KEY) || [];
  all.push({ id, score, date: new Date().toISOString() });
  set(BENCHMARK_KEY, all);
}

const benchmarkScoreLabel = (b, score) =>
  formatBenchmarkScore(b.scoreType, score);

// Only ever renders a delta the test can actually resolve — a change inside
// the noise band shows as "=", never as an improvement.
function benchmarkTrend(b, score, prev) {
  const c = compareBenchmark(b.scoreType, score, prev);
  if (!c.meaningful) return ' · =';
  return ` · ${c.dir === 'better' ? '▲' : '▼'}${Math.abs(Math.round(c.pct * 100))}%`;
}

// ── The block banner — "where am I in the 12 weeks?" ────────────────────────
const DELOAD_SEEN_KEY = 'kilos-deload-seen';
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
function renderBlockBanner() {
  const el = document.getElementById('block-banner');
  if (!el) return;
  const b = blockNow();
  if (b.ramp) {
    // THE RAMP (2026-09-21): a restarted block's easy weeks. Say what is
    // being cut and when the real thing starts, so a shorter day reads as
    // the plan working, not the program shrinking.
    const start = new Date(blockStartISO());
    el.innerHTML = `
      <div class="blk blk-pre">
        <div class="blk-top">
          <div class="blk-name">RAMP-UP · WK ${b.ramp}/${RAMP_WEEKS}</div>
          <div class="blk-phase">WK 1 · ${start.getDate()} ${SHORT_MONTHS[start.getMonth()].toUpperCase()}</div>
        </div>
        <div class="blk-track"><div class="blk-fill" style="width:${Math.round((b.ramp / RAMP_WEEKS) * 100)}%"></div></div>
        <div class="blk-pre-note">${b.ramp === 1 ? 'Two' : 'Three'} rounds of
        each piece instead of four, with a rest minute between. No scored
        finishers yet: rehab days are the holds and the core cap. Week 1 begins
        Monday ${start.getDate()} ${SHORT_MONTHS[start.getMonth()]} with the full session and the
        baseline tests.</div>
      </div>`;
    return;
  }
  if (b.week == null) {
    // Not started yet — say so, and say plainly that nothing is being missed.
    const start = new Date(blockStartISO());
    const days = Math.max(
      0,
      Math.round((start - new Date().setHours(0, 0, 0, 0)) / 86400000),
    );
    el.innerHTML = `
      <div class="blk blk-pre">
        <div class="blk-top">
          <div class="blk-name">BLOCK 01 · STARTS MONDAY</div>
          <div class="blk-phase">${days === 0 ? 'TODAY' : `IN ${days} DAY${days === 1 ? '' : 'S'}`}</div>
        </div>
        <div class="blk-pre-note">Until then, train whatever you feel like — the
        whole program is here and nothing counts as missed. Week 1 begins
        ${start.getDate()} ${SHORT_MONTHS[start.getMonth()]}.</div>
      </div>`;
    return;
  }
  const done = Math.min(b.weekInBlock, BLOCK_WEEKS);
  const pct = Math.round((done / BLOCK_WEEKS) * 100);
  const gap = comebackNow();
  const testNames = b.tests.map((id) => getBenchmark(id)?.name).filter(Boolean);
  el.innerHTML = `
    <div class="blk">
      <div class="blk-top">
        <div class="blk-name">BLOCK 01 · ${b.complete ? 'DONE' : `WK ${done}/${BLOCK_WEEKS}`}</div>
        <div class="blk-phase">${b.phaseName}</div>
      </div>
      <div class="blk-track"><div class="blk-fill" style="width:${pct}%"></div></div>
      ${
        testNames.length
          ? `<div class="blk-flag">TEST WEEK — ${testNames.join(' + ').toUpperCase()}</div>`
          : ''
      }
      ${
        deloadActive()
          ? '<button class="blk-flag blk-deload-off" type="button">DELOAD WEEK — every session runs short · tap to undo</button>'
          : b.deloadCheckpoint
            ? '<button class="blk-flag blk-check" type="button">DELOAD CHECKPOINT — tap to decide</button>'
            : ''
      }
      <div class="blk-restart">
        <button class="blk-restart-open" type="button" aria-expanded="false">${
          gap.level === 'restart'
            ? `${esc(gap.headline)} — restart with a ramp-up`
            : 'Time off? Restart with a ramp-up'
        }</button>
        ${deloadActive() ? '' : '<button class="blk-restart-open blk-deload-on" type="button">Run-down? Deload this week</button>'}
      </div>
    </div>`;
  el.querySelector('.blk-check')?.addEventListener('click', () =>
    openDeloadCheck(done),
  );
  el.querySelector('.blk-deload-off')?.addEventListener('click', () => {
    set(DELOAD_KEY, { monday: null, setAt: new Date().toISOString() });
    pushData();
    renderBlockBanner();
  });
  // RESTART (2026-09-21). A missed month shouldn't leave the block counting
  // weeks nobody trained. One confirm, inline, because it rewrites which
  // week it is on every device. Nothing is deleted: history, PRs and
  // weights all stay.
  el.querySelector('.blk-deload-on')?.addEventListener('click', (e) => {
    e.stopPropagation();
    startDeload();
  });
  el.querySelector('.blk-restart-open:not(.blk-deload-on)')?.addEventListener(
    'click',
    (e) => {
      const box = e.currentTarget.parentElement;
      const start = new Date(restartStartISO());
      box.innerHTML = `
      <div class="blk-pre-note">${RAMP_WEEKS} easy weeks from today, then
      week 1 on Monday ${start.getDate()} ${SHORT_MONTHS[start.getMonth()]}. Your history, PRs and
      weights stay.</div>
      <div class="blk-restart-row">
        <button class="blk-restart-yes" type="button">Restart</button>
        <button class="blk-restart-no" type="button">Keep week ${done}</button>
      </div>`;
      box
        .querySelector('.blk-restart-no')
        .addEventListener('click', () => renderBlockBanner());
      box.querySelector('.blk-restart-yes').addEventListener('click', () => {
        restartBlock();
        renderRehabPage();
        renderDayHero();
        renderTodayCard();
        renderMonthGrid();
      });
    },
  );
  // Surface it once per block-week, unprompted — a checkpoint you have to
  // remember to go looking for isn't a checkpoint.
  if (b.deloadCheckpoint && get(DELOAD_SEEN_KEY) !== done) {
    set(DELOAD_SEEN_KEY, done);
    setTimeout(() => {
      // …but never by stealing the screen from a live session OR a preview
      // he is reading — if either opened during the 600ms, re-arm and ask on
      // the next visit instead.
      if (
        document.getElementById('rehab-player')?.classList.contains('open') ||
        document.getElementById('session-preview')?.classList.contains('open')
      ) {
        set(DELOAD_SEEN_KEY, null);
        return;
      }
      openDeloadCheck(done);
    }, 600);
  }
}

// ── "Is it working?" — the reward loop ──────────────────────────────────────
// The reason this screen exists: variety stops you getting bored THIS week,
// but what keeps someone training in month six is watching the number go up —
// and in a hypertrophy block that takes 4–8 weeks to become visible. If the
// app never shows the trend, the athlete never gets the payoff the program is
// actually built around. bestE1RM() has existed in progression.js the whole
// time with nothing calling it for a trend; this is that caller.
// Keyed by exercise ID, with the display name DERIVED — history entries store
// the display name, and hardcoding it here silently broke the floor-press row
// ('Floor Press' vs the real 'Barbell Floor Press'), which then read
// "no sets logged yet" forever no matter how many sessions were logged.
// 2026-10-10 (coach QA): the old list charted weighted pull-ups and the
// barbell floor press, which no session serves — the V-taper chart read "no
// sets logged yet" forever. These are the three fixed anchors.
const ANCHOR_IDS = ['pull-up-bw', 'front-squat', 'incline-db-press'];
const anchorName = (exId) => GUIDED_EXERCISES[exId]?.name || exId;

// Best estimated 1RM per block-week for one exercise, from logged sets.
function anchorSeries(exName, startISO) {
  const hist = get('workoutHistory') || [];
  const byWeek = new Map();
  for (const h of hist) {
    const w = currentWeek(startISO, new Date(h.date));
    if (w == null || w < 1) continue;
    // currentWeek() deliberately keeps counting past 12; the sparkline maps x
    // over a fixed 12-week span, so anything beyond it would plot outside the
    // viewBox and vanish. Clamp to the last column instead of dropping it.
    const wk = Math.min(w, BLOCK_WEEKS);
    for (const ex of h.exercises || []) {
      if (ex.name !== exName) continue;
      const done = (ex.logs || []).filter((l) => l.done !== false && !l.eased);
      // A bodyweight lift logs 0 kg. Its strength is (body + pack) × reps —
      // so the chart reads it as an e1RM of the whole system, and week 9's
      // 2.5 kg backpack shows as the step UP it is, not a drop from 8 reps
      // to 5 (2026-10-10, coach QA). Pack from week 9, body from check-ins.
      const bw = !done.some((l) => parseFloat(l.weight) > 0);
      // the pack he LOGGED (round 3) — never a week-9 guess
      const pack = bw && ex.name === 'Strict Pull-Up' ? h.pullupPackKg || 0 : 0;
      const body = bodyKgAsOf(get(CHECKINS_KEY) || [], h.date, 75);
      const e = bw
        ? bestE1RM(done.map((l) => ({ weight: body + pack, reps: l.reps })))
        : bestE1RM(done);
      if (e == null) continue;
      byWeek.set(wk, Math.max(byWeek.get(wk) ?? 0, e));
    }
  }
  return [...byWeek.entries()].sort((a, b) => a[0] - b[0]);
}

// A sparkline, not a chart library — 12 weeks of one number needs 40 lines of
// SVG, not a dependency.
function sparkline(series, weeks) {
  if (series.length < 2) return '';
  const vals = series.map(([, v]) => v);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const pts = series
    .map(([w, v]) => {
      const x = ((w - 1) / Math.max(weeks - 1, 1)) * 100;
      const y = 26 - ((v - min) / span) * 22;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const last = series.at(-1);
  const lx = ((last[0] - 1) / Math.max(weeks - 1, 1)) * 100;
  const ly = 26 - ((last[1] - min) / span) * 22;
  return `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
    <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.2" fill="currentColor"/>
  </svg>`;
}

function renderBlockProgress() {
  const el = document.getElementById('block-progress');
  if (!el) return;
  const startISO = blockStartISO();
  const rows = [];

  for (const exId of ANCHOR_IDS) {
    const name = anchorName(exId);
    const series = anchorSeries(name, startISO);
    if (!series.length) {
      rows.push(
        `<div class="bp-row bp-empty"><div class="bp-k">${name}</div><div class="bp-v">—</div><div class="bp-d">no sets logged yet</div></div>`,
      );
      continue;
    }
    const first = series[0][1];
    const last = series.at(-1)[1];
    const bwChart = false; // bodyweight lifts chart a (body + pack) e1RM now
    const delta = last - first;
    // 1RM test-retest CV is ~2–4%, so a real change has to clear ~5%. Below
    // that it's measurement noise and saying "up" would be a lie.
    const meaningful = first > 0 && Math.abs(delta / first) >= 0.05;
    const dir = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
    rows.push(`
      <div class="bp-row">
        <div class="bp-k">${name}</div>
        <div class="bp-v">${bwChart ? `${last}<span class="bp-sub">reps</span>` : `${toDisplayWeight(last)}${weightUnit()}<span class="bp-sub">e1RM</span>`}</div>
        <div class="bp-spark bp-${meaningful ? dir : 'flat'}">${sparkline(series, BLOCK_WEEKS)}</div>
        <div class="bp-d ${meaningful ? `bp-${dir}` : ''}">${
          series.length < 2
            ? 'first week'
            : meaningful
              ? `${delta > 0 ? '+' : ''}${bwChart ? `${delta} reps` : `${toDisplayWeight(delta)}${weightUnit()}`} since wk ${series[0][0]}`
              : 'flat — inside the noise'
        }</div>
      </div>`);
  }

  // BROAD JUMP (2026-10-10, coach QA — "athleticism is untracked"): the best
  // jump he reports, by block week — after Wednesdays until 2026-10-20, after
  // Fridays since (Wednesday's jumps became the DB clean)
  {
    const byWeek = new Map();
    for (const h of get('workoutHistory') || []) {
      if (h.broadJump == null) continue;
      const w = currentWeek(startISO, new Date(h.date));
      if (w == null || w < 1) continue;
      const wk = Math.min(w, BLOCK_WEEKS);
      byWeek.set(wk, Math.max(byWeek.get(wk) ?? 0, h.broadJump));
    }
    const series = [...byWeek.entries()].sort((a, b) => a[0] - b[0]);
    if (!series.length) {
      rows.push(
        `<div class="bp-row bp-empty"><div class="bp-k">Broad Jump</div><div class="bp-v">—</div><div class="bp-d">logged after Fridays</div></div>`,
      );
    } else {
      const first = series[0][1];
      const last = series.at(-1)[1];
      const delta = last - first;
      // a jump measured with a tape is good to a few cm; under 5 is noise
      const meaningful = Math.abs(delta) >= 5;
      const dir = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
      rows.push(`
      <div class="bp-row">
        <div class="bp-k">Broad Jump</div>
        <div class="bp-v">${last}<span class="bp-sub">cm</span></div>
        <div class="bp-spark bp-${meaningful ? dir : 'flat'}">${sparkline(series, BLOCK_WEEKS)}</div>
        <div class="bp-d ${meaningful ? `bp-${dir}` : ''}">${
          series.length < 2
            ? 'first week'
            : meaningful
              ? `${delta > 0 ? '+' : ''}${delta} cm since wk ${series[0][0]}`
              : 'flat — inside the noise'
        }</div>
      </div>`);
    }
  }

  for (const b of BENCHMARK_SESSIONS) {
    const runs = benchmarkRuns(b.id).slice().reverse(); // oldest first
    if (!runs.length) {
      rows.push(
        `<div class="bp-row bp-empty"><div class="bp-k">${b.name}</div><div class="bp-v">—</div><div class="bp-d">not tested yet · ${b.freq.toLowerCase()}</div></div>`,
      );
      continue;
    }
    const last = runs.at(-1).score;
    const c =
      runs.length > 1
        ? compareBenchmark(b.scoreType, last, runs[0].score)
        : null;
    rows.push(`
      <div class="bp-row">
        <div class="bp-k">${b.name}</div>
        <div class="bp-v">${formatBenchmarkScore(b.scoreType, last)}</div>
        <div class="bp-spark"></div>
        <div class="bp-d ${c?.meaningful ? `bp-${c.dir === 'better' ? 'up' : 'down'}` : ''}">${
          !c
            ? `first test · ${runs.length} of ${
                Object.values(TEST_WEEKS)
                  .flat()
                  .filter((t) => t === b.id).length
              }`
            : c.meaningful
              ? `${c.dir === 'better' ? 'better' : 'worse'} by ${Math.abs(Math.round(c.pct * 100))}% vs first test`
              : 'flat — inside the noise'
        }</div>
      </div>`);
  }

  el.innerHTML = `<div class="bp">${rows.join('')}
    <div class="bp-note">Anchors show estimated 1RM from your logged sets. A change under
    5% on a lift — or under this test's noise band — reads as flat, because that's
    measurement error, not progress.</div>
  </div>`;
}

function openDeloadCheck(week) {
  document.getElementById('deload-week').textContent = week;
  document.getElementById('deload-check').classList.add('open');
}
document.getElementById('deload-no')?.addEventListener('click', () => {
  document.getElementById('deload-check').classList.remove('open');
});
document.getElementById('deload-yes')?.addEventListener('click', () => {
  document.getElementById('deload-check').classList.remove('open');
  startDeload();
  document.getElementById('deload-advice')?.classList.add('open');
});
function startDeload() {
  set(DELOAD_KEY, { monday: thisMonday(), setAt: new Date().toISOString() });
  pushData();
  renderBlockBanner();
}
document.getElementById('deload-ok')?.addEventListener('click', () => {
  document.getElementById('deload-advice')?.classList.remove('open');
});

// Two scores the app genuinely cannot observe: a pulse (it's in your fingers)
// and AMRAP rounds (a single capped window is one step, so nothing counts the
// laps). Both get asked for rather than guessed at.
const BM_PROMPT = {
  hr: {
    title: 'RECOVERY HEART RATE',
    sub: 'Count your pulse for 15 seconds and multiply by 4. Lower than last time is fitter.',
    unit: 'bpm',
    def: 100,
    min: 30,
    max: 220,
  },
  rounds: {
    title: 'ROUNDS COMPLETED',
    sub: 'Full rounds only — a part-round counts as the round below it.',
    unit: 'rounds',
    def: 10,
    min: 0,
    max: 60,
  },
};
function openBenchmarkScorePrompt(session) {
  pendingBenchmarkPrompt = session;
  const cfg = BM_PROMPT[session.scoreType] || BM_PROMPT.hr;
  bmScoreVal = benchmarkRuns(session.id)[0]?.score ?? cfg.def;
  document.getElementById('bm-score-title').textContent = cfg.title;
  document.getElementById('bm-score-sub').textContent = cfg.sub;
  document.getElementById('bm-unit').textContent = cfg.unit;
  document.getElementById('bm-val').textContent = bmScoreVal;
  document.getElementById('bm-score').classList.add('open');
}
// The finisher's score, asked with the same sheet the benchmarks use but
// routed to a callback — an AMRAP's rounds and a Tabata's worst round only
// exist in his head, so the app asks while the number is still warm.
let pendingFinisherSave = null;
// A QUEUE (2026-10-10): a lift day can now ask two things at the end — the
// finisher's score and the anchor's reps-in-reserve — and the sheet shows
// one at a time. A prompt arriving while one is open waits its turn.
const promptQueue = [];
function queueScorePrompt(cfg, last, onSave) {
  // a session the back stopped asks for no scores or reps-left
  if (rhFlaredRecently()) return;
  if (document.getElementById('bm-score').classList.contains('open')) {
    promptQueue.push([cfg, last, onSave]);
  } else openFinisherScorePrompt(cfg, last, onSave);
}
function nextScorePrompt() {
  const next = promptQueue.shift();
  if (next) setTimeout(() => openFinisherScorePrompt(...next), 250);
}
function openFinisherScorePrompt(cfg, last, onSave) {
  pendingBenchmarkPrompt = null;
  pendingFinisherSave = { cfg, onSave };
  // `def: null` (2026-10-10, both final reviews): the reps-left question
  // starts blank — one tap through must not count as "2 left"
  bmScoreVal = cfg.def === null ? null : (last ?? cfg.def);
  document.getElementById('bm-score-title').textContent = cfg.title;
  document.getElementById('bm-score-sub').textContent =
    `${cfg.sub}${last != null ? ` Last time: ${last}.` : ''}`;
  document.getElementById('bm-unit').textContent = cfg.unit;
  document.getElementById('bm-val').textContent = bmScoreVal ?? '—';
  document.getElementById('bm-score').classList.add('open');
}
function bmScoreAdjust(d) {
  const cfg =
    pendingFinisherSave?.cfg ||
    BM_PROMPT[pendingBenchmarkPrompt?.scoreType] ||
    BM_PROMPT.hr;
  // from blank, the first tap lands on the middle of the scale
  bmScoreVal =
    bmScoreVal == null
      ? (cfg.start ?? cfg.min)
      : Math.max(
          cfg.min,
          Math.min(
            cfg.max,
            Math.round((bmScoreVal + d * (cfg.step || 1)) * 10) / 10,
          ),
        );
  document.getElementById('bm-val').textContent = bmScoreVal;
}
document
  .getElementById('bm-minus')
  ?.addEventListener('click', () => bmScoreAdjust(-1));
document
  .getElementById('bm-plus')
  ?.addEventListener('click', () => bmScoreAdjust(1));
document.getElementById('bm-score-save')?.addEventListener('click', () => {
  if (pendingBenchmarkPrompt)
    saveBenchmarkRun(pendingBenchmarkPrompt.id, bmScoreVal);
  if (pendingFinisherSave && bmScoreVal != null)
    pendingFinisherSave.onSave(bmScoreVal);
  pendingBenchmarkPrompt = null;
  pendingFinisherSave = null;
  document.getElementById('bm-score').classList.remove('open');
  renderRehabPage();
  nextScorePrompt();
});
document.getElementById('bm-score-skip')?.addEventListener('click', () => {
  pendingBenchmarkPrompt = null;
  pendingFinisherSave = null;
  document.getElementById('bm-score').classList.remove('open');
  nextScorePrompt();
});

// Which variant of a session runs today — drives every `rotate` pool.
//
// D40 rotation (every anchor and piece slot) is anchored to the BLOCK WEEK,
// not to how many times you've completed the session. Completed-run counting
// drifts: miss a week and the rotation desyncs from the printed plan forever,
// so the sheet on the fridge stops matching the app. Block week can't drift.
// Rehab sessions (no block) fall back to completed runs.
// Calendar-pinned sessions cycle with the block week, so a bare A–P variant
// letter is noise everywhere they're shown ('daily' 2026-08-11; the Sunday
// pair 2026-08-16).
const CAL_PINNED = new Set(['daily', 'sunday', 'wod']);

// ROTATIONS READ blockNow().rotWeek, not the block week: inside a RAMP (a
// restarted block's first weeks) the block week is null but the rotation
// keeps moving — ramp weeks serve the week-11/12 columns, so week 1 is fresh.
const rehabVariantIdx = (sessionId) => {
  if (sessionId?.startsWith('d40')) {
    // blockNow() goes through blockStartISO(), not the raw key — it's what
    // lazily seeds the block, so reading the key directly can return null on
    // a first-run path and silently serve the week-1 variants forever.
    const w = blockNow().rotWeek;
    return w == null ? 0 : w - 1;
  }
  // 'daily' is CALENDAR-PINNED like the lift rotation (2026-08-11): the k-th
  // rehab day of block week w serves variant (w-1)·4 + k, so a full week
  // always serves each topper exactly once, the printed sheet can never
  // drift, and a missed day never desyncs the app from the fridge. The
  // rotating distillate slot rides the same index (8-deep pool → each
  // supporting movement ~once per two weeks).
  if (sessionId === 'daily') {
    const w = blockNow().rotWeek;
    const day = new Date().getDay();
    // rehab days in week order (Mon-start): Tue → Sat (Thursday, slot 1,
    // is a rest day since 2026-11-10). An OFF-day resolves to the NEXT rehab
    // day's slot — browsing on a Friday used to always show Tuesday's Pump,
    // which read as "the finishers never change" (2026-08-15, his report).
    // Sunday looks ahead to NEXT week's Tuesday.
    if (day === 0) {
      return w == null ? 0 : w * 4;
    }
    const slot = { 1: 0, 2: 0, 3: 2, 4: 2, 5: 2, 6: 2 }[day];
    return w == null ? slot : (w - 1) * 4 + slot;
  }
  // Sunday's pair (2026-08-16) is calendar-pinned to the block week, exactly
  // like the lift rotation — a skipped Sunday must never desync the printed
  // sheet from what the app serves.
  // Night Back (2026-12-02) too: its side-hip move steps by phase
  if (sessionId === 'sunday' || sessionId === 'wod' || sessionId === 'night') {
    const w = blockNow().rotWeek;
    return w == null ? 0 : w - 1;
  }
  // Other rehab sessions — per completed run. Salvaged partial runs
  // ('interrupted' entries) don't count: the rotation advances per COMPLETED
  // run, and a pause the program retired was not one.
  return (get('workoutHistory') || []).filter(
    (h) => !h.interrupted && h.rehabId === sessionId,
  ).length;
};
const isProgramSession = (session) => !!session && session.id.startsWith('d40');

const GUIDED_DEFAULT_KG = {
  'pull-up': 0,
  'front-squat': 40,
  'floor-press': 40,
  rdl: 40,
};
function guidedWeightFor(exId) {
  const map = get(GUIDED_WEIGHTS_KEY) || {};
  if (map[exId] != null) return map[exId];
  // No memory yet (e.g. first session after a swap) — the last logged weight
  // for this exercise anywhere in history beats a hardcoded guess.
  const name = GUIDED_EXERCISES[exId]?.name;
  const lastLogs = name ? getLastSession(name) : null;
  const w = lastLogs?.length
    ? Math.max(...lastLogs.map((l) => parseFloat(l.weight) || 0))
    : 0;
  if (w > 0) return w;
  return GUIDED_DEFAULT_KG[exId] ?? 10;
}
// Rep-logged exercises (bodyweight variants) reuse the same memory map — the
// stored number just means reps; the default comes from the range's bottom.
function guidedRepsFor(exId, repsRange) {
  const map = get(GUIDED_WEIGHTS_KEY) || {};
  return map[exId] ?? (Number.parseInt(repsRange, 10) || 5);
}
// The athlete's chosen alternates, keyed by each slot's original exercise.
const SWAPS_KEY = 'kilos-ex-swaps';
// A RAIN SWAP LASTS THE DAY (2026-12-02, his ask: "options if it's raining").
// An exercise marked `swapToday` (the suicides) keeps its swap in this
// day-stamped map instead: high knees today, suicides again next Saturday.
const SWAPS_DAY_KEY = 'kilos-ex-swaps-day';
const todaySwaps = () => {
  const d = get(SWAPS_DAY_KEY);
  return d?.day === dateKey(new Date()) ? d.map || {} : {};
};
// ── Block 01 ────────────────────────────────────────────────────────────────
// The block starts itself on first use — this Monday — so there's no setup
// step between installing and training. Stored as the Monday's ISO date.
const BLOCK_START_KEY = 'kilos-block-start';

// The block begins on a MONDAY — the upcoming one, not the current week's.
// Starting mid-week would make week 1 a stub, and the point of the block is
// that week 1 is a real week you can compare week 12 against. Until it starts
// the program is fully usable, it just isn't counting: train whatever you feel
// like, nothing is "missed".
function upcomingMondayISO(from = new Date()) {
  const m = new Date(from);
  m.setHours(0, 0, 0, 0);
  const daysToMonday = (8 - m.getDay()) % 7; // 0 when today IS Monday
  m.setDate(m.getDate() + daysToMonday);
  return m.toISOString();
}

// One-time correction for devices seeded by the first build, which used the
// CURRENT week's Monday. It must be a ONE-TIME flag, not a heuristic: an
// age-based rule ("start is less than a week old") would re-fire every single
// week once the block is actually running and reset it forever, and a
// "has he trained since?" rule is simply wrong — he trains every day, which
// says nothing about whether the BLOCK began.
const BLOCK_SEED_V2_KEY = 'kilos-block-seed-v2';

// A RESTART (2026-09-21) is a synced record, { start, setAt, ramp }. Only a
// restart ever writes it, and once it exists it outranks the per-device seed
// below on every device (supabase.js merges it last-writer-wins).
const BLOCK_SYNC_KEY = 'kilos-block';

/** Start the block over: RAMP_WEEKS easy weeks from today, then week 1. */
function restartBlock() {
  const start = restartStartISO();
  set(BLOCK_SYNC_KEY, {
    start,
    setAt: new Date().toISOString(),
    ramp: RAMP_WEEKS,
  });
  // the device-local key follows, so a sign-out (which clears synced keys)
  // still leaves this device on the restarted block
  set(BLOCK_START_KEY, start);
  set(DELOAD_SEEN_KEY, null);
  calOpenWeek = null;
  pushData();
}

function blockStartISO() {
  const restart = get(BLOCK_SYNC_KEY);
  if (restart?.start) return restart.start;
  let v = get(BLOCK_START_KEY);
  if (!get(BLOCK_SEED_V2_KEY)) {
    set(BLOCK_SEED_V2_KEY, true);
    // Nobody has ever chosen a start date — the feature shipped with this
    // build — so any stored value is the old auto-seed. Move it to the
    // upcoming Monday, once, and never touch it again.
    if (!v || new Date(v) <= new Date()) {
      v = upcomingMondayISO();
      set(BLOCK_START_KEY, v);
    }
  }
  if (!v) {
    v = upcomingMondayISO();
    set(BLOCK_START_KEY, v);
  }
  return v;
}

// THE SHORT DAY (2026-09-23): a dose chosen on the day, not by the calendar.
// It must be re-applied on EVERY path that rebuilds a queue — the saved run
// carries `dose`, and a rebuild that forgets it produces a different queue,
// which the fingerprint reads as a retired session and salvages.
// THE AMBER DAY (2026-10-10) rides the same path: a run built amber must be
// rebuilt amber on every restore, or the fingerprint salvages it.
// Every dose in the saved string, in a fixed order — each apply* skips the
// part it already carries, so this is safe on a dosed session (round-6 app
// QA: 'short+tired' used to restore as 'tired' and retire the run).
// what the run IS, said in the overview title (round-6 app QA: it always
// read "FULL SESSION", even on a short or stiff-back day)
const DOSE_TITLES = {
  short: 'short version',
  amber: 'lighter day',
  tired: 'short-night version',
  unchecked: 'not checked in yet',
};
const doseTitle = (dose) =>
  ['short', 'amber', 'tired', 'unchecked']
    .filter((p) => hasDose(dose, p))
    .map((p) => DOSE_TITLES[p])
    .join(' · ') || 'full session';
const DOSE_STEPS = {
  short: applyShort,
  amber: applyAmber,
  tired: applyTired,
  unchecked: applyUnchecked,
};
const dosed = (s, dose, noFolds = false) => {
  const d = ['short', 'amber', 'tired', 'unchecked']
    .filter((p) => hasDose(dose, p))
    .reduce((acc, p) => DOSE_STEPS[p](acc), s);
  // the morning rule rides on top of any dose (applyNoFolds is idempotent)
  return noFolds ? applyNoFolds(d) : d;
};

// ── THE MORNING BACK CHECK (2026-10-10, physio QA) ──────────────────────────
// Nothing used to ask how the back answered the last session — and with a
// degenerative disc that answer arrives the NEXT MORNING, not during the set.
// One tap on today's preview: Good / Stiffer than usual / Sore or leg
// symptoms, plus "slept under 5 h". It sets today's dose and gates every
// load increase. One record per date, synced.
const BACK_CHECK_KEY = 'kilos-back-checks';
const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function todayBackCheck() {
  return (get(BACK_CHECK_KEY) || []).find((e) => e.date === dayKey()) || null;
}
function setTodayBackCheck(patch) {
  const all = get(BACK_CHECK_KEY) || [];
  const i = all.findIndex((e) => e.date === dayKey());
  const rec = { ...(i >= 0 ? all[i] : { date: dayKey() }), ...patch };
  if (i >= 0) all[i] = rec;
  else all.push(rec);
  set(BACK_CHECK_KEY, all.slice(-120));
  pushData();
}
// red = back pain worse than usual, or anything into a leg · amber = stiffer
// than usual · tired = a fine back after a short night · green = good ·
// null = not checked in. ('sore' is the pre-2026-10-10 red.)
const RED_BACK = new Set(['worse', 'leg', 'sore']);
function backLevel(c = todayBackCheck()) {
  if (RED_BACK.has(c?.back)) return 'red';
  if (c?.back === 'stiff') return 'amber';
  // the morning after a red one starts amber until he says otherwise — and a
  // short-night tap is NOT saying otherwise (round-4 physio QA: tapping
  // "slept under 5 h" used to lift a carried amber to the full squat)
  if (!c?.back && RED_BACK.has(yesterdayBackCheck()?.back)) return 'amber';
  if (c?.shortSleep) return 'tired';
  if (c?.back === 'good') return 'green';
  return null;
}
function yesterdayBackCheck() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return (get(BACK_CHECK_KEY) || []).find((e) => e.date === dayKey(d)) || null;
}
// ESCALATION (physio QA): repeated bad mornings are a clinician's job, not an
// app's. Three red mornings in two weeks, or leg symptoms twice, says so.
function backEscalation() {
  const since = new Date();
  since.setDate(since.getDate() - 14);
  const recent = (get(BACK_CHECK_KEY) || []).filter(
    (e) => e.date >= dayKey(since),
  );
  const reds = recent.filter((e) => RED_BACK.has(e.back)).length;
  const legs = recent.filter((e) => e.back === 'leg').length;
  if (reds >= 3 || legs >= 2) {
    return `${reds} rough mornings in the last two weeks — book a physio to have it checked.`;
  }
  return '';
}
// PERSISTENT STIFFNESS (round-3 physio QA): five stiff-or-worse mornings in
// two weeks is a load problem before it is a clinical one — the answer is a
// lighter week, offered as one tap right there on the check.
function backWantsDeload() {
  if (deloadActive()) return false;
  const checks = get(BACK_CHECK_KEY) || [];
  const since = (days) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return dayKey(d);
  };
  const stiff = checks.filter(
    (e) => e.date >= since(14) && (e.back === 'stiff' || RED_BACK.has(e.back)),
  ).length;
  // sleep debt counts too (round-6 physio QA): three short nights in a week
  const shortNights = checks.filter(
    (e) => e.date >= since(7) && e.shortSleep,
  ).length;
  return stiff >= 5 || shortNights >= 3;
}

// ── DELOAD = ONE TAP (2026-10-10, coach QA) ─────────────────────────────────
// A deload used to be advice in a dialog. Now it is a week the app runs
// short: every session that week leads with the SHORT dose.
const DELOAD_KEY = 'kilos-deload';
const thisMonday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
};
const deloadActive = () => get(DELOAD_KEY)?.monday === thisMonday();

// The last reps-in-reserve he reported for this lift day's anchor.
// Per LIFT; records from before anchorEx existed match on the session alone.
function lastAnchorRIR(sessionId, exId) {
  const hist = get('workoutHistory') || [];
  for (let i = hist.length - 1; i >= 0; i--) {
    const h = hist[i];
    if (h.anchorRIR == null || h.programId !== sessionId) continue;
    if (!h.anchorEx || h.anchorEx === exId) return h.anchorRIR;
  }
  return null;
}

const blockRampLen = () => get(BLOCK_SYNC_KEY)?.ramp || 0;

// WHAT THE GAP SINCE THE LAST SESSION MEANS FOR TODAY (2026-09-23, his ask:
// "if I haven't worked out in days, what should I do?"). One read of history,
// used by the preview (which dose to lead with), the player (whether the
// anchor eases) and the banner (whether a restart is the honest answer).
const comebackNow = () =>
  comebackAdvice(daysSince(lastSessionDate(get('workoutHistory') || [])));
const blockNow = () => blockState(blockStartISO(), new Date(), blockRampLen());
// Apply the week's phase (volume step) AND its piece formats to a session.
// Safe on anything — returns the session untouched when neither applies.
// Order matters: phase first (it can add a member), then format (which may
// need to compute per-round reps for every member, including the new one).
// A RAMP week replaces the formats: plain EMOM, fewer rounds, the rest minute
// back, no scored finisher (block.js applyRamp).
const phased = (s) => {
  if (!s) return s;
  const b = blockNow();
  if (b.ramp) return applyRamp(applyPhase(s, b.phase), b.ramp);
  return earnedLadders(
    applyFormats(applyPhase(s, b.phase), b.weekInBlock),
    b.weekInBlock,
  );
};

// THE LADDERS ARE EARNED (2026-10-10, round-3/4 coach QA). The pull-up and
// ring-dip rungs (`weekReps`) used to climb on the calendar whatever he
// logged. Now the calendar only serves the first session; after that the
// rung is one rep over the weakest set he logged last time on this day.
// And Monday's pack (week 9+) goes on only after a Monday where every
// pull-up minute hit the top rung — until then it's bodyweight, chasing it.
//
// MONDAY IS A CLUSTER EMOM since 2026-11-16: eight minutes of 3–5, so its
// rung and its pack read MINUTES. A Monday with fewer than six minutes logged
// (a short day, or a four-set Monday from before the EMOM) doesn't steer the
// rung — a 7-rep set from the old format would have opened at 5 a minute.
const LADDER_CAP = 12;
const CLUSTER_MIN_LOGS = 6;
// Monday's pack rule, read off the program: the top rung and the minutes
function pullupPackRule() {
  const a = (getProgramSession('d40-a1')?.blocks || [])
    .flatMap((b) => b.rotate || [b])
    .find((b) => b?.anchor);
  const m = a?.members?.[0];
  if (!m?.pack) return null;
  return { ...m.pack, minutes: a.rounds - (a.warmupRounds || 0) };
}
function pullupPackEarned(rule = pullupPackRule()) {
  if (!rule) return false;
  return (get('workoutHistory') || []).some((h) => {
    if (h.programId !== 'd40-a1') return false;
    const reps = h.exercises
      ?.find((e) => e.name === 'Strict Pull-Up')
      ?.logs?.filter((l) => !l.eased)
      .map((l) => parseInt(l.reps, 10));
    return reps?.length >= rule.minutes && reps.every((r) => r >= rule.top);
  });
}
function earnedLadders(session, week) {
  if (!session?.blocks || !isProgramSession(session)) return session;
  const hist = get('workoutHistory') || [];
  const lastOnThisDay = (name, minLogs = 1) => {
    for (let i = hist.length - 1; i >= 0; i--) {
      const h = hist[i];
      if (h.programId !== session.id) continue;
      const logs = h.exercises
        ?.find((e) => e.name === name)
        ?.logs?.filter((l) => !l.eased && parseInt(l.reps, 10) > 0);
      if (logs?.length >= minLogs) return logs.map((l) => parseInt(l.reps, 10));
    }
    return null;
  };
  const gate = (m, b) => {
    if (!m?.weekReps && !m?.ladderCap) return m;
    const name = GUIDED_EXERCISES[m.ex]?.name;
    const done = name && lastOnThisDay(name, b?.cluster ? CLUSTER_MIN_LOGS : 1);
    // the pack phase: Monday's anchor, week 9 on
    if (m.pack && week >= m.pack.from) {
      const { top, restart } = m.pack;
      if (pullupPackEarned()) {
        // THE LADDER KEEPS CLIMBING WITH THE PACK ON (round-5 coach QA: a
        // calendar reset after a strong bodyweight run was a four-week
        // deload). First pack day: back to the restart rung. After that:
        // weakest + 1; every minute at the top → more weight, back down.
        const packDays = hist.filter(
          (h) => h.programId === session.id && h.pullupPackKg > 0,
        );
        const last = packDays.at(-1);
        const packReps = last?.exercises
          ?.find((e) => e.name === name)
          ?.logs?.filter((l) => !l.eased)
          .map((l) => parseInt(l.reps, 10))
          .filter((r) => r > 0);
        if (packReps?.length) {
          if (packReps.every((r) => r >= top)) {
            return {
              ...m,
              reps: String(restart),
              note: `Every ${top} owned at ${last.pullupPackKg} kg — add 2.5 kg and drop to ${restart} a minute.`,
            };
          }
          return {
            ...m,
            reps: String(Math.min(top, Math.min(...packReps) + 1)),
            note: `Pack on — ${last.pullupPackKg} kg, same as last time.`,
          };
        }
        return {
          ...m,
          reps: String(restart),
          note: 'Pack on — start at 2.5 kg. Log its kilos after the session.',
        };
      }
      const reps = done
        ? String(Math.min(top, Math.min(...done) + 1))
        : String(m.reps);
      return {
        ...m,
        reps,
        note: `No pack yet — bodyweight, chasing ${top} every minute. Own them all and it goes on.`,
      };
    }
    if (!done) return m;
    // BOTH WAYS (round-4 coach QA): the rung is his weakest logged set + 1 —
    // a strong day pulls the ladder up, a missed one holds it — capped at 12
    // (past that, the pack is the lever)
    const cap = m.ladderCap || LADDER_CAP;
    const weakest = Math.min(...done);
    // at the cap: the move's own next step takes over (`ladderNext`)
    if (weakest >= cap && m.ladderNext) {
      return { ...m, reps: String(cap), note: m.ladderNext };
    }
    const rung = Math.min(cap, weakest + 1);
    return String(rung) === String(m.reps) ? m : { ...m, reps: String(rung) };
  };
  const shape = (b) =>
    b?.members?.some((m) => m.weekReps || m.ladderCap)
      ? { ...b, members: b.members.map((m) => gate(m, b)) }
      : b;
  return {
    ...session,
    blocks: session.blocks.map((b) =>
      b.rotate ? { ...b, rotate: b.rotate.map(shape) } : shape(b),
    ),
  };
}

// The athlete's own swaps sit ON TOP of the phase's: a deliberate choice in
// the player always beats the programmed rotation.
const getSwaps = () => ({
  ...blockNow().swaps,
  ...(get(SWAPS_KEY) || {}),
  ...todaySwaps(),
});
function saveGuidedWeight(exId, kg) {
  const map = get(GUIDED_WEIGHTS_KEY) || {};
  map[exId] = kg;
  set(GUIDED_WEIGHTS_KEY, map);
}

let rhSession = null;
let rhQueue = [];
let rhVariant = 0; // which rotation built rhQueue — persisted, so rebuilds match
let rhPhase = 1; // which block phase built rhQueue — persisted for the same reason
let rhDose = null; // 'short' when this run is the bad-night version
let rhNoFolds = false; // the morning rule: this run skips the held folds
let rhEaseLoad = false; // a week+ away: the anchor target steps back, not up
// A benchmark's time score must measure the WORK. rhStartedAt is when the
// player opened, which includes the 10s prep and however long the notes were
// read for; and a crash-restore the next morning would otherwise score ~12h.
let rhFirstWorkAt = null; // when the first working step was reached
let rhAwayMs = 0; // time the app was closed mid-run, reconstructed on restore
const rhWorkSecs = () =>
  rhFirstWorkAt == null
    ? 0
    : Math.max(0, (Date.now() - rhFirstWorkAt - rhAwayMs) / 1000);
let rhIdx = 0;
let rhRemainMs = 0;
let rhEndsAt = 0;
let rhRunning = false;
let rhInterval = null;
let rhStartedAt = null;
let rhCounted = new Set(); // step indices whose set already counted (idempotent)
// Mirrors rhCounted for EMOM logging: replaying a minute (tap back, let it run
// out again) must not push the same set twice — that would inflate volume and
// re-fire a PR toast.
const rhLoggedEmom = new Set();
let rhLiftSets = []; // [{weight, reps}] logged RDL sets
// Two-stage logging for range prescriptions ("5–8"): first tap flips the
// stepper to reps (prefilled at the range top), second tap logs the truth.
// null = weight stage. Exact prescriptions stay single-tap.
let rhPendingReps = null;
let rhAnchorReps = null; // a heavy-lift set's reps done, while its minute runs
// the REPS DONE he dialled, kept across a refresh (round-6 app QA)
let rhArSaved = null; // { idx, reps }
const repsIsRange = (r) => /\d\D+\d/.test(String(r ?? ''));
let rhWeightKg = 40;
let rhLastBeepSec = null;
const rhTempoMem = { key: null }; // cue dedupe for timed tempo sets
let rhStepEnteredAt = Date.now(); // for estimating manual-step time remaining
let rhAnnouncedIdx = -1; // last step index already announced (no double cues)
let rhLastSave = 0;
let rhWakeLock = null;
let rhWallInterval = null;
let rhGuide = null; // active tempo guide on a self-paced set
let rhGuideInterval = null;
let rhVoiceOn = get(REHAB_VOICE_KEY) ?? true;
// Coach lines (form reminders + sparse pushes): at most one per step, only on
// a free mic — they never collide with counting or announcements.
let rhStepSpoke = false; // a coach line already used this step's quiet window
let rhLastFormExId = null; // rest-window form cue fires once per exercise change
const rhCueRot = new Map(); // exId → lines spoken this session (rotates the list)

const rhStep = () => rhQueue[rhIdx];

// Prefer a male coach voice. The Web Speech API has no gender field, so match
// known male system voices by name (Apple, Chrome, Windows — in preference
// order, US-accent first), taking an Enhanced/Premium variant when the device
// has one. Voices load async, so re-resolve until the list is populated.
const RH_MALE_VOICES = [
  'aaron',
  'daniel',
  'alex',
  'reed',
  'evan',
  'arthur',
  'google uk english male',
  'microsoft david',
  'microsoft mark',
  'microsoft guy',
  'rishi',
  'fred',
];
let rhVoice = null;

function rhRefreshVoice() {
  if (typeof speechSynthesis === 'undefined') return;
  let voices = [];
  try {
    voices = speechSynthesis.getVoices() || [];
  } catch {}
  if (!voices.length) return; // not loaded yet — try again on the next cue
  const english = voices.filter((v) => /^en/i.test(v.lang || ''));
  rhVoice = null;
  for (const name of RH_MALE_VOICES) {
    const matches = english.filter((v) => v.name.toLowerCase().includes(name));
    if (matches.length) {
      rhVoice =
        matches.find((v) => /enhanced|premium/i.test(v.name)) || matches[0];
      break;
    }
  }
}
if (typeof speechSynthesis !== 'undefined') {
  rhRefreshVoice();
  speechSynthesis.addEventListener?.('voiceschanged', rhRefreshVoice);
}

// The coach's clips live in public/voice/<slug>.m4a (Brian, generated by
// scripts/generate-voice.mjs; a personal recording under the same name takes
// over — see VOICE-RECORDING.md). Every clip is fetched and decoded ONCE into
// an AudioBuffer: buffer sources start sample-accurate and, once the context
// is unlocked by the first tap, play from timers on iOS — which fresh
// HTMLAudio and speechSynthesis do not. fetch needs no gesture either, so a
// clip's existence is no longer probed through an <audio> element's
// canplaythrough (which iOS only fires reliably inside a tap).
const rhClipCache = new Map(); // slug → url | null (null = known missing)
const rhClipBuffers = new Map(); // slug → AudioBuffer (beat-accurate playback)
const rhClipLoads = new Map(); // slug → in-flight Promise<AudioBuffer|null>
function rhLoadClip(slug) {
  if (rhClipBuffers.has(slug)) return Promise.resolve(rhClipBuffers.get(slug));
  if (rhClipLoads.has(slug)) return rhClipLoads.get(slug);
  const load = (async () => {
    for (const ext of ['m4a', 'mp3', 'webm']) {
      const url = `/voice/${slug}.${ext}`;
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        // the dev server answers a missing file with index.html — decoding
        // is the real existence test, not the status
        const buf = await ensureCtx().decodeAudioData(await res.arrayBuffer());
        rhClipCache.set(slug, url);
        rhClipBuffers.set(slug, buf);
        return buf;
      } catch {}
    }
    rhClipCache.set(slug, null);
    return null;
  })();
  rhClipLoads.set(slug, load);
  load.then(() => rhClipLoads.delete(slug));
  return load;
}
// One voice, one mic: announcements (rest / get set / side — go) outrank
// tempo words; tempo counts DROP rather than talk over anything; a phase
// word may cut a lingering count's tail. Without this, the buffer channel
// and the announcement channel play simultaneously — audible pile-ups at
// set start ("go" + "lift") and set end (last count + "rest").
// The rules live in workout/voiceMic.js (pure, unit-tested); this side owns
// the channel state. TTS is the third voice on the same mic — see rhSay.
let rhBufSrc = null;
let rhBufUntil = 0;
let rhAnnounceUntil = 0;
const rhAnnounceActive = () => Date.now() < rhAnnounceUntil;
function rhStopBuf() {
  try {
    rhBufSrc?.stop();
  } catch {}
  rhBufSrc = null;
  rhBufUntil = 0;
}
// Utterance ownership: a cancelled utterance's end event must not release a
// mic window a newer speaker holds, so every takeover bumps the token.
let rhTtsToken = 0;
// Our own bound on an utterance's life. WebKit can leave `speaking` stuck
// true after cancel(); trusted alone, that held the mic for the whole
// session — every count and coach line dropped.
let rhTtsUntil = 0;
function rhTtsActive() {
  if (Date.now() >= rhTtsUntil) return false;
  try {
    return typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking;
  } catch {
    return false;
  }
}
function rhStopTts() {
  rhTtsToken += 1;
  rhTtsUntil = 0;
  if (typeof speechSynthesis === 'undefined') return;
  try {
    speechSynthesis.cancel();
  } catch {}
}
// Is anyone talking (or holding the window)? Coach lines are polite — they
// only take a FREE mic, unlike announcements, which seize it.
const rhMicFree = () =>
  !rhAnnounceActive() &&
  !rhAnnSrcs &&
  !rhTtsActive() &&
  Date.now() >= rhBufUntil;
function rhPlayBuf(slug, opts = {}) {
  const buf = rhClipBuffers.get(slug);
  if (!buf) return false;
  const ctx = ensureCtx();
  // a count that can't sound NOW must not queue up on a parked context and
  // fire late as a ghost
  if (ctx.state !== 'running') return false;
  // Gate on the live sources too — window arithmetic can drift, but a playing
  // chain or a talking synthesizer cannot.
  const mic = mayInterject(
    {
      now: Date.now(),
      announceUntil: rhAnnounceUntil,
      announceLive: !!rhAnnSrcs || rhTtsActive(),
      bufUntil: rhBufUntil,
    },
    { cut: opts.cut },
  );
  if (!mic.speak) return false;
  if (mic.stopBuf) rhStopBuf();
  const now = Date.now();
  try {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(ctx.currentTime);
    rhBufSrc = src;
    rhBufUntil = now + buf.duration * 1000;
    src.onended = () => {
      if (rhBufSrc === src) {
        rhBufSrc = null;
        rhBufUntil = 0;
      }
    };
    return true;
  } catch {
    return false;
  }
}
// Announcement playback through the AudioContext (gesture-free on iOS).
// The whole phrase is scheduled on the context clock in one go — each clip
// starts the sample the previous one ends, so nothing rides on onended
// latency — and it is scheduled ONLY once the context is actually running.
// A parked context (screen lock, a call, Siri) used to accept the first clip
// and play it whenever it woke, seconds late, while a deadline check dropped
// the rest: "next —" and no name. Now the phrase waits up to 1.5s for the
// context and is dropped WHOLE past that — a cue belongs to its moment.
let rhAnnSrcs = null; // the scheduled sources of the phrase on the mic
// Chain generation: stopping a source FIRES its onended, so every takeover
// bumps the token and a stale phrase's callbacks find themselves orphaned
// (without it, cutting off "next — band lateral raise" resurrected its
// remaining clips on top of "twelve reps — go": his 2026-08-14 report).
let rhAnnGen = 0;
let rhClipAudio = null;
function rhStopAnnounce() {
  rhAnnGen += 1; // orphan any pending chain BEFORE stop() triggers onended
  for (const src of rhAnnSrcs || []) {
    try {
      src.stop();
    } catch {}
  }
  rhAnnSrcs = null;
  // the HTMLAudio fallback is the same voice on the same mic — a buffer
  // chain or TTS taking over used to leave it talking underneath
  try {
    rhClipAudio?.pause();
  } catch {}
  rhClipAudio = null;
}
// Run fn(true) once the context is running — now, or within limitMs of a
// resume; past that, fn(false) so the caller drops its cue instead of
// playing it late.
function rhWhenRunning(ctx, fn, limitMs = 1500) {
  if (ctx.state === 'running') {
    fn(true);
    return;
  }
  let settled = false;
  const settle = (ok) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    ctx.removeEventListener?.('statechange', onChange);
    fn(ok);
  };
  const onChange = () => {
    if (ctx.state === 'running') settle(true);
  };
  ctx.addEventListener?.('statechange', onChange);
  const timer = setTimeout(() => settle(false), limitMs);
  try {
    ctx.resume().then(onChange, () => {});
  } catch {}
}
// delayMs: the tone lead — the voice starts as the step's tone decays, not
// under it (simultaneous tone + first word was the "mixed" audio at every
// set start and set end).
function rhPlayClipSeq(slugs, { delayMs = 0 } = {}) {
  const ctx = ensureCtx();
  rhStopBuf(); // announcements outrank tempo words
  rhStopAnnounce();
  rhStopTts(); // …and replace a still-talking TTS announcement
  const gen = rhAnnGen; // claimed after the stops — this phrase owns the mic
  const bufs = slugs.map((sl) => rhClipBuffers.get(sl)).filter(Boolean);
  if (!bufs.length) return;
  const totalMs = bufs.reduce((sum, b) => sum + b.duration, 0) * 1000;
  // claim the mic from the tone lead on — a count must not sneak in
  rhAnnounceUntil = Date.now() + delayMs + totalMs + 400;
  rhWhenRunning(ctx, (ok) => {
    if (gen !== rhAnnGen) return; // a newer voice took the mic while we waited
    if (!ok) {
      rhAnnounceUntil = 0; // too late — dropped whole, not half
      return;
    }
    let t = ctx.currentTime + delayMs / 1000;
    const srcs = bufs.map((buf) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(t);
      t += buf.duration;
      return src;
    });
    rhAnnSrcs = srcs;
    // re-anchor on the real start — the wait may have eaten the estimate
    rhAnnounceUntil = Date.now() + delayMs + totalMs + 400;
    srcs[srcs.length - 1].onended = () => {
      if (gen !== rhAnnGen) return;
      rhAnnSrcs = null;
      rhAnnounceUntil = 0;
    };
  });
}

// HTMLAudio fallback — only while a clip is still decoding (see rhCueSay).
function rhPlayClips(urls, { delayMs = 0 } = {}) {
  rhStopBuf();
  rhStopAnnounce();
  rhStopTts();
  const gen = rhAnnGen; // same ownership rule as the buffer chain — a clip
  // that ends naturally in the same beat a new voice starts must not
  // resurrect its old chain over it
  // ceiling estimate keeps the mic reserved even if `ended` never fires
  // (autoplay rejection); the chain clears it early on real completion.
  rhAnnounceUntil = Date.now() + delayMs + urls.length * 1100;
  const done = () => {
    if (gen === rhAnnGen) rhAnnounceUntil = 0;
  };
  const next = (i) => {
    if (gen !== rhAnnGen) return;
    if (i >= urls.length) {
      done();
      return;
    }
    rhClipAudio = new Audio(urls[i]);
    rhClipAudio.onended = () => next(i + 1);
    rhClipAudio.play().catch(done);
  };
  if (delayMs > 0) setTimeout(() => next(0), delayMs);
  else next(0);
}
// Speak a cue from parts. Decoded-buffer clips first (play from timers on
// iOS), HTMLAudio second (still fine mid-gesture), TTS last.
let rhCueGen = 0; // a newer cue orphans one still waiting on its decode
function rhCueSay(parts, ttsText, opts = {}) {
  if (!rhVoiceOn) return;
  const gen = ++rhCueGen;
  const play = () => {
    if (parts.length && parts.every((slug) => rhClipBuffers.get(slug))) {
      rhPlayClipSeq(parts, opts);
      return;
    }
    const urls = parts.map((slug) => rhClipCache.get(slug));
    if (urls.length && urls.every(Boolean)) {
      rhPlayClips(urls, opts);
      return;
    }
    rhSay(ttsText ?? parts.join(' ').replace(/-/g, ' '), opts);
  };
  // A clip still decoding (the first cue right after open, a slow phone) is
  // a beat away from being the right voice — wait for it rather than fall
  // through to TTS, which iOS won't voice. Capped so a cue can never arrive
  // late; a newer cue orphans the wait.
  const pending = parts.filter(
    (slug) => !rhClipBuffers.get(slug) && rhClipLoads.has(slug),
  );
  if (!pending.length) {
    play();
    return;
  }
  rhStopBuf();
  rhStopAnnounce();
  rhStopTts();
  rhAnnounceUntil = Date.now() + 700; // hold the mic while we wait
  Promise.race([
    Promise.all(pending.map(rhLoadClip)),
    new Promise((resolve) => setTimeout(resolve, 600)),
  ]).then(() => {
    if (gen === rhCueGen) play();
  });
}

function rhSay(text, { delayMs = 0 } = {}) {
  if (!rhVoiceOn || typeof speechSynthesis === 'undefined') return;
  try {
    // A TTS announcement takes the whole mic, same as a clip announcement —
    // without this, counts keep playing under the synthesized voice (the
    // audible overlap when a recorded clip is missing).
    rhStopBuf();
    rhStopAnnounce();
    rhStopTts();
    // Claim the window for the estimated spoken length; the real end releases
    // it early. Token-guarded so a cancelled utterance can't free a window a
    // newer speaker owns.
    const token = ++rhTtsToken;
    const est = ttsWindowMs(text);
    rhAnnounceUntil = Date.now() + delayMs + est;
    rhTtsUntil = Date.now() + delayMs + est * 2;
    const speak = () => {
      if (token !== rhTtsToken) return;
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.05;
      if (!rhVoice) rhRefreshVoice();
      if (rhVoice) {
        // A bad/stale voice must never silence the cue — fall back to default.
        try {
          u.voice = rhVoice;
        } catch {}
      }
      const release = () => {
        if (token !== rhTtsToken) return;
        rhAnnounceUntil = 0;
        rhTtsUntil = 0;
      };
      u.onend = release;
      u.onerror = release;
      speechSynthesis.speak(u);
    };
    if (delayMs > 0) setTimeout(speak, delayMs);
    else speak();
  } catch {}
}

// ── HOW MUCH THE COACH TALKS (2026-08-10) ──────────────────────────────────
// MINIMAL is the default and it is the whole spec he asked for: the 3-2-1
// count-in, the name of what is coming next, and the tone that ends the step.
// No form lines, no "halfway", no tempo phase words, no rep numbers. The
// reason is the program, not taste — every piece is an EMOM now, so the clock
// is already talking and a coach on top of it is noise.
//
// The lines themselves are NOT deleted: FORM_CUES still exists, the recorded
// clips still generate, and flipping this key to 'full' brings all of it back
// — which matters because the rehab's 2–4 minute holds are the one place a
// spoken cue still earns its slot.
const COACH_LEVEL_KEY = 'kilos-coach-level';
const rhCoachMinimal = () => (get(COACH_LEVEL_KEY) || 'minimal') === 'minimal';

// A coach line: speaks only when nobody else is (or is about to), and burns
// this step's one quiet-window slot so a session never turns chatty.
function rhCoachLine(parts, ttsText) {
  if (!rhVoiceOn || !rhMicFree()) return false;
  rhStepSpoke = true;
  rhCueSay(parts, ttsText);
  return true;
}
// The exercise's form reminder ("lower back stays on the floor"), rotating
// through its lines so consecutive sets and consecutive days differ.
function rhFormCue(exId) {
  if (rhCoachMinimal()) return false;
  const cue = pickFormCue(exId, rhVariant + (rhCueRot.get(exId) || 0));
  if (!cue) return false;
  if (!rhCoachLine([cue.slug], cue.text)) return false;
  rhCueRot.set(exId, (rhCueRot.get(exId) || 0) + 1);
  return true;
}

function rhCue(kind) {
  if (kind === 'work') {
    // the LANDING: one long unmistakable tone — the CrossFit-timer "go"
    beep(1000, 0.55);
  } else if (kind === 'rest') {
    beep(392, 0.3);
  } else if (kind === 'switch') {
    beep(523, 0.12);
    setTimeout(() => beep(523, 0.12), 170);
  } else if (kind === 'rep') {
    beep(520, 0.05);
  } else if (kind === 'count') {
    // 3-2-1: short bright beeps clearly ABOVE the in-set tick; the landing
    // (long work tone / low rest tone) is the "long beep".
    beep(1000, 0.12);
  } else if (kind === 'finish') {
    beep(660, 0.12);
    setTimeout(() => beep(830, 0.12), 160);
    setTimeout(() => beep(990, 0.24), 320);
  }
}

// The voice starts as the step's tone decays — long enough that the tone is
// out of the way, short enough that the word still belongs to the beat.
const TONE_LEAD_MS = { work: 350, rest: 250, switch: 300, finish: 550 };

// Arriving at a step: distinct tone + spoken cue, so ears alone carry you.
// WHAT is said is pure (workout/announce.js) and runs under
// scripts/verify-voice.mjs over every reachable queue, so a cue cannot reach
// the player without a clip behind it.
function rhAnnounceStep(step) {
  rhAnnouncedIdx = rhIdx;
  rhStepSpoke = false; // each step gets one fresh quiet-window slot
  const overlay = document.getElementById('rehab-player');
  let lead = 0;
  if (step.kind === 'work') {
    // the LANDING: one long unmistakable tone — the CrossFit-timer "go"
    rhCue('work');
    lead = TONE_LEAD_MS.work;
    // Quick edge flash — the visual "GO" that can't be missed mid-set.
    overlay.classList.remove('rp-flash');
    void overlay.offsetWidth;
    overlay.classList.add('rp-flash');
  } else if (step.phase === 'SWITCH SIDES') {
    rhCue('switch');
    lead = TONE_LEAD_MS.switch;
  } else if (step.phase === 'REST') {
    rhCue('rest');
    lead = TONE_LEAD_MS.rest;
  } // BREATHE micro-rests stay silent — the 3-2-1 ticks carry them
  navigator.vibrate?.(step.kind === 'work' ? 120 : 60);

  const cue = announceCue(rhQueue, rhIdx, {
    minimal: rhCoachMinimal(),
    exercises: GUIDED_EXERCISES,
    nextWorkLabel,
  });
  if (cue) rhCueSay(cue.parts, cue.text, { delayMs: lead });
}

function rhPersist() {
  if (!rhSession) {
    try {
      localStorage.removeItem(REHAB_STATE_KEY);
    } catch {}
    // tombstone: a finish/discard here must stop every other device from
    // offering this run — last write wins, so stamp it now
    rhWriteEnvelope(null);
    rhQueueActiveSync();
    return;
  }
  set(REHAB_STATE_KEY, {
    sessionId: rhSession.id,
    variant: rhVariant,
    // The queue FINGERPRINT is what makes resuming safe across program edits:
    // a saved index only means anything on the exact queue it was built
    // against, and that queue's shape depends on four files (session data,
    // block.js phases/formats, the engine, the swap map). A hand-bumped
    // version constant can't see a reshape in a file nobody remembered to
    // bump — the fingerprint sees every one. Mismatch on restore → the run
    // is salvaged into history instead of resumed onto the wrong steps.
    queueSig: rhQueueSig(rhQueue),
    idx: rhIdx,
    remainMs: rhRunning ? Math.max(0, rhEndsAt - Date.now()) : rhRemainMs,
    running: rhRunning,
    startedAt: rhStartedAt,
    counted: [...rhCounted],
    loggedEmom: [...rhLoggedEmom],
    phase: rhPhase, // the queue's shape depends on it — see openRehabPlayer
    dose: rhDose, // ditto: 'short' means half a day, and the queue shows it
    noFolds: rhNoFolds, // ditto: the morning rule removed the folds
    firstWorkAt: rhFirstWorkAt,
    awayMs: rhAwayMs,
    liftSets: rhLiftSets,
    weightKg: rhWeightKg,
    arSaved: rhArSaved,
    // the for-time score survives a refresh — without these, a mid-piece
    // crash restores with ELAPSED back at 0:00 and the score lies
    pieceStarts: rhPieceStarts,
    pieceFinal: rhPieceFinal,
    runId: rhRunId,
    savedAt: Date.now(),
  });
  rhLastSave = Date.now();
  // the same payload rides to the cloud as the handoff envelope
  rhWriteEnvelope(get(REHAB_STATE_KEY));
  rhQueueActiveSync();
}

const rhQueueSig = (q) =>
  (q || [])
    .map((s) => `${s.kind}:${s.exId}:${s.secs || 0}:${s.reps || ''}`)
    .join('|');

// A paused run that can no longer resume must still reach history — losing a
// logged set is the one thing this app must never do. Built ONLY from the
// saved state (never from session lookups): the sessions it exists for are
// exactly the ones that no longer exist. Runs in a try/catch because it is
// reachable from the boot path, where a throw is a white screen.
function rhSalvageStale(saved) {
  try {
    localStorage.removeItem(REHAB_STATE_KEY);
  } catch {}
  // end the run in the envelope too — without this, an adopted state that
  // fails the fingerprint re-adopts and re-salvages on every pull, forever
  rhWriteEnvelope(null, { force: true, runId: saved?.runId });
  rhQueueActiveSync();
  try {
    const lifts = saved.liftSets || [];
    const setsDone = Math.max(saved.counted?.length || 0, lifts.length);
    const notice = (text) => {
      const note = document.createElement('div');
      note.className = 'save-fail-note';
      note.setAttribute('role', 'alert');
      note.textContent = text;
      document.body.appendChild(note);
      setTimeout(() => note.remove(), 6000);
    };
    if (!setsDone) {
      notice('The program changed — your paused session was retired.');
      return;
    }
    const isLift = String(saved.sessionId || '').startsWith('d40');
    const label = getGuidedSession(saved.sessionId)?.name || saved.sessionId;
    const name = `${isLift ? 'Density 40' : 'Rehab'} · ${label} (interrupted)`;
    // Dated when the work HAPPENED, not when it was salvaged — a stale date
    // keeps today's plan honest, marks the right calendar day, and doubles as
    // the dedupe key (same one the cloud merge uses), so a second tab
    // re-salvaging the same run is a no-op.
    const when = new Date(saved.savedAt || saved.startedAt || Date.now());
    const date = when.toISOString();
    const rawMs =
      (saved.savedAt || 0) -
      (saved.startedAt || saved.savedAt || 0) -
      (saved.awayMs || 0);
    const secs = Math.max(0, Math.round(rawMs / 1000));
    const duration = `${Math.floor(secs / 60)}:${(secs % 60).toString().padStart(2, '0')}`;
    const byEx = new Map();
    for (const l of lifts) {
      const k = l.name || l.exId || 'Unknown';
      if (!byEx.has(k)) byEx.set(k, []);
      byEx.get(k).push({ weight: l.weight, reps: l.reps, done: true });
    }
    const entry = {
      name,
      type: isLift ? 'strength' : 'rehab',
      ...(isLift
        ? { programId: saved.sessionId }
        : { rehabId: saved.sessionId }),
      // a retired partial: the calendar still counts the day as trained, but
      // variant rotation ignores it — only COMPLETED runs advance a pool
      interrupted: true,
      ...(hasDose(saved.dose, 'short') || hasDose(saved.dose, 'amber')
        ? { short: true }
        : {}),
      date,
      duration,
      totalWeight: Math.round(
        lifts.reduce(
          (s, l) => s + (l.weight || 0) * (parseInt(l.reps, 10) || 0),
          0,
        ),
      ),
      sets: setsDone,
      newPRs: [],
      exercises: [...byEx.entries()].map(([n, logs]) => ({
        name: n,
        sets: logs.length,
        logs,
      })),
    };
    // The key is already gone (synchronous, so every caller in this render
    // pass agrees); the write and the re-render wait for the pass to finish.
    queueMicrotask(() => {
      const hist = get('workoutHistory') || [];
      if (!hist.some((h) => h.date === date && h.name === name)) {
        hist.push(entry);
        set('workoutHistory', hist);
        pushData();
      }
      notice(
        `The program changed — ${setsDone} logged set${setsDone === 1 ? '' : 's'} moved to history.`,
      );
      renderHome();
    });
  } catch {}
}

// Adopt another device's paused run, carefully: never over a LIVE session
// here, never over a DIFFERENT local pause, and our own echo is ignored.
// Writing REHAB_STATE_KEY is all it takes — every resume path downstream
// goes through rhRestorable(), so the queue fingerprint still gets the
// final word (a mismatched program salvages instead of resuming).
function rhAdoptCloudSession() {
  if (rhSession) return false;
  const env = get(ACTIVE_SYNC_KEY);
  let local = get(REHAB_STATE_KEY);
  // a run finished or discarded ANYWHERE is over everywhere — checked before
  // the own-device guard, because the merged envelope may be this device's
  // own while its ended list came from the phone. Then fall through: the
  // phone's NEW run is exactly what this device should offer next.
  let retired = false;
  if (local?.runId && env?.ended?.includes(local.runId)) {
    try {
      localStorage.removeItem(REHAB_STATE_KEY);
    } catch {}
    local = null;
    retired = true;
  }
  if (!env || env.deviceId === rhDeviceId) return retired;
  const hasSets = (st) =>
    (st?.counted?.length || 0) > 0 || (st?.liftSets?.length || 0) > 0;
  if (env.state == null) {
    // tombstone — clears ONLY the run it names; a different local run
    // (different nonce) is someone else's business, never touched. Legacy
    // states without a runId fall back to recency.
    if (!local) return retired;
    const sameRun = env.runId && local.runId === env.runId;
    const legacyNewer = !local.runId && env.updatedAt > (local.savedAt || 0);
    if (sameRun || legacyNewer) {
      try {
        localStorage.removeItem(REHAB_STATE_KEY);
      } catch {}
      return true;
    }
    return false;
  }
  if (!local) {
    set(REHAB_STATE_KEY, env.state);
    return true;
  }
  const sameRun = env.state.runId && local.runId === env.state.runId;
  if (sameRun) {
    // the same run continued elsewhere: PROGRESS beats wall clocks (a
    // fast phone clock must not roll back logged sets), recency breaks ties
    const progress = (st) => st?.counted?.length || 0;
    const ahead =
      progress(env.state) > progress(local) ||
      (progress(env.state) === progress(local) &&
        env.updatedAt > (local.savedAt || 0));
    if (ahead) {
      set(REHAB_STATE_KEY, env.state);
      return true;
    }
    return false;
  }
  // a DIFFERENT run is parked here — if it holds logged sets it is
  // untouchable; an empty shell yields to newer foreign work
  if (!hasSets(local) && env.updatedAt > (local.savedAt || 0)) {
    set(REHAB_STATE_KEY, env.state);
    return true;
  }
  return false;
}

// THE one gate every resume path goes through. Returns { session, saved } only
// when the saved run can restore onto the exact queue it was paused on;
// anything else is salvaged (and the state cleared) so a resume can never land
// mid-way through a DIFFERENT workout.
function rhRestorable() {
  // A LIVE run is never salvaged — its queue is in memory and rhPersist keeps
  // the save current; the fingerprint is only meaningful for a run that
  // isn't. Without this, a Home re-render during a session that straddled a
  // week boundary would retire the session out from under the open player.
  if (rhSession) {
    const saved = get(REHAB_STATE_KEY);
    return saved ? { session: rhSession, saved } : null;
  }
  const saved = get(REHAB_STATE_KEY);
  if (!saved?.sessionId) return null;
  const session = getGuidedSession(saved.sessionId);
  if (session && saved.queueSig) {
    try {
      const q = buildStepQueue(
        dosed(
          applyPhase(session, saved.phase ?? blockNow().phase),
          saved.dose,
          saved.noFolds,
        ),
        getSwaps(),
        saved.variant ?? rehabVariantIdx(session.id),
      );
      if (rhQueueSig(q) === saved.queueSig) return { session, saved };
    } catch {}
  }
  rhSalvageStale(saved);
  return null;
}

async function rhAcquireWakeLock() {
  try {
    rhWakeLock = await navigator.wakeLock?.request('screen');
  } catch {
    /* not supported / denied — fine */
  }
}
function rhReleaseWakeLock() {
  try {
    rhWakeLock?.release();
  } catch {}
  rhWakeLock = null;
}

function rhFmt(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}

// Time left in the whole session: the current step's remaining clock plus all
// steps still ahead (self-paced lift sets estimated at 35s each).
function rhSessionRemainMs() {
  const step = rhStep();
  let ms = 0;
  if (step) {
    ms = step.manual
      ? Math.max(0, 35000 - (Date.now() - rhStepEnteredAt))
      : rhRemainMs;
  }
  for (let i = rhIdx + 1; i < rhQueue.length; i++) {
    ms += (rhQueue[i].secs ?? 35) * 1000;
  }
  return ms;
}

function rhRenderSessionRemain() {
  // the time on top, LEFT as a caption under it (2026-10-09) — side by side
  // it took the header's width, and the block name is what needs it
  document.getElementById('rp-count').innerHTML =
    `${rhFmt(rhSessionRemainMs())}<span class="rp-count-k">LEFT</span>`;
}

// A for-time piece counts UP from when the piece began — that number IS the
// score, so it has to be on screen while the work happens. Started lazily on
// the first step of the piece and cleared when the piece ends.
let rhPieceStartedAt = null;
let rhPieceName = null;
let rhPieceInterval = null;
// name → epoch of the piece's FIRST step this run. Re-entering a piece (a
// back-tap to check the prep card, a mid-piece refresh) must continue the
// clock, never restart it — the elapsed number is the score.
let rhPieceStarts = {};
// The last finished piece's time, held for the finish entry — "Score = time"
// is only a real promise if the number survives the piece ending.
let rhPieceFinal = null;
// The main tick loop only runs on countdown steps (rhPlay bails on manual
// ones), so a self-paced piece needs its own repaint or the clock freezes on
// its first frame.
function rhStopPieceClock() {
  if (rhPieceInterval) clearInterval(rhPieceInterval);
  rhPieceInterval = null;
  if (rhPieceName && rhPieceStartedAt != null) {
    rhPieceFinal = {
      name: rhPieceName,
      secs: Math.max(1, Math.floor((Date.now() - rhPieceStartedAt) / 1000)),
    };
  }
  rhPieceName = null;
  rhPieceStartedAt = null;
}
function rhRenderPieceClock() {
  const step = rhStep();
  if (!step) return;
  if (rhPieceName !== step.piece) {
    rhPieceName = step.piece;
    rhPieceStartedAt = rhPieceStarts[step.piece] ?? Date.now();
    rhPieceStarts[step.piece] = rhPieceStartedAt;
  }
  if (!rhPieceInterval) {
    rhPieceInterval = setInterval(() => {
      const st = rhStep();
      if (st?.piece && st.manual && st.kind === 'work') rhPaintPieceClock();
      else rhStopPieceClock();
    }, 500);
  }
  rhPaintPieceClock();
}
function rhPaintPieceClock() {
  if (rhPieceStartedAt == null) return;
  const secs = Math.floor((Date.now() - rhPieceStartedAt) / 1000);
  document.getElementById('rp-time').textContent =
    `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  document.getElementById('rp-phase').textContent = 'ELAPSED';
  const bar = document.getElementById('rp-bar');
  if (bar) bar.style.width = '100%';
}

function rhRenderClock() {
  const step = rhStep();
  if (!step || step.manual) return;
  const total = step.secs * 1000;
  if (step.tempo) {
    // Tempo sets: the live rep count is the hero, the phase word coaches the
    // sub-movement (LIFT / SQUEEZE / LOWER) in time with the demo loop.
    const st = tempoStateAt(step.tempo, total - rhRemainMs);
    document.getElementById('rp-time').textContent =
      `${st.rep}/${step.tempo.reps}`;
    document.getElementById('rp-phase').textContent = st.label;
  } else {
    document.getElementById('rp-time').textContent = rhFmt(rhRemainMs);
  }
  const pct = total > 0 ? (1 - rhRemainMs / total) * 100 : 0;
  document.getElementById('rp-bar').style.width =
    `${Math.min(100, Math.max(0, pct))}%`;
}

function rhRenderPlayBtn() {
  const active = rhRunning || !!rhGuide;
  document.getElementById('rp-play-icon').style.display = active ? 'none' : '';
  document.getElementById('rp-pause-icon').style.display = active ? '' : 'none';
  // END EARLY shows only while paused, once the session is under way — a
  // running clock keeps the screen clean, and the death-by bail owns the
  // slot while it's up
  const step = rhStep();
  const bailUp = !!(step?.bail && step.kind === 'work');
  const endEl = document.getElementById('rp-endearly');
  if (endEl)
    endEl.style.display =
      !active && rhIdx > 0 && !step?.manual && !bailUp ? '' : 'none';
}

function rhRenderWeight() {
  const repMode = rhStep()?.logReps || rhPendingReps !== null;
  const val = rhPendingReps !== null ? rhPendingReps : rhWeightKg;
  document.getElementById('rp-w-val').textContent = repMode
    ? val
    : toDisplayWeight(val);
  document.querySelector('.rp-w-unit').textContent = repMode
    ? 'reps'
    : weightUnit();
}

// ── Demo art override ────────────────────────────────────────────────────────
// Drop licensed/commissioned illustrations in public/rehab/ and they replace
// the built-in figure — no code changes:
//   /rehab/<exercise-id>-a.svg   start pose (required; .png/.webp also work)
//   /rehab/<exercise-id>-b.svg   contraction pose (optional → crossfades A↔B)
// Custom art renders on a light panel (Hevy-style), so standard white-bg stock
// illustrations look right inside the dark player. Probed once per exercise,
// cached; falls back to the built-in rig while probing / when absent.
const rhArtCache = new Map(); // exId → {a, b} | null

function rhProbeArt(exId) {
  if (rhArtCache.has(exId)) return Promise.resolve(rhArtCache.get(exId));
  const tryLoad = (url) =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(url);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  const probe = (async () => {
    let a = null;
    let b = null;
    // `artFrom`: a new movement borrows a close one's picture until its own
    // art exists (2026-12-02: the suicides show the sprint) — its own wins
    for (const id of [exId, GUIDED_EXERCISES[exId]?.artFrom].filter(Boolean)) {
      for (const ext of ['svg', 'png', 'webp']) {
        a = await tryLoad(`/rehab/${id}-a.${ext}`);
        if (a) {
          b = await tryLoad(`/rehab/${id}-b.${ext}`);
          break;
        }
      }
      if (a) break;
    }
    // tween frames enable tempo-synced stop-motion (t0 = bottom … tN = top)
    const frames = [];
    for (let i = 0; i < 9; i++) {
      const f = await tryLoad(`/rehab/${exId}-t${i}.webp`);
      if (!f) break;
      frames.push(f);
    }
    const art =
      a || frames.length
        ? { a, b, frames: frames.length >= 3 ? frames : null }
        : null;
    rhArtCache.set(exId, art);
    return art;
  })();
  rhArtCache.set(exId, null); // don't re-probe while in flight
  return probe;
}

function rhRenderDemo(demoEl, exId) {
  const art = rhArtCache.get(exId);
  if (art?.frames) {
    demoEl.innerHTML = `<div class="rp-art" data-frames="${art.frames.length}">
      ${art.frames
        .map(
          (f, i) =>
            `<img class="rp-art-img frame${i === 0 ? ' on' : ''}" data-frame="${i}" src="${f}" alt="">`,
        )
        .join('')}
    </div>`;
    rhFrameState.idx = 0;
    rhFrameState.exId = exId;
    return;
  }
  if (art?.a) {
    const fade = art.b ? ' fade' : '';
    demoEl.innerHTML = `<div class="rp-art">
      <img class="rp-art-img${fade}" src="${art.a}" alt="">
      ${art.b ? `<img class="rp-art-img b fade" src="${art.b}" alt="">` : ''}
    </div>`;
    return;
  }
  // Built-in figure (also shown while the first probe is in flight)
  demoEl.innerHTML = GUIDED_DEMOS[exId] || '';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
    // Static demos freeze at the working position (the drawn pose).
    demoEl.querySelectorAll('animate, animateTransform').forEach((a) => {
      a.remove();
    });
  }
  if (!rhArtCache.has(exId)) {
    rhProbeArt(exId).then((found) => {
      // Swap in the illustration if this exercise is still on screen.
      if (found && rhStep()?.exId === exId) rhRenderDemo(demoEl, exId);
    });
  }
}

// Tempo cue schemes (from the audio research — pick by ear in Sound Check):
//   coach — your voice counting each second over a uniform click; drive = da-DUM + "lift"
//   voice — pure voice counting, no synthesis
//   click — pure metronome: tick/s on the eccentric, double-tick on squeeze, da-DUM drive
const TEMPO_SCHEME_KEY = 'kilos-tempo-scheme';
const getTempoScheme = () => get(TEMPO_SCHEME_KEY) || 'coach';

function rhTempoTick(st, mem, tempo) {
  const key = `${st.rep}:${st.label}:${st.phaseSec}`;
  if (mem.key === key) return;
  mem.key = key;
  const scheme = getTempoScheme();
  const isDrive = st.label === 'UP' || st.label === 'LIFT';
  const isSqueeze = st.label === 'SQUEEZE' || st.label === 'PAUSE';
  // What this beat says — rep numbers on rep-start beats (the athlete is
  // under a bar, eyes off the screen: the ear carries which rep this is and
  // when the set ends), phase words on the other boundaries, pacing counts
  // inside long phases. Decision logic is pure + unit-tested in tempoCues.js.
  const slug = tempoBeatSlug(st, tempo);
  const wantVoice =
    rhVoiceOn &&
    !rhCoachMinimal() &&
    (scheme === 'coach' || scheme === 'voice');
  let spoke = false;
  if (wantVoice && slug) {
    // on-the-beat words may cut a lingering count; in-phase counts never talk over
    spoke = rhPlayBuf(slug, { cut: st.phaseSec === 0 });
    // milestones matter enough to borrow the synthesizer when their clip is
    // missing; numbers and phase words just drop
    if (
      !spoke &&
      (slug === 'last-three' || slug === 'last-one') &&
      !rhClipBuffers.get(slug) &&
      rhMicFree()
    ) {
      rhSay(slug === 'last-three' ? 'Last three' : 'Last one');
      spoke = true;
    }
  }
  // in voice scheme, silent beats stay silent — no surprise ticks in a
  // tickless scheme (word dropped by an announcement, or a no-number beat)
  if (scheme === 'voice' && (spoke || !slug || rhAnnounceActive())) return;
  // synthesis layer (coach + click, and voice's fallback when a clip is missing)
  if (isDrive) {
    if (st.phaseSec === 0) driveAccent();
    else clickTick();
  } else if (isSqueeze) {
    if (scheme === 'click') clickTickDouble();
    else clickTick();
  } else {
    clickTick();
  }
}

// ── Demo frame driver: t-frames scrub with the tempo (up = climb the frames,
// squeeze = hold the top, slow eccentric = step down slowly). Idle steps get a
// gentle stop-motion cycle instead.
const rhFrameState = { idx: -1, exId: null };
function rhSetDemoFrame(idx) {
  if (idx === rhFrameState.idx) return;
  const stage = document.querySelector('#rp-demo .rp-art[data-frames]');
  if (!stage) return;
  rhFrameState.idx = idx;
  stage.querySelectorAll('.rp-art-img.frame').forEach((img) => {
    img.classList.toggle('on', Number(img.dataset.frame) === idx);
  });
}
function rhFrameCount() {
  const stage = document.querySelector('#rp-demo .rp-art[data-frames]');
  return stage ? Number(stage.dataset.frames) : 0;
}
// Map a tempo state onto a frame index (0 = start pose, N-1 = contracted).
// Direction comes from the pattern, not the label's name: the pattern's FIRST
// phase always travels 0 → top (bridge LIFT rises, RDL DOWN hinges), squeezes
// park on top, the return phase travels back. Steps are word-anchored so the
// picture moves ON the cue: leave the floor the instant the first word lands,
// top out exactly when "squeeze" fires, visibly drop on "lower".
function rhFrameForTempo(st, n, pattern) {
  const top = n - 1;
  if (st.label === 'SQUEEZE' || st.label === 'PAUSE') return top;
  if (st.label === pattern?.[0]?.[0]) {
    // outbound: climb the intermediates, save the top for the squeeze beat
    // (no squeeze in the pattern → let it reach the top itself)
    const hasSqueeze = pattern.some(([l]) => l === 'SQUEEZE' || l === 'PAUSE');
    const cap = hasSqueeze ? top - 1 : top;
    return Math.min(cap, 1 + Math.floor(st.phaseProgress * cap));
  }
  // return: first step down lands with the word, floor before the rep ends
  return Math.max(0, top - 1 - Math.floor(st.phaseProgress * top));
}
function rhIdleFrameTick() {
  // slow stop-motion cycle when nothing is pacing the figure
  const n = rhFrameCount();
  if (!n) return;
  const t = Math.floor(Date.now() / 900);
  const cycle = t % (2 * (n - 1));
  rhSetDemoFrame(cycle < n ? cycle : 2 * (n - 1) - cycle);
}

// ── Tempo guide for self-paced sets: count-in, then glide-paced reps ─────────
function rhStopGuide(silent = false) {
  if (rhGuideInterval) clearInterval(rhGuideInterval);
  rhGuideInterval = null;
  const was = rhGuide;
  rhGuide = null;
  // A guided set ending is a real moment for ears-off-screen lifts (floor
  // press: he's still under the bar) — say it, don't just beep it.
  if (was && !silent) {
    rhCue('rest');
    rhCueSay(['rest'], 'Rest', { delayMs: TONE_LEAD_MS.rest });
  }
  const g = document.getElementById('rp-guide');
  if (g) g.textContent = 'TAP ▶ FOR TEMPO GUIDE';
  rhRenderPlayBtn();
}

function rhStartGuide() {
  const step = rhStep();
  if (!step?.manual || !step.repTempo) return;
  const secsPerRep = step.repTempo.reduce((sum, [, x]) => sum + x, 0);
  rhGuide = {
    tempo: { reps: step.repTarget, secsPerRep, pattern: step.repTempo },
    startsAt: Date.now() + 10000, // 10s count-in (beeps only the last 3s)
    lastCountSec: null,
    key: null,
  };
  rhRenderPlayBtn();
  if (rhGuideInterval) clearInterval(rhGuideInterval);
  rhGuideInterval = setInterval(() => {
    const g = rhGuide;
    const el = document.getElementById('rp-guide');
    if (!g || !el) return;
    const now = Date.now();
    if (now < g.startsAt) {
      const sec = Math.ceil((g.startsAt - now) / 1000);
      if (sec !== g.lastCountSec) {
        g.lastCountSec = sec;
        if (sec <= 3) rhCue('count'); // audible 3-2-1 only; the rest is silent
      }
      el.textContent = `READY · ${sec}`;
      return;
    }
    const elapsed = now - g.startsAt;
    const total = g.tempo.reps * g.tempo.secsPerRep * 1000;
    if (elapsed >= total) {
      el.textContent = `${g.tempo.reps}/${g.tempo.reps} · DONE`;
      rhStopGuide();
      return;
    }
    const st = tempoStateAt(g.tempo, elapsed);
    rhTempoTick(st, g, g.tempo);
    const n = rhFrameCount();
    if (n) rhSetDemoFrame(rhFrameForTempo(st, n, g.tempo.pattern));
    el.textContent = `${st.rep}/${g.tempo.reps} · ${st.label}`;
  }, 100);
}

// ── Session overview sheet: done above, current anchored, upcoming below ────
function rhRenderOverview() {
  const overlay = document.getElementById('rp-overview');
  if (!overlay.classList.contains('open') || !rhSession) return;
  // 'daily' cycles 8 calendar-pinned variants — a bare A–H letter is noise
  const vl = CAL_PINNED.has(rhSession.id)
    ? null
    : variantLabel(rhSession, rhVariant);
  document.getElementById('rpo-title').textContent =
    `${rhSession.name}${vl ? ` · DAY ${vl}` : ''} · ${doseTitle(rhDose)}`.toUpperCase();
  const currentBi = rhStep()?.bi ?? 0;
  // a block is done when every one of its steps is behind us
  const lastIdxByBi = {};
  rhQueue.forEach((st, i) => {
    lastIdxByBi[st.bi] = i;
  });
  // the overview lists what the QUEUE runs — the same dosed, folds-aware
  // expression the queue is built from, so a resumed short / amber / early
  // run never shows the full day's rows (round-6 test QA)
  document.getElementById('rpo-list').innerHTML = sessionOverview(
    dosed(applyPhase(rhSession, rhPhase), rhDose, rhNoFolds),
    getSwaps(),
    rhVariant,
  )
    .map((row, bi2) => {
      const state =
        lastIdxByBi[bi2] < rhIdx ? 'done' : bi2 === currentBi ? 'current' : '';
      // A piece is one row by design — but a name alone can't tell you what
      // you're about to do, so list its movements underneath.
      const members = row.members?.length
        ? `<div class="rpo-item-moves">${row.members
            .map(
              (m) =>
                `<span>${m.name}${m.detail ? ` <b>${m.detail}</b>` : ''}</span>`,
            )
            .join('')}</div>`
        : '';
      return `<div class="rpo-item ${state}" ${state === 'current' ? 'data-current' : ''}>
        <div class="rpo-item-title">${row.title}</div>
        <div class="rpo-item-detail">${row.detail}</div>
        ${members}
        ${row.note ? `<div class="rpo-item-note">${row.note}</div>` : ''}
      </div>`;
    })
    .join('');
  // anchor the view on NOW — finished work sits above, scrollable
  const cur = document.querySelector('#rpo-list [data-current]');
  if (cur) {
    const list = document.getElementById('rpo-list');
    list.scrollTop = Math.max(0, cur.offsetTop - list.offsetTop - 8);
  }
}
function rhOpenOverview() {
  if (!rhSession) return;
  document.getElementById('rp-overview').classList.add('open');
  rhRenderOverview();
}
document.getElementById('rp-guide').addEventListener('click', () => {
  const step = rhStep();
  if (!step?.manual || !step.repTempo) return;
  if (rhGuide) rhStopGuide(true);
  else rhStartGuide();
});
document
  .getElementById('rp-overview-btn')
  .addEventListener('click', rhOpenOverview);
// MORE is retired — the cue now shows in full (compact), so there's no button
// to wire. The element stays hidden in the DOM.
// Finish early — logged work saves, the queue is skipped. Two doors: the
// overview sheet, and (2026-09-27, his ask: "a button to finish anyway") the
// END EARLY button the paused player shows under the clock.
function rhOpenFinishConfirm() {
  document.getElementById('rp-overview').classList.remove('open');
  rhStop();
  rhRenderPlayBtn();
  rhPersist();
  const n = rhCounted.size;
  document.getElementById('rhfinish-sub').textContent = n
    ? `${n} set${n === 1 ? '' : 's'} logged and saved. The remaining steps are skipped.`
    : 'Nothing logged yet — this saves the session as done anyway.';
  document.getElementById('rhfinish-confirm').classList.add('open');
}
document
  .getElementById('rpo-finish')
  .addEventListener('click', rhOpenFinishConfirm);
document
  .getElementById('rp-endearly')
  .addEventListener('click', rhOpenFinishConfirm);
// THE BACK FLARED (2026-10-10, round-5 physio QA: "symptoms are a hard
// stop"). One tap mid-session: the sets done so far are saved, today's check
// becomes PAIN WORSE (with the lift it flared on), so tomorrow starts amber,
// the escalation counts it, and the load gate holds — no extra questions.
// Two taps (round-6 app QA: one tap ended the session, 8px under Finish):
// the first arms it for three seconds, the second stops. After a flare the
// session asks nothing and celebrates nothing — it shows the warning signs.
let rhFlareArmed = null;
let rhFlaredAt = 0;
const rhFlaredRecently = () => Date.now() - rhFlaredAt < 5 * 60 * 1000;
document.getElementById('rpo-flare')?.addEventListener('click', (e) => {
  const btn = e.currentTarget;
  if (!rhFlareArmed) {
    btn.textContent = 'Tap again to stop — back flared';
    rhFlareArmed = setTimeout(() => {
      rhFlareArmed = null;
      btn.textContent = 'Back flared — stop here';
    }, 3000);
    return;
  }
  clearTimeout(rhFlareArmed);
  rhFlareArmed = null;
  btn.textContent = 'Back flared — stop here';
  document.getElementById('rp-overview').classList.remove('open');
  rhFlaredAt = Date.now();
  setTodayBackCheck({ back: 'worse', flare: rhStep()?.exId || null });
  rhFinish({ early: true });
});
document.getElementById('btn-rhfinish-yes').addEventListener('click', () => {
  document.getElementById('rhfinish-confirm').classList.remove('open');
  rhFinish({ early: true });
});
document.getElementById('btn-rhfinish-no').addEventListener('click', () => {
  document.getElementById('rhfinish-confirm').classList.remove('open');
});
document.getElementById('rp-exname').addEventListener('click', rhOpenOverview);
document.getElementById('rpo-close').addEventListener('click', () => {
  document.getElementById('rp-overview').classList.remove('open');
});
document.getElementById('rp-overview').addEventListener('click', (e) => {
  if (e.target === document.getElementById('rp-overview')) {
    document.getElementById('rp-overview').classList.remove('open');
  }
});

// ── Exercise swap: pick a sanctioned alternate for this slot ────────────────
// The choice persists (kilos-ex-swaps) and applies to every future session;
// the live queue is rebuilt in place — step counts are identical across
// variants, so the current index stays valid.
function rhCloseSwapSheet() {
  document.getElementById('rp-swap-sheet').classList.remove('open');
}
function rhApplySwap(chosenId) {
  const step = rhStep();
  if (!step?.baseEx) return;
  // Persist ONLY the athlete's own choices. getSwaps() returns the phase's
  // programmed swaps merged underneath, so writing that whole map back would
  // freeze this phase's rotation into storage as if he'd picked it — and it
  // would then override the program for the rest of the block and beyond.
  // a `swapToday` slot (the suicides' rain swap) is stamped with today and
  // forgotten tomorrow — it never reaches the persistent map
  if (GUIDED_EXERCISES[step.baseEx]?.swapToday) {
    const map = { ...todaySwaps() };
    if (chosenId === step.baseEx) delete map[step.baseEx];
    else map[step.baseEx] = chosenId;
    set(SWAPS_DAY_KEY, { day: dateKey(new Date()), map });
  }
  const mine = get(SWAPS_KEY) || {};
  const phase = blockNow().swaps;
  if (GUIDED_EXERCISES[step.baseEx]?.swapToday) {
    // nothing persistent to write
  } else if (chosenId === step.baseEx) {
    // Reverting to the slot's own exercise has to STICK even when the phase
    // programs a swap for it, so record the choice rather than deleting it.
    if (phase[step.baseEx]) mine[step.baseEx] = step.baseEx;
    else delete mine[step.baseEx];
  } else {
    mine[step.baseEx] = chosenId;
  }
  set(SWAPS_KEY, mine);
  const swaps = getSwaps();
  // The SAME expression the queue was originally built with (openRehabPlayer)
  // — without applyPhase, a phase-2+ session rebuilt shorter and fell into
  // the lossy fallback below, which can't carry an alt's flags.
  const rebuilt = buildStepQueue(
    dosed(applyPhase(rhSession, rhPhase), rhDose, rhNoFolds),
    swaps,
    rhVariant,
  );
  if (rebuilt.length === rhQueue.length) {
    rhQueue = rebuilt;
  } else {
    // fallback (never expected): remap just this slot's steps in place
    for (const st of rhQueue) {
      if (st.baseEx === step.baseEx) {
        const spec = st.altSpecs?.find((a) => a.ex === chosenId);
        st.exId = chosenId;
        if (spec?.reps) st.reps = spec.reps;
        if (spec) st.logWeight = spec.logWeight !== false;
      }
    }
  }
  rhCloseSwapSheet();
  rhRenderStep();
  rhPersist();
}
document.getElementById('rp-swap').addEventListener('click', () => {
  const step = rhStep();
  if (!step?.altSpecs) return;
  document.getElementById('rp-swap-list').innerHTML = step.altSpecs
    .map((a) => {
      const ex = GUIDED_EXERCISES[a.ex];
      const current = a.ex === step.exId;
      const sub = [
        a.reps ? `${a.reps} reps` : '',
        ex?.logReps ? 'logs reps' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<button class="rps-opt${current ? ' current' : ''}" data-ex="${a.ex}">
        <span class="rps-name">${ex?.name || a.ex}</span>
        <span class="rps-sub">${current ? 'CURRENT' : sub}</span>
      </button>`;
    })
    .join('');
  // the rain swap says so, so nobody wonders why next week is back to runs
  if (GUIDED_EXERCISES[step.baseEx]?.swapToday) {
    document
      .getElementById('rp-swap-list')
      .insertAdjacentHTML(
        'beforeend',
        '<div class="rps-note">Today only — next time it’s back to the plan.</div>',
      );
  }
  document.getElementById('rp-swap-sheet').classList.add('open');
  document.querySelectorAll('#rp-swap-list .rps-opt').forEach((btn) => {
    btn.addEventListener('click', () => rhApplySwap(btn.dataset.ex));
  });
});
document
  .getElementById('rp-swap-close')
  .addEventListener('click', rhCloseSwapSheet);
document.getElementById('rp-swap-sheet').addEventListener('click', (e) => {
  if (e.target === document.getElementById('rp-swap-sheet')) rhCloseSwapSheet();
});

function rhRenderVoiceBtn() {
  const btn = document.getElementById('rp-voice');
  document.getElementById('rp-voice-on').style.display = rhVoiceOn
    ? ''
    : 'none';
  document.getElementById('rp-voice-off').style.display = rhVoiceOn
    ? 'none'
    : '';
  btn.setAttribute('aria-pressed', String(rhVoiceOn));
  // The button cycles OFF → MIN → FULL, so it has to SAY which it is — a
  // mute icon alone can't show three states.
  let lvl = document.getElementById('rp-voice-lvl');
  if (!lvl) {
    lvl = document.createElement('span');
    lvl.id = 'rp-voice-lvl';
    lvl.className = 'rp-voice-lvl';
    btn.appendChild(lvl);
  }
  lvl.textContent = rhVoiceOn ? (rhCoachMinimal() ? 'MIN' : 'FULL') : '';
  btn.setAttribute(
    'aria-label',
    !rhVoiceOn
      ? 'Voice off — tap for the minimal count-in'
      : rhCoachMinimal()
        ? 'Voice minimal — tap for full coaching cues'
        : 'Voice full — tap to mute',
  );
}

// nextWorkLabel plus the coming station's NUMBER — "JUMPING JACK 45s",
// "DB LATERAL RAISE ×12" — so an EMOM transition needs zero memory. Only
// EMOM steps carry a number here; rehab holds keep the plain name (their
// duration is the clock's business, not a caption).
function rhNextWorkPreview() {
  for (let i = rhIdx + 1; i < rhQueue.length; i++) {
    const s = rhQueue[i];
    if (s.kind !== 'work') continue;
    const name = GUIDED_EXERCISES[s.exId]?.name || s.exId;
    // any work step carries its number now (2026-08-14) — the finishers and
    // the anchor sets deserve the same forward glance the EMOM stations got
    const num = s.workSecs
      ? `${s.workSecs}s`
      : s.reps && s.reps !== 'build' && !s.holdSet
        ? `×${s.reps}`
        : '';
    const side = s.side ? ` · ${s.side}` : '';
    return `${name}${num ? ` ${num}` : ''}${side}`;
  }
  return 'FINISH';
}
// The NEXT line, with its number in display type — reading "×8" from across
// the station is the whole point, so the reps get the big treatment.
function rhSetNextLine(nextEl, preview) {
  if (!preview) {
    nextEl.textContent = '';
    return;
  }
  const m = preview.match(/^(.*?) (×[\d/a-z]+|\d+s)( · .*)?$/i);
  if (!m) {
    nextEl.textContent = `NEXT · ${preview.toUpperCase()}`;
    return;
  }
  nextEl.textContent = '';
  nextEl.appendChild(document.createTextNode(`NEXT · ${m[1].toUpperCase()} `));
  const b = document.createElement('b');
  b.className = 'rp-next-rx';
  b.textContent = m[2];
  nextEl.appendChild(b);
  if (m[3]) nextEl.appendChild(document.createTextNode(m[3].toUpperCase()));
}

function rhRenderStep() {
  const step = rhStep();
  if (!step) return;
  if (rhFirstWorkAt == null && step.kind === 'work') rhFirstWorkAt = Date.now();
  const ex = GUIDED_EXERCISES[step.exId];
  const overlay = document.getElementById('rehab-player');

  overlay.classList.toggle('phase-rest', step.kind === 'rest');
  overlay.classList.toggle('phase-work', step.kind === 'work');
  // Inside a metcon the header becomes the PIECE, not the session — the whole
  // point is that these minutes are one named workout, not N separate items.
  // …and a superset or warm-up names its BLOCK (2026-10-09). A for-time
  // piece drops its round count here — the meta line already says ROUND 1
  // OF 3, and the long form wrapped the header onto four lines.
  document.getElementById('rp-session-name').textContent = step.piece
    ? `${step.piece} · ${String(step.pieceFormat)
        .replace(/^\d+ ROUNDS FOR TIME$/, 'FOR TIME')
        // a piece already NAMED for its format doesn't say it twice
        .replace(
          /^TABATA /,
          /tabata/i.test(step.piece) ? '' : 'TABATA ',
        )}`.toUpperCase()
    : (step.blockLabel || rhSession.name).toUpperCase();
  rhRenderSessionRemain();

  // Demo — licensed illustration if present, else the built-in figure.
  const demoEl = document.getElementById('rp-demo');
  rhRenderDemo(demoEl, step.exId);
  demoEl.classList.toggle('flip', step.side === 'RIGHT');

  const exEl = document.getElementById('rp-exname');
  exEl.textContent = ex.name;
  // ONE LINE on a phone (2026-10-09): "Chest-Supported DB Row" wrapping to two
  // lines pushed the weight dial — the thing being logged — off the screen
  if (window.innerWidth < 1000) {
    fitLineFont(exEl, Math.min(48, Math.max(36, window.innerWidth * 0.11)), 28);
  } else {
    exEl.style.fontSize = '';
    exEl.style.whiteSpace = '';
  }
  // THE PRESCRIPTION RIDES ON THE MOVEMENT (2026-08-11, his ask): mid-EMOM
  // the one number he needs — reps, or seconds for timed work — leads the
  // meta line, big enough to read gassed (2026-08-14, his ask: at a glance,
  // not a 12px accent). Warm-up rounds say 'build', which is not a number
  // worth shouting. ANY work step now — the finishers run fortime/manual, and
  // their reps deserve the same prominence the EMOM stations got.
  const rx =
    step.kind === 'work' && !step.ladder && step.phase !== 'RAMP'
      ? step.workSecs
        ? `${step.workSecs}s`
        : /length/i.test(String(step.reps || ''))
          ? String(step.reps).toUpperCase() // '1 LENGTH', not '×1 length'
          : step.reps && step.reps !== 'build'
            ? `×${step.reps}`
            : ''
      : '';
  const metaEl = document.getElementById('rp-meta');
  metaEl.textContent = '';
  if (rx) {
    const b = document.createElement('b');
    b.className = 'rp-rx';
    b.textContent = rx;
    metaEl.appendChild(b);
  }
  // the big rx makes a trailing "· 12 REPS" in the meta pure noise — drop
  // exactly that fragment, and only when the number matches
  const metaTail = String(step.meta || '').replace(
    rx.startsWith('×')
      ? new RegExp(`( · )?${rx.slice(1).replace('/', '\\/')} REPS$`, 'i')
      : /$^/,
    '',
  );
  metaEl.appendChild(
    document.createTextNode(`${rx && metaTail ? ' · ' : ''}${metaTail}`),
  );
  const cueEl = document.getElementById('rp-cue');
  if (step.amrapMembers) {
    // An AMRAP is one window with a whole workout in it — the movement list IS
    // the instruction, so it replaces the single-exercise cue.
    cueEl.textContent = `${step.amrapMembers
      .map(
        (m) =>
          `${GUIDED_EXERCISES[m.ex]?.name || m.ex} ${m.secs ? `${m.secs}s` : m.reps}`,
      )
      .join(
        ' → ',
      )} — as many rounds as you can. ${step.blockNote || ''}`.trim();
  } else {
    cueEl.textContent =
      step.kind === 'prep'
        ? // a block that brings its own cue (the back-extension HOLD) says it
          // from GET SET on, never the movement's rep cue
          `${rhQueue[rhIdx + 1]?.cue || ex.cue} — ${ex.why}`
        : step.warmup && step.cueNote
          ? step.cueNote // a warm-up move needs its one line, not the lecture
          : [step.cue || ex.cue, step.cueNote].filter(Boolean).join(' — ');
  }
  // Full cue always shows now (no clamp, compact type) — MORE stays hidden.
  const moreEl = document.getElementById('rp-cue-more');
  if (moreEl) moreEl.style.display = 'none';
  // Coach rows — where to feel it, what gives the rep away.
  const coachEl = document.getElementById('rp-coach');
  if (coachEl) {
    coachEl.style.display = ex.feel || ex.avoid ? '' : 'none';
    const feelEl = document.getElementById('rp-coach-feel');
    const avoidEl = document.getElementById('rp-coach-avoid');
    feelEl.textContent = ex.feel || '';
    avoidEl.textContent = ex.avoid || '';
    feelEl.parentElement.style.display = ex.feel ? '' : 'none';
    avoidEl.parentElement.style.display = ex.avoid ? '' : 'none';
  }
  document.getElementById('rp-phase').textContent = step.phase;

  // THE WORK MODEL (2026-08-16, his ask: "hard to know how many reps or when
  // to start or stop"). Long holds have no rep counter by design — the
  // duration is the prescription and breaks are part of the protocol — but
  // that model was only ever stated in the session blurb. Now every hold
  // says it on the step: reps or hold, the cadence, and the break rule.
  // Steps that count FOR you (tempo reps, the McGill 10s holds, EMOM
  // minutes) stay clean — a how-line there is noise.
  const howEl = document.getElementById('rp-how');
  if (howEl) {
    const how = step.how || ex.how;
    const showHow =
      !!how &&
      !step.piece &&
      !step.emom &&
      !step.tempo &&
      step.rep == null &&
      (step.kind === 'work' || step.kind === 'prep');
    howEl.textContent = showHow ? how : '';
    howEl.style.display = showHow ? '' : 'none';
  }

  // Countdown vs self-paced set (with or without a weight to log).
  // An EMOM minute is the one step that shows BOTH: the interval clock runs
  // the piece, and the weight row sits under it so the load you're using is
  // set (and logged) without ever stopping the clock.
  const isEmomWork = !!(step.emom && step.kind === 'work');
  // A for-time piece is self-paced, so it has no countdown — but it is SCORED
  // IN TIME, and running one with no visible clock is not a workout. Show a
  // count-UP from the moment the piece started.
  const isForTimeWork = !!(step.piece && step.manual && step.kind === 'work');
  const showLiftPanel = step.manual || (isEmomWork && step.logWeight !== false);
  document.getElementById('rp-clock').style.display =
    step.manual && !isForTimeWork ? 'none' : '';
  document.getElementById('rp-lift').style.display = showLiftPanel
    ? ''
    : 'none';
  // clock + weight row together is the tallest step there is — compact the
  // pane on phones so it fits a 664px viewport without scrolling
  document
    .getElementById('rehab-player')
    .classList.toggle('rp-dense', showLiftPanel && !step.manual);
  // A LOGGING STEP KEEPS ITS DIAL ON SCREEN (round-6 app QA: a five-line RDL
  // cue pushed the weight row under the transport): the cue clamps to two
  // lines on any step that logs a weight; one tap on it shows the whole text.
  const rp = document.getElementById('rehab-player');
  rp.classList.toggle(
    'rp-logging',
    !!(step.manual && step.kind === 'work' && step.logWeight !== false),
  );
  document.getElementById('rp-cue').classList.remove('expanded');
  rhPendingReps = null; // arriving at any step resets the two-stage logger
  // a heavy-lift set starts at its target; he taps down only for a miss
  const arRow = document.getElementById('rp-anchor-reps');
  // the anchor AND its pair log the reps he actually did
  // (a timed partner move logs nothing — Saturday's, 2026-12-02 — so it
  // gets no row to fill mid-run)
  const showAR =
    (step.anchor || step.pair || (step.build && step.emom)) &&
    !(step.pair && step.logWeight === false) &&
    step.kind === 'work' &&
    step.phase !== 'RAMP' &&
    !step.logReps;
  rhAnchorReps = !showAR
    ? null
    : rhArSaved?.idx === rhIdx
      ? rhArSaved.reps
      : repTargetTop(step.reps) || 0;
  if (arRow) {
    arRow.style.display = showAR ? '' : 'none';
    document.getElementById('rp-ar-val').textContent = rhAnchorReps ?? '';
  }
  const skipBtn = document.getElementById('rp-skip');
  const isManualWork = !!(step.manual && step.kind === 'work');
  skipBtn.innerHTML = isManualWork
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>';
  skipBtn.setAttribute(
    'aria-label',
    isManualWork ? 'Log set and continue' : 'Next step',
  );
  skipBtn.classList.toggle('rp-ctrl-log', isManualWork);
  if (step.manual || isEmomWork) {
    const showWeight = step.logWeight !== false;
    // scoped to the player: the benchmark score sheet has its own dial
    document.querySelector('#rp-lift .rp-weight-row').style.display = showWeight
      ? ''
      : 'none';
    document.getElementById('rp-set-done').style.display = 'none';
    document.getElementById('rp-set-done').textContent = showWeight
      ? 'Set done →'
      : 'Done →';
    if (showWeight) {
      rhWeightKg = step.logReps
        ? guidedRepsFor(step.exId, step.reps)
        : guidedWeightFor(step.exId);
      rhRenderWeight();
    }
    // Glance context: what you did last time and what today asks for.
    const ctxEl = document.getElementById('rp-context');
    if (ctxEl) {
      let ctx = '';
      if (showWeight) {
        // superset sets read the last session of their own week type
        const [lastLogs0, prevLogs] =
          step.build || step.anchor
            ? getSessionsLike(ex?.name, step.heavy, 2)
            : [getLastSession(ex?.name)];
        const lastLogs = lastLogs0 || null;
        if (lastLogs?.length) {
          const top = lastLogs.reduce((b, l) =>
            (parseFloat(l.weight) || 0) > (parseFloat(b.weight) || 0) ? l : b,
          );
          if (step.logReps) {
            ctx = `LAST ${top.reps || '—'} REPS`;
          } else {
            // The +2.5 target only makes sense on the ANCHOR. With single-
            // number prescriptions an EMOM auto-logs exactly the prescribed
            // reps, so "hit every rep" carries no information — a station
            // that shows a target would suggest +2.5 every exposure, up to
            // three times a week on the rotating slots. The anchor comes
            // round ~monthly per variant, where +2.5 per exposure is sane.
            // A RAMP week eases in instead: ~10% under the last weight, and
            // the label says RAMP so the step back reads as the plan, not a
            // bug (rampWeight in progression.js).
            // a ramp week and a week away are the same problem: the last
            // weight was set by a fitter, fresher version of today
            const easing = !!rhSession?.ramp || rhEaseLoad;
            // THE LOAD GATE (2026-10-10, physio QA; split in round 3): a
            // spine-loaded lift goes up only on a Good morning whose last
            // session's next morning was fine too (SPINE_LIFTS); anything
            // else unless today is amber or red. On the anchor, the last
            // heavy set must also have left ≥2 reps. Otherwise: HOLD.
            // an anchor needs his explicit "≥2 left" — a skipped answer is
            // not a yes; the RDL needs its own ≥2 and never rises twice running
            const anchorOK =
              !step.anchor ||
              (lastAnchorRIR(rhSession?.id, step.exId) ?? -1) >= 2;
            const rdlOK =
              step.exId !== 'rdl' ||
              ((lastRDLRIR() ?? -1) >= 2 && !rdlRoseLastTime());
            const level = backLevel();
            // A short night (or a skipped check) may still move the SPLIT
            // SQUATS — his main leg-growth lifts, unilateral and light on the
            // disc — when the back answered their last session well. The
            // heavy axial lifts (the front squat anchor, the RDL) wait for a
            // Good morning (round-3 physio QA: the old rule had it backwards).
            // …and the front squat on a short night when the BACK said Good:
            // sleep doesn't change disc tolerance (round-4 physio + coach)
            // round 6 (physio): a short night or a skipped check holds EVERY
            // spine-loaded lift — nothing is lost by waiting a week, and the
            // reps-first split squats still get their extra rep under a HOLD
            const spineOK = SPINE_LIFTS.has(step.exId)
              ? level === 'green' && morningAfterOK(lastLogs.date, step.exId)
              : level !== 'amber' && level !== 'red';
            const hold = !spineOK || !anchorOK || !rdlOK;
            // superset sets earn one too (2026-10-09) — their reps are
            // confirmed at log time, so "every set hit the number" is real
            const repsFirst =
              (step.build || step.anchor) && REPS_FIRST.has(step.exId);
            // THE STALL RULE (round-3 coach QA): two sessions running short of
            // the reps at the same weight → reset ~10% and build back, rather
            // than a HOLD forever
            const topOf = (logs) =>
              Math.max(0, ...logs.map((l) => parseFloat(l.weight) || 0));
            const missed = (logs) =>
              logs.some(
                (l) =>
                  l.reps &&
                  parseInt(l.reps, 10) < (repTargetTop(step.reps) ?? 0),
              );
            // only load-first lifts, only full-dose days, never an anchor
            // that still had ≥2 reps left (missed reps there were pacing)
            const stalled =
              !step.logReps &&
              prevLogs &&
              lastLogs.full &&
              prevLogs.full &&
              topOf(lastLogs) > 0 &&
              topOf(lastLogs) === topOf(prevLogs) &&
              missed(lastLogs) &&
              missed(prevLogs) &&
              !(step.anchor && anchorOK);
            const raw =
              !step.anchor && !step.build
                ? null
                : easing
                  ? { weight: rampWeight(lastLogs), reps: null }
                  : repsFirst
                    ? suggestRepsFirst(lastLogs, step.reps)
                    : {
                        weight: suggestNextWeight(lastLogs, step.reps),
                        reps: null,
                      };
            const topW = parseFloat(top.weight) || 0;
            // a HOLD never raises the load — it may still ask for a rep
            const sugg =
              stalled && !easing
                ? {
                    // ~10% down, but always at least one loadable step
                    weight: Math.max(
                      0,
                      Math.min(
                        topOf(lastLogs) - 2.5,
                        Math.floor((topOf(lastLogs) * 0.9) / 2.5) * 2.5,
                      ),
                    ),
                    reps: null,
                    reset: true,
                  }
                : raw && hold && !easing && raw.weight > topW
                  ? { weight: topW, reps: null, held: true }
                  : // a HOLD still earns a rep when reps-first offered one
                    raw && hold && !easing && raw.reps
                    ? { ...raw, held: true }
                    : raw;
            ctx = `LAST ${toDisplayWeight(top.weight)}×${top.reps || '—'}`;
            if (sugg?.weight) {
              const label = easing
                ? 'EASE'
                : sugg.reset
                  ? 'RESET'
                  : sugg.held
                    ? 'HOLD'
                    : 'TARGET';
              ctx += ` · ${label} ${toDisplayWeight(sugg.weight)}${weightUnit()}${sugg.reps ? ` × ${sugg.reps}` : ''}`;
              // THE DIAL STARTS AT THE SUGGESTION (round-6 app QA): one
              // sweaty tap logs what the gate asked for — on a HOLD, an EASE
              // or a RESET day that is the safe number, not last week's
              rhWeightKg = sugg.weight;
              rhRenderWeight();
              // …and the reps row at the rep the target asks for
              if (
                sugg.reps &&
                rhAnchorReps != null &&
                rhArSaved?.idx !== rhIdx
              ) {
                rhAnchorReps = sugg.reps;
                document.getElementById('rp-ar-val').textContent = rhAnchorReps;
              }
            }
          }
        }
      }
      ctxEl.textContent = ctx;
      ctxEl.style.display = ctx ? '' : 'none';
    }
  }
  if (!step.manual) rhRenderClock();
  else if (isForTimeWork) rhRenderPieceClock();

  // Only rests point forward — on prep/work the screen already IS the task.
  // Rests point forward, and so does every EMOM minute (2026-08-11, his
  // ask): the spare seconds inside a station are when the next one gets set
  // up, so the coming movement + its number live on screen — with reps, so
  // the transition needs zero memory. Skipped when the next minute is the
  // same movement (anchor rounds): "next: what you're doing" is noise.
  const nextEl = document.getElementById('rp-next');
  if (step.kind === 'rest') {
    rhSetNextLine(nextEl, rhNextWorkPreview());
  } else if (
    step.kind === 'work' &&
    (step.emom || (step.manual && step.piece))
  ) {
    // EMOM minutes AND for-time piece steps point forward — a continuous
    // piece has no rest step to carry the preview, so the work step must
    const nxt = rhQueue.slice(rhIdx + 1).find((s) => s.kind === 'work');
    rhSetNextLine(
      nextEl,
      nxt && nxt.exId !== step.exId ? rhNextWorkPreview() : null,
    );
  } else {
    nextEl.textContent = '';
  }

  rhRenderOverview();
  rhStopGuide(true);
  const guideEl = document.getElementById('rp-guide');
  if (guideEl) {
    guideEl.style.display = step.manual && step.repTempo ? '' : 'none';
    guideEl.textContent = 'TAP ▶ FOR TEMPO GUIDE';
  }
  // the death-by exit: visible only on a bailing piece's work minutes —
  // "the clock ends it, not you" needs a button that means it
  const bailEl = document.getElementById('rp-bail');
  if (bailEl) {
    bailEl.style.display = step.bail && step.kind === 'work' ? '' : 'none';
    if (step.bail) bailEl.textContent = `${step.bail} →`;
  }
  const swapEl = document.getElementById('rp-swap');
  if (swapEl) {
    // EMOM stations carry altSpecs too (2026-08-10) — the whole program runs
    // on a clock now, so gating the chooser on `manual` hid it everywhere
    swapEl.style.display =
      (step.manual || (step.emom && step.kind === 'work')) && step.altSpecs
        ? ''
        : 'none';
  }
  document.getElementById('rp-prev').disabled = rhIdx === 0;
  const playBtn = document.getElementById('rp-play');
  playBtn.disabled = !!step.manual && !step.repTempo;
  rhRenderPlayBtn();
}

function rhStop() {
  if (rhInterval) clearInterval(rhInterval);
  rhInterval = null;
  rhRunning = false;
}

function rhPause() {
  if (rhRunning) rhRemainMs = Math.max(0, rhEndsAt - Date.now());
  rhStop();
  rhRenderPlayBtn();
  rhPersist();
}

function rhPlay() {
  const step = rhStep();
  if (!step || step.manual || rhRunning) return;
  rhEndsAt = Date.now() + rhRemainMs;
  rhRunning = true;
  rhLastBeepSec = null;
  if (rhInterval) clearInterval(rhInterval);
  rhInterval = setInterval(rhTick, 250);
  rhRenderPlayBtn();
  rhAcquireWakeLock();
  rhPersist();
}

function rhTick() {
  if (!rhRunning) return;
  // Self-heal: if iOS parked the context mid-set (backgrounding, Siri, a
  // call), quietly wake it so the next beep/word lands.
  if (audioCtx && audioCtx.state !== 'running') {
    try {
      audioCtx.resume();
    } catch {}
  }
  const left = rhEndsAt - Date.now();
  if (left <= 0) {
    rhComplete(-left);
    return;
  }
  rhRemainMs = left;
  const step = rhStep();
  const sec = Math.ceil(left / 1000);

  // Rising 3-2-1 into work — only from rests long enough to need it (short
  // breathes flow straight into the "go" cue, no tick spam).
  const next = rhQueue[rhIdx + 1];
  if (
    step.kind !== 'work' &&
    next?.kind === 'work' &&
    step.secs > 6 &&
    sec <= 3 &&
    sec !== rhLastBeepSec
  ) {
    rhLastBeepSec = sec;
    rhCue('count');
  }

  // End-of-hold countdown — CrossFit beeps so you know the release is coming.
  if (
    step.kind === 'work' &&
    !step.tempo &&
    step.secs >= 8 &&
    sec <= 3 &&
    sec !== rhLastBeepSec
  ) {
    rhLastBeepSec = sec;
    rhCue('count');
  }

  // Coach lines in the quiet windows — one per step, free mic only.
  // Mid-rest, before a NEW exercise: its form line ("lower back stays on the
  // floor"), landed well clear of the 3-2-1 and the go-word. The sec===8
  // window retries across ~1s of ticks if the mic happens to be busy.
  if (step.phase === 'REST' && step.secs >= 12 && sec === 8 && !rhStepSpoke) {
    const coming = rhQueue.slice(rhIdx + 1).find((st) => st.kind === 'work');
    if (coming && coming.exId !== rhLastFormExId && rhFormCue(coming.exId)) {
      rhLastFormExId = coming.exId;
    }
  }
  // A few seconds into a long hold: this exercise's form line. Long holds
  // with no line get "halfway" at the midpoint instead — time awareness,
  // not chatter. Never both: rhStepSpoke burns the slot.
  if (step.kind === 'work' && !step.tempo && !step.manual && !rhStepSpoke) {
    if (step.secs >= 15 && sec === step.secs - 4) rhFormCue(step.exId);
    else if (
      !rhCoachMinimal() &&
      step.secs >= 20 &&
      sec === Math.ceil(step.secs / 2)
    )
      rhCoachLine(['halfway'], 'Halfway');
  }

  // Tempo sets: percussive per-second pacing + frame-synced figure.
  if (step.tempo) {
    const st = tempoStateAt(step.tempo, step.secs * 1000 - left);
    rhTempoTick(st, rhTempoMem, step.tempo);
    const n = rhFrameCount();
    if (n) rhSetDemoFrame(rhFrameForTempo(st, n, step.tempo.pattern));
  }

  rhRenderClock();
  rhRenderSessionRemain();
  if (Date.now() - rhLastSave > 5000) rhPersist();
}

// A timed step ran out — count it, move on, and carry any overflow (e.g. the
// tab was backgrounded through several steps) into the following steps.
// An EMOM minute logs itself when the interval runs out — the clock owns the
// pace, so asking for a tap would either stall the piece or lose the set.
// The load is whatever the weight row showed for that minute (pre-filled from
// last time, adjustable mid-minute without pausing anything).
function rhLogEmomStep(step, kg, idx = rhIdx) {
  if (!step?.emom || step.kind !== 'work' || step.logWeight === false) return;
  if (rhLoggedEmom.has(idx)) return;
  rhLoggedEmom.add(idx);
  const ex = GUIDED_EXERCISES[step.exId];
  const weight = kg ?? guidedWeightFor(step.exId);
  // THE REPS HE DID (2026-10-10, coach QA): a heavy-lift set used to log its
  // target whether or not it happened, so the load gate saw only successes
  const done =
    (step.anchor || step.pair || (step.build && step.emom)) &&
    !step.logReps &&
    rhAnchorReps != null
      ? rhAnchorReps
      : repTargetTop(step.reps) || 0;
  rhLiftSets.push({
    exId: step.exId,
    name: ex?.name || step.exId,
    weight: step.logReps ? 0 : weight,
    reps: step.logReps ? weight : done,
    ...(rhEaseLoad ? { eased: true } : {}),
    ...(step.heavy ? { heavy: true } : {}),
  });
  saveGuidedWeight(step.exId, weight);
  if (
    !step.logReps &&
    isProgramSession(rhSession) &&
    checkAndUpdatePR(ex?.name || step.exId, weight)
  ) {
    newPRsThisSession.push({
      name: ex?.name || step.exId,
      weight,
      reps: repTargetTop(step.reps) || 0,
    });
    showPRToast(ex?.name || step.exId, weight, repTargetTop(step.reps) || 0);
  }
}

function rhComplete(overflowMs = 0) {
  const step = rhStep();
  if (step?.kind === 'work' && step.countsAsSet) rhCounted.add(rhIdx);
  rhLogEmomStep(step, rhWeightKg);

  // A large overflow means the tab was backgrounded/asleep past the step's end
  // (normal tick drift is < 250ms). Don't blow through every remaining step and
  // auto-log a finished session the user never did — advance exactly one step
  // and pause, so they resume deliberately.
  const backgrounded = overflowMs > 2000;

  let carry = backgrounded ? 0 : overflowMs;
  let idx = rhIdx + 1;
  if (!backgrounded) {
    while (idx < rhQueue.length) {
      const next = rhQueue[idx];
      if (next.manual) break; // self-paced — wait for the athlete
      const dur = next.secs * 1000;
      if (carry < dur) break;
      carry -= dur;
      if (next.kind === 'work' && next.countsAsSet) rhCounted.add(idx);
      // A minute the carry rolled straight through still happened. In
      // practice `carry` is under 2s and an interval is 60s, so this is a
      // guard rather than a hot path — but it costs nothing and the
      // alternative is a silently dropped set.
      rhLogEmomStep(next, undefined, idx);
      idx++;
    }
  }
  if (idx >= rhQueue.length) {
    if (backgrounded) {
      // Ran past the end via a background gap — hold on the last step, paused.
      // Never auto-finish/log from a catch-up; finishing is an explicit action.
      rhIdx = rhQueue.length - 1;
      rhRemainMs = 0;
      rhStop();
      rhRenderStep();
      rhPersist();
      return;
    }
    rhFinish();
    return;
  }
  rhIdx = idx;
  const next = rhStep();
  rhRemainMs = next.manual ? 0 : next.secs * 1000 - carry;
  rhLastBeepSec = null;
  rhTempoMem.key = null;
  rhStepEnteredAt = Date.now();
  // A landing after a background gap is PAUSED (below). Announcing it here
  // said "go" to a phone just out of a pocket, and the play tap then had
  // nothing left to say — the "too early" cue. Leave it unannounced; play
  // announces a fresh step. A self-paced landing still says where you are.
  if (!backgrounded || next.manual) rhAnnounceStep(next);
  if (backgrounded || next.manual) {
    rhStop(); // land paused after a background gap (or on a self-paced step)
  } else if (rhRunning) {
    rhEndsAt = Date.now() + rhRemainMs;
  }
  rhRenderStep();
  rhPersist();
}

// Manual navigation — skip forward / step back without counting the set.
function rhJump(dir) {
  const idx = rhIdx + dir;
  if (idx < 0 || !rhSession) return;
  if (idx >= rhQueue.length) {
    rhFinish();
    return;
  }
  rhIdx = idx;
  const step = rhStep();
  rhRemainMs = step.manual ? 0 : step.secs * 1000;
  rhLastBeepSec = null;
  rhTempoMem.key = null;
  rhStepEnteredAt = Date.now();
  rhAnnounceStep(step); // a manual jump still tells you where you landed
  if (step.manual) rhStop();
  else if (rhRunning) rhEndsAt = Date.now() + rhRemainMs;
  rhRenderStep();
  rhPersist();
}

function openRehabPlayer(session, saved = null, variantOverride = null) {
  rhSession = session;
  // a resumed run keeps its identity; a fresh one mints it
  rhRunId = saved?.runId ?? `${Date.now().toString(36)}-${rhDeviceId}`;
  // A saved run keeps the variant it was built with (its step index maps
  // onto THAT queue); a fresh run picks up wherever the rotation is.
  // A saved run keeps the PHASE it was built with as well as the variant:
  // applyPhase can add anchor rounds (phase 2 steps the pull anchor to 5),
  // which shifts every index after that block. Resuming a week-4 pause on the
  // Monday of week 5 would otherwise restore rhIdx onto a different step.
  rhPhase = saved?.phase ?? blockNow().phase;
  // a fresh run is handed the session already dosed (the preview's choice);
  // a restored one carries the dose it was built with
  rhDose = saved?.dose ?? session.dose ?? null;
  rhNoFolds = saved?.noFolds ?? !!session.noFolds;
  // read once per run: finishing the session would otherwise reset the gap
  // to zero mid-workout and quietly raise the target on the next anchor set
  rhEaseLoad =
    comebackNow().easeLoad || hasDose(rhDose, 'amber') || deloadActive();
  rhFirstWorkAt = saved?.firstWorkAt ?? null;
  // the app was shut between savedAt and now — that gap was not training
  rhAwayMs =
    (saved?.awayMs ?? 0) +
    (saved?.savedAt ? Math.max(0, Date.now() - saved.savedAt) : 0);
  rhVariant = saved?.variant ?? variantOverride ?? rehabVariantIdx(session.id);
  rhQueue = buildStepQueue(
    dosed(applyPhase(session, rhPhase), rhDose, rhNoFolds),
    getSwaps(),
    rhVariant,
  );
  rhIdx = Math.min(saved?.idx ?? 0, rhQueue.length - 1);
  rhCounted = new Set(saved?.counted || []);
  // mirrors rhCounted's lifetime — a fresh (or restored) run must be able to
  // log its EMOM minutes again
  rhLoggedEmom.clear();
  for (const i of saved?.loggedEmom || []) rhLoggedEmom.add(i);
  rhLiftSets = saved?.liftSets || [];
  rhStartedAt = saved?.startedAt || Date.now();
  rhWeightKg = saved?.weightKg ?? get(REHAB_RDL_KEY) ?? 40;
  rhArSaved = saved?.arSaved ?? null;
  // the for-time clock continues across a refresh instead of lying at 0:00
  rhPieceStarts = saved?.pieceStarts ?? {};
  rhPieceName = null;
  rhPieceStartedAt = null;
  rhPieceFinal = saved?.pieceFinal ?? null;
  const step = rhStep();
  rhRemainMs = step.manual
    ? 0
    : Math.min(saved?.remainMs ?? step.secs * 1000, step.secs * 1000);
  newPRsThisSession = [];
  rhStepEnteredAt = Date.now();
  rhAnnouncedIdx = -1;
  rhStepSpoke = false;
  rhLastFormExId = null;
  rhCueRot.clear();
  rhStop(); // opens paused — press play to go
  if (rhWallInterval) clearInterval(rhWallInterval);
  rhWallInterval = setInterval(() => {
    if (rhStep()?.manual) rhRenderSessionRemain();
    const pacing = (rhRunning && rhStep()?.tempo) || rhGuide;
    if (
      !pacing &&
      !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    ) {
      rhIdleFrameTick();
    }
  }, 900);
  document.getElementById('rehab-player').classList.add('open');
  rhRenderVoiceBtn();
  rhRenderStep();
  rhPersist();
  rhAcquireWakeLock();
  // Preload every exercise's art now (user starts paused), so mid-session
  // step changes never pop a loading image into the stage.
  [...new Set(rhQueue.map((s) => s.exId))].forEach((exId) => {
    rhProbeArt(exId);
  });
  // …and load the voice clips once, so cues never wait on a fetch: what THIS
  // queue will say at either coach level, plus the tempo words, milestones
  // and the session's own form lines. Decoded up front: iOS Safari only
  // allows fresh HTMLAudio inside a tap, so timer-driven announcements must
  // play through the (once-unlocked) AudioContext — same path as the beat
  // words.
  const slugs = new Set([
    'go',
    'hold',
    'rest',
    'lift',
    'squeeze',
    'lower',
    'last-three',
    'last-one',
    'halfway',
    'session-complete',
    ...NUM_SLUGS.slice(1), // 'zero' is index padding — never a beat
  ]);
  rhQueue.forEach((_, i) => {
    for (const minimal of [true, false]) {
      const cue = announceCue(rhQueue, i, {
        minimal,
        exercises: GUIDED_EXERCISES,
        nextWorkLabel,
      });
      for (const p of cue?.parts || []) slugs.add(p);
    }
  });
  for (const exId of new Set(rhQueue.map((s) => s.exId))) {
    for (const c of FORM_CUES[exId] || []) slugs.add(c.slug);
  }
  slugs.delete(TTS_ONLY);
  for (const slug of slugs) rhLoadClip(slug);
}

function closeRehabPlayer() {
  rhPause(); // keeps state — resumable from the Rehab page
  if (rhWallInterval) clearInterval(rhWallInterval);
  rhWallInterval = null;
  document.getElementById('rehab-player').classList.remove('open');
  rhReleaseWakeLock();
  renderRehabPage();
}

// ── Finish → history entry (counts toward streak) + the normal summary ────────
function rhFinish({ early = false } = {}) {
  if (!rhSession) return;
  rhStop();
  rhCue('finish');
  rhCueSay(['session-complete'], 'Session complete. Nice work.', {
    delayMs: TONE_LEAD_MS.finish,
  });
  const session = rhSession;
  const liftSets = rhLiftSets;
  const setsDone = rhCounted.size;
  const elapsed = Math.floor((Date.now() - rhStartedAt) / 1000);
  const durationStr = `${Math.floor(elapsed / 60)}:${(elapsed % 60).toString().padStart(2, '0')}`;

  // A benchmark's score IS the point of running it, so capture it before the
  // session state is torn down. 'time' and 'minute' the player can observe;
  // 'hr' it cannot — the athlete takes their own pulse, so we ask.
  if (session.benchmark) {
    const auto = scoreFromRun(session, {
      // WORK time, not wall-clock. rhStartedAt is when the player opened, so
      // it includes the 10s prep, however long he read the notes for, and any
      // pause — an overnight pause after a crash-restore would score ~12h and
      // the 6% noise band could never survive it.
      elapsedSecs: rhWorkSecs(),
      stepsCompleted: rhIdx + 1,
      queue: rhQueue,
    });
    if (auto != null) saveBenchmarkRun(session.id, auto);
    else setTimeout(() => openBenchmarkScorePrompt(session), 400);
  }

  rhSession = null;
  rhPersist(); // clears the crash-state key
  if (rhWallInterval) clearInterval(rhWallInterval);
  rhWallInterval = null;
  document.getElementById('rehab-player').classList.remove('open');
  rhReleaseWakeLock();
  closePage('rehab-page');

  // Feed the same pipes as a normal workout: history, streak, summary, share.
  const repsNum = (r) => parseInt(r, 10) || 0;
  totalWeightMoved = liftSets.reduce(
    (sum, l) => sum + (l.weight || 0) * repsNum(l.reps),
    0,
  );
  sessionSets = setsDone;

  let completed;
  let entry;
  if (isProgramSession(session)) {
    // Density 40 → a real strength entry: logged sets feed volume, PRs, share.
    const byEx = new Map();
    for (const l of liftSets) {
      if (!byEx.has(l.exId)) byEx.set(l.exId, []);
      byEx.get(l.exId).push({
        weight: l.weight,
        reps: l.reps,
        done: true,
        ...(l.heavy ? { heavy: true } : {}),
        ...(l.eased ? { eased: true } : {}),
      });
    }
    // Timed work (carries) and ramp-only movements never log a weight — count
    // their completed sets from the step queue so the entry tells the truth.
    const countedByEx = {};
    for (const i of rhCounted) {
      const st = rhQueue[i];
      if (st?.exId) countedByEx[st.exId] = (countedByEx[st.exId] || 0) + 1;
    }
    // sessionBlocks() resolves the rotation wrappers — a finisher slot is a
    // bare `{rotate:[…]}` with no `ex`/`members`, so reading session.blocks
    // raw yielded `undefined` and silently dropped every finisher's sets from
    // the history entry. The rehab branch below always did this correctly.
    const order = [];
    for (const b of sessionBlocks(session, rhVariant)) {
      for (const ex of b.members ? b.members.map((m) => m.ex) : [b.ex]) {
        if (ex && !order.includes(ex)) order.push(ex);
      }
    }
    // Anything the queue actually counted but the blocks didn't name (a
    // swapped-in alternate, a timed carry) still has to reach the entry.
    for (const exId of [...byEx.keys(), ...Object.keys(countedByEx)]) {
      if (!order.includes(exId)) order.push(exId);
    }
    const exercises = [];
    for (const exId of order) {
      const logs = byEx.get(exId) || [];
      const sets = logs.length || countedByEx[exId] || 0;
      if (!sets) continue; // untouched movement — it didn't happen
      exercises.push({
        name: GUIDED_EXERCISES[exId]?.name || exId,
        sets,
        logs,
      });
    }
    completed = {
      name: `Density 40 · ${session.name}`,
      type: 'strength',
      exercises,
    };
    entry = {
      name: completed.name,
      type: 'strength',
      // a short day is marked, never renamed: the id is what the calendar
      // tick, the streak and the rotation read, and all three should count
      // this as the day it is (2026-09-23)
      ...(hasDose(rhDose, 'short') || hasDose(rhDose, 'amber')
        ? { short: true }
        : {}),
      ...(hasDose(rhDose, 'amber') ? { amber: true } : {}),
      // a lighter-than-normal day — never the yardstick for a stall
      ...(hasDose(rhDose, 'tired') ? { tired: true } : {}),
      ...(session?.ramp ? { ramp: true } : {}),
      // ended on purpose before the queue ran out (2026-09-27) — the logged
      // sets are real, the history line just says it stopped short
      ...(early ? { endedEarly: true } : {}),
      programId: session.id,
      date: new Date().toISOString(),
      duration: durationStr,
      totalWeight: Math.round(totalWeightMoved),
      sets: setsDone,
      newPRs: newPRsThisSession,
      exercises,
    };
    // Advance the A→B→C queue.
    const idx = DENSITY40_SESSIONS.findIndex((x) => x.id === session.id);
    if (idx >= 0)
      set('kilos-d40-cursor', (idx + 1) % DENSITY40_SESSIONS.length);
  } else {
    newPRsThisSession = [];
    const exercises = sessionBlocks(session, rhVariant)
      .flatMap((b) =>
        b.members
          ? b.members.map((m) => ({
              ex: m.ex,
              // a per-member repScheme (The Downhill) carries the round
              // count the block header doesn't
              sets: b.rounds || m.repScheme?.length || 1,
              mode: 'circuit',
            }))
          : b.ex
            ? [
                {
                  ex: b.ex,
                  // a tabata's rounds ARE its sets — "High Knees: 1 set"
                  // beside sets:8 was an internally inconsistent record
                  sets:
                    b.mode === 'tabata'
                      ? (b.rounds ?? 8)
                      : b.sets || b.repScheme?.length || 1,
                  mode: b.mode,
                },
              ]
            : [],
      )
      .map((b) => ({
        name: GUIDED_EXERCISES[b.ex].name,
        sets: b.sets,
        logs:
          b.mode === 'lift'
            ? liftSets.map((l) => ({
                weight: l.weight,
                reps: l.reps,
                done: true,
              }))
            : [],
      }));
    completed = { name: `Rehab · ${session.name}`, type: 'rehab', exercises };
    entry = {
      name: completed.name,
      type: 'rehab',
      ...(hasDose(rhDose, 'short') || hasDose(rhDose, 'amber')
        ? { short: true }
        : {}),
      ...(hasDose(rhDose, 'amber') ? { amber: true } : {}),
      // a lighter-than-normal day — never the yardstick for a stall
      ...(hasDose(rhDose, 'tired') ? { tired: true } : {}),
      ...(session?.ramp ? { ramp: true } : {}),
      // ended on purpose before the queue ran out (2026-09-27) — the logged
      // sets are real, the history line just says it stopped short
      ...(early ? { endedEarly: true } : {}),
      rehabId: session.id,
      date: new Date().toISOString(),
      duration: durationStr,
      totalWeight: Math.round(totalWeightMoved),
      sets: setsDone,
      newPRs: [],
      exercises,
    };
  }
  // THE FINISHER'S SCORE (2026-08-14): the notes promise "Score = time" /
  // "beat last Sunday" — a promise the app must keep, not just print. The
  // for-time clock is observable; rounds and worst-round live in his head,
  // so those get the score sheet after the summary.
  // The LAST scored block is the day's finisher (2026-10-09): a lift day can
  // now run a superset FOR TIME mid-session and still close on its own
  // finisher — the closer is the score he'll look for next week.
  const finBlock = sessionBlocks(session, rhVariant).findLast(
    (b) =>
      ['fortime', 'amrap', 'tabata'].includes(b.mode) ||
      // scored EMOMs too (2026-08-15): death-by ladders and the carry
      // gauntlet declare their own prompt on the block
      (b.mode === 'emom' && b.scorePrompt),
  );
  // a finisher he never REACHED asks for no score — bailing during the
  // holds must not end on a demand to invent a number. scored:false marks
  // the deliberately unscored (the bell keeps score on The Rounds).
  const finAttempted =
    finBlock?.name &&
    finBlock.scored !== false &&
    [...rhCounted].some((i) => rhQueue[i]?.piece === finBlock.name);
  if (finBlock?.name && finAttempted) {
    const fmtSecs = (s) =>
      `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (finBlock.mode === 'fortime') {
      // capture the clock even if the run ended ON the last piece step —
      // rhStopPieceClock may not have fired yet for the final step
      if (rhPieceName === finBlock.name && rhPieceStartedAt != null)
        rhStopPieceClock();
      if (rhPieceFinal?.name === finBlock.name) {
        entry.finisher = {
          name: finBlock.name,
          mode: 'fortime',
          score: rhPieceFinal.secs,
          label: fmtSecs(rhPieceFinal.secs),
        };
      }
    } else {
      const isRounds = finBlock.mode === 'amrap';
      const last = lastFinisherScore(finBlock.name);
      const capturedEntry = entry;
      // a block's OWN prompt wins (death-by minutes, Porter lengths);
      // amrap and tabata keep their standard prompts
      const promptCfg =
        finBlock.scorePrompt ||
        (isRounds
          ? {
              title: `${finBlock.name.toUpperCase()} — ROUNDS`,
              sub: 'Full rounds only — a part-round counts as the round below it.',
              unit: 'rounds',
              def: 6,
              min: 0,
              max: 60,
            }
          : {
              title: `${finBlock.name.toUpperCase()} — WORST ROUND`,
              sub: 'Your lowest rep count of the eight rounds — the honest one.',
              unit: 'reps',
              def: 30,
              min: 0,
              max: 99,
            });
      setTimeout(
        () =>
          queueScorePrompt(promptCfg, last?.score, (score) => {
            // find the pushed record fresh — `get` re-parses storage, so
            // mutating the in-memory entry object would silently vanish
            const h = get('workoutHistory') || [];
            const rec = h.find(
              (x) =>
                x.date === capturedEntry.date && x.name === capturedEntry.name,
            );
            if (!rec) return;
            rec.finisher = {
              name: finBlock.name,
              mode: finBlock.mode,
              score,
              // 'min 7' / 'rung 6', never '7 minutes' — a ladder score is
              // a RUNG, and a duration label reads as elapsed time
              label: promptCfg.labelPrefix
                ? `${promptCfg.labelPrefix} ${score}`
                : `${score} ${promptCfg.unit}`,
            };
            set('workoutHistory', h);
            pushData();
            renderHome();
          }),
        600,
      );
    }
  }
  // THE ANCHOR'S REPS IN RESERVE (2026-10-10, physio QA): the one number
  // the app can't see and the load gate needs — a grinding last set must not
  // earn +2.5 kg next week. Asked once, after the day, only if the anchor ran.
  // Keyed by the LIFT that ran (round-3 physio QA): an amber Wednesday's
  // split squat at 3–4 left must never become the front squat's ≥2.
  // a cluster anchor (Monday's pull-up EMOM) asks nothing: no minute goes
  // near failure, and the rung reads the reps he logged
  const anchorStep = [...rhCounted]
    .map((i) => rhQueue[i])
    .find((st) => st?.anchor && st.phase !== 'RAMP');
  if (isProgramSession(session) && anchorStep && !anchorStep.cluster) {
    const capturedRun = entry;
    setTimeout(
      () =>
        queueScorePrompt(
          {
            title: 'THE HEAVY LIFT — REPS LEFT',
            sub: 'On your last heavy set, how many more clean reps were in the tank? Under 2 holds the weight next time.',
            unit: 'reps',
            def: null,
            start: 2,
            min: 0,
            max: 5,
          },
          null,
          (rir) => {
            const h = get('workoutHistory') || [];
            const rec = h.find(
              (x) => x.date === capturedRun.date && x.name === capturedRun.name,
            );
            if (!rec) return;
            rec.anchorRIR = rir;
            rec.anchorEx = anchorStep.exId;
            set('workoutHistory', h);
            pushData();
          },
        ),
      700,
    );
  }
  // the RDL's own reps-left (it gates its own load) and the best broad jump
  // (athleticism, finally measured) — asked only if they ran today
  const ran = (exId) =>
    [...rhCounted].some(
      (i) => rhQueue[i]?.exId === exId && rhQueue[i]?.phase !== 'RAMP',
    );
  const saveOnEntry = (key) => (val) => {
    const h = get('workoutHistory') || [];
    const rec = h.find((x) => x.date === entry.date && x.name === entry.name);
    if (!rec) return;
    rec[key] = val;
    set('workoutHistory', h);
    pushData();
  };
  // THE PULL-UP PACK (round-3 coach QA): from week 9 the pack is EARNED
  // (every minute at the top rung) and its kilos are logged, so the chart
  // reads body + pack instead of guessing. Asked only on a pull-up Monday.
  if (
    session.id === 'd40-a1' &&
    ran('pull-up-bw') &&
    (blockNow().weekInBlock ?? 0) >= (pullupPackRule()?.from ?? 9) &&
    pullupPackEarned()
  ) {
    setTimeout(
      () =>
        queueScorePrompt(
          {
            title: 'PULL-UPS — PACK WEIGHT',
            sub: 'How many kilos were in the pack today? 0 if you went bodyweight.',
            unit: 'kg',
            def: null,
            start: 2.5,
            step: 2.5,
            min: 0,
            max: 20,
          },
          null,
          saveOnEntry('pullupPackKg'),
        ),
      720,
    );
  }
  if (isProgramSession(session) && ran('rdl')) {
    setTimeout(
      () =>
        queueScorePrompt(
          {
            title: 'THE RDL — REPS LEFT',
            sub: 'On your last RDL set, how many more clean reps were in the tank? The RDL only goes up with 2 or more.',
            unit: 'reps',
            def: null,
            start: 2,
            min: 0,
            max: 5,
          },
          null,
          saveOnEntry('rdlRIR'),
        ),
      750,
    );
  }
  // Friday's jumps (Wednesday's until 2026-10-20)
  if (
    isProgramSession(session) &&
    ran('broad-jump') &&
    session.id === 'd40-c1'
  ) {
    const lastJump = (get('workoutHistory') || [])
      .map((h) => h.broadJump)
      .filter((v) => v != null)
      .at(-1);
    setTimeout(
      () =>
        queueScorePrompt(
          {
            title: 'BEST BROAD JUMP',
            sub: 'Toe line to the back of your heels, best of today’s jumps.',
            unit: 'cm',
            def: lastJump ?? 200,
            min: 50,
            max: 350,
          },
          lastJump ?? null,
          saveOnEntry('broadJump'),
        ),
      800,
    );
  }
  rhPieceStarts = {};
  rhPieceFinal = null;
  const hist = get('workoutHistory') || [];
  hist.push(entry);
  set('workoutHistory', hist);
  pushData();
  lastFinishedWorkout = completed;
  lastFinishedEntry = entry;
  lastFinishSnapshot = null; // guided finishes advance state — no undo
  renderHome();
  showWorkoutSummary(completed, durationStr, entry);
}

// The most recent recorded score for a named finisher — what "beat last
// Sunday" actually points at.
function lastFinisherScore(name) {
  const hist = get('workoutHistory') || [];
  for (let i = hist.length - 1; i >= 0; i--) {
    if (hist[i]?.finisher?.name === name) return hist[i].finisher;
  }
  return null;
}

// ── Week plan — Mon…Sun with dates; fills in as things get done ──────────────
const WEEK_MARKS_KEY = 'kilos-week-marks';

// ── The block calendar ──────────────────────────────────────────────────────
// The whole 12 weeks, every session, laid out the way the program actually is:
// PART A (anything off the clock) then PART B (the anchor and the piece).
// Built from exactly the same calls as scripts/block-sheet
// (applyPhase → applyFormats → sessionOverview), so the app and the printed
// sheet can never disagree.
//
// Only the open week computes its days. 12 weeks x 7 days of sessionOverview
// on every render would be wasted work on a page that opens between sets.
let calOpenWeek = null;

// `ramp` (1..RAMP_WEEKS) plans a RAMP row: week is then 0 or below, the
// session is ramp-scaled instead of formatted, and the rotation reads the
// same rotationWeek() the live day does.
function calDayPlan(sessionId, week, isRehab = false, ramp = null) {
  const ph = phaseOf(Math.max(week, 1));
  const base = isRehab
    ? getRehabSession(sessionId)
    : getProgramSession(sessionId);
  if (!base) return null;
  const s = ramp
    ? applyRamp(applyPhase(base, ph), ramp)
    : applyFormats(applyPhase(base, ph), week);
  const v = sessionVariantCount(s) > 1 ? rotationWeek(week) - 1 : 0;
  const rows = sessionOverview(s, phaseSwaps(ph), v);
  // No finisher any more (2026-08-10) — the last round of every piece carries
  // the empty-the-tank note instead of a second clock, so a piece row is just
  // a piece row.
  return {
    id: s.id,
    name: s.name,
    mins: Math.round(estimateSessionSecs(s, v) / 60),
    // the ramp is a warm-up, not prescribed work — it says "not logged" and
    // only adds noise to a calendar you scan between sets
    partA: rows.filter((r) => !r.piece && !/warm-up ramp/.test(r.title)),
    partB: rows.filter((r) => r.piece),
  };
}

const esc = escapeHtml;
const calMoves = (row) =>
  (row.members || [])
    .map((m) => `${esc(m.name)}${m.detail ? ` <b>${esc(m.detail)}</b>` : ''}`)
    .join(' · ');

function calPartLine(tag, cls, title, detail, members) {
  return `<div class="cal-part"><span class="cal-tag ${cls}">${tag}</span>
    <span class="cal-part-body"><span class="cal-pt">${esc(title)}</span>${
      detail ? `<span class="cal-pd"> · ${esc(detail)}</span>` : ''
    }${members ? `<span class="cal-mv">${members}</span>` : ''}</span></div>`;
}

function renderBlockCalendar() {
  const el = document.getElementById('block-calendar');
  if (!el) return;
  const startISO = blockStartISO();
  const blk = blockNow();
  // A restarted block lists its RAMP weeks above week 1: from the week of
  // the restart to the week before the block (usually two rows, three after
  // a Fri–Sun restart). They stay listed once done, ticks and all.
  const restart = get(BLOCK_SYNC_KEY);
  const rampLen = blockRampLen();
  const firstW = rampLen
    ? Math.min(1, rawWeek(startISO, new Date(restart.setAt)) ?? 1)
    : 1;
  const nowWeek = blk.ramp
    ? rawWeek(startISO)
    : Math.min(currentWeek(startISO) ?? 1, BLOCK_WEEKS);
  if (calOpenWeek == null) calOpenWeek = nowWeek;

  const hist = get('workoutHistory') || [];
  const doneOn = new Set(
    hist.map((h) => `${dateKey(new Date(h.date))}|${h.programId || h.rehabId}`),
  );
  const todayK = dateKey(new Date());

  const weeks = [];
  for (let w = firstW; w <= BLOCK_WEEKS; w++) {
    const ramp =
      w < 1 ? rampWeek(startISO, rampLen, weekStart(startISO, w)) : null;
    const monday = weekStart(startISO, w);
    const tests = testsForWeek(w)
      .map((id) => getBenchmark(id)?.name)
      .filter(Boolean);
    const open = w === calOpenWeek;
    const flags = [
      tests.length
        ? `<span class="cal-flag">TEST · ${tests.join(' + ').toUpperCase()}</span>`
        : '',
      isDeloadCheckpoint(w)
        ? '<span class="cal-flag">DELOAD CHECKPOINT</span>'
        : '',
      // the only phase step left in the data (2026-10-10): the pack, earned
      w === 9
        ? '<span class="cal-flag cal-flag-dim">PHASE 3 — Monday pull-ups earn the pack</span>'
        : '',
      ramp
        ? `<span class="cal-flag cal-flag-dim">RAMP — ${ramp === 1 ? 'two' : 'three'} rounds a piece, rest minute back, no finishers</span>`
        : '',
    ].join('');

    let body = '';
    if (open) {
      const rows = [];
      for (const offset of [1, 2, 3, 4, 5, 6, 0]) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + ((offset + 6) % 7));
        const k = dateKey(d);
        const lift = WEEK_PLAN[offset].find((i) => i.type === 'lift');
        const plans = lift
          ? [calDayPlan(lift.session, w, false, ramp)]
          : WEEK_PLAN[offset]
              .filter((i) => i.type === 'rehab' && i.session)
              // required first (Sunday's 'sunday' rest session leads its
              // optional extras), so plans[0] is always the day's real work
              .sort(
                (a, b) =>
                  (OPTIONAL_SESSIONS.has(a.session) ? 1 : 0) -
                  (OPTIONAL_SESSIONS.has(b.session) ? 1 : 0),
              )
              .map((i) => ({
                ...calDayPlan(i.session, w, true, ramp),
                optional: OPTIONAL_SESSIONS.has(i.session),
              }));
        // The Back & Hips day only runs on the days that carry it —
        // it no longer stacks on a lift day, so it can't be added to every row.
        const hasRehab = WEEK_PLAN[offset].some(
          (i) => i.type === 'rehab' && !i.session,
        );
        // THE DAY'S REAL VARIANT (2026-08-15, his catch): the calendar used
        // variant 0 for every rehab cell, so all four days printed the same
        // label and minutes — the finisher variety was invisible exactly
        // where he'd look for it. Same math as rehabVariantIdx.
        const rehabSlot = { 2: 0, 4: 1, 6: 2, 0: 3 }[offset] ?? 0;
        const rehabV = hasRehab ? (rotationWeek(w) - 1) * 4 + rehabSlot : 0;
        // a ramp row's daily has no finisher (applyRamp), so it has no
        // finisher name either — the day is the holds and the core cap
        const daily = ramp
          ? applyRamp(getRehabSession('daily'), ramp)
          : getRehabSession('daily');
        // by POSITION, not mode: the finisher is the second-to-last block
        // (the core cap closes the day) — mode-matching missed the scored
        // EMOMs (The Arm Farm, the death-by ladders, The Porter)
        const rehabFinisher =
          hasRehab && !ramp ? sessionBlocks(daily, rehabV).at(-2)?.name : null;
        const rehabTitle = ramp
          ? 'Back & Hips'
          : `Back & Hips + ${rehabFinisher || 'Finisher'}`;
        const rehabMins = hasRehab
          ? Math.round(estimateSessionSecs(daily, rehabV) / 60)
          : 0;
        // the day's headline minutes are its REQUIRED work — optional extras
        // (the Bonus WOD, Open Up, The Long Way) are not the day's ask
        const mins =
          rehabMins +
          plans.reduce((a, p) => a + (p && !p.optional ? p.mins : 0), 0);
        const rehabDone = doneOn.has(`${k}|daily`);
        // A day is done when its REQUIRED work is done: the lift on lift days,
        // the daily back program on rehab days. A rest day has no required
        // work, so it never ticks — the walk is marked from the week view.
        // Judging by any plan meant Sunday's tick tracked the optional extras.
        const isDone = hasRehab
          ? rehabDone
          : plans.some((p) => p && !p.optional && doneOn.has(`${k}|${p.id}`));
        const parts = plans
          .filter(Boolean)
          .map((p) =>
            [
              p.partA.length
                ? calPartLine(
                    'A',
                    'cal-a',
                    p.partA.map((r) => `${r.title} ${r.detail}`).join(' · '),
                    p.optional ? 'optional' : '',
                    '',
                  )
                : '',
              ...p.partB.map((r) =>
                calPartLine(
                  'B',
                  'cal-b',
                  p.optional ? `${r.title} — optional` : r.title,
                  r.detail,
                  calMoves(r),
                ),
              ),
            ].join(''),
          )
          .join('');
        // the headline is the day's REQUIRED work; optional extras stay in
        // the part rows below ("Rest Day", not "Rest Day + three extras")
        const walkDay = WEEK_PLAN[offset].some((i) => i.type === 'walk');
        const dayName =
          plans
            .filter((p) => p && !p.optional)
            .map((p) => p.name)
            .join(' + ') ||
          (hasRehab ? rehabTitle : walkDay ? 'Rest · walk' : 'Rest');
        rows.push(`
          <div class="cal-day${k === todayK ? ' cal-today' : ''}${isDone ? ' cal-done' : ''}">
            <div class="cal-day-top">
              <span class="cal-dow">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][offset]}</span>
              <span class="cal-name">${esc(dayName)}</span>
              <span class="cal-mins">${isDone ? '✓ ' : ''}${mins || isDone ? `${mins}m` : ''}</span>
            </div>
            ${
              hasRehab
                ? `<button class="cal-part cal-part-btn${rehabDone ? ' cal-part-done' : ''}" data-cal-session="daily" data-cal-variant="${rehabV}" data-cal-day="${['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][offset]}">
              <span class="cal-tag cal-r">R</span>
              <span class="cal-part-body"><span class="cal-pt">${esc(rehabTitle)}</span><span class="cal-pd"> · ${rehabMins} min</span></span>
            </button>`
                : ''
            }
            ${
              parts
                ? `<button class="cal-part-group" data-cal-session="${plans[0]?.id || ''}">${parts}</button>`
                : ''
            }
          </div>`);
      }
      body = `<div class="cal-days">${rows.join('')}</div>`;
    }

    weeks.push(`
      <div class="cal-week${open ? ' open' : ''}${w === nowWeek ? ' cal-now' : ''}">
        <button class="cal-week-head" data-cal-week="${w}" aria-expanded="${open}">
          <span class="cal-wk">${ramp ? `RAMP ${ramp}` : `WK ${w}`}</span>
          <span class="cal-phase">${ramp ? 'EASE IN' : PHASE_NAMES[phaseOf(w)]}</span>
          <span class="cal-dates">${monday.getDate()} ${SHORT_MONTHS[monday.getMonth()]}</span>
          <span class="cal-caret">${open ? '−' : '+'}</span>
        </button>
        ${flags ? `<div class="cal-flags">${flags}</div>` : ''}
        ${body}
      </div>`);
  }
  el.innerHTML = weeks.join('');

  el.querySelectorAll('[data-cal-week]').forEach((b) => {
    b.addEventListener('click', () => {
      const w = Number(b.dataset.calWeek);
      calOpenWeek = calOpenWeek === w ? null : w;
      renderBlockCalendar();
    });
  });
  el.querySelectorAll('[data-cal-session]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.dataset.calSession;
      if (!id) return;
      // Preview first (his ask, 2026-08-12): see the overview, then Start.
      // The pause-state clear moved to Start — browsing must never kill a
      // paused session.
      const v = b.dataset.calVariant;
      openSessionPreview(
        getGuidedSession(id),
        null,
        b,
        v != null ? Number(v) : null,
        b.dataset.calDay || 'TODAY',
      );
    });
  });
}

function renderWeekPlan() {
  const el = document.getElementById('week-plan');
  if (!el) return;
  const hist = get('workoutHistory') || [];
  const marks = get(WEEK_MARKS_KEY) || {};
  const cursor = get('kilos-d40-cursor') || 0;

  // Index history by local date once
  const byDate = {};
  for (const h of hist) {
    const k = dateKey(new Date(h.date));
    if (!byDate[k]) byDate[k] = [];
    byDate[k].push(h);
  }

  const today = new Date();
  const todayKey = dateKey(today);
  // Week starts Monday
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));

  const rows = [];
  let liftOffset = 0; // projects the A→B→C queue across the week's lift slots
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const k = dateKey(d);
    const isToday = k === todayKey;
    const entries = byDate[k] || [];
    const dayMarks = marks[k] || [];

    const chips = WEEK_PLAN[d.getDay()]
      .map((item) => {
        // Everything clickable: done → redo (a fresh run of that session),
        // undone → start/continue, past days included. Only future walk/
        // engine marks stay inert (can't have done them yet).
        let label = '';
        let done = false;
        let action = '';
        if (item.type === 'rehab') {
          // Defaults to the daily protocol; Sunday pins 'open-up' (the glute
          // + stretch work that used to run inside the rehab every day).
          const rid = item.session || 'daily';
          label =
            rid === 'daily'
              ? 'REHAB'
              : (getRehabSession(rid)?.name || rid).toUpperCase();
          // 'hinge' = legacy entries from when the hinge was a separate session
          done = entries.some(
            (h) =>
              h.rehabId === rid || (rid === 'daily' && h.rehabId === 'hinge'),
          );
          action = `session:${rid}`;
        } else if (item.type === 'lift') {
          const pinned = item.session ? getProgramSession(item.session) : null;
          const doneEntry = pinned
            ? entries.find((h) => h.programId === item.session)
            : entries.find((h) => h.programId);
          done = !!doneEntry;
          const isPast = k < todayKey;
          let s2 = null;
          if (doneEntry) {
            s2 = getProgramSession(doneEntry.programId);
          } else if (pinned) {
            // fixed day → its pinned session (Mon=Pull, Wed=Legs+Delts, Fri=Push)
            s2 = pinned;
          } else if (!isPast) {
            // future/today lift slots walk the queue forward: B, then C, then A…
            s2 =
              DENSITY40_SESSIONS[
                (cursor + liftOffset) % DENSITY40_SESSIONS.length
              ];
            liftOffset++;
          } else {
            // a missed past lift = the next session the queue owes you
            s2 = DENSITY40_SESSIONS[cursor % DENSITY40_SESSIONS.length];
          }
          label = s2 ? s2.name.toUpperCase() : 'LIFT';
          action = s2 ? `session:${s2.id}` : '';
        } else {
          label = item.type.toUpperCase();
          done = dayMarks.includes(item.type);
          action = k <= todayKey ? `mark:${item.type}` : '';
        }
        const emphasized = action && isToday && !done;
        return `<button class="wp-chip${done ? ' done' : ''}${emphasized ? ' ready' : ''}"
          ${action ? `data-action="${action}" data-date="${k}"` : 'disabled'}>${done ? '✓ ' : ''}${label}</button>`;
      })
      .join('');

    const dayName = d
      .toLocaleDateString('en-US', { weekday: 'short' })
      .toUpperCase();
    rows.push(`<div class="wp-row${isToday ? ' today' : ''}">
      <div class="wp-day"><span class="wp-day-name">${dayName}</span><span class="wp-day-date">${d.getDate()}</span></div>
      <div class="wp-chips">${chips}</div>
    </div>`);
  }
  el.innerHTML = `${rows.join('')}
    <div class="wp-legend">BACK &amp; HIPS ~25 min of holds + a finisher from a 16-deep rotation (for time · death-by · Tabata · AMRAP) + the core cap, four days a week · PULL / SQUAT / PRESS the three full-body lift days · OPEN UP glutes + stretches · THE LONG WAY easy conditioning</div>`;

  el.querySelectorAll('.wp-chip[data-action]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const [kind, id] = chip.dataset.action.split(':');
      if (kind === 'session') {
        // rhRestorable salvages a stale save (program changed underneath it)
        // instead of resuming into the wrong queue
        const restorable = rhRestorable();
        if (restorable && restorable.saved.sessionId === id) {
          // unfinished = continue where it paused
          openRehabPlayer(restorable.session, restorable.saved);
          return;
        }
        // a fresh start goes through the preview like every other start
        // (round-3 QA): the morning back check and its dose always apply —
        // a chip must never be a way around a red or amber morning
        const fresh = getGuidedSession(id);
        if (fresh) openSessionPreview(fresh, null, chip);
      } else {
        const marks2 = get(WEEK_MARKS_KEY) || {};
        const k = chip.dataset.date;
        const arr = marks2[k] || [];
        marks2[k] = arr.includes(id)
          ? arr.filter((x) => x !== id)
          : [...arr, id];
        set(WEEK_MARKS_KEY, marks2);
        renderWeekPlan();
      }
    });
  });
}

// ── Sunday check-in: waist + weight, the fat-loss feedback loop ──────────────
// Measurement only, no food tracking. The status line runs TRAINING.md's rule:
// two weeks with no downward trend → add steps first, then trim ~150 kcal.
const CHECKINS_KEY = 'kilos-checkins';
// The check-in history feeds the kcal estimates — AS OF each session's date
// (2026-08-12, his call): logging a new weight changes the next workouts,
// never the previous ones. 80kg until the first check-in exists.
const bodyKgAt = (dateISO) => bodyKgAsOf(get(CHECKINS_KEY) || [], dateISO);
let ciEditing = false;
let ciExpanded = false; // off-Sunday the card rests as one line (f16)

function renderCheckin() {
  const el = document.getElementById('checkin-card');
  if (!el) return;
  const list = get(CHECKINS_KEY) || [];
  const { state, latest, ref, waistUp, weightDown, waistDown } =
    checkinStatus(list);
  // BUILDING (2026-10-10, coach QA): a rising waist (≥1 cm) is the alarm, and
  // so is LOSING weight — a build that loses weight isn't building.
  const alarm = !!ref && (!!waistUp || (!!weightDown && !waistDown));
  const alarmKey = waistUp ? 'waistUp' : 'losing';
  const todayK = dateKey(new Date());
  const isSunday = new Date().getDay() === 0;
  const due = isSunday && latest?.date !== todayK;

  // Off-Sunday with a healthy trend: one quiet line, not a block (f16).
  if (!ciEditing && !ciExpanded && !due && !alarm && latest) {
    el.innerHTML = `
      <button class="ci-row" id="ci-expand">
        <span class="ci-row-vals">${latest.weightKg.toFixed(1)} kg · ${latest.waistCm.toFixed(1)} cm</span>
        <span class="ci-row-state">${state === 'trending' ? '▾ TRENDING' : 'LOGGED'} · SUNDAYS</span>
        <span class="cc-arrow">→</span>
      </button>`;
    document.getElementById('ci-expand').addEventListener('click', () => {
      ciExpanded = true;
      renderCheckin();
    });
    return;
  }

  if (ciEditing) {
    el.innerHTML = `
      <div class="ci-card">
        <div class="ci-edit-row">
          <label class="ci-field"><span class="ci-label">WEIGHT · ${isLbs() ? 'LBS' : 'KG'}</span>
            <input class="ci-input" id="ci-weight" type="number" inputmode="decimal" step="0.1" min="${isLbs() ? 66 : 30}" max="${isLbs() ? 550 : 250}" value="${latest?.weightKg != null ? +(isLbs() ? latest.weightKg * 2.20462 : latest.weightKg).toFixed(1) : ''}" placeholder="0.0"></label>
          <label class="ci-field"><span class="ci-label">WAIST · CM</span>
            <input class="ci-input" id="ci-waist" type="number" inputmode="decimal" step="0.1" min="40" max="200" value="${latest?.waistCm ?? ''}" placeholder="0.0"></label>
        </div>
        <div class="ci-actions">
          <button class="ci-btn ci-save" id="ci-save">SAVE</button>
          <button class="ci-btn" id="ci-cancel">CANCEL</button>
        </div>
      </div>`;
    document.getElementById('ci-save').addEventListener('click', () => {
      // entered in the profile unit; STORED in kg — the kcal math needs a
      // real kilogram, so this is a true conversion, not a relabel
      const raw = Number.parseFloat(document.getElementById('ci-weight').value);
      const w = isLbs() ? raw / 2.20462 : raw;
      const c = Number.parseFloat(document.getElementById('ci-waist').value);
      if (!(w >= 30 && w <= 250) || !(c >= 40 && c <= 200)) return;
      set(
        CHECKINS_KEY,
        addCheckin(list, {
          date: todayK,
          weightKg: +w.toFixed(2),
          waistCm: c,
        }),
      );
      ciEditing = false;
      ciExpanded = false;
      renderCheckin();
      pushData();
    });
    document.getElementById('ci-cancel').addEventListener('click', () => {
      ciEditing = false;
      renderCheckin();
    });
    return;
  }

  const delta = (a, b, unit) => {
    if (a == null || b == null) return '';
    const d = +(a - b).toFixed(1);
    if (Math.abs(d) < 0.05)
      return `<span class="ci-delta">— flat / 2 wks</span>`;
    return `<span class="ci-delta">${d < 0 ? '▾' : '▴'} ${Math.abs(d)} ${unit} / 2 wks</span>`;
  };
  const STATUS = {
    first: 'Two numbers, once a week — the trend does the coaching.',
    building: 'Logged. Two weeks of entries builds your first trend.',
    // building, not cutting (2026-10-10): steady or slowly up is the goal
    trending: 'Waist trending down while you build — keep the kitchen as is.',
    stalled:
      'Steady or gaining slowly while the waist holds — that’s the build working.',
    waistUp:
      'Waist up over 1 cm in two weeks → add 1–2k steps a day. Still rising next Sunday → trim ~150 kcal.',
    losing:
      'Losing weight while you build → add about 200 kcal a day (a snack with protein). Muscle needs the surplus.',
  };
  el.innerHTML = `
    <div class="ci-card">
      <div class="ci-nums">
        <div class="ci-num-cell"><span class="ci-label">WEIGHT</span>
          <span class="ci-num">${latest ? (isLbs() ? latest.weightKg * 2.20462 : latest.weightKg).toFixed(1) : '—'}<small> ${isLbs() ? 'lbs' : 'kg'}</small></span>
          ${
            latest && ref
              ? isLbs()
                ? delta(
                    latest.weightKg * 2.20462,
                    ref.weightKg * 2.20462,
                    'lbs',
                  )
                : delta(latest.weightKg, ref.weightKg, 'kg')
              : ''
          }</div>
        <div class="ci-num-cell"><span class="ci-label">WAIST</span>
          <span class="ci-num">${latest ? latest.waistCm.toFixed(1) : '—'}<small> cm</small></span>
          ${latest && ref ? delta(latest.waistCm, ref.waistCm, 'cm') : ''}</div>
      </div>
      <div class="ci-status${alarm ? ' stalled' : ''}">${due ? 'Due today · ' : ''}${STATUS[alarm ? alarmKey : state]}</div>
      <button class="ci-btn ci-log${due ? ' due' : ''}" id="ci-log">${latest?.date === todayK ? 'EDIT TODAY' : 'LOG CHECK-IN'}</button>
    </div>`;
  document.getElementById('ci-log').addEventListener('click', () => {
    ciEditing = true;
    renderCheckin();
  });
}

// ── Session preview — what's inside, before you press go ────────────────────
// FULL / SHORT lives here rather than on a card, because the preview is the
// one screen that can show what the choice actually costs: pick SHORT and the
// list below REDRAWS to the session you'll really do. A button that silently
// started something other than what was on screen would be the one thing this
// screen exists to prevent.
let _spSession = null; // the dosed session — what Start will run
let _spFull = null; // the day as programmed
let _spAfter = null;
let _spVariant = null;
let _spOrigin = null;
let _spHeader = 'TODAY';
let _spShort = false;
let _spLead = false; // today's card — the only preview that asks about the back
let _spComeback = null;
function openSessionPreview(
  session,
  after = null,
  originEl = null,
  // A calendar cell carries ITS day's variant (2026-08-15, his report:
  // clicking different rehab days always showed one identical workout —
  // every cell resolved to today's). null = today's rotation, as before.
  variantOverride = null,
  headerLabel = 'TODAY',
  // Only TODAY'S card applies the gap's advice; everywhere else the preview
  // shows the program as written and merely SAYS what it advises. Browsing
  // Friday's session, or a week-8 cell in the calendar, must never redraw
  // itself into a twelve-minute day — that reads as the program shrinking,
  // not as the app helping.
  lead = false,
) {
  _spFull = session;
  _spAfter = after;
  _spOrigin = originEl;
  _spHeader = headerLabel;
  _spVariant = variantOverride ?? rehabVariantIdx(session.id);
  // THE GAP DECIDES WHAT TO LEAD WITH (2026-09-23). Normally the full day:
  // a short day is a decision made today, never a setting that persists into
  // a day he feels fine. But after three days off the app should not make
  // him work out what to do — it leads with SHORT and says why, one tap from
  // the full day if he disagrees.
  _spComeback = comebackNow();
  _spLead = lead;
  // a deload week leads every session with the short day
  _spShort = lead && (_spComeback.dose === 'short' || deloadActive());
  spRender(originEl);
}

// Today's back level shapes the day: amber serves the lighter version, tired
// the impact-free one, red nothing but the Daily Reset. EVERY start asks
// (2026-10-10, physio QA — "only today's card" was a way around it): Start
// always runs now, so the morning's answer always applies.
const isBenchmarkSession = (s) => !!s && String(s.id).startsWith('bm-');
const isTrainingSession = (s) =>
  !!s &&
  (isProgramSession(s) ||
    isBenchmarkSession(s) ||
    // Night Back too (2026-12-02, review): a stiff morning drops its folds
    // and a red one serves the Daily Reset, exactly as the rehab days did
    ['daily', 'sunday', 'wod', 'night'].includes(s.id));
// a test measures the morning as much as the athlete — it runs on Good only
const spTestWaits = () =>
  isBenchmarkSession(_spFull) && spBack() !== 'green' && spBack() !== 'red';
const spBack = () => (isTrainingSession(_spFull) ? backLevel() : null);
// The Bonus WOD is scored and raced — it waits for a Good morning. Amber or
// tired, its card runs the Easy Back instead (round-3 physio QA; the WOD
// left Sunday's plan on 2026-11-10 but stays in the library, opt-in).
const spWodWaits = () =>
  _spFull?.id === 'wod' && ['amber', 'tired', null].includes(spBack());
function spRender(animateFrom = null) {
  const back = spBack();
  // the WOD-waits Sunday is the PHASED rest day (round-6 app QA: the raw one
  // served the phase-1 primer in week 5 and never matched its restore)
  const full = spWodWaits()
    ? getGuidedSession('sunday')
    : back === 'red'
      ? // a red morning previews what Start will run: the Daily Reset
        getRehabSession('reset')
      : _spFull;
  const base = _spShort ? applyShort(full) : full;
  const doseOf = (s) =>
    back === 'amber'
      ? applyAmber(s)
      : back === 'tired'
        ? applyTired(base)
        : back == null && isTrainingSession(_spFull)
          ? applyUnchecked(base)
          : base;
  const dosedSession =
    isBenchmarkSession(full) || back === 'red'
      ? full // a test never doses — it waits; the reset is the dose
      : doseOf(full);
  // the morning rule: up less than an hour → the held folds sit out
  const session =
    isTrainingSession(_spFull) && todayBackCheck()?.early
      ? { ...applyNoFolds(dosedSession), noFolds: true }
      : dosedSession;
  _spSession = session;
  const originEl = animateFrom;
  const headerLabel = _spHeader;
  const after = _spAfter;
  const spVariant = _spVariant;
  document.getElementById('sp-header-title').textContent = headerLabel;
  const spLabel = CAL_PINNED.has(session.id)
    ? null
    : variantLabel(session, spVariant);
  document.getElementById('sp-title').textContent = session.name.toUpperCase();
  document.getElementById('sp-meta').textContent =
    `~${estimateSessionMins(session, spVariant)} MIN · ${sessionBlocks(session, spVariant).length} BLOCKS${spLabel ? ` · DAY ${spLabel}` : ''}`;
  // The blurb reads as a sentence, not shouted into the stat line — uppercase
  // micro-mono across a laptop was the single hardest-to-read thing on screen.
  const spBlurb = document.getElementById('sp-blurb');
  spBlurb.textContent = session.blurb || session.freq || '';
  spBlurb.style.display = spBlurb.textContent ? '' : 'none';
  const rows = sessionOverview(session, getSwaps(), spVariant);
  const prettyDetail = (d) =>
    d
      // one set is the norm on the holds — the count is noise, drop it
      .replace(/^1 × /, '')
      // spell out SETS × REPS only when both sides are bare numbers;
      // "12 tempo/side" already carries its own words
      .replace(/^(\d+) × (\d+)$/, '$1 SETS × $2 REPS')
      .replace(/\/side/gi, ' / SIDE')
      .toUpperCase();
  // A bare number is a prescription — mark it as one ("×10", "45 SEC") so the
  // right-hand column scans as reps, not as stray digits.
  const fmtVal = (d) => {
    const s = String(d || '').trim();
    let m = s.match(/^(\d+)s\s*\/\s*side$/i);
    if (m) return `${m[1]} SEC / SIDE`;
    m = s.match(/^(\d+)\s*\/\s*side$/i);
    if (m) return `×${m[1]} / SIDE`;
    m = s.match(/^(\d+)s(?:\s*·\s*(.+))?$/i);
    if (m) return `${m[1]} SEC${m[2] ? ` · ${m[2].toUpperCase()}` : ''}`;
    m = s.match(/^(\d+)(?:\s*·\s*(.+))?$/);
    if (m) return `×${m[1]}${m[2] ? ` · ${m[2].toUpperCase()}` : ''}`;
    return prettyDetail(s);
  };
  const line = (nm, val) => `
        <div class="sp-row-line">
          <span class="sp-row-name">${nm}</span><span class="sp-leader"></span><span class="sp-row-val">${val}</span>
        </div>`;
  document.getElementById('sp-list').innerHTML = rows
    .map((r) => {
      // Any block with members leads with its format as the kicker and lists
      // the movements — the anchor included, so the main lift is finally NAMED
      // here instead of hiding behind "The Anchor".
      if (r.members?.length) {
        // per-side members appear once, marked PER SIDE
        const seen = new Map();
        for (const m of r.members) {
          const key = `${m.name}|${m.detail}`;
          if (seen.has(key)) seen.get(key).perSide = true;
          else seen.set(key, { ...m });
        }
        const collapsed = [...seen.values()].map((m) => ({
          ...m,
          detail: `${m.detail || ''}${m.perSide ? ' · PER SIDE' : ''}`,
        }));
        const lines = collapsed
          .map((m) => line(m.name, fmtVal(m.detail)))
          .join('');
        // a lone circuit member repeats its own name in the row below the
        // kicker, and "SUPERSET" of one exercise is nonsense — its format
        // line ("2 rounds · 60s") is the whole story
        // A scored finisher shows the number to beat right on the card —
        // "beat last Sunday" is only a promise if last Sunday is visible.
        const lastFin = r.piece ? lastFinisherScore(r.title) : null;
        const kicker = r.piece
          ? `${(r.title || '').toUpperCase()} — ${(r.detail || '').toUpperCase()}${lastFin ? ` · LAST ${lastFin.label.toUpperCase()}` : ''}`
          : collapsed.length > 1
            ? `SUPERSET · ${r.rounds} ROUNDS`
            : (r.detail || '').toUpperCase();
        return `
    <div class="sp-row">
      <div class="sp-row-kicker">${kicker}</div>${lines}
    </div>`;
      }
      // the rehab day opens with the openers (reps and holds, not only holds)
      // — name the section so the structure the blurb promises is visible
      const holdsKicker =
        (session.id === 'daily' || session.id === 'sunday') && r === rows[0]
          ? '<div class="sp-row-kicker">OPEN UP, THEN BRACE</div>'
          : '';
      return `
    <div class="sp-row">${holdsKicker}${line(r.title, fmtVal(r.detail))}
    </div>`;
    })
    .join('');
  const afterEl = document.getElementById('sp-after');
  afterEl.textContent = after ? `THEN — ${after.toUpperCase()}` : '';
  afterEl.style.display = after ? '' : 'none';
  spRenderDose(spVariant);
  spRenderBack();
  // Hero expansion when launched from the action line (else a flat slide).
  heroExpandPage(document.getElementById('session-preview'), originEl);
  fitLineFont(document.querySelector('.sp-title'), isLaptop() ? 92 : 62, 28);
}
// THE SHORT DAY SWITCH. Hidden unless a short version is meaningfully
// shorter than the day itself — on the 10-minute Daily Reset or the power
// primer there is nothing to halve, and an option that changes nothing is
// just another thing to read at 5am.
function spRenderDose(spVariant) {
  const box = document.getElementById('sp-dose');
  if (!box) return;
  const full = estimateSessionMins(_spFull, spVariant);
  const short = estimateSessionMins(applyShort(_spFull), spVariant);
  const worth = full - short >= 5;
  // an amber or red back decides the dose itself — no switch to second-guess
  box.hidden = !worth || ['amber', 'red'].includes(spBack());
  if (!worth) {
    if (_spShort) {
      _spShort = false;
      spRender();
    }
    return;
  }
  document.getElementById('sp-dose-full-min').textContent = `~${full}`;
  document.getElementById('sp-dose-short-min').textContent = `~${short}`;
  for (const [id, on] of [
    ['sp-dose-full', !_spShort],
    ['sp-dose-short', _spShort],
  ]) {
    const b = document.getElementById(id);
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('on', on);
  }
  // The promise, in his words: it still counts. A short day logs as the day
  // it is — same session, same tick on the calendar, streak intact. After a
  // gap the note explains the RECOMMENDATION instead — the number of days is
  // the reason, and saying it out loud is the whole feature.
  const gap = _spComeback;
  document.getElementById('sp-dose-note').textContent =
    gap && gap.level !== 'none'
      ? `${gap.headline}. ${gap.note}`
      : _spShort
        ? 'Bad night? Half the work, same movements. It still counts as today.'
        : '';
}

// The back check's own row: what it says, and what today becomes.
// Two levels of urgency (round-3 physio QA): the possible cauda equina signs
// are an emergency TODAY, not "promptly"; the rest is a clinician this week.
// And one rule for a leg: movement that sends symptoms further down the leg
// stops; movement that pulls them back toward the spine is fine.
const RED_FLAGS =
  'Rest today — the Daily Reset and an easy walk only. Stop anything that sends symptoms further down the leg; movement that pulls them back toward the back is fine. EMERGENCY DEPARTMENT NOW for numbness in the groin or saddle area, new bladder or bowel trouble, or leg weakness getting quickly worse. See a clinician this week for constant or night pain, fever or unexplained weight loss, or mid-back pain that isn’t clearly from movement.';
function spRenderBack() {
  const box = document.getElementById('sp-backcheck');
  if (!box) return;
  box.hidden = !isTrainingSession(_spFull);
  if (box.hidden) return;
  const c = todayBackCheck();
  for (const b of box.querySelectorAll('.sp-back-btn')) {
    const on = c?.back === b.dataset.back;
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('on', on);
  }
  const sleep = document.getElementById('sp-back-sleep');
  sleep.setAttribute('aria-pressed', String(!!c?.shortSleep));
  sleep.classList.toggle('on', !!c?.shortSleep);
  // the morning rule matters on a day with the folds or a loaded hinge
  const early = document.getElementById('sp-back-early');
  early.hidden = !hasMorningWork(_spFull);
  early.setAttribute('aria-pressed', String(!!c?.early));
  early.classList.toggle('on', !!c?.early);
  const level = backLevel(c);
  const note = document.getElementById('sp-back-note');
  note.classList.toggle('red', level === 'red');
  const carried = !c?.back && level === 'amber';
  const esc = backEscalation();
  // THE NOTE SAYS WHAT CHANGES TODAY, nothing else (round-6 app QA: the amber
  // note listed an RDL and a front squat on Tuesday's rehab day)
  const todays = sessionBlocks(_spFull, _spVariant);
  const ids = new Set(
    todays.flatMap((b) => (b.members ? b.members.map((m) => m.ex) : [b.ex])),
  );
  const hasFolds = todays.some((b) => b.fold);
  // a rotating slot's flags live on its WRAPPER — the resolved spec above
  // doesn't carry them (Saturday's suicides, Wednesday's metcon)
  const slots = _spFull?.blocks || [];
  // Friday's jumps and Saturday's suicides (2026-12-02) — the ballistic work
  // a training day has; the metcon is the conditioning that isn't ballistic
  const hasSuicides = ids.has('suicide');
  const hasPower =
    hasSuicides ||
    todays.some((b) => b.ballistic || b.members?.some((m) => m.ballistic));
  const powerName = ids.has('broad-jump')
    ? 'jumps'
    : hasSuicides
      ? 'suicides'
      : ids.has('power-pushup')
        ? 'explosive push-ups'
        : 'power lifts';
  const hasMetcon = [...slots, ...todays].some(
    (b) => b.conditioning && !b.ballistic,
  );
  // what a short night takes off THIS day: the jumps or the suicides
  const explosive = hasPower ? powerName : ids.has('sprint') ? 'sprints' : '';
  const amberChanges = [
    hasPower && `no ${powerName}`,
    ids.has('rdl') && 'the RDL becomes a glute bridge',
    ids.has('front-squat') && 'the front squat a DB split squat',
    ids.has('box-step-up') && 'the step-ups a glute bridge',
    ids.has('rfe-split-squat') && 'the rear-foot split squat a regular one',
    ids.has('db-front-rack-lunge') && 'the lunges a DB split squat',
    // the four-week loop's reverse lunge: on squat day a glute bridge (the
    // squat already became the split squat), on Friday a DB split squat
    ids.has('db-reverse-lunge') &&
      `the reverse lunges ${ids.has('front-squat') ? 'a glute bridge' : 'a DB split squat'}`,
    ids.has('back-extension') && 'back extensions become holds',
    hasFolds && 'the folds sit out',
  ].filter(Boolean);
  // what "up under an hour" changes THIS day (2026-12-02: it used to name
  // the RDL on every day without folds)
  const earlyChanges = [
    ids.has('rdl') && 'the RDL becomes a glute bridge',
    ids.has('front-squat') && 'the front squat a DB split squat',
    ids.has('back-extension') && 'back extensions become holds',
    slots.some((b) => b.morning && b.conditioning) && 'the metcon sits out',
    ids.has('lying-leg-raise') && 'the leg raises sit out',
  ].filter(Boolean);
  // what an unanswered check holds back until he taps
  const sitsOut = [
    hasPower && `the ${powerName}`,
    hasMetcon && 'the metcon',
  ].filter(Boolean);
  note.textContent = [
    level === 'red'
      ? RED_FLAGS
      : level === 'amber'
        ? `${carried ? 'Yesterday was rough, so today starts lighter — tap Good if you feel fine. ' : ''}A shorter, lighter day${amberChanges.length ? `: ${amberChanges.join(', ')}` : ''}.`
        : level === 'tired'
          ? `A short night: one round lighter, a rep further from failure, no ${explosive ? `${explosive} or ` : ''}max sets. The heavy back lifts hold their weight.`
          : level === 'green'
            ? ''
            : `One tap first${sitsOut.length ? ` — until you answer, ${sitsOut.join(' and ')} ${sitsOut.length > 1 || /s$/.test(sitsOut[0]) ? 'sit' : 'sits'} out` : ' — it sets today’s dose'}.`,
    spWodWaits()
      ? 'The Bonus WOD waits for a Good morning — today runs the Easy Back.'
      : '',
    spTestWaits()
      ? 'A test needs a Good morning — on any other it measures the morning, not you.'
      : '',
    // amber already drops the folds and the hinge — say it once
    c?.early && !early.hidden && level !== 'amber' && level !== 'red'
      ? hasFolds
        ? 'Up under an hour: the forward folds sit out today.'
        : `Up under an hour: ${earlyChanges.join(', ') || 'the morning work eases'} — or train later and untick this.`
      : '',
    esc,
    deloadActive()
      ? 'Deload week: every session leads with its short version.'
      : !esc && backWantsDeload()
        ? 'A run of stiff mornings or short nights — a lighter week would help.'
        : '',
  ]
    .filter(Boolean)
    .join(' ');
  document.getElementById('sp-back-deload').hidden =
    !!esc || !backWantsDeload();
  const start = document.querySelector('#sp-start .sp-start-text');
  if (start) {
    start.textContent =
      level === 'red' ? 'DAILY RESET' : spTestWaits() ? 'TEST WAITS' : 'START';
  }
  // a waiting test LOOKS waiting, and a tap points at the check above
  document
    .getElementById('sp-start')
    ?.classList.toggle('is-waiting', spTestWaits());
}
for (const b of document.querySelectorAll('#sp-backcheck .sp-back-btn')) {
  b.addEventListener('click', () => {
    setTodayBackCheck({ back: b.dataset.back });
    spRender();
  });
}
document.getElementById('sp-back-sleep')?.addEventListener('click', () => {
  setTodayBackCheck({ shortSleep: !todayBackCheck()?.shortSleep });
  spRender();
});
document.getElementById('sp-back-deload')?.addEventListener('click', () => {
  startDeload();
  _spShort = true;
  spRender();
});
document.getElementById('sp-back-early')?.addEventListener('click', () => {
  setTodayBackCheck({ early: !todayBackCheck()?.early });
  spRender();
});

for (const [id, short] of [
  ['sp-dose-full', false],
  ['sp-dose-short', true],
]) {
  document.getElementById(id)?.addEventListener('click', () => {
    if (_spShort === short) return;
    _spShort = short;
    spRender();
  });
}

// A death-by minute that beats him ends the PIECE, not the session: jump
// past its remaining minutes without counting them, land on what follows
// (the core cap) — clean data, honest score, medicine intact.
document.getElementById('rp-bail')?.addEventListener('click', () => {
  const step = rhStep();
  if (!step?.piece) return;
  rhStop();
  let j = rhIdx;
  while (j < rhQueue.length && rhQueue[j].piece === step.piece) j += 1;
  if (j >= rhQueue.length) {
    rhFinish();
    return;
  }
  rhIdx = j;
  // same timer resets as rhJump — without these, the landing step shows
  // (and on play, RUNS) the bailed minute's leftover clock
  const landed = rhStep();
  rhRemainMs = landed.manual ? 0 : landed.secs * 1000;
  rhLastBeepSec = null;
  rhTempoMem.key = null;
  rhStepEnteredAt = Date.now();
  rhRenderStep();
  rhAnnounceStep(landed);
  rhPersist();
});

document.getElementById('sp-back').addEventListener('click', () => {
  closePage('session-preview');
});
document.getElementById('sp-start').addEventListener('click', () => {
  if (!_spSession) return;
  // a test waits for a Good morning: Start points at the check instead
  if (spTestWaits()) {
    document
      .getElementById('sp-backcheck')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  closePage('session-preview');
  try {
    localStorage.removeItem(REHAB_STATE_KEY);
  } catch {}
  // a red back runs the Daily Reset instead of the day (physio QA)
  if (spBack() === 'red') {
    openRehabPlayer(getRehabSession('reset'));
    return;
  }
  // run the variant the preview SHOWED — starting Saturday's card must
  // never silently serve Friday's session
  openRehabPlayer(_spSession, null, _spVariant);
});

// ── Rehab page (program overview + resume) ────────────────────────────────────
// The page's first job: today's action above the fold. Resume outranks it.
function renderRehabToday() {
  const slot = document.getElementById('rh-today-slot');
  if (!slot) return;
  if (get(REHAB_STATE_KEY)) {
    slot.innerHTML = ''; // the resume card owns the top
    return;
  }
  const plan = todayPlan();
  const done = plan.filter((i) => i.done);
  const undone = plan.filter((i) => !i.done);
  const next = undone.find((i) => i.sessionId);
  // NIGHT BACK sits under today's card (2026-12-08) — every day, until
  // tonight's is done; before, it hid under the whole 12-week calendar
  const nb = nightBackStatus();
  const nightHtml =
    nb && !nb.doneTonight
      ? `
    <button class="rhs-card rh-today rh-tonight" id="rh-night-btn">
      <div class="rhs-top"><div class="rhs-name">Tonight · Night Back</div><div class="rhs-go">→</div></div>
      <div class="rhs-meta">${nb.count} OF ${NIGHT_BACK_GOAL} THIS WEEK · ~${nb.mins} MIN · ANY TIME TONIGHT</div>
    </button>`
      : '';
  const wireNight = () =>
    document.getElementById('rh-night-btn')?.addEventListener('click', () => {
      openSessionPreview(
        nb.night,
        null,
        document.getElementById('rh-night-btn'),
        null,
        'TONIGHT',
      );
    });
  if (!next) {
    slot.innerHTML =
      (undone.length
        ? ''
        : `<div class="rhs-card rh-today-done"><div class="rhs-top"><div class="rhs-name">Today — all done ✓</div></div></div>`) +
      nightHtml;
    wireNight();
    return;
  }
  const session = getGuidedSession(next.sessionId);
  const doneStr = done.length
    ? `${done.map((i) => i.label.toUpperCase()).join(' + ')} DONE · `
    : '';
  slot.innerHTML = `
    <button class="rhs-card rh-today" id="rh-today-btn">
      <div class="rhs-top"><div class="rhs-name">${next.optional ? 'Optional' : 'Today'} · ${next.label}</div><div class="rhs-go">→</div></div>
      <div class="rhs-meta">${doneStr}~${estimateSessionMins(session, rehabVariantIdx(session.id))} MIN · START NOW</div>
    </button>${nightHtml}`;
  wireNight();
  document.getElementById('rh-today-btn').addEventListener('click', () => {
    openSessionPreview(
      session,
      null,
      document.getElementById('rh-today-btn'),
      null,
      'TODAY',
      true, // today's card leads with what the gap advises
    );
  });
}
function renderRehabPage() {
  renderWeekPlan();
  renderCheckin();
  // The gate runs FIRST: a stale save is salvaged and cleared here, so
  // renderRehabToday's existence check below can trust the raw key — a page
  // that suppressed the Today card for a save it then refused to offer as
  // Resume would have no above-the-fold action at all.
  const restorable = rhRestorable();
  renderRehabToday();
  const saved = restorable?.saved;
  const savedSession = restorable?.session;
  const resumeSlot = document.getElementById('rehab-resume-slot');
  if (savedSession) {
    // the same expression rhRestorable verified the fingerprint against, so
    // the "STEP x OF y" it promises is the queue the resume will serve
    const queueLen = buildStepQueue(
      dosed(
        applyPhase(savedSession, saved.phase ?? blockNow().phase),
        saved.dose,
        saved.noFolds,
      ),
      getSwaps(),
      saved.variant ?? rehabVariantIdx(savedSession.id),
    ).length;
    resumeSlot.innerHTML = `
      <button class="rhs-card rh-resume" id="rh-resume-btn">
        <div class="rhs-top"><div class="rhs-name">Resume · ${savedSession.name}</div><div class="rhs-go">→</div></div>
        <div class="rhs-meta">PAUSED AT STEP ${Math.min((saved.idx ?? 0) + 1, queueLen)} OF ${queueLen}</div>
      </button>
      <button class="rh-discard" id="rh-discard-btn">Discard paused session</button>`;
    document.getElementById('rh-resume-btn').addEventListener('click', () => {
      // Re-validate at tap time: another render may have salvaged this save
      // while the page sat open, and resuming an already-salvaged run would
      // log its sets twice.
      const now = rhRestorable();
      if (!now) {
        renderRehabPage();
        return;
      }
      openRehabPlayer(now.session, now.saved);
    });
    document.getElementById('rh-discard-btn').addEventListener('click', () => {
      const n = saved?.liftSets?.length || 0;
      document.getElementById('discard-confirm-sub').textContent = n
        ? `${n} logged set${n === 1 ? '' : 's'} will be lost.`
        : 'Your place in the session will be lost.';
      document.getElementById('discard-confirm').classList.add('open');
    });
  } else {
    resumeSlot.innerHTML = '';
  }

  // phased() on rehab sessions too: a RAMP week reshapes the daily (no
  // finisher), and the card, the preview and the crash-restore fingerprint
  // must all see the same session or a refresh salvages the run
  document.getElementById('rehab-session-list').innerHTML = REHAB_SESSIONS.map(
    (raw) => {
      const s = phased(raw);
      const v = rehabVariantIdx(s.id);
      const vl = CAL_PINNED.has(s.id) ? null : variantLabel(s, v);
      return `
    <button class="rhs-card" data-rehab="${s.id}">
      <div class="rhs-top"><div class="rhs-name">${s.name}</div><div class="rhs-go">→</div></div>
      <div class="rhs-meta">~${estimateSessionMins(s, v)} MIN · ${s.freq.toUpperCase()} · ${sessionBlocks(s, v).length} MOVES${vl ? ` · DAY ${vl}` : ''}</div>
      <div class="rhs-blurb">${s.blurb}</div>
    </button>`;
    },
  ).join('');
  document
    .querySelectorAll('#rehab-session-list [data-rehab]')
    .forEach((card) => {
      card.addEventListener('click', () => {
        openSessionPreview(getGuidedSession(card.dataset.rehab), null, card);
      });
    });

  // ── Density 40 — the lifting program queue ──
  const cursor = get('kilos-d40-cursor') || 0;
  document.getElementById('d40-session-list').innerHTML =
    DENSITY40_SESSIONS.map((raw, i) => {
      const s2 = phased(raw);
      // this week's variant, not variant 0 — DB-anchor weeks run shorter
      const v2 = rehabVariantIdx(s2.id);
      return `
    <button class="rhs-card${i === cursor ? ' rh-resume' : ''}" data-d40="${s2.id}">
      <div class="rhs-top"><div class="rhs-name">${s2.name}</div><div class="rhs-go">${i === cursor ? 'NEXT →' : '→'}</div></div>
      <div class="rhs-meta">~${estimateSessionMins(s2, v2)} MIN · ${s2.freq.toUpperCase()}</div>
      <div class="rhs-blurb">${s2.blurb}</div>
      ${i !== cursor ? `<span class="rhs-setnext" data-setnext="${i}" role="button">SET AS NEXT</span>` : ''}
    </button>`;
    }).join('');
  document.querySelectorAll('#d40-session-list [data-d40]').forEach((card) => {
    card.addEventListener('click', () => {
      openSessionPreview(
        phased(getProgramSession(card.dataset.d40)),
        null,
        card,
      );
    });
  });
  // Queue control — every finish advances the rotation (test runs included),
  // so the athlete can point it back at the session they actually owe.
  document
    .querySelectorAll('#d40-session-list [data-setnext]')
    .forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        set('kilos-d40-cursor', Number(el.dataset.setnext));
        renderRehabPage();
        renderDayHero();
        renderTodayCard();
        renderMonthGrid();
      });
    });

  renderBlockBanner();
  renderBlockCalendar();
  renderBlockProgress();

  // ── Benchmarks — the "is it working?" layer ──
  // A benchmark is only worth running if you can see the last score, so each
  // card carries its own history. Retest cadence is on the card too, because
  // retesting sooner than that is measuring noise, not fitness (Fight Gone
  // Bad's SEM is 6% — the only published noise floor for a metcon).
  document.getElementById('benchmark-list').innerHTML = BENCHMARK_SESSIONS.map(
    (b) => {
      const runs = benchmarkRuns(b.id);
      const last = runs[0];
      const prev = runs[1];
      const trend =
        last && prev ? benchmarkTrend(b, last.score, prev.score) : '';
      return `
    <button class="rhs-card" data-benchmark="${b.id}">
      <div class="rhs-top"><div class="rhs-name">${b.name}</div><div class="rhs-go">→</div></div>
      <div class="rhs-meta">${b.freq.toUpperCase()}${last ? ` · LAST ${benchmarkScoreLabel(b, last.score)}${trend}` : ' · NOT YET TESTED'}</div>
      <div class="rhs-blurb">${b.blurb}</div>
    </button>`;
    },
  ).join('');
  document
    .querySelectorAll('#benchmark-list [data-benchmark]')
    .forEach((card) => {
      card.addEventListener('click', () => {
        // through the preview (round-4 physio QA): a max-effort test asks the
        // morning check like every other start — and waits for a Good one
        const bm = getBenchmark(card.dataset.benchmark);
        if (bm) openSessionPreview(bm, null, card, null, 'TEST');
      });
    });

  // Every movement the program can serve (all rotations), in program order —
  // not the whole REHAB_EXERCISES dict, which keeps retired moves around so
  // old paused sessions still restore.
  const libIds = [
    ...new Set(
      REHAB_SESSIONS.flatMap((s) =>
        s.blocks.flatMap((b) =>
          (b.rotate || [b])
            .filter(Boolean)
            .flatMap((r) => (r.members ? r.members.map((m) => m.ex) : [r.ex])),
        ),
      ),
    ),
  ];
  document.getElementById('rehab-ex-list').innerHTML = libIds
    .map((id) => GUIDED_EXERCISES[id])
    .filter(Boolean)
    .map(
      (ex) => `
    <div class="rh-ex">
      <div>
        <div class="rh-ex-name">${ex.name}</div>
        <div class="rh-ex-cue">${ex.why}</div>
        ${ex.scale ? `<div class="rh-ex-scale">${ex.scale}</div>` : ''}
      </div>
      <a class="rh-ex-yt" href="https://www.youtube.com/results?search_query=${encodeURIComponent(ex.yt)}"
         target="_blank" rel="noopener" aria-label="Watch ${ex.name} on YouTube">Video ↗</a>
    </div>`,
    )
    .join('');
}

document.getElementById('btn-rehab-open').addEventListener('click', () => {
  renderRehabPage();
  openPage('rehab-page');
});
document
  .getElementById('rehab-back')
  .addEventListener('click', () => closePage('rehab-page'));
document.getElementById('rp-close').addEventListener('click', closeRehabPlayer);
document.getElementById('rp-play').addEventListener('click', () => {
  const mstep = rhStep();
  if (mstep?.manual && mstep.repTempo) {
    if (rhGuide) rhStopGuide(true);
    else rhStartGuide();
    return;
  }
  if (rhRunning) {
    rhPause();
    return;
  }
  // Starting a step from its very top gets the spoken kickoff too — unless
  // arriving at this step already announced it.
  const step = rhStep();
  const fresh =
    step &&
    !step.manual &&
    rhRemainMs === step.secs * 1000 &&
    rhAnnouncedIdx !== rhIdx;
  rhPlay();
  if (fresh) rhAnnounceStep(step);
});
document.getElementById('rp-prev').addEventListener('click', () => rhJump(-1));
document.getElementById('rp-skip').addEventListener('click', () => {
  const step = rhStep();
  if (step?.manual && step.kind === 'work') {
    rhLogSetDone(); // the ✓ — same control, no extra button
    return;
  }
  // An EMOM minute normally logs itself when the interval expires. Tapping
  // forward instead (finished the reps in 25s, don't want to wait) must log
  // it too — otherwise the control quietly discards the set, and losing a
  // logged set is the one thing this app must never do.
  if (step?.emom && step.kind === 'work') {
    if (step.countsAsSet) rhCounted.add(rhIdx);
    rhLogEmomStep(step, rhWeightKg);
    rhJump(1);
    if (!rhStep()?.manual) rhPlay();
    return;
  }
  rhJump(1);
});
document.getElementById('rp-voice').addEventListener('click', () => {
  // Three states, one button: OFF → MINIMAL (3-2-1, the next movement's name,
  // the end tone) → FULL (adds the recorded form cues, halfway calls and
  // tempo words). This is the ONLY writer of the coach level — without it,
  // 'minimal' was permanent and every recorded cue was unreachable.
  const mode = !rhVoiceOn ? 'minimal' : rhCoachMinimal() ? 'full' : 'off';
  rhVoiceOn = mode !== 'off';
  set(REHAB_VOICE_KEY, rhVoiceOn);
  if (mode !== 'off') set(COACH_LEVEL_KEY, mode);
  if (!rhVoiceOn) {
    // Mute means NOW — silence every channel, not just the synthesizer.
    rhStopBuf();
    rhStopAnnounce();
    rhStopTts();
    try {
      rhClipAudio?.pause();
    } catch {}
    rhAnnounceUntil = 0;
  }
  rhRenderVoiceBtn();
});
function rhLogSetDone() {
  const step = rhStep();
  if (!step?.manual) return;
  rhStopGuide(true);
  // Stage 1 for range prescriptions: confirm what ACTUALLY happened before
  // it enters history — "5–8" is a plan, not a result.
  // …and on every SUPERSET set (2026-10-09): its load target is only honest
  // if the log holds the reps actually done — and a last-set-max week is
  // nothing BUT the reps done. Pre-filled with the target: one more tap.
  if (
    step.logWeight !== false &&
    !step.logReps &&
    (repsIsRange(step.reps) || step.build) &&
    rhPendingReps === null
  ) {
    rhPendingReps = repTargetTop(step.reps) ?? 8;
    rhRenderWeight();
    document.getElementById('rp-set-done').textContent = 'Log reps ✓';
    return;
  }
  if (step.logWeight !== false) {
    const ex = GUIDED_EXERCISES[step.exId];
    const repsDone =
      rhPendingReps !== null
        ? rhPendingReps
        : step.logReps
          ? rhWeightKg
          : Number.parseInt(step.reps, 10) || 0;
    rhLiftSets.push({
      exId: step.exId,
      name: ex?.name || step.exId,
      weight: step.logReps ? 0 : rhWeightKg,
      reps: repsDone,
      ...(step.heavy ? { heavy: true } : {}),
      ...(rhEaseLoad ? { eased: true } : {}),
    });
    rhPendingReps = null;
    saveGuidedWeight(step.exId, rhWeightKg);
    if (step.exId === 'rdl') set(REHAB_RDL_KEY, rhWeightKg);
    // PRs are part of the lifting program's scoreboard (not the rehab's).
    if (
      !step.logReps &&
      isProgramSession(rhSession) &&
      checkAndUpdatePR(ex?.name || step.exId, rhWeightKg)
    ) {
      newPRsThisSession.push({
        name: ex?.name || step.exId,
        weight: rhWeightKg,
        reps: repsDone,
      });
      showPRToast(ex?.name || step.exId, rhWeightKg, repsDone);
    }
  }
  rhCounted.add(rhIdx);
  navigator.vibrate?.(120);
  // Roll into the rest countdown without needing another tap.
  const wasLast = rhIdx + 1 >= rhQueue.length;
  rhJump(1); // announces the landing step
  if (!wasLast && !rhStep()?.manual) rhPlay();
}
document.getElementById('rp-set-done').addEventListener('click', rhLogSetDone);
document.getElementById('rp-cue')?.addEventListener('click', (e) => {
  e.currentTarget.classList.toggle('expanded');
});
for (const [id, d] of [
  ['rp-ar-minus', -1],
  ['rp-ar-plus', 1],
]) {
  document.getElementById(id)?.addEventListener('click', () => {
    if (rhAnchorReps == null) return;
    rhAnchorReps = Math.max(0, Math.min(30, rhAnchorReps + d));
    document.getElementById('rp-ar-val').textContent = rhAnchorReps;
    rhArSaved = { idx: rhIdx, reps: rhAnchorReps };
    rhPersist();
  });
}
function rhAdjust(dir) {
  if (rhPendingReps !== null) {
    rhPendingReps = Math.max(0, rhPendingReps + dir);
    rhRenderWeight();
    return;
  }
  const inc = rhStep()?.logReps ? 1 : 2.5;
  rhWeightKg = Math.max(rhStep()?.logReps ? 1 : 0, rhWeightKg + dir * inc);
  rhRenderWeight();
}
// Tap = one step; hold = repeat (sweaty-thumb travel to a far weight).
function rhHoldRepeat(el, dir) {
  let holdTimer = null;
  let repeater = null;
  let held = false;
  el.addEventListener('pointerdown', () => {
    held = false;
    holdTimer = setTimeout(() => {
      held = true;
      repeater = setInterval(() => rhAdjust(dir), 110);
    }, 420);
  });
  const stop = () => {
    clearTimeout(holdTimer);
    clearInterval(repeater);
  };
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointerleave', stop);
  el.addEventListener('pointercancel', stop);
  el.addEventListener('click', () => {
    if (held) {
      held = false;
      return; // the hold already moved the value
    }
    rhAdjust(dir);
  });
}
rhHoldRepeat(document.getElementById('rp-w-minus'), -1);
rhHoldRepeat(document.getElementById('rp-w-plus'), 1);

document
  .getElementById('btn-startover-resume')
  .addEventListener('click', () => {
    document.getElementById('startover-confirm').classList.remove('open');
    pendingBegin = null;
    resumeActiveSession();
  });
document.getElementById('btn-startover-new').addEventListener('click', () => {
  document.getElementById('startover-confirm').classList.remove('open');
  activeWorkout = null;
  const doomed = get(REHAB_STATE_KEY);
  rhWriteEnvelope(null, { force: true, runId: doomed?.runId });
  pushData();
  try {
    localStorage.removeItem(ACTIVE_STATE_KEY);
    localStorage.removeItem(REHAB_STATE_KEY);
  } catch {}
  if (pendingBegin) {
    const go = pendingBegin;
    pendingBegin = null;
    go();
  }
});
document.getElementById('btn-discard-yes').addEventListener('click', () => {
  // an explicit discard speaks for the run no matter which device parked
  // it — tombstone by its identity and flush immediately (the 5s debounce
  // dies with a killed PWA; other devices must be told NOW)
  const doomed = get(REHAB_STATE_KEY);
  try {
    localStorage.removeItem(REHAB_STATE_KEY);
  } catch {}
  rhWriteEnvelope(null, { force: true, runId: doomed?.runId });
  pushData();
  document.getElementById('discard-confirm').classList.remove('open');
  renderRehabPage();
});
document.getElementById('btn-discard-no').addEventListener('click', () => {
  document.getElementById('discard-confirm').classList.remove('open');
});

// Crash / refresh recovery: a session that was live in the last 30 minutes
// reopens exactly where it was (paused). Older ones wait on the Rehab page
// as a Resume card. Goes through the rhRestorable gate: a save whose queue no
// longer matches the program (or whose session no longer exists) is salvaged
// into history instead of silently ignored — this path is exactly where the
// 2026-08-10 rebuild would otherwise have discarded a paused run's sets.
(() => {
  // Cross-device handoff runs FIRST: an envelope pulled during a previous
  // visit may hold another device's newer run — or its tombstone, which
  // must retire a stale local pause BEFORE the restore below would reopen
  // a workout that already ended elsewhere.
  rhAdoptCloudSession();
  const restorable = rhRestorable();
  if (!restorable) return;
  if (Date.now() - (restorable.saved.savedAt || 0) < 30 * 60 * 1000) {
    openRehabPlayer(restorable.session, restorable.saved);
  }
})();

// ── Pull to refresh (2026-08-15, his ask) ──────────────────────────────────
(() => {
  const ptr = document.getElementById('ptr');
  const ptrLabel = document.getElementById('ptr-label');
  if (!ptr) return;
  const THRESH = 72;
  let startY = null;
  let dist = 0;
  let pulling = false;
  let refreshing = false;
  // The pull is over: sync if it went far enough, otherwise tuck the pill
  // away. Shared by the finger (touchend) and the trackpad (wheel goes idle).
  const release = () => {
    ptr.classList.remove('drag');
    if (dist >= THRESH && !refreshing) {
      refreshing = true;
      ptr.style.transform = `translate(-50%, ${THRESH}px)`;
      if (!currentUser) {
        // honest when signed out: nothing to pull, say so briefly
        ptrLabel.textContent = 'THIS DEVICE ONLY';
        setTimeout(() => {
          ptr.classList.remove('on');
          ptr.style.transform = '';
          refreshing = false;
        }, 900);
        return;
      }
      ptrLabel.textContent = 'SYNCING…';
      rhLastFgPull = Date.now(); // an explicit pull resets the throttle
      Promise.resolve(refreshFromCloud()).finally(() => {
        ptrLabel.textContent = 'SYNCED ✓';
        setTimeout(() => {
          ptr.classList.remove('on');
          ptr.style.transform = '';
          refreshing = false;
        }, 700);
      });
    } else {
      ptr.classList.remove('on');
      ptr.style.transform = '';
    }
  };
  const show = () => {
    ptr.classList.add('on', 'drag');
    ptr.style.transform = `translate(-50%, ${dist}px)`;
    ptrLabel.textContent = dist >= THRESH ? 'RELEASE TO SYNC' : 'PULL TO SYNC';
  };
  for (const sc of document.querySelectorAll('.screen')) {
    const onMove = (e) => {
      if (startY == null || refreshing) return;
      const dy = e.touches[0].clientY - startY;
      if (!pulling && (dy <= 8 || sc.scrollTop > 0)) return;
      pulling = true;
      dist = Math.max(0, Math.min(110, dy * 0.45));
      e.preventDefault();
      show();
    };
    const end = () => {
      sc.removeEventListener('touchmove', onMove);
      if (startY == null) return;
      startY = null;
      if (!pulling) return;
      pulling = false;
      release();
    };
    sc.addEventListener(
      'touchstart',
      (e) => {
        if (refreshing || sc.scrollTop > 0) return;
        startY = e.touches[0].clientY;
        dist = 0;
        pulling = false;
        sc.addEventListener('touchmove', onMove, { passive: false });
      },
      { passive: true },
    );
    sc.addEventListener('touchend', end, { passive: true });
    sc.addEventListener('touchcancel', end, { passive: true });

    // THE DESKTOP PULL (2026-09-27, his ask): a trackpad or wheel scrolled UP
    // past the top draws the same pill; when the wheel goes quiet, that's the
    // release. Only a gesture that BEGAN at the top counts — a long scroll up
    // that coasts into the top on momentum must never fire a sync.
    let wheelIdle = null;
    let lastWheelAt = 0;
    let gestureAtTop = false;
    sc.addEventListener(
      'wheel',
      (e) => {
        if (refreshing || e.ctrlKey) return; // ctrl+wheel = pinch zoom
        const now = Date.now();
        if (now - lastWheelAt > 250) gestureAtTop = sc.scrollTop <= 0;
        lastWheelAt = now;
        if (!gestureAtTop || sc.scrollTop > 0) return;
        if (e.deltaY >= 0 && dist === 0) return; // scrolling down: not a pull
        const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        dist = Math.max(0, Math.min(110, dist - px * 0.35));
        if (dist === 0) {
          ptr.classList.remove('on', 'drag');
          ptr.style.transform = '';
          return;
        }
        show();
        clearTimeout(wheelIdle);
        wheelIdle = setTimeout(() => {
          release();
          dist = 0;
        }, 220);
      },
      { passive: true },
    );
  }
})();

let rhLastFgPull = 0;
// The one refresh path: pull, adopt, repaint. Shared by the foreground
// pull, the laptop's window-focus listener, and pull-to-refresh — three
// triggers, one truth.
function refreshFromCloud() {
  return pullAndMerge()
    .then(() => {
      // another device may have paused (or finished) a run since we last
      // looked — adopt before painting the resume surfaces
      if (rhAdoptCloudSession()) renderRehabPage();
      renderDayHero();
      renderTodayCard();
      renderMonthGrid();
      renderHistory();
      renderDataNotice();
    })
    .catch(() => {});
}
// The laptop case (2026-08-15, his report: "I have to close and open the
// app"): moving phone → laptop keeps the browser window VISIBLE the whole
// time, so visibilitychange never fires — but window focus does.
window.addEventListener('focus', () => {
  // 5s, not a minute (2026-09-27): coming back to the laptop from the phone
  // should always show the phone's latest — this only damps focus storms
  if (currentUser && Date.now() - rhLastFgPull > 5000) {
    rhLastFgPull = Date.now();
    refreshFromCloud();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (rhSession) {
      rhPersist();
      // the handoff moment: he just left this device — flush the envelope
      // immediately (fire-and-forget) so the other device sees it on wake
      if (currentUser) {
        if (rhActiveSyncTimer) clearTimeout(rhActiveSyncTimer);
        rhActiveSyncTimer = null;
        pushData();
      }
    }
  } else {
    // iOS parks the AudioContext in the background — as 'interrupted', not
    // 'suspended', for a backgrounded PWA — so wake anything short of
    // 'running' on EVERY return. Retry after a beat, and if WebKit insists on
    // a gesture, the next tap anywhere resumes it.
    const wake = () => {
      if (audioCtx && audioCtx.state !== 'running') {
        try {
          audioCtx.resume();
        } catch {}
      }
    };
    wake();
    setTimeout(wake, 400);
    document.addEventListener('touchstart', wake, {
      once: true,
      passive: true,
    });
    // Fresh eyes on foreground: pull another device's sessions in the
    // background — never blocks, at most once a minute.
    if (currentUser && Date.now() - rhLastFgPull > 60000) {
      rhLastFgPull = Date.now();
      refreshFromCloud();
    }
    if (rhSession && rhRunning) {
      rhAcquireWakeLock();
      rhTick(); // catch up instantly after a backgrounded stretch
    }
  }
});

// ── Legal pages (Privacy / Terms) — opened from the profile sheet ─────────────
function openLegal(id) {
  openPage(id);
}
document
  .getElementById('btn-open-privacy')
  ?.addEventListener('click', () => openLegal('privacy-page'));
document
  .getElementById('btn-open-terms')
  ?.addEventListener('click', () => openLegal('terms-page'));
document
  .getElementById('privacy-back')
  ?.addEventListener('click', () => closePage('privacy-page'));
document
  .getElementById('terms-back')
  ?.addEventListener('click', () => closePage('terms-page'));

// ─── REST-DAY CARD ────────────────────────────────────────────────────────────
// Shows on home screen when no workout has been logged today.
// Surfaces: most-recovered muscle (best next session suggestion) + weekly volume.
// What does the program want TODAY? Shared derivation (same rules as the
// Program week view) so Home and Program can't disagree.
function todayPlan() {
  const hist = get('workoutHistory') || [];
  const cursor = get('kilos-d40-cursor') || 0;
  const todayK = dateKey(new Date());
  const entries = hist.filter((h) => dateKey(new Date(h.date)) === todayK);
  const marks = get(WEEK_MARKS_KEY)?.[todayK] || [];
  return WEEK_PLAN[new Date().getDay()].map((item) => {
    if (item.type === 'rehab') {
      const rid = item.session || 'daily';
      return {
        type: 'rehab',
        label: rid === 'daily' ? 'Rehab' : getRehabSession(rid)?.name || rid,
        // 'hinge' = legacy entries from the old split session
        done: entries.some(
          (h) =>
            h.rehabId === rid || (rid === 'daily' && h.rehabId === 'hinge'),
        ),
        sessionId: rid,
        optional: OPTIONAL_SESSIONS.has(rid),
      };
    }
    if (item.type === 'lift') {
      const pinned = item.session ? getProgramSession(item.session) : null;
      const doneEntry = pinned
        ? entries.find((h) => h.programId === item.session)
        : entries.find((h) => h.programId);
      const s2 = doneEntry
        ? getProgramSession(doneEntry.programId)
        : pinned || DENSITY40_SESSIONS[cursor % DENSITY40_SESSIONS.length];
      return {
        type: 'lift',
        label: s2 ? s2.name : 'Lift',
        done: !!doneEntry,
        sessionId: s2?.id,
      };
    }
    return {
      type: item.type,
      label: item.type,
      done: marks.includes(item.type),
      sessionId: null,
    };
  });
}

// Scale a one-line element's font so the text fills its box (poster move).
// The laptop layout breakpoint, in one place — the poster type steps up here
// and the CSS grid does too, so the two must agree. Keep in sync with the
// `@media (min-width: 1000px)` block at the end of style.css.
function isLaptop() {
  return window.matchMedia('(min-width: 1000px)').matches;
}

function fitLineFont(el, maxPx, minPx) {
  if (!el) return;
  el.style.whiteSpace = 'nowrap';
  // Fit the TEXT to the content box — clientWidth includes padding, so a
  // padded line (e.g. .tl-text reserving arrow room) would otherwise fill
  // into it. A Range measures the rendered text without the padding.
  const cs = getComputedStyle(el);
  const boxW =
    el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const range = document.createRange();
  range.selectNodeContents(el);
  let size = maxPx;
  el.style.fontSize = `${size}px`;
  while (size > minPx && range.getBoundingClientRect().width > boxW) {
    size -= 2;
    el.style.fontSize = `${size}px`;
  }
}

// Night Back's weekly aim: five nights since 2026-12-08 (four before) — the
// stretching research's ≥5 days a week. More are free.
const NIGHT_BACK_GOAL = 5;

// This week's Night Back nights (Mon-start), whether tonight's is done, and
// its length — one reading for Home's card and the program page's (2026-12-08:
// it only showed on Home after the day's training, and the program page kept
// it under the 12-week calendar, so on a training day he couldn't find it).
function nightBackStatus() {
  const night = getGuidedSession('night');
  if (!night) return null;
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const nights = new Set(
    (get('workoutHistory') || [])
      .filter((h) => h.rehabId === 'night' && new Date(h.date) >= monday)
      .map((h) => dateKey(new Date(h.date))),
  );
  return {
    night,
    count: Math.min(nights.size, NIGHT_BACK_GOAL),
    doneTonight: nights.has(dateKey(new Date())),
    mins: estimateSessionMins(night, rehabVariantIdx(night.id)),
  };
}

function renderTodayCard() {
  const card = document.getElementById('today-card');
  if (!card) return;
  const history = get('workoutHistory') || [];
  const live = activeSessionInfo();
  if (live) {
    card.style.display = '';
    card.innerHTML = `
      <span class="tl-text">RESUME ${live.name.toUpperCase().slice(0, 22)}</span>
      <span class="tl-sub">${live.kind === 'classic' ? 'IN PROGRESS' : 'PAUSED'} · PICK UP WHERE YOU LEFT OFF</span>
      <span class="tl-arrow">→</span>`;
    card.onclick = resumeActiveSession;
    fitLineFont(card.querySelector('.tl-text'), isLaptop() ? 104 : 82, 32);
    return;
  }
  if (!history.length) {
    card.style.display = '';
    card.innerHTML = `
      <span class="tl-text">FIRST SESSION</span>
      <span class="tl-sub">REHAB WARM-UP + GUIDED LIFTING · DEMOS, TIMERS, VOICE</span>
      <span class="tl-arrow">→</span>`;
    card.onclick = () => {
      renderRehabPage();
      openPage('rehab-page');
    };
    fitLineFont(card.querySelector('.tl-text'), isLaptop() ? 104 : 82, 32);
    return;
  }
  const plan = todayPlan();
  const undone = plan.filter((i) => !i.done);
  // OPTIONAL NEVER HEADLINES (2026-11-10): Thursday is a walk, with the easy
  // back session there if he wants it — the card says WALK and offers the
  // session underneath, it doesn't serve it as the day's ask
  const due = undone.filter((i) => !i.optional);
  if (!due.length) {
    // NIGHT BACK (2026-12-02): once the day's training is done — or on
    // Sunday, after the walk — Home offers the back routine with the week's
    // count, so a run of skipped nights shows instead of quietly fading out
    // (the way Saturdays did in November). Done tonight → the card goes.
    const nb = nightBackStatus();
    if (!nb || nb.doneTonight) {
      card.style.display = 'none'; // everything done — recovery card can speak
      return;
    }
    const { night } = nb;
    card.style.display = '';
    card.innerHTML = `
      <span class="tl-text">NIGHT BACK</span>
      <span class="tl-sub">${nb.count} OF ${NIGHT_BACK_GOAL} THIS WEEK · ~${nb.mins} MIN · ANY TIME TONIGHT</span>
      <span class="tl-arrow">→</span>`;
    fitLineFont(card.querySelector('.tl-text'), isLaptop() ? 104 : 82, 32);
    // no comeback advice on the night routine — it is never the day's ask
    card.onclick = () => openSessionPreview(night, null, card, null, 'TONIGHT');
    return;
  }
  const first =
    due.find((i) => i.sessionId) || undone.find((i) => i.sessionId) || due[0];
  const session = first.sessionId ? getGuidedSession(first.sessionId) : null;
  const variant = session ? rehabVariantIdx(session.id) : 0;
  const mins = session
    ? ` · ~${estimateSessionMins(session, variant)} MIN`
    : '';
  card.style.display = '';
  // One compact line: the session's movements by name, then the time.
  let moveLine = '';
  if (session) {
    const ids = [];
    for (const bl of session.blocks ? sessionBlocks(session, variant) : []) {
      for (const ex of bl.members ? bl.members.map((m) => m.ex) : [bl.ex]) {
        if (ex && !ids.includes(ex)) ids.push(ex);
      }
    }
    const names = ids.map((id) =>
      prShortName(GUIDED_EXERCISES[id]?.name || id),
    );
    const out = [];
    let len = 0;
    for (const n of names) {
      if (len + n.length + 3 > 34) break;
      out.push(n.toUpperCase());
      len += n.length + 3;
    }
    const extra = names.length - out.length;
    moveLine = out.join(' · ') + (extra > 0 ? ` +${extra}` : '');
    if (first.optional) {
      moveLine = `OPTIONAL: ${first.label.toUpperCase()} — IF YOUR BACK WANTS IT`;
    }
  }
  card.innerHTML = `
    <span class="tl-text">${due.map((i) => i.label.toUpperCase()).join(' + ')}</span>
    ${moveLine ? `<span class="tl-sub">${moveLine}${mins.toUpperCase()}</span>` : ''}
    <span class="tl-arrow">→</span>`;
  fitLineFont(card.querySelector('.tl-text'), isLaptop() ? 104 : 82, 32);
  card.onclick = () => {
    if (session) {
      const rest = due.filter((i) => i.sessionId && i !== first);
      openSessionPreview(
        session,
        rest.length ? rest[0].label : null,
        card,
        null,
        'TODAY',
        true, // Home's action line is today's card too
      );
    } else {
      renderRehabPage();
      heroExpandPage(document.getElementById('rehab-page'), card);
    }
  };
}

function renderRestDayCard() {
  const card = document.getElementById('rest-day-card');
  if (!card) return;

  const history = get('workoutHistory') || [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Check if there's a workout logged today
  const trainedToday = history.some((h) => {
    const d = new Date(h.date);
    d.setHours(0, 0, 0, 0);
    return d.getTime() === today.getTime();
  });

  // Scheduled work owns Home — the recovery card only speaks on a true
  // rest day (nothing due, nothing active).
  const hasWorkDue =
    history.length > 0 &&
    todayPlan().some((i) => !i.done && i.sessionId && !i.optional);
  if (!history.length || trainedToday || activeWorkout || hasWorkDue) {
    card.style.display = 'none'; // day-one card owns the empty state
    return;
  }

  // Find most-recovered muscle (highest days since last trained, minimum 1 day)
  let bestMuscle = null,
    bestDays = 0;
  QS_MUSCLES.forEach((m) => {
    const days = getMuscleDaysAgo(m);
    // null = never trained (freshest), big number = longest rest
    const effectiveDays = days === null ? 999 : days;
    if (effectiveDays > bestDays) {
      bestDays = effectiveDays;
      bestMuscle = m;
    }
  });

  // Weekly volume (last 7 days)
  const oneWeekAgo = new Date(today);
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
  const weekVolume = history
    .filter((h) => new Date(h.date) >= oneWeekAgo && h.type === 'strength')
    .reduce((sum, h) => sum + (h.totalWeight || 0), 0);

  // Streak
  const chip = document.getElementById('streak-count');
  const streakText = chip?.textContent || '0 day streak';

  // Days since best muscle trained
  const readyLabel =
    bestDays >= 999
      ? 'Fresh'
      : bestDays >= 3
        ? `${bestDays}d rest`
        : 'Recovered';

  card.style.display = '';
  card.innerHTML = `
    <div class="rdc-wrap">
      <div class="rdc-row">
        <div class="rdc-label">Rest Day</div>
        <div class="rdc-streak">${streakText}</div>
      </div>
      ${
        bestMuscle
          ? `
        <div class="rdc-suggest">
          <div class="rdc-suggest-label">Most recovered</div>
          <div class="rdc-suggest-muscle">${bestMuscle}<span class="rdc-ready-badge">${readyLabel}</span></div>
          <button class="rdc-start" data-muscle="${bestMuscle}">Start ${bestMuscle} Day →</button>
        </div>`
          : ''
      }
      ${
        weekVolume > 0
          ? `
        <div class="rdc-stat">
          <span class="rdc-stat-val">${fmtNum(Math.round(toDisplayWeight(weekVolume)))}<span class="rdc-stat-unit"> ${weightUnit()}</span></span>
          <span class="rdc-stat-lbl">this week</span>
        </div>`
          : ''
      }
    </div>`;

  card.querySelector('.rdc-start')?.addEventListener('click', (e) => {
    quickStartWorkout(e.currentTarget.dataset.muscle);
  });
}

// Quick Start — muscle chips tap directly into a workout (no modal needed)
function quickStartWorkout(muscle) {
  if (!SHUFFLE_PLANS[muscle]) return;
  const profile = getActiveProfile();
  const plan = sortByFeel(SHUFFLE_PLANS[muscle]);
  const exercises = dedupeExercises(
    plan.map((e) => {
      const resolved = resolveExercise(e.name, profile);
      return {
        name: resolved.name,
        originalName: resolved.reason !== 'none' ? resolved.original : null,
        sets: e.sets,
        reps: String(e.reps),
        rest: e.rest,
        logs: Array.from({ length: e.sets }, () => ({
          weight: '',
          reps: '',
          done: false,
        })),
      };
    }),
  );
  beginWorkout(`${muscle} Day`, 'strength', exercises);
}

document
  .getElementById('btn-custom')
  .addEventListener('click', () => goScreen('build'));
document
  .getElementById('btn-resume')
  .addEventListener('click', resumeActiveSession);
document
  .getElementById('active-exit')
  ?.addEventListener('click', exitActiveScreen);

// ─── COACHES ──────────────────────────────────────────────────────────────────
function renderCoaches() {
  const tabsEl = document.getElementById('coach-tabs');
  const contentEl = document.getElementById('coach-content');
  // Coaches screen is currently "Coming Soon" — no tabs/content to render
  if (!tabsEl || !contentEl) return;
  tabsEl.innerHTML = '';
  contentEl.innerHTML = '';

  COACHES_DATA.forEach((coach, i) => {
    // Tab
    const tab = document.createElement('button');
    tab.className = `athlete-tab${i === 0 ? ' active' : ''}`;
    tab.textContent = coach.name.split(' ').pop(); // "Cilyn"
    tab.dataset.id = coach.id;
    tab.addEventListener('click', () => selectCoach(coach.id));
    tabsEl.appendChild(tab);

    // Content block
    const block = document.createElement('div');
    block.className = `athlete-block${i === 0 ? ' active' : ''}`;
    block.id = `coach-${coach.id}`;

    const wodCards = coach.workouts
      .map((w) => {
        const isCF = ['emom', 'amrap', 'rounds', 'fortime'].includes(w.type);
        const bigNum = isCF
          ? cfBigNum(w)
          : w.exercises?.reduce((s, e) => s + e.sets, 0);
        const bigUnit = isCF ? cfBigUnit(w) : 'sets';
        const subLine = isCF
          ? cfSubLine(w)
          : w.exercises?.map((e) => e.name).join(' · ');
        return `
      <div class="workout-card">
        <div class="wc-body">
          <div class="wc-left">
            <div class="wc-name">${w.name}</div>
            <div class="wc-exercises-line">${subLine}</div>
            <div class="wc-meta">${w.badge} · ${w.movements?.length || w.exercises?.length || 0} movements</div>
          </div>
          <div class="wc-right">
            <div class="wc-big">${bigNum}</div>
            <div class="wc-big-unit">${bigUnit}</div>
          </div>
        </div>
        <button class="wc-go" data-coach="${coach.id}" data-workout="${w.name}">Start this workout →</button>
      </div>`;
      })
      .join('');

    block.innerHTML = `
      <div class="athlete-name-big">${coach.name}</div>
      <span class="coach-specialty section-label">${coach.specialty}</span>
      ${wodCards}`;
    contentEl.appendChild(block);
  });

  contentEl.querySelectorAll('.wc-go').forEach((btn) => {
    btn.addEventListener('click', () =>
      startCoachWorkout(btn.dataset.coach, btn.dataset.workout),
    );
  });
}

// Helper display values for CF workout cards
function cfBigNum(w) {
  if (w.type === 'emom') return w.rounds;
  if (w.type === 'amrap') return w.timeCap;
  if (w.type === 'rounds') return w.rounds;
  if (w.type === 'fortime') return w.sets ? w.sets[0] : '—';
  return '—';
}
function cfBigUnit(w) {
  if (w.type === 'emom') return 'rounds';
  if (w.type === 'amrap') return 'min';
  if (w.type === 'rounds') return 'rounds';
  if (w.type === 'fortime') return 'reps';
  return '';
}
function cfSubLine(w) {
  return (w.movements || [])
    .map((m) => (m.reps ? `${m.reps} ${m.name}` : m.name))
    .join(' · ');
}

function selectCoach(id) {
  document.querySelectorAll('.athlete-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.id === id);
  });
  document.querySelectorAll('.athlete-block').forEach((b) => {
    b.classList.toggle('active', b.id === `coach-${id}`);
  });
}

// Remove duplicate exercise names that can arise after substitution
// (e.g. two exercises both resolve to "Incline Dumbbell Press").
// Keep the first occurrence; merge its sets into it if you want volume,
// but simpler is just to drop the duplicate entirely.
function dedupeExercises(exercises) {
  const seen = new Set();
  return exercises.filter((e) => {
    if (seen.has(e.name)) return false;
    seen.add(e.name);
    return true;
  });
}

function startCoachWorkout(coachId, workoutName) {
  const coach = COACHES_DATA.find((c) => c.id === coachId);
  const workout = coach.workouts.find((w) => w.name === workoutName);
  const isCF = ['emom', 'amrap', 'rounds', 'fortime'].includes(workout.type);

  if (isCF) {
    beginCFWorkout(workout.name, workout);
  } else {
    // Strength fallback (if we ever add strength workouts to coaches)
    const profile = getActiveProfile();
    const exercises = dedupeExercises(
      workout.exercises.map((e) => {
        const resolved = resolveExercise(e.name, profile);
        return {
          name: resolved.name,
          originalName: resolved.reason !== 'none' ? resolved.original : null,
          sets: e.sets,
          reps: String(e.reps),
          rest: e.rest || 90,
          logs: Array.from({ length: e.sets }, () => ({
            weight: '',
            reps: '',
            done: false,
          })),
        };
      }),
    );
    beginWorkout(workout.name, 'strength', exercises);
  }
}

function beginCFWorkout(name, cfData) {
  // Same unfinished-session guard as strength — a coach preview / launch link
  // must not silently discard a restored in-progress workout.
  guardedBegin(() => beginCFWorkoutNow(name, cfData));
}
function beginCFWorkoutNow(name, cfData) {
  newPRsThisSession = [];
  activeWorkout = { name, type: cfData.type, cf: cfData };
  cfCurrentRound = 0;
  cfRoundsCompleted = 0;
  cfMovementsDone = new Set();
  cfRoundLog = [];
  workoutStartTime = Date.now();
  totalWeightMoved = 0;
  sessionSets = 0;
  stopTimer();
  saveActiveState();
  goScreen('active');
}

// ─── BUILD ────────────────────────────────────────────────────────────────────
function renderBuild() {
  // Mode toggle
  document.querySelectorAll('.build-mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === buildMode);
  });
  document.getElementById('strength-section').style.display =
    buildMode === 'strength' ? '' : 'none';
  document.getElementById('crossfit-section').style.display =
    buildMode === 'crossfit' ? '' : 'none';

  if (buildMode === 'crossfit') {
    renderCFBuild();
    return;
  }

  // Muscle chips (strength only)
  const chips = document.getElementById('muscle-chips');
  chips.innerHTML = MUSCLES.map(
    (m) => `
    <div class="muscle-chip${selectedMuscles.includes(m) ? ' active' : ''}" data-muscle="${m}">${m}</div>
  `,
  ).join('');
  chips.querySelectorAll('.muscle-chip').forEach((chip) => {
    chip.addEventListener('click', () => toggleMuscle(chip.dataset.muscle));
  });

  renderExerciseList();
}

function renderCFBuild() {
  // Format buttons
  document.querySelectorAll('.cf-format-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.format === cfFormat);
  });
  // Show/hide config sections
  ['emom', 'amrap', 'rounds', 'fortime'].forEach((f) => {
    const el = document.getElementById(`cf-config-${f}`);
    if (el) el.style.display = f === cfFormat ? '' : 'none';
  });
  // Movements list
  renderCFMovementList();
  // Show start button if at least 1 movement
  document.getElementById('build-start-wrap').style.display = cfMovements.length
    ? 'block'
    : 'none';
}

function renderCFMovementList() {
  const el = document.getElementById('cf-movement-list');
  if (!cfMovements.length) {
    el.innerHTML =
      '<div class="empty-state">No movements yet — add one below.</div>';
    return;
  }
  el.innerHTML = cfMovements
    .map(
      (m, i) => `
    <div class="cf-movement-item">
      <div class="cf-movement-item-left">
        <div class="cf-movement-item-name">${m.name}</div>
        ${m.reps ? `<div class="cf-movement-item-reps">${m.reps}</div>` : ''}
      </div>
      <button class="ex-delete" data-cf-idx="${i}">✕</button>
    </div>
  `,
    )
    .join('');
  el.querySelectorAll('[data-cf-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cfMovements.splice(parseInt(btn.dataset.cfIdx, 10), 1);
      renderCFBuild();
    });
  });
}

function toggleMuscle(m) {
  selectedMuscles = selectedMuscles.includes(m)
    ? selectedMuscles.filter((x) => x !== m)
    : [...selectedMuscles, m];
  renderBuild();
}

function renderExerciseList() {
  const el = document.getElementById('exercise-list');
  const startWrap = document.getElementById('build-start-wrap');
  if (!buildExercises.length) {
    el.innerHTML =
      '<div class="empty-state">No exercises yet — add one below.</div>';
    startWrap.style.display = 'none';
    return;
  }
  startWrap.style.display = 'block';
  el.innerHTML = buildExercises
    .map((ex, i) => {
      const last = getLastSession(ex.name);
      const lastText = last
        ? `Last: ${last[0]?.weight ? toDisplayWeight(last[0].weight) + weightUnit() : '—'} × ${last[0]?.reps || '—'}`
        : '';
      return `
    <div class="exercise-item" id="ex-item-${i}">
      <div class="ex-header" data-idx="${i}">
        <div class="ex-name-wrap">
          <div class="ex-name">${ex.name}</div>
          <div class="ex-summary" id="ex-summary-${i}">${ex.reps} reps · ${ex.rest}s rest${lastText ? ` · ${lastText}` : ''}</div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div class="ex-sets-big" id="ex-sets-big-${i}">${ex.sets}</div>
          <div class="ex-sets-unit">sets</div>
        </div>
        <button class="ex-delete" data-idx="${i}">✕</button>
      </div>
      <div class="ex-details" id="ex-detail-${i}">
        <div class="ex-row">
          <div class="ex-field"><label>Sets</label><input type="number" value="${ex.sets}" min="1" max="20" data-idx="${i}" data-field="sets"></div>
          <div class="ex-field"><label>Reps</label><input type="text" value="${ex.reps}" data-idx="${i}" data-field="reps"></div>
          <div class="ex-field"><label>Rest (s)</label><input type="number" value="${ex.rest}" min="0" max="600" data-idx="${i}" data-field="rest"></div>
        </div>
      </div>
    </div>`;
    })
    .join('');

  el.querySelectorAll('.ex-header').forEach((h) => {
    h.addEventListener('click', (e) => {
      if (e.target.classList.contains('ex-delete')) return;
      toggleExDetail(parseInt(h.dataset.idx, 10));
    });
  });
  el.querySelectorAll('.ex-delete').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeExercise(parseInt(btn.dataset.idx, 10));
    });
  });
  el.querySelectorAll('.ex-details input').forEach((input) => {
    input.addEventListener('input', () =>
      updateEx(
        parseInt(input.dataset.idx, 10),
        input.dataset.field,
        input.value,
      ),
    );
  });
}

function toggleExDetail(i) {
  const det = document.getElementById(`ex-detail-${i}`);
  if (det) det.classList.toggle('open');
}

function updateEx(i, field, val) {
  buildExercises[i][field] =
    field === 'sets' || field === 'rest' ? parseInt(val, 10) || 0 : val;
  const s = document.getElementById(`ex-summary-${i}`);
  if (s)
    s.textContent = `${buildExercises[i].reps} reps · ${buildExercises[i].rest}s rest`;
  const sb = document.getElementById(`ex-sets-big-${i}`);
  if (sb && field === 'sets') sb.textContent = buildExercises[i].sets;
}

function removeExercise(i) {
  buildExercises.splice(i, 1);
  renderExerciseList();
}

// Build mode toggle
document.querySelectorAll('.build-mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    buildMode = btn.dataset.mode;
    buildExercises = [];
    cfMovements = [];
    selectedMuscles = [];
    renderBuild();
  });
});

// CF format selector
document.querySelectorAll('.cf-format-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    cfFormat = btn.dataset.format;
    renderCFBuild();
  });
});

// CF add movement
document.getElementById('btn-add-cf-movement').addEventListener('click', () => {
  const nameInput = document.getElementById('cf-mov-name');
  const repsInput = document.getElementById('cf-mov-reps');
  const name = nameInput.value.trim();
  if (!name) return;
  cfMovements.push({ name, reps: repsInput.value.trim() });
  nameInput.value = '';
  repsInput.value = '';
  nameInput.focus();
  renderCFBuild();
});

// Enter key on CF movement name input
document.getElementById('cf-mov-name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('btn-add-cf-movement').click();
});

document
  .getElementById('btn-add-exercise')
  .addEventListener('click', () => openExSearch('add'));
document
  .getElementById('btn-save-workout')
  .addEventListener('click', saveCustomWorkout);
document
  .getElementById('btn-start-custom')
  .addEventListener('click', startCustomWorkout);

function saveCustomWorkout() {
  const name = document.getElementById('custom-name').value || 'My Workout';
  const saved = get('customWorkouts') || [];
  saved.push({
    name,
    exercises: buildExercises,
    muscles: selectedMuscles,
    type: buildMode,
    created: Date.now(),
  });
  set('customWorkouts', saved);
  const btn = document.getElementById('btn-save-workout');
  btn.textContent = 'Saved ✓';
  setTimeout(() => {
    btn.textContent = 'Save';
  }, 1500);
}

function startCustomWorkout() {
  const name =
    document.getElementById('custom-name').value ||
    (buildMode === 'crossfit' ? 'My WOD' : 'My Workout');

  if (buildMode === 'crossfit') {
    if (!cfMovements.length) return;
    const cfData = { type: cfFormat, movements: [...cfMovements] };
    if (cfFormat === 'emom') {
      cfData.rounds =
        parseInt(document.getElementById('cf-emom-rounds').value, 10) || 10;
      cfData.intervalSecs =
        parseInt(document.getElementById('cf-emom-interval').value, 10) || 60;
      const mins = cfData.intervalSecs === 60 ? '' : `${cfData.intervalSecs}s `;
      cfData.description = `EMOM ${mins}× ${cfData.rounds}`;
      cfData.badge = 'EMOM';
    } else if (cfFormat === 'amrap') {
      cfData.timeCap =
        parseInt(document.getElementById('cf-amrap-time').value, 10) || 20;
      cfData.description = `AMRAP ${cfData.timeCap} MIN`;
      cfData.badge = 'AMRAP';
    } else if (cfFormat === 'rounds') {
      cfData.rounds =
        parseInt(document.getElementById('cf-rounds-count').value, 10) || 3;
      cfData.description = `${cfData.rounds} ROUNDS FOR TIME`;
      cfData.badge = 'RFT';
    } else {
      cfData.description = 'FOR TIME';
      cfData.badge = 'FOR TIME';
    }
    beginCFWorkout(name, cfData);
    return;
  }

  if (!buildExercises.length) return;
  beginWorkout(
    name,
    'strength',
    buildExercises.map((e) => ({
      name: e.name,
      sets: e.sets,
      reps: String(e.reps),
      rest: e.rest,
      logs: Array.from({ length: e.sets }, () => ({
        weight: '',
        reps: '',
        done: false,
      })),
    })),
  );
}

// ─── EXERCISE SEARCH ─────────────────────────────────────────────────────────
function openExSearch(mode = 'add') {
  // Mode is set fresh on every open so a dismissed Swap can't leave the search
  // in 'swap' and make the next "Add Exercise" overwrite the current exercise.
  exSearchMode = mode;
  document.getElementById('ex-search-modal').classList.add('open');
  const input = document.getElementById('ex-search-input');
  input.value = '';
  filterExercises('');
  setTimeout(() => input.focus(), 100);
}

function closeExSearch() {
  exSearchMode = 'add';
  document.getElementById('ex-search-modal').classList.remove('open');
}

function filterExercises(q) {
  const list = document.getElementById('ex-search-list');
  const profile = getActiveProfile();
  const results = EXERCISES_DB.filter(
    (e) =>
      e.name.toLowerCase().includes(q.toLowerCase()) ||
      e.group.toLowerCase().includes(q.toLowerCase()),
  );
  list.innerHTML = results
    .map((e) => {
      const pr = getPRMap()[e.name];
      const resolved = resolveExercise(e.name, profile);
      const isSubbed = resolved.reason !== 'none';
      return `<div class="esm-item${isSubbed ? ' esm-subbed' : ''}" data-name="${e.name}">
      <div>
        <div class="esm-item-name">${e.name}${isSubbed ? `<span class="esm-sub-tag">→ ${resolved.name}</span>` : ''}</div>
        <div class="esm-item-group">${e.group}${pr ? ` · PR: ${toDisplayWeight(pr)}${weightUnit()}` : ''}</div>
      </div>
      <span style="color:var(--grey)">+</span>
    </div>`;
    })
    .join('');
  list.querySelectorAll('.esm-item').forEach((item) => {
    item.addEventListener('click', () => addExercise(item.dataset.name));
  });
}

function addExercise(name) {
  const ex = EXERCISES_DB.find((e) => e.name === name);
  if (exSearchMode === 'swap' && activeWorkout) {
    // Replace the current exercise in-place, keep sets/reps structure, reset logs
    const cur = activeWorkout.exercises[currentExIdx];
    activeWorkout.exercises[currentExIdx] = {
      name: ex.name,
      sets: cur.sets,
      reps: cur.reps,
      rest: ex.defaultRest,
      logs: Array.from({ length: cur.sets }, () => ({
        weight: '',
        reps: '',
        done: false,
      })),
    };
    closeExSearch();
    saveActiveState(); // persist the swap so a refresh before the next set keeps it
    renderCurrentExercise();
    renderExNav();
    return;
  }
  buildExercises.push({
    name: ex.name,
    sets: ex.defaultSets,
    reps: ex.defaultReps,
    rest: ex.defaultRest,
  });
  closeExSearch();
  renderExerciseList();
}

document
  .getElementById('ex-search-input')
  .addEventListener('input', (e) => filterExercises(e.target.value));
document
  .getElementById('btn-close-ex-search')
  .addEventListener('click', closeExSearch);

// ─── SHUFFLE ──────────────────────────────────────────────────────────────────
// Sort compounds first (heavy → moderate → light) so the workout
// always starts with the highest-load movements.
const FEEL_ORDER = { heavy: 0, moderate: 1, light: 2 };

function sortByFeel(exercises) {
  return [...exercises].sort((a, b) => {
    const aEx = EXERCISES_DB.find((e) => e.name === a.name);
    const bEx = EXERCISES_DB.find((e) => e.name === b.name);
    return (FEEL_ORDER[aEx?.feel] ?? 1) - (FEEL_ORDER[bEx?.feel] ?? 1);
  });
}

// Session-level tier override — null means "use saved profile"
let shuffleSessionTier = null;

function renderShuffleTierChips() {
  const profile = getActiveProfile();
  const activeTier = shuffleSessionTier || profile.equipmentTier;
  const container = document.getElementById('shuffle-tier-chips');
  container.innerHTML = EQUIPMENT_TIERS.map(
    (t) => `
    <span class="shuffle-tier-chip${activeTier === t.id ? ' active' : ''}" data-tier="${t.id}">${t.label}</span>
  `,
  ).join('');
  container.querySelectorAll('.shuffle-tier-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      shuffleSessionTier = chip.dataset.tier;
      renderShuffleTierChips();
    });
  });
}

function _openShuffle() {
  selectedShuffleMuscle = null;
  shuffleSessionTier = null;
  renderShuffleTierChips();
  const el = document.getElementById('shuffle-muscles');
  el.innerHTML = Object.keys(SHUFFLE_PLANS)
    .map(
      (m) => `
    <div class="shuffle-muscle" data-m="${m}">${m}</div>
  `,
    )
    .join('');
  el.querySelectorAll('.shuffle-muscle').forEach((chip) => {
    chip.addEventListener('click', () => {
      selectedShuffleMuscle = chip.dataset.m;
      el.querySelectorAll('.shuffle-muscle').forEach((c) => {
        c.classList.toggle('active', c === chip);
      });
      document.getElementById('shuffle-go').disabled = false;
    });
  });
  document.getElementById('shuffle-go').disabled = true;
  document.getElementById('shuffle-modal').classList.add('open');
}

document.getElementById('shuffle-go').addEventListener('click', () => {
  if (!selectedShuffleMuscle) return;
  const baseProfile = getActiveProfile();
  const profile = shuffleSessionTier
    ? { ...baseProfile, equipmentTier: shuffleSessionTier }
    : baseProfile;
  // Sort heavy→moderate→light (compounds first), then keep order within each tier
  const plan = sortByFeel(SHUFFLE_PLANS[selectedShuffleMuscle]);
  document.getElementById('shuffle-modal').classList.remove('open');
  const exercises = dedupeExercises(
    plan.map((e) => {
      const resolved = resolveExercise(e.name, profile);
      return {
        name: resolved.name,
        originalName: resolved.reason !== 'none' ? resolved.original : null,
        sets: e.sets,
        reps: String(e.reps),
        rest: e.rest,
        logs: Array.from({ length: e.sets }, () => ({
          weight: '',
          reps: '',
          done: false,
        })),
      };
    }),
  );
  beginWorkout(`${selectedShuffleMuscle} Day`, 'strength', exercises);
});
document.getElementById('btn-close-shuffle').addEventListener('click', () => {
  document.getElementById('shuffle-modal').classList.remove('open');
});

// ─── OVERLAY TAP TO CLOSE ────────────────────────────────────────────────────
['shuffle-modal', 'ex-search-modal'].forEach((id) => {
  document.getElementById(id).addEventListener('click', function (e) {
    if (e.target === this) {
      this.classList.remove('open');
      if (id === 'ex-search-modal') exSearchMode = 'add';
    }
  });
});

// ─── NAME PROMPT — multi-step: Name → Create Account → Sign In ───────────────
const NAME_KEY = 'kilos-name';
const getUserName = () => get(NAME_KEY);
const saveUserName = (n) => set(NAME_KEY, (n || '').trim() || 'Athlete');

let _npCallback = null;

function requireName(callback) {
  if (getUserName()) {
    callback();
    return;
  }
  _npCallback = callback;
  npShowStep('start');
  // Accounts are a sync feature, not a gate — hide the door when the backend
  // isn't configured so nobody walks into a dead end.
  document.getElementById('np-start-create').style.display = isConfigured
    ? ''
    : 'none';
  document.getElementById('name-prompt').classList.add('open');
  setTimeout(() => document.getElementById('np-start-name').focus(), 320);
}

function closeNamePrompt() {
  document.getElementById('name-prompt').classList.remove('open');
  renderProfileBtn();
}

function npShowStep(step) {
  ['start', 'account', 'signin'].forEach((s) => {
    document.getElementById(`np-step-${s}`).style.display =
      s === step ? '' : 'none';
  });
}

function npSetError(id, msg) {
  const el = document.getElementById(id);
  if (el) el.textContent = msg;
}

// Derive username from display name
function nameToUsername(name) {
  return name
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9_]/g, '');
}

// Create account
document.getElementById('np-btn-create').addEventListener('click', async () => {
  const displayName = document.getElementById('np-display-name').value.trim();
  const password = document.getElementById('np-password').value;
  npSetError('np-create-error', '');

  if (!displayName) {
    document.getElementById('np-display-name').focus();
    return;
  }
  if (password.length < 6) {
    npSetError('np-create-error', 'Password needs 6+ characters.');
    return;
  }

  const username = nameToUsername(displayName);
  const btn = document.getElementById('np-btn-create');
  btn.textContent = 'Creating…';
  btn.disabled = true;

  let result;
  try {
    result = await Promise.race([
      signUpWithPassword(displayName, username, password),
      new Promise((resolve) =>
        setTimeout(() => resolve({ error: { message: '__timeout' } }), 15000),
      ),
    ]);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create account →';
  }
  let { error } = result;

  // The account may already exist — including from a create that succeeded
  // server-side while the phone lost the response. Just sign them in.
  if (error?.message?.includes('already registered')) {
    const signin = await Promise.race([
      signInWithPassword(username, password),
      new Promise((resolve) =>
        setTimeout(() => resolve({ error: { message: '__timeout' } }), 15000),
      ),
    ]);
    if (!signin.error) error = null;
    else {
      npSetError('np-create-error', 'Name taken — try a different one.');
      return;
    }
  } else if (error?.message === '__timeout') {
    npSetError(
      'np-create-error',
      'Taking too long — check your connection. If it already went through, use Sign in.',
    );
    return;
  } else if (error) {
    npSetError('np-create-error', error.message || 'Something went wrong.');
    return;
  }

  saveUserName(displayName);
  closeNamePrompt();
  if (_npCallback) {
    const cb = _npCallback;
    _npCallback = null;
    cb();
  }
});

document.getElementById('np-password').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('np-btn-create').click();
});

// The primary path: a name and straight into training — local-first.
document.getElementById('np-local-btn').addEventListener('click', () => {
  const name = document.getElementById('np-start-name').value.trim();
  saveUserName(name || 'Athlete');
  closeNamePrompt();
  if (_npCallback) {
    const cb = _npCallback;
    _npCallback = null;
    cb();
  }
});
document.getElementById('np-start-name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('np-local-btn').click();
});
document.getElementById('np-start-create').addEventListener('click', () => {
  const n = document.getElementById('np-start-name').value.trim();
  if (n) document.getElementById('np-display-name').value = n;
  npShowStep('account');
});
document.getElementById('np-start-signin').addEventListener('click', () => {
  const u = document.getElementById('np-signin-username');
  if (u && !u.value) u.value = get(NAME_KEY) || '';
  npShowStep('signin');
});
document.getElementById('np-acc-back').addEventListener('click', () => {
  npSetError('np-create-error', '');
  npShowStep('start');
});

// Account → Sign in
document.getElementById('np-btn-go-signin').addEventListener('click', () => {
  npSetError('np-create-error', '');
  npShowStep('signin');
  setTimeout(() => document.getElementById('np-signin-username').focus(), 80);
});

// Sign in
document.getElementById('np-btn-signin').addEventListener('click', async () => {
  const nameInput = document.getElementById('np-signin-username').value.trim();
  const password = document.getElementById('np-signin-password').value;
  npSetError('np-signin-error', '');

  if (!nameInput || !password) {
    npSetError('np-signin-error', 'Enter your name and password.');
    return;
  }

  const username = nameToUsername(nameInput);
  const btn = document.getElementById('np-btn-signin');
  btn.textContent = 'Signing in…';
  btn.disabled = true;

  let result;
  try {
    result = await Promise.race([
      signInWithPassword(username, password),
      new Promise((resolve) =>
        setTimeout(() => resolve({ error: { message: '__timeout' } }), 15000),
      ),
    ]);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign in →';
  }
  const { data, error } = result;

  if (error) {
    npSetError(
      'np-signin-error',
      error.message === '__timeout'
        ? 'Taking too long — check your connection and try again.'
        : 'Wrong name or password.',
    );
    return;
  }

  const displayName = data?.user?.user_metadata?.display_name || nameInput;
  saveUserName(displayName);
  // Returning user — never show onboarding, they've been through setup already.
  // Tag this as the sign-in seed so the deferred pullAndMerge knows it may be
  // replaced by the cloud profile (equipment tier, injuries) rather than
  // treated as a real local edit that would block the restore.
  saveProfile({
    setupComplete: true,
    equipmentTier: getProfile().equipmentTier || 'full-gym',
    _signinSeed: true,
  });
  closeNamePrompt();
  if (_npCallback) {
    const cb = _npCallback;
    _npCallback = null;
    cb();
  }
});

document
  .getElementById('np-signin-password')
  .addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('np-btn-signin').click();
  });

// Sign in → back to create
document.getElementById('np-btn-go-create').addEventListener('click', () => {
  npSetError('np-signin-error', '');
  npShowStep('account');
});

// ─── ACTIVE WORKOUT ───────────────────────────────────────────────────────────
let pendingBegin = null;
let lastFinishSnapshot = null;
// Shared "you have an unfinished session" guard for every begin path (strength,
// CrossFit, coach launch). `starter` is a thunk that actually starts the
// workout — run now if nothing is live, or after the user confirms discarding
// what's running. One mechanism so no entry point can clobber a live session.
function guardedBegin(starter) {
  const info = activeSessionInfo();
  if (info) {
    pendingBegin = starter;
    document.getElementById('startover-sub').textContent =
      `${info.name} is unfinished. Starting new discards it.`;
    document.getElementById('startover-confirm').classList.add('open');
    return;
  }
  starter();
}
function beginWorkout(name, type, exercises) {
  guardedBegin(() => beginWorkoutNow(name, type, exercises));
}
function beginWorkoutNow(name, type, exercises) {
  newPRsThisSession = [];
  activeWorkout = { name, type, exercises };
  currentExIdx = 0;
  currentSetIdx = 0;
  workoutStartTime = Date.now();
  totalWeightMoved = 0;
  sessionSets = 0;
  stopTimer();
  saveActiveState();
  goScreen('active');
}

function _beginCardioWorkout(name, cardioType, target, notes) {
  newPRsThisSession = [];
  activeWorkout = {
    name,
    type: 'cardio',
    cardioType,
    target,
    notes,
    startTime: Date.now(),
  };
  workoutStartTime = Date.now();
  totalWeightMoved = 0;
  sessionSets = 0;
  stopTimer();
  saveActiveState();
  goScreen('active');
}

const CF_TYPES = new Set(['emom', 'amrap', 'rounds', 'fortime']);

function showStrengthUI(show) {
  document.getElementById('exercise-nav').style.display = show ? '' : 'none';
  document.getElementById('exercise-display').style.display = show
    ? ''
    : 'none';
  document.getElementById('set-log').style.display = show ? '' : 'none';
}
function showCFUI(show) {
  document.getElementById('cf-meta').style.display = show ? '' : 'none';
  document.getElementById('cf-log').style.display = show ? '' : 'none';
}
function showCardioUI(show) {
  document.getElementById('cardio-log-section').style.display = show
    ? ''
    : 'none';
}

function setActiveWorkoutUI(visible) {
  const ids = [
    'exercise-nav',
    'exercise-display',
    'set-log',
    'cf-log',
    'cf-meta',
    'cardio-log-section',
  ];
  const cls = ['.timer-block', '.timer-controls'];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = visible ? '' : 'none';
  });
  cls.forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) el.style.display = visible ? '' : 'none';
  });
  const ph = document.getElementById('active-placeholder');
  if (ph) ph.style.display = visible ? 'none' : 'flex';
}

function renderActiveScreen() {
  if (!activeWorkout) {
    setActiveWorkoutUI(false);
    resetTimerDisplay(0);
    return;
  }
  setActiveWorkoutUI(true);

  // Mode class drives layout: strength is log-first (compact rest timer);
  // CrossFit keeps the big clock as the hero.
  const mode = CF_TYPES.has(activeWorkout.type)
    ? 'cf'
    : activeWorkout.type === 'cardio'
      ? 'cardio'
      : 'strength';
  const activeEl = document.getElementById('active');
  activeEl.classList.remove('mode-cf', 'mode-cardio', 'mode-strength');
  activeEl.classList.add(`mode-${mode}`);
  updateLogBtn(); // strength → "Log" button; CF/cardio → play/pause icons

  if (CF_TYPES.has(activeWorkout.type)) {
    renderCFActive();
    return;
  }

  if (activeWorkout.type === 'cardio') {
    showStrengthUI(false);
    showCFUI(false);
    renderCardioActive();
    return;
  }

  // Strength
  showCFUI(false);
  showCardioUI(false);
  showStrengthUI(true);
  renderExNav();
  renderCurrentExercise();
}

function renderCardioActive() {
  document.getElementById('set-log').style.display = 'none';
  document.getElementById('cardio-log-section').style.display = '';
  document.getElementById('ex-nav-pills').innerHTML = '';
  document.getElementById('current-ex-name').textContent =
    activeWorkout.cardioType || activeWorkout.name;
  document.getElementById('current-ex-sets').textContent =
    activeWorkout.target || 'Go at your own pace';
  document.getElementById('cardio-type-label').textContent =
    activeWorkout.cardioType || 'Cardio';
  document.getElementById('cardio-notes-label').textContent =
    activeWorkout.notes || '';

  // Distance is DOM-entered but must survive a mid-cardio refresh/crash — mirror
  // it into the session (rides in the snapshot) and restore it on every render.
  const distInput = document.getElementById('cardio-distance-input');
  if (distInput) {
    distInput.value = activeWorkout.distance || '';
    distInput.oninput = () => {
      if (activeWorkout) activeWorkout.distance = distInput.value;
      saveActiveState();
    };
  }

  // RPE effort selector
  document.getElementById('rpe-selector')?.remove();
  const rpeEl = document.createElement('div');
  rpeEl.id = 'rpe-selector';
  rpeEl.innerHTML = `
    <div style="font-family:'Space Mono',monospace;font-size:9px;text-transform:uppercase;letter-spacing:.12em;color:var(--grey);padding:16px 24px 10px">Effort</div>
    <div class="rpe-row">
      <button class="rpe-btn" data-rpe="easy">Easy</button>
      <button class="rpe-btn" data-rpe="moderate">Moderate</button>
      <button class="rpe-btn" data-rpe="hard">Hard</button>
      <button class="rpe-btn" data-rpe="max">Max</button>
    </div>`;
  rpeEl.querySelectorAll('.rpe-btn').forEach((btn) => {
    // Restore the chosen effort after a re-render/refresh
    if (activeWorkout?.rpe === btn.dataset.rpe) btn.classList.add('active');
    btn.addEventListener('click', () => {
      rpeEl.querySelectorAll('.rpe-btn').forEach((b) => {
        b.classList.remove('active');
      });
      btn.classList.add('active');
      if (activeWorkout) activeWorkout.rpe = btn.dataset.rpe;
      saveActiveState();
    });
  });
  document.getElementById('cardio-log-section').appendChild(rpeEl);

  // Only kick off the clock on a genuine fresh start. On a re-render (already
  // running), a paused session, or a boot restore (restoreTimer owns the
  // snapshot), don't reset elapsed back to 0 / un-pause.
  if (!activeWorkout.cardioStarted && !timerRunning && !_pendingTimer) {
    activeWorkout.cardioStarted = true;
    startTimer(0, 'cardio');
  }
}

// ─── CROSSFIT ACTIVE ──────────────────────────────────────────────────────────
function renderCFActive() {
  const cf = activeWorkout.cf;
  showStrengthUI(false);
  showCardioUI(false);
  showCFUI(true);

  renderCFMeta();
  renderCFLog();

  // Initialise the timer for this format
  if (cf.type === 'emom') {
    resetTimerDisplay(cf.intervalSecs || 60);
  } else if (cf.type === 'amrap') {
    resetTimerDisplay((cf.timeCap || 20) * 60);
  } else {
    // Rounds / ForTime — stopwatch (count-up)
    setTimerText('0', 'READY');
    setTimerBar(1, false);
    setTimerStyle('work');
  }
}

function renderCFMeta() {
  const cf = activeWorkout.cf;
  document.getElementById('cf-wod-label').textContent =
    cf.description || cf.type.toUpperCase();
  const roundEl = document.getElementById('cf-round-display');
  if (cf.type === 'emom' || cf.type === 'rounds') {
    roundEl.textContent = `Round ${cfCurrentRound + 1} of ${cf.rounds}`;
  } else if (cf.type === 'amrap') {
    roundEl.textContent = cf.description || 'AMRAP';
  } else if (cf.type === 'fortime') {
    roundEl.textContent = cf.sets ? `${cf.sets.join('-')} reps` : 'For Time';
  }
}

function renderCFLog() {
  const el = document.getElementById('cf-log');
  const cf = activeWorkout.cf;
  switch (cf.type) {
    case 'emom':
      renderEMOMLog(el, cf);
      break;
    case 'amrap':
      renderAMRAPLog(el, cf);
      break;
    case 'rounds':
      renderRoundsLog(el, cf);
      break;
    case 'fortime':
      renderForTimeLog(el, cf);
      break;
  }
}

function renderEMOMLog(el, cf) {
  const movHtml = cf.movements
    .map(
      (m) => `
    <div class="cf-movement-row">
      <div>
        <div class="cf-mov-name">${m.name}</div>
        ${m.note ? `<div class="cf-mov-note">${m.note}</div>` : ''}
      </div>
      ${m.reps ? `<div class="cf-mov-reps">${m.reps}</div>` : ''}
    </div>`,
    )
    .join('');

  const dots = Array.from({ length: cf.rounds }, (_, i) => {
    const done = cfRoundLog[i] === true;
    const cur = i === cfCurrentRound;
    return `<div class="cf-round-dot${done ? ' done' : cur ? ' current' : ''}" data-round="${i}">${i + 1}</div>`;
  }).join('');

  el.innerHTML = `
    <span class="cf-log-label">This minute</span>
    ${movHtml}
    <span class="cf-log-label" style="margin-top:10px">Rounds</span>
    <div class="cf-round-dots">${dots}</div>
    <button class="cf-action-btn" id="cf-mark-done">Mark Round Complete ✓</button>`;

  el.querySelector('#cf-mark-done').addEventListener('click', () => {
    cfRoundLog[cfCurrentRound] = true;
    advanceCFRound();
  });
  el.querySelectorAll('.cf-round-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      const i = parseInt(dot.dataset.round, 10);
      cfRoundLog[i] = !cfRoundLog[i];
      saveActiveState();
      renderCFLog();
    });
  });
}

function renderAMRAPLog(el, cf) {
  const movHtml = cf.movements
    .map(
      (m) => `
    <div class="cf-movement-row">
      ${m.reps ? `<div class="cf-mov-reps">${m.reps}</div>` : ''}
      <div class="cf-mov-name">${m.name}</div>
    </div>`,
    )
    .join('');

  el.innerHTML = `
    <div class="cf-amrap-counter">
      <div class="cf-amrap-rounds-label">Rounds completed</div>
      <div class="cf-amrap-rounds-num">${cfRoundsCompleted}</div>
      <div class="cf-amrap-controls">
        <button class="cf-amrap-minus" id="cf-minus">−</button>
        <button class="cf-amrap-plus"  id="cf-plus">+ Round</button>
      </div>
    </div>
    <span class="cf-log-label">Movements</span>
    ${movHtml}`;

  el.querySelector('#cf-plus').addEventListener('click', () => {
    cfRoundsCompleted++;
    beep(660, 0.1);
    if (navigator.vibrate) navigator.vibrate(30);
    saveActiveState(); // AMRAP's only score — persist every round so a background reap can't lose it
    renderCFLog();
  });
  el.querySelector('#cf-minus').addEventListener('click', () => {
    if (cfRoundsCompleted > 0) {
      cfRoundsCompleted--;
      saveActiveState();
      renderCFLog();
    }
  });
}

function renderRoundsLog(el, cf) {
  const movHtml = cf.movements
    .map((m, i) => {
      const done = cfMovementsDone.has(i);
      const label = m.unit === 'run' ? m.name : `${m.reps} ${m.name}`;
      return `
      <div class="cf-checklist-row${done ? ' done' : ''}" data-idx="${i}">
        <div class="cf-check-box">${done ? '✓' : ''}</div>
        <div class="cf-check-label">${label}</div>
      </div>`;
    })
    .join('');

  const allDone = cf.movements.every((_, i) => cfMovementsDone.has(i));
  el.innerHTML = `
    <span class="cf-log-label">Round ${cfCurrentRound + 1} — tap to complete</span>
    ${movHtml}
    <button class="cf-action-btn" id="cf-complete-round" ${allDone ? '' : 'disabled'}>
      Complete Round ${cfCurrentRound + 1} →
    </button>`;

  el.querySelectorAll('.cf-checklist-row').forEach((row) => {
    row.addEventListener('click', () => {
      const i = parseInt(row.dataset.idx, 10);
      if (cfMovementsDone.has(i)) cfMovementsDone.delete(i);
      else cfMovementsDone.add(i);
      if (navigator.vibrate) navigator.vibrate(25);
      saveActiveState();
      renderCFLog();
    });
  });
  el.querySelector('#cf-complete-round').addEventListener('click', () => {
    if (!allDone) return;
    beep(880, 0.15);
    advanceCFRound();
  });
}

function renderForTimeLog(el, cf) {
  // Expand sets × movements into a flat checklist
  const items = [];
  if (cf.sets?.length) {
    cf.sets.forEach((reps) => {
      cf.movements.forEach((m) => {
        items.push({ name: m.name, reps });
      });
    });
  } else {
    cf.movements.forEach((m) => {
      items.push({ name: m.name, reps: m.reps || null });
    });
  }

  const movHtml = items
    .map((item, i) => {
      const done = cfMovementsDone.has(i);
      const label = item.reps ? `${item.reps} ${item.name}` : item.name;
      return `
      <div class="cf-checklist-row${done ? ' done' : ''}" data-idx="${i}">
        <div class="cf-check-box">${done ? '✓' : ''}</div>
        <div class="cf-check-label">${label}</div>
      </div>`;
    })
    .join('');

  const allDone = items.every((_, i) => cfMovementsDone.has(i));
  el.innerHTML = `
    <span class="cf-log-label">Tap each as you complete it</span>
    ${movHtml}
    ${allDone ? '<button class="cf-action-btn" id="cf-fortime-finish">Done! Finish workout →</button>' : ''}`;

  el.querySelectorAll('.cf-checklist-row').forEach((row) => {
    row.addEventListener('click', () => {
      const i = parseInt(row.dataset.idx, 10);
      if (cfMovementsDone.has(i)) cfMovementsDone.delete(i);
      else cfMovementsDone.add(i);
      if (navigator.vibrate) navigator.vibrate(25);
      saveActiveState();
      const nowAllDone = items.every((_, j) => cfMovementsDone.has(j));
      if (nowAllDone) {
        stopTimer();
        beep(880, 0.3);
        setTimeout(() => beep(880, 0.3), 220);
      }
      renderCFLog();
    });
  });
  el.querySelector('#cf-fortime-finish')?.addEventListener(
    'click',
    finishWorkout,
  );
}

function advanceCFRound() {
  const cf = activeWorkout?.cf;
  if (!cf) return;
  cfCurrentRound++;
  cfMovementsDone = new Set();
  saveActiveState(); // persist the advanced round so a refresh doesn't restore round 1

  if (cfCurrentRound >= (cf.rounds || 1)) {
    // All rounds done
    stopTimer();
    beep(880, 0.3);
    setTimeout(() => beep(880, 0.3), 220);
    if (cf.type === 'rounds') finishWorkout();
    else if (cf.type === 'emom') finishWorkout();
    return;
  }

  renderCFMeta();
  renderCFLog();

  if (cf.type === 'emom') {
    beep(880, 0.15);
    startTimer(cf.intervalSecs || 60, 'emom');
  }
}

function renderExNav() {
  const pills = document.getElementById('ex-nav-pills');
  const nextEx = activeWorkout.exercises[currentExIdx + 1];
  pills.innerHTML = `
    ${activeWorkout.exercises
      .map(
        (_, i) => `
      <div class="ex-nav-pill${i === currentExIdx ? ' active' : ''}" data-idx="${i}"></div>
    `,
      )
      .join('')}
    ${nextEx ? `<span class="ex-nav-next">Up: ${nextEx.name}</span>` : ''}
  `;
  pills.querySelectorAll('.ex-nav-pill').forEach((p) => {
    p.addEventListener('click', () => jumpToEx(parseInt(p.dataset.idx, 10)));
  });
}

function jumpToEx(i) {
  currentExIdx = i;
  currentSetIdx = 0;
  stopTimer();
  renderCurrentExercise();
  renderExNav();
}

// Short, single-word intensity — sits inline on the meta row next to "Set x of y".
const FEEL_LABEL = {
  heavy: 'Heavy',
  moderate: 'Moderate',
  light: 'Light',
};

function renderCurrentExercise() {
  if (!activeWorkout || activeWorkout.type === 'cardio') return;
  const ex = activeWorkout.exercises[currentExIdx];
  document.getElementById('current-ex-name').textContent = ex.name;
  const setsEl = document.getElementById('current-ex-sets');
  setsEl.textContent = `Set ${currentSetIdx + 1} of ${ex.sets}`;

  // Remove stale dynamic elements
  document.getElementById('feel-badge')?.remove();
  document.getElementById('sub-hint')?.remove();
  document.getElementById('btn-swap-ex')?.remove();
  document.getElementById('warmup-block')?.remove();

  const metaRow = document.querySelector('.ex-meta-row');
  const dbEx = EXERCISES_DB.find((e) => e.name === ex.name);

  // Feel / intensity chip — inline on the meta row next to the set counter
  // ("Set 1 of 4 · Heavy"). What's coming up next lives in the dots row below,
  // so there's no separate "Next:" line here anymore.
  if (dbEx?.feel) {
    const badge = document.createElement('span');
    badge.id = 'feel-badge';
    badge.className = `feel-badge ${dbEx.feel}`;
    badge.textContent = FEEL_LABEL[dbEx.feel];
    setsEl.insertAdjacentElement('afterend', badge);
  }

  // Swap — a small, quiet link pushed to the end of the meta row
  const swapBtn = document.createElement('button');
  swapBtn.id = 'btn-swap-ex';
  swapBtn.className = 'swap-ex-btn';
  swapBtn.textContent = 'Swap →';
  swapBtn.addEventListener('click', () => {
    openExSearch('swap');
  });
  metaRow.appendChild(swapBtn);

  // Substitution hint — sits under the meta row when this is a sub
  if (ex.originalName) {
    const hint = document.createElement('div');
    hint.id = 'sub-hint';
    hint.style.cssText =
      'font-family:"Space Mono",monospace;font-size:8px;color:var(--grey2);text-transform:uppercase;letter-spacing:.1em;padding:0 24px;margin:4px 0 0;';
    hint.textContent = `Sub for: ${ex.originalName}`;
    metaRow.insertAdjacentElement('afterend', hint);
  }

  renderSetLog();
  resetTimerDisplay(ex.rest);

  // Warmup protocol block — only for compound (heavy) exercises
  if (dbEx?.feel === 'heavy') {
    const lastSession = getLastSession(ex.name);
    const topW = lastSession
      ? Math.max(...lastSession.map((l) => parseFloat(l.weight) || 0))
      : 0;
    const wSets =
      topW > 0
        ? [
            {
              w: `${toDisplayWeight(Math.round((topW * 0.4) / 2.5) * 2.5)}${weightUnit()}`,
              r: 10,
            },
            {
              w: `${toDisplayWeight(Math.round((topW * 0.6) / 2.5) * 2.5)}${weightUnit()}`,
              r: 5,
            },
            {
              w: `${toDisplayWeight(Math.round((topW * 0.8) / 2.5) * 2.5)}${weightUnit()}`,
              r: 2,
            },
          ]
        : [
            { w: '40%', r: 10 },
            { w: '60%', r: 5 },
            { w: '80%', r: 2 },
          ];
    const warmupEl = document.createElement('div');
    warmupEl.id = 'warmup-block';
    warmupEl.className = 'warmup-block';
    warmupEl.innerHTML = `
      <div class="warmup-header">
        <span>Warmup protocol</span>
        <span class="warmup-toggle">▾</span>
      </div>
      <div class="warmup-sets">
        ${wSets
          .map(
            (s) => `<div class="warmup-row">
          <span class="wr-weight">${s.w}</span>
          <span class="wr-x">×</span>
          <span class="wr-reps">${s.r} reps</span>
          <span class="wr-hint">not logged</span>
        </div>`,
          )
          .join('')}
      </div>`;
    warmupEl
      .querySelector('.warmup-header')
      .addEventListener('click', () => warmupEl.classList.toggle('open'));
    // Collapsed by default — log-first: the steppers are the priority, warmup
    // guidance is one tap away (DESIGN.md active-screen hierarchy).
    const setLog = document.getElementById('set-log');
    setLog.insertBefore(warmupEl, document.getElementById('set-log-rows'));
  }
}

function renderSetLog() {
  const ex = activeWorkout.exercises[currentExIdx];
  const lastSession = getLastSession(ex.name);
  const suggestion = suggestNextWeight(lastSession, ex.reps);
  const unit = weightUnit();
  const rows = document.getElementById('set-log-rows');
  // Overload hint: show specific weight + rep prescription
  const lastLogs = lastSession || [];
  const lastAllMet = allRepsMet(lastLogs, ex.reps);
  const dispSugg = suggestion
    ? isLbs()
      ? toDisplayWeight(suggestion)
      : suggestion
    : null;
  const suggReps = ex.reps || '8';
  // The next un-logged set is "current" — highlighted, and what the big timer
  // button logs when tapped.
  const nextSetIdx = ex.logs.findIndex((l) => !l.done);
  rows.innerHTML =
    (suggestion
      ? `<div class="overload-hint">
         <span class="oh-arrow">↑</span>
         <div class="oh-text">
           <span>Target today: <strong>${dispSugg}${unit} × ${suggReps}</strong></span>
           <span class="oh-sub">${lastAllMet ? `+2.5${unit} from last session` : 'Same as last session — hit all reps first'}</span>
         </div>
       </div>`
      : '') +
    ex.logs
      .map((log, i) => {
        const prev = lastSession?.[i];
        const dispPrevW = prev?.weight ? toDisplayWeight(prev.weight) : null;
        const wPlaceholder = dispPrevW ? `${dispPrevW}` : unit;
        const rPlaceholder = prev?.reps ? `${prev.reps}` : ex.reps;
        // No per-row "Last:" line — the target hint above and the prefilled
        // inputs already carry that. Once a set is logged the row earns its
        // payoff instead: the set's estimated 1RM (headline strength metric).
        const e1rm = log.done ? estimate1RM(log.weight, log.reps) : null;
        const e1rmDisp =
          e1rm != null ? (isLbs() ? toDisplayWeight(e1rm) : e1rm) : null;
        const midHint =
          e1rmDisp != null
            ? `<span class="log-e1rm">EST. 1RM ${e1rmDisp}${unit}</span>`
            : '';
        const dispLogW = log.weight ? toDisplayWeight(log.weight) : '';
        // Pre-fill the suggested set when there's a prior session to beat, so a
        // single tap on done logs it. Untouched pre-fills are captured on done
        // (toggleSetDone) — never written to data until then, so unperformed
        // sets stay out of history.
        const wValue = dispLogW || (suggestion ? dispSugg : '');
        // Prefill reps with what you ACTUALLY did last time for this set (a real,
        // grounded default), not the program's aspirational target — and never
        // seed a range string ("8–12"), which would corrupt est. 1RM / double
        // progression. Falls back to the top of the range as a clean integer.
        const rValue =
          log.reps ||
          (suggestion ? String(prev?.reps ?? repTargetTop(ex.reps) ?? '') : '');
        const prefilled = !log.weight && suggestion ? ' prefilled' : '';
        const isCurrent = i === nextSetIdx;
        return `<div class="log-row${log.done ? ' done' : ''}${isCurrent ? ' current' : ''}">
      <button type="button" class="log-row-top" data-idx="${i}" aria-label="${log.done ? `Set ${i + 1} logged — tap to undo` : `Set ${i + 1}`}">
        <span class="log-set-num">SET ${i + 1}</span>
        ${midHint}
        ${
          log.done
            ? '<span class="log-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg></span>'
            : ''
        }
      </button>
      <div class="log-fields">
        <div class="log-stepper-group">
          <span class="log-field-label">Weight</span>
          <div class="log-stepper">
            <button type="button" class="step-btn step-minus" data-idx="${i}" data-field="weight" data-dir="-1" aria-label="decrease weight">−</button>
            <input class="log-input${prefilled}" type="number" placeholder="${wPlaceholder}" value="${wValue}"
              data-idx="${i}" data-field="weight" inputmode="decimal">
            <button type="button" class="step-btn step-plus" data-idx="${i}" data-field="weight" data-dir="1" aria-label="increase weight">+</button>
          </div>
        </div>
        <div class="log-stepper-group">
          <span class="log-field-label">Reps</span>
          <div class="log-stepper">
            <button type="button" class="step-btn step-minus" data-idx="${i}" data-field="reps" data-dir="-1" aria-label="decrease reps">−</button>
            <input class="log-input${prefilled}" type="text" placeholder="${rPlaceholder}" value="${rValue}"
              data-idx="${i}" data-field="reps" inputmode="numeric" pattern="[0-9]*">
            <button type="button" class="step-btn step-plus" data-idx="${i}" data-field="reps" data-dir="1" aria-label="increase reps">+</button>
          </div>
        </div>
      </div>
    </div>`;
      })
      .join('');

  rows.querySelectorAll('.log-input').forEach((input) => {
    input.addEventListener('input', () => {
      input.classList.remove('prefilled'); // typed = committed, no longer a suggestion
      const idx = parseInt(input.dataset.idx, 10);
      const field = input.dataset.field;
      // Convert lbs back to kg for storage
      const val =
        field === 'weight' && isLbs()
          ? input.value
            ? String(fromDisplayWeight(input.value))
            : ''
          : input.value;
      activeWorkout.exercises[currentExIdx].logs[idx][field] = val;
    });
  });
  // Tapping a set's SET line toggles it logged/un-logged (precision + undo);
  // the big timer button is the fast path for logging the next set in order.
  rows.querySelectorAll('.log-row-top').forEach((top) => {
    top.addEventListener('click', () =>
      toggleSetDone(parseInt(top.dataset.idx, 10)),
    );
  });
  rows.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', () =>
      stepField(
        parseInt(btn.dataset.idx, 10),
        btn.dataset.field,
        parseInt(btn.dataset.dir, 10),
      ),
    );
  });
  updateLogBtn(); // keep the big button's label in sync with set progress
}

// One-tap progression: step the shown value (weight ±2.5kg, reps ±1) and
// commit it to the log. Stepping is an explicit edit, so it leaves the
// pre-fill state. Re-renders to reflect the new value.
function stepField(idx, field, dir) {
  const ex = activeWorkout.exercises[currentExIdx];
  const log = ex.logs[idx];
  const el = document.querySelector(
    `#set-log-rows .log-input[data-idx="${idx}"][data-field="${field}"]`,
  );
  const shown = parseFloat(el?.value) || 0;
  if (field === 'weight') {
    // Step the *displayed* value by 2.5 in either unit (matches the
    // "+2.5 from last session" hint); store back as kg.
    const nextDisp = Math.max(0, shown + dir * 2.5);
    log.weight = isLbs()
      ? String(fromDisplayWeight(nextDisp))
      : String(Math.round(nextDisp * 2) / 2);
  } else {
    log.reps = String(Math.max(1, Math.round(shown) + dir)); // a logged set is ≥1 rep
  }
  if (navigator.vibrate) navigator.vibrate(20);
  saveActiveState();
  renderSetLog();
}

function toggleSetDone(setIdx) {
  const ex = activeWorkout.exercises[currentExIdx];
  const log = ex.logs[setIdx];

  // Marking a set done: if the lifter accepted the pre-filled suggestion
  // without touching the inputs, the log data is still empty — capture what's
  // displayed now so the set is logged with the suggested numbers.
  if (!log.done) {
    const base = `#set-log-rows .log-input[data-idx="${setIdx}"]`;
    const wEl = document.querySelector(`${base}[data-field="weight"]`);
    const rEl = document.querySelector(`${base}[data-field="reps"]`);
    if (!log.weight && wEl?.value) {
      log.weight = isLbs() ? String(fromDisplayWeight(wEl.value)) : wEl.value;
    }
    if (!log.reps && rEl?.value) log.reps = rEl.value;
  }

  log.done = !log.done;

  if (!log.done) {
    // Undo must subtract what done added — otherwise a mis-tap permanently
    // inflates volume/sets into saved (and synced) history.
    sessionSets = Math.max(0, sessionSets - 1);
    const w = parseFloat(log.weight) || 0;
    const r = parseInt(log.reps, 10) || parseInt(ex.reps, 10) || 0;
    totalWeightMoved = Math.max(0, totalWeightMoved - w * r);
    // Roll back any PR this set set: recompute the records from committed
    // history + remaining done sets (so no phantom PR lingers), and drop this
    // set's badge from the session so the summary can't show a PR that's gone.
    recomputePRsForExercise(ex.name);
    const i = newPRsThisSession.findIndex(
      (p) => p.name === ex.name && p.weight === w && p.reps === r,
    );
    if (i !== -1) newPRsThisSession.splice(i, 1);
    saveActiveState();
  }

  if (log.done) {
    if (navigator.vibrate) navigator.vibrate(50);
    sessionSets++;
    const w = parseFloat(log.weight) || 0;
    const r = parseInt(log.reps, 10) || parseInt(ex.reps, 10) || 0;
    totalWeightMoved += w * r;
    currentSetIdx = Math.min(setIdx + 1, ex.sets - 1);
    document.getElementById('current-ex-sets').textContent =
      `Set ${currentSetIdx + 1} of ${ex.sets}`;

    // PR check — weight PR and volume PR (same weight × more reps = real gain)
    if (w > 0) {
      const isWeightPR = checkAndUpdatePR(ex.name, w);
      const isVolPR = r > 0 && checkAndUpdateVolPR(ex.name, w, r);
      if (isWeightPR || isVolPR) {
        newPRsThisSession.push({ name: ex.name, weight: w, reps: r });
        showPRToast(ex.name, w, r, isWeightPR ? 'weight' : 'volume');
      }
    }

    stopTimer();
    startTimer(ex.rest, 'rest');
    saveActiveState();
  }
  renderSetLog();
}

document.getElementById('btn-prev-ex').addEventListener('click', () => {
  if (!activeWorkout || activeWorkout.type === 'cardio' || currentExIdx <= 0)
    return;
  currentExIdx--;
  currentSetIdx = 0;
  stopTimer();
  renderCurrentExercise();
  renderExNav();
  saveActiveState();
});
document.getElementById('btn-next-ex').addEventListener('click', () => {
  if (
    !activeWorkout ||
    activeWorkout.type === 'cardio' ||
    currentExIdx >= activeWorkout.exercises.length - 1
  )
    return;
  currentExIdx++;
  currentSetIdx = 0;
  stopTimer();
  renderCurrentExercise();
  renderExNav();
  saveActiveState();
});

// ─── TIMER ────────────────────────────────────────────────────────────────────
function setTimerText(time, phase) {
  const el = document.getElementById('ring-time');
  el.textContent = time;
  // Drive responsive font-size via CSS [data-len] attribute selectors
  el.dataset.len = time.length;
  document.getElementById('ring-phase').textContent = phase;
}

function setTimerBar(pct, isRest) {
  const bar = document.getElementById('timer-bar');
  bar.style.width = `${Math.max(0, pct * 100)}%`;
  bar.classList.toggle('rest-bar', isRest);
}

function setTimerStyle(phase) {
  const num = document.getElementById('ring-time');
  const lbl = document.getElementById('ring-phase');
  const block = document.querySelector('.timer-block');
  num.classList.toggle('rest-color', phase === 'rest');
  lbl.classList.toggle('rest', phase === 'rest');
  lbl.classList.toggle('go', phase === 'work' || phase === 'cardio');
  if (block) block.classList.toggle('is-rest', phase === 'rest');
}

// One-shot tick animation — remove then re-add class to re-trigger
function flashTick() {
  const num = document.getElementById('ring-time');
  if (!num) return;
  num.classList.remove('tick');
  // Force reflow so the animation re-triggers
  void num.offsetWidth;
  num.classList.add('tick');
}

function resetTimerDisplay(seconds) {
  timerSeconds = seconds;
  timerTotal = seconds;
  timerPhase = 'work';
  setTimerText(fmtTimeBig(seconds), 'READY');
  setTimerBar(1, false);
  setTimerStyle('work');
}

function _fmtTime(s) {
  const abs = Math.abs(s);
  return `${Math.floor(abs / 60)}:${(abs % 60).toString().padStart(2, '0')}`;
}

// Hero display format: pure seconds when < 60 (1-2 chars, triggers giant font),
// MM:SS when >= 60. Makes the active screen timer dramatic.
function fmtTimeBig(s) {
  const abs = Math.abs(s);
  if (abs < 60) return abs.toString();
  return `${Math.floor(abs / 60)}:${(abs % 60).toString().padStart(2, '0')}`;
}

let cardioElapsed = 0;

// Keep the screen awake while any workout timer runs (the browser drops the
// lock when the tab hides, so the visibility handler re-requests on return).
let workoutWakeLock = null;
async function acquireWorkoutWakeLock() {
  if (workoutWakeLock) return;
  try {
    workoutWakeLock = (await navigator.wakeLock?.request('screen')) || null;
  } catch {
    /* unsupported / denied — fine */
  }
}
function releaseWorkoutWakeLock() {
  try {
    workoutWakeLock?.release();
  } catch {}
  workoutWakeLock = null;
}

// Single source of truth for "a countdown hit zero" — used by the live tick, the
// visibility-return catch-up, and boot restore, so every path advances EMOM /
// shows AMRAP time-up / ends rest identically. They used to diverge, which
// stalled EMOM cadence at "DONE" when a minute lapsed in the background.
function onCountdownExpire() {
  stopTimer();
  beep(880, 0.3);

  if (timerPhase === 'emom') {
    advanceCFRound(); // starts the next minute, or finishes on the last round
    return;
  }
  if (timerPhase === 'amrap') {
    setTimeout(() => beep(660, 0.15), 300); // after the 880 — a rising two-note
    setTimerText('DONE', 'TIME UP');
    const el = document.getElementById('ring-time');
    el.classList.remove('tick');
    el.classList.add('go-text');
    setTimerStyle('work');
    setTimerBar(0, false);
    return;
  }
  // Standard rest / work — second note delayed so it reads as a rising "da-DUM".
  setTimeout(() => beep(660, 0.15), 300);
  setTimerText(
    timerPhase === 'rest' ? 'GO' : 'DONE',
    timerPhase === 'rest' ? 'REST OVER' : 'SET DONE',
  );
  const el = document.getElementById('ring-time');
  el.classList.remove('tick');
  el.classList.add('go-text');
  setTimerStyle('work');
  setTimerBar(1, false);
}

function startTimer(seconds, phase) {
  stopTimer();
  timerPhase = phase;
  timerRunning = true;
  acquireWorkoutWakeLock();
  const numEl = document.getElementById('ring-time');
  numEl.classList.remove('go-text', 'tick');
  setTimerStyle(phase);

  // Count-up phases: cardio + stopwatch (rounds/fortime)
  if (phase === 'cardio' || phase === 'stopwatch') {
    cardioElapsed = 0;
    const label = phase === 'stopwatch' ? 'ELAPSED' : 'ACTIVE';
    setTimerText('0', label);
    setTimerBar(1, false);
    showPauseBtn();
    timerInterval = setInterval(() => {
      cardioElapsed++;
      setTimerText(fmtTimeBig(cardioElapsed), label);
      if (phase === 'cardio') {
        const spin = (cardioElapsed % 30) / 30;
        setTimerBar(spin < 0.5 ? spin * 2 : 2 - spin * 2, false);
      }
    }, 1000);
    saveActiveState();
    return;
  }

  // Countdown phases: work / rest / emom / amrap
  timerSeconds = seconds;
  timerTotal = seconds;
  const phaseLabel =
    phase === 'emom'
      ? 'EMOM'
      : phase === 'amrap'
        ? 'AMRAP'
        : phase.toUpperCase();
  setTimerText(fmtTimeBig(timerSeconds), phaseLabel);
  setTimerBar(1, phase === 'rest');
  showPauseBtn();
  timerInterval = setInterval(() => {
    timerSeconds--;
    setTimerText(
      fmtTimeBig(timerSeconds),
      timerPhase === 'emom'
        ? 'EMOM'
        : timerPhase === 'amrap'
          ? 'AMRAP'
          : timerPhase.toUpperCase(),
    );
    setTimerBar(
      timerTotal > 0 ? timerSeconds / timerTotal : 0,
      timerPhase === 'rest',
    );
    flashTick();
    if (timerSeconds <= 3 && timerSeconds > 0) beep(440, 0.1);
    if (timerSeconds <= 0) onCountdownExpire();
  }, 1000);
  saveActiveState();
}

function stopTimer() {
  clearInterval(timerInterval);
  timerRunning = false;
  releaseWorkoutWakeLock();
  showPlayBtn();
  // Persist the frozen state so a refresh-while-paused restores the remaining
  // time exactly (no fast-forward), not a stale running snapshot.
  saveActiveState();
}

// Replay a restored timer snapshot after the active screen has rendered.
// A running countdown is fast-forwarded by the real wall-clock time elapsed
// since it was saved (setInterval doesn't run while the tab is closed).
function restoreTimer() {
  const t = _pendingTimer;
  _pendingTimer = null;
  if (!t || !document.getElementById('ring-time')) return;

  // Count-up (cardio / stopwatch): resume from elapsed + time away.
  if (t.phase === 'cardio' || t.phase === 'stopwatch') {
    if (!t.running) return;
    const away = Math.max(0, Math.round((Date.now() - t.savedAt) / 1000));
    startTimer(0, t.phase);
    cardioElapsed = t.cardioElapsed + away;
    setTimerText(
      fmtTimeBig(cardioElapsed),
      t.phase === 'stopwatch' ? 'ELAPSED' : 'ACTIVE',
    );
    return;
  }

  // Countdown (work / rest / emom / amrap).
  let remaining = t.seconds;
  if (t.running) {
    const away = Math.max(0, Math.round((Date.now() - t.savedAt) / 1000));
    remaining = Math.max(0, t.seconds - away);
  }
  timerPhase = t.phase;
  timerTotal = t.total;
  timerSeconds = remaining;

  if (remaining <= 0) {
    // Expired while the app was closed — run the same per-phase completion as a
    // live expiry (advance EMOM, show AMRAP time-up, or end rest/work) so an
    // EMOM's cadence survives a reload instead of dying at "DONE".
    onCountdownExpire();
  } else if (t.running) {
    // Resume the live countdown from where it really is, but keep the original
    // total so the progress ring fills correctly (startTimer resets total).
    startTimer(remaining, t.phase);
    timerTotal = t.total;
    setTimerBar(t.total > 0 ? remaining / t.total : 0, t.phase === 'rest');
  } else {
    // Paused with time left: show the frozen remaining.
    setTimerText(fmtTimeBig(remaining), t.phase.toUpperCase());
    setTimerBar(t.total > 0 ? remaining / t.total : 0, t.phase === 'rest');
    setTimerStyle(t.phase);
    showPlayBtn();
  }
}

function toggleTimer() {
  if (timerRunning) {
    stopTimer();
    return;
  }
  if (!activeWorkout) return;

  switch (activeWorkout.type) {
    case 'cardio':
      startTimer(0, 'cardio');
      break;
    case 'emom':
      startTimer(timerSeconds || activeWorkout.cf?.intervalSecs || 60, 'emom');
      break;
    case 'amrap': {
      // Don't restart if AMRAP already expired (timerSeconds <= 0 and not running)
      const amrapFull = (activeWorkout.cf?.timeCap || 20) * 60;
      if (timerSeconds > 0 || timerTotal === 0)
        startTimer(timerSeconds || amrapFull, 'amrap');
      break;
    }
    case 'rounds':
    case 'fortime':
      startTimer(0, 'stopwatch');
      break;
    default:
      // Strength: resume countdown where it left off
      startTimer(
        timerSeconds || activeWorkout.exercises?.[currentExIdx]?.rest || 90,
        timerPhase || 'work',
      );
  }
}

// In strength mode the big button is a Log button (.is-log), not a play/pause —
// so the timer's start/stop must not swap its icons out from under the label.
function isStrengthActive() {
  return (
    activeWorkout &&
    !CF_TYPES.has(activeWorkout.type) &&
    activeWorkout.type !== 'cardio'
  );
}
function showPlayBtn() {
  if (isStrengthActive()) return;
  document.getElementById('play-icon').style.display = '';
  document.getElementById('pause-icon').style.display = 'none';
  document
    .getElementById('play-pause-btn')
    .setAttribute('aria-label', 'Start the timer');
}
function showPauseBtn() {
  if (isStrengthActive()) return;
  document.getElementById('play-icon').style.display = 'none';
  document.getElementById('pause-icon').style.display = '';
  document
    .getElementById('play-pause-btn')
    .setAttribute('aria-label', 'Pause the timer');
}

// The big central button: in strength it logs the next set (and the rest timer
// auto-runs); in CrossFit/cardio it stays the clock's play/pause.
function advanceActive() {
  if (!activeWorkout) return;
  const ex = activeWorkout.exercises[currentExIdx];
  const next = ex.logs.findIndex((l) => !l.done);
  if (next !== -1) {
    currentSetIdx = next;
    toggleSetDone(next); // logs the set (+ PR check + rest), re-renders set log
    return;
  }
  // All sets logged → step to the next exercise, or finish on the last one.
  if (currentExIdx < activeWorkout.exercises.length - 1) {
    currentExIdx++;
    currentSetIdx = 0;
    stopTimer();
    renderCurrentExercise();
    renderExNav();
    saveActiveState();
  } else {
    document.getElementById('btn-finish').click();
  }
}

// Sync the big button's mode + label with the current state.
function updateLogBtn() {
  const btn = document.getElementById('play-pause-btn');
  const label = document.getElementById('pp-label');
  const playIcon = document.getElementById('play-icon');
  const pauseIcon = document.getElementById('pause-icon');
  if (!btn || !label) return;
  if (!isStrengthActive()) {
    btn.classList.remove('is-log');
    label.style.display = 'none';
    if (!timerRunning) {
      playIcon.style.display = '';
      pauseIcon.style.display = 'none';
    }
    return;
  }
  btn.classList.add('is-log');
  playIcon.style.display = 'none';
  pauseIcon.style.display = 'none';
  label.style.display = '';
  const ex = activeWorkout.exercises[currentExIdx];
  if (ex.logs.some((l) => !l.done)) {
    label.textContent = 'Log';
    btn.setAttribute('aria-label', 'Log the next set');
  } else if (currentExIdx < activeWorkout.exercises.length - 1) {
    label.textContent = 'Next';
    btn.setAttribute('aria-label', 'Next exercise');
  } else {
    label.textContent = 'Finish';
    btn.setAttribute('aria-label', 'Finish session');
  }
}

document.getElementById('play-pause-btn').addEventListener('click', () => {
  if (isStrengthActive()) advanceActive();
  else toggleTimer();
});

// ─── SCREEN LOCK / BACKGROUND TAB TIMER FIX ──────────────────────────────────
// When the screen locks or tab goes background, setInterval pauses.
// On return, we calculate real elapsed time and fast-forward the timer.
const COUNTUP_PHASES = new Set(['cardio', 'stopwatch']);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (timerRunning && !COUNTUP_PHASES.has(timerPhase)) {
      timerHiddenAt = Date.now();
      // Stop the interval while away so a throttled background tick (Android /
      // desktop keep setInterval alive) can't decrement on TOP of the
      // fast-forward we apply on return — that was the double-decrement bug.
      clearInterval(timerInterval);
    }
  } else {
    // The browser releases the screen wake lock when hidden — re-take it.
    if (timerRunning) acquireWorkoutWakeLock();
    if (timerHiddenAt !== null) {
      if (timerRunning && !COUNTUP_PHASES.has(timerPhase)) {
        const elapsed = Math.round((Date.now() - timerHiddenAt) / 1000);
        timerSeconds = Math.max(0, timerSeconds - elapsed);
        if (timerSeconds > 0) {
          // Resume ticking from the corrected remaining, keeping the ring total.
          const total = timerTotal;
          startTimer(timerSeconds, timerPhase);
          timerTotal = total;
          setTimerBar(
            total > 0 ? timerSeconds / total : 0,
            timerPhase === 'rest',
          );
        } else {
          // Expired while away — advance EMOM / show AMRAP time-up / end rest,
          // instead of freezing at DONE regardless of format.
          onCountdownExpire();
        }
      }
      timerHiddenAt = null;
    }
  }
});

// ─── FINISH ───────────────────────────────────────────────────────────────────
document.getElementById('btn-finish').addEventListener('click', () => {
  if (!activeWorkout) return;
  // Guard: if no sets logged yet, show 0-data warning in confirm sub-text (task #3)
  const hasSets = activeWorkout.exercises
    ? activeWorkout.exercises.some((e) => e.logs?.some((l) => l.done))
    : false;
  const isCFOrCardio = !activeWorkout.exercises;
  const sub = document.getElementById('finish-confirm-sub');
  if (sub) {
    if (!hasSets && !isCFOrCardio) {
      sub.textContent = 'No sets logged yet — you sure you want to end?';
    } else {
      sub.textContent = 'This will end your session and save it.';
    }
  }
  document.getElementById('finish-confirm').classList.add('open');
});
document.getElementById('btn-finish-yes').addEventListener('click', () => {
  document.getElementById('finish-confirm').classList.remove('open');
  finishWorkout();
});
document.getElementById('btn-finish-no').addEventListener('click', () => {
  document.getElementById('finish-confirm').classList.remove('open');
});

function finishWorkout() {
  if (!activeWorkout) return;
  // Capture the stopwatch BEFORE stopTimer(), though stopTimer only freezes it.
  // For the stopwatch formats (For Time / Rounds) the SCORE is the stopwatch
  // time at the last rep (in cardioElapsed), not wall-clock at the finish tap —
  // which would inflate the time by however long it took to hit the button.
  const stopwatchScore =
    (activeWorkout.type === 'fortime' || activeWorkout.type === 'rounds') &&
    cardioElapsed > 0;
  stopTimer();
  const elapsed = stopwatchScore
    ? cardioElapsed
    : workoutStartTime
      ? Math.floor((Date.now() - workoutStartTime) / 1000)
      : 0;
  const durationStr = `${Math.floor(elapsed / 60)}:${(elapsed % 60).toString().padStart(2, '0')}`;
  const completed = { ...activeWorkout };

  const history = get('workoutHistory') || [];
  const isCF = CF_TYPES.has(completed.type);
  // Logs are the source of truth for the saved entry — live accumulators can
  // drift (undos, restores); recompute like the rehab finish does.
  const doneLogs = (completed.exercises || []).flatMap((e) =>
    (e.logs || []).filter((l) => l.done),
  );
  const savedSets =
    completed.type === 'cardio' || isCF ? sessionSets : doneLogs.length;
  const savedWeight =
    completed.type === 'cardio' || isCF
      ? totalWeightMoved
      : doneLogs.reduce(
          (sum, l) =>
            sum + (parseFloat(l.weight) || 0) * (parseInt(l.reps, 10) || 0),
          0,
        );
  const entry = {
    name: completed.name,
    type: completed.type || 'strength',
    date: new Date().toISOString(),
    duration: durationStr,
    totalWeight: Math.round(savedWeight),
    sets: savedSets,
    newPRs: newPRsThisSession,
    exercises:
      completed.type === 'cardio' || isCF
        ? []
        : completed.exercises.map((e) => ({
            name: e.name,
            sets: e.sets,
            logs: e.logs,
          })),
  };
  if (completed.type === 'cardio') {
    entry.cardioType = completed.cardioType;
    entry.distance =
      completed.distance ||
      document.getElementById('cardio-distance-input')?.value ||
      '';
    entry.rpe = completed.rpe || null;
  }
  if (isCF) {
    entry.cfFormat = completed.type;
    entry.cfRoundsCompleted =
      completed.type === 'amrap' ? cfRoundsCompleted : cfCurrentRound;
    entry.cfMovements = (completed.cf?.movements || []).map((m) => m.name);
  }
  // Snapshot for "Undo — keep training" on the summary (classic loop only):
  // accidental finishes restore the live session and drop the entry.
  lastFinishSnapshot = {
    workout: completed,
    startTime: workoutStartTime,
    entryDate: entry.date,
    totals: { totalWeightMoved, sessionSets },
  };
  history.push(entry);
  // The finished workout must never celebrate a save that didn't happen —
  // write raw (the get/set helper swallows quota errors), retry once after
  // pruning non-essential keys, and if it STILL fails keep the session open.
  let historySaved = false;
  try {
    localStorage.setItem('workoutHistory', JSON.stringify(history));
    historySaved = true;
  } catch {
    try {
      localStorage.removeItem('kilos-launch-workout');
      localStorage.removeItem(`${ACTIVE_STATE_KEY}-bak`);
      localStorage.setItem('workoutHistory', JSON.stringify(history));
      historySaved = true;
    } catch {}
  }
  if (!historySaved) {
    history.pop();
    const note = document.createElement('div');
    note.className = 'save-fail-note';
    note.setAttribute('role', 'alert');
    note.textContent =
      "Couldn't save to this device — your session is still open. Free up storage and finish again.";
    document.body.appendChild(note);
    setTimeout(() => note.remove(), 6000);
    return; // active state intact; nothing lost
  }

  // Auto-sync to cloud if signed in
  pushData();

  lastFinishedWorkout = completed;
  lastFinishedEntry = entry;
  activeWorkout = null;
  saveActiveState(); // clear persisted active state
  renderHome(); // update Resume button
  showWorkoutSummary(completed, durationStr, entry);
}

// ─── POST-WORKOUT SUMMARY SCREEN ─────────────────────────────────────────────
function showWorkoutSummary(workout, duration, entry) {
  const undoBtn = document.getElementById('wsum-undo');
  if (undoBtn) undoBtn.style.display = lastFinishSnapshot ? '' : 'none';
  const isCF = CF_TYPES.has(workout.type);
  const isCardio = workout.type === 'cardio';

  // Header — "Density 40 · A — Pull" splits into a mono kicker + a poster
  // line fitted to the width, same treatment as the session preview title.
  const nameEl = document.getElementById('wsum-name');
  const fullName = workout.name.toUpperCase();
  const dotAt = fullName.indexOf(' · ');
  const kicker = dotAt > 0 ? fullName.slice(0, dotAt) : '';
  const poster = dotAt > 0 ? fullName.slice(dotAt + 3) : fullName;
  nameEl.innerHTML = `${kicker ? `<span class="wsum-name-kicker">${kicker}</span>` : ''}<span class="wsum-name-poster" id="wsum-name-poster">${poster}</span>`;

  // Streak — the reward moment. The finished session is already in history,
  // so this reflects the extended chain.
  const streak = currentStreak(
    get('workoutHistory') || [],
    undefined,
    REST_WEEKDAYS,
  );
  const eyebrowEl = document.getElementById('wsum-eyebrow');
  const flared = rhFlaredRecently();
  if (eyebrowEl) {
    eyebrowEl.textContent = flared
      ? 'STOPPED — BACK FLARED'
      : streak >= 2
        ? `${streak} DAY STREAK`
        : 'SESSION COMPLETE';
  }
  // after a flare the summary's first job is the warning signs
  const flareEl = document.getElementById('wsum-flare');
  if (flareEl) {
    flareEl.hidden = !flared;
    flareEl.textContent = flared
      ? `Your sets are saved, and tomorrow starts lighter. ${RED_FLAGS}`
      : '';
  }

  // PR badge
  const prBadgeEl = document.getElementById('wsum-pr-badge');
  if (newPRsThisSession.length) {
    prBadgeEl.textContent = `+${newPRsThisSession.length} NEW PR${newPRsThisSession.length > 1 ? 'S' : ''}`;
    prBadgeEl.style.display = '';
  } else {
    prBadgeEl.style.display = 'none';
  }

  // Stats grid — strength leads with ONE big number (count-up); CF/cardio keep
  // the 3-up grid. .is-strength switches the container to the hero layout (CSS).
  const statsEl = document.getElementById('wsum-stats');
  statsEl.classList.toggle('is-strength', !isCF && !isCardio);
  if (isCF) {
    const roundsVal =
      workout.type === 'amrap' ? cfRoundsCompleted : cfCurrentRound;
    const roundsLbl = workout.type === 'amrap' ? 'Rounds' : 'Rounds Done';
    statsEl.innerHTML = `
      <div class="wsum-stat"><div class="ws-val">${duration}</div><div class="ws-lbl">Duration</div></div>
      <div class="wsum-stat"><div class="ws-val" data-count="${roundsVal}">0</div><div class="ws-lbl">${roundsLbl}</div></div>
      <div class="wsum-stat"><div class="ws-val">${workout.cf?.badge || workout.type.toUpperCase()}</div><div class="ws-lbl">Format</div></div>
    `;
  } else if (isCardio) {
    statsEl.innerHTML = `
      <div class="wsum-stat"><div class="ws-val">${duration}</div><div class="ws-lbl">Duration</div></div>
      <div class="wsum-stat"><div class="ws-val">${entry.distance || '—'}</div><div class="ws-lbl">Distance</div></div>
      <div class="wsum-stat"><div class="ws-val">${workout.cardioType || 'Cardio'}</div><div class="ws-lbl">Type</div></div>
    `;
  } else {
    // No totals — the work itself is the record. Sets + time, then the list.
    statsEl.innerHTML = `
      <div class="wsum-substats">
        <div class="wsum-stat"><div class="ws-val" data-count="${sessionSets}">0</div><div class="ws-lbl">Sets Done</div></div>
        <div class="wsum-stat"><div class="ws-val">${duration}</div><div class="ws-lbl">Duration</div></div>
      </div>
    `;
  }

  // The work, in full — every movement with its honest sets × reps (+ top
  // weight where one was logged). Replaces the old total-volume/best-set focus.
  document.getElementById('wsum-top-lift').style.display = 'none';
  const workEl = document.getElementById('wsum-work');
  if (workEl) {
    const esc = (t) =>
      String(t).replace(
        /[&<>"']/g,
        (c) =>
          ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
          })[c],
      );
    let rows = [];
    if (isCF) {
      rows = (workout.cf?.movements || []).map((m) => ({
        name: m.name,
        detail: m.reps ? `${m.reps} REPS / ROUND` : '',
      }));
    } else if (!isCardio) {
      rows = (workout.exercises || [])
        .map((ex) => {
          const done = (ex.logs || []).filter((l) => l.done);
          const sets = done.length || ex.sets || 0;
          if (!sets) return null;
          const reps = [
            ...new Set(
              done
                .map((l) => parseInt(l.reps, 10))
                .filter((r) => Number.isFinite(r) && r > 0),
            ),
          ];
          let repStr = '';
          if (reps.length === 1) repStr = ` × ${reps[0]} REPS`;
          else if (reps.length > 1)
            repStr = ` × ${Math.min(...reps)}–${Math.max(...reps)} REPS`;
          else if (ex.reps) repStr = ` × ${ex.reps} REPS`;
          const top = Math.max(
            0,
            ...done.map((l) => parseFloat(l.weight) || 0),
          );
          const wStr =
            top > 0
              ? ` · ${toDisplayWeight(top)} ${weightUnit().toUpperCase()}`
              : '';
          return {
            name: ex.name,
            detail: `${sets} SET${sets > 1 ? 'S' : ''}${repStr}${wStr}`,
          };
        })
        .filter(Boolean);
    }
    workEl.style.display = rows.length ? '' : 'none';
    workEl.innerHTML = rows.length
      ? `<div class="wsum-work-label">The Work</div>` +
        rows
          .map(
            (r) =>
              `<div class="wsum-work-row"><div class="wsum-work-name">${esc(r.name.toUpperCase())}</div>${r.detail ? `<div class="wsum-work-sub">${esc(r.detail)}</div>` : ''}</div>`,
          )
          .join('')
      : '';
  }

  // Smart account nudge: only for signed-out users, and only the first few
  // sessions — enough to convert, capped so it never nags. (Local-first stays
  // the default; this just makes backing up obvious once there's data worth it.)
  const nudge = document.getElementById('wsum-nudge');
  if (nudge) {
    const sessions = (get('workoutHistory') || []).length;
    nudge.style.display =
      isConfigured && !currentUser && sessions <= 5 ? '' : 'none';
  }

  document.getElementById('workout-summary').classList.add('open');
  fitLineFont(document.getElementById('wsum-name-poster'), 58, 26);
  animateSummaryNumbers();
}

document.getElementById('wsum-nudge-cta')?.addEventListener('click', () => {
  document.getElementById('workout-summary').classList.remove('open');
  const nameEl = document.getElementById('np-display-name');
  if (nameEl && getUserName()) nameEl.value = getUserName(); // prefill known name
  npShowStep('account');
  document.getElementById('name-prompt').classList.add('open');
  setTimeout(() => document.getElementById('np-password')?.focus(), 320);
});
document.getElementById('wsum-nudge-skip')?.addEventListener('click', () => {
  document.getElementById('wsum-nudge').style.display = 'none';
});

document.getElementById('wsum-share').addEventListener('click', () => {
  document.getElementById('workout-summary').classList.remove('open');
  showShareCard(
    lastFinishedWorkout,
    lastFinishedEntry?.duration || '—',
    lastFinishedEntry,
  );
});
document.getElementById('wsum-history').addEventListener('click', () => {
  document.getElementById('workout-summary').classList.remove('open');
  goScreen('history');
});
document.getElementById('wsum-undo').addEventListener('click', () => {
  const snap = lastFinishSnapshot;
  if (!snap) return;
  lastFinishSnapshot = null;
  // Drop the entry that was just saved…
  const history = get('workoutHistory') || [];
  const idx = history.findLastIndex((h) => h.date === snap.entryDate);
  if (idx >= 0) {
    history.splice(idx, 1);
    set('workoutHistory', history);
    pushData();
  }
  // …and put the session back exactly where it was.
  activeWorkout = snap.workout;
  workoutStartTime = snap.startTime;
  totalWeightMoved = snap.totals.totalWeightMoved;
  sessionSets = snap.totals.sessionSets;
  saveActiveState();
  document.getElementById('workout-summary').classList.remove('open');
  renderActiveScreen();
  goScreen('active');
});
document.getElementById('wsum-close').addEventListener('click', () => {
  document.getElementById('workout-summary').classList.remove('open');
  // Close leaves the finished session (2026-12-08): finishing never left the
  // active screen, so closing the summary landed on the dead logger — the
  // session already saved, "Finish session" still on screen, no nav. Back to
  // where the session started, like the logger's own exit. A guided session
  // never sat on the active screen, so it stays where it is.
  if (document.querySelector('.screen.active')?.id === 'active') {
    exitActiveScreen();
  }
});

function showShareCard(workout, duration, entry) {
  // Rounds for CF: prefer the saved entry's value (correct when sharing from
  // history); otherwise derive from the live globals the SAME way the entry does
  // — AMRAP scores cfRoundsCompleted, every other format scores cfCurrentRound.
  // (Passing the raw cfRoundsCompleted global showed ROUNDS 0 for For Time / RFT
  // / EMOM, whose count lives in cfCurrentRound.)
  const cfRounds =
    entry?.cfRoundsCompleted ??
    (workout?.type === 'amrap' ? cfRoundsCompleted : cfCurrentRound);
  // Build the data model for the canvas renderer
  currentShareData = buildShareData({
    workout,
    cfRoundsCompleted: cfRounds,
    duration,
    streak: currentStreak(
      get('workoutHistory') || [],
      undefined,
      REST_WEEKDAYS,
    ),
  });
  currentShareStyle = get('kilos-share-style') || 'editorial';
  currentShareColor = get('kilos-share-color') || '#FFFFFF';
  currentShareBgImage = null;

  // Reflect persisted choices in the pickers
  document.querySelectorAll('#share-style-row .share-bg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.style === currentShareStyle);
  });
  document.querySelectorAll('.share-color-dot').forEach((b) => {
    b.classList.toggle('active', b.dataset.color === currentShareColor);
  });
  document.getElementById('share-bg-photo').classList.remove('active');
  document.getElementById('share-bg-file').value = '';

  document.getElementById('share-modal').classList.add('open');
  _renderShareCanvas();
}

async function _renderShareCanvas() {
  const canvas = document.getElementById('share-canvas');
  if (!canvas || !currentShareData) return;
  await renderShareCard(canvas, currentShareData, {
    style: currentShareStyle,
    color: currentShareColor,
    photo: currentShareBgImage,
  });
}

document.querySelectorAll('#share-style-row .share-bg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentShareStyle = btn.dataset.style;
    set('kilos-share-style', currentShareStyle);
    document.querySelectorAll('#share-style-row .share-bg-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    _renderShareCanvas();
  });
});
document.querySelectorAll('.share-color-dot').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentShareColor = btn.dataset.color;
    set('kilos-share-color', currentShareColor);
    document.querySelectorAll('.share-color-dot').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    _renderShareCanvas();
  });
});

document.getElementById('share-bg-photo').addEventListener('click', () => {
  document.getElementById('share-bg-file').click();
});

document.getElementById('share-bg-file').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    currentShareBgImage = img;
    document.getElementById('share-bg-photo').classList.add('active');
    _renderShareCanvas();
  };
  img.src = url;
});

document.getElementById('btn-share').addEventListener('click', async () => {
  const btn = document.getElementById('btn-share');
  btn.textContent = 'Saving…';
  btn.disabled = true;
  try {
    const canvas = document.getElementById('share-canvas');
    await shareWorkoutImage(canvas, lastFinishedWorkout?.name || 'My Workout');
  } catch (e) {
    console.warn('Share failed', e);
  }
  btn.textContent = 'Save Photo';
  btn.disabled = false;
  document.getElementById('share-modal').classList.remove('open');
  goScreen('home');
});
document.getElementById('btn-close-share').addEventListener('click', () => {
  document.getElementById('share-modal').classList.remove('open');
  goScreen('home');
});

async function shareWorkoutImage(canvas, workoutName) {
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      const file = new File([blob], 'kilos-workout.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'KILOS TRAINING',
            text: `${workoutName} · #kilostraining`,
          });
        } catch (e) {
          if (e.name !== 'AbortError') _downloadCanvas(canvas);
        }
      } else {
        // Desktop / unsupported — download the image directly
        _downloadCanvas(canvas);
      }
      resolve();
    }, 'image/png');
  });
}

function _downloadCanvas(canvas) {
  const a = document.createElement('a');
  a.download = 'kilos-workout.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
}

// ─── HISTORY ──────────────────────────────────────────────────────────────────
const expandedHistory = new Set();

function renderHistory() {
  const history = get('workoutHistory') || [];
  const prMap = getPRMap();
  const prs = Object.entries(prMap).filter(([, v]) => v > 0);
  document.getElementById('pr-count').textContent = `${prs.length} PRs`;

  if (!prs.length) {
    document.getElementById('pr-row').innerHTML = `
      <div class="pr-empty">
        <p>Log your current bests — unlocks weight suggestions and warmup plans.</p>
        <button class="pr-log-cta" id="btn-log-prs-h">Log my lifts →</button>
      </div>`;
    document
      .getElementById('btn-log-prs-h')
      .addEventListener('click', openPRLog);
  } else {
    document.getElementById('pr-row').innerHTML = `
      ${prs
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(
          ([name, val]) => `
        <div class="pr-card">
          <div class="pr-val">${toDisplayWeight(val)}${weightUnit()}</div>
          <div class="pr-label">${prShortName(name)}</div>
        </div>`,
        )
        .join('')}
      <div class="pr-card pr-card-add" id="btn-add-prs">
        <div class="pr-val pr-add-icon">+</div>
        <div class="pr-label">Add</div>
      </div>`;
    document.getElementById('btn-add-prs').addEventListener('click', openPRLog);
    document.getElementById('pr-count')?.addEventListener('click', openPRLog);
  }

  // PR board (above) lives on Home; the full session list was retired with the
  // standalone History screen. Bail once the PR board is populated.
  const listEl = document.getElementById('history-list');
  if (!listEl) return;
  if (!history.length) {
    listEl.innerHTML = `
      <div class="recent-empty">
        <div class="re-fig">00</div>
        <div class="re-cap">Nothing logged yet</div>
        <div class="re-sub">Finish a session and it lands here — every set, every kilo, forever.</div>
      </div>`;
    return;
  }
  if (!history.length) {
    listEl.innerHTML = `<div class="history-empty"><div class="big-num">0</div><p>No sessions yet.<br>Finish a workout to see it here.</p></div>`;
    return;
  }
  const CF_TYPE_TAGS = {
    emom: 'EMO',
    amrap: 'AMR',
    rounds: 'RFT',
    fortime: 'FT',
  };
  listEl.innerHTML = history
    .slice()
    .reverse()
    .map((h, revIdx) => {
      const realIdx = history.length - 1 - revIdx;
      const isExpanded = expandedHistory.has(realIdx);
      const d = new Date(h.date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const isCF = CF_TYPES.has(h.type);
      const isRehab = h.type === 'rehab';
      const typeTag = isCF
        ? CF_TYPE_TAGS[h.type] || 'CF'
        : isRehab
          ? 'RHB'
          : h.type === 'cardio'
            ? 'CDO'
            : 'STR';
      const prLine = h.newPRs?.length
        ? `<div class="hi-pr">PR — ${h.newPRs.map((p) => p.name).join(', ')}</div>`
        : '';
      // energy estimate here too — same tilde-honest math as the home panel
      const kcalH = isCF ? null : estimateKcal(h, bodyKgAt(h.date));
      const bigNum = isCF
        ? h.cfRoundsCompleted != null
          ? h.cfRoundsCompleted
          : h.duration || '—'
        : kcalH
          ? `~${fmtNum(kcalH)}`
          : h.sets || 0;
      const bigUnit = isCF
        ? h.type === 'amrap'
          ? 'rounds'
          : h.type === 'fortime'
            ? 'done'
            : 'rounds'
        : kcalH
          ? 'kcal · est'
          : isRehab
            ? 'sets'
            : 'sets';
      const rpeStr = h.rpe ? ` · ${h.rpe}` : '';
      // a short day says so in its own line rather than in its name: the
      // name is what the streak, the calendar and the share card all read
      const shortStr =
        (h.short ? ' · short' : '') + (h.endedEarly ? ' · ended early' : '');
      const meta = isCF
        ? `${d} · ${h.cfFormat || h.type} · ${h.duration}`
        : h.type === 'cardio'
          ? `${d} · ${h.distance || '—'}${rpeStr}`
          : `${d} · ${h.sets || 0} sets · ${h.duration}${shortStr}`;

      // Drill-down: show best set per exercise when expanded
      const detailHtml =
        isExpanded && h.type === 'strength' && h.exercises?.length
          ? `<div class="hi-detail">${h.exercises
              .map((ex) => {
                const logs = (ex.logs || []).filter((l) => l.weight || l.reps);
                const best = logs.reduce((b, l) => {
                  const vol =
                    (parseFloat(l.weight) || 0) * (parseInt(l.reps, 10) || 0);
                  return vol > (b.vol || 0) ? { ...l, vol } : b;
                }, {});
                const stat = best.weight
                  ? `${toDisplayWeight(best.weight)}${weightUnit()} × ${best.reps || '?'}`
                  : `${ex.sets}×`;
                return `<div class="hi-ex-row"><span>${ex.name}</span><span>${stat}</span></div>`;
              })
              .join('')}</div>`
          : '';

      const shareRow = isExpanded
        ? `<button class="hi-share" data-share="${realIdx}">SHARE THIS SESSION →</button>`
        : '';
      return `<div class="history-item${isExpanded ? ' expanded' : ''}" data-ridx="${realIdx}">
      <div class="hi-main">
        <div class="hi-left">
          <div class="hi-name"><span class="rc-type">${typeTag}</span><span class="rc-name-text">${escapeHtml(h.name)}</span></div>
          <div class="hi-meta">${meta}</div>
          ${prLine}
        </div>
        <div>
          <div class="hi-big">${bigNum}</div>
          <div class="hi-big-unit">${bigUnit}</div>
        </div>
      </div>
      ${detailHtml}
      ${shareRow}
    </div>`;
    })
    .join('');

  listEl.querySelectorAll('.history-item').forEach((item) => {
    item.addEventListener('click', () => {
      const idx = parseInt(item.dataset.ridx, 10);
      if (expandedHistory.has(idx)) expandedHistory.delete(idx);
      else expandedHistory.add(idx);
      renderHistory();
    });
  });
  // Any finished session shares like it just happened — full library + photo.
  listEl.querySelectorAll('[data-share]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const h = history[parseInt(btn.dataset.share, 10)];
      if (!h) return;
      showShareCard(
        { name: h.name, type: h.type, exercises: h.exercises || [], cf: h.cf },
        h.duration || '—',
        h,
      );
    });
  });
}

// ─── PR LOG MODAL ─────────────────────────────────────────────────────────────
const PR_EXERCISES = {
  strength: [
    'Barbell Bench Press',
    'Barbell Back Squat',
    'Conventional Deadlift',
    'Barbell Overhead Press',
    'Barbell Row (Overhand)',
    'Weighted Pull-Up',
    'Romanian Deadlift',
    'Incline Dumbbell Press',
    'Hip Thrust (Barbell)',
  ],
  olympic: [
    'Snatch',
    'Clean & Jerk',
    'Clean (Squat)',
    'Power Clean',
    'Power Snatch',
    'Push Jerk',
    'Split Jerk',
    'Hang Power Clean',
    'Hang Power Snatch',
    'Overhead Squat',
    'Front Squat',
  ],
};

let prLogTab = 'strength';

function renderPRLogInputs() {
  const prMap = getPRMap();
  const list = PR_EXERCISES[prLogTab] || PR_EXERCISES.strength;
  document.getElementById('pr-log-inputs').innerHTML = list
    .map(
      (name) => `
    <div class="pr-log-row">
      <label class="pr-log-label">${name}</label>
      <div class="pr-log-input-wrap">
        <input type="number" class="pr-log-input" data-ex="${name}"
          placeholder="—" value="${prMap[name] || ''}"
          inputmode="decimal" min="0" step="0.5">
        <span class="pr-log-unit">kg</span>
      </div>
    </div>
  `,
    )
    .join('');
}

function openPRLog() {
  prLogTab = 'strength';
  document.querySelectorAll('.pr-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.tab === prLogTab);
  });
  renderPRLogInputs();
  document.getElementById('pr-log-modal').classList.add('open');
}

document.querySelectorAll('.pr-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    prLogTab = tab.dataset.tab;
    document.querySelectorAll('.pr-tab').forEach((t) => {
      t.classList.toggle('active', t === tab);
    });
    renderPRLogInputs();
  });
});

document.getElementById('pr-log-save').addEventListener('click', () => {
  const prMap = getPRMap();
  document.querySelectorAll('.pr-log-input').forEach((input) => {
    const val = parseFloat(input.value);
    if (val > 0) prMap[input.dataset.ex] = val;
  });
  set('prMap', prMap);
  document.getElementById('pr-log-modal').classList.remove('open');
  renderHistory();
});
document.getElementById('btn-close-pr-log').addEventListener('click', () => {
  document.getElementById('pr-log-modal').classList.remove('open');
});
document.getElementById('pr-log-modal').addEventListener('click', function (e) {
  if (e.target === this) this.classList.remove('open');
});

// Export CSV
document.getElementById('btn-export').addEventListener('click', () => {
  const history = get('workoutHistory') || [];
  if (!history.length) return;
  const rows = ['Date,Workout,Type,Exercise,Set,Weight(kg),Reps,Duration'];
  history.forEach((h) => {
    if (h.type === 'cardio') {
      rows.push(`${h.date},"${h.name}",cardio,,,,,${h.duration}`);
    } else {
      h.exercises?.forEach((ex) => {
        ex.logs?.forEach((log, i) => {
          rows.push(
            `${h.date},"${h.name}",strength,"${ex.name}",${i + 1},${log.weight || ''},${log.reps || ''},${h.duration}`,
          );
        });
      });
    }
  });
  const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kilos-history-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

// ─── BACKUP / RESTORE ────────────────────────────────────────────────────────
// Export/import JSON removed from the public UI — regular users don't need to
// deal with files. Sync is handled via accounts. The hidden #import-file input
// is kept for future use (e.g. a developer/settings screen).
const BACKUP_KEYS = [
  'workoutHistory',
  'prMap',
  'volPRMap',
  'customWorkouts',
  'userProfile',
];

document.getElementById('import-file')?.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!data.version || !data.exported)
        throw new Error('Not a KILOS TRAINING backup');
      BACKUP_KEYS.forEach((k) => {
        if (data[k] != null) set(k, data[k]);
      });
      await pushData();
      renderHome();
      renderHistory();
    } catch {
      // silently ignore — no visible error since there's no button to revert text on
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});

// ─── AUTH STATE ───────────────────────────────────────────────────────────────
let currentUser = null;

// "Updated August 12, 2026 · 8:09 AM" — the build's moment, in HIS timezone.
// The sha lives on for the Athlete row; a human reads a date.
function buildStampPretty() {
  const raw = import.meta.env.KILOS_BUILD;
  const d = raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return 'DEV BUILD';
  const date = d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const time = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `Updated ${date} · ${time}`;
}

async function renderDataNotice() {
  const session = await getSession();
  currentUser = session?.user || null;
  const notice = document.querySelector('.data-notice');
  if (!notice) return;
  // the tiny update line rides under the sync line (2026-08-12, his ask):
  // shows WHEN this build landed, and a tap pulls the newest one
  const updateLine = `<button class="home-update" id="home-update" title="Tap to update">${buildStampPretty().toUpperCase()}</button>`;
  if (currentUser) {
    const rawEmail = currentUser.email || '';
    // Show only the username — never expose the internally-minted email domain
    // (@kilostraining.app, or @grittraining.app for grandfathered accounts).
    const displayId = rawEmail.includes('@')
      ? rawEmail.split('@')[0]
      : rawEmail;
    const pending = hasPendingSync();
    notice.innerHTML = `<div class="dn-foot">${
      pending ? '⟳ SYNC PENDING' : `SYNCED · ${displayId.toUpperCase()}`
    }</div>${updateLine}`;
  } else {
    notice.innerHTML = `<div class="dn-foot">THIS DEVICE ONLY · CREATE AN ACCOUNT TO SYNC</div>${updateLine}`;
  }
  document
    .getElementById('home-update')
    ?.addEventListener('click', (e) => runHardUpdate(e.currentTarget));
}

// Listen for auth state changes (sign-in redirect returns here)
if (supabase) {
  // NEVER await supabase calls inside onAuthStateChange — the client holds
  // its auth lock until subscribers return, so signIn/signUp would deadlock
  // (server succeeds, the app hangs on "Creating…"/"Signing in…" forever).
  // Defer all follow-up work out of the callback.
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN') {
      setTimeout(async () => {
        await pullAndMerge();
        rhAdoptCloudSession();
        saveProfile({
          setupComplete: true,
          equipmentTier: getProfile().equipmentTier || 'full-gym',
        });
        renderHome();
        renderHistory();
        renderDataNotice();
      }, 0);
    }
    if (event === 'SIGNED_OUT') {
      // the envelope is ACCOUNT data — on a shared device it must not ride
      // into the next account's cloud row
      try {
        localStorage.removeItem(ACTIVE_SYNC_KEY);
      } catch {}
      renderDataNotice();
    }
  });
}

// ─── ONBOARDING ───────────────────────────────────────────────────────────────
// Two views: main (Full Gym / Bodyweight / Custom) and custom sub-options.
// Tapping any final tier card immediately saves and closes — no Continue button.

function openOnboarding() {
  showObView('main');
  document.getElementById('onboarding-modal').classList.add('open');
}

function showObView(view) {
  document
    .getElementById('ob-view-main')
    .classList.toggle('active', view === 'main');
  document
    .getElementById('ob-view-custom')
    .classList.toggle('active', view === 'custom');
  // Back button: visible only in custom sub-view
  document
    .getElementById('ob-back')
    .classList.toggle('hidden', view === 'main');
}

function closeOnboarding() {
  document.getElementById('onboarding-modal').classList.remove('open');
}

function pickTier(tierId) {
  saveProfile({
    equipmentTier: tierId || 'full-gym',
    setupComplete: true,
    setupDate: new Date().toISOString(),
  });
  closeOnboarding();
  renderHome();
}

// Main view: tap Full Gym or Bodyweight → immediate save; tap Custom → chip view
document.getElementById('ob-tiers-main').addEventListener('click', (e) => {
  const card = e.target.closest('[data-tier]');
  if (!card) return;
  const tier = card.dataset.tier;
  if (tier === 'custom') {
    obSelectedEquipment = new Set();
    renderEquipmentChips();
    showObView('custom');
  } else {
    pickTier(tier);
  }
});

// ─── CUSTOM EQUIPMENT CHECKLIST ──────────────────────────────────────────────
const EQUIPMENT_ITEMS = [
  { id: 'dumbbells', label: 'Dumbbells' },
  { id: 'barbell', label: 'Barbell' },
  { id: 'squat-rack', label: 'Squat / Power Rack' },
  { id: 'bench', label: 'Weight Bench' },
  { id: 'pull-up', label: 'Pull-up Bar' },
  { id: 'cables', label: 'Cable Machine' },
  { id: 'bands', label: 'Resistance Bands' },
  { id: 'kettlebell', label: 'Kettlebells' },
  { id: 'machines', label: 'Gym Machines' },
  { id: 'dip-bars', label: 'Dip Bars' },
  { id: 'rings', label: 'Gymnastic Rings' },
  { id: 'trx', label: 'TRX / Suspension' },
];

let obSelectedEquipment = new Set();

function renderEquipmentChips() {
  const grid = document.getElementById('ob-eq-grid');
  grid.innerHTML = EQUIPMENT_ITEMS.map(
    (item) => `
    <button class="ob-eq-chip${obSelectedEquipment.has(item.id) ? ' selected' : ''}" data-eq="${item.id}">
      ${item.label}
    </button>
  `,
  ).join('');
  grid.querySelectorAll('.ob-eq-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const id = chip.dataset.eq;
      if (obSelectedEquipment.has(id)) {
        obSelectedEquipment.delete(id);
        chip.classList.remove('selected');
      } else {
        obSelectedEquipment.add(id);
        chip.classList.add('selected');
      }
    });
  });
}

function equipmentToTier(selected) {
  const s = [...selected];
  if (s.includes('cables') || s.includes('machines')) return 'full-gym';
  if (s.includes('barbell') && s.includes('squat-rack')) return 'barbell-rack';
  if (
    s.includes('dumbbells') ||
    s.includes('barbell') ||
    s.includes('kettlebell')
  )
    return 'home-dumbbells';
  if (s.includes('bands')) return 'bands';
  return 'bodyweight';
}

document.getElementById('ob-eq-done').addEventListener('click', () => {
  pickTier(equipmentToTier(obSelectedEquipment));
});

// Back button: custom view → main
document.getElementById('ob-back').addEventListener('click', () => {
  showObView('main');
});

// Skip: close immediately, default to full-gym if not previously set
document.getElementById('ob-skip').addEventListener('click', () => {
  const profile = getProfile();
  const isFirstTime = !profile.setupComplete;
  if (isFirstTime) {
    saveProfile({
      equipmentTier: 'full-gym',
      injuries: [],
      setupComplete: true,
    });
    renderHome();
    closeOnboarding();
  } else {
    closeOnboarding();
  }
});

// ─── PROFILE SHEET ────────────────────────────────────────────────────────────

function renderProfilePane() {
  renderCheckin(); // the weight input lives here now — keep it fresh

  const profile = getProfile();

  // Name
  const nameInput = document.getElementById('prof-name-input');
  nameInput.value = get(NAME_KEY) || '';

  // Equipment grid — collapsed to the current pick; tap it to reveal the rest,
  // pick one, and it collapses back to that choice.
  const eqGrid = document.getElementById('prof-eq-grid');
  eqGrid.className = 'prof-eq-grid collapsed';
  // ph-local is a silent default not in the list — show it as full-gym so the
  // collapsed row always has a current pick to display.
  const eqTierIds = EQUIPMENT_TIERS.map((t) => t.id);
  const activeTier = eqTierIds.includes(profile.equipmentTier)
    ? profile.equipmentTier
    : 'full-gym';
  eqGrid.innerHTML = EQUIPMENT_TIERS.map(
    (t) => `
    <button class="prof-eq-btn${activeTier === t.id ? ' active' : ''}" data-tier="${t.id}">
      <div>
        <div class="prof-eq-name">${t.label}</div>
        <div class="prof-eq-desc">${t.description}</div>
      </div>
      <span class="prof-eq-check">✓</span>
    </button>
  `,
  ).join('');
  eqGrid.querySelectorAll('.prof-eq-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (eqGrid.classList.contains('collapsed')) {
        eqGrid.classList.remove('collapsed'); // reveal the choices
        return;
      }
      eqGrid.querySelectorAll('.prof-eq-btn').forEach((b) => {
        b.classList.remove('active');
      });
      btn.classList.add('active');
      saveProfile({ equipmentTier: btn.dataset.tier });
      eqGrid.classList.add('collapsed'); // settle back to the chosen one
    });
  });

  // Unit toggle
  const toggle = document.getElementById('prof-unit-toggle');
  const kgLabel = document.getElementById('prof-unit-kg');
  const lbsLabel = document.getElementById('prof-unit-lbs');
  const updateUnitUI = () => {
    const lbs = isLbs();
    toggle.setAttribute('aria-checked', lbs ? 'true' : 'false');
    kgLabel.classList.toggle('active', !lbs);
    lbsLabel.classList.toggle('active', lbs);
  };
  updateUnitUI();
  toggle.onclick = () => {
    set(UNIT_KEY, isLbs() ? 'kg' : 'lbs');
    updateUnitUI();
    renderHome(); // every read surface re-renders in the new unit
    if (activeWorkout) renderSetLog(); // update active workout display if any
  };

  // Sync / auth section
  const syncSection = document.getElementById('prof-sync-section');
  if (currentUser) {
    // The login email is internal (synthetic) — only ever show the username.
    const displayId = (currentUser.email || '').split('@')[0];
    syncSection.innerHTML = `
      <div class="prof-label">ACCOUNT</div>
      <div class="prof-sync-row">
        <span class="prof-sync-label">Signed in as <strong>${displayId}</strong></span>
        <button class="prof-sync-btn danger" id="prof-signout-btn">Sign out</button>
      </div>
      <button class="prof-delete-link" id="prof-delete-btn">Delete account</button>
    `;
    document
      .getElementById('prof-signout-btn')
      .addEventListener('click', async () => {
        await signOut();
        renderProfilePane();
        renderDataNotice();
      });
    document
      .getElementById('prof-delete-btn')
      .addEventListener('click', openDeleteAccountConfirm);
  } else if (isConfigured) {
    syncSection.innerHTML = `
      <div class="prof-label">ACCOUNT</div>
      <div class="prof-sync-row">
        <span class="prof-sync-label">Data saved on this device only</span>
        <button class="prof-sync-btn" id="prof-signin-btn">Sign in →</button>
      </div>
    `;
    document.getElementById('prof-signin-btn').addEventListener('click', () => {
      const u = document.getElementById('np-signin-username');
      if (u && !u.value) u.value = get(NAME_KEY) || '';
      npShowStep('signin');
      document.getElementById('name-prompt').classList.add('open');
      setTimeout(
        () => document.getElementById('np-signin-username')?.focus(),
        120,
      );
    });
  } else {
    syncSection.innerHTML = '';
  }
}

// Name saves as you leave the field — there's no sheet to close anymore.
// ── Update to the latest build (iOS PWA caches linger) ─────────────────────
// Nuclear on purpose: fetch the new SW, drop every cache, unregister, reload.
// localStorage (all training data) is untouched.
// Shared by the Athlete button and the home footer stamp.
async function runHardUpdate(btn) {
  const idle = btn.textContent;
  const settle = (msg) => {
    btn.textContent = msg;
    setTimeout(() => {
      btn.textContent = idle;
      btn.disabled = false;
    }, 2500);
  };
  btn.textContent = 'CHECKING…';
  btn.disabled = true;
  try {
    // 1. Prove the network is reachable and pull a fresh shell FIRST —
    //    never wipe caches while offline (that bricks the app till signal).
    //    Time-boxed: a hanging fetch used to leave the button stuck on
    //    "UPDATING…" forever (his catch, 2026-08-12).
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const probe = await fetch(`/?u=${Date.now()}`, {
      cache: 'reload',
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!probe.ok) throw new Error(`status ${probe.status}`);
    // 2. Already current? Say so and touch nothing — the served shell names
    //    its bundle, and so does the one this page is running.
    const bundleOf = (str) => str?.match(/assets\/index-[\w-]+\.js/)?.[0];
    const served = bundleOf(await probe.text());
    const running = bundleOf(
      [...document.scripts].map((sc) => sc.src).find((src) => bundleOf(src)),
    );
    if (served && running && served === running) {
      settle('UP TO DATE ✓');
      return;
    }
    btn.textContent = 'UPDATING…';
    // 3. Nothing stale survives: caches gone, workers gone.
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    for (const r of regs) {
      try {
        await r.unregister();
      } catch {}
    }
    // 4. Cache-busted navigation — a unique URL cannot be served from the
    //    HTTP cache, so this lands on the newest deploy in one tap. If the
    //    navigation somehow stalls, the watchdog un-sticks the button.
    window.location.replace(`/?u=${Date.now()}`);
    setTimeout(() => settle('TRY AGAIN'), 8000);
  } catch {
    settle('OFFLINE — TRY AGAIN LATER');
  }
}

{
  const stamp = document.getElementById('build-stamp');
  if (stamp)
    stamp.textContent = `${buildStampPretty()} · ${import.meta.env.KILOS_COMMIT || '—'}`;
  document
    .getElementById('btn-check-update')
    ?.addEventListener('click', (e) => runHardUpdate(e.currentTarget));
}

document.getElementById('prof-name-input').addEventListener('change', () => {
  const val = document.getElementById('prof-name-input').value.trim();
  if (val) saveUserName(val);
});

// ── Account deletion (DPA right to erasure) ───────────────────────────────────
function openDeleteAccountConfirm() {
  const status = document.getElementById('delete-status');
  if (status) status.textContent = '';
  document.getElementById('delete-confirm').classList.add('open');
}
document
  .getElementById('btn-delete-no')
  ?.addEventListener('click', () =>
    document.getElementById('delete-confirm').classList.remove('open'),
  );
document
  .getElementById('btn-delete-yes')
  ?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-delete-yes');
    const status = document.getElementById('delete-status');
    btn.disabled = true;
    btn.textContent = 'Deleting…';
    const { error } = await deleteAccount();
    if (error) {
      if (status)
        status.textContent = error.message || 'Could not delete — try again.';
      btn.disabled = false;
      btn.textContent = 'Delete forever';
      return;
    }
    document.getElementById('delete-confirm').classList.remove('open');
    btn.disabled = false;
    btn.textContent = 'Delete forever';
    renderHome();
    renderDataNotice();
    renderProfileBtn();
  });

function renderProfileBtn() {
  // header button retired (settings live inline on the Athlete tab); the
  // name input there is the source of truth now
  const el = document.getElementById('prof-name-input');
  if (el && !el.value) el.value = get(NAME_KEY) || '';
}

// Profile button on home screen → open profile sheet

// ─── BETA WELCOME ─────────────────────────────────────────────────────────────
// Fires once on first ever visit, before name prompt + onboarding.
const BETA_SEEN_KEY = 'kilos-beta-seen';

// (The standalone beta-welcome gate was folded into the start sheet — the
// key stays so upgrading users don't see anything new.)

// ─── FEEDBACK ─────────────────────────────────────────────────────────────────
const fbOverlay = document.getElementById('feedback-sheet');
const fbTextarea = document.getElementById('fb-text');
const fbCount = document.getElementById('fb-count');
const fbStatus = document.getElementById('fb-status');
const fbSend = document.getElementById('fb-send');

function openFeedback(prefill = '') {
  fbTextarea.value = prefill;
  fbCount.textContent = String(prefill.length);
  fbStatus.textContent = '';
  fbStatus.className = 'fb-status';
  fbOverlay.classList.add('open');
  setTimeout(() => fbTextarea.focus(), 280);
}

document
  .getElementById('btn-open-feedback')
  .addEventListener('click', () => openFeedback());

document.getElementById('fb-close').addEventListener('click', () => {
  fbOverlay.classList.remove('open');
});

fbOverlay.addEventListener('click', (e) => {
  if (e.target === fbOverlay) fbOverlay.classList.remove('open');
});

fbTextarea.addEventListener('input', () => {
  fbCount.textContent = fbTextarea.value.length;
});

fbSend.addEventListener('click', async () => {
  const msg = fbTextarea.value.trim();
  if (!msg) return;

  fbSend.disabled = true;
  fbStatus.textContent = 'Sending…';
  fbStatus.className = 'fb-status';

  const formspreeId = import.meta.env.VITE_FORMSPREE_ID;
  let ok = false;

  if (formspreeId) {
    try {
      const res = await fetch(`https://formspree.io/f/${formspreeId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: getUserName() || 'Anonymous',
          message: msg,
          _subject: `KILOS Beta Feedback · ${new Date().toLocaleDateString()}`,
        }),
      });
      ok = res.ok;
    } catch {
      ok = false;
    }
  } else {
    // Not wired up yet — log locally so no silent failure during dev
    console.log('[Feedback]', msg);
    ok = true; // show success so UX isn't broken
  }

  fbSend.disabled = false;
  if (ok) {
    fbStatus.textContent = 'Sent. Thanks.';
    fbStatus.className = 'fb-status ok';
    fbTextarea.value = '';
    fbCount.textContent = '0';
    setTimeout(() => fbOverlay.classList.remove('open'), 1800);
  } else {
    fbStatus.textContent = 'Something went wrong — try again';
    fbStatus.className = 'fb-status err';
  }
});

// ─── COACHES NOTIFY ───────────────────────────────────────────────────────────
document.getElementById('btn-coaches-notify')?.addEventListener('click', () => {
  // Open email to coach intake address
  window.location.href =
    'mailto:gabe@kilostraining.app?subject=Coach%20Inquiry&body=Hi%20Gabe%2C%20I%27m%20interested%20in%20being%20featured%20on%20KILOS.';
});

// ─── INIT ─────────────────────────────────────────────────────────────────────
// Error monitoring first, so anything below is observable (no-op without a DSN).
initMonitoring();

// Global safety net: report uncaught errors. We do NOT take over the screen for
// these — a non-fatal error must never hide a working, mid-workout session.
window.addEventListener('error', (e) => reportError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));

// A friendly, reassuring crash screen — shown ONLY if the app fails to boot.
// Because writes are localStorage-first, the user's last session is safe, so
// the message leads with that and offers a one-tap reload.
function showCrashScreen(err) {
  reportError(err, { phase: 'boot' });
  if (document.getElementById('kilos-crash')) return;
  const el = document.createElement('div');
  el.id = 'kilos-crash';
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <div class="kc-inner">
      <div class="kc-title">SOMETHING BROKE.</div>
      <p class="kc-body">Your last workout is saved on this device — nothing was
        lost. Reload to pick up where you left off.</p>
      <button class="kc-reload" id="kc-reload">Reload</button>
      <button class="kc-fresh" id="kc-fresh">Start fresh — your history is safe</button>
    </div>`;
  document.body.appendChild(el);
  document
    .getElementById('kc-reload')
    .addEventListener('click', () => window.location.reload());
  document.getElementById('kc-fresh').addEventListener('click', () => {
    try {
      localStorage.removeItem(ACTIVE_STATE_KEY);
      localStorage.removeItem(REHAB_STATE_KEY);
    } catch {}
    window.location.reload();
  });
}

// Restore in-progress workout from localStorage (task #1). Wrapped so a boot
// failure shows the recovery screen instead of a blank/half-rendered app.
let bootLoadOK = false;
try {
  const restored = loadActiveState();
  bootLoadOK = true; // loading the snapshot itself didn't throw
  if (restored) {
    renderHome(); // update Resume button + streak
    renderActiveScreen(); // rebuild active workout UI
    restoreTimer(); // resume the rest/work countdown, fast-forwarded by elapsed time
  }
  renderHome();
  renderCoaches();
  renderProfileBtn();
  sessionStorage.removeItem('kilos-boot-retry'); // clean boot → arm the retry again
} catch (err) {
  // Self-heal, but only sacrifice the saved session when LOADING the snapshot is
  // what failed (the usual culprit after a schema change). If it loaded fine and
  // a later render threw, the session is valid — a mid-workout session must
  // survive an unrelated bug, so keep it and show the recovery screen (which
  // reloads without discarding anything).
  let retrying = false;
  try {
    if (!bootLoadOK && !sessionStorage.getItem('kilos-boot-retry')) {
      sessionStorage.setItem('kilos-boot-retry', '1');
      const snap = localStorage.getItem(ACTIVE_STATE_KEY);
      if (snap != null) {
        localStorage.setItem(`${ACTIVE_STATE_KEY}-bak`, snap);
        localStorage.removeItem(ACTIVE_STATE_KEY);
      }
      retrying = true;
      window.location.reload();
    }
  } catch {}
  if (!retrying) showCrashScreen(err);
  throw err; // still surface it to monitoring / console
}

// Belt-and-suspenders session flush: the instant the page is hidden or torn
// down, snapshot the live session. iOS can reclaim a backgrounded tab with no
// further JS, so this is the last safe moment. saveActiveState() is a synchronous
// localStorage write (never a network call), so it's safe here and can't lose a
// mutation that some handler forgot to persist.
window.addEventListener('pagehide', () => {
  if (activeWorkout) saveActiveState();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && activeWorkout) saveActiveState();
});

// Active placeholder → go home
document
  .getElementById('ap-go-home')
  ?.addEventListener('click', () => goScreen('home'));

// ─── FIRST-RUN FLOW ───────────────────────────────────────────────────────────
// New user:      Beta announcement → Name prompt → Equipment onboarding
// Returning user: all skipped (beta-seen + name already saved)
function runPostNameFlow() {
  const profile = getProfile();
  // Only open onboarding for true first-timers — not returning users who happened
  // to clear a single key or have a partial profile from an older app version.
  if (!profile.setupComplete && !profile.equipmentTier) openOnboarding();

  // ── Coach / preview workout launch ────────────────────────────────────────
  // Coach preview pages write a workout to this key before redirecting here.
  // We pick it up after the name/onboarding flow so the experience is clean.
  const pending = localStorage.getItem('kilos-launch-workout');
  if (pending) {
    localStorage.removeItem('kilos-launch-workout');
    try {
      const { name, cfData } = JSON.parse(pending);
      if (name && cfData) {
        // Small delay so any overlays have time to settle
        setTimeout(() => beginCFWorkout(name, cfData), 400);
      }
    } catch {
      /* malformed — ignore */
    }
  }
}

setTimeout(() => {
  // One gate, maximum: the beta letter folded into the start sheet's footer
  // note — Strong/Hevy let you log first, and so do we.
  if (!get(BETA_SEEN_KEY)) set(BETA_SEEN_KEY, true);
  requireName(runPostNameFlow);
}, 300);

// ─── OFFLINE SYNC RETRY ───────────────────────────────────────────────────────
// If a push failed while offline, retry silently when the network comes back.
// Also retry once on startup in case the last session ended offline.
async function retrySyncIfNeeded() {
  if (hasPendingSync()) {
    // Retry as a PULL+merge, never a blind push: pullAndMerge reads the cloud,
    // folds it into local (union — no loss), restores the profile if this was a
    // failed sign-in pull, then pushes the merged result. A bare pushData here
    // would overwrite the cloud backup after a failed pull (the old blocker).
    await pullAndMerge();
    rhAdoptCloudSession();
    renderDataNotice(); // refresh sync status label
  }
}

window.addEventListener('online', () => {
  retrySyncIfNeeded();
});

// Startup retry (async, non-blocking — runs after init)
setTimeout(retrySyncIfNeeded, 2000);

// ── iOS standalone paints the status-bar strip with theme-color ──────────────
// Keep it matched to the surface on screen, or Home wears a black slab over
// its cream hero. Watched, not wired: any surface toggling 'open'/'active'
// re-syncs automatically.
function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const CREAM = '#f0eeea';
  const DARK = '#0d0d0d';
  let color = DARK;
  if (
    document.getElementById('rehab-player')?.classList.contains('open') ||
    document.getElementById('workout-summary')?.classList.contains('open')
  ) {
    color = DARK;
  } else {
    const overlay = document.querySelector('.page-overlay.open');
    if (overlay) color = overlay.id === 'session-preview' ? CREAM : DARK;
    else
      color =
        document.querySelector('.screen.active')?.id === 'home' ? CREAM : DARK;
  }
  if (meta.getAttribute('content') !== color) {
    meta.setAttribute('content', color);
  }
}
// The tab bar belongs only to the five top-level tab screens. It's hidden for
// the active workout AND for any full-screen page/player: #screens owns its own
// stacking context (z-index:1) while the fixed nav sits at z-index:100, so a
// page-overlay opened over a tab screen would otherwise let the nav bleed across
// its bottom (PROGRAM, session preview, etc.). One rule, uniform everywhere.
function syncNavVisibility() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const onActive = document.querySelector('.screen.active')?.id === 'active';
  const overlayOpen =
    !!document.querySelector('.page-overlay.open') ||
    !!document.getElementById('rehab-player')?.classList.contains('open') ||
    !!document.getElementById('workout-summary')?.classList.contains('open');
  nav.classList.toggle('nav-hidden', onActive || overlayOpen);
  // Why it's hidden matters on a laptop. Mid-session the nav goes away on every
  // size — the workout owns the screen. For an overlay it only goes away
  // because the floating pill would bleed across the page; the left rail sits
  // BESIDE the canvas and never overlaps it, so the rail stays. See the
  // `.nav-hidden-overlay` rule in the ≥1000px block.
  nav.classList.toggle('nav-hidden-overlay', !onActive && overlayOpen);
}
function syncChrome() {
  syncThemeColor();
  syncNavVisibility();
}
{
  const tcObserver = new MutationObserver(syncChrome);
  for (const el of [
    document.getElementById('rehab-player'),
    document.getElementById('workout-summary'),
    ...document.querySelectorAll('.page-overlay'),
    ...document.querySelectorAll('.screen'),
  ]) {
    if (el) {
      tcObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
    }
  }
  syncChrome();
}
