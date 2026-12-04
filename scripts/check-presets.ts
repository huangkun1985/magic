// Prints the rated level, tile counts and issues of every preset: `npx tsx scripts/check-presets.ts`
import { planDesign, BRAND_PROFILES, countKinds } from '../src/core';
import { PRESETS } from '../src/presets';

const plenty = { square: 999, bigSquare: 999, rect: 999, triEq: 999, triRight: 999, triIso: 999, winSquare: 999, winTri: 999, arch: 999, door: 999, slide: 999, carBase: 999, holeSquare: 999, winGrid: 999, winRect: 999, quarter: 999, spiral: 999 };
for (const p of PRESETS) {
  const plan = planDesign(p.design, BRAND_PROFILES[0], plenty);
  const errs = plan.issues.filter((i) => i.level === 'error').map((i) => `${i.code}:${i.moduleId ?? ''}${i.params ? JSON.stringify(i.params) : ''}`);
  const warns = [...new Set(plan.issues.filter((i) => i.level === 'warning').map((i) => i.code))];
  const k = Object.entries(countKinds(plan.tiles)).filter(([, n]) => n).map(([kd, n]) => `${kd}:${n}`).join(' ');
  console.log(`L${plan.level} ${p.id.padEnd(14)} tiles=${String(plan.tiles.length).padStart(3)} steps=${String(plan.steps.length).padStart(2)}  ${k}  ERR=[${errs.join(', ')}] warn=[${warns.join(',')}]`);
}
