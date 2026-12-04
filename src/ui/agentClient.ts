import type { BrandProfile, Design, Inventory, Level } from '../core';
import type { AgentId } from '../store';

export interface AgentStatus {
  claude: boolean;
  codex: boolean;
}

export async function fetchAgents(): Promise<AgentStatus> {
  try {
    const r = await fetch('/api/agents');
    if (!r.ok) throw new Error();
    return await r.json();
  } catch {
    return { claude: false, codex: false };
  }
}

export interface DesignRequest {
  agent: AgentId;
  request: string;
  currentDesign?: Design;
  level: Level;
  inventory: Inventory;
  profile: BrandProfile;
  locale: string;
}

export type AgentEvent =
  | { type: 'status'; text: string }
  | { type: 'result'; reply: string; design: Design }
  | { type: 'error'; text: string };

/** Streams NDJSON events from the local agent server. */
export async function requestDesign(req: DesignRequest, onEvent: (e: AgentEvent) => void, signal?: AbortSignal) {
  const r = await fetch('/api/design', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  });
  if (!r.ok || !r.body) {
    onEvent({ type: 'error', text: `HTTP ${r.status}` });
    return;
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) onEvent(JSON.parse(line));
    }
  }
}

/** Shrink a photo so it travels fast: longest side 1400 px, JPEG. */
export async function photoToDataUrl(file: File, max = 1400): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/jpeg', 0.85);
}

/** Ask the local agent to count the tiles in a photo. */
export async function countPhoto(agent: AgentId, image: string, signal?: AbortSignal): Promise<{ counts: Partial<Inventory>; note: string }> {
  const r = await fetch('/api/count', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ agent, image }), signal });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}
