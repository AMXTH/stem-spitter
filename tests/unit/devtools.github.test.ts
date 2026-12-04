import { describe, it, expect } from 'vitest';
import { sendNote, REPO } from '../../src/devtools/github';
import type { Note } from '../../src/devtools/store';

const note = (over: Partial<Note> = {}): Note => ({
  id: 'n1', text: 'Gate dial sticks', tag: 'bug', at: 1, context: { route: '#/record/x', ua: 'test', viewport: '360x640' }, ...over,
});

function fakeFetch() {
  const calls: { url: string; body: any }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ number: 7 }), { status: 201 });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe('dev tools github client', () => {
  it('targets the stem-spitter repo', () => {
    expect(REPO).toBe('AMXTH/stem-spitter');
  });
  it('creates an issue with dev-note and tag labels', async () => {
    const { f, calls } = fakeFetch();
    const r = await sendNote(note(), 'tok', f);
    expect(r.issue).toBe(7);
    expect(calls[0].url).toBe('https://api.github.com/repos/AMXTH/stem-spitter/issues');
    expect(calls[0].body.labels).toEqual(['dev-note', 'bug']);
  });
  it('adds high-priority when the note is flagged', async () => {
    const { f, calls } = fakeFetch();
    await sendNote(note({ priority: true }), 'tok', f);
    expect(calls[0].body.labels).toEqual(['dev-note', 'bug', 'high-priority']);
  });
});
