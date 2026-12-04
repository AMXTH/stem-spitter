import { describe, it, expect, beforeEach } from 'vitest';
import { SKINS, skinVars, contrast } from '../../src/ui/skins';
import { useSkin } from '../../src/store/skin';

describe('skins', () => {
  beforeEach(() => { localStorage.clear(); useSkin.setState(useSkin.getInitialState()); });
  it('red/green: red body normally, green body when flipped', () => {
    expect(skinVars('redgreen', false)['--b']).toBe('#CF3A3C');
    expect(skinVars('redgreen', true)['--b']).toBe('#2F9A5C');
  });
  it('default is cream/black flipped (graphite)', () => {
    const s = useSkin.getState();
    expect(s.skinId).toBe('cream');
    expect(s.flipped).toBe(true);
    expect(skinVars('cream', true)['--b']).toBe('#2A2D30');
  });
  it('remembers each skin’s flip state', () => {
    const s = useSkin.getState();
    s.setSkin('redgreen'); useSkin.getState().flip();
    useSkin.getState().setSkin('blueorange');
    expect(useSkin.getState().flipped).toBe(false);
    useSkin.getState().setSkin('redgreen');
    expect(useSkin.getState().flipped).toBe(true);
  });
  it('body text is readable (≥ 4.5:1) on every skin and state', () => {
    for (const s of SKINS) for (const f of [false, true]) {
      const v = skinVars(s.id, f);
      expect(contrast(v['--bink'], v['--b']), `${s.id} ${f}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
