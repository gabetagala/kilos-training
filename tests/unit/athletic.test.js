import { describe, expect, it } from 'vitest';
import { applyFormats, applyPhase, phaseOf } from '../../src/workout/block.js';
import { getProgramSession } from '../../src/workout/program.js';
import { buildStepQueue } from '../../src/workout/rehab.js';

// THE ATHLETIC SWAPS (2026-12-26)
const queue = (id, w, swaps = {}) =>
  buildStepQueue(
    applyFormats(applyPhase(getProgramSession(id), phaseOf(w)), w),
    swaps,
    w - 1,
  ).filter((s) => s.kind === 'work');
const sets = (q, ex) => q.filter((s) => s.exId === ex && s.countsAsSet).length;

describe('the athletic swaps', () => {
  it('serves each one on its weeks, three sets, all block', () => {
    for (let w = 1; w <= 12; w++) {
      const k = (w - 1) % 4;
      expect(sets(queue('d40-c1', w), 'single-leg-box-squat'), `wk${w}`).toBe(k % 2 ? 3 : 0);
      expect(sets(queue('d40-tue', w), 'pike-pushup'), `wk${w}`).toBe(k % 2 ? 0 : 3);
      for (const id of ['d40-tue', 'd40-thu'])
        expect(queue(id, w).filter((s) => s.exId === 'bear-crawl'), `${id} wk${w}`).toHaveLength(1);
    }
  });

  it('Monday pulls fast for two minutes, then crisp threes', () => {
    const pulls = queue('d40-a1', 1).filter((s) => s.exId === 'pull-up-bw');
    expect(pulls.map((s) => /^FAST minute/.test(s.cueNote))).toEqual([
      true, true, false, false, false, false, false, false,
    ]);
    // swapped to the pulldown, the fast-pull cue goes with the pull-ups
    const down = queue('d40-a1', 1, { 'pull-up-bw': 'lat-pulldown' }).filter((s) => s.anchor);
    expect(down.some((s) => /FAST/.test(s.cueNote || ''))).toBe(false);
  });

  it('archer push-ups are a Swap on Monday only, five a side every round', () => {
    const swap = { 'elevated-pushup': 'archer-pushup' };
    for (const w of [1, 4]) {
      const q = queue('d40-a1', w, swap).filter((s) => s.exId === 'archer-pushup');
      expect(q.map((s) => s.reps), `wk${w}`).toEqual(['5/side', '5/side', '5/side']);
      expect(q.every((s) => !s.logWeight)).toBe(true);
    }
    expect(sets(queue('d40-tue', 1, swap), 'archer-pushup')).toBe(0);
  });
});
