import { expect, test } from '@playwright/test';
import { dismissOnboarding } from './helpers.js';

// RESTART (2026-09-21; no ramp since 2026-12-26, his call): the banner starts
// the block over at week 1 with full sessions — nothing eased, nothing cut.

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
  await expect(page.locator('.blk-name')).toHaveText(/WK 1\/12|STARTS MONDAY/);
}

test('restart from week 7: straight to week 1', async ({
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
  expect(rec.ramp).toBeUndefined();
  expect(new Date(rec.start).getDay()).toBe(1); // week 1 is a Monday

  await expect(page.locator('.cal-week').first().locator('.cal-wk')).toHaveText('WK 1');
  await expect(page.locator('#rehab-page')).not.toContainText(/ramp-?up|RAMP \d/i);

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

test('the first Monday after a restart is the full day: eight pull-up minutes', async ({ page }) => {
  await setup(page, 6);
  await restart(page);
  await page.locator('[data-d40="d40-a1"]').click();
  await page.locator('#sp-backcheck [data-back="good"]').click();
  await expect(page.locator('#sp-dose-full')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  for (let i = 0; i < 30; i++) {
    if (/MIN 1 OF 8/.test((await page.locator('#rp-meta').textContent()) || '')) break;
    await page.locator('#rp-skip').click();
    await page.waitForTimeout(60);
  }
  await expect(page.locator('#rp-meta')).toContainText('MIN 1 OF 8');
  // a refresh brings the same run back
  await page.reload();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
});

test('a block saved mid-ramp by the old app shows no ramp', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + 14);
    localStorage.setItem(
      'kilos-block',
      JSON.stringify({ start: start.toISOString(), setAt: now.toISOString(), ramp: 2 }),
    );
    localStorage.setItem('kilos-block-seed-v2', 'true');
  });
  await page.goto('/');
  await dismissOnboarding(page);
  await page.locator('.nav-btn[data-screen="train"]').click();
  await page.locator('#btn-rehab-open').click();
  await expect(page.locator('.blk-name')).toHaveText(/WK 1\/12|STARTS MONDAY/);
  await expect(page.locator('#rehab-page')).not.toContainText(/ramp-?up|RAMP \d/i);
});
