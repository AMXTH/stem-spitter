import { useEffect } from 'react';
import { useRoute } from './router';
import { useProbe } from './devtools/probe';
import { NotesTab } from './devtools/NotesTab';
import { Stub } from './screens/Stub';
import { Gallery } from './screens/Gallery';
import { Setup } from './screens/Setup';
import { Calibrate } from './screens/Calibrate';
import { Record } from './screens/Record';
import { Review } from './screens/Review';
import { Sessions } from './screens/Sessions';
import { useSkinVars } from './ui/hw/kit';

const TITLES = { sessions: 'Sessions', setup: 'Setup', calibrate: 'Calibrate', record: 'Record', review: 'Review', gallery: 'Gallery', spike: 'Spike' } as const;

export function App() {
  const route = useRoute();
  const setProbe = useProbe((s) => s.set);
  useSkinVars();
  useEffect(() => { setProbe({ route: location.hash || '#/', screen: TITLES[route.name], sessionId: route.id }); }, [route.name, route.id, setProbe]);
  return (
    <div className="app">
      <div className="topbar"><span>Stem Spitter</span></div>
      <main>
        {route.name === 'gallery' ? <Gallery />
          : route.name === 'setup' ? <Setup />
          : route.name === 'calibrate' ? <Calibrate id={route.id} />
          : route.name === 'record' ? <Record id={route.id} />
          : route.name === 'review' ? <Review id={route.id} />
          : route.name === 'sessions' ? <Sessions />
          : <Stub name={TITLES[route.name]} />}
      </main>
      <NotesTab />
    </div>
  );
}
