import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { flapBasis, snapTilt, tiltFromPoint, tiltPoint, type FlapModule, type Tile, type Vec3 } from '../core';
import {
  canFlip,
  fillsSlot,
  flapOn,
  flapOnFloor,
  flapTile,
  pieceShape,
  puzzleStars,
  rayToEdge,
  solveSlot,
  targetsOf,
  visibleTilt,
  kindNeededAt,
  type Piece,
  type Pose,
  type PuzzleLevel,
} from '../game/puzzle';
import { effectiveProfile, useApp } from '../store';
import { frameTiles, Scene, type HandleSpec, type SceneInteraction, type TileState } from './Scene';
import { TileIcon } from './TileIcon';
import { speak, stopSpeaking } from './speech';

const G = t.game;
const P = G.puzzle;
const V = G.voice;
/** A piece turned this close (degrees) to the angle that fills a gap snaps into it. */
const SNAP_DEG = 12;
/** One press of ↺ / ↻. */
const TURN_STEP = 15;

/** Where a piece is: on the tray, snapped onto an edge of the model, or locked into a gap. */
type Place = { at: 'tray'; cell: [number, number] } | { at: 'dock'; pose: Pose } | { at: 'locked'; slot: number };

export interface PuzzleResult {
  stars: number;
  gain: number;
}

/**
 * 磁力修補師: drag the spare pieces from the tray to the gaps. Near an open edge a piece snaps on
 * (hinged there, like the editor's magnet docking); turn it about that edge with the orange dot
 * or the buttons. A piece that lands exactly on a gap locks in.
 */
export function PuzzlePlay({ level, label, storeKey, onBack, onNext }: { level: PuzzleLevel; label: string; storeKey: string; onBack: () => void; onNext?: () => void }) {
  const s = useApp();
  /** Read aloud when the parent left 自動讀出 on (the 🔊 button always reads). */
  const say = (text: string) => {
    if (useApp.getState().autoSpeak) speak(text);
  };
  const intro = V.puzzleIntro(label, level.name, level.slots.length, !level.help.autoTilt);
  const profile = useMemo(() => effectiveProfile(s.brandId, s.calibration[s.brandId]), [s.brandId, s.calibration]);
  const U = profile.unit.mm;
  const start = (): Record<string, Place> => Object.fromEntries(level.pieces.map((p) => [p.id, { at: 'tray', cell: level.tray[p.id] }]));
  const [places, setPlaces] = useState<Record<string, Place>>(start);
  const placesRef = useRef(places);
  placesRef.current = places;
  const [selected, setSelected] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'bad' | 'info' } | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  /** The 💡 button was pressed: the arrow shows until the next gap is filled. */
  const [hintOn, setHintOn] = useState(false);
  const [t0, setT0] = useState(() => Date.now());
  /** When a gap was last filled (or the level began): the arrow comes after a while with no progress. */
  const [progressAt, setProgressAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [won, setWon] = useState<PuzzleResult | null>(null);
  const drag = useRef<{ id: string; target: string | null } | null>(null);

  // 再玩: start this level again (a new level is a new component, see Game.tsx).
  const reset = () => {
    setPlaces(start());
    setSelected(null);
    setMsg(null);
    setMistakes(0);
    setHints(0);
    setHintOn(false);
    setT0(Date.now());
    setProgressAt(Date.now());
    setWon(null);
    say(intro);
  };
  // Each level starts by telling the child what to do; leaving the level stops the voice.
  useEffect(() => {
    say(intro);
    return stopSpeaking;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (won) return;
    const h = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(h);
  }, [won]);
  const seconds = Math.max(0, Math.round(((won ? now : now) - t0) / 1000));

  const pieceOf = (id: string) => level.pieces.find((p) => p.id === id)!;
  const filled = useMemo(() => new Set(Object.values(places).flatMap((p) => (p.at === 'locked' ? [p.slot] : []))), [places]);
  const lockedTiles = useMemo(() => level.slots.filter((_, i) => filled.has(i)).map((s) => s.tile), [level, filled]);
  // Open edges of the model and of the pieces already locked in: where a piece can snap on.
  const targets = useMemo(() => targetsOf([...level.model, ...lockedTiles], U), [level, lockedTiles, U]);

  const flapOf = (piece: Piece, place: Place): FlapModule | null => {
    if (place.at === 'tray') return flapOnFloor(piece, place.cell);
    if (place.at === 'dock') {
      const tg = targets.find((x) => x.key === place.pose.target);
      return tg ? flapOn(piece, tg, place.pose.flip, place.pose.tilt, U) : null;
    }
    return null;
  };

  /** Does this pose give a real tile? (Turned into the floor, the compiler refuses it.) */
  const shows = (piece: Piece, pose: Pose): boolean => {
    const tg = targets.find((x) => x.key === pose.target);
    const f = tg && flapOn(piece, tg, pose.flip, pose.tilt, U);
    return Boolean(f && flapTile(f, profile));
  };
  /** The wanted angle on this edge, or the nearest of a few that stay above the floor; null if none does. */
  const showingTilt = (piece: Piece, target: string, flip: boolean, want: number): number | null => {
    const tg = targets.find((x) => x.key === target);
    return tg ? visibleTilt(piece, tg, flip, want, profile) : null;
  };

  // The tiles on screen: what is left of the model, the locked pieces (exactly in their gap), the loose pieces.
  const pieceTiles = useMemo(() => {
    const out: Tile[] = [];
    for (const p of level.pieces) {
      const pl = places[p.id];
      if (pl.at === 'locked') {
        out.push({ ...level.slots[pl.slot].tile, id: `lock-${p.id}`, moduleId: `lock-${p.id}`, color: p.color });
        continue;
      }
      const f = flapOf(p, pl);
      // Never invisible: a piece whose pose makes no tile is shown back on the tray.
      const tile = (f && flapTile(f, profile)) ?? flapTile(flapOnFloor(p, level.tray[p.id]), profile);
      if (tile) out.push({ ...tile, id: p.id, moduleId: p.id });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, targets, level, profile]);
  const tiles = useMemo(() => [...level.model, ...pieceTiles], [level, pieceTiles]);
  // The camera frames the model and the tray as they were at the start, and stays put.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const frame = useMemo(() => {
    const f = frameTiles([...level.model, ...level.slots.map((x) => x.tile), ...pieceTiles]);
    return { ...f, radius: f.radius * 0.8 };
  }, [level.id]);

  const openSlots = level.slots.filter((_, i) => !filled.has(i));
  // No outline of the gaps up front: the child looks and tries first. After a while with no gap
  // filled (or on 💡) a bouncing arrow points at one gap.
  const autoHint = !won && now - progressAt >= level.help.hintAfter * 1000;
  const hintSlot = (hintOn || autoHint) && openSlots.length ? openSlots[0].tile : null;
  // Say it once when the arrow comes up.
  const hintShown = useRef<string | null>(null);
  useEffect(() => {
    const id = hintSlot?.id ?? null;
    if (id && hintShown.current !== id) say(V.hint);
    hintShown.current = id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintSlot?.id]);

  /** Way to put this piece on this edge so it fills a gap, if there is one. */
  const fitOn = (piece: Piece, key: string): Pose | null => {
    const tg = targets.find((x) => x.key === key);
    if (!tg) return null;
    for (const sl of openSlots) {
      if (sl.tile.kind !== piece.kind) continue;
      const pose = solveSlot(sl.tile, [tg], profile);
      if (pose) return pose;
    }
    return null;
  };

  const finish = (next: Record<string, Place>) => {
    const done = level.slots.every((_, i) => Object.values(next).some((p) => p.at === 'locked' && p.slot === i));
    if (!done) return;
    const secs = Math.round((Date.now() - t0) / 1000);
    const stars = puzzleStars(mistakes, secs, hints, level.par);
    const gain = s.recordStars(storeKey, stars);
    setNow(Date.now());
    setWon({ stars, gain });
    setSelected(null);
    say(V.win(stars));
  };

  /** A piece that sits exactly on a gap locks in; one turned close to the right angle is pulled in (magnet). */
  const settle = (id: string, next: Record<string, Place>): Record<string, Place> => {
    let pl = next[id];
    if (pl.at !== 'dock') return next;
    const fit = fitOn(pieceOf(id), pl.pose.target);
    if (fit && fit.flip === pl.pose.flip && Math.abs(fit.tilt - pl.pose.tilt) <= SNAP_DEG) pl = { at: 'dock', pose: fit };
    const f = flapOf(pieceOf(id), pl);
    const tile = f && flapTile(f, profile);
    const taken = new Set(Object.values(next).flatMap((p) => (p.at === 'locked' ? [p.slot] : [])));
    const slot = tile ? fillsSlot(level, tile, taken, U) : -1;
    if (slot < 0) return next;
    const out = { ...next, [id]: { at: 'locked', slot } as Place };
    setMsg({ text: P.locked[slot % P.locked.length], tone: 'ok' });
    say(P.locked[slot % P.locked.length]);
    setProgressAt(Date.now());
    setHintOn(false);
    setSelected(null);
    finish(out);
    return out;
  };

  /** Right place, wrong kind of tile: say which tile the gap needs (not counted as a mistake). */
  const explainWrongKind = (id: string, pose: Pose): boolean => {
    const tg = targets.find((x) => x.key === pose.target);
    const open = level.slots.flatMap((_, i) => (filled.has(i) ? [] : [i]));
    const need = tg ? kindNeededAt(level, pieceOf(id), tg, pose, open, profile, SNAP_DEG) : null;
    if (!need) return false;
    const text = P.wrongKind(t.kindNames[need].replace(/（.*）/, ''));
    setMsg({ text, tone: 'info' });
    say(text);
    return true;
  };

  const interaction: SceneInteraction = {
    onDragStart: (tile) => {
      const pl = placesRef.current[tile.moduleId];
      if (!pl || pl.at === 'locked' || won) return false;
      drag.current = { id: tile.moduleId, target: pl.at === 'dock' ? pl.pose.target : null };
      setSelected(tile.moduleId);
      return true;
    },
    onDragMove: (_mm, ray) => {
      const d = drag.current;
      if (!d) return;
      const piece = pieceOf(d.id);
      // Magnet: the open edge nearest the pointer ray (that fits this piece) pulls the piece on.
      let best: { key: string; dist: number } | null = null;
      for (const tg of targets) {
        // Only edges the piece can really hang on (not one that would push it into the floor).
        if (!flapOn(piece, tg, false, 0, U) || showingTilt(piece, tg.key, false, 0) === null) continue;
        const dist = rayToEdge(ray.origin, ray.dir, tg);
        if (dist < U * 0.55 && (!best || dist < best.dist)) best = { key: tg.key, dist };
      }
      const cur = placesRef.current[d.id];
      let next: Place;
      if (best) {
        if (cur.at === 'dock' && cur.pose.target === best.key) return;
        const fit = fitOn(piece, best.key);
        const keep = cur.at === 'dock' ? cur.pose : null;
        const flip = level.help.autoFlip && fit ? fit.flip : (keep?.flip ?? false);
        const tilt = showingTilt(piece, best.key, flip, level.help.autoTilt && fit ? fit.tilt : 0) ?? showingTilt(piece, best.key, !flip, 0);
        if (tilt === null) return;
        next = { at: 'dock', pose: { target: best.key, flip: shows(piece, { target: best.key, flip, tilt }) ? flip : !flip, tilt } };
      } else {
        // Off the model: the piece lies on the floor under the pointer.
        if (Math.abs(ray.dir[1]) < 1e-6) return;
        const k = -ray.origin[1] / ray.dir[1];
        const x = ray.origin[0] + ray.dir[0] * k;
        const z = ray.origin[2] + ray.dir[2] * k;
        const w = pieceShape(piece.kind) === 'bigSquare' ? 2 : 1;
        const cell: [number, number] = [Math.round(x / U - w / 2), Math.round(z / U - 0.5)];
        if (cur.at === 'tray' && cur.cell[0] === cell[0] && cur.cell[1] === cell[1]) return;
        next = { at: 'tray', cell };
      }
      d.target = next.at === 'dock' ? next.pose.target : null;
      setPlaces({ ...placesRef.current, [d.id]: next });
    },
    onDragEnd: () => {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      const pl = placesRef.current[d.id];
      if (pl.at !== 'dock') return setMsg(null);
      const after = settle(d.id, placesRef.current);
      if (after !== placesRef.current) return setPlaces(after);
      // Snapped on but not in a gap: right place but another kind of tile, the right spot needing a
      // turn, or simply the wrong spot / piece.
      if (explainWrongKind(d.id, pl.pose)) return;
      if (fitOn(pieceOf(d.id), pl.pose.target)) {
        setMsg({ text: P.snapped, tone: 'info' });
        say(P.snapped);
      } else {
        setMistakes((n) => n + 1);
        setMsg({ text: P.wrongSpot, tone: 'bad' });
        say(P.wrongSpot);
      }
    },
  };

  const sel = selected ? level.pieces.find((p) => p.id === selected) ?? null : null;
  const selPlace = sel ? places[sel.id] : null;
  const docked = sel && selPlace?.at === 'dock' ? selPlace : null;
  const setPose = (pose: Pose, commit: boolean) => {
    // A turn into the floor is refused: the piece stays where it was.
    if (!sel || !shows(sel, pose)) return;
    const next = { ...placesRef.current, [sel.id]: { at: 'dock', pose } as Place };
    const after = commit ? settle(sel.id, next) : next;
    setPlaces(after);
    if (commit && after === next) explainWrongKind(sel.id, pose);
  };
  const turn = (deg: number) => docked && setPose({ ...docked.pose, tilt: Math.max(-170, Math.min(170, Math.round((docked.pose.tilt + deg) / 5) * 5)) }, true);

  // The orange dot on the far edge of a snapped piece: drag it round the hinge.
  const handles: HandleSpec[] = [];
  if (sel && docked) {
    const f = flapOf(sel, docked);
    const b = f && flapBasis(f, U);
    const tile = f && flapTile(f, profile);
    if (b && tile) {
      const reach = Math.max(
        ...tile.verts.map((v) => {
          const d: Vec3 = [v[0] - b.mid[0], v[1] - b.mid[1], v[2] - b.mid[2]];
          const al = d[0] * b.axis[0] + d[1] * b.axis[1] + d[2] * b.axis[2];
          return Math.hypot(d[0] - b.axis[0] * al, d[1] - b.axis[1] * al, d[2] - b.axis[2] * al);
        }),
      );
      const arc: Vec3[] = [];
      for (let a = -170; a <= 170; a += 10) arc.push(tiltPoint(b, a, reach));
      const pose = docked.pose;
      handles.push({
        key: 'tilt',
        at: tiltPoint(b, pose.tilt, reach),
        kind: 'rotate',
        label: `${Math.round(pose.tilt)}°`,
        plane: { point: b.mid, normal: b.axis },
        arc,
        onMove: (pt) => setPose({ ...pose, tilt: snapTilt(tiltFromPoint(b, pt)) }, false),
        onEnd: () => {
          const now2 = placesRef.current;
          const after = settle(sel.id, now2);
          if (after !== now2) setPlaces(after);
          else {
            const pl = now2[sel.id];
            if (pl.at === 'dock') explainWrongKind(sel.id, pl.pose);
          }
        },
      });
    }
  }

  if (hintSlot) {
    const v = hintSlot.verts;
    const c = v.reduce<Vec3>((a, p) => [a[0] + p[0] / v.length, a[1] + p[1] / v.length, a[2] + p[2] / v.length], [0, 0, 0]);
    const top = Math.max(...v.map((p) => p[1]));
    handles.push({ key: 'hint', at: [c[0], top + U * 0.55, c[2]], kind: 'hint', label: P.hintHere });
  }

  // A steady glow on the piece in hand (the editor's 'selected' pulses; nothing here flashes).
  const stateOf = (tile: Tile): TileState => (tile.moduleId === selected ? 'hover' : 'all');
  const doneCount = filled.size;

  return (
    <div className="puzzle">
      <div className="puzzle-top">
        <span className="puzzle-title">
          {level.emoji} {level.name}
        </span>
        <span className="puzzle-stat">{P.progress(doneCount, level.slots.length)}</span>
        <span className="puzzle-stat">{G.timer(seconds)}</span>
        {mistakes > 0 && <span className="puzzle-stat">{P.mistakes(mistakes)}</span>}
        <button className="btn small" onClick={() => speak(intro)}>
          {V.replay}
        </button>
        <span className="spacer" />
        <span className="puzzle-rules">{P.rules(level.par)}</span>
      </div>
      <div className="game-canvas puzzle-canvas">
        <Scene key={level.id} tiles={tiles} profile={profile} stateOf={stateOf} frame={frame} interaction={interaction} handles={handles} />
      </div>
      <div className="puzzle-bar">
        <div className="puzzle-help">
          <span>{P.howTo}</span>
          {!level.help.autoTilt && <span>{P.howToTurn}</span>}
          {!level.help.autoFlip && level.pieces.some((p) => canFlip(p.kind)) && <span>{P.howToFlip}</span>}
        </div>
        {msg && <div className={`puzzle-msg ${msg.tone}`}>{msg.text}</div>}
        <div className="puzzle-tools">
          {docked && sel && (
            <>
              <button className="btn" onClick={() => turn(-TURN_STEP)}>
                {P.turnLeft}
              </button>
              <button className="btn" onClick={() => turn(TURN_STEP)}>
                {P.turnRight}
              </button>
              {canFlip(sel.kind) && (
                <button className="btn" onClick={() => setPose({ ...docked.pose, flip: !docked.pose.flip }, true)}>
                  {P.flip}
                </button>
              )}
              <button
                className="btn"
                onClick={() => {
                  setPlaces({ ...placesRef.current, [sel.id]: { at: 'tray', cell: level.tray[sel.id] } });
                  setSelected(null);
                }}
              >
                {P.toTray}
              </button>
            </>
          )}
          {!won && (
            <button
              className="btn"
              disabled={Boolean(hintSlot)}
              onClick={() => {
                setHints((n) => n + 1);
                setHintOn(true);
                setMsg({ text: P.hintUsed, tone: 'info' });
              }}
            >
              {P.hint}
            </button>
          )}
          <span className="spacer" />
          <span className="puzzle-tray">
            {level.pieces.map((p) => (
              <span key={p.id} className={`tray-chip ${places[p.id].at === 'locked' ? 'used' : ''}`} title={t.kindNames[p.kind]}>
                <TileIcon kind={p.kind} size={26} />
              </span>
            ))}
          </span>
        </div>
      </div>
      {won && (
        <div className="game-win" role="dialog">
          <div className="win-card">
            <div className="win-stars">{G.starsOf(won.stars)}</div>
            <h2>{P.win}</h2>
            <p>
              {G.timer(seconds)} · {P.mistakes(mistakes)}
            </p>
            <p>{G.gained(won.gain)}</p>
            <div className="row">
              {onNext && (
                <button className="btn primary" onClick={onNext}>
                  {G.next}
                </button>
              )}
              <button className="btn" onClick={reset}>
                {G.again}
              </button>
              <button className="btn" onClick={onBack}>
                {G.back}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
