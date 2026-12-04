import { test, expect } from '@playwright/test';

const exe = process.env.CI ? undefined : '/opt/pw-browsers/chromium';

test.use({ launchOptions: { executablePath: exe, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 });

test.describe('with a fake mic', () => {
  test('setup refuses blanks and a 5th source, then calibration starts with the room', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/#/setup');
    await page.getByRole('button', { name: 'Add source' }).click();
    await expect(page.getByRole('alert')).toContainText('name');
    for (const [n, instr] of [['Jay', false], ['Mia', false], ['Drums', true], ['Guitar', true]] as const) {
      await page.getByLabel('Source name').fill(n);
      const sw = page.getByRole('switch', { name: 'Voice or instrument' });
      if ((await sw.getAttribute('aria-checked')) !== String(instr)) await sw.click();
      await page.getByRole('button', { name: 'Add source' }).click();
    }
    await expect(page.getByLabel('Source name')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(4);
    await page.screenshot({ path: 'test-results/flow/setup.png' });
    await page.getByRole('button', { name: 'Calibrate' }).click();
    await expect(page).toHaveURL(/#\/calibrate\/s/);
    await expect(page.getByRole('button', { name: 'Lock and record' })).toBeDisabled();
    await page.getByRole('button', { name: 'Start calibration' }).click();
    await expect(page.getByText(/ROOM — /)).toBeVisible();
    await expect(page.getByText(/JAY.*GET READY|SPEAK ALONE/)).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: 'test-results/flow/calibrate.png' });
    expect(errors).toEqual([]);
  });
});

test('a blocked mic shows the red light message', async ({ browser }) => {
  const ctx = await browser.newContext({ permissions: [] });
  const page = await ctx.newPage();
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); });
  await page.goto('/#/setup');
  await page.getByLabel('Source name').fill('Jay');
  await page.getByRole('button', { name: 'Add source' }).click();
  await page.getByRole('button', { name: 'Calibrate' }).click();
  await expect(page.getByRole('alert')).toContainText('Mic blocked');
  await ctx.close();
});
