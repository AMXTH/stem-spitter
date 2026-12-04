import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type NoteTag = 'bug' | 'idea' | 'question';
export type Note = {
  id: string;
  text: string;
  tag: NoteTag;
  at: number;
  context: { route: string; screen?: string; sessionId?: string; phase?: string; skin?: string; ua: string; viewport: string };
  sent?: { issue: number; at?: number };
  priority?: boolean;
  updatedAt?: number;
  /** Follow-up on a reviewed edit (issue number). */
  re?: number;
};

type NotesState = {
  notes: Note[];
  add(n: Note): void;
  markSent(id: string, issue: number): void;
  remove(id: string): void;
  edit(id: string, patch: Partial<Pick<Note, 'text' | 'tag' | 'priority'>>): void;
};

const storage = createJSONStorage(() => {
  try {
    localStorage.setItem('ss.probe', '1');
    localStorage.removeItem('ss.probe');
    return localStorage;
  } catch {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
});

export const useNotes = create<NotesState>()(
  persist(
    (set) => ({
      notes: [],
      add: (n) => set((s) => ({ notes: [n, ...s.notes].slice(0, 500) })),
      markSent: (id, issue) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, sent: { issue, at: Date.now() } } : n)) })),
      edit: (id, patch) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)) })),
      remove: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),
    }),
    { name: 'ss.notes.v1', storage },
  ),
);
