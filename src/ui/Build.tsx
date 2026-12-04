import { useCallback, useEffect, useMemo, useState } from 'react';
import { t } from '../i18n';
import { countKinds, TILE_KINDS, type Tile } from '../core';
import { effectiveProfile, useApp } from '../store';
import { Scene, type TileState } from './Scene';
import { TileIcon } from './TileIcon';
import { AskBar } from './AskBar';
import { WEB_ONLY } from '../config';
import { LevelBadge } from './Home';
import { speak, stopSpeaking } from './speech';

export function Build() {
  const s = useApp();
  const plan = s.plan!;
  const profile = useMemo(() => effectiveProfile(s.brandId, s.calibration[s.brandId]), [s.brandId, s.calibration]);
  const [showAll, setShowAll] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);

  const labelOf = useCallback(
    (id?: string) => plan.design.modules.find((m) => m.id === id)?.label ?? id ?? '',
    [plan],
  );

  const stepOfTile = useMemo(() => {
    const m = new Map<string, number>();
    plan.steps.forEach((st) => st.tileIds.forEach((id) => m.set(id, st.index)));
    return m;
  }, [plan]);

  const step = plan.steps[s.step];
  const building = s.mode === 'build';

  const stateOf = useCallback(
    (tile: Tile): TileState => {
      if (!building || showAll) return 'all';
      const i = stepOfTile.get(tile.id) ?? 0;
      return i < s.step ? 'done' : i === s.step ? 'current' : 'future';
    },
    [building, showAll, stepOfTile, s.step],
  );

  // Where the camera should look: the middle of this step's tiles.
  const focus = useMemo<[number, number, number] | null>(() => {
    if (!building || showAll || !step) return null;
    const ids = new Set(step.tileIds);
    let n = 0;
    const sum: [number, number, number] = [0, 0, 0];
    for (const tile of plan.tiles) {
      if (!ids.has(tile.id)) continue;
      for (const v of tile.verts) {
        sum[0] += v[0];
        sum[1] += v[1];
        sum[2] += v[2];
        n++;
      }
    }
    return n ? [sum[0] / n, sum[1] / n, sum[2] / n] : null;
  }, [building, showAll, step, plan.tiles]);

  // ← → step through the build.
  useEffect(() => {
    if (!building) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight' && s.step < plan.steps.length - 1) s.setStep(s.step + 1);
      if (e.key === 'ArrowLeft' && s.step > 0) s.setStep(s.step - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [building, s, plan.steps.length]);

  const stepSentence = step ? `${t.stepTitle(step, labelOf(step.moduleId))}：${t.stepText(step)}` : '';

  useEffect(() => {
    if (building && s.autoSpeak && stepSentence) speak(stepSentence);
  }, [building, s.step, stepSentence, s.autoSpeak]);

  useEffect(() => () => stopSpeaking(), []);

  const need = countKinds(plan.tiles);
  const errors = plan.issues.filter((i) => i.level === 'error');
  const warnings = plan.issues.filter((i) => i.level === 'warning');
  const last = plan.steps.length - 1;

  return (
    <div className="build">
      <div className="canvas-wrap">
        <Scene key={`${plan.design.name}-${plan.tiles.length}`} tiles={plan.tiles} profile={profile} stateOf={stateOf} focus={focus} />
      </div>

      <header className="build-head">
        <button className="btn ghost" onClick={s.goBack}>
          ← {t.back}
        </button>
        <h1>
          {plan.design.name} <LevelBadge level={plan.level} />
        </h1>
        <span className="head-actions">
          <button className="btn ghost" onClick={() => s.openEditor(plan.design, s.returnTo === 'diy' ? s.editor?.savedId ?? null : null)}>
            {t.diy.edit}
          </button>
          <button className="btn ghost" onClick={() => s.setSettingsOpen(true)}>
            ⚙️
          </button>
        </span>
      </header>

      <aside className={`panel ${panelOpen ? '' : 'collapsed'}`}>
        <button className="panel-toggle" onClick={() => setPanelOpen(!panelOpen)}>
          {panelOpen ? '›' : '‹'}
        </button>
        {panelOpen && (
          <>
            <h3>{t.partsTitle}</h3>
            <ul className="parts">
              {TILE_KINDS.filter((k) => need[k] > 0).map((k) => {
                const short = need[k] > (s.inventory[k] ?? 0);
                return (
                  <li key={k} className={short ? 'short' : ''}>
                    <TileIcon kind={k} size={30} />
                    <span className="pname">{t.kindNames[k]}</span>
                    <span className="pcount">
                      {t.need} {need[k]} / {t.have} {s.inventory[k] ?? 0}
                    </span>
                  </li>
                );
              })}
            </ul>
            <h3>{t.issuesTitle}</h3>
            {errors.length + warnings.length === 0 ? (
              <p className="ok">✅ {t.noIssues}</p>
            ) : (
              <ul className="issues">
                {[...errors, ...warnings].map((i, k) => (
                  <li key={k} className={i.level}>
                    {i.level === 'error' ? '⛔' : '💡'} {t.issueText(i, labelOf)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </aside>

      <footer className="dock">
        {s.mode === 'preview' && (
          <div className="dock-card">
            {s.aiReply && <div className="bubble">🧙 {s.aiReply}</div>}
            {plan.design.description && !s.aiReply && <p className="desc">{plan.design.description}</p>}
            <div className="dock-row">
              <span className="meta">
                {t.pieces(plan.tiles.length)} · {t.totalSteps(plan.steps.length)}
              </span>
              <button className="btn big primary" onClick={s.startBuild} disabled={!plan.steps.length}>
                {t.startBuild}
              </button>
            </div>
            {!WEB_ONLY && <AskBar modify />}
          </div>
        )}

        {s.mode === 'build' && step && (
          <div className="dock-card">
            <div
              className="progress"
              title={t.jumpToStep}
              style={{ cursor: 'pointer' }}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                s.setStep(Math.min(last, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * plan.steps.length))));
              }}
            >
              <div className="bar" style={{ width: `${((s.step + 1) / plan.steps.length) * 100}%` }} />
            </div>
            <div className="step-head">
              <span className="step-no">{t.stepOf(s.step + 1, plan.steps.length)}</span>
              <span className="step-title">{t.stepTitle(step, labelOf(step.moduleId))}</span>
            </div>
            <p className="step-text">{t.stepText(step)}</p>
            <div className="chips">
              {step.parts.map((p, k) => (
                <span className="part-chip" key={k}>
                  <TileIcon kind={p.kind} color={p.color} size={40} />
                  <small>{t.kindNames[p.kind]}</small>
                  <b>×{p.n}</b>
                </span>
              ))}
            </div>
            <div className="dock-row">
              <button className="btn big" onClick={() => s.setStep(s.step - 1)} disabled={s.step === 0}>
                ◀ {t.prev}
              </button>
              <button className="btn" onClick={() => speak(stepSentence)}>
                🔊 {t.speak}
              </button>
              <button className={`btn ${showAll ? 'sel' : ''}`} onClick={() => setShowAll(!showAll)}>
                👀 {t.showAll}
              </button>
              {s.step < last ? (
                <button className="btn big primary" onClick={() => s.setStep(s.step + 1)}>
                  {t.next} ▶
                </button>
              ) : (
                <button
                  className="btn big primary"
                  onClick={() => {
                    s.setMode('done');
                    speak(t.doneTitle);
                  }}
                >
                  {t.finish}
                </button>
              )}
            </div>
          </div>
        )}

        {s.mode === 'done' && (
          <div className="dock-card done">
            <h2>{t.doneTitle}</h2>
            <p>{t.doneBody}</p>
            <div className="dock-row">
              <button className="btn big" onClick={s.startBuild}>
                🔁 {t.startBuild}
              </button>
              <button className="btn big primary" onClick={s.goHome}>
                🏠 {t.back}
              </button>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
