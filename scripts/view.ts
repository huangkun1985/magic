// Print the text views of a preset: `npx tsx scripts/view.ts <preset-id>`
import { planDesign, BRAND_PROFILES, textViews } from '../src/core';
import { PRESETS } from '../src/presets';

const p = PRESETS.find((x) => x.id === process.argv[2]) ?? PRESETS[0];
const plan = planDesign(p.design, BRAND_PROFILES[0]);
console.log(p.design.name);
console.log(textViews(plan.tiles, BRAND_PROFILES[0].unit.mm));
