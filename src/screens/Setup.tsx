import { useState } from 'react';
import { MAX_SOURCES, type Source, type SourceKind } from '../audio/types';
import { MicBlockedError, openMicDefault } from '../audio/capture';
import { createSession, saveSession } from '../store/sessions';
import { go } from '../router';
import { Icon, Pad } from '../ui/hw/basic';
import { Device, Lcd, Led, SkinPicker, SlideSwitch } from '../ui/hw/kit';
import { addSource, removeSource } from './lineup';

export function Setup() {
  const [name, setName] = useState('');
  const [list, setList] = useState<Source[]>([]);
  const [draft, setDraft] = useState('');
  const [kind, setKind] = useState<SourceKind>('voice');
  const [msg, setMsg] = useState<string | null>(null);
  const [mic, setMic] = useState<'ok' | 'blocked' | null>(null);
  const [busy, setBusy] = useState(false);

  const add = () => {
    const r = addSource(list, draft, kind);
    if (!r.ok) { setMsg(r.reason === 'blank' ? 'Give the source a name first.' : `Four sources is the most.`); return; }
    setList(r.list); setDraft(''); setMsg(null);
  };
  const next = async () => {
    setBusy(true);
    try {
      const m = await openMicDefault(); await m.close(); setMic('ok');
      const s = await createSession(name.trim() || undefined);
      await saveSession({ ...s, sources: list, status: 'setup' });
      go({ name: 'calibrate', id: s.id });
    } catch (e) {
      if (e instanceof MicBlockedError || (e as Error)?.name === 'NotAllowedError' || (e as Error)?.name === 'NotFoundError') setMic('blocked');
      else setMsg(`Could not start: ${(e as Error)?.message ?? e}`);
    } finally { setBusy(false); }
  };

  return (
    <div className="screen">
      <SkinPicker />
      <Device>
        <div className="hdr"><span className="title">NEW SESSION</span><span className="row small">{list.length} / {MAX_SOURCES} <Led on={list.length > 0} color="amber" /></span></div>
        <Lcd className="lcd-input">
          <input aria-label="Session name" placeholder="SESSION NAME (OPTIONAL)" value={name} maxLength={28} onChange={(e) => setName(e.target.value)} />
        </Lcd>
        <div className="lineup">
          {Array.from({ length: MAX_SOURCES }, (_, i) => {
            const s = list[i];
            return (
              <div key={i} className={`slot ${s ? '' : 'empty'}`} style={{ '--c': s?.color ?? 'transparent' } as React.CSSProperties}>
                <span className="sw8" />
                <span className="nm">{s ? s.name : `SLOT ${i + 1}`}</span>
                <span className="small">{s ? (s.kind === 'voice' ? 'VOICE' : 'INSTRUMENT') : ''}</span>
                {s && <Pad label={`Remove ${s.name}`} className="mini" onPress={() => setList(removeSource(list, i))}><Icon name="x" size={16} /></Pad>}
              </div>
            );
          })}
        </div>
        {list.length < MAX_SOURCES && (
          <div className="plate addrow">
            <input aria-label="Source name" placeholder="NAME" value={draft} maxLength={12} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
            <SlideSwitch left="VOICE" right="INSTR" label="Voice or instrument" value={kind === 'voice' ? 'left' : 'right'} onChange={(v) => setKind(v === 'left' ? 'voice' : 'instrument')} />
            <Pad label="Add source" tone="amber" onPress={add}><Icon name="plus" /></Pad>
          </div>
        )}
        {msg && <div className="small warn" role="alert">{msg}</div>}
        {mic === 'blocked' && <div className="row warn" role="alert"><Led on color="red" /><span>Mic blocked: allow it in Chrome site settings, then try again.</span></div>}
        <div className="row spread" style={{ marginTop: 4 }}>
          <Pad label="Sessions" onPress={() => go({ name: 'sessions' })}><Icon name="list" /></Pad>
          <Pad label="Calibrate" tone="light" disabled={!list.length || busy} onPress={next}>{busy ? 'OPENING MIC…' : 'CALIBRATE →'}</Pad>
        </div>
        <div className="small" style={{ textAlign: 'center' }}>Add up to four voices or instruments. Each one plays alone for about 7 seconds next.</div>
      </Device>
    </div>
  );
}
