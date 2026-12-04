import type { Phase, Tile, TileColor, TileKind } from './types';
import type { PlacedModule } from './compile';

export interface StepPart {
  kind: TileKind;
  color: TileColor;
  n: number;
}

export interface BuildStep {
  index: number;
  moduleId: string;
  moduleLabel?: string;
  phase: Phase;
  /** Level inside the module (0 = ground level). */
  group: number;
  /** First step of this module. */
  newModule: boolean;
  tileIds: string[];
  parts: StepPart[];
  /** For detail steps: what the tiles are, e.g. ["嘴", "翼"]. */
  details?: string[];
}

const PHASE_RANK: Record<Phase, number> = { floor: 0, wall: 1, shell: 2, slab: 3, roof: 4, decor: 5 };

/**
 * Turn tiles into child-sized steps: modules bottom-up; inside a module level by level
 * (floor of the level, then its walls), roofs and decorations last. Tiles keep generation
 * order, which walks round the ring so each new tile touches the previous one.
 * `chunk` is the most tiles per step (smaller for younger children).
 */
export function buildSteps(tiles: Tile[], placed: PlacedModule[], chunk = 4): BuildStep[] {
  const order = [...placed].sort((a, b) => Number(Boolean(a.detail)) - Number(Boolean(b.detail)) || a.y - b.y || a.index - b.index);
  const steps: BuildStep[] = [];
  const details = order.filter((p) => p.detail);
  for (const p of order) {
    if (p.detail) continue;
    const id = p.module.id;
    const own = tiles.filter((t) => t.moduleId === id);
    const keys = [...new Set(own.map((t) => `${t.group}|${t.phase}`))]
      .map((k) => {
        const [g, ph] = k.split('|');
        return { group: Number(g), phase: ph as Phase };
      })
      .sort((a, b) => a.group - b.group || PHASE_RANK[a.phase] - PHASE_RANK[b.phase]);
    let first = true;
    for (const { group, phase } of keys) {
      const list = own.filter((t) => t.group === group && t.phase === phase);
      // A pyramid (4) or a ring one bigger than the chunk stays in one step.
      const chunks = list.length <= chunk + 1 ? [list] : split(list, chunk);
      for (const c of chunks) {
        steps.push({
          index: steps.length,
          moduleId: id,
          moduleLabel: p.module.label,
          phase,
          group,
          newModule: first,
          tileIds: c.map((t) => t.id),
          parts: parts(c),
        });
        first = false;
      }
    }
  }
  // Feature tiles (beak, wings, tail…) are one tile each: group them into shared steps.
  const detailTiles = details.flatMap((p) => tiles.filter((t) => t.moduleId === p.module.id));
  const labelOf = new Map(details.map((p) => [p.module.id, p.module.label]));
  const groups = detailTiles.length <= chunk + 1 ? [detailTiles] : split(detailTiles, chunk);
  groups.forEach((c, k) => {
    if (!c.length) return;
    steps.push({
      index: steps.length,
      moduleId: c[0].moduleId,
      moduleLabel: labelOf.get(c[0].moduleId),
      phase: 'decor',
      group: 0,
      newModule: k === 0,
      tileIds: c.map((t) => t.id),
      parts: parts(c),
      details: [...new Set(c.map((t) => labelOf.get(t.moduleId)).filter((l): l is string => Boolean(l)))],
    });
  });
  return steps;
}

function split<T>(list: T[], size: number): T[][] {
  // Even-sized chunks: 9 tiles in 4s → 3,3,3 instead of 4,4,1.
  const n = Math.ceil(list.length / size);
  const base = Math.floor(list.length / n);
  let extra = list.length % n;
  const out: T[][] = [];
  let i = 0;
  for (let k = 0; k < n; k++) {
    const s = base + (extra-- > 0 ? 1 : 0);
    out.push(list.slice(i, i + s));
    i += s;
  }
  return out;
}

function parts(tiles: Tile[]): StepPart[] {
  const m = new Map<string, StepPart>();
  for (const t of tiles) {
    const k = `${t.kind}|${t.color}`;
    const p = m.get(k);
    if (p) p.n++;
    else m.set(k, { kind: t.kind, color: t.color, n: 1 });
  }
  return [...m.values()];
}
