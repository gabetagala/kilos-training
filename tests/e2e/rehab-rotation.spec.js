import { expect, test } from '@playwright/test';
import { dismissOnboarding } from './helpers.js';

// The daily session after the 2026-08-14 finisher rebuild: the Back & Hips
// distillate (six fixed favorites + one rotating supporting-cast slot), a
// metcon-shaped finisher, then the McGill core cap — finisher and cap both
// calendar-pinned across the four rehab days. A mid-session
// refresh must still restore the same run — losing a session here is
// unforgivable.

async function openRehabPage(page) {
  await page.locator('.nav-btn[data-screen="train"]').click();
  await page.locator('#btn-rehab-open').click();
}

// NIGHT BACK UNDER TODAY (2026-12-08, his report: "I dont see it on my
// phone"): Home offers it only once the day's training is done, and the
// program page kept it under the 12-week calendar. Now it sits right under
// today's card, with the week's count, until tonight's is done.
test('Night Back sits under today\'s card on the program page', async ({ page }) => {
  await page.goto('/');
  await dismissOnboarding(page);
  await openRehabPage(page);
  const night = page.locator('#rh-night-btn');
  await expect(night).toBeVisible();
  await expect(night).toContainText('Tonight · Night Back');
  await expect(night.locator('.rhs-meta')).toContainText('0 OF 5 THIS WEEK');
  // above the calendar, not under it
  const nightY = (await night.boundingBox()).y;
  const calY = (await page.locator('#block-calendar').boundingBox()).y;
  expect(nightY).toBeLessThan(calY);
  // it opens the routine's preview
  await night.click();
  await expect(page.locator('body')).toContainText('Night Back');
});

test('the daily session is the distillate + finisher + core cap', async ({
  page,
}) => {
  await page.goto('/');
  await dismissOnboarding(page);
  await openRehabPage(page);
  // every back session in the library: Night Back (first), Back & Hips,
  // Easy Back, the Sunday WOD, the 10-min reset, open-up, the engine and the
  // power primer
  await expect(page.locator('#rehab-session-list .rhs-card')).toHaveCount(8);
  const night = page.locator('#rehab-session-list [data-rehab="night"]');
  await expect(night.locator('.rhs-meta')).toContainText('ANY NIGHT · AIM FOR 5 · 10 MOVES');
  const card = page.locator('#rehab-session-list [data-rehab="daily"]');
  // the calendar picks the variant — 11 blocks on its Tuesday shape, 14 on
  // its Saturday one (the next test) — and no A–H letter is printed
  await expect(card.locator('.rhs-meta')).toContainText(/\b(11|14) MOVES/);
  await expect(card.locator('.rhs-meta')).not.toContainText('DAY ');
  await card.click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await expect(page.locator('#rp-exname')).toHaveText('T-Spine Reach');
  await page.locator('#rp-overview-btn').click();
  // his favorites are fixed; the folds close it, and the day's own piece
  // sits before them — Tuesday's Arms & Delts or Saturday's sprints
  await expect(page.locator('#rpo-list')).toContainText('Elephant Walk');
  await expect(page.locator('#rpo-list')).toContainText('Seated Good Morning');
  await expect(page.locator('#rpo-list')).toContainText(/Arms & Delts|Sprints/);
});

test('the rotation is calendar-pinned — completed runs do not flip it', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'workoutHistory',
      JSON.stringify([
        {
          name: 'Rehab · Back & Hips',
          type: 'rehab',
          rehabId: 'daily',
          date: new Date().toISOString(),
          duration: '38 min',
          totalWeight: 0,
          sets: 23,
          newPRs: [],
          exercises: [],
        },
      ]),
    );
  });
  await page.goto('/');
  await dismissOnboarding(page);
  await openRehabPage(page);
  const card = page.locator('#rehab-session-list [data-rehab="daily"]');
  // a completed run in history changes NOTHING — today's variant comes from
  // the calendar (block week × rehab-day slot), so the sheet can never drift.
  // Back & Hips serves 11 blocks on Tue (openers, core holds, Pallof, Arms &
  // Delts, leg raises, folds) and 14 on Sat (+ the sprints, the back
  // extension, the cast, two carries — round 6 — and the leg raises); the
  // card names today's slot (an off day shows the next rehab day's — Thursday
  // rests since 2026-11-10, so Wed–Fri look ahead to Saturday)
  const moves = { 0: 11, 1: 11, 2: 11, 3: 14, 4: 14, 5: 14, 6: 14 }[new Date().getDay()];
  await expect(card.locator('.rhs-meta')).toContainText(`${moves} MOVES`);
  await card.click();
  await page.locator('#sp-start').click();
  await page.locator('#rp-overview-btn').click();
  await expect(page.locator('#rpo-list')).not.toContainText('Romanian Deadlift');
});

test('the displaced work is still reachable as its own session', async ({
  page,
}) => {
  await page.goto('/');
  await dismissOnboarding(page);
  await openRehabPage(page);
  const card = page.locator('#rehab-session-list [data-rehab="open-up"]');
  await expect(card.locator('.rhs-meta')).toContainText('3 MOVES');
  await card.click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await page.locator('#rp-overview-btn').click();
  await expect(page.locator('#rpo-list')).toContainText('Single-Leg Bridge');
  await expect(page.locator('#rpo-list')).toContainText('Hamstring Stretch');
  await expect(page.locator('#rpo-list')).toContainText('Hip Flexor Stretch');
});

test('a mid-session refresh reopens the same run by itself', async ({
  page,
}) => {
  await page.goto('/');
  await dismissOnboarding(page);
  await openRehabPage(page);
  await page.locator('#rehab-session-list [data-rehab="daily"]').click();
  await page.locator('#sp-start').click();
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await page.reload();
  // No taps needed: the player restores itself with the same queue.
  await expect(page.locator('#rehab-player')).toHaveClass(/open/);
  await expect(page.locator('#rp-exname')).toHaveText('T-Spine Reach');
});
