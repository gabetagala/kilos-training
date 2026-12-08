import { expect, test } from '@playwright/test';
import { dismissOnboarding } from './helpers.js';

// THE RAMP (2026-09-21): a block that kept counting through weeks nobody
// trained gets restarted from the banner — two easy weeks, then a fresh
// week 1. These run in the real browser because the restart touches
// everything the day is built from: the banner, the calendar, the piece
// rounds, the finisher, and the crash-restore fingerprint.

async function setup(page, weeksAgo) {
  await page.addInitScript((w) => {
    const m = new Date();
    m.setHours(0, 0, 0, 0);
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7) - w * 7);
    localStorage.setItem('kilos-block-start', JSON.stringify(m.toISOString()));
    localStorage.setItem('kilos-block-seed-v2', 'true');
  }, weeksAgo);
  await page.goto('/');
  await dismissOnboarding(page);
  await page.locator('.nav-btn[data-screen="train"]').click();
  await page.locator('#btn-rehab-open').click();
}

// the deload button shares the restart button's styling class (2026-10-10)
const restartBtn = (page) => page.locator('.blk-restart-open:not(.blk-deload-on)');

async function restart(page) {
  await restartBtn(page).click();
  await expect(page.locator('.blk-restart')).toContainText(
    'Your history, PRs and weights stay',
  );
  await page.locator('.blk-restart-yes').click();
  await expect(page.locator('.blk-name')).toHaveText('RAMP-UP · WK 1/2');
}

test('restart from week 7: two ramp weeks, then a fresh week 1', async ({
  page,
}) => {
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 375, height: 812 });
  await setup(page, 6);
  await expect(page.locator('.blk-name')).toHaveText('BLOCK 01 · WK 7/12');

  // cancelling changes nothing
  await restartBtn(page).click();
  await page.locator('.blk-restart-no').click();
  await expect(page.locator('.blk-name')).toHaveText('BLOCK 01 · WK 7/12');

  await restart(page);
  const rec = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('kilos-block')),
  );
  expect(rec.ramp).toBe(2);
  expect(new Date(rec.start).getDay()).toBe(1); // week 1 is a Monday

  // the calendar lists the ramp above week 1 and opens on this week
  await expect(page.locator('.cal-week.cal-now .cal-wk')).toHaveText('RAMP 1');
  await expect(page.locator('.cal-week.cal-now')).toContainText(
    'two rounds a piece',
  );
  await expect(page.locator('.cal-week.cal-now .cal-days')).not.toContainText(
    'Finisher',
  );
  await page.locator('#block-banner').screenshot({
    path: 'test-results/ramp-banner.png',
  });

  const overflow = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('#rehab-page *')) {
      if (
        el.scrollWidth > el.clientWidth + 2 &&
        getComputedStyle(el).overflowX === 'visible'
      )
        bad.push(el.id || el.className || el.tagName);
    }
    return bad.slice(0, 5);
  });
  expect(overflow).toEqual([]);
  expect(errors).toEqual([]);
});

test('a ramp lift day: anchor one set down, piece at two rounds, and a refresh restores it', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await setup(page, 6);
  await restart(page);

  await page.locator('[data-d40="d40-a1"]').click();
  // a Good morning, so the ramp shapes the full day (an unchecked one also
  // drops the ballistic push-ups, which would muddle what the ramp did)
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  // skip through the anchor into the piece — and stop there: the ramp day
  // is short enough that skipping blindly runs off the end of it
  // Round 3 order: warm-up → pull-up anchor (an EMOM 8 of clusters since
  // 2026-11-16, laterals on the even minutes → SIX minutes in ramp 1: one
  // set's worth short, three lateral sets) → RDL ramp → Hinge & Calf (3
  // rounds → ONE in ramp 1) → Wings (3 rounds → ONE in ramp 1: ramp 1 is
  // two rounds short). 2026-12-02: the Hinge (the RDL alone, E2:30) and
  // Wings (row + push-ups) run on clocks, so their metas count minutes.
  // The four-week loop (2026-12-02) picks Monday's piece by the calendar —
  // Wings, Row & Release, Clap & Row or Wings Ladder — so stop at whichever
  // one this ramp week serves
  const PIECE = /WINGS|ROW & RELEASE|CLAP & ROW/;
  const metas = [];
  for (let i = 0; i < 60; i++) {
    const head = (await page.locator('#rp-session-name').textContent()) || '';
    const m = (await page.locator('#rp-meta').textContent()) || '';
    metas.push(m);
    if (PIECE.test(head) && /ROUND 1 OF/.test(m)) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-session-name')).toContainText(PIECE);
  const all = metas.join(' | ');
  console.log('RAMP METAS:', all.slice(0, 600));
  expect(all).toContain('MIN 1 OF 6'); // pull-ups: 6 minutes, not 8
  expect(all).not.toContain('MIN 7 OF');
  expect(all).toContain('PAIR · ROUND 6 OF 6'); // the pair on the even minutes
  expect(all).not.toContain('OF 5');
  // the Hinge ramps from three rounds to one — and the RDL keeps its own
  // effort target on the way
  expect(all).toContain('2–3 LEFT · MIN 1 OF 1 · ROUND 1 OF 1');
  // the piece: one round, not three (the three-set cap, 2026-11-10; ramp 1
  // is two rounds short, never below one)
  expect(metas.at(-1)).toContain('ROUND 1 OF 1');

  expect(errors).toEqual([]);

  // crash-safety: the same run comes back after a refresh, not salvaged.
  // (A reload mid-session aborts the voice-clip prefetch, which WebKit
  // reports as page errors — pre-existing and harmless, so errors are
  // asserted BEFORE the reload.)
  await page.reload();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await expect(page.locator('#rp-meta')).not.toHaveText('');
  const hist = await page.evaluate(
    () => JSON.parse(localStorage.getItem('workoutHistory') || '[]').length,
  );
  expect(hist).toBe(0); // nothing got salvaged as "interrupted"
});

// A ramp Back & Hips day is the openers, the core holds (as written — a ramp
// never shapes them), the back extension and the folds — and since round 4
// the PUMPS too, shaped down like any piece. The carry and Saturday's scored
// finisher still wait for week 1.
test('a ramp rehab day keeps the pumps shaped down — no carry, no scored finisher', async ({
  page,
}) => {
  await setup(page, 6);
  await restart(page);
  await page.locator('#rehab-session-list [data-rehab="daily"]').click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  const ov = page.locator('#rpo-list');
  await expect(ov).toContainText('Elephant Walk');
  await expect(ov).toContainText('Hollow Hold');
  await expect(ov).toContainText('Side Plank');
  await expect(ov).not.toContainText('McGill Curl-Up');
  await expect(ov).not.toContainText(
    /Farmer Carry|Suitcase Carry|Sprints:|The (Redline|Sprint|Climb)|Death by/,
  );
  // whichever pump day the card serves, it runs fewer rounds than written
  const txt = (await ov.textContent())?.replace(/\s+/g, ' ') || '';
  const pumps = [...txt.matchAll(/(Arms & Delts) SETS · (\d) rounds/g)];
  // Tuesday's is the only pump since Thursday became a rest day (2026-11-10)
  const FULL = { 'Arms & Delts': 3 };
  for (const [, name, n] of pumps) expect(Number(n), name).toBeLessThan(FULL[name]);
});
