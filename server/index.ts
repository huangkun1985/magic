import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { planDesign, textViews, levelInfo, MAX_LEVEL, DEFAULT_INVENTORY, BRAND_PROFILES, type BrandProfile, type Design, type Inventory, type Level } from '../src/core';
import { zhHK } from '../src/i18n/zh-HK';
import { agentAvailable, askAgent, type AgentId } from './agents';
import { buildPrompt, extractJson, levelGuide } from './prompt';
import { renderBuildPNG } from './render';
import { countTiles } from './count';

// Not PORT: dev launchers set PORT for the web server.
const PORT = Number(process.env.MAGTILE_AGENT_PORT || 8787);
// Physics fixes plus up to two look-alike reviews.
const MAX_ATTEMPTS = 6;
const MAX_REVIEWS = 2;
const RUNS_DIR = join(dirname(fileURLToPath(import.meta.url)), '.runs');

type Feedback = { design: unknown; problems: string[]; views?: string; image?: boolean };

/** Keep review pictures for a parent or developer to look at later (server/.runs, git-ignored). */
function saveRun(name: string, data: Buffer) {
  try {
    mkdirSync(RUNS_DIR, { recursive: true });
    writeFileSync(join(RUNS_DIR, name), data);
  } catch {
    // only a debugging aid
  }
}

interface DesignBody {
  agent?: AgentId;
  request?: string;
  currentDesign?: Design;
  level?: number;
  inventory?: Inventory;
  profile?: BrandProfile;
  locale?: string;
}

function readBody(req: IncomingMessage, limit = 1_000_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > limit) reject(new Error('body too large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function handleDesign(req: IncomingMessage, res: ServerResponse) {
  const body = JSON.parse(await readBody(req)) as DesignBody;
  const agent: AgentId = body.agent === 'codex' ? 'codex' : 'claude';
  const request = String(body.request ?? '').slice(0, 500).trim();
  const profile = body.profile ?? BRAND_PROFILES[0];
  const inventory = body.inventory ?? DEFAULT_INVENTORY;
  const level = (Math.min(6, Math.max(1, Math.round(Number(body.level) || 3)))) as Level;

  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-cache' });
  const send = (e: unknown) => res.write(`${JSON.stringify(e)}\n`);
  if (!request) {
    send({ type: 'error', text: 'empty request' });
    return res.end();
  }

  let feedback: Feedback[] = [];
  let best: { reply: string; design: Design; errors: number } | null = null;
  // Once a design passes the physics checks, the agent LOOKS at a rendered picture of it and
  // judges, like a child would, whether it really is what was asked for (up to MAX_REVIEWS).
  let reviews = 0;
  let images: { name: string; data: Buffer }[] = [];
  let underReview: string | null = null;
  const runId = `${Date.now()}`;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    send({ type: 'status', text: attempt === 1 ? 'thinking' : images.length ? 'reviewing' : 'fixing' });
    let reply: string;
    let design: Design;
    try {
      const prompt = buildPrompt({ request, currentDesign: body.currentDesign, level, inventory, profile, locale: body.locale ?? 'zh-HK', feedback });
      const text = await askAgent(agent, prompt, images);
      images = [];
      const parsed = extractJson(text) as { reply?: string; design?: Design };
      if (!parsed.design || !Array.isArray(parsed.design.modules)) throw new Error('reply has no design.modules');
      design = parsed.design;
      reply = String(parsed.reply ?? '');
    } catch (err) {
      console.error(`[${agent}] attempt ${attempt} failed:`, (err as Error).message);
      if (attempt === MAX_ATTEMPTS && !best) send({ type: 'error', text: (err as Error).message.slice(0, 200) });
      feedback = feedback.map((f) => ({ ...f, image: false }));
      feedback.push({ design: null, problems: [`Your answer could not be used: ${(err as Error).message}. Reply with only the JSON object.`] });
      continue;
    }

    const plan = planDesign(design, profile, inventory);
    const errors = plan.issues.filter((i) => i.level === 'error');
    const label = (id?: string) => design.modules.find((m) => m?.id === id)?.label ?? id ?? '';
    const problems = errors.map((i) => `${i.code}${i.moduleId ? ` (module "${i.moduleId}")` : ''}${i.params ? ` ${JSON.stringify(i.params)}` : ''}: ${zhHK.issueText(i, label)}`);
    // Difficulty is a soft goal: off by more than one level, ask again (unless stock is the limit).
    const stockLimited = errors.some((i) => i.code === 'notEnough');
    // Judged by tile count with one level of room upward, so a look-alike redesign that needs a
    // few more tiles is not bounced back by the difficulty check.
    const maxTiles = levelInfo(Math.min(level + 1, MAX_LEVEL) as Level).maxTiles;
    const minTiles = level >= 3 ? levelInfo((level - 2) as Level).maxTiles : 0;
    const n = plan.tiles.length;
    if ((n > maxTiles || n < minTiles) && !stockLimited && !body.currentDesign) {
      problems.push(`levelMismatch: the build has ${n} tiles but the target level ${level} allows about ${minTiles + 1}-${maxTiles}. ${levelGuide(level)}`);
    }
    console.log(`[${agent}] attempt ${attempt}: ${plan.tiles.length} tiles, level ${plan.level}/${level}, ${problems.length} problems`);
    // Ties go to the later answer, so a reviewed design replaces the one it improved.
    if (!best || problems.length <= best.errors) best = { reply, design, errors: problems.length };
    if (problems.length) {
      // The picture is only attached to review calls: earlier review notes become text-only.
      feedback = feedback.map((f) => ({ ...f, image: false }));
      feedback.push({ design, problems });
      continue;
    }
    // The agent looked and kept its design: it is happy with how it looks.
    const json = JSON.stringify(design.modules);
    if (json === underReview || reviews >= MAX_REVIEWS || attempt === MAX_ATTEMPTS) break;
    reviews++;
    underReview = json;
    const png = renderBuildPNG(plan.tiles);
    saveRun(`${runId}-review${reviews}.png`, png);
    images = [{ name: 'views.png', data: png }];
    // Start the review fresh: only this design and its pictures matter now.
    feedback = [{ design, problems: [], views: textViews(plan.tiles, profile.unit.mm), image: true }];
  }

  // Send the best attempt even if some issues remain: the app shows them to the parent.
  if (best) send({ type: 'result', reply: best.reply, design: best.design });
  res.end();
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/api/agents') {
      return json(res, 200, { claude: agentAvailable('claude'), codex: agentAvailable('codex') });
    }
    if (req.method === 'POST' && req.url === '/api/design') return await handleDesign(req, res);
    if (req.method === 'POST' && req.url === '/api/count') {
      const body = JSON.parse(await readBody(req, 12_000_000)) as { agent?: AgentId; image?: string };
      try {
        return json(res, 200, await countTiles(body.agent === 'codex' ? 'codex' : 'claude', String(body.image ?? '')));
      } catch (err) {
        console.error('[count]', (err as Error).message);
        return json(res, 500, { error: (err as Error).message.slice(0, 200) });
      }
    }
    json(res, 404, { error: 'not found' });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: (err as Error).message });
    else res.end();
  }
});

// Local only: the agent CLIs run with this user's credentials.
server.listen(PORT, '127.0.0.1', () => console.log(`magtile agent server on http://127.0.0.1:${PORT}`));
