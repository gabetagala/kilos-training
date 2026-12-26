// COMING BACK — what the gap since the last session means for today.
// Pure, no DOM, no storage. Unit-tested in tests/unit/comeback.test.js.
//
// His question, 2026-09-23: "if I haven't worked out in days, what should I
// do? if I skipped a day or two, what do I do?" Until now the app answered
// neither — it served the same day whether he trained yesterday or a month
// ago, and left the judgement to him at exactly the moment judgement is
// worst: tired, behind, and looking at a forty-minute session.
//
// THE FIRST RULE IS THE ONE PEOPLE GET WRONG: you never make up a missed
// session. Doubling up repays a debt that doesn't exist and buys fatigue
// with it. A missed Monday is gone; today is today. So a short gap changes
// NOTHING about the prescription — it only gets a sentence saying so,
// because the instinct to catch up is what actually does the damage.
//
// The thresholds below are where the evidence changes, not round numbers:
//
//   2 days   — inside every normal week. Say "nothing to make up", prescribe
//              today as written.
//   3–6 days — no measurable detraining yet (strength and muscle hold for
//              ~3 weeks: McMaster 2013, Ogasawara 2013). Loads stay.
//   7–13 days — conditioning starts to move (VO2max and work capacity fall
//              4–14% in 2–4 weeks: Mujika & Padilla 2000) while strength
//              hasn't. Loads HOLD: the last weights, no increase today.
//   14+ days — a fortnight out is not a bad week, it's a broken block. The
//              honest move is to restart it rather than carry on counting
//              weeks nobody trained.
//
// THE FULL WORKOUT ALWAYS LEADS (2026-12-26, his call: "make it my full
// workout right away — I can be the one to taper in"). A gap used to lead
// with the short version and take ~10% off the anchor. Now it only informs:
// tapering — the short version, a lighter weight — is his to choose.
export const GAP_NOTE = 3;
export const GAP_HOLD = 7;
export const GAP_RESTART = 14;

const DAY_MS = 86400000;
const midnight = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

/**
 * Whole days between the last session and today, counted in CALENDAR days:
 * training at 6am yesterday and 9pm today is one day, not two. Null when
 * there's no history to measure from.
 */
export function daysSince(lastISO, now = new Date()) {
  if (!lastISO) return null;
  const last = midnight(new Date(lastISO));
  if (Number.isNaN(last.getTime())) return null;
  return Math.max(0, Math.round((midnight(now) - last) / DAY_MS));
}

/**
 * What the gap means for today. It never changes the session: `holdLoad` only
 * stops the app from asking for MORE weight than last time.
 *   level: 'none' | 'carry-on' | 'back' | 'hold' | 'restart'
 */
export function comebackAdvice(days) {
  if (days == null || days < 2)
    return { level: 'none', holdLoad: false };
  const off = `${days} days off`;
  if (days >= GAP_RESTART) {
    return {
      level: 'restart',
      holdLoad: true,
      headline: off,
      note: 'Full workout, last weights. Go lighter or tap Short if you want to ease in. The block is worth restarting at week 1.',
    };
  }
  if (days >= GAP_HOLD) {
    return {
      level: 'hold',
      holdLoad: true,
      headline: off,
      note: 'Full workout, last weights — no increases today. Go lighter or tap Short if you want to ease in.',
    };
  }
  if (days >= GAP_NOTE) {
    return {
      level: 'back',
      holdLoad: false,
      headline: off,
      note: 'Full workout, same weights — nothing has gone anywhere yet.',
    };
  }
  return {
    level: 'carry-on',
    holdLoad: false,
    headline: off,
    note: 'Nothing to make up — today is today. Do it as written.',
  };
}

/** The date of the most recent session that counts as training. */
export function lastSessionDate(history = []) {
  let best = null;
  for (const h of history) {
    if (!h?.date) continue;
    const t = new Date(h.date).getTime();
    if (Number.isNaN(t)) continue;
    if (best == null || t > best) best = t;
  }
  return best == null ? null : new Date(best).toISOString();
}
