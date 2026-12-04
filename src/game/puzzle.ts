import {
  compileDesign,
  flapBasis,
  planDesign,
  snapTilt,
  tiltFromPoint,
  type BrandProfile,
  type FlapModule,
  type Tile,
  type TileColor,
  type TileKind,
  type Vec3,
} from '../core';
import { PRESETS } from '../presets';
import { edgeUse, sameTile } from './measure';

/**
 * 磁力修補師: a model with gaps, spare pieces beside it. The child drags a piece to an open edge
 * of the model (it snaps on like a magnet, hinged on that edge), turns it about the edge, and a
 * piece that lands exactly on a gap locks in. Everything here is pure so the levels and the
 * judging can be tested; the screen only shows them.
 */

export type Rng = () => number;
export type FlapShape = NonNullable<FlapModule['shape']>;

/** Seeded random numbers (mulberry32): the same level number always gives the same puzzle. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shuffle = <T,>(xs: T[], rng: Rng): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Tile kinds a single hinged piece can be (cars, arches and spiral slides are not loose pieces). */
const PIECE_SHAPE: Partial<Record<TileKind, FlapShape>> = {
  square: 'square',
  bigSquare: 'bigSquare',
  rect: 'rect',
  triEq: 'triEq',
  triIso: 'triIso',
  triRight: 'triRight',
  winSquare: 'winSquare',
  winTri: 'winTri',
  holeSquare: 'holeSquare',
  winGrid: 'winGrid',
  winRect: 'winRect',
  door: 'door',
  slide: 'slide',
  quarter: 'quarter',
};

export const pieceShape = (kind: TileKind): FlapShape | null => PIECE_SHAPE[kind] ?? null;

/** Right-angle tiles look different turned over; the rest are the same either way. */
export const canFlip = (kind: TileKind) => kind === 'triRight' || kind === 'quarter';

/** An open edge of the model a piece can snap onto (millimetres). */
export interface Target {
  key: string;
  owner: string;
  P: Vec3;
  Q: Vec3;
  /** Edge length in cells. */
  cells: number;
  /** 0° direction (out of the owner tile, across the edge) and the way a positive tilt turns. */
  dir: Vec3;
  lift: Vec3;
}

/** Where a piece sits on the model: which edge, turned over or not, at what angle. */
export interface Pose {
  target: string;
  flip: boolean;
  tilt: number;
}

export interface Piece {
  id: string;
  kind: TileKind;
  color: TileColor;
}

export interface Slot {
  /** The tile that was taken out: the piece must land exactly here. */
  tile: Tile;
  /** One way to fill it (for hints, and to prove the level can be solved). */
  pose: Pose;
}

export interface PuzzleLevel {
  id: string;
  /** 1 (3–4 歲) … 5 (8 歲以上). */
  tier: number;
  name: string;
  emoji: string;
  /** What is left of the model. */
  model: Tile[];
  slots: Slot[];
  /** Right pieces first, then the decoys; shown in `order`. */
  pieces: Piece[];
  /** Start cell [x, z] of each piece on the tray beside the model. */
  tray: Record<string, [number, number]>;
  /**
   * hintAfter: seconds with no gap filled before an arrow shows where a gap is (the child tries
   * first; nothing flashes). autoTilt / autoFlip: a piece on the right edge turns itself to fit.
   */
  help: { hintAfter: number; autoTilt: boolean; autoFlip: boolean };
  /** Seconds for the third star. */
  par: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const centre = (v: Vec3[]): Vec3 => v.reduce((a, x) => [a[0] + x[0] / v.length, a[1] + x[1] / v.length, a[2] + x[2] / v.length], [0, 0, 0]);
const near = (a: Vec3, b: Vec3, tol = 2) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= tol;
const r5 = (x: number) => Math.round(x * 1e5) / 1e5;

/** Open edges of these tiles (used by fewer than two of them), each with the tile it belongs to. */
export function targetsOf(tiles: Tile[], U: number): Target[] {
  const use = edgeUse(tiles);
  const out: Target[] = [];
  for (const t of tiles) {
    const w = t.verts;
    const c = centre(w);
    let nrm = unit(
      ((a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] as Vec3)(sub(w[1], w[0]), sub(w[2], w[0])),
    );
    const lead = Math.abs(nrm[1]) > 1e-6 ? nrm[1] : Math.abs(nrm[0]) > 1e-6 ? nrm[0] : nrm[2];
    if (lead < 0) nrm = [-nrm[0], -nrm[1], -nrm[2]];
    w.forEach((P, i) => {
      const Q = w[(i + 1) % w.length];
      const len = Math.hypot(...sub(Q, P));
      const cells = Math.round(len / U);
      if (cells < 1 || cells > 2 || Math.abs(len - cells * U) > 1) return;
      if ([...use.values()].some((e) => e.n >= 2 && ((near(e.a, P) && near(e.b, Q)) || (near(e.a, Q) && near(e.b, P))))) return;
      const axis = unit(sub(Q, P));
      const out1 = sub([(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2, (P[2] + Q[2]) / 2], c);
      const al = out1[0] * axis[0] + out1[1] * axis[1] + out1[2] * axis[2];
      const dir = unit([out1[0] - axis[0] * al, out1[1] - axis[1] * al, out1[2] - axis[2] * al]);
      out.push({ key: `${t.id}/${i}`, owner: t.id, P, Q, cells, dir: dir.map(r5) as Vec3, lift: nrm.map(r5) as Vec3 });
    });
  }
  return out;
}

/** The hinged tile for a piece on a target edge, or null when that edge does not fit the piece. */
export function flapOn(piece: Piece, t: Target, flip: boolean, tilt: number, U: number): FlapModule | null {
  const base = pieceShape(piece.kind);
  if (!base) return null;
  let shape: FlapShape = base;
  if (base === 'rect') shape = t.cells === 1 ? 'rect' : 'rectLong';
  else if (base === 'bigSquare') {
    if (t.cells !== 2) return null;
  } else if (t.cells !== 1) return null;
  const [A, B] = flip ? [t.Q, t.P] : [t.P, t.Q];
  const cell = (v: Vec3): Vec3 => [r5(v[0] / U), r5(v[1] / U), r5(v[2] / U)];
  return { id: piece.id, type: 'flap', edge: [cell(A), cell(B)], toward: 'up', shape, tilt, color: piece.color, dir: t.dir, lift: t.lift };
}

/** A piece lying flat on the floor with its back-left corner at cell [x, z]. */
export function flapOnFloor(piece: Piece, cell: [number, number]): FlapModule {
  const base = pieceShape(piece.kind) ?? 'square';
  const [x, z] = cell;
  const w = base === 'bigSquare' ? 2 : 1;
  return { id: piece.id, type: 'flap', edge: [[x, 0, z], [x + w, 0, z]], toward: 'front', shape: base, tilt: 0, color: piece.color };
}

/** The one tile a hinged piece makes. */
export function flapTile(flap: FlapModule, profile: BrandProfile): Tile | null {
  const c = compileDesign({ name: 'piece', modules: [flap] }, profile);
  return c.tiles[0] ?? null;
}

/**
 * The wanted angle for a piece on this edge, or the first of a few others that gives a real tile;
 * null when none does. A piece turned into the floor (e.g. hanging down from the foot of a wall)
 * makes no tile at all, and would vanish from the screen.
 */
export function visibleTilt(piece: Piece, t: Target, flip: boolean, want: number, profile: BrandProfile): number | null {
  const U = profile.unit.mm;
  for (const tilt of [want, 0, 90, -90, 45, -45, 135, -135]) {
    const f = flapOn(piece, t, flip, tilt, U);
    if (f && flapTile(f, profile)) return tilt;
  }
  return null;
}

/** Corners may be this far off (mm) and the piece still counts as in place. */
export const fitTol = (U: number) => U * 0.12;

/** Index of the open gap this tile fills exactly, or -1. */
export function fillsSlot(level: PuzzleLevel, tile: Tile, filled: ReadonlySet<number>, U: number): number {
  return level.slots.findIndex((s, i) => !filled.has(i) && sameTile(tile, s.tile, fitTol(U)));
}

/** One way to put a piece of the gap's kind exactly into it, using the open edges given. */
export function solveSlot(slot: Tile, targets: Target[], profile: BrandProfile): Pose | null {
  const U = profile.unit.mm;
  const piece: Piece = { id: 'probe', kind: slot.kind, color: slot.color };
  const c = centre(slot.verts);
  for (const t of targets) {
    const onEdge = slot.verts.some((v) => near(v, t.P)) && slot.verts.some((v) => near(v, t.Q));
    if (!onEdge) continue;
    for (const flip of canFlip(slot.kind) ? [false, true] : [false]) {
      const f0 = flapOn(piece, t, flip, 0, U);
      const b = f0 && flapBasis(f0, U);
      if (!f0 || !b) continue;
      const exact = tiltFromPoint(b, c);
      for (const tilt of [...new Set([snapTilt(exact), Math.round(exact / 5) * 5])]) {
        const tile = flapTile({ ...f0, tilt }, profile);
        if (tile && sameTile(tile, slot, fitTol(U))) return { target: t.key, flip, tilt };
      }
    }
  }
  return null;
}

/**
 * The piece sits where an open gap is (right edge, angle within `snapDeg`), but the gap takes another
 * kind of tile (a plain square where a round-window tile was): that kind, or null. Lets the game say
 * "right place, other piece" instead of "wrong place".
 */
export function kindNeededAt(level: PuzzleLevel, piece: Piece, target: Target, pose: Pose, open: number[], profile: BrandProfile, snapDeg: number): TileKind | null {
  for (const i of open) {
    const slot = level.slots[i].tile;
    if (slot.kind === piece.kind) continue;
    const fit = solveSlot({ ...slot, kind: piece.kind }, [target], profile);
    if (fit && (!canFlip(piece.kind) || fit.flip === pose.flip) && Math.abs(fit.tilt - pose.tilt) <= snapDeg) return slot.kind;
  }
  return null;
}

/** How each stage of the ladder plays. */
interface Stage {
  tier: number;
  slots: number;
  decoys: number;
  /** Size of model to pick from. */
  tiles: [number, number];
  kinds: TileKind[] | null;
}

const STAGES: Stage[] = [
  { tier: 1, slots: 1, decoys: 0, tiles: [4, 8], kinds: ['square'] },
  { tier: 1, slots: 1, decoys: 1, tiles: [4, 10], kinds: ['square', 'triEq'] },
  { tier: 1, slots: 1, decoys: 1, tiles: [4, 12], kinds: ['square', 'triEq'] },
  { tier: 2, slots: 2, decoys: 1, tiles: [5, 16], kinds: ['square', 'triEq', 'rect'] },
  { tier: 2, slots: 2, decoys: 1, tiles: [5, 20], kinds: ['square', 'triEq', 'rect', 'triIso'] },
  { tier: 2, slots: 2, decoys: 2, tiles: [6, 24], kinds: null },
  { tier: 3, slots: 2, decoys: 1, tiles: [6, 30], kinds: null },
  { tier: 3, slots: 2, decoys: 2, tiles: [8, 36], kinds: null },
  { tier: 3, slots: 3, decoys: 2, tiles: [8, 40], kinds: null },
  { tier: 4, slots: 3, decoys: 2, tiles: [8, 50], kinds: null },
  { tier: 4, slots: 3, decoys: 3, tiles: [10, 60], kinds: null },
  { tier: 4, slots: 3, decoys: 3, tiles: [10, 70], kinds: null },
  { tier: 5, slots: 4, decoys: 3, tiles: [10, 90], kinds: null },
  { tier: 5, slots: 4, decoys: 4, tiles: [12, 110], kinds: null },
  { tier: 5, slots: 4, decoys: 4, tiles: [12, 140], kinds: null },
];

export const PUZZLE_COUNT = STAGES.length;

/** Pieces that look like the right one (for the older children). */
const LOOKALIKE: Partial<Record<TileKind, TileKind[]>> = {
  square: ['rect', 'bigSquare', 'winSquare'],
  triEq: ['triIso', 'triRight', 'winTri'],
  triIso: ['triEq', 'triRight'],
  triRight: ['triEq', 'quarter'],
  rect: ['square', 'winRect'],
  bigSquare: ['square'],
  winSquare: ['holeSquare', 'square'],
  winTri: ['triEq'],
};
const PLAIN: TileKind[] = ['square', 'triEq', 'rect', 'triRight'];

const models = new Map<string, { name: string; emoji: string; tiles: Tile[] }[]>();
function modelsFor(profile: BrandProfile) {
  const k = `${profile.id}:${profile.unit.mm}:${profile.isoLeg.mm}:${profile.thickness.mm}`;
  let m = models.get(k);
  if (!m) {
    m = PRESETS.map((p) => ({ name: p.design.name, emoji: p.emoji, tiles: planDesign(p.design, profile).tiles }));
    models.set(k, m);
  }
  return m;
}

/** Stage settings for a level number (0-based); past the ladder it repeats the hardest stage. */
export function stageOf(index: number): Stage {
  return STAGES[Math.min(index, STAGES.length - 1)];
}

/**
 * Build a level from a built-in model: take out gaps that a single piece can fill from an edge of
 * what is left, and lay the right pieces plus decoys on the tray. Deterministic for a seed.
 */
export function makePuzzle(index: number, profile: BrandProfile, seed = 1000 + index, avoid: string[] = []): PuzzleLevel {
  const stage = stageOf(index);
  const rng = seeded(seed);
  const U = profile.unit.mm;
  const pool = modelsFor(profile).filter((m) => m.tiles.length >= stage.tiles[0] && m.tiles.length <= stage.tiles[1]);
  const mixed = shuffle(pool.length ? pool : modelsFor(profile), rng);
  // Models used by the levels just before go last, so neighbouring levels look different.
  const choices = [...mixed.filter((m) => !avoid.includes(m.name)), ...mixed.filter((m) => avoid.includes(m.name))];
  for (const m of choices) {
    const can = shuffle(
      m.tiles.filter((t) => pieceShape(t.kind) && (!stage.kinds || stage.kinds.includes(t.kind))),
      rng,
    );
    let chosen: Tile[] = [];
    let poses: Pose[] = [];
    for (const t of can) {
      if (chosen.length >= stage.slots) break;
      const trial = [...chosen, t];
      const ids = new Set(trial.map((x) => x.id));
      const rest = m.tiles.filter((x) => !ids.has(x.id));
      const targets = targetsOf(rest, U);
      const ps = trial.map((s) => solveSlot(s, targets, profile));
      if (ps.every(Boolean)) {
        chosen = trial;
        poses = ps as Pose[];
      }
    }
    if (chosen.length < stage.slots) continue;
    const ids = new Set(chosen.map((x) => x.id));
    const model = m.tiles.filter((x) => !ids.has(x.id));
    const right: Piece[] = chosen.map((s, i) => ({ id: `p${i}`, kind: s.kind, color: s.color }));
    const colours = [...new Set(m.tiles.map((x) => x.color))];
    const decoys: Piece[] = [];
    for (let i = 0; i < stage.decoys; i++) {
      const like = stage.tier >= 4 ? (LOOKALIKE[chosen[i % chosen.length].kind] ?? PLAIN) : PLAIN;
      const opts = like.filter((k) => !chosen.some((s) => s.kind === k));
      const kind = opts.length ? opts[Math.floor(rng() * opts.length)] : 'rect';
      decoys.push({ id: `d${i}`, kind, color: stage.tier >= 4 ? chosen[i % chosen.length].color : colours[Math.floor(rng() * colours.length)] });
    }
    const pieces = shuffle([...right, ...decoys], rng);
    // Tray: a column of cells to the right of the model, a free cell between pieces.
    const xs = m.tiles.flatMap((t) => t.verts.map((v) => v[0]));
    const zs = m.tiles.flatMap((t) => t.verts.map((v) => v[2]));
    const tx = Math.ceil(Math.max(...xs) / U) + 1;
    const z0 = Math.floor(Math.min(...zs) / U);
    const tray: Record<string, [number, number]> = {};
    let z = z0;
    for (const p of pieces) {
      tray[p.id] = [tx, z];
      z += pieceShape(p.kind) === 'bigSquare' || pieceShape(p.kind) === 'rect' || pieceShape(p.kind) === 'door' || pieceShape(p.kind) === 'slide' || pieceShape(p.kind) === 'winRect' ? 3 : 2;
    }
    const tier = stage.tier;
    return {
      id: `puzzle-${index}-${seed}`,
      tier,
      name: m.name,
      emoji: m.emoji,
      model,
      slots: chosen.map((tile, i) => ({ tile, pose: poses[i] })),
      pieces,
      tray,
      help: { hintAfter: [12, 18, 25, 35, 45][tier - 1] ?? 45, autoTilt: tier <= 2, autoFlip: tier <= 3 },
      par: Math.round(20 + stage.slots * (tier <= 2 ? 20 : 35)),
    };
  }
  throw new Error(`no puzzle for level ${index}`);
}

const ladders = new Map<string, PuzzleLevel[]>();
/** The whole ladder of levels, each avoiding the models of the two before it. */
export function puzzleLadder(profile: BrandProfile): PuzzleLevel[] {
  const k = `${profile.id}:${profile.unit.mm}:${profile.isoLeg.mm}:${profile.thickness.mm}`;
  let l = ladders.get(k);
  if (!l) {
    l = [];
    for (let i = 0; i < STAGES.length; i++) l.push(makePuzzle(i, profile, 1000 + i, l.slice(-2).map((x) => x.name)));
    ladders.set(k, l);
  }
  return l;
}

/** Today's puzzle: the stage follows the child's age, the model changes every day. */
export function dailyPuzzle(date: Date, ageLevel: number, profile: BrandProfile): PuzzleLevel {
  const day = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const index = [0, 2, 5, 8, 11, 14][Math.max(0, Math.min(5, ageLevel - 1))];
  return { ...makePuzzle(index, profile, day), id: `daily-${day}` };
}

/** Stars for a finished puzzle: done, at most one wrong drop, and quick without a hint. */
export function puzzleStars(mistakes: number, seconds: number, hints: number, par: number): 1 | 2 | 3 {
  if (mistakes <= 1 && hints === 0 && seconds <= par) return 3;
  return mistakes <= 1 ? 2 : 1;
}

/** Shortest distance (mm) from a pointer ray to the middle of an edge. */
export function rayToEdge(origin: Vec3, dir: Vec3, t: Target): number {
  const m: Vec3 = [(t.P[0] + t.Q[0]) / 2, (t.P[1] + t.Q[1]) / 2, (t.P[2] + t.Q[2]) / 2];
  const v = sub(m, origin);
  const s = Math.max(0, v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]);
  return Math.hypot(v[0] - dir[0] * s, v[1] - dir[1] * s, v[2] - dir[2] * s);
}
