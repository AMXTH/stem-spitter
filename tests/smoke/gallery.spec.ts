import { test, expect } from '@playwright/test';

const SKINS = ['cream', 'redgreen', 'blueorange', 'violetyellow'] as const;

test.use({ viewport: { width: 400, height: 900 }, deviceScaleFactor: 2 });

for (const skinId of SKINS) for (const flipped of [false, true]) {
  test(`gallery ${skinId} ${flipped ? 'flipped' : 'plain'}`, async ({ page }) => {
    await page.addInitScript(([id, f]) => {
      localStorage.setItem('ss.skin.v1', JSON.stringify({ state: { skinId: id, flipped: f, flips: { cream: f, redgreen: f, blueorange: f, violetyellow: f } }, version: 0 }));
    }, [skinId, flipped] as const);
    await page.goto('/#/gallery');
    await expect(page.getByRole('slider', { name: 'Gate' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Flip colours' })).toHaveAttribute('aria-checked', String(flipped));
    await page.screenshot({ path: `test-results/gallery/${skinId}-${flipped ? 'flip' : 'plain'}.png`, fullPage: true });
  });
}

test('skin picker expands, picks, collapses; flip toggles', async ({ page }) => {
  await page.goto('/#/gallery');
  await expect(page.getByRole('radio')).toHaveCount(1);
  await page.getByRole('radio').click();
  await expect(page.getByRole('radio')).toHaveCount(4);
  await page.screenshot({ path: 'test-results/gallery/picker-open.png' });
  await page.getByRole('radio', { name: 'Skin: Blue / Orange' }).click();
  await expect(page.getByRole('radio')).toHaveCount(1);
  const flip = page.getByRole('switch', { name: 'Flip colours' });
  const before = await flip.getAttribute('aria-checked');
  await flip.click();
  await expect(flip).not.toHaveAttribute('aria-checked', before!);
  const bg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--b').trim());
  expect(bg.length).toBeGreaterThan(0);
});
