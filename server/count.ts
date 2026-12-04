import { TILE_KINDS, type TileKind } from '../src/core';
import { askAgent, type AgentId } from './agents';
import { extractJson } from './prompt';

const KIND_HELP: Record<TileKind, string> = {
  square: 'plain square tile with a clear or translucent colored panel (the most common piece)',
  bigSquare: 'square tile twice as wide as the plain square',
  rect: 'plain rectangle, one side as long as a square and the other twice as long',
  triEq: 'equilateral triangle',
  triRight: 'right-angled isosceles triangle',
  triIso: 'tall thin isosceles triangle',
  winSquare: 'square frame with a big open window cut out of the middle (no panel)',
  winTri: 'triangle frame with the middle cut out',
  arch: 'square with an arched doorway notch at the bottom',
  door: 'rectangle frame with a door-shaped opening',
  slide: 'long rectangle with raised rails along both long sides (a slide)',
  carBase: 'rectangular chassis with wheels (a toy car base)',
  holeSquare: 'square tile with a round hole in the middle',
  winGrid: 'square frame whose window is divided into four by a cross bar',
  winRect: 'long rectangle frame with a rectangular window cut out',
  quarter: 'quarter-circle (pie slice) tile',
  spiral: 'round platform with a hole plus a spiral tube slide',
};

export interface CountResult {
  counts: Partial<Record<TileKind, number>>;
  note: string;
}

export function buildCountPrompt(): string {
  const kinds = TILE_KINDS.map((k) => `- "${k}": ${KIND_HELP[k]}`).join('\n');
  return `You are helping a child's parent take stock of magnetic building tiles (Magna-Tiles style).
Use the Read tool to open the picture "photo.jpg" in the current folder, then count the loose tiles you can see.

Tile kinds (use exactly these keys):
${kinds}

Rules:
- Count every tile no matter its colour. Tiles standing in a built model count too: count the faces you can really see, and do not invent hidden ones.
- Count a tile that is only partly visible once. Ignore anything that is not a tile (toys, hands, table, box).
- Look carefully at the shape of each tile before choosing a kind. A plain panel with nothing cut out is square, bigSquare, rect or a triangle; only use window / hole kinds when the middle is really open.
- If you are unsure between two kinds, pick the more common one and say so in "note".
- Leave out kinds you did not see.

Reply with only one JSON object, in this form, and no other text:
{"counts": {"square": 12, "triEq": 4}, "note": "short remark in Hong Kong Cantonese, e.g. which counts are rough"}`;
}

export function parseCounts(text: string): CountResult {
  const raw = extractJson(text) as { counts?: Record<string, unknown>; note?: unknown };
  const counts: CountResult['counts'] = {};
  for (const k of TILE_KINDS) {
    const n = Math.round(Number(raw.counts?.[k]));
    if (Number.isFinite(n) && n > 0) counts[k] = Math.min(n, 999);
  }
  return { counts, note: typeof raw.note === 'string' ? raw.note.slice(0, 300) : '' };
}

export async function countTiles(agent: AgentId, dataUrl: string): Promise<CountResult> {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error('not an image');
  const ext = m[1] === 'png' ? 'png' : m[1] === 'webp' ? 'webp' : 'jpg';
  const name = `photo.${ext}`;
  const text = await askAgent(agent, buildCountPrompt().replace('photo.jpg', name), [{ name, data: Buffer.from(m[2], 'base64') }]);
  return parseCounts(text);
}
