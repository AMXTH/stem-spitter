import { useEffect } from 'react';
import { useRoute } from './router';
import { useProbe } from './devtools/probe';
import { NotesTab } from './devtools/NotesTab';
import { Stub } from './screens/Stub';

const TITLES = { sessions: 'Sessions', setup: 'Setup', calibrate: 'Calibrate', record: 'Record', review: 'Review', gallery: 'Gallery', spike: 'Spike' } as const;

export function App() {
  const route = useRoute();
  const setProbe = useProbe((s) => s.set);
  useEffect(() => { setProbe({ route: location.hash || '#/', screen: TITLES[route.name], sessionId: route.id }); }, [route.name, route.id, setProbe]);
  return (
    <div className="app">
      <div className="topbar"><span>Stem Spitter</span></div>
      <main>
        <Stub name={TITLES[route.name]} />
      </main>
      <NotesTab />
    </div>
  );
}
