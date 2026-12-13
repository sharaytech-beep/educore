#!/usr/bin/env node
// Lance une commande en limitant la mémoire de chaque processus Node qu'elle démarre.
// Sans limite, un `next dev` ou un `tsc` qui gonfle peut saturer la RAM et faire planter la machine.
// Usage : node scripts/with-memory-limit.mjs <commande> [arguments...]
// Limite par défaut : 4096 Mo, modifiable avec la variable EDUCORE_NODE_MAX_MB.
import { spawn } from 'node:child_process';

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error('Usage : node scripts/with-memory-limit.mjs <commande> [arguments...]');
  process.exit(1);
}

const maxMb = Number.parseInt(process.env.EDUCORE_NODE_MAX_MB ?? '4096', 10);
const existing = process.env.NODE_OPTIONS ?? '';
const nodeOptions = /--max-old-space-size=/.test(existing)
  ? existing
  : `${existing} --max-old-space-size=${maxMb}`.trim();

const child = spawn(command, args, {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, NODE_OPTIONS: nodeOptions },
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
