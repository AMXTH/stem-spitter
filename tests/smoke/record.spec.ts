import { test, expect } from '@playwright/test';
import { seed } from './seed';

test.use({ launchOptions: { executablePath: process.env.CI ? undefined : '/opt/pw-browsers/chromium', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 });

test('record: REC latches, the clock runs, the gate knob turns, stop goes to review', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(/huggingface\.co|hf\.co/, (r) => r.abort());
  await seed(page, { id: 'seeded', status: 'calibrated' });
  await page.goto('/#/record/seeded');
  await expect(page.getByText('BAND PRACTICE 04')).toBeVisible();
  const knob = page.getByRole('slider', { name: 'Gate' });
  await knob.focus();
  await page.keyboard.press('ArrowRight');
  await expect(knob).toHaveAttribute('aria-valuenow', '1');
  await expect(page.getByText('AUTO +1')).toBeVisible();
  await page.getByRole('switch', { name: 'Meter or wave' }).click();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop recording' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/^00:0[2-9]$/)).toBeVisible({ timeout: 8000 });
  await page.screenshot({ path: 'test-results/flow/record.png' });
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await expect(page).toHaveURL(/#\/review\/seeded/);
  expect(errors).toEqual([]);
});
