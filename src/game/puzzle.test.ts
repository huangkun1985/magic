import { describe, expect, it } from 'vitest';
import { BRAND_PROFILES } from '../core';
import { dailyPuzzle, fillsSlot, flapOn, flapOnFloor, flapTile, makePuzzle, PUZZLE_COUNT, puzzleLadder, puzzleStars, solveSlot, targetsOf, visibleTilt, kindNeededAt } from './puzzle';

const profile = BRAND_PROFILES[0];
const U = profile.unit.mm;

describe('磁力修補師 puzzles', () => {
  const levels = puzzleLadder(profile);

  it('has the whole ladder, and next-door levels use different models', () => {
    expect(levels.length).toBe(PUZZLE_COUNT);
    for (let i = 1; i < levels.length; i++) expect(levels[i].name).not.toBe(levels[i - 1].name);
  });

  it('every level builds, with the gaps and pieces its stage asks for', () => {
    for (const l of levels) {
      expect(l.slots.length).toBeGreaterThan(0);
      expect(l.pieces.length).toBeGreaterThanOrEqual(l.slots.length);
      for (const p of l.pieces) expect(l.tray[p.id]).toBeDefined();
    }
  });

  it('is the same puzzle every time for the same level', () => {
    const a = makePuzzle(4, profile);
    const b = makePuzzle(4, profile);
    expect(a.name).toBe(b.name);
    expect(a.slots.map((s) => s.tile.id)).toEqual(b.slots.map((s) => s.tile.id));
  });

  it('every gap can be filled: the right piece on the solution edge lands exactly in it', () => {
    for (const l of levels) {
      const targets = targetsOf(l.model, U);
      l.slots.forEach((s, i) => {
        const t = targets.find((x) => x.key === s.pose.target)!;
        expect(t).toBeDefined();
        const piece = l.pieces.find((p) => p.id === `p${i}`)!;
        const tile = flapTile(flapOn(piece, t, s.pose.flip, s.pose.tilt, U)!, profile)!;
        expect(fillsSlot(l, tile, new Set(), U)).toBe(i);
      });
    }
  });

  it('a piece at the wrong angle or on the tray fills nothing', () => {
    const l = levels[3];
    const s = l.slots[0];
    const t = targetsOf(l.model, U).find((x) => x.key === s.pose.target)!;
    const piece = l.pieces.find((p) => p.id === 'p0')!;
    const off = flapTile(flapOn(piece, t, s.pose.flip, s.pose.tilt + 45, U)!, profile)!;
    expect(fillsSlot(l, off, new Set(), U)).toBe(-1);
    const tray = flapTile(flapOnFloor(piece, l.tray[piece.id]), profile)!;
    expect(fillsSlot(l, tray, new Set(), U)).toBe(-1);
  });

  it('a decoy never fits a gap', () => {
    for (const l of levels) for (const p of l.pieces.filter((x) => x.id.startsWith('d'))) expect(l.slots.some((s) => s.tile.kind === p.kind)).toBe(false);
  });

  it('older stages give less help', () => {
    expect(levels[0].help).toEqual({ hintAfter: 12, autoTilt: true, autoFlip: true });
    expect(levels[PUZZLE_COUNT - 1].help).toEqual({ hintAfter: 45, autoTilt: false, autoFlip: false });
    // The arrow waits longer as the children get older.
    for (let i = 1; i < levels.length; i++) expect(levels[i].help.hintAfter).toBeGreaterThanOrEqual(levels[i - 1].help.hintAfter);
  });

  it('daily puzzle changes by day and follows the age', () => {
    const d1 = dailyPuzzle(new Date(2026, 10, 27), 1, profile);
    const d2 = dailyPuzzle(new Date(2026, 10, 28), 6, profile);
    expect(d1.id).not.toBe(d2.id);
    expect(d1.tier).toBeLessThan(d2.tier);
  });

  it('stars', () => {
    expect(puzzleStars(0, 10, 0, 40)).toBe(3);
    expect(puzzleStars(1, 60, 0, 40)).toBe(2);
    expect(puzzleStars(0, 10, 1, 40)).toBe(2);
    expect(puzzleStars(3, 10, 0, 40)).toBe(1);
  });

  it('a piece snapped onto any edge is never invisible (not turned into the floor)', () => {
    let underground = 0;
    for (const l of levels) {
      for (const t of targetsOf(l.model, U)) {
        for (const p of l.pieces) {
          if (!flapOn(p, t, false, 0, U)) continue;
          if (!flapTile(flapOn(p, t, false, 0, U)!, profile)) underground++;
          const tilt = visibleTilt(p, t, false, 0, profile);
          if (tilt !== null) expect(flapTile(flapOn(p, t, false, tilt, U)!, profile)).not.toBeNull();
        }
      }
    }
    // The case that made pieces vanish exists (edges at the foot of walls): the helper must cover it.
    expect(underground).toBeGreaterThan(0);
  });

  it('the foot of the tent: the square gets an angle that stays above the floor', () => {
    const tent = levels[1];
    const foot = targetsOf(tent.model, U).filter((t) => t.P[1] === 0 && t.Q[1] === 0);
    const sq = tent.pieces.find((p) => p.kind === 'square')!;
    expect(foot.length).toBeGreaterThan(0);
    for (const t of foot) {
      const tilt = visibleTilt(sq, t, false, 0, profile);
      expect(tilt).not.toBeNull();
      const tile = flapTile(flapOn(sq, t, false, tilt!, U)!, profile)!;
      expect(Math.min(...tile.verts.map((v) => v[1]))).toBeGreaterThanOrEqual(-0.5);
    }
  });

  it('a plain square put exactly where a round-window tile was: right place, other kind (said so, not "wrong place")', () => {
    const l = levels.find((x) => x.slots.some((s) => s.tile.kind === 'holeSquare') && x.pieces.some((p) => p.kind === 'square'))!;
    expect(l).toBeDefined();
    const i = l.slots.findIndex((s) => s.tile.kind === 'holeSquare');
    const hole = l.slots[i].tile;
    const square = l.pieces.find((p) => p.kind === 'square')!;
    const targets = targetsOf(l.model, U);
    // The square can sit exactly in the hole's place from some edge, yet it does not fill the gap.
    const at = targets.map((t) => ({ t, pose: solveSlot({ ...hole, kind: 'square' }, [t], profile) })).find((x) => x.pose)!;
    expect(at).toBeDefined();
    const tile = flapTile(flapOn(square, at.t, at.pose!.flip, at.pose!.tilt, U)!, profile)!;
    expect(fillsSlot(l, tile, new Set(), U)).toBe(-1);
    const open = l.slots.map((_, k) => k);
    expect(kindNeededAt(l, square, at.t, at.pose!, open, profile, 12)).toBe('holeSquare');
    // Turned well away from the gap it is just the wrong place.
    expect(kindNeededAt(l, square, at.t, { ...at.pose!, tilt: at.pose!.tilt + 60 }, open, profile, 12)).toBeNull();
  });
});
