import type { Tile } from './types';
import type { PlacedModule } from './compile';

export type Level = 1 | 2 | 3 | 4 | 5 | 6;

export interface LevelInfo {
  level: Level;
  /** Ages as text, e.g. "3–4". */
  ages: string;
  /** Most tiles a build at this level should have. */
  maxTiles: number;
  /** Most tiles in one build step. */
  chunk: number;
}

export const LEVELS: LevelInfo[] = [
  { level: 1, ages: '3–4', maxTiles: 12, chunk: 2 },
  { level: 2, ages: '4–5', maxTiles: 30, chunk: 3 },
  { level: 3, ages: '5–6', maxTiles: 70, chunk: 4 },
  { level: 4, ages: '6–8', maxTiles: 110, chunk: 5 },
  { level: 5, ages: '8–10', maxTiles: 260, chunk: 6 },
  { level: 6, ages: '10+', maxTiles: 2000, chunk: 8 },
];

export const MAX_LEVEL: Level = 6;

export function levelInfo(level: Level): LevelInfo {
  return LEVELS[level - 1];
}

/**
 * Rate a build. Tile count sets the base level; tricky techniques raise it: pieces that
 * meet at odd angles (spheres, hexagons, twisted towers), many sub-builds, tall stacks,
 * storeys, big tiles, building on top of other parts.
 */
export function rateDifficulty(tiles: Tile[], placed: PlacedModule[], U: number): Level {
  const n = tiles.length;
  let level = (LEVELS.find((l) => n <= l.maxTiles)?.level ?? MAX_LEVEL) as number;
  let bonus = 0;
  // Feature tiles (beaks, tails…) are details, not extra parts of the structure.
  const parts = placed.filter((p) => !p.detail);
  const types = parts.map((p) => p.module);
  for (const m of types) {
    if (m.type === 'gem' && m.shape === 'icosa') level = Math.max(level, 4);
    if (m.type === 'gem' && m.shape === 'octa') level = Math.max(level, 2);
    if (m.type === 'hexTower') level = Math.max(level, 3);
    if (m.type === 'twistTower') level = Math.max(level, 4);
  }
  if (types.length >= 6) bonus++;
  const maxY = tiles.reduce((m, t) => Math.max(m, ...t.verts.map((v) => v[1])), 0);
  if (maxY > 5 * U) bonus++;
  if (types.some((m) => m.type === 'box' && (m.floors || m.big))) bonus++;
  if (parts.filter((p) => p.y > 0).length >= 3) bonus++;
  // Two or more tricky techniques lift a build one level above what its size says.
  if (bonus >= 2) level = Math.min(level + 1, MAX_LEVEL);
  return Math.max(1, level) as Level;
}
