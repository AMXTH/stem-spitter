import { useEffect, useState } from 'react';

export type RouteName = 'sessions' | 'setup' | 'calibrate' | 'record' | 'review' | 'gallery' | 'spike';
export type Route = { name: RouteName; id?: string };
const NAMES: RouteName[] = ['setup', 'calibrate', 'record', 'review', 'gallery'];

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const name = parts[0] as RouteName | undefined;
  if (!name || !NAMES.includes(name)) return { name: 'sessions' };
  return parts[1] ? { name, id: decodeURIComponent(parts[1]) } : { name };
}

export const go = (r: Route) => { location.hash = `#/${r.name === 'sessions' ? '' : r.name}${r.id ? `/${encodeURIComponent(r.id)}` : ''}`; };

export function useRoute(): Route {
  const [r, setR] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setR(parseHash(location.hash));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}
