import { useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { PRESETS } from '../presets';
import { TILE_KINDS, planDesign, type Inventory } from '../core';
import { effectiveProfile, useApp } from '../store';
import { TileIcon } from './TileIcon';
import { WEB_ONLY } from '../config';
import { countPhoto, photoToDataUrl, requestDesign } from './agentClient';

const S = t.scan;
const G = t.suggest;

/** Take a photo of the loose tiles: the local AI agent counts them, the parent checks the numbers. */
export function PhotoCount() {
  const s = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<{ counts: Partial<Inventory>; note: string } | null>(null);
  const [done, setDone] = useState(false);
  const abort = useRef<AbortController | null>(null);

  async function pick(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    setFound(null);
    setDone(false);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await countPhoto(s.agent, await photoToDataUrl(file), ctrl.signal);
      if (!TILE_KINDS.some((k) => (res.counts[k] ?? 0) > 0)) setError(S.nothing);
      else setFound(res);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError(`${S.failed}（${(err as Error).message}）`);
    } finally {
      setBusy(false);
    }
  }

  const apply = (mode: 'replace' | 'add') => {
    if (!found) return;
    const inv = {} as Inventory;
    for (const k of TILE_KINDS) inv[k] = Math.max(0, (mode === 'add' ? (s.inventory[k] ?? 0) : 0) + (found.counts[k] ?? 0));
    s.setSettings({ inventory: inv });
    setFound(null);
    setDone(true);
  };

  return (
    <div className="scan">
      <h3>{S.title}</h3>
      <p className="note">{S.hint}</p>
      <label className={`btn scan-pick ${busy ? 'ghost' : 'primary'}`}>
        {busy ? S.counting : S.pick}
        <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {busy && (
        <button className="btn small" onClick={() => abort.current?.abort()}>
          ✋
        </button>
      )}
      {error && <div className="ask-error">{error}</div>}
      {done && <p className="ok">✅ {S.applied}</p>}
      {found && (
        <>
          <p className="note">{S.result}</p>
          <div className="inv">
            {TILE_KINDS.filter((k) => found.counts[k] !== undefined).map((k) => (
              <label key={k} className="inv-row">
                <TileIcon kind={k} size={30} />
                <span>{t.kindNames[k]}</span>
                <input
                  type="number"
                  min="0"
                  max="999"
                  value={found.counts[k] ?? 0}
                  onChange={(e) => setFound({ ...found, counts: { ...found.counts, [k]: Math.max(0, parseInt(e.target.value) || 0) } })}
                />
              </label>
            ))}
          </div>
          {found.note && <p className="note small">{found.note}</p>}
          <div className="row">
            <button className="btn primary" onClick={() => apply('replace')}>
              {S.replace}
            </button>
            <button className="btn" onClick={() => apply('add')}>
              {S.add}
            </button>
            <button className="btn ghost" onClick={() => setFound(null)}>
              {S.discard}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** What the tiles at home can build: ready-made models that fit, the ones that are nearly there, or ask the AI. */
export function Suggestions() {
  const s = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const total = TILE_KINDS.reduce((n, k) => n + (s.inventory[k] ?? 0), 0);

  const rated = useMemo(() => {
    const profile = effectiveProfile(s.brandId, s.calibration[s.brandId]);
    return PRESETS.map((p) => {
      const plan = planDesign(p.design, profile, s.inventory);
      const missing = plan.issues.filter((i) => i.code === 'notEnough').reduce((n, i) => n + (Number(i.params?.need) - Number(i.params?.have)), 0);
      return { p, missing, tiles: plan.tiles.length, level: plan.level };
    }).filter((r) => r.tiles > 0);
  }, [s.brandId, s.calibration, s.inventory]);

  const ready = rated.filter((r) => r.missing === 0).sort((a, b) => b.tiles - a.tiles);
  const almost = rated.filter((r) => r.missing > 0 && r.missing <= 6).sort((a, b) => a.missing - b.missing);

  const open = (design: Parameters<typeof s.openDesign>[0]) => {
    s.setSettingsOpen(false);
    s.openDesign(design);
  };

  async function askAi() {
    setBusy(true);
    setError('');
    try {
      await requestDesign(
        { agent: s.agent, request: G.aiRequest, level: s.level, inventory: s.inventory, profile: effectiveProfile(s.brandId, s.calibration[s.brandId]), locale: t.lang },
        (e) => {
          if (e.type === 'result') {
            s.setSettingsOpen(false);
            s.openDesign(e.design, e.reply);
          } else if (e.type === 'error') setError(`${G.aiFail}（${e.text}）`);
        },
      );
    } catch {
      setError(G.aiFail);
    } finally {
      setBusy(false);
    }
  }

  const row = ({ p, missing, tiles }: (typeof rated)[number]) => (
    <button key={p.id} className="card" onClick={() => open(p.design)}>
      <span className="card-emoji">{p.emoji}</span>
      <span className="card-name">{p.design.name}</span>
      <span className="card-meta">
        {t.pieces(tiles)}
        {missing > 0 && <span className="tag short">{G.missing(missing)}</span>}
      </span>
    </button>
  );

  return (
    <div className="suggest">
      <h3>{G.title}</h3>
      {total === 0 ? (
        <p className="note">{G.empty}</p>
      ) : (
        <>
          {ready.length > 0 && (
            <>
              <p className="note">{G.ready}（{ready.length}）</p>
              <div className="grid">{ready.slice(0, 8).map(row)}</div>
            </>
          )}
          {almost.length > 0 && (
            <>
              <p className="note">{G.almost}</p>
              <div className="grid">{almost.slice(0, 4).map(row)}</div>
            </>
          )}
          {ready.length === 0 && almost.length === 0 && <p className="note">{G.none}</p>}
          {!WEB_ONLY && (
            <button className="btn primary" onClick={askAi} disabled={busy}>
              {busy ? G.aiBusy : G.ai}
            </button>
          )}
          {error && <div className="ask-error">{error}</div>}
        </>
      )}
    </div>
  );
}
