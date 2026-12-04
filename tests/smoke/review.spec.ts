import { test, expect } from '@playwright/test';
import { seed } from './seed';

test.use({ viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 });

test('review: tracks, solo, preset, play, hold to export a zip', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seed(page, { id: 'ready1', status: 'ready', audio: true });
  await page.goto('/#/review/ready1');
  await expect(page.getByText('REVIEW · BAND PRACTICE 04')).toBeVisible();
  await expect(page.getByText('/ 00:03')).toBeVisible();
  await page.getByRole('button', { name: 'Solo MIA' }).click();
  await expect(page.getByRole('button', { name: 'Solo MIA' })).toHaveClass(/sel/);
  await page.locator('.trk').nth(1).click({ position: { x: 30, y: 10 } });
  await page.getByRole('radio', { name: 'CONDSR' }).click();
  await expect(page.getByRole('radio', { name: 'CONDSR' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.trk').nth(1)).toContainText('Condenser');
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/flow/review.png' });
  await page.getByRole('button', { name: 'Pause' }).click();
  // survives a reload
  await page.reload();
  await expect(page.locator('.trk').nth(1)).toContainText('Condenser');
  const btn = page.getByRole('button', { name: 'Hold to export zip' });
  const box = (await btn.boundingBox())!;
  const dl = page.waitForEvent('download', { timeout: 15_000 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.waitForTimeout(1200); await page.mouse.up();
  const d = await dl;
  expect(d.suggestedFilename()).toBe('Band-Practice-04_2026-12-04.zip');
  expect(errors).toEqual([]);
});

test('review: a split cut short offers Resume split', async ({ page }) => {
  await seed(page, { id: 'paused1', status: 'splitting', audio: true, splitProgress: 0.4 });
  await page.goto('/#/review/paused1');
  await expect(page.getByText('SPLIT PAUSED')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume split' })).toBeVisible();
});
