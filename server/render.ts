import { deflateSync } from 'node:zlib';
import type { Tile, TileColor, Vec3 } from '../src/core';

/**
 * A small software renderer: draws a build's tiles to a PNG so the AI agent can *look* at
 * what it designed (the agent cannot see the browser's 3D view). Orthographic camera,
 * z-buffer, light-coloured tile faces with dark rims, like real translucent magnetic tiles.
 */

const HEX: Record<TileColor, [number, number, number]> = {
  red: [239, 68, 68],
  orange: [249, 115, 22],
  yellow: [234, 179, 8],
  green: [34, 197, 94],
  blue: [59, 130, 246],
  purple: [168, 85, 247],
  pink: [236, 72, 153],
  clear: [147, 197, 253],
};

const BG: [number, number, number] = [253, 246, 227];
const GROUND: [number, number, number] = [226, 220, 205];

interface Camera {
  label: string;
  yaw: number; // degrees around the vertical axis
  pitch: number; // degrees looking down
}

/** Three panels: 3/4 view (like the app), the front (profile of things facing +x), the right side. */
export const PANELS: Camera[] = [
  { label: '3/4 view', yaw: -35, pitch: 28 },
  { label: 'front', yaw: 0, pitch: 8 },
  { label: 'right side', yaw: -90, pitch: 8 },
];

function rotate(v: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  // yaw around y, then pitch around x (camera looks along -z, positive pitch = from above)
  const x1 = v[0] * cy + v[2] * sy;
  const z1 = -v[0] * sy + v[2] * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = v[1] * cp - z1 * sp;
  const z2 = v[1] * sp + z1 * cp;
  return [x1, y2, z2];
}

class Canvas {
  rgb: Uint8Array;
  depth: Float32Array;
  constructor(public w: number, public h: number) {
    this.rgb = new Uint8Array(w * h * 3);
    this.depth = new Float32Array(w * h).fill(-Infinity);
    for (let i = 0; i < w * h; i++) this.rgb.set(BG, i * 3);
  }
  plot(x: number, y: number, z: number, c: [number, number, number]) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (z < this.depth[i]) return;
    this.depth[i] = z;
    this.rgb.set(c, i * 3);
  }
  tri(a: Vec3, b: Vec3, c: Vec3, col: [number, number, number]) {
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) return;
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        this.plot(x, y, w0 * a[2] + w1 * b[2] + w2 * c[2], col);
      }
  }
  line(a: Vec3, b: Vec3, col: [number, number, number], r: number) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) + 1;
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      const z = a[2] + (b[2] - a[2]) * t + 0.5; // rims win over the faces they belong to
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) this.plot(Math.round(x + dx), Math.round(y + dy), z, col);
    }
  }
}

function mix(c: [number, number, number], d: [number, number, number], t: number): [number, number, number] {
  return [0, 1, 2].map((i) => Math.round(c[i] * (1 - t) + d[i] * t)) as [number, number, number];
}

function drawPanel(cv: Canvas, ox: number, size: number, tiles: Tile[], cam: Camera) {
  const yaw = (cam.yaw * Math.PI) / 180;
  const pitch = (cam.pitch * Math.PI) / 180;
  const all = tiles.flatMap((t) => t.verts);
  const centre: Vec3 = [0, 1, 2].map((i) => (Math.max(...all.map((v) => v[i])) + Math.min(...all.map((v) => v[i]))) / 2) as Vec3;
  const proj = (v: Vec3) => rotate([v[0] - centre[0], v[1] - centre[1], v[2] - centre[2]], yaw, pitch);
  const pts = all.map(proj);
  const span = Math.max(Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1])), 1);
  const k = (size * 0.8) / span;
  const mx = (Math.max(...pts.map((p) => p[0])) + Math.min(...pts.map((p) => p[0]))) / 2;
  const my = (Math.max(...pts.map((p) => p[1])) + Math.min(...pts.map((p) => p[1]))) / 2;
  const screen = (v: Vec3): Vec3 => {
    const p = proj(v);
    return [ox + size / 2 + (p[0] - mx) * k, size / 2 - (p[1] - my) * k, p[2]];
  };
  // Ground plane under the build.
  const minY = Math.min(...all.map((v) => v[1]));
  const pad = span * 0.6;
  const g = [
    [centre[0] - pad, minY, centre[2] - pad],
    [centre[0] + pad, minY, centre[2] - pad],
    [centre[0] + pad, minY, centre[2] + pad],
    [centre[0] - pad, minY, centre[2] + pad],
  ].map((v) => screen(v as Vec3)).map((p) => [p[0], p[1], p[2] - 1e6] as Vec3);
  cv.tri(g[0], g[1], g[2], GROUND);
  cv.tri(g[0], g[2], g[3], GROUND);

  const light: Vec3 = [0.4, 0.8, 0.45];
  for (const t of tiles) {
    const s = t.verts.map(screen);
    const e1 = [t.verts[1][0] - t.verts[0][0], t.verts[1][1] - t.verts[0][1], t.verts[1][2] - t.verts[0][2]];
    const e2 = [t.verts[2][0] - t.verts[0][0], t.verts[2][1] - t.verts[0][1], t.verts[2][2] - t.verts[0][2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    const lam = Math.abs((n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / nl);
    const base = HEX[t.color];
    const face = mix(mix(base, [255, 255, 255], t.color === 'clear' ? 0.7 : 0.45), [0, 0, 0], 0.25 * (1 - lam));
    for (let i = 1; i < s.length - 1; i++) cv.tri(s[0], s[i], s[i + 1], face);
    const rim = mix(base, [0, 0, 0], 0.25);
    for (let i = 0; i < s.length; i++) cv.line(s[i], s[(i + 1) % s.length], rim, Math.max(1, Math.round(size / 220)));
  }
}

/** Render the three panels side by side into one PNG. */
export function renderBuildPNG(tiles: Tile[], size = 420): Buffer {
  const cv = new Canvas(size * PANELS.length, size);
  if (tiles.length) PANELS.forEach((cam, i) => drawPanel(cv, i * size, size, tiles, cam));
  // Thin separators between panels.
  for (let i = 1; i < PANELS.length; i++) for (let y = 0; y < size; y++) cv.rgb.set([200, 190, 170], (y * cv.w + i * size) * 3);
  return encodePNG(cv.w, cv.h, cv.rgb);
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePNG(w: number, h: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
