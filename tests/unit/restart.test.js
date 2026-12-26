import { describe, expect, it } from 'vitest';
import {
  blockState,
  effectiveStart,
  newerBlock,
  restartStartISO,
} from '../../src/workout/block.js';
import { easedWeight } from '../../src/workout/progression.js';

// NO RAMP (2026-12-26, his call): a restart is week 1, full sessions at once.
const ymd = (iso) => {
  const d = new Date(iso);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
};

describe('restarting the block', () => {
  it('Mon–Thu: week 1 is this week', () => {
    for (const day of ['2026-09-21T08:00:00', '2026-09-24T20:00:00']) {
      const start = restartStartISO(new Date(day));
      expect(ymd(start)).toBe('2026-9-21');
      expect(blockState(start, new Date(day)).week).toBe(1);
    }
  });
  it('Fri–Sun: week 1 is next Monday, so it is a real week', () => {
    for (const day of ['2026-09-25T08:00:00', '2026-09-27T20:00:00']) {
      expect(ymd(restartStartISO(new Date(day)))).toBe('2026-9-28');
    }
  });
});

describe('a block record written before the ramp was removed', () => {
  const rec = (start, setAt, ramp = 2) => ({
    start: new Date(`${start}T00:00:00`).toISOString(),
    setAt: new Date(`${setAt}T09:00:00`).toISOString(),
    ramp,
  });
  it('still ramping → week 1 on Monday 28 December', () => {
    for (const r of [
      rec('2027-01-04', '2026-12-21'),
      rec('2027-01-11', '2026-12-26'),
    ]) {
      expect(ymd(effectiveStart(r))).toBe('2026-12-28');
    }
  });
  it('already past its ramp → its start never moves', () => {
    const r = rec('2026-10-05', '2026-09-21');
    expect(ymd(effectiveStart(r))).toBe('2026-10-5');
    const done = rec('2026-12-28', '2026-12-14');
    expect(ymd(effectiveStart(done))).toBe('2026-12-28');
  });
  it('a later restart from an old copy of the app loses its ramp too', () => {
    expect(ymd(effectiveStart(rec('2027-03-22', '2027-03-08')))).toBe('2027-3-8');
  });
  it('a record without a ramp, or none at all, passes through', () => {
    const r = rec('2027-02-01', '2027-02-01', 0);
    expect(effectiveStart(r)).toBe(r.start);
    expect(effectiveStart(null)).toBe(null);
  });
});

describe('eased load target (amber and deload days)', () => {
  it('eases ~10% under the last weight, on a loadable 2.5', () => {
    expect(easedWeight([{ weight: '80', reps: '5' }])).toBe(72.5);
    expect(easedWeight([{ weight: 60 }, { weight: 62.5 }])).toBe(57.5);
    expect(easedWeight([{ weight: 1 }])).toBe(null);
    expect(easedWeight([{ weight: 0 }])).toBe(null);
    expect(easedWeight(null)).toBe(null);
  });
});

describe('restart sync', () => {
  const a = { start: '2026-08-10T00:00:00.000Z', setAt: '2026-08-07T10:00:00Z' };
  const b = { start: '2026-09-21T00:00:00.000Z', setAt: '2026-09-21T08:00:00Z' };
  it('the newest restart wins, whichever side it is on', () => {
    expect(newerBlock(a, b)).toBe(b);
    expect(newerBlock(b, a)).toBe(b);
  });
  it('is null-safe', () => {
    expect(newerBlock(null, b)).toBe(b);
    expect(newerBlock(b, null)).toBe(b);
    expect(newerBlock(null, null)).toBe(null);
  });
});
