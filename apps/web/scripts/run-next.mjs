import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import dotenv from 'dotenv';

const require = createRequire(import.meta.url);
const appRoot = process.cwd();
const repositoryRoot = path.resolve(appRoot, '../..');

dotenv.config({ path: path.join(repositoryRoot, '.env') });
dotenv.config({ path: path.join(appRoot, '.env') });

const mode = process.argv[2];
if (mode !== 'dev' && mode !== 'start') {
  console.error('Usage: node scripts/run-next.mjs <dev|start>');
  process.exit(2);
}

const host = (process.env.HOST?.trim() || '127.0.0.1').toLowerCase();
const portText = process.env.PORT?.trim() || '3000';
const port = Number(portText);
const allowUnauthenticatedLan = process.env.ALLOW_UNAUTHENTICATED_LAN === 'true';
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '::1']);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid PORT "${portText}". Use an integer between 1 and 65535.`);
  process.exit(2);
}
if (!loopbackHosts.has(host) && !allowUnauthenticatedLan) {
  console.error(
    `Refusing to bind to HOST="${host}" because authentication is not implemented.\n` +
      'Use HOST=127.0.0.1 for local access, or explicitly set ' +
      'ALLOW_UNAUTHENTICATED_LAN=true on a trusted private network.',
  );
  process.exit(1);
}

const nextBin = require.resolve('next/dist/bin/next');
const child = spawn(process.execPath, [nextBin, mode, '--hostname', host, '--port', String(port)], {
  stdio: 'inherit',
  env: process.env,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    child.kill(signal);
  });
}

child.on('error', (error) => {
  console.error(`Could not start Next.js: ${error.message}`);
  process.exit(1);
});
child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
