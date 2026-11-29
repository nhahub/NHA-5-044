import { spawn } from 'node:child_process';

/**
 * Launch the catalog/orders API (3001), Paymob payment server (5000),
 * and Vite frontend dev server (5173) together from a single command.
 */
const services = [
  { name: 'api', args: ['--env-file-if-exists=.env.local', 'server/index.js'] },
  { name: 'paymob', args: ['server.js'] },
  { name: 'vite', args: ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0'] },
];

const children = [];
let shuttingDown = false;

/** Terminate all running child services once. */
function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    if (!child.killed && child.exitCode === null) {
      child.kill('SIGTERM');
    }
  }

  process.exitCode = exitCode;
}

for (const service of services) {
  const child = spawn(process.execPath, service.args, {
    stdio: 'inherit',
    env: process.env,
  });

  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    console.error(`[dev] Service "${service.name}" exited (${signal ?? `code ${code}`}). Stopping remaining services.`);
    shutdown(code && code !== 0 ? code : 1);
  });

  children.push(child);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
