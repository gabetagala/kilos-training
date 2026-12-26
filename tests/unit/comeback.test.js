import { describe, expect, it } from 'vitest';
import {
  comebackAdvice,
  daysSince,
  GAP_HOLD,
  GAP_NOTE,
  GAP_RESTART,
  lastSessionDate,
} from '../../src/workout/comeback.js';

const at = (iso) => new Date(iso);

describe('daysSince', () => {
  it('counts calendar days, not elapsed hours', () => {
    // 6am yesterday → 9pm today is ONE day off, not two
    expect(
      daysSince('2026-09-22T06:00:00', at('2026-09-23T21:00:00')),
    ).toBe(1);
    expect(daysSince('2026-09-23T05:00:00', at('2026-09-23T23:00:00'))).toBe(0);
    expect(daysSince('2026-09-09T18:00:00', at('2026-09-23T07:00:00'))).toBe(14);
  });

  it('is null-safe and never negative', () => {
    expect(daysSince(null)).toBe(null);
    expect(daysSince('not a date')).toBe(null);
    expect(daysSince('2026-09-25T06:00:00', at('2026-09-23T06:00:00'))).toBe(0);
  });
});

describe('comebackAdvice', () => {
  it('says nothing at all for a normal week', () => {
    for (const d of [null, 0, 1]) {
      expect(comebackAdvice(d)).toMatchObject({ level: 'none', holdLoad: false });
    }
  });

  it('never prescribes making up a missed session', () => {
    const a = comebackAdvice(2);
    expect(a.level).toBe('carry-on');
    expect(a.note).toMatch(/nothing to make up/i);
  });

  // 2026-12-26, his call: the full workout always leads; tapering is his
  it('never asks for less than the full workout, whatever the gap', () => {
    for (let d = 0; d <= 60; d++) expect(comebackAdvice(d)).not.toHaveProperty('dose');
    expect(comebackAdvice(GAP_NOTE)).toMatchObject({ level: 'back', holdLoad: false });
    expect(comebackAdvice(6).level).toBe('back');
  });

  it('holds the loads — no increase — from a week off', () => {
    expect(comebackAdvice(GAP_HOLD)).toMatchObject({ level: 'hold', holdLoad: true });
    expect(comebackAdvice(13).level).toBe('hold');
  });

  it('points at a restart from a fortnight off', () => {
    const a = comebackAdvice(GAP_RESTART);
    expect(a).toMatchObject({ level: 'restart', holdLoad: true });
    expect(a.note).toMatch(/restart/i);
    expect(comebackAdvice(90).level).toBe('restart');
  });

  it('escalates monotonically — more days off is never lighter advice', () => {
    const rank = { none: 0, 'carry-on': 1, back: 2, hold: 3, restart: 4 };
    let last = 0;
    for (let d = 0; d <= 40; d++) {
      const r = rank[comebackAdvice(d).level];
      expect(r).toBeGreaterThanOrEqual(last);
      last = r;
    }
  });

  it('always carries the headline and note it advises with', () => {
    for (const d of [2, 3, 7, 14]) {
      const a = comebackAdvice(d);
      expect(a.headline).toBe(`${d} days off`);
      expect(a.note.length).toBeGreaterThan(10);
    }
  });
});

describe('lastSessionDate', () => {
  it('finds the most recent session whatever the order', () => {
    const h = [
      { date: '2026-09-01T08:00:00.000Z' },
      { date: '2026-09-20T08:00:00.000Z' },
      { date: '2026-09-10T08:00:00.000Z' },
    ];
    expect(lastSessionDate(h)).toBe(new Date('2026-09-20T08:00:00.000Z').toISOString());
  });

  it('counts a salvaged partial as training — he showed up', () => {
    const h = [
      { date: '2026-09-01T08:00:00.000Z' },
      { date: '2026-09-22T08:00:00.000Z', interrupted: true },
    ];
    expect(daysSince(lastSessionDate(h), at('2026-09-23T08:00:00'))).toBe(1);
  });

  it('survives junk and emptiness', () => {
    expect(lastSessionDate([])).toBe(null);
    expect(lastSessionDate()).toBe(null);
    expect(lastSessionDate([{}, { date: 'nope' }])).toBe(null);
  });
});
