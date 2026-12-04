// Render a preset (or a design JSON file) to PNG: `npx tsx scripts/render.ts <preset-id|file.json> out.png`
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { planDesign, BRAND_PROFILES } from '../src/core';
import { PRESETS } from '../src/presets';
import { renderBuildPNG } from '../server/render';

const arg = process.argv[2];
const design = existsSync(arg) ? JSON.parse(readFileSync(arg, 'utf8')) : (PRESETS.find((p) => p.id === arg) ?? PRESETS[0]).design;
const plan = planDesign(design, BRAND_PROFILES[0]);
writeFileSync(process.argv[3], renderBuildPNG(plan.tiles));
console.log(`${design.name}: ${plan.tiles.length} tiles → ${process.argv[3]}`);
