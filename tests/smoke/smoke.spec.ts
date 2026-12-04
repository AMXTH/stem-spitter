import { test, expect } from '@playwright/test';

export const ROUTES = ['#/', '#/setup', '#/calibrate/demo', '#/record/demo', '#/review/demo', '#/gallery'];
const SIZES = [{ width: 360, height: 640 }, { width: 640, height: 360 }];

for (const size of SIZES) {
  for (const r of ROUTES) {
    test(`${r} at ${size.width}x${size.height}: no errors, no sideways scroll, dev tab`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.setViewportSize(size);
      await page.goto('/' + r);
      await page.waitForTimeout(300);
      expect(errors).toEqual([]);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over).toBeLessThanOrEqual(0);
      await expect(page.getByRole('button', { name: 'Dev tools' })).toBeVisible();
    });
  }
}
