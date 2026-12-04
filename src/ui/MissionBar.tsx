import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import type { Tile } from '../core';
import { checkMission, missionStars, MISSIONS } from '../game/missions';
import { useApp } from '../store';
import { speak, stopSpeaking } from './speech';

const G = t.game;
const M = G.mission;
const V = G.voice;

const show = (v: number | boolean) => (typeof v === 'boolean' ? (v ? M.yes : M.no) : String(v));

/**
 * A maths mission in the studio: the goals with live ticks (checked from the planned tiles),
 * a clock, and the stars once every goal is met. Sits in the editor's top column, under the bar.
 */
export function MissionBar({ missionId, tiles, U, stable, busy }: { missionId: string; tiles: Tile[]; U: number; stable: boolean; busy: boolean }) {
  const s = useApp();
  const mission = MISSIONS.find((m) => m.id === missionId);
  const start = s.editor?.missionStart ?? Date.now();
  const [now, setNow] = useState(() => Date.now());
  const [won, setWon] = useState<{ stars: number; gain: number; secs: number } | null>(null);
  const [hidden, setHidden] = useState(false);
  const awarded = useRef(false);
  /** Goals already met, so only a newly met one is announced. */
  const metBefore = useRef<Set<number> | null>(null);
  const say = (text: string) => {
    if (useApp.getState().autoSpeak) speak(text);
  };
  const card = mission ? M.cards[mission.id] : null;
  const intro = mission && card ? V.missionIntro(card.title, card.brief, mission.goals.map(M.goal)) : '';
  useEffect(() => {
    const h = window.setInterval(() => setNow(Date.now()), 1000);
    // The card is read out when the mission opens; leaving stops the voice.
    if (intro) say(intro);
    return () => {
      window.clearInterval(h);
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = mission ? checkMission(mission, tiles, U, stable) : null;
  const metNow = st ? st.goals.flatMap((g, i) => (g.ok ? [i] : [])) : [];
  const metKey = metNow.join(',');
  useEffect(() => {
    if (!st || busy) return;
    const before = metBefore.current;
    metBefore.current = new Set(metNow);
    if (!before || st.done) return;
    const fresh = metNow.find((i) => !before.has(i));
    if (fresh !== undefined) say(V.goalDone(M.goal(st.goals[fresh].goal)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metKey, busy]);
  if (!mission || !card || !st) return null;
  const secs = Math.round(((won ? start + won.secs * 1000 : now) - start) / 1000);
  // Judge only a settled build (not while something is being dragged).
  if (st.done && !busy && !awarded.current) {
    awarded.current = true;
    const stars = missionStars(stable, Math.round((Date.now() - start) / 1000), mission.par);
    // Recording is a store update: do it after this render.
    queueMicrotask(() => {
      setWon({ stars, gain: s.recordStars(`mission:${mission.id}`, stars), secs: Math.round((Date.now() - start) / 1000) });
      say(V.missionDone(stars));
    });
  }
  return (
    <div className={`mission-bar ${st.done ? 'done' : ''}`}>
      <div className="mission-bar-head">
        <strong>
          {mission.emoji} {card.title}
        </strong>
        <span className="mission-brief">{card.brief}</span>
        <span className="mission-time">{G.timer(secs)}</span>
        <button className="btn small" onClick={() => speak(intro)}>
          {V.replay}
        </button>
      </div>
      <ul className="mission-checks">
        {st.goals.map((g, i) => (
          <li key={i} className={g.ok ? 'ok' : ''}>
            {g.ok ? '✅' : '⬜'} {M.goal(g.goal)}
            {!g.ok && <span className="mission-now">{g.goal.type === 'only' ? (Number(g.now) > 0 ? M.others(Number(g.now)) : '') : M.now(show(g.now))}</span>}
          </li>
        ))}
      </ul>
      <div className="mission-rules">{M.rules(mission.par)}</div>
      {won && !hidden && (
        <div className="mission-win">
          <span className="win-stars">{G.starsOf(won.stars)}</span>
          <strong>{M.done}</strong>
          <span>{G.gained(won.gain)}</span>
          <button className="btn primary" onClick={s.closeEditor}>
            {M.toList}
          </button>
          <button className="btn" onClick={() => setHidden(true)}>
            {M.keep}
          </button>
        </div>
      )}
    </div>
  );
}
