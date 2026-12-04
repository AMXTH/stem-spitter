import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { Sessions } from '../../src/screens/Sessions';
import type { Session } from '../../src/store/sessions';

const mk = (id: string, name: string, status: Session['status'], extra: Partial<Session> = {}): Session => ({
  id, name, createdAt: new Date(2026, 11, 4).getTime(), durationSec: 222, sampleRate: 48000, gateOffset: 0, activity: new Uint8Array(0), status, sizeBytes: 42_600_000,
  sources: ['#F2B632', '#4FC9BD'].map((color, i) => ({ id: `src${i + 1}`, name: `S${i}`, kind: 'voice' as const, color, micPreset: 'off' as const, mute: false, solo: false })),
  ...extra,
});

function deps(list: Session[]) {
  let rows = list.slice();
  return {
    list: vi.fn(async () => rows.slice()),
    remove: vi.fn(async (id: string) => { rows = rows.filter((r) => r.id !== id); }),
    estimate: vi.fn(async () => ({ usedMB: 412, quotaMB: 2048 })),
    split: vi.fn(async () => {}),
    isSplitting: () => false,
  };
}
const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Sessions screen', () => {
  it('shows name, date, length, size and colour dots', async () => {
    render(<Sessions deps={deps([mk('a', 'Band Practice 04', 'ready')])} />);
    await settle();
    expect(await screen.findByText('Band Practice 04')).toBeTruthy();
    const row = screen.getByTestId('row-a');
    expect(row.textContent).toContain('4 Dec 2026');
    expect(row.textContent).toContain('03:42');
    expect(row.textContent).toContain('43 MB');
    expect(row.querySelectorAll('.dot').length).toBe(2);
  });

  it('hold to delete removes the row; a tap alone does not', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const d = deps([mk('a', 'One', 'ready'), mk('b', 'Two', 'ready')]);
    render(<Sessions deps={d} />);
    await settle();
    const del = screen.getByRole('button', { name: 'Hold to delete One' });
    fireEvent.pointerDown(del); act(() => { vi.advanceTimersByTime(200); }); fireEvent.pointerUp(del);
    expect(d.remove).not.toHaveBeenCalled();
    fireEvent.pointerDown(del); act(() => { vi.advanceTimersByTime(1300); });
    await settle();
    expect(d.remove).toHaveBeenCalledWith('a');
    expect(screen.queryByText('One')).toBeNull();
    expect(screen.getByText('Two')).toBeTruthy();
  });

  it('interrupted and stuck-splitting sessions offer Resume split', async () => {
    const d = deps([mk('a', 'Cut', 'interrupted'), mk('b', 'Stuck', 'splitting', { splitProgress: 0.4 }), mk('c', 'Stale', 'recording')]);
    render(<Sessions deps={d} />);
    await settle();
    const btns = screen.getAllByRole('button', { name: /^Resume split/ });
    expect(btns.length).toBe(3);
    fireEvent.click(btns[1]);
    expect(d.split).toHaveBeenCalledWith('b');
  });

  it('shows the storage gauge', async () => {
    render(<Sessions deps={deps([])} />);
    await settle();
    expect(screen.getByText('412 / 2048 MB')).toBeTruthy();
    expect(screen.getByRole('meter', { name: 'Storage used' }).getAttribute('aria-valuenow')).toBe('412');
    expect(screen.getByRole('button', { name: 'New session' })).toBeTruthy();
  });
});
