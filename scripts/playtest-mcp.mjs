import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const bundlePath = resolve(rootDir, 'dist-mcp/mcp-handlers.mjs');

if (!existsSync(bundlePath)) {
  execFileSync(process.execPath, [resolve(__dirname, 'build-mcp.mjs')], {
    cwd: rootDir,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

const { createPlaytestSession, handleMcpMessage } = await import(
  pathToFileURL(bundlePath).href
);

function parseCliArgs(argv) {
  let visibility = 'player';
  let seed;
  let startingPortId;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--mode=inspector' || (arg === '--mode' && argv[i + 1] === 'inspector')) {
      visibility = 'inspector';
      if (arg === '--mode') i++;
    } else if (arg === '--mode=player' || (arg === '--mode' && argv[i + 1] === 'player')) {
      visibility = 'player';
      if (arg === '--mode') i++;
    } else if (arg.startsWith('--seed=')) {
      const n = Number(arg.slice('--seed='.length));
      if (Number.isFinite(n) && n >= 0) seed = Math.floor(n) >>> 0;
    } else if (arg.startsWith('--port=')) {
      startingPortId = arg.slice('--port='.length).trim() || undefined;
    }
  }
  return { visibility, seed, startingPortId };
}

const opts = parseCliArgs(process.argv.slice(2));
const session = createPlaytestSession({
  visibility: opts.visibility,
  ...(opts.seed !== undefined ? { seed: opts.seed } : {}),
  ...(opts.startingPortId ? { startingPortId: opts.startingPortId } : {}),
});

const rl = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

function writeResponse(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    writeResponse({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' },
    });
    return;
  }

  const response = handleMcpMessage(session, parsed);
  if (response !== null) {
    writeResponse(response);
  }
});
