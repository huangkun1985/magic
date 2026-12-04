import { useMemo, useState } from 'react';
import { t } from '../i18n';
import { MISSIONS, type Mission } from '../game/missions';
import { dailyPuzzle, puzzleLadder } from '../game/puzzle';
import { effectiveProfile, useApp } from '../store';
import { PuzzlePlay } from './PuzzlePlay';
import '../game/game.css';

const G = t.game;
const M = G.mission;

type Screen = { name: 'menu' } | { name: 'puzzles' } | { name: 'puzzle'; index: number } | { name: 'daily' } | { name: 'missions' } | { name: 'creative' };

const todayKey = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

/** Levels and missions open one after another: the next once the one before has a star. */
const isOpen = (progress: Record<string, number>, keys: string[], i: number) => i === 0 || (progress[keys[i - 1]] ?? 0) > 0;

function Stars({ n }: { n: number }) {
  return <span className="lv-stars">{G.starsOf(n)}</span>;
}

function PuzzleMap({ open }: { open: (i: number) => void }) {
  const s = useApp();
  const profile = effectiveProfile(s.brandId, s.calibration[s.brandId]);
  const ladder = useMemo(() => puzzleLadder(profile), [profile]);
  const keys = ladder.map((_, i) => `puzzle:${i}`);
  const tiers = [...new Set(ladder.map((l) => l.tier))];
  return (
    <div className="lv-map">
      <p className="note">{G.puzzle.howTo}</p>
      {tiers.map((tier) => (
        <section key={tier} className="lv-tier">
          <h3>{G.tiers[tier]}</h3>
          <div className="lv-grid">
            {ladder.map((l, i) =>
              l.tier !== tier ? null : (
                <button key={l.id} className={`lv-card ${isOpen(s.progress, keys, i) ? '' : 'locked'}`} disabled={!isOpen(s.progress, keys, i)} onClick={() => open(i)} title={isOpen(s.progress, keys, i) ? '' : G.locked}>
                  <span className="lv-no">{G.levelNo(i + 1)}</span>
                  <span className="lv-emoji">{isOpen(s.progress, keys, i) ? l.emoji : '🔒'}</span>
                  <span className="lv-name">{l.name}</span>
                  <span className="lv-meta">{G.puzzle.gaps(l.slots.length)}</span>
                  <Stars n={s.progress[keys[i]] ?? 0} />
                </button>
              ),
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

function MissionList() {
  const s = useApp();
  const keys = MISSIONS.map((m) => `mission:${m.id}`);
  const tiers = [...new Set(MISSIONS.map((m) => m.tier))];
  const play = (m: Mission) => {
    const c = M.cards[m.id];
    s.openEditor({ name: `${m.emoji} ${c.title}`, description: c.brief, modules: [] }, null, m.id);
  };
  return (
    <div className="lv-map">
      <p className="note">{M.list}</p>
      {tiers.map((tier) => (
        <section key={tier} className="lv-tier">
          <h3>{G.tiers[tier]}</h3>
          <div className="mission-grid">
            {MISSIONS.map((m, i) => {
              if (m.tier !== tier) return null;
              const ok = isOpen(s.progress, keys, i);
              const c = M.cards[m.id];
              return (
                <button key={m.id} className={`mission-card ${ok ? '' : 'locked'}`} disabled={!ok} onClick={() => play(m)} title={ok ? '' : G.locked}>
                  <span className="mission-head">
                    <span className="lv-emoji">{ok ? m.emoji : '🔒'}</span>
                    <span className="lv-name">{c.title}</span>
                    <Stars n={s.progress[keys[i]] ?? 0} />
                  </span>
                  <span className="card-desc">{c.brief}</span>
                  <ul className="mission-goals">
                    {m.goals.map((g, k) => (
                      <li key={k}>{M.goal(g)}</li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function Creative() {
  const s = useApp();
  const [reshuffle, setReshuffle] = useState(0);
  const cards = useMemo(() => {
    const all = [...G.challenges];
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    return all.slice(0, 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reshuffle]);
  return (
    <div className="game-creative">
      <h2>{G.creativeTitle}</h2>
      <p className="note">{G.creativeHint}</p>
      <div className="grid">
        {cards.map((c) => (
          <button key={c.id} className="card" onClick={() => s.openEditor({ name: `${c.emoji} ${c.title}`, description: c.brief, modules: [] }, null, 'creative')}>
            <span className="card-emoji">{c.emoji}</span>
            <span className="card-name">{c.title}</span>
            <span className="card-desc">{c.brief}</span>
            <span className="card-meta">{G.go}</span>
          </button>
        ))}
      </div>
      <button className="btn" onClick={() => setReshuffle(reshuffle + 1)}>
        {G.another}
      </button>
    </div>
  );
}

export function Game() {
  const s = useApp();
  const [st, setSt] = useState<Screen>(() => ({ name: s.gameEntry === 'missions' ? 'missions' : s.gameEntry === 'creative' ? 'creative' : 'menu' }));
  const profile = useMemo(() => effectiveProfile(s.brandId, s.calibration[s.brandId]), [s.brandId, s.calibration]);
  const ladder = useMemo(() => puzzleLadder(profile), [profile]);
  const today = useMemo(() => new Date(), []);
  const daily = useMemo(() => dailyPuzzle(today, s.level, profile), [today, s.level, profile]);
  const dailyKey = `daily:${todayKey(today)}`;

  const back = () => {
    if (st.name === 'menu') return s.goHome();
    if (st.name === 'puzzle') return setSt({ name: 'puzzles' });
    setSt({ name: 'menu' });
  };
  const playing = st.name === 'puzzle' || st.name === 'daily';

  return (
    <div className={`game ${playing ? 'playing' : ''}`}>
      <header className="game-head">
        <button className="btn ghost" onClick={back}>
          ← {t.back}
        </button>
        <h1>
          {st.name === 'menu' && `🎮 ${G.title}`}
          {(st.name === 'puzzles' || st.name === 'puzzle') && `${G.modes.puzzle.emoji} ${G.modes.puzzle.name}`}
          {st.name === 'puzzle' && ` · ${G.levelNo(st.index + 1)}`}
          {st.name === 'daily' && `${G.modes.daily.emoji} ${G.puzzle.daily(todayKey(today))}`}
          {st.name === 'missions' && `${G.modes.math.emoji} ${G.modes.math.name}`}
          {st.name === 'creative' && `${G.modes.creative.emoji} ${G.modes.creative.name}`}
        </h1>
        <span className="spacer" />
        <span className="stars">{G.stars(s.stars)}</span>
      </header>

      {st.name === 'menu' && (
        <div className="game-menu">
          {(['puzzle', 'math', 'daily', 'creative'] as const).map((m) => (
            <button
              key={m}
              className="card game-mode"
              onClick={() => setSt({ name: m === 'puzzle' ? 'puzzles' : m === 'math' ? 'missions' : m } as Screen)}
            >
              <span className="card-emoji">{G.modes[m].emoji}</span>
              <span className="card-name">{G.modes[m].name}</span>
              <span className="card-desc">{G.modes[m].desc}</span>
              {m === 'daily' && <Stars n={s.progress[dailyKey] ?? 0} />}
            </button>
          ))}
        </div>
      )}
      {st.name === 'puzzles' && <PuzzleMap open={(index) => setSt({ name: 'puzzle', index })} />}
      {st.name === 'puzzle' && (
        // A fresh game for every level: the pieces (and their state) differ from level to level.
        <PuzzlePlay
          key={ladder[st.index].id}
          level={ladder[st.index]}
          label={G.levelNo(st.index + 1)}
          storeKey={`puzzle:${st.index}`}
          onBack={() => setSt({ name: 'puzzles' })}
          onNext={st.index + 1 < ladder.length ? () => setSt({ name: 'puzzle', index: st.index + 1 }) : undefined}
        />
      )}
      {st.name === 'daily' && <PuzzlePlay key={daily.id} level={daily} label={G.modes.daily.name} storeKey={dailyKey} onBack={() => setSt({ name: 'menu' })} />}
      {st.name === 'missions' && <MissionList />}
      {st.name === 'creative' && <Creative />}
    </div>
  );
}
