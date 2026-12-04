import type { Tile, TileColor, Vec3 } from './types';

/**
 * Text pictures of a build from the front, the right side and above, at half-tile resolution.
 * The AI cannot see the 3D view, so it reads these to judge whether its build looks like
 * what the child asked for. One character per half tile, coloured by the nearest tile.
 */

const CHAR: Record<TileColor, string> = {
  red: 'R',
  orange: 'O',
  yellow: 'Y',
  green: 'G',
  blue: 'B',
  purple: 'P',
  pink: 'K',
  clear: 'C',
};

interface View {
  name: string;
  /** Horizontal and vertical picture coordinates, and depth towards the viewer. */
  map: (v: Vec3) => [number, number, number];
}

const VIEWS: View[] = [
  { name: 'FRONT (looking from the front; left = left side, right = right side)', map: (v) => [v[0], v[1], v[2]] },
  { name: 'SIDE (looking from the right side; left = front, right = back)', map: (v) => [-v[2], v[1], v[0]] },
  { name: 'TOP (looking down; top of picture = back, bottom = front)', map: (v) => [v[0], -v[2], v[1]] },
];

function inside(poly: [number, number][], p: [number, number]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(c) < 1e-6) continue;
    const s = Math.sign(c);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return sign !== 0;
}

function render(tiles: Tile[], r: number, view: View, maxCols: number): string {
  const proj = tiles.map((t) => t.verts.map(view.map));
  const hs = proj.flat().map((p) => p[0]);
  const vs = proj.flat().map((p) => p[1]);
  const h0 = Math.min(...hs);
  const v1 = Math.max(...vs);
  const cols = Math.min(maxCols, Math.ceil((Math.max(...hs) - h0) / r - 1e-6) || 1);
  const rows = Math.min(maxCols, Math.ceil((v1 - Math.min(...vs)) / r - 1e-6) || 1);
  const grid: { d: number; c: string }[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ d: -Infinity, c: '.' })));
  const mark = (col: number, row: number, d: number, c: string) => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    if (d > grid[row][col].d) grid[row][col] = { d, c };
  };
  proj.forEach((pts, i) => {
    const c = CHAR[tiles[i].color];
    const depth = pts.reduce((a, p) => a + p[2], 0) / pts.length;
    const poly = pts.map((p) => [(p[0] - h0) / r, (v1 - p[1]) / r] as [number, number]);
    // Tiles facing the viewer fill their area…
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    for (let row = Math.floor(Math.min(...ys)); row <= Math.ceil(Math.max(...ys)); row++)
      for (let col = Math.floor(Math.min(...xs)); col <= Math.ceil(Math.max(...xs)); col++)
        if (inside(poly, [col + 0.5, row + 0.5])) mark(col, row, depth, c);
    // …and tiles seen edge-on still show as a line.
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k];
      const b = poly[(k + 1) % poly.length];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4) + 1;
      for (let s = 0; s <= n; s++) {
        const x = a[0] + ((b[0] - a[0]) * s) / n;
        const y = a[1] + ((b[1] - a[1]) * s) / n;
        mark(Math.min(Math.floor(x), cols - 1), Math.min(Math.floor(y), rows - 1), depth - 1, c);
      }
    }
  });
  return grid.map((row) => row.map((g) => g.c).join('')).join('\n');
}

export function textViews(tiles: Tile[], U: number, maxCols = 48): string {
  if (!tiles.length) return '(empty)';
  // Quarter tiles for small builds, coarser for big ones, so every picture stays readable.
  const all = tiles.flatMap((t) => t.verts);
  const extent = Math.max(...[0, 1, 2].map((i) => Math.max(...all.map((v) => v[i])) - Math.min(...all.map((v) => v[i]))));
  const per = Math.max(1, Math.min(4, Math.floor((maxCols - 4) / (extent / U))));
  const legend = `Each character is 1/${per} of a tile edge. R red, O orange, Y yellow, G green, B blue, P purple, K pink, C clear, . empty.`;
  return [legend, ...VIEWS.map((v) => `${v.name}:\n${render(tiles, U / per, v, maxCols)}`)].join('\n\n');
}
