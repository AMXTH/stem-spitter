import type { Page } from '@playwright/test';

/** Puts a four-source session straight into the app's database. With `audio`, adds a 3 s mix and stems. */
export async function seed(page: Page, opts: { id: string; status: string; audio?: boolean; splitProgress?: number }) {
  await page.goto('/#/gallery');
  await page.evaluate((o) => new Promise<void>((done, fail) => {
    const req = indexedDB.open('stem-spitter', 1);
    req.onupgradeneeded = () => { const d = req.result; for (const n of ['sessions', 'chunks', 'stems', 'meta']) d.createObjectStore(n, n === 'sessions' ? { keyPath: 'id' } : undefined); };
    req.onerror = () => fail(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction(['sessions', 'chunks', 'stems'], 'readwrite');
      const p = (k: number) => { const v = new Float32Array(192); v[k] = 1; return v; };
      const srcs = [['JAY', '#F2B632', 'voice'], ['MIA', '#4FC9BD', 'voice'], ['DRUMS', '#EF7193', 'instrument'], ['GUITAR', '#8FB1FF', 'instrument']];
      tx.objectStore('sessions').put({
        id: o.id, name: 'Band Practice 04', createdAt: new Date(2026, 11, 4).getTime(), durationSec: o.audio ? 3 : 0, sampleRate: 48000, gateOffset: 0, noiseFloorDb: -70,
        activity: new Uint8Array(0), status: o.status, splitProgress: o.splitProgress,
        sources: srcs.map(([name, color, kind], i) => ({ id: `src${i + 1}`, name, color, kind, profile: p(i), micPreset: 'off', mute: false, solo: false })),
      });
      if (o.audio) {
        const N = 48000 * 3, stems = srcs.map(() => new Float32Array(N)), mix = new Float32Array(N);
        for (let t = 0; t < N; t++) {
          const k = Math.floor(t / 36000) % 4; // each source takes a 0.75 s turn
          const v = 0.3 * Math.sin((2 * Math.PI * (180 + 90 * k) * t) / 48000) * (0.6 + 0.4 * Math.sin(t / 900));
          stems[k][t] = v; mix[t] = v;
        }
        for (let c = 0; c < 3; c++) tx.objectStore('chunks').put(mix.slice(c * 48000, (c + 1) * 48000), [o.id, c]);
        stems.forEach((s, i) => tx.objectStore('stems').put(s, [o.id, `src${i + 1}`]));
      }
      tx.oncomplete = () => { req.result.close(); done(); };
    };
  }), opts);
}
