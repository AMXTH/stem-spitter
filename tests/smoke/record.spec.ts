import { test, expect, type Page } from '@playwright/test';

test.use({ launchOptions: { executablePath: process.env.CI ? undefined : '/opt/pw-browsers/chromium', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, viewport: { width: 390, height: 860 }, deviceScaleFactor: 2 });

/** Puts a calibrated two-voice session straight into the app's database. */
async function seed(page: Page) {
  await page.goto('/#/gallery');
  await page.evaluate(() => new Promise<void>((done, fail) => {
    const req = indexedDB.open('stem-spitter', 1);
    req.onupgradeneeded = () => { const d = req.result; for (const n of ['sessions', 'chunks', 'stems', 'meta']) d.createObjectStore(n, n === 'sessions' ? { keyPath: 'id' } : undefined); };
    req.onerror = () => fail(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction('sessions', 'readwrite');
      const p = (k: number) => { const v = new Float32Array(192); v[k] = 1; return v; };
      tx.objectStore('sessions').put({
        id: 'seeded', name: 'Band Practice 04', createdAt: Date.now(), durationSec: 0, sampleRate: 48000, gateOffset: 0, noiseFloorDb: -70,
        activity: new Uint8Array(0), status: 'calibrated',
        sources: [['JAY', '#F2B632', 'voice'], ['MIA', '#4FC9BD', 'voice'], ['DRUMS', '#EF7193', 'instrument'], ['GUITAR', '#8FB1FF', 'instrument']].map(([name, color, kind], i) => ({ id: `src${i + 1}`, name, color, kind, profile: p(i), micPreset: 'off', mute: false, solo: false })),
      });
      tx.oncomplete = () => { req.result.close(); done(); };
    };
  }));
}

test('record: REC latches, the clock runs, the gate knob turns, stop goes to review', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(/huggingface\.co|hf\.co/, (r) => r.abort());
  await seed(page);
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
