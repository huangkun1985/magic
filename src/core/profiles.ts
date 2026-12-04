import type { BrandProfile, Inventory, TileKind } from './types';
import { BASE_SHAPE, TILE_KINDS } from './types';

/**
 * Brand size profiles.
 *
 * Only numbers with a `source` are verified. Everything else is a placeholder that the
 * parent must measure with a ruler in 家長設定 (the app warns while a size is unverified).
 * Connections only rely on the unit edge U: every connecting edge is U or 2U long.
 */
export const BRAND_PROFILES: BrandProfile[] = [
  {
    id: 'magna-tiles',
    name: 'Magna-Tiles（標準 3 吋）',
    unit: {
      mm: 74.93,
      source: 'magnatiles.com 官方圖示：standard square 74.93 mm / 2.95 in',
    },
    isoLeg: { mm: 112, source: null },
    thickness: { mm: 6, source: null },
    available: [...TILE_KINDS],
    note: '官方只公佈標準正方形邊長，三角形腰長同厚度請自行量度。',
  },
  {
    id: 'connetix',
    name: 'Connetix（標準）',
    unit: { mm: 75, source: null },
    isoLeg: { mm: 112, source: null },
    thickness: { mm: 6, source: null },
    available: [...TILE_KINDS],
    note: '宣稱與 Magna-Tiles 兼容；正方形邊長未有官方數字，請量一塊正方形確認。',
  },
  {
    id: 'picassotiles',
    name: 'PicassoTiles（標準）',
    unit: { mm: 75, source: null },
    isoLeg: { mm: 112, source: null },
    thickness: { mm: 6, source: null },
    available: [...TILE_KINDS],
    note: '未有官方尺寸，請量一塊正方形確認。',
  },
];

export function getProfile(id: string): BrandProfile {
  return BRAND_PROFILES.find((p) => p.id === id) ?? BRAND_PROFILES[0];
}

/** A typical ~100 piece family set; the parent edits it to match the real box. */
export const DEFAULT_INVENTORY: Inventory = {
  square: 60,
  bigSquare: 4,
  rect: 8,
  triEq: 20,
  triRight: 16,
  triIso: 12,
  winSquare: 6,
  winTri: 2,
  arch: 2,
  door: 2,
  slide: 2,
  carBase: 2,
  holeSquare: 6,
  winGrid: 2,
  winRect: 2,
  quarter: 4,
  spiral: 1,
};

/** Expected edge lengths (mm) of each tile kind, in polygon order. */
export function edgeLengths(kind: TileKind, p: BrandProfile): number[] {
  const U = p.unit.mm;
  const L = p.isoLeg.mm;
  switch (BASE_SHAPE[kind]) {
    case 'square':
      return [U, U, U, U];
    case 'bigSquare':
      return [2 * U, 2 * U, 2 * U, 2 * U];
    case 'rect':
      return [2 * U, U, 2 * U, U];
    case 'triEq':
      return [U, U, U];
    case 'triRight':
      return [U, U, U * Math.SQRT2];
    case 'triIso':
      return [U, L, L];
  }
}
