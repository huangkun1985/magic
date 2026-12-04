// Print text views and checks for a design JSON file: `npx tsx scripts/view-file.ts design.json`
import { readFileSync } from 'node:fs';
import { planDesign, BRAND_PROFILES, DEFAULT_INVENTORY, textViews } from '../src/core';

const design = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const plan = planDesign(design, BRAND_PROFILES[0], DEFAULT_INVENTORY);
console.log(`${design.name}: ${plan.tiles.length} tiles, level ${plan.level}, issues: ${plan.issues.map((i) => i.code).join(',') || 'none'}`);
console.log(textViews(plan.tiles, BRAND_PROFILES[0].unit.mm));
