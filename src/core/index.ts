import type { BrandProfile, Inventory, Issue, Tile } from './types';
import type { Design } from './dsl';
import { compileDesign, type PlacedModule } from './compile';
import { validateTiles } from './validate';
import { buildSteps, type BuildStep } from './steps';
import { levelInfo, rateDifficulty, type Level } from './difficulty';

export * from './types';
export * from './dsl';
export * from './profiles';
export * from './difficulty';
export { compileDesign } from './compile';
export type { PlacedModule } from './compile';
export { validateTiles, countKinds, tileCenter } from './validate';
export { buildSteps } from './steps';
export { textViews } from './views';
export * from './edit';
export type { BuildStep, StepPart } from './steps';

export interface Plan {
  design: Design;
  tiles: Tile[];
  placed: PlacedModule[];
  steps: BuildStep[];
  issues: Issue[];
  level: Level;
  ok: boolean;
}

/** Design → tiles → checks → difficulty → steps, in one call. Used by the app and the agent loop. */
export function planDesign(design: Design, profile: BrandProfile, inventory?: Inventory): Plan {
  const c = compileDesign(design, profile);
  const issues = [...c.issues, ...validateTiles(c.tiles, c.placed, { profile, inventory })];
  const level = rateDifficulty(c.tiles, c.placed, profile.unit.mm);
  return {
    design,
    tiles: c.tiles,
    placed: c.placed,
    steps: buildSteps(c.tiles, c.placed, levelInfo(level).chunk),
    issues,
    level,
    ok: !issues.some((i) => i.level === 'error'),
  };
}
