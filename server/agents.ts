import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type AgentId = 'claude' | 'codex';

const TIMEOUT_MS = 240_000;
const isWin = process.platform === 'win32';

export function agentAvailable(id: AgentId): boolean {
  const r = spawnSync(isWin ? 'where' : 'which', [id], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim().length > 0;
}

function run(cmd: string, args: string[], stdin: string, cwd: string, shell: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, shell, windowsHide: true, env: process.env });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('agent timed out'));
    }, TIMEOUT_MS);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`${cmd} exited ${code}: ${(err || out).slice(0, 400)}`));
    });
    child.stdin.end(stdin, 'utf8');
  });
}

/**
 * Ask a locally installed agent CLI for one answer. The prompt goes in on stdin, the agent
 * runs with no tools in an empty temp folder, so it can only think and reply.
 */
/**
 * `images` are written into the agent's empty folder (e.g. views.png) so it can look at them:
 * Claude gets only the Read tool, Codex gets them attached with -i.
 */
export async function askAgent(id: AgentId, prompt: string, images: { name: string; data: Buffer }[] = []): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'magtile-'));
  try {
    for (const img of images) writeFileSync(join(dir, img.name), img.data);
    if (id === 'claude') {
      const model = process.env.MAGTILE_CLAUDE_MODEL || 'sonnet';
      const tools = images.length ? ['--tools', 'Read', '--allowedTools', 'Read'] : ['--tools', ''];
      const out = await run(
        'claude',
        ['-p', '--output-format', 'json', ...tools, '--strict-mcp-config', '--no-session-persistence', '--model', model],
        prompt,
        dir,
        false,
      );
      const parsed = JSON.parse(out) as { result?: string; is_error?: boolean };
      if (parsed.is_error || typeof parsed.result !== 'string') throw new Error(`claude error: ${out.slice(0, 300)}`);
      return parsed.result;
    }
    const outFile = join(dir, 'last.txt');
    const args = ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--output-last-message', isWin ? `"${outFile}"` : outFile, '-'];
    if (process.env.MAGTILE_CODEX_MODEL) args.splice(1, 0, '--model', process.env.MAGTILE_CODEX_MODEL);
    for (const img of images) args.splice(1, 0, '-i', img.name);
    await run('codex', args, prompt, dir, isWin);
    return readFileSync(outFile, 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
