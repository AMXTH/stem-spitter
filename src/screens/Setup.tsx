import { useState } from 'react';
import { MAX_SOURCES, SOURCE_COLORS, type Source, type SourceKind } from '../audio/types';
import { MicBlockedError, openMicDefault } from '../audio/capture';
import { createSession, saveSession } from '../store/sessions';
import { go } from '../router';
import { Icon, Pad } from '../ui/hw/basic';
import { Device, Lcd, Led, SkinPicker } from '../ui/hw/kit';
import { addSource, lineupReady, removeSource, updateSource } from './lineup';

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
            const src = list[i];
            if (src) return (
              <div key={i} className="slot" style={{ '--c': src.color } as React.CSSProperties}>
                <span className="sw8" />
                <input className="slotin" aria-label={`Name of source ${i + 1}`} value={src.name} maxLength={12} onChange={(e) => setList(updateSource(list, i, { name: e.target.value }))} />
                <button type="button" className="kindchip" aria-label={`${src.name}: ${src.kind}. Tap to change`} onClick={() => setList(updateSource(list, i, { kind: src.kind === 'voice' ? 'instrument' : 'voice' }))}>{src.kind === 'voice' ? 'VOICE' : 'INSTR'}</button>
                <Pad label={`Remove ${src.name}`} className="mini" onPress={() => setList(removeSource(list, i))}><Icon name="x" size={16} /></Pad>
              </div>
            );
            if (i === list.length) return (
              <div key={i} className="slot next" style={{ '--c': SOURCE_COLORS[i] } as React.CSSProperties}>
                <span className="sw8" />
                <input className="slotin" aria-label="Source name" placeholder={`TAP TO NAME SLOT ${i + 1}`} value={draft} maxLength={12} enterKeyHint="done"
                  onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
                <button type="button" className="kindchip" aria-label={`New source is ${kind}. Tap to change`} onClick={() => setKind(kind === 'voice' ? 'instrument' : 'voice')}>{kind === 'voice' ? 'VOICE' : 'INSTR'}</button>
                <Pad label="Add source" tone="amber" className="mini" onPress={add}><Icon name="plus" size={18} /></Pad>
              </div>
            );
            return (
              <div key={i} className="slot empty"><span className="sw8" /><span className="nm">SLOT {i + 1}</span></div>
            );
          })}
        </div>
        {msg && <div className="small warn" role="alert">{msg}</div>}
        {mic === 'blocked' && <div className="row warn" role="alert"><Led on color="red" /><span>Mic blocked: allow it in Chrome site settings, then try again.</span></div>}
        <div className="row spread" style={{ marginTop: 4 }}>
          <Pad label="Sessions" onPress={() => go({ name: 'sessions' })}><Icon name="list" /></Pad>
          <Pad label="Calibrate" tone="light" disabled={!lineupReady(list) || busy} onPress={next}>{busy ? 'OPENING MIC…' : 'CALIBRATE →'}</Pad>
        </div>
        <div className="small" style={{ textAlign: 'center' }}>Tap a slot to name it, pick VOICE or INSTR, then tap +. Up to four. Each one plays alone for about 7 seconds next.</div>
      </Device>
    </div>
  );
}
