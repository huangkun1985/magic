import { useLayoutEffect, useMemo } from 'react';
import { t } from '../i18n';
import { PRESETS } from '../presets';
import { LEVELS, planDesign, type Level } from '../core';
import { effectiveProfile, useApp } from '../store';
import { AskBar } from './AskBar';
import { WEB_ONLY } from '../config';
import { PhotoCount, Suggestions } from './PhotoSuggest';

export function LevelBadge({ level }: { level: Level }) {
  return (
    <span className={`lv lv${level}`}>
      {'★'.repeat(level)} {t.levelLabel(level)}
    </span>
  );
}

export function Home() {
  const s = useApp();
  const filter = s.galleryLevel;
  // Picking an age in the gallery also sets the AI difficulty: it is the same child.
  const setFilter = (l: Level | 0) => s.setSettings(l ? { galleryLevel: l, level: l } : { galleryLevel: 0 });

  // Coming back from a build: return to where the list was.
  useLayoutEffect(() => {
    window.scrollTo(0, useApp.getState().homeScroll);
  }, []);

  const rated = useMemo(() => {
    const profile = effectiveProfile(s.brandId, s.calibration[s.brandId]);
    return PRESETS.map((p) => {
      const plan = planDesign(p.design, profile, s.inventory);
      return { p, level: plan.level, tiles: plan.tiles.length, short: plan.issues.some((i) => i.code === 'notEnough') };
    });
  }, [s.brandId, s.calibration, s.inventory]);

  const shown = LEVELS.filter((l) => !filter || l.level === filter);

  return (
    <div className="home">
      <header className="home-head">
        <div className="logo">
          <span className="logo-mark">🧲</span>
          <h1>{t.appName}</h1>
        </div>
        <button className="btn ghost" onClick={() => s.setSettingsOpen(true)}>
          ⚙️ {t.settings}
        </button>
      </header>
      <section className="hero">
        {/* Web edition: no AI agent, so no ask bar. */}
        <p className="tagline">{WEB_ONLY ? t.webTagline : t.tagline}</p>
        {!WEB_ONLY && <AskBar />}
      </section>
      <section className={`scan-section ${WEB_ONLY ? 'web' : ''}`}>
        {!WEB_ONLY && <PhotoCount />}
        <Suggestions />
      </section>
      <section className="game-row">
        <button className="card game-card" onClick={s.openGame}>
          <span className="card-emoji">🎮</span>
          <span className="card-name">{t.game.entry}</span>
          <span className="card-desc">{t.game.entryDesc}</span>
          {s.stars > 0 && <span className="card-meta">{t.game.stars(s.stars)}</span>}
        </button>
      </section>
      <section className="diy-row">
        <button className="card diy-card" onClick={() => s.openEditor()}>
          <span className="card-emoji">🛠️</span>
          <span className="card-name">{t.diy.title}</span>
          <span className="card-desc">{t.diy.homeCard}</span>
        </button>
        {s.myDesigns.length > 0 && (
          <div className="my-works">
            <h2>{t.diy.myWorks}</h2>
            <div className="grid">
              {s.myDesigns.map((d) => (
                <div key={d.id} className="card my-card">
                  <span className="card-name">{d.design.name || t.diy.title}</span>
                  <span className="card-meta">{new Date(d.savedAt).toLocaleDateString('zh-HK')}</span>
                  <span className="my-actions">
                    <button className="btn small primary" onClick={() => s.openDesign(d.design)}>{t.diy.open}</button>
                    <button className="btn small" onClick={() => s.openEditor(d.design, d.id)}>{t.diy.edit}</button>
                    <button className="btn small" onClick={() => window.confirm(t.diy.confirmRemove) && s.deleteMyDesign(d.id)}>{t.diy.remove}</button>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      <section>
        <div className="gallery-head">
          <h2>{t.presetsTitle}</h2>
          <div className="filters">
            <button className={`chip ${filter === 0 ? 'sel' : ''}`} onClick={() => setFilter(0)}>
              {t.allLevels}
            </button>
            {LEVELS.map((l) => (
              <button key={l.level} className={`chip ${filter === l.level ? 'sel' : ''}`} onClick={() => setFilter(l.level as Level)}>
                {t.levelLabel(l.level)} · {t.ages(l.ages)}
              </button>
            ))}
          </div>
        </div>
        {shown.map((l) => {
          const items = rated.filter((r) => r.level === l.level);
          if (!items.length) return null;
          return (
            <div key={l.level} className="level-group">
              <h3 className="level-title">
                <LevelBadge level={l.level as Level} />
                <span className="level-ages">{t.ages(l.ages)}</span>
                <span className="level-hint">{t.levelHint[l.level - 1]}</span>
              </h3>
              <div className="grid">
                {items.map(({ p, tiles, short }) => (
                  <button key={p.id} className="card" onClick={() => s.openDesign(p.design)}>
                    <span className="card-emoji">{p.emoji}</span>
                    <span className="card-name">{p.design.name}</span>
                    <span className="card-desc">{p.design.description}</span>
                    <span className="card-meta">
                      {t.pieces(tiles)}
                      <span className={short ? 'tag short' : 'tag ok'}>{short ? t.short : t.enough}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
