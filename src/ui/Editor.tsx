import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import {
  PREFABS,
  TILE_COLORS,
  addModule,
  attachedFlaps,
  continueDirection,
  cycleRoof,
  chainFlap,
  dockFlap,
  groupMembers,
  groupModules,
  ungroupModules,
  edgeAt,
  pivotFlap,
  flapBasis,
  snapTilt,
  tiltFromPoint,
  tiltPoint,
  groundEdgeAt,
  hasRoof,
  makeFlap,
  needsTwoCellEdge,
  widenEdge,
  moveModule,
  moveModules,
  paintTile,
  planDesign,
  resizeModule,
  setColor,
  uniqueId,
  updateModule,
  validDirections,
  type Design,
  type Dim,
  type Direction,
  type Edge,
  type FlapModule,
  type Issue,
  type Module,
  type PrefabKey,
  type Tile,
  type TileColor,
  type Vec3,
} from '../core';
import { effectiveProfile, useApp } from '../store';
import { COLOR_HEX, Scene, frameTiles, type HandleSpec, type SceneFrame, type TileState } from './Scene';
import { TileIcon } from './TileIcon';
import { MissionBar } from './MissionBar';
import { LevelBadge } from './Home';

type Tool = 'select' | 'tile' | 'paint' | PrefabKey;
type Shape = NonNullable<FlapModule['shape']>;

/** Single-tile settings, chosen before pointing at an edge. 'auto' continues the surface. */
interface TileSettings {
  shape: Shape;
  dir: 'auto' | Direction;
  tilt: number;
}

/** What is under the mouse right now. */
interface Target {
  tile: Tile | null;
  mm: Vec3;
  /** Unit vector from the point back towards the camera (only for tiles). */
  toward?: Vec3;
}

const unit3 = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** A preview of what a tap would add, and whether it fits. */
interface Ghost {
  module: Module;
  tiles: Tile[];
  problem: string;
}

const SHAPES: Shape[] = ['square', 'bigSquare', 'rect', 'rectLong', 'triEq', 'triIso', 'triRight', 'winSquare', 'winTri', 'arch', 'door', 'slide', 'holeSquare', 'winGrid', 'winRect', 'quarter'];
const SHAPE_KIND = { square: 'square', bigSquare: 'bigSquare', rect: 'rect', rectLong: 'rect', triEq: 'triEq', triIso: 'triIso', triRight: 'triRight', winSquare: 'winSquare', winTri: 'winTri', arch: 'arch', door: 'door', slide: 'slide', holeSquare: 'holeSquare', winGrid: 'winGrid', winRect: 'winRect', quarter: 'quarter' } as const;
const TILTS = [-45, 0, 30, 45, 55, 70, 90];
const DIRS: Direction[] = ['up', 'down', 'front', 'back', 'left', 'right'];
// Problems that make a spot impossible (not just "unfinished", like a lone wall still being built).
const BLOCKING = new Set(['overlap', 'tileClash', 'flapEdge', 'flapDirection', 'flapHidden', 'flapUnderground', 'pointedRoofNeedsOneCell']);
/** Problems about falling / wobbling: only shown when the gravity check button is pressed. */
const GRAVITY = new Set(['overhang', 'unsupported', 'stackOnPointed', 'floating', 'tipping', 'flatBase', 'longSpan', 'cantilever']);
const D = t.diy;

function faceNormal(tile: Tile, toward?: Vec3): Vec3 {
  const v = tile.verts;
  const a = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
  const b = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
  let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  n = n.map((x) => x / l);
  if (toward && n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] < 0) n = n.map((x) => -x);
  return n as Vec3;
}

export function Editor() {
  const s = useApp();
  const editor = s.editor!;
  const design = editor.design;
  const profile = useMemo(() => effectiveProfile(s.brandId, s.calibration[s.brandId]), [s.brandId, s.calibration]);
  const U = profile.unit.mm;
  // While a part is being dragged, show the moved copy; it is committed (one undo step) on release.
  const [dragPreview, setDragPreview] = useState<Design | null>(null);
  // A tilt / height being dragged with a dot on the model: shown live, committed on release.
  const [handleDraft, setHandleDraft] = useState<Design | null>(null);
  const draftRef = useRef<Design | null>(null);
  const madeKey = useRef<number | null>(null);
  const baseTile = useRef<Tile | null>(null);
  const [snapAt, setSnapAt] = useState<Vec3 | null>(null);
  /** Edge dots add a new tile only when this is on; otherwise they just swing the tile. */
  const [chainMode, setChainMode] = useState(false);
  const heightRef = useRef<number | null>(null);
  /** The tile created by dragging an edge dot, and where a centre-dot drag began. */
  const madeRef = useRef<string | null>(null);
  const startRef = useRef<Vec3 | null>(null);
  const shown = handleDraft ?? dragPreview ?? design;
  const plan = useMemo(() => planDesign(shown, profile, s.inventory), [shown, profile, s.inventory]);
  const dragRef = useRef<{ ids: string[]; start: Vec3; orig: Design; dx: number; dz: number } | null>(null);

  const [tool, setTool] = useState<Tool>(design.modules.length ? 'select' : 'cube');
  const [color, setColorChoice] = useState<TileColor>('blue');
  const [selected, setSelected] = useState<string | null>(null);
  const [tileSet, setTileSet] = useState<TileSettings>({ shape: 'square', dir: 'auto', tilt: 0 });
  const [hover, setHover] = useState<Target | null>(null);
  const [shift, setShift] = useState(false);
  const [message, setMessage] = useState('');
  const [frame, setFrame] = useState<SceneFrame>(() => frameTiles(plan.tiles));
  const [recenter, setRecenter] = useState(0);
  // Gravity check results, for the design they were made for (any edit makes them stale).
  const [gravity, setGravity] = useState<{ design: Design; issues: Issue[] } | null>(null);
  const gravityNow = gravity && gravity.design === design ? gravity.issues : null;
  const warnIds = useMemo(() => new Set((gravityNow ?? []).map((i) => i.moduleId).filter(Boolean) as string[]), [gravityNow]);

  // Shift-click adds more parts to the selection, so they can be combined.
  const [extra, setExtra] = useState<string[]>([]);
  const [pickMode, setPickMode] = useState(false);
  const sel = shown.modules.find((m) => m.id === selected) ?? null;
  useEffect(() => {
    setChainMode(false);
    setExtra([]);
    if (!selected) setPickMode(false);
  }, [selected]);
  /** Everything picked: the main part, the shift-clicked ones, and whoever is combined with them. */
  const pickedIds = useMemo(() => {
    const live = new Set(design.modules.map((m) => m.id));
    return selected ? [...new Set([selected, ...extra].filter((id) => live.has(id)).flatMap((id) => groupMembers(design, id)))] : [];
  }, [design, selected, extra]);
  const edit = s.edit;
  const isPrefab = tool !== 'select' && tool !== 'tile' && tool !== 'paint';

  /** The edge a single tile would go on for this target. */
  const edgeFor = useCallback(
    (tg: Target): Edge | null => {
      const e = tg.tile ? edgeAt(tg.tile, tg.mm, U) : groundEdgeAt(tg.mm, U);
      // Big squares and long-side rectangles need two cells of edge.
      return e && needsTwoCellEdge(tileSet.shape) ? widenEdge(e, tg.mm, U) : e;
    },
    [U, tileSet.shape],
  );

  /** What a tap on this target would add (null: the tap selects or paints instead). */
  const ghostFor = useCallback(
    (tg: Target | null): Ghost | null => {
      if (!tg) return null;
      let m: Module | null = null;
      if (isPrefab) {
        // Over a part: hover selects it, unless Shift is held to stack onto it.
        if (tg.tile && !shift) return null;
        let p = tg.mm;
        if (tg.tile) {
          const n = faceNormal(tg.tile, tg.toward);
          p = [p[0] + n[0] * U * 0.3, p[1], p[2] + n[2] * U * 0.3];
        }
        const prefab = PREFABS.find((x) => x.key === tool)!;
        m = { ...prefab.make(uniqueId(design, tool), Math.floor(p[0] / U), Math.floor(p[2] / U), color), label: D.prefabs[tool] } as Module;
      } else if (tool === 'tile') {
        const e = edgeFor(tg);
        if (!e) return { module: makeFlap(design, [[0, 0, 0], [1, 0, 0]], 'up', 'square', 0, color), tiles: [], problem: D.edgeNoTile };
        let toward: Direction;
        let tilt = tileSet.tilt;
        if (tileSet.dir === 'auto') {
          const c = continueDirection(tg.tile, e, U);
          if (!c) return { module: makeFlap(design, e, 'up', tileSet.shape, 0, color), tiles: [], problem: D.noDirection };
          toward = c.toward;
          tilt = c.tilt;
        } else {
          if (!validDirections(e).includes(tileSet.dir)) return { module: makeFlap(design, e, 'up', tileSet.shape, 0, color), tiles: [], problem: D.dirNotHere.replace('{dir}', D.dirs[tileSet.dir]) };
          toward = tileSet.dir;
        }
        m = makeFlap(design, e, toward, tileSet.shape, tilt, color, D.singleTile);
      }
      if (!m) return null;
      const p = planDesign(addModule(design, m), profile, s.inventory);
      const bad = p.issues.find(
        (i) => i.level === 'error' && (BLOCKING.has(i.code) || (m!.type === 'flap' && i.code === 'floating')) && (i.moduleId === m!.id || i.params?.other === m!.id),
      );
      return { module: m, tiles: p.tiles.filter((x) => x.moduleId === m!.id), problem: bad ? t.issueText(bad, (id) => (id === m!.id ? m!.label : design.modules.find((x) => x.id === id)?.label) ?? D.thisOne) : '' };
    },
    [isPrefab, shift, U, design, tool, color, edgeFor, tileSet, profile, s.inventory],
  );

  const ghost = useMemo(() => (dragPreview ? null : ghostFor(hover)), [ghostFor, hover, dragPreview]);
  const hoverPart = hover?.tile && !ghost && (tool === 'select' || isPrefab) ? hover.tile.moduleId : null;
  const hoverTileId = hover?.tile && tool === 'paint' ? hover.tile.id : null;

  // While dragging: would the moved parts collide or fall where they are now?
  const dragProblem = useMemo(() => {
    const ids = dragRef.current?.ids;
    if (!dragPreview || !ids) return null;
    const bad = plan.issues.find((i) => i.level === 'error' && BLOCKING.has(i.code) && (ids.includes(i.moduleId ?? '') || ids.includes(String(i.params?.other ?? ''))));
    return bad ? t.issueText(bad, (id) => shown.modules.find((m) => m.id === id)?.label ?? D.thisOne) : null;
  }, [dragPreview, plan, shown]);

  const stateOf = useCallback(
    (tile: Tile): TileState =>
      dragProblem && dragRef.current?.ids.includes(tile.moduleId)
        ? 'ghostBad'
        : warnIds.has(tile.moduleId)
          ? 'warn'
          : pickedIds.includes(tile.moduleId)
          ? 'selected'
          : tile.moduleId === hoverPart || tile.id === hoverTileId
            ? 'hover'
            : 'all',
    [pickedIds, hoverPart, hoverTileId, dragProblem, warnIds],
  );

  const add = (g: Ghost) => {
    if (g.problem) return setMessage(`${D.cantPlace}${g.problem}`);
    setMessage('');
    edit(addModule(design, g.module));
    if (g.module.type !== 'flap') setSelected(g.module.id);
    // The mouse is now over what was just placed: forget the old spot until it moves again.
    hoverKey.current = '';
    setHover(null);
  };

  const tap = (tg: Target) => {
    setMessage('');
    if (tool === 'paint') {
      if (!tg.tile) return;
      const next = paintTile(design, plan.placed, tg.tile, color, U);
      if (next) edit(next);
      else setMessage(D.cantPaint);
      return;
    }
    const g = ghostFor(tg);
    if (g) return add(g);
    // No preview here: the tap selects what is under the mouse (or clears on the floor).
    if (tg.tile && (shift || pickMode) && tool === 'select' && selected) {
      const id = tg.tile.moduleId;
      if (id !== selected) setExtra((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
      return;
    }
    setSelected(tg.tile ? tg.tile.moduleId : null);
  };

  // Only re-render when what is under the mouse really changes (another cell / edge / tile).
  const hoverKey = useRef('');
  const setHoverTarget = (tg: Target | null) => {
    const key = !tg
      ? ''
      : tool === 'tile'
        ? JSON.stringify(edgeFor(tg)) + (tg.tile?.id ?? 'g')
        : `${tg.tile?.id ?? 'g'}:${Math.floor(tg.mm[0] / U)},${Math.floor(tg.mm[2] / U)}`;
    if (key === hoverKey.current) return;
    hoverKey.current = key;
    setHover(tg);
  };

  const interaction = {
    onTile: (tile: Tile, mm: Vec3, toward: Vec3) => tap({ tile, mm, toward }),
    onGround: (mm: Vec3) => tap({ tile: null, mm }),
    onHoverTile: (tile: Tile, mm: Vec3, toward: Vec3) => setHoverTarget({ tile, mm, toward }),
    onHoverGround: (mm: Vec3) => setHoverTarget({ tile: null, mm }),
    onHoverEnd: () => setHoverTarget(null),
    // Press and drag a part to move it (not while placing single tiles, painting or stacking).
    onDragStart: (tile: Tile, mm: Vec3) => {
      if (tool === 'tile' || tool === 'paint' || (isPrefab && shift)) return false;
      // Picking more parts: the press must not change the selection or start a drag.
      if ((shift || pickMode) && tool === 'select' && selected) return false;
      const part = design.modules.find((m) => m.id === tile.moduleId);
      if (!part) return false;
      // Dragging one of the picked parts drags all of them; anything else becomes the selection.
      const keep = pickedIds.includes(part.id);
      dragRef.current = { ids: keep ? withAttached(part.id) : withAttached(part.id, false), start: mm, orig: design, dx: 0, dz: 0 };
      if (!keep) setSelected(part.id);
      return true;
    },
    onDragMove: (mm: Vec3) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = Math.round((mm[0] - d.start[0]) / U);
      const dz = Math.round((mm[2] - d.start[2]) / U);
      if (dx === d.dx && dz === d.dz) return;
      d.dx = dx;
      d.dz = dz;
      setDragPreview(moveModules(d.orig, d.ids, dx, dz));
    },
    onDragEnd: () => {
      const d = dragRef.current;
      dragRef.current = null;
      setDragPreview(null);
      if (!d || (!d.dx && !d.dz)) return;
      // Like a building game: a spot where it would collide or fall is refused, it springs back.
      if (dragProblem) return setMessage(`${D.cantPlace}${dragProblem}`);
      setMessage('');
      edit(moveModules(d.orig, d.ids, d.dx, d.dz));
    },
  };

  const hoverEdge = tool === 'tile' && hover ? edgeFor(hover) : null;
  const edgeMm = hoverEdge ? (hoverEdge.map((p) => [p[0] * U, p[1] * U, p[2] * U]) as [Vec3, Vec3]) : null;
  const cursor = dragPreview ? 'grabbing' : ghost ? (ghost.problem ? 'not-allowed' : 'copy') : hoverPart ? 'pointer' : hoverTileId ? 'cell' : 'default';

  const change = (fn: (m: Module) => Module) => sel && edit(updateModule(design, sel.id, fn));
  /** The part, whoever is combined with it (and the other picked parts), and the tiles clipped onto them. */
  const withAttached = (id: string, withPicked = true) => {
    const base = withPicked && pickedIds.includes(id) ? pickedIds : groupMembers(design, id);
    return [...new Set(base.flatMap((x) => [x, ...attachedFlaps(design, plan.tiles, x, U)]))];
  };
  /** First problem that makes a move impossible (collides or would fall), or null. */
  const moveProblem = (next: Design, ids: string[]) => {
    const p = planDesign(next, profile, s.inventory);
    const bad = p.issues.find((i) => i.level === 'error' && BLOCKING.has(i.code) && (ids.includes(i.moduleId ?? '') || ids.includes(String(i.params?.other ?? ''))));
    return bad ? t.issueText(bad, (id) => next.modules.find((m) => m.id === id)?.label ?? D.thisOne) : null;
  };
  const moveSelected = (dx: number, dz: number) => {
    if (!sel) return;
    const ids = withAttached(sel.id);
    const next = moveModules(design, ids, dx, dz);
    const problem = moveProblem(next, ids);
    if (problem) return setMessage(`${D.cantPlace}${problem}`);
    setMessage('');
    edit(next);
  };
  const deleteSelected = () => {
    if (!sel) return;
    const ids = withAttached(sel.id);
    edit({ ...design, modules: design.modules.filter((m) => !ids.includes(m.id)) });
    setSelected(null);
  };

  /** Put a dragged value on the undo stack, unless the result collides. */
  const finishHandle = (id: string) => {
    const next = draftRef.current;
    const made = madeRef.current;
    draftRef.current = null;
    heightRef.current = null;
    startRef.current = null;
    madeRef.current = null;
    setHandleDraft(null);
    if (!next || next === design) return;
    const ids = made ? [made] : withAttached(id);
    const problem = moveProblem(next, ids);
    // A new tile that would hang in the air is refused too.
    const floating = made ? planDesign(next, profile, s.inventory).issues.some((i) => i.code === 'floating' && i.moduleId === made) : false;
    if (problem || floating) return setMessage(`${D.cantPlace}${problem ?? t.issueText({ level: 'error', code: 'floating', moduleId: made! }, labelOf)}`);
    setMessage('');
    edit(next);
    if (made) setSelected(made);
  };

  /** Tap or drag an edge dot: hinge a new tile on that edge (dragging swings it). */
  const startChain = (parentTile: Tile, i: number, pt: Vec3 | null): FlapModule | null => {
    const shape = chainShape(parentTile, i);
    if (!shape) return null;
    const base = chainFlap(design, parentTile, i, shape, U);
    if (!base) return null;
    const m0 = { ...base, label: D.singleTile } as FlapModule;
    if (!pt) return m0;
    const b = flapBasis(m0, U);
    return b ? { ...m0, tilt: snapTilt(tiltFromPoint(b, pt)) } : m0;
  };
  /** One cell edges take the tile shape in hand (or a square); two cell edges take a long rectangle. */
  const chainShape = (tile: Tile, i: number): FlapModule['shape'] | null => {
    const a = tile.verts[i];
    const c = tile.verts[(i + 1) % tile.verts.length];
    const cells = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) / U;
    if (Math.abs(cells - 1) < 0.01) return needsTwoCellEdge(tileSet.shape) || tileSet.shape === 'rect' || tileSet.shape === 'door' || tileSet.shape === 'slide' || tileSet.shape === 'winRect' ? 'square' : tileSet.shape;
    if (Math.abs(cells - 2) < 0.01) return 'rectLong';
    return null;
  };

  // Dots on the selected part: drag the far end of a hinged tile to swing it, or the top of a
  // tall part to make it taller or shorter.
  const handles: HandleSpec[] = [];
  if (tool === 'select' && sel && !dragPreview) {
    const own = plan.tiles.filter((x) => x.moduleId === sel.id);
    if (sel.type === 'flap') {
      const b = flapBasis(sel, U);
      if (b && own.length) {
        const reach = Math.max(
          ...own.flatMap((x) => x.verts.map((v) => {
            const d = [v[0] - b.mid[0], v[1] - b.mid[1], v[2] - b.mid[2]];
            const along = d[0] * b.axis[0] + d[1] * b.axis[1] + d[2] * b.axis[2];
            return Math.hypot(d[0] - b.axis[0] * along, d[1] - b.axis[1] * along, d[2] - b.axis[2] * along);
          })),
        );
        const th = sel.tilt ?? 0;
        const tip = tiltPoint(b, th, reach);
        // Guide: the circle the far edge swings on.
        const arc: Vec3[] = [];
        for (let a = -170; a <= 170; a += 10) arc.push(tiltPoint(b, a, reach));
        const tiltSpec: HandleSpec = {
          key: 'tilt',
          at: tip,
          kind: 'rotate',
          label: `${Math.round(th)}°`,
          plane: { point: b.mid, normal: b.axis },
          arc,
          onMove: (pt) => {
            const next = updateModule(draftRef.current ?? design, sel.id, (m) => ({ ...m, tilt: snapTilt(tiltFromPoint(b, pt)) }) as Module);
            draftRef.current = next;
            setHandleDraft(next);
          },
          onEnd: () => finishHandle(sel.id),
        };
        handles.push(tiltSpec);
        // Dots on the tile: the middle slides it, each free edge hinges a new tile on (drag to swing it).
        const tile = own[0];
        const v = tile.verts;
        const c = v.reduce((acc, p) => [acc[0] + p[0] / v.length, acc[1] + p[1] / v.length, acc[2] + p[2] / v.length], [0, 0, 0]) as Vec3;
        const moveIds = withAttached(sel.id);
        handles.push({
          key: 'slide',
          at: c,
          kind: 'edge',
          plane: { point: c, normal: [0, 1, 0] },
          onMove: (pt) => {
            if (!startRef.current) {
              startRef.current = pt;
              baseTile.current = tile;
            }
            // A tile on the grid slides cell by cell; a free tile moves smoothly.
            const orig = design.modules.find((x) => x.id === sel.id) as FlapModule | undefined;
            const free = Boolean(orig?.dir);
            const rx = (pt[0] - startRef.current[0]) / U;
            const rz = (pt[2] - startRef.current[2]) / U;
            const dx = free ? rx : Math.round(rx);
            const dz = free ? rz : Math.round(rz);
            let next = moveModules(design, moveIds, dx, dz);
            let at: Vec3 | null = null;
            // Magnet: a tile edge that comes near another tile's edge snaps onto it.
            if (orig && baseTile.current && moveIds.length === 1) {
              const bt = baseTile.current;
              const moved: Tile = { ...bt, verts: bt.verts.map((p) => [p[0] + dx * U, p[1], p[2] + dz * U] as Vec3) };
              const dock = dockFlap(orig, moved, plan.tiles.filter((x) => !moveIds.includes(x.moduleId)), U, U * 0.6);
              if (dock) {
                next = updateModule(design, sel.id, () => dock.module);
                at = dock.at;
              }
            }
            setSnapAt(at);
            draftRef.current = next;
            setHandleDraft(next);
          },
          onEnd: () => {
            setSnapAt(null);
            baseTile.current = null;
            finishHandle(sel.id);
          },
        });
        // Where the tile will click on to.
        if (snapAt) handles.push({ key: 'snap', at: snapAt, kind: 'pivot' });
        v.forEach((p, i) => {
          const q = v[(i + 1) % v.length];
          const m: Vec3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
          // The tip (far edge) and the hinge edge carry no extra tile.
          const isHinge = Math.hypot(m[0] - b.mid[0], m[1] - b.mid[1], m[2] - b.mid[2]) < 1;
          // The far edge is where the orange swing dot already sits: it hinges nothing extra.
          if (Math.hypot(m[0] - tip[0], m[1] - tip[1], m[2] - tip[2]) < 1) return;
          // The edge the tile turns on right now.
          if (isHinge) return handles.push({ key: 'pivot', at: m, kind: 'pivot' });
          // Normal mode: every dot just swings the tile. Chain mode (button in the panel): they add tiles.
          if (!chainMode) {
            const np = pivotFlap(sel, tile, i, U);
            if (!np) return handles.push({ key: `e${i}`, at: m, kind: 'dot' });
            // Tap (or grab) an edge dot: that edge becomes the turning axis; the orange dot moves to the far side.
            return handles.push({
              key: `s${i}`,
              at: m,
              kind: 'edge',
              plane: { point: m, normal: unit3([q[0] - p[0], q[1] - p[1], q[2] - p[2]]) },
              onMove: () => {},
              onEnd: () => {
                setMessage('');
                edit(updateModule(design, sel.id, () => np));
              },
            });
          }
          const shape = chainShape(tile, i);
          if (!shape) return handles.push({ key: `e${i}`, at: m, kind: 'dot' });
          const ax = unit3([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
          const made = madeRef.current ? draftRef.current?.modules.find((x) => x.id === madeRef.current) : null;
          handles.push({
            key: `e${i}`,
            at: m,
            kind: 'add',
            label: made && made.type === 'flap' && madeKey.current === i ? `${Math.round(made.tilt ?? 0)}°` : undefined,
            plane: { point: m, normal: ax },
            onMove: (pt) => {
              if (!madeRef.current) {
                const m1 = startChain(tile, i, pt);
                if (!m1) return;
                madeRef.current = m1.id;
                madeKey.current = i;
                const next = addModule(design, m1);
                draftRef.current = next;
                setHandleDraft(next);
                return;
              }
              const cur = draftRef.current?.modules.find((x) => x.id === madeRef.current) as FlapModule | undefined;
              const bb = cur && flapBasis(cur, U);
              if (!cur || !bb) return;
              const next = updateModule(draftRef.current!, cur.id, (mod) => ({ ...mod, tilt: snapTilt(tiltFromPoint(bb, pt)) }) as Module);
              draftRef.current = next;
              setHandleDraft(next);
            },
            onEnd: () => {
              // A plain tap (no drag): add the tile flat.
              if (!madeRef.current) {
                const m1 = startChain(tile, i, null);
                if (m1) {
                  madeRef.current = m1.id;
                  draftRef.current = addModule(design, m1);
                }
              }
              finishHandle(sel.id);
            },
          });
        });
      }
    } else if (['box', 'tower', 'hexTower', 'twistTower', 'spiralSlide', 'stairs'].includes(sel.type)) {
      const vol = plan.placed.find((x) => x.module.id === sel.id)?.volume;
      if (vol) {
        const top = vol[5];
        handles.push({
          key: 'height',
          at: [((vol[0] + vol[3]) / 2) * U, top * U, ((vol[1] + vol[4]) / 2) * U],
          kind: 'height',
          label: '↕',
          plane: { point: [((vol[0] + vol[3]) / 2) * U, top * U, ((vol[1] + vol[4]) / 2) * U], normal: null },
          onMove: (pt) => {
            const level = Math.max(1, Math.round(pt[1] / U));
            if (heightRef.current === null) heightRef.current = top;
            const delta = level - heightRef.current;
            if (!delta) return;
            heightRef.current = level;
            const next = updateModule(draftRef.current ?? design, sel.id, (m) => resizeModule(m, 'h', delta));
            draftRef.current = next;
            setHandleDraft(next);
          },
          onEnd: () => finishHandle(sel.id),
        });
      }
    }
  }

  // Keyboard: arrows move, Delete removes, Ctrl+Z / Ctrl+Y undo and redo, Shift stacks, Esc deselects.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShift(e.type === 'keydown');
      if (e.type !== 'keydown' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (arrows[e.key] && selected) {
        e.preventDefault();
        moveSelected(...arrows[e.key]);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        deleteSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') s.undo();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') s.redo();
      else if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  });
  // Shift changes the preview without moving the mouse.
  useEffect(() => {
    hoverKey.current = '';
  }, [shift]);

  const leave = () => {
    if (editor.dirty && design.modules.length && !window.confirm(D.unsaved)) return;
    s.closeEditor();
  };

  const chooseTool = (k: Tool) => {
    setTool(k);
    if (k === 'tile' || k === 'paint') setSelected(null);
    setHover(null);
    hoverKey.current = '';
    setMessage('');
  };

  // Live list: everything except falling / wobbling, which the gravity button reports.
  const errors = plan.issues.filter((i) => i.level === 'error' && !GRAVITY.has(i.code));
  const warnings = plan.issues.filter((i) => i.level === 'warning' && !i.code.endsWith('Unverified') && !GRAVITY.has(i.code));
  const runGravity = () => {
    setSelected(null);
    setGravity({ design, issues: plan.issues.filter((i) => GRAVITY.has(i.code)) });
  };
  const labelOf = (id?: string) => design.modules.find((m) => m.id === id)?.label ?? id ?? '';
  const hint = !design.modules.length && tool !== 'tile'
    ? D.hint.empty
    : tool === 'select' || tool === 'tile' || tool === 'paint'
      ? D.hint[tool]
      : D.hint.prefab.replace('{name}', D.prefabs[tool]);

  return (
    <div className="build editor">
      {/* Leaving the 3D view (e.g. onto a side panel) hides the preview. */}
      <div className="canvas-wrap editor-canvas" onPointerLeave={() => setHoverTarget(null)}>
        {/* A new key rebuilds the view: 置中 puts the camera back on the build after panning / zooming. */}
        <Scene
          key={recenter}
          tiles={plan.tiles}
          profile={profile}
          stateOf={stateOf}
          frame={frame}
          interaction={interaction}
          ghost={ghost?.tiles ?? []}
          ghostBad={Boolean(ghost?.problem)}
          edge={edgeMm}
          gridUnit={U}
          cursor={cursor}
          handles={handles}
        />
      </div>

      {/* Everything over the 3D view is laid out in one column, so nothing can cover anything else:
          the bar (wraps on narrow screens), the challenge line, then the two side panels. */}
      <div className="editor-ui">
      <header className="editor-head">
        <button className="btn ghost" onClick={leave}>
          ← {t.back}
        </button>
        <input className="name-input" value={design.name} placeholder={D.namePlaceholder} onChange={(e) => edit({ ...design, name: e.target.value })} />
        <span className="editor-meta">
          {D.pieces(plan.tiles.length)} {plan.tiles.length > 0 && <LevelBadge level={plan.level} />}
        </span>
        <span className="spacer" />
        <button className="btn" onClick={s.undo} disabled={!editor.past.length} title="Ctrl+Z">
          {D.undo}
        </button>
        <button className="btn" onClick={s.redo} disabled={!editor.future.length} title="Ctrl+Y">
          {D.redo}
        </button>
        <button
          className="btn"
          onClick={() => {
            setFrame(frameTiles(plan.tiles));
            setRecenter((n) => n + 1);
          }}
        >
          {D.recenter}
        </button>
        <button className={`btn ${gravityNow ? 'sel' : ''}`} onClick={runGravity} disabled={!plan.tiles.length}>
          {D.gravity}
        </button>
        <button className="btn" onClick={s.saveEditor} disabled={!editor.dirty && Boolean(editor.savedId)}>
          {!editor.dirty && editor.savedId ? `✓ ${D.saved}` : D.save}
        </button>
        <button className="btn primary" onClick={s.buildFromEditor} disabled={!plan.tiles.length}>
          {D.build}
        </button>
      </header>
      {editor.mission && editor.mission !== 'creative' ? (
        <MissionBar missionId={editor.mission} tiles={plan.tiles} U={U} stable={plan.ok} busy={Boolean(dragPreview || handleDraft)} />
      ) : (
        design.description && <div className="challenge-note">🎯 {design.description}</div>
      )}

      <div className="editor-body">
      <aside className="toolbox">
        {(['select', 'tile', 'paint'] as const).map((k) => (
          <button key={k} className={`tool ${tool === k ? 'sel' : ''}`} onClick={() => chooseTool(k)}>
            {D.tools[k]}
          </button>
        ))}
        <div className="tool-sep" />
        <div className="special-title">{D.specialTitle}</div>
        <div className="prefab-grid">
          {(['winSquare', 'winTri', 'holeSquare', 'winGrid', 'winRect', 'arch', 'door', 'slide', 'quarter'] as const).map((sh) => (
            <button
              key={sh}
              className={`prefab ${tool === 'tile' && tileSet.shape === sh ? 'sel' : ''}`}
              title={D.shapeNames[sh]}
              onClick={() => {
                setTileSet({ ...tileSet, shape: sh });
                chooseTool('tile');
              }}
            >
              <span className="prefab-emoji" style={sh === 'door' || sh === 'slide' || sh === 'winRect' ? { display: 'inline-flex', transform: 'rotate(90deg)' } : undefined}>
                <TileIcon kind={sh} size={30} />
              </span>
              <span>{D.specialShort[sh]}</span>
            </button>
          ))}
        </div>
        <div className="tool-sep" />
        <div className="prefab-grid">
          {PREFABS.map((p) => (
            <button key={p.key} className={`prefab ${tool === p.key ? 'sel' : ''}`} onClick={() => chooseTool(p.key)} title={D.prefabs[p.key]}>
              <span className="prefab-emoji">{p.emoji}</span>
              <span>{D.prefabs[p.key]}</span>
            </button>
          ))}
        </div>
        <div className="tool-sep" />
        <div className="palette">
          {TILE_COLORS.map((c) => (
            <button
              key={c}
              className={`swatch ${color === c ? 'sel' : ''}`}
              style={{ background: COLOR_HEX[c], opacity: c === 'clear' ? 0.6 : 1 }}
              onClick={() => {
                setColorChoice(c);
                if (sel && tool === 'select') change((m) => setColor(m, c));
              }}
              title={t.colorNames[c]}
            />
          ))}
        </div>
        <button
          className="btn small"
          onClick={() => {
            if (design.modules.length && window.confirm(D.confirmClear)) {
              edit({ ...design, modules: [] });
              setSelected(null);
            }
          }}
        >
          {D.clear}
        </button>
      </aside>

      {/* Between the side panels, at the bottom: the camera help and why a part can't go there. */}
      <div className="editor-mid">
        {(dragProblem || (ghost?.problem && hover)) && <div className="ghost-note">{D.cantPlace}{dragProblem ?? ghost?.problem}</div>}
        <div className="view-help">{D.viewHelp}</div>
      </div>

      <aside className="panel editor-panel">
        {tool === 'tile' ? (
          <TileSettingsPanel value={tileSet} onChange={setTileSet} />
        ) : sel && tool !== 'paint' ? (
          <>
          <div className="group-box">
            {pickedIds.length > 1 && <p className="hint">{D.picked(pickedIds.length)}</p>}
            {sel.group && <p className="hint">{D.inGroup(groupMembers(design, sel.id).length)}</p>}
            <div className="row">
              <button className={`btn small ${pickMode ? 'sel' : ''}`} onClick={() => setPickMode(!pickMode)}>
                {D.pickMore}
              </button>
              {extra.length > 0 && (
                <button
                  className="btn small"
                  onClick={() => {
                    edit(groupModules(design, pickedIds));
                    setExtra([]);
                    setPickMode(false);
                  }}
                >
                  {D.group}
                </button>
              )}
              {sel.group && (
                <button className="btn small" onClick={() => edit(ungroupModules(design, sel.id))}>
                  {D.ungroup}
                </button>
              )}
            </div>
            {!sel.group && extra.length === 0 && <p className="hint">{D.groupHint}</p>}
          </div>
          <SelectionPanel
            m={sel}
            change={change}
            onDelete={deleteSelected}
            onMove={moveSelected}
            chainMode={chainMode}
            onChainMode={() => setChainMode(!chainMode)}
            onDuplicate={() => {
              // A combined set is copied as a new combined set.
              const ids = sel.group ? groupMembers(design, sel.id) : [sel.id];
              let d = design;
              const made: string[] = [];
              for (const old of ids) {
                const src = design.modules.find((m) => m.id === old)!;
                const id = uniqueId(d, src.type);
                d = addModule(d, { ...moveModule(src, 1, 0), id, group: undefined } as Module);
                made.push(id);
              }
              edit(made.length > 1 ? groupModules(d, made) : d);
              setSelected(made[ids.indexOf(sel.id)]);
            }}
          />
          </>
        ) : null}
        {gravityNow && (
          <div className="gravity-box">
            <h3>{D.gravity}</h3>
            {gravityNow.length === 0 ? (
              <p className="ok">✅ {D.gravityOk}</p>
            ) : (
              <>
                <p className="hint">{D.gravityFound(gravityNow.length)}</p>
                <ul className="issues">
                  {gravityNow.map((i, k) => (
                    <li key={k} className={`${i.level} clickable`} onClick={() => i.moduleId && setSelected(i.moduleId)}>
                      {i.level === 'error' ? '⛔' : '💡'} {t.issueText(i, labelOf)}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        <p className="hint-box">{hint}</p>
        {message && <p className="ask-error">{message}</p>}
        {plan.tiles.length > 0 && (
          <>
            <h3>{t.issuesTitle}</h3>
            {errors.length + warnings.length === 0 ? (
              <p className="ok">✅ {D.noIssuesYet}</p>
            ) : (
              <ul className="issues">
                {[...errors, ...warnings].slice(0, 6).map((i, k) => (
                  <li key={k} className={i.level}>
                    {i.level === 'error' ? '⛔' : '💡'} {t.issueText(i, labelOf)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </aside>
      </div>
      </div>
    </div>
  );
}

function SelectionPanel({ m, change, onDelete, onDuplicate, onMove, chainMode, onChainMode }: { chainMode?: boolean; onChainMode?: () => void; m: Module; change: (fn: (m: Module) => Module) => void; onDelete: () => void; onDuplicate: () => void; onMove: (dx: number, dz: number) => void }) {
  const sizeButtons: [string, Dim, number][] =
    m.type === 'gem'
      ? [[D.bigger, 'h', 1], [D.smaller, 'h', -1]]
      : m.type === 'flap'
        ? [[D.tiltUp, 'h', 1], [D.tiltDown, 'h', -1]]
        : m.type === 'twistTower'
          ? [[D.taller, 'h', 1], [D.shorter, 'h', -1], [D.moreSides, 'w', 1], [D.fewerSides, 'w', -1]]
          : m.type === 'tower' || m.type === 'hexTower' || m.type === 'spiralSlide'
            ? [[D.taller, 'h', 1], [D.shorter, 'h', -1]]
            : m.type === 'tent'
              ? [[D.longer, 'w', 1], [D.shorter2, 'w', -1]]
              : m.type === 'slab'
                ? [[D.wider, 'w', 1], [D.narrower, 'w', -1], [D.longer, 'd', 1], [D.shorter2, 'd', -1]]
                : m.type === 'stairs'
                  ? [[D.taller, 'h', 1], [D.shorter, 'h', -1], [D.wider, 'w', 1], [D.narrower, 'w', -1]]
                  : [[D.taller, 'h', 1], [D.shorter, 'h', -1], [D.wider, 'w', 1], [D.narrower, 'w', -1], [D.longer, 'd', 1], [D.shorter2, 'd', -1]];
  const dirs = m.type === 'flap' ? validDirections(m.edge) : [];
  return (
    <div className="sel-panel">
      <h3>{m.label ?? m.id}</h3>
      <div className="btn-grid">
        <span className="grid-label">{D.move}</span>
        <button className="btn small" onClick={() => onMove(-1, 0)}>{D.left}</button>
        <button className="btn small" onClick={() => onMove(1, 0)}>{D.right}</button>
        <button className="btn small" onClick={() => onMove(0, -1)}>{D.back}</button>
        <button className="btn small" onClick={() => onMove(0, 1)}>{D.front}</button>
      </div>
      <div className="btn-grid">
        {sizeButtons.map(([label, dim, delta]) => (
          <button key={label} className="btn small" onClick={() => change((x) => resizeModule(x, dim, delta))}>
            {label}
          </button>
        ))}
        {(hasRoof(m) || m.type === 'flap') && (
          <button className="btn small" onClick={() => change(cycleRoof)}>
            {m.type === 'flap' ? D.shape : D.roof}
          </button>
        )}
        {m.type === 'flap' && dirs.length > 1 && (
          <button className="btn small" onClick={() => change((x) => ({ ...(x as FlapModule), toward: dirs[(dirs.indexOf((x as FlapModule).toward) + 1) % dirs.length] }))}>
            {D.direction}
          </button>
        )}
      </div>
      {hasRoof(m) && (
        <div className="row-colors">
          <span className="grid-label">{D.roofColor}</span>
          {TILE_COLORS.map((c) => (
            <button key={c} className="swatch mini" style={{ background: COLOR_HEX[c] }} onClick={() => change((x) => setColor(x, c, 'roof'))} title={t.colorNames[c]} />
          ))}
        </div>
      )}
      {m.type === 'flap' && onChainMode && (
        <div className="btn-grid">
          <button className={`btn small ${chainMode ? 'sel' : ''}`} onClick={onChainMode} title={D.chainHint}>
            {D.chainMode}
          </button>
        </div>
      )}
      <div className="btn-grid">
        <button className="btn small" onClick={onDuplicate}>{D.duplicate}</button>
        <button className="btn small danger" onClick={onDelete}>{D.delete}</button>
      </div>
    </div>
  );
}

function TileSettingsPanel({ value, onChange }: { value: TileSettings; onChange: (v: TileSettings) => void }) {
  const sideways = value.dir !== 'auto' && value.dir !== 'up' && value.dir !== 'down';
  return (
    <div className="sel-panel">
      <h3>{D.newTile}</h3>
      <span className="grid-label">{D.tileShape}</span>
      <div className="btn-grid">
        {SHAPES.map((sh) => (
          <button key={sh} className={`btn small icon ${value.shape === sh ? 'sel' : ''}`} onClick={() => onChange({ ...value, shape: sh })} title={D.shapeNames[sh]}>
            <span style={sh === 'rect' || sh === 'door' || sh === 'slide' || sh === 'winRect' ? { display: 'inline-flex', transform: 'rotate(90deg)' } : undefined}>
              <TileIcon kind={SHAPE_KIND[sh]} size={26} />
            </span>
          </button>
        ))}
      </div>
      <span className="grid-label">{D.tileDir}</span>
      <div className="btn-grid">
        <button className={`btn small ${value.dir === 'auto' ? 'sel' : ''}`} onClick={() => onChange({ ...value, dir: 'auto' })}>
          {D.auto}
        </button>
        {DIRS.map((d) => (
          <button key={d} className={`btn small ${value.dir === d ? 'sel' : ''}`} onClick={() => onChange({ ...value, dir: d })}>
            {D.dirs[d]}
          </button>
        ))}
      </div>
      {sideways && (
        <>
          <span className="grid-label">{D.tileTilt}</span>
          <div className="btn-grid">
            {TILTS.map((a) => (
              <button key={a} className={`btn small ${value.tilt === a ? 'sel' : ''}`} onClick={() => onChange({ ...value, tilt: a })}>
                {a}°
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
