import { expect, test } from '@playwright/test';
import { dismissOnboarding, checkInGood } from './helpers.js';

// QA round: an unanswered back check serves the lighter 'unchecked' dose —
// these specs exercise the full session, so today's check is GOOD
test.beforeEach(async ({ page }) => {
  await checkInGood(page);
});

// Since 2026-10-10 Wednesday's Power piece was the lift day's non-anchor
// EMOM read here. 2026-12-02: the power block left (the 30-minute day), and
// Thursday's Back EMOM is the loaded EMOM these read — pulldown, row, Y-raise,
// hammer curl, band lateral, a station a minute, three rounds.
// What has to hold wherever an EMOM runs: a metcon reads as ONE workout,
// an EMOM minute can show a clock and a load at the same time, and a minute
// that runs out logs its set by itself — a logged set is never lost.

async function openHalf(page, id) {
  await page.locator('.nav-btn[data-screen="train"]').click();
  await page.locator('#btn-rehab-open').click();
  await page.locator(`[data-d40="${id}"]`).click();
  await page.locator('#sp-start').click(); // preview first, then Start
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
}

async function skipTo(page, pred, max) {
  for (let i = 0; i < max; i++) {
    if (await pred()) return;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
}

const atPower = (page) => async () =>
  !!(await page.locator('#rp-session-name').textContent())?.startsWith('BACK EMOM');

test('an EMOM minute shows the piece, a running clock AND a weight row', async ({
  page,
}) => {
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await dismissOnboarding(page);
  await openHalf(page, 'd40-thu');

  // the anchor comes first on Thursday — an EMOM too, and it DOES offer its
  // swap (strict pull-up → lat pulldown), so the icon is on. Its two-minute
  // clock reads E2M
  await skipTo(
    page,
    async () =>
      !!(await page.locator('#rp-session-name').textContent())?.startsWith('THE ANCHOR'),
    20,
  );
  await expect(page.locator('#rp-session-name')).toContainText('THE ANCHOR · E2M');
  await expect(page.locator('#rp-swap')).toBeVisible();

  await skipTo(page, atPower(page), 40);
  // the header becomes the PIECE — these minutes are one workout, not 15 items
  await expect(page.locator('#rp-session-name')).toContainText('BACK EMOM · EMOM 15');
  await expect(page.locator('#rp-meta')).toContainText('MIN 1 OF 15');
  // minute 1 is the pulldown: a loaded lift on the clock — both at once, the
  // clock runs the piece and the weight row sets the load
  await expect(page.locator('#rp-exname')).toHaveText('Lat Pulldown');
  await expect(page.locator('#rp-meta')).toContainText('×10');
  // the NEXT station shows during the minute so the transition needs no memory
  await expect(page.locator('#rp-next')).toContainText('NEXT · CHEST-SUPPORTED DB ROW');
  await expect(page.locator('#rp-clock')).toBeVisible();
  await expect(page.locator('#rp-lift .rp-weight-row')).toBeVisible();
  // no station in the piece has a sanctioned swap — the header icon stays off
  await expect(page.locator('#rp-swap')).toBeHidden();

  // minute 2, the row: the same — clock and load
  await page.locator('#rp-skip').click();
  await expect(page.locator('#rp-meta')).toContainText('MIN 2 OF 15');
  await expect(page.locator('#rp-exname')).toHaveText('Chest-Supported DB Row');
  await expect(page.locator('#rp-meta')).toContainText('×10');
  await expect(page.locator('#rp-clock')).toBeVisible();
  await expect(page.locator('#rp-lift .rp-weight-row')).toBeVisible();
  await expect(page.locator('#rp-time')).toHaveText('1:00');
  await expect(page.locator('#rp-swap')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the overview lists a piece as one row, not as its minutes', async ({
  page,
}) => {
  await page.goto('/');
  await dismissOnboarding(page);
  await openHalf(page, 'd40-thu');
  await page.locator('#rp-overview-btn').click();
  const rows = page.locator('#rpo-list');
  await expect(rows).toContainText('Back EMOM');
  await expect(rows).toContainText('EMOM 15 · 3 rounds');
});

// 2026-12-02: Wednesday — a superset is one row too (its name, its week's
// format, its moves), and no power lift is left on it
test('Wednesday\'s overview: the step-ups superset is one row; no power lifts', async ({
  page,
}) => {
  await page.goto('/');
  await dismissOnboarding(page);
  await openHalf(page, 'd40-b1');
  await page.locator('#rp-overview-btn').click();
  const rows = page.locator('#rpo-list');
  await expect(rows).toContainText('Step-Up & Curl');
  await expect(rows).toContainText('Box Step-Up');
  await expect(rows).toContainText('Cable Leg Curl'); // no sliders — the cable
  // DBs at the sides: no second front-rack exercise on squat day
  await expect(rows).not.toContainText('Front-Rack');
  // the week's metcon closes the day (week 1: the four-minute AMRAP)
  await expect(rows).toContainText('Four');
  await expect(rows).not.toContainText(/Hang Power Clean|Push Press|Broad Jump|Pogo Hop|Power Snatch/);
});

// SLOW (~70s) on purpose: the only honest way to prove the auto-log is to let
// a real interval expire. The clock owns the pace in an EMOM, so a set that
// needed a tap would either stall the piece or be lost — and losing a logged
// set is the one thing this app must never do.
test('an EMOM minute logs itself when the interval runs out', async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await dismissOnboarding(page);
  await openHalf(page, 'd40-thu');
  await skipTo(page, atPower(page), 40);
  await expect(page.locator('#rp-meta')).toContainText('MIN 1 OF 15');
  // minute 2 — the chest-supported row, loaded
  await page.locator('#rp-skip').click();
  await expect(page.locator('#rp-meta')).toContainText('MIN 2 OF 15');

  await page.evaluate(() => localStorage.removeItem('kilos-guided-weights'));
  // rp-play TOGGLES — clicking an already-running clock would pause it
  if (await page.locator('#rp-play-icon').isVisible()) {
    await page.locator('#rp-play').click();
  }
  await expect(page.locator('#rp-meta')).toContainText('MIN 3 OF 15', {
    timeout: 70000,
  });

  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('kilos-guided-weights') || '{}'),
  );
  expect(Object.keys(saved)).toContain('chest-supported-row');
  expect(errors).toEqual([]);
});

// 2026-10-20: the broad jump left Wednesday (his call). The post-session
// BEST BROAD JUMP prompt is Friday's (it kept its jumps, 2026-11-03) — so a
// Wednesday must finish without ever asking for a jump, and log none.
// 2026-12-02: read on its front squat sets (the power block left).
test('a Wednesday never asks for a broad jump', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await dismissOnboarding(page);
  await openHalf(page, 'd40-b1');
  await skipTo(
    page,
    async () => /SET 1 OF 3/.test((await page.locator('#rp-meta').textContent()) || ''),
    40,
  );
  await expect(page.locator('#rp-meta')).toContainText('SET 1 OF 3');
  // three working sets, each logged as it is skipped
  for (let i = 0; i < 3; i++) {
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await page.locator('#rp-overview-btn').click();
  await page.locator('#rpo-finish').click();
  await page.locator('#btn-rhfinish-yes').click();
  // the prompt used to queue at 800 ms — give it well past that
  await page.waitForTimeout(1500);
  await expect(page.locator('#bm-score-title')).not.toHaveText(/BROAD JUMP/);
  const entry = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('workoutHistory') || '[]').findLast(
      (h) => h.programId === 'd40-b1',
    ),
  );
  expect(entry, 'the Wednesday was logged').toBeTruthy();
  expect(entry.broadJump).toBeUndefined();
  expect(errors).toEqual([]);
});

// …and a Friday that ran its jumps asks once, and logs the answer on that
// session — the Broad Jump row on the block card reads it
test('a Friday that ran its jumps asks for the best broad jump and logs it', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await dismissOnboarding(page);
  await openHalf(page, 'd40-c1');
  const atJumps = async () =>
    !!(await page.locator('#rp-session-name').textContent())?.startsWith('JUMPS');
  await skipTo(page, atJumps, 40);
  expect(await atJumps(), 'reached the Jumps EMOM').toBe(true);
  // every jump set, each logged as it is skipped
  for (let i = 0; i < 12 && (await atJumps()); i++) {
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await page.locator('#rp-overview-btn').click();
  await page.locator('#rpo-finish').click();
  await page.locator('#btn-rhfinish-yes').click();
  await expect(page.locator('#bm-score')).toHaveClass(/open/);
  await expect(page.locator('#bm-score-title')).toHaveText('BEST BROAD JUMP');
  await expect(page.locator('#bm-unit')).toHaveText('cm');
  await expect(page.locator('#bm-val')).toHaveText('200');
  await page.locator('#bm-plus').click();
  await page.locator('#bm-score-save').click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('workoutHistory') || '[]').findLast(
            (h) => h.programId === 'd40-c1',
          )?.broadJump,
      ),
    )
    .toBe(201);
  expect(errors).toEqual([]);
});
