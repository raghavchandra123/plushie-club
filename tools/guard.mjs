// Runs a command and stops it, with everything it started, if it uses more than 3 GB of memory.
// Usage: node tools/guard.mjs <command> [args...]
import { execFileSync, spawn } from 'node:child_process';

const LIMIT_KB = 3 * 1024 * 1024;
const [command, ...args] = process.argv.slice(2);
const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, GUARDED: '1' } });

function family() {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,rss=']).toString().trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
  const mine = new Set([child.pid]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [pid, ppid] of rows) if (mine.has(ppid) && !mine.has(pid)) { mine.add(pid); grew = true; }
  }
  return rows.filter(([pid]) => mine.has(pid));
}

const watch = setInterval(() => {
  const rows = family();
  const used = rows.reduce((sum, [, , rss]) => sum + rss, 0);
  if (used < LIMIT_KB) return;
  console.error(`guard: stopped at ${Math.round(used / 1024)} MB`);
  for (const [pid] of rows.reverse()) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
}, 500);
child.on('exit', (code) => { clearInterval(watch); process.exit(code ?? 1); });
