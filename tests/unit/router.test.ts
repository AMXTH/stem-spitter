import { describe, it, expect } from 'vitest';
import { parseHash } from '../../src/router';

describe('parseHash', () => {
  it('maps empty and #/ to sessions', () => {
    expect(parseHash('')).toEqual({ name: 'sessions' });
    expect(parseHash('#/')).toEqual({ name: 'sessions' });
  });
  it('reads screen and id', () => {
    expect(parseHash('#/record/abc')).toEqual({ name: 'record', id: 'abc' });
    expect(parseHash('#/setup')).toEqual({ name: 'setup' });
  });
  it('falls back to sessions for unknown routes', () => {
    expect(parseHash('#/nope/1')).toEqual({ name: 'sessions' });
  });
});
