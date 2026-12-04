import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Html, Lightformer, Line, OrbitControls } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BrandProfile, Tile, TileColor, Vec3 } from '../core';

/** Scene units per millimetre: one 75 mm tile ≈ 0.75 units. */
export const S = 0.01;

export const COLOR_HEX: Record<TileColor, string> = {
  red: '#ef4444',
  orange: '#f97316',
  yellow: '#facc15',
  green: '#22c55e',
  blue: '#3b82f6',
  purple: '#a855f7',
  pink: '#ec4899',
  clear: '#dbeafe',
};

type V2 = [number, number];

/** Move each edge of a convex counter-clockwise polygon inward by r. */
function inset(poly: V2[], r: number): V2[] {
  const n = poly.length;
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % n];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const l = Math.hypot(dx, dy);
    const nx = -dy / l;
    const ny = dx / l;
    return { p: [p[0] + nx * r, p[1] + ny * r] as V2, d: [dx / l, dy / l] as V2 };
  });
  return poly.map((_, i) => {
    const a = lines[(i - 1 + n) % n];
    const b = lines[i];
    const den = a.d[0] * b.d[1] - a.d[1] * b.d[0];
    const t = ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / den;
    return [a.p[0] + a.d[0] * t, a.p[1] + a.d[1] * t];
  });
}

/** Polygon outline with rounded corners (radius r, never more than a third of an edge). */
function shapeOf(pts: V2[], r = 0): THREE.Shape {
  const s = new THREE.Shape();
  const n = pts.length;
  if (r <= 0) {
    pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
    s.closePath();
    return s;
  }
  const toward = (p: V2, q: V2): V2 => {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const l = Math.hypot(dx, dy);
    const k = Math.min(r, l / 3) / l;
    return [p[0] + dx * k, p[1] + dy * k];
  };
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const a = toward(p, pts[(i - 1 + n) % n]);
    const b = toward(p, pts[(i + 1) % n]);
    if (i === 0) s.moveTo(a[0], a[1]);
    else s.lineTo(a[0], a[1]);
    s.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  }
  s.closePath();
  return s;
}

interface TileGeo {
  rim: THREE.BufferGeometry;
  edge: THREE.BufferGeometry;
  /** Panel; null for window-frame tiles (open centre). */
  fill: THREE.BufferGeometry | null;
  studs: THREE.BufferGeometry;
  /** Slide rails: coloured like the edge line. */
  extra: THREE.BufferGeometry | null;
  /** Car wheels: dark rubber. */
  rubber: THREE.BufferGeometry | null;
  /** Spiral slide tube: translucent, coloured like the tile. */
  tube: THREE.BufferGeometry | null;
  matrix: THREE.Matrix4;
  normal: THREE.Vector3;
}

/** Hole outline from a closed shape: same points, opposite winding. */
function holeOf(shape: THREE.Shape): THREE.Path {
  return new THREE.Shape(shape.getPoints(10).reverse()) as unknown as THREE.Path;
}

function tileGeometry(tile: Tile, thickness: number): TileGeo {
  const kind = tile.kind;
  const hollow = kind === 'winSquare' || kind === 'winTri' || kind === 'winRect' || kind === 'winGrid';
  const roundHole = kind === 'holeSquare' || kind === 'spiral';
  const notch = kind === 'arch' || kind === 'door';
  const v = tile.verts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const ex = v[1].clone().sub(v[0]).normalize();
  const n = new THREE.Vector3().crossVectors(v[1].clone().sub(v[0]), v[2].clone().sub(v[0])).normalize();
  const ey = new THREE.Vector3().crossVectors(n, ex);
  const triLocal: V2[] = v.map((p) => {
    const d = p.clone().sub(v[0]);
    return [d.dot(ex), d.dot(ey)];
  });
  let local = triLocal;
  if (kind === 'quarter') {
    // Quarter circle: the right-angle corner O, the two straight sides, and a curved side.
    const r = [0, 1, 2].find((i) => {
      const a = triLocal[i];
      const b = triLocal[(i + 1) % 3];
      const c = triLocal[(i + 2) % 3];
      return Math.abs((b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1])) < 1;
    }) ?? 0;
    const O = triLocal[r];
    const P1 = triLocal[(r + 1) % 3];
    const rad = Math.hypot(P1[0] - O[0], P1[1] - O[1]);
    const a1 = Math.atan2(P1[1] - O[1], P1[0] - O[0]);
    local = [O];
    for (let k = 0; k <= 10; k++) local.push([O[0] + rad * Math.cos(a1 + (k / 10) * (Math.PI / 2)), O[1] + rad * Math.sin(a1 + (k / 10) * (Math.PI / 2))]);
  }
  const bevel = Math.min(1.2, thickness * 0.25);
  const outer = inset(local, 0.5 + bevel); // tiny gap so seams between tiles stay visible
  const rimW = hollow ? 10 : Math.min(7, thickness * 1.2);
  const lineW = 1.4; // bright coloured line round the outside, like the real tiles
  const lineIn = inset(outer, lineW);
  const inner = inset(outer, rimW);
  const depth = thickness - bevel * 2;

  // Bounding box of the (rectangular) outline, for the cut-outs.
  const ox0 = Math.min(...outer.map((p) => p[0]));
  const ox1 = Math.max(...outer.map((p) => p[0]));
  const oy0 = Math.min(...outer.map((p) => p[1]));
  const oy1 = Math.max(...outer.map((p) => p[1]));
  const W = ox1 - ox0;
  const H = oy1 - oy0;
  const cx = (ox0 + ox1) / 2;
  // A doorway / arch opening in the bottom edge; `d` moves the outline inwards (frame bands).
  const half = (kind === 'arch' ? 0.27 : 0.25) * W;
  const cutTop = kind === 'arch' ? 0.36 * H : 0.62 * H;
  const cut = (d: number): THREE.Shape => {
    const na = half + d;
    const yt = oy0 + cutTop + d;
    const s = new THREE.Shape();
    s.moveTo(ox0 + d, oy0 + d);
    s.lineTo(cx - na, oy0 + d);
    s.lineTo(cx - na, yt);
    if (kind === 'arch') s.absarc(cx, yt, na, Math.PI, 0, true);
    else s.lineTo(cx + na, yt);
    s.lineTo(cx + na, oy0 + d);
    s.lineTo(ox1 - d, oy0 + d);
    s.lineTo(ox1 - d, oy1 - d);
    s.lineTo(ox0 + d, oy1 - d);
    s.closePath();
    return s;
  };
  const ext = { depth, bevelEnabled: false, curveSegments: 6 } as const;

  // Bright outer edge line (carries the bevel).
  const edgeShape = notch ? cut(0) : shapeOf(outer, 5);
  edgeShape.holes.push(notch ? holeOf(cut(lineW)) : (shapeOf([...lineIn].reverse(), 4) as unknown as THREE.Path));
  const edge = new THREE.ExtrudeGeometry(edgeShape, { ...ext, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  edge.translate(0, 0, -depth / 2);
  // Dark frame inside it.
  const rimShape = notch ? cut(lineW) : shapeOf(lineIn, 4);
  rimShape.holes.push(notch ? holeOf(cut(rimW)) : (shapeOf([...inner].reverse(), 2) as unknown as THREE.Path));
  const rim = new THREE.ExtrudeGeometry(rimShape, ext);
  rim.translate(0, 0, -depth / 2);

  // Panel. Basic tiles: pyramid facets (flat geometry, normals lean outward from the centre, so
  // every facet catches the light differently). Cut-out tiles: one smooth panel that shades out
  // from its centre. Window frames have no panel.
  let fill: THREE.BufferGeometry | null = null;
  const cyy = (oy0 + oy1) / 2;
  const holeR = 0.3 * Math.min(W, H);
  if (!hollow) {
    if (notch || roundHole) {
      const shape = notch ? cut(rimW) : shapeOf(inner, 2);
      if (roundHole) shape.holes.push(new THREE.Path().absarc(cx, cyy, holeR, 0, Math.PI * 2, true) as unknown as THREE.Path);
      fill = new THREE.ShapeGeometry(shape, 12);
      const pos = fill.getAttribute('position');
      const nor: number[] = [];
      for (let i = 0; i < pos.count; i++) {
        const dx = (pos.getX(i) - cx) / (W / 2);
        const dy = (pos.getY(i) - (oy0 + oy1) / 2) / (H / 2);
        const k = 1 / Math.hypot(dx * 0.35, dy * 0.35, 1);
        nor.push(dx * 0.35 * k, dy * 0.35 * k, k);
      }
      fill.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    } else {
      const m = inner.length;
      const mx = inner.reduce((a, p) => a + p[0], 0) / m;
      const my = inner.reduce((a, p) => a + p[1], 0) / m;
      const pos: number[] = [];
      const nor: number[] = [];
      const lean = kind === 'slide' ? 0.12 : 0.42; // sideways tilt of the facet normals
      for (let i = 0; i < m; i++) {
        const p = inner[i];
        const q = inner[(i + 1) % m];
        pos.push(p[0], p[1], 0, q[0], q[1], 0, mx, my, 0);
        let dx = (p[0] + q[0]) / 2 - mx;
        let dy = (p[1] + q[1]) / 2 - my;
        const l = Math.hypot(dx, dy) || 1;
        dx = (dx / l) * lean;
        dy = (dy / l) * lean;
        const k = 1 / Math.hypot(dx, dy, 1);
        for (let j = 0; j < 3; j++) nor.push(dx * k, dy * k, k);
      }
      fill = new THREE.BufferGeometry();
      fill.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      fill.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    }
  }

  // Little gold magnets at every corner and edge midpoint of the frame (not inside a cut-out).
  const mid = inset(kind === 'quarter' ? triLocal : outer, rimW * 0.55 + lineW * 0.4 + (kind === 'quarter' ? 1 : 0));
  const spots: V2[] = [];
  mid.forEach((p, i) => {
    const q = mid[(i + 1) % mid.length];
    spots.push(p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
  });
  const dots = spots
    .filter(([x, y]) => !notch || Math.abs(x - cx) > half + rimW * 0.5 || y > oy0 + cutTop + half + rimW)
    .map(([x, y]) => {
      const g = new THREE.CylinderGeometry(1.7, 1.7, thickness + 0.25, 10);
      g.rotateX(Math.PI / 2);
      g.translate(x, y, 0);
      return g;
    });
  const studs = mergeGeometries(dots)!;
  dots.forEach((g) => g.dispose());

  // Which way is "up" for add-ons: rails rise on the upper side, wheels hang below.
  const up = n.y >= 0 ? 1 : -1;
  const longX = W >= H;
  let extra: THREE.BufferGeometry | null = null;
  let rubber: THREE.BufferGeometry | null = null;
  let tube: THREE.BufferGeometry | null = null;
  const bits: THREE.BufferGeometry[] = [];
  if (roundHole) {
    // A raised ring round the hole.
    const ring = new THREE.Shape();
    ring.absarc(cx, cyy, holeR + 2.4, 0, Math.PI * 2, false);
    ring.holes.push(new THREE.Path().absarc(cx, cyy, holeR, 0, Math.PI * 2, true) as unknown as THREE.Path);
    const g = new THREE.ExtrudeGeometry(ring, { depth: thickness * 0.9, bevelEnabled: false, curveSegments: 24 });
    g.translate(0, 0, -thickness * 0.45);
    bits.push(g);
  }
  if (kind === 'winGrid') {
    // The cross bar of a four-pane window.
    const bw = 5;
    const h1 = new THREE.BoxGeometry(W - rimW, bw, depth * 0.8);
    h1.translate(cx, cyy, 0);
    const v1 = new THREE.BoxGeometry(bw, H - rimW, depth * 0.8);
    v1.translate(cx, cyy, 0);
    bits.push(h1, v1);
  }
  if (kind === 'spiral') {
    // The spiral tube winds from the hole down to the floor (the platform sits at tile height).
    const total = Math.max(tile.verts[0][1], thickness * 2);
    const side = Math.min(W, H);
    const rh = side * 0.2;
    const rt = side * 0.11;
    const top = -thickness / 2 - rt;
    const bottom = -total + rt;
    const turns = Math.max(1.5, total / (side * 1.15));
    const pts: THREE.Vector3[] = [];
    const steps = Math.ceil(turns * 20);
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = f * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(cx + rh * Math.cos(a), cyy + rh * Math.sin(a), up * (top + (bottom - top) * f)));
    }
    tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 2, rt, 10, false);
    const pole = new THREE.CylinderGeometry(side * 0.04, side * 0.04, total - thickness / 2, 10);
    pole.rotateX(Math.PI / 2);
    pole.translate(cx, cyy, -up * ((total + thickness / 2) / 2));
    bits.push(pole);
  }
  if (bits.length) {
    // Extruded shapes are not indexed, boxes and cylinders are: make them all alike before merging.
    extra = mergeGeometries(bits.map((g) => (g.index ? g.toNonIndexed() : g)))!;
    bits.forEach((g) => g.dispose());
  }
  if (kind === 'slide') {
    // Side rails along the two long edges, so a ball or a figure stays on the slide.
    const railH = thickness * 1.7;
    const railW = 5;
    const rails = (longX ? [oy0 + railW / 2, oy1 - railW / 2] : [ox0 + railW / 2, ox1 - railW / 2]).map((c) => {
      const g = new THREE.BoxGeometry(longX ? W : railW, longX ? railW : H, railH);
      g.translate(longX ? cx : c, longX ? c : (oy0 + oy1) / 2, up * (thickness / 2 + railH / 2 - 0.2));
      return g;
    });
    extra = mergeGeometries(rails)!;
    rails.forEach((g) => g.dispose());
  }
  if (kind === 'carBase') {
    const shortLen = Math.min(W, H);
    const longLen = Math.max(W, H);
    const R = shortLen * 0.2;
    const wt = shortLen * 0.12;
    const zc = -up * (shortLen * 0.02);
    const wheels: THREE.BufferGeometry[] = [];
    for (const along of [-1, 1])
      for (const across of [-1, 1]) {
        const g = new THREE.CylinderGeometry(R, R, wt, 18);
        // Cylinder axis is y: turn it so the axis runs across the short side of the tile.
        if (!longX) g.rotateZ(Math.PI / 2);
        const a = along * (longLen / 2 - R * 1.25);
        const c = across * (shortLen / 2 + wt / 2 - 2);
        g.translate(longX ? cx + a : cx + c, longX ? (oy0 + oy1) / 2 + c : (oy0 + oy1) / 2 + a, zc);
        wheels.push(g);
      }
    rubber = mergeGeometries(wheels)!;
    wheels.forEach((g) => g.dispose());
  }

  // Centre every part on the tile's middle, so the object's origin is the tile centre: transparent
  // panels are sorted back-to-front by that point, and a corner made the order jump while orbiting.
  const mcx = triLocal.reduce((a, p) => a + p[0], 0) / triLocal.length;
  const mcy = triLocal.reduce((a, p) => a + p[1], 0) / triLocal.length;
  for (const g of [rim, edge, fill, studs, extra, rubber, tube]) g?.translate(-mcx, -mcy, 0);
  return { rim, edge, fill, studs, extra, rubber, tube, matrix: tileMatrix(tile), normal: n };
}

/** Tile frame (x along the first edge, z = face normal) placed at the tile centre, in scene units. */
function tileMatrix(tile: Tile): THREE.Matrix4 {
  const v = tile.verts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const ex = v[1].clone().sub(v[0]).normalize();
  const n = new THREE.Vector3().crossVectors(v[1].clone().sub(v[0]), v[2].clone().sub(v[0])).normalize();
  const ey = new THREE.Vector3().crossVectors(n, ex);
  const c = v.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(v.length);
  const basis = new THREE.Matrix4().makeBasis(ex, ey, n);
  basis.setPosition(c);
  return new THREE.Matrix4().makeScale(S, S, S).multiply(basis);
}

/**
 * What the tile's geometry depends on: its kind and its corners relative to the first one (so a tile
 * that only slides keeps its geometry and just gets a new matrix). The spiral's tube also depends on
 * its height, and add-ons (rails, wheels) on which side is up.
 */
function shapeKeyOf(tile: Tile): string {
  const [o] = tile.verts;
  const rel = tile.verts.map((v) => v.map((x, i) => Math.round((x - o[i]) * 100)).join(',')).join(';');
  return `${tile.kind}|${rel}|${tile.kind === 'spiral' ? Math.round(o[1] * 100) : ''}`;
}

function disposeTileGeo(g: TileGeo) {
  for (const x of [g.rim, g.edge, g.fill, g.studs, g.extra, g.rubber, g.tube]) x?.dispose();
}

/**
 * A dot on the model that can be dragged. While dragging, the pointer is projected onto `plane`
 * (a plane facing the camera, standing upright, when `normal` is null) and handed over in mm.
 */
export interface HandleSpec {
  key: string;
  /** Where the dot sits, in design millimetres. */
  at: Vec3;
  kind: 'rotate' | 'height' | 'edge' | 'add' | 'pivot' | 'dot' | 'hint';
  label?: string;
  plane?: { point: Vec3; normal: Vec3 | null };
  /** A guide curve drawn while it can be dragged, in design millimetres. */
  arc?: Vec3[];
  onMove?: (mm: Vec3) => void;
  onEnd?: () => void;
}

export type TileState = 'done' | 'current' | 'future' | 'all' | 'selected' | 'hover' | 'ghost' | 'ghostBad' | 'warn';

/** Editor hooks: points are in design millimetres; `toward` is the unit vector back to the camera. */
export interface SceneInteraction {
  onTile?: (tile: Tile, mm: Vec3, toward: Vec3) => void;
  onGround?: (mm: Vec3) => void;
  onHoverTile?: (tile: Tile, mm: Vec3, toward: Vec3) => void;
  onHoverGround?: (mm: Vec3) => void;
  onHoverEnd?: () => void;
  /** Press on a tile: return true to start dragging its part. */
  onDragStart?: (tile: Tile, mm: Vec3) => boolean;
  /** Pointer position on the horizontal plane where the drag started, and the pointer ray (mm, unit direction). */
  onDragMove?: (mm: Vec3, ray: { origin: Vec3; dir: Vec3 }) => void;
  onDragEnd?: () => void;
}

type DragStart = (y: number) => void;

/** Clicks that end a drag (orbiting the camera) are not taps. */
const isTap = (e: ThreeEvent<MouseEvent>) => e.delta < 6;

function TileMesh({
  tile,
  thickness,
  state,
  toMm,
  interaction,
  beginDrag,
}: {
  tile: Tile;
  thickness: number;
  state: TileState;
  toMm: (p: THREE.Vector3) => Vec3;
  interaction?: SceneInteraction;
  beginDrag?: DragStart;
}) {
  // Rebuilt only when the shape really changes: dragging a part only slides its tiles, so they keep
  // their geometry and get a new matrix. Old geometry is freed on the GPU when replaced.
  const shapeKey = shapeKeyOf(tile);
  const posKey = tile.verts.map((v) => v.map((n) => Math.round(n * 100)).join(',')).join(';');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shape = useMemo(() => tileGeometry(tile, thickness), [shapeKey, thickness]);
  useEffect(() => () => disposeTileGeo(shape), [shape]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const matrix = useMemo(() => tileMatrix(tile), [posKey]);
  const geo = { ...shape, matrix };
  const group = useRef<THREE.Group>(null);
  const rimMat = useRef<THREE.MeshStandardMaterial>(null);
  const edgeMat = useRef<THREE.MeshStandardMaterial>(null);
  const em = (x: number) => {
    if (rimMat.current) rimMat.current.emissiveIntensity = x;
    if (edgeMat.current) edgeMat.current.emissiveIntensity = x;
  };
  const born = useRef<number | null>(null);
  const color = COLOR_HEX[tile.color];
  const isClear = tile.color === 'clear';

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    if (state === 'current') {
      if (born.current === null) born.current = clock.elapsedTime;
      const k = Math.min(1, (clock.elapsedTime - born.current) / 0.7);
      const ease = 1 - Math.pow(1 - k, 3);
      g.position.y = (1 - ease) * 0.9;
      em(0.25 + 0.25 * Math.sin(clock.elapsedTime * 5));
    } else if (state === 'selected' || state === 'ghost' || state === 'ghostBad') {
      born.current = null;
      g.position.y = 0;
      em(0.3 + 0.2 * Math.sin(clock.elapsedTime * 4));
    } else if (state === 'warn') {
      // Gravity check found a problem here: pulse red.
      born.current = null;
      g.position.y = 0;
      em(0.45 + 0.35 * Math.sin(clock.elapsedTime * 6));
    } else if (state === 'hover') {
      born.current = null;
      g.position.y = 0;
      em(0.22);
    } else {
      born.current = null;
      g.position.y = 0;
      em(0);
    }
  });

  if (state === 'future') return null;
  const ghost = state === 'ghost' || state === 'ghostBad';
  // A preview that cannot be placed turns red.
  const tint = state === 'ghostBad' || state === 'warn' ? '#ef4444' : null;
  const frameColor = '#' + new THREE.Color(tint ?? (isClear ? '#475569' : color)).multiplyScalar(tint ? 1 : 0.4).getHexString();
  const emissiveColor = ghost || state === 'warn' ? (tint ?? '#ffffff') : '#fde047';
  const handlers =
    interaction && !ghost
      ? {
          onClick: (e: ThreeEvent<MouseEvent>) => {
            if (!isTap(e) || !interaction.onTile) return;
            e.stopPropagation();
            const d = e.ray.direction;
            interaction.onTile(tile, toMm(e.point), [-d.x, -d.y, -d.z]);
          },
          onPointerMove: (e: ThreeEvent<PointerEvent>) => {
            if (!interaction.onHoverTile) return;
            e.stopPropagation();
            const d = e.ray.direction;
            interaction.onHoverTile(tile, toMm(e.point), [-d.x, -d.y, -d.z]);
          },
          onPointerDown: (e: ThreeEvent<PointerEvent>) => {
            if (e.button !== 0 || !interaction.onDragStart || !beginDrag) return;
            if (!interaction.onDragStart(tile, toMm(e.point))) return;
            e.stopPropagation();
            beginDrag(e.point.y);
          },
        }
      : {};
  return (
    <group ref={group}>
      <group matrixAutoUpdate={false} matrix={geo.matrix}>
        <mesh geometry={geo.rim} castShadow={!ghost} {...handlers}>
          <meshPhysicalMaterial ref={rimMat} color={frameColor} emissive={emissiveColor} emissiveIntensity={0} roughness={0.4} metalness={0.05} clearcoat={0.5} clearcoatRoughness={0.3} transparent={ghost || state === 'done'} depthWrite={!ghost && state !== 'done'} opacity={ghost ? 0.55 : state === 'done' ? 0.4 : 1} />
        </mesh>
        <mesh geometry={geo.edge} castShadow={!ghost} {...handlers}>
          <meshPhysicalMaterial ref={edgeMat} color={tint ?? (isClear ? '#7dd3fc' : color)} emissive={emissiveColor} emissiveIntensity={0} roughness={0.25} clearcoat={0.8} clearcoatRoughness={0.15} transparent={ghost || state === 'done'} depthWrite={!ghost && state !== 'done'} opacity={ghost ? 0.55 : state === 'done' ? 0.4 : 1} />
        </mesh>
        {!ghost && state !== 'done' && (
          <mesh geometry={geo.studs}>
            <meshStandardMaterial color="#f59e0b" roughness={0.3} metalness={0.6} />
          </mesh>
        )}
        {geo.extra && (
          <mesh geometry={geo.extra} castShadow={!ghost}>
            <meshPhysicalMaterial color={tint ?? color} roughness={0.25} clearcoat={0.8} />
          </mesh>
        )}
        {geo.tube && (
          <mesh geometry={geo.tube} castShadow={!ghost}>
            <meshPhysicalMaterial color={tint ?? color} transparent opacity={ghost ? 0.3 : state === 'done' ? 0.15 : 0.62} roughness={0.08} clearcoat={1} envMapIntensity={1.6} depthWrite={false} />
          </mesh>
        )}
        {geo.rubber && (
          <mesh geometry={geo.rubber} castShadow={!ghost}>
            <meshStandardMaterial color="#27272f" roughness={0.85} />
          </mesh>
        )}
        {geo.fill && (
        <mesh geometry={geo.fill} {...handlers}>
          <meshPhysicalMaterial color={tint ?? color} transparent opacity={ghost ? 0.3 : state === 'done' ? 0.12 : isClear ? 0.28 : 0.78} roughness={0.06} metalness={0.1} clearcoat={1} clearcoatRoughness={0.04} envMapIntensity={1.8} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        )}
      </group>
    </group>
  );
}

export interface SceneFrame {
  /** Centre of the view in design millimetres. */
  center: Vec3;
  /** Radius in scene units. */
  radius: number;
}

/** Framing that fits these tiles (used when not given a fixed frame). */
export function frameTiles(tiles: Tile[]): SceneFrame {
  const box = new THREE.Box3();
  for (const t of tiles) for (const v of t.verts) box.expandByPoint(new THREE.Vector3(v[0], v[1], v[2]));
  if (box.isEmpty()) return { center: [0, 0, 0], radius: 2 };
  const c = box.getCenter(new THREE.Vector3());
  const r = (box.getSize(new THREE.Vector3()).length() / 2) * S;
  return { center: [c.x, c.y, c.z], radius: Math.max(r, 0.8) };
}

export function Scene({
  tiles,
  profile,
  stateOf,
  frame,
  interaction,
  ghost = [],
  ghostBad = false,
  edge,
  gridUnit,
  cursor,
  focus,
  handles,
}: {
  tiles: Tile[];
  profile: BrandProfile;
  stateOf: (t: Tile) => TileState;
  /** Fixed framing (the editor keeps the camera still while tiles change). */
  frame?: SceneFrame;
  interaction?: SceneInteraction;
  /** See-through preview tiles. */
  ghost?: Tile[];
  /** The preview cannot be placed there: show it red. */
  ghostBad?: boolean;
  /** Build mode: design-mm point the camera eases towards (the tiles of the current step). */
  focus?: Vec3 | null;
  /** Draggable dots on the selected part. */
  handles?: HandleSpec[];
  /** CSS cursor over the 3D view. */
  cursor?: string;
  /** Highlighted edge, in design millimetres. */
  edge?: [Vec3, Vec3] | null;
  /** Draw a tile-sized grid aligned with the build (editor). */
  gridUnit?: number;
}) {
  const auto = useMemo(() => frameTiles(tiles), [tiles]);
  const f = frame ?? auto;
  const center = new THREE.Vector3(f.center[0] * S, f.center[1] * S, f.center[2] * S);
  const radius = f.radius;
  const toMm = (p: THREE.Vector3): Vec3 => [(p.x + center.x) / S, p.y / S, (p.z + center.z) / S];
  // Filled in by <DragController> once the canvas exists.
  const dragRef = useRef<DragStart | null>(null);
  const beginDrag: DragStart = (y) => dragRef.current?.(y);

  const cam: [number, number, number] = [radius * 1.9, center.y + radius * 1.3, radius * 2.9];
  // Floor tiles lie in y = 0 and are a tile thick, so their lower half reaches below it. The mat,
  // its grids and the contact shadow sit just under that, never in the same plane as a panel
  // (coplanar surfaces fight in the depth buffer: the shimmering stripes under a cube).
  const floorY = -(profile.thickness.mm / 2 + 0.6) * S;

  return (
    <Canvas shadows camera={{ position: cam, fov: 40 }} dpr={[1, 2]} style={cursor ? { cursor } : undefined} onPointerLeave={() => interaction?.onHoverEnd?.()}>
      <color attach="background" args={['#fdf6e3']} />
      <hemisphereLight args={['#ffffff', '#fde68a', 0.6]} />
      {/* Offline studio reflections (no HDR download): soft boxes give the plastic its shine. */}
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.2} position={[0, 5, 3]} scale={[8, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-5, 2, -2]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={1} position={[5, 1, 2]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
      </Environment>
      <directionalLight position={[4, 8, 5]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} />
      <directionalLight position={[-5, 3, -4]} intensity={0.5} />
      <group position={[-center.x, 0, -center.z]}>
        {tiles.map((t) => (
          <TileMesh key={t.id} tile={t} thickness={profile.thickness.mm} state={stateOf(t)} toMm={toMm} interaction={interaction} beginDrag={beginDrag} />
        ))}
        {ghost.map((t) => (
          <TileMesh key={`ghost-${t.id}`} tile={t} thickness={profile.thickness.mm} state={ghostBad ? 'ghostBad' : 'ghost'} toMm={toMm} />
        ))}
        {edge && <Line points={edge.map((v) => [v[0] * S, v[1] * S + 0.004, v[2] * S] as [number, number, number])} color="#f43f5e" lineWidth={7} />}
        {handles && handles.length > 0 && <Handles specs={handles} center={center} toMm={toMm} />}
        {gridUnit && <EditorGrid unit={gridUnit} interaction={interaction} toMm={toMm} floorY={floorY} />}
      </group>
      <PlayMat size={Math.max(gridUnit ? 40 : 6, radius * 5)} y={floorY} grid={!gridUnit} />
      {/* Above the mat and its grid lines (anything above it casts into it), below every tile. */}
      <ContactShadows position={[0, floorY + 0.0015, 0]} opacity={0.35} scale={radius * 6} blur={2.2} far={radius * 3} />
      {focus && <FocusEase focus={[focus[0] * S - center.x, focus[1] * S, focus[2] * S - center.z]} />}
      {interaction?.onDragMove && <DragController dragRef={dragRef} toMm={toMm} interaction={interaction} />}
      {/* Left-drag turns, right-drag (two fingers) pans, the wheel zooms towards the mouse. */}
      <OrbitControls
        target={[0, center.y * 0.85, 0]}
        enablePan
        screenSpacePanning={false}
        zoomToCursor
        minDistance={0.6}
        maxDistance={Math.max(radius * 12, gridUnit ? 40 : 10)}
        maxPolarAngle={Math.PI / 2.05}
        makeDefault
      />
    </Canvas>
  );
}

/** Draggable dots (and their guide arcs) drawn over the model. */
function Handles({ specs, center, toMm }: { specs: HandleSpec[]; center: THREE.Vector3; toMm: (p: THREE.Vector3) => Vec3 }) {
  const { camera, gl, controls } = useThree();
  const latest = useRef(specs);
  latest.current = specs;
  const begin = (key: string) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const ctl = controls as unknown as { enabled: boolean } | null;
    if (ctl) ctl.enabled = false;
    document.body.style.cursor = 'grabbing';
    const ray = new THREE.Raycaster();
    const move = (ev: PointerEvent) => {
      const spec = latest.current.find((h) => h.key === key);
      if (!spec?.plane || !spec.onMove) return;
      const r = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera);
      const p = new THREE.Vector3(spec.plane.point[0] * S - center.x, spec.plane.point[1] * S, spec.plane.point[2] * S - center.z);
      const n = spec.plane.normal ? new THREE.Vector3(...spec.plane.normal) : new THREE.Vector3(camera.position.x - p.x, 0, camera.position.z - p.z).normalize();
      const hit = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, p), new THREE.Vector3());
      if (hit) spec.onMove(toMm(hit));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (ctl) ctl.enabled = true;
      document.body.style.cursor = '';
      latest.current.find((h) => h.key === key)?.onEnd?.();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return (
    <>
      {specs.map((h) => (
        <group key={h.key}>
          {h.arc && h.arc.length > 1 && <Line points={h.arc.map((v) => [v[0] * S, v[1] * S, v[2] * S] as [number, number, number])} color="#38bdf8" lineWidth={2} dashed dashSize={0.06} gapSize={0.05} />}
          <Html position={[h.at[0] * S, h.at[1] * S, h.at[2] * S]} center zIndexRange={[30, 10]} style={{ pointerEvents: h.onMove ? 'auto' : 'none' }}>
            <div className={`handle ${h.kind}`} onPointerDown={h.onMove ? begin(h.key) : undefined}>
              {h.label && <span className="handle-label">{h.label}</span>}
            </div>
          </Html>
        </group>
      ))}
    </>
  );
}

/** Eases the orbit target to a point for about a second after it changes, then lets the user pan freely. */
function FocusEase({ focus }: { focus: [number, number, number] }) {
  const { controls } = useThree();
  const left = useRef(0);
  const key = focus.join(',');
  const last = useRef('');
  if (last.current !== key) {
    last.current = key;
    left.current = 1.2;
  }
  useFrame((_, dt) => {
    const c = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (!c || left.current <= 0) return;
    left.current -= dt;
    c.target.lerp(new THREE.Vector3(...focus), Math.min(1, dt * 4));
    c.update();
  });
  return null;
}

/**
 * Dragging a part: follows the pointer across the window (not just over tiles, which move and
 * redraw while dragging) on the horizontal plane where the press started, and pauses the
 * camera controls meanwhile.
 */
function DragController({ dragRef, toMm, interaction }: { dragRef: { current: DragStart | null }; toMm: (p: THREE.Vector3) => Vec3; interaction: SceneInteraction }) {
  const { camera, gl, controls } = useThree();
  const latest = useRef({ toMm, interaction });
  latest.current = { toMm, interaction };
  dragRef.current = (y: number) => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const ray = new THREE.Raycaster();
    const ctl = controls as unknown as { enabled: boolean } | null;
    if (ctl) ctl.enabled = false;
    document.body.style.cursor = 'grabbing';
    const move = (ev: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
      const o = latest.current.toMm(ray.ray.origin);
      const d = ray.ray.direction;
      if (hit) latest.current.interaction.onDragMove?.(latest.current.toMm(hit), { origin: o, dir: [d.x, d.y, d.z] });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (ctl) ctl.enabled = true;
      document.body.style.cursor = '';
      latest.current.interaction.onDragEnd?.();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return null;
}

/** Floor grid aligned with tile cells; tapping it places parts or picks a floor line. */
function EditorGrid({ unit, interaction, toMm, floorY }: { unit: number; interaction?: SceneInteraction; toMm: (p: THREE.Vector3) => Vec3; floorY: number }) {
  // Big enough to keep building after zooming out.
  const cells = 64;
  const size = cells * unit * S;
  return (
    <group>
      <gridHelper args={[size, cells, '#e7b76a', '#f1d7a3']} position={[0, floorY + 0.0008, 0]} />
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, 0.001, 0]}
        onClick={(e) => {
          if (!isTap(e) || !interaction?.onGround) return;
          e.stopPropagation();
          interaction.onGround(toMm(e.point));
        }}
        onPointerMove={(e) => {
          if (!interaction?.onHoverGround) return;
          e.stopPropagation();
          interaction.onHoverGround(toMm(e.point));
        }}
        onPointerOut={() => interaction?.onHoverEnd?.()}
      >
        <planeGeometry args={[size, size]} />
        {/* Only for picking (taps land at y = 0, where floor tiles go): never drawn. */}
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

function PlayMat({ size, y, grid }: { size: number; y: number; grid: boolean }) {
  return (
    <group position={[0, y, 0]}>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[size / 2, 64]} />
        <meshStandardMaterial color="#fff7e6" emissive="#fff1d0" emissiveIntensity={0.6} roughness={1} />
      </mesh>
      {/* The editor draws its own tile grid; two grids a hair apart flicker against each other. */}
      {grid && <gridHelper args={[size, Math.round(size / 0.75), '#f3d9a4', '#f8e8c4']} position={[0, 0.0008, 0]} />}
    </group>
  );
}
