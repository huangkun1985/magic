import type { BrandProfile, Design, Inventory, Level } from '../src/core';
import { PRESETS } from '../src/presets';

const DSL_SPEC = `
You design magnetic-tile builds for young children. You never output tile coordinates:
you output a small JSON design made of MODULES; a deterministic compiler turns modules into
real tiles, checks the physics and writes the step-by-step guide.

GRID: one cell = one standard square tile. "pos": [x, z] is the cell of the module's
back-left corner; x grows to the right, z grows towards the viewer (the "front").
Omit "y" and the module drops onto whatever is below it (ground = 0). Height is in levels.

MODULE TYPES
- box:   { "type":"box", "size":[w,d,h], "roof"?, "roofColor"?, "gableAxis"?:"x"|"z",
           "floor"?:bool, "doors"?:[{"side":"front|back|left|right","at":i}], "windows"?:bool }
         Hollow square walls, w x d cells, h levels (h may be 0 when the module is only a roof).
         Door "at" counts cells from the smaller x (front/back) or smaller z (left/right).
         windows=true makes some level-2 walls clear (needs h >= 2).
- tower: { "type":"tower", "height":h, "roof"? (default "spire"), "roofColor"?,
           "door"?:"front|back|left|right", "fins"?:bool, "finColor"? }   1x1 column.
- slab:  { "type":"slab", "size":[w,d] }  flat plate of squares (bridge deck). It lands on the
         highest thing under it, so it must span between supports (e.g. two towers).
- wall:  { "type":"wall", "axis":"x"|"z", "length":n, "height":h, "gate"?:i }
         A straight wall lying ON A GRID LINE starting at pos. A wall cannot stand alone:
         each end must touch the corner of a box/tower (e.g. curtain walls between towers).
- tent:  { "type":"tent", "length":n, "axis"?:"x"|"z" } triangular tent on the ground.
- hexTower: { "type":"hexTower", "height":h, "roof"?:"spire"|"flat"|"none", "roofColor"?, "floor"?:bool }
         Hexagonal tower (6 square walls), footprint 2x2 cells. Nothing can stand on it.
- gem:   { "type":"gem", "shape":"tetra"|"octa"|"icosa" } solid of equilateral triangles lying on
         the ground: tetra 4 (1 cell), octa 8 "diamond", icosa 20 "ball/dome" (2x2 cells).
         Nothing can stand on it; it must be on the ground.

- twistTower: { "type":"twistTower", "sides":4|5|6, "layers":n, "roof"?:"pyramid"|"spire"|"flat"|"none", "roofColor"? }
         Twisted tower of equilateral triangles (each ring turned half a step), footprint 2x2.
         pyramid only for 4/5 sides, flat only for 4/6 sides. Can stand on a flat roof. Nothing on top.
- stairs: { "type":"stairs", "axis":"x"|"z", "steps":n, "width"?:w, "rise"?:"+"|"-" }
         Staircase of square blocks; the top step is n levels high; rise "-" climbs toward smaller
         x/z. Put it against a higher part so the top step meets its roof.

BOX EXTRAS: "floors": true adds a floor between every level (needed for tall boxes and for
building on top). "big": true builds with 2x2 big squares (w, d, h all even).
A module may stand on a flat roof or slab, even one made of big squares.

ROOFS: "none" | "flat" (squares, other modules can stand on it) | "pyramid" (4 triangles,
ONLY on 1x1) | "spire" (4 tall triangles, ONLY on 1x1) | "gable" (house roof, any size)
| "crown" (triangles standing on top of every wall edge, castle look). Nothing may be placed
on a pointed roof (pyramid/spire/gable/crown).

COLORS: red, orange, yellow, green, blue, purple, pink, clear. "color" may be a list that
cycles per level, e.g. ["red","yellow"] for stripes.

COMMON FIELDS: "id" (unique, short ascii), "label" (short Hong Kong Cantonese name shown to
the child, e.g. "左邊塔樓"), "pos", optional "y", "color".

PHYSICS RULES the checker enforces: modules must not overlap; every part must connect to
something standing on the ground; a lone wall falls over; a slab may bridge a gap of at
most 2 cells between supports; GRAVITY: a part placed on top of others must rest on them with its
centre over the cells that hold it up — a 2-wide box with only one cell on a tower falls (only a
single 1x1 cube may hang on the side of a part at the same height); centre of mass must stay over the
base; total height should stay <= 6 levels; total tiles of each kind must fit the inventory.
Two tiles may never overlap in the same place.
Tiles used: box/tower walls, flat roofs, slabs, walls, gable slopes, hex walls = square; big box
= bigSquare; pyramid, gable ends, crown, hex floor/flat roof, gems = triEq; spire = triIso;
fins = triRight.

- flap:  { "type":"flap", "edge":[[x1,y1,z1],[x2,y2,z2]], "toward":"front|back|left|right|up|down",
           "shape"?:"triEq"|"triIso"|"triRight"|"square"|"rect"|"bigSquare"|"rectLong", "tilt"?:degrees, "color"? }
         ONE feature tile clipped onto an existing edge of the build and sticking out: beaks,
         bills, ears, tails, wings, fins, feet, paws, horns, back plates, noses. "edge" is two grid
         corners exactly one cell apart (x/z in cells, y in levels, all whole numbers) that are
         already an edge of some tile (e.g. a box's top edge, a level line on a wall, a roof tile
         edge, a bottom edge on the ground). It points "toward" a direction perpendicular to the
         edge; "tilt" lifts a sideways flap upward (+) or downward (-) in degrees. triEq = short
         point, triIso = long point (tails, horns), square = flat bill/wing/paw, rect = a 1x2 rectangle standing on its short side (reaches 2 cells out: long wings, tall ears, fins), bigSquare / rectLong = a 2x2 big square / a rectangle on its long side, which need an "edge" exactly TWO cells long (big wings, sails, signs). A flap may not go
         below the ground.

SPECIAL PIECES (use them when they make the build look right; the inventory counts them
separately and many homes have only a few, so use each sparingly):
- Window frames: box "windows":"hollow" makes the level-2 windows coloured window-frame tiles with
  an open centre (winSquare) instead of clear tiles. flap shape "winSquare" / "winTri" = one hollow
  square / triangle clipped on.
- Arch doorway: in a box/tower "doors":[{"side":"front","at":0,"style":"arch"}] fills the doorway with an arch tile.
  flap shape "arch" = one arch tile (square with an arch cut into the bottom edge).
- flap shape "door" = a tall 1x2 piece with a doorway cut into the bottom (like "rect").
- flap shape "slide" = a 1x2 piece with raised side rails, reaching 2 cells out (like "rect"). Clip it on
  the top edge of a tower or platform with "tilt":-40 (down) for a slide, or "tilt":30..45 for a ramp.
- Round-hole piece: box "windows":"round" makes round portholes (holeSquare); "windows":"grid" makes four-pane
  cross-bar windows (winGrid). flap shapes "holeSquare" / "winGrid" (one cell), "winRect" (a hollow 1x2 window
  frame like "rect"), "quarter" (a quarter-circle: two straight sides stick to an edge corner, the curve faces out).
- spiralSlide: { "type":"spiralSlide", "pos":[x,z], "height":2..6, "color" } a round-hole platform at that height
  with a spiral tube down to the floor. It is a feature piece: put a tower (flat roof) at the same height right
  beside it, and stairs up to the tower, so a child can reach the top; nothing stacks on it.
- vehicle: { "type":"vehicle", "pos":[x,z], "dir":"x"|"z", "cab"?:true, "color", "roofColor" } a toy car:
  a wheeled chassis (2x1 cells) standing on the floor, with an optional 1-cell cab (hollow window sides).
  Nothing can be stacked on it and flaps cannot clip onto it; place other modules beside it.

BOX PAINT: "paint": [{"side":"front","at":i,"level":l,"color":c}, ...] gives single wall
tiles of a box their own colour (at counts like doors, level 0 = bottom row). Use it for EYES,
noses, mouths, spots, stripes, buttons, signs. Eyes are what make a face a face.

RECOGNISABLE SHAPES (animals, vehicles, characters, food, objects — anything that is not a
building): a child must recognise it at a glance. Tiles are big (each one is a whole cell),
so pick ONE way to show it and make that view say it loudly:
A) FACE-FIRST — cats, dogs, bears, owls, pigs, rabbits, frogs, monsters, robots, people: the
   child recognises the FACE. Build a WIDE head (3 cells wide, 2 high, 1 deep) facing the
   FRONT (+z, towards the viewer). paint two eye tiles in the top row corners (green/blue)
   and a nose/mouth tile in the middle of the bottom row (pink/red). Put ears as flaps
   standing "up" on the head's TOP FRONT edge at the two corner cells (cats/foxes: triEq;
   rabbits: triIso or squares; bears: square tilted back). The head sits on the body or on
   two front legs (1x1 towers) so there is a gap between the legs; body and tail behind.
   Head and body in different colours. Example: the "貓咪" design.
B) PROFILE — ducks, dinosaurs, horses, fish, whales, cars, trains, planes, rockets: the child
   recognises the SIDE outline. Face it to the right (+x) so the FRONT view shows the
   profile: head raised at the front end and clearly smaller than the body, legs under the
   body with a gap under the belly, features (beak, tail, fins, plates, wheels) as flaps in
   contrasting colours. Examples: the "劍龍" design.
Rules either way:
- Never make a creature from boxes of the same size stacked or lined up: the head must differ
  from the body in size, height or colour.
- Every feature must be visible from the front or the 3/4 view, not only edge-on.
- A flap lying flat against a wall is hidden: use paint for things ON a surface (eyes), flaps
  for things STICKING OUT (ears, beaks, tails, paws).
- Tails start at the top of the body's back end; cats/dogs tilt 45-70 up; dinosaurs down.
- Feet/paws lie flat on the ground in front of the legs.
Being recognisable matters more than the tile budget: you may use up to the next level's
size if the target level is too small.
`.trim();

/** What each difficulty level should look like, for the model. */
const LEVEL_GUIDE: Record<Level, string> = {
  1: 'Level 1 (age 3-4): 4-12 tiles, ONE simple module (a cube, tent, small pyramid, tetra gem).',
  2: 'Level 2 (age 4-5): 13-30 tiles, 1-3 modules (a house, rocket, bridge, octa diamond).',
  3: 'Level 3 (age 5-6): 31-70 tiles, 3-6 modules; use storeys (floors), windows, hexTower or several parts.',
  4: 'Level 4 (age 6-8): 71-110 tiles, several sub-builds joined together, tall towers with spires, icosa domes.',
  5: 'Level 5 (age 8-10): 111-260 tiles, a grand project with many modules: curtain walls with corner towers, keeps with floors, domes, bridges, big-square bases. Make it impressive and detailed.',
  6: 'Level 6 LEGEND (age 10+, family project): 280-500 tiles, 12+ modules in several tiers built on top of each other: a big-square base platform, keeps with floors, twistTower spires, stairs climbing between tiers, sky-bridges (slabs with y) between tall buildings, domes on the ground. Every part should feel designed, not repeated.',
};

export function levelGuide(level: Level): string {
  return LEVEL_GUIDE[level];
}

export function buildPrompt(opts: {
  request: string;
  currentDesign?: Design;
  level: Level;
  inventory: Inventory;
  profile: BrandProfile;
  locale: string;
  feedback?: { design: unknown; problems: string[]; views?: string; image?: boolean }[];
}): string {
  const examples = PRESETS.filter((p) => ['house', 'castle', 'cat', 'cat-face', 'stegosaurus'].includes(p.id))
    .map((p) => JSON.stringify(p.design))
    .join('\n');

  const parts = [
    DSL_SPEC,
    `EXAMPLE DESIGNS:\n${examples}`,
    `TILES AVAILABLE AT HOME (${opts.profile.name}): ${JSON.stringify(opts.inventory)}`,
    `TARGET DIFFICULTY: ${levelGuide(opts.level)}
If the tiles at home are not enough for this level, make the biggest build they allow and say so kindly in the reply.`,
  ];
  if (opts.currentDesign) {
    parts.push(`CURRENT DESIGN (the child wants to change it; keep what they did not ask to change):\n${JSON.stringify(opts.currentDesign)}`);
  }
  parts.push(`THE CHILD SAID (${opts.locale}): "${opts.request}"`);
  for (const f of opts.feedback ?? []) {
    if (f.views) {
      const look = f.image
        ? 'FIRST use the Read tool to open views.png in the current folder: it shows your build rendered from three angles (3/4 view, front, right side). Then also check these text pictures:'
        : 'HERE IS WHAT IT LOOKS LIKE WHEN BUILT:';
      parts.push(
        `YOUR PREVIOUS ATTEMPT (it passed the physics checks):\n${JSON.stringify(f.design)}\n\n${look}\n${f.views}\n\n` +
          'LOOK-ALIKE REVIEW — be a strict critic, not a proud author. Pretend you do NOT know what was asked. ' +
          'Looking only at the picture, what would a 5-year-old say this is? ' +
          `If the honest answer is not clearly "${opts.request}", the build FAILS: redesign it properly — change the main masses and proportions, ` +
          'move the head and features to where they belong, make features big and in contrasting colours — do not just tweak one tile. ' +
          'Common failures: head and body the same size or at the same height; ears not on the head top; features hidden or seen edge-on in every view; a creature that reads as a house or a tower. ' +
          'Only if a child would clearly recognise it, return the same design unchanged.',
      );
    } else {
      parts.push(`YOUR PREVIOUS ATTEMPT:\n${JSON.stringify(f.design)}\nTHE CHECKER FOUND THESE PROBLEMS, FIX THEM:\n- ${f.problems.join('\n- ')}`);
    }
  }
  parts.push(
    [
      'If the request is unsafe or not for children (weapons, violence...), gently suggest something fun instead and design that.',
      'Answer with ONLY one JSON object, no markdown fences, no other text:',
      'The child only ever sees your final design, so the reply describes that build and never mentions fixes, problems or earlier attempts.',
      '{"reply": "<one or two short, warm sentences to the child in Hong Kong Cantonese (廣東話口語, 繁體字), saying what you made>", "design": {"name": "<繁體中文 name>", "description": "<one short Cantonese sentence>", "modules": [...]}}',
    ].join('\n'),
  );
  return parts.join('\n\n');
}

/** Pull the first balanced JSON object out of model text. */
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  if (start < 0) throw new Error(`no JSON in reply: ${text.slice(0, 160).replace(/\s+/g, ' ')}`);
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('unterminated JSON in reply');
}
