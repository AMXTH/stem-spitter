import { useEffect, useState } from 'react';
import { getSession, type Session } from '../store/sessions';

/** Loads a session by id; `undefined` while loading, `null` if missing. */
export function useSession(id?: string): [Session | null | undefined, (s: Session) => void] {
  const [s, set] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    set(undefined);
    if (!id) { set(null); return; }
    getSession(id).then((x) => { if (live) set(x ?? null); }, () => { if (live) set(null); });
    return () => { live = false; };
  }, [id]);
  return [s, set];
}
