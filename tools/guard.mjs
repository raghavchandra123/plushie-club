// Runs a command and stops it, with everything it started, if it uses more than 3 GB of memory.
// It reads the memory macOS charges to each program, compressed and graphics memory included. ps leaves both out.
// Usage: node tools/guard.mjs <command> [args...]
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const LIMIT_MB = 3 * 1024;
const READER = `
import ctypes, time
lib = ctypes.CDLL('/usr/lib/libproc.dylib')
pids, usage, about = (ctypes.c_int * 8192)(), ctypes.create_string_buffer(512), ctypes.create_string_buffer(64)
number = lambda raw, at, size: int.from_bytes(raw[at:at + size], 'little')
while True:
    out = []
    for pid in pids[:lib.proc_listallpids(pids, ctypes.sizeof(pids))]:
        if pid and lib.proc_pid_rusage(pid, 2, usage) == 0 and lib.proc_pidinfo(pid, 13, ctypes.c_uint64(0), about, 64) > 0:
            out.append('%d:%d:%d' % (pid, number(about.raw, 4, 4), number(usage.raw, 72, 8) >> 20))
    print(' '.join(out), flush=True)
    time.sleep(.25)
`;

const [command, ...args] = process.argv.slice(2);
const reader = spawn('/usr/bin/python3', ['-I', '-c', READER], { stdio: ['ignore', 'pipe', 'inherit'] });
let child = null;

function start() {
  child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, GUARDED: '1' } });
  child.on('exit', (code) => { reader.kill(); process.exit(code ?? 1); });
}

function family(rows) {
  const mine = new Set([child.pid]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [pid, parent] of rows) if (mine.has(parent) && !mine.has(pid)) { mine.add(pid); grew = true; }
  }
  return rows.filter(([pid]) => mine.has(pid));
}

function stop(rows, why) {
  console.error(`guard: ${why}`);
  for (const [pid] of rows.reverse()) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
}

let last = [];
createInterface({ input: reader.stdout }).on('line', (line) => {
  if (!child) return start();
  last = family(line.split(' ').map((entry) => entry.split(':').map(Number)));
  const used = last.reduce((sum, [, , mb]) => sum + mb, 0);
  if (used >= LIMIT_MB) stop(last, `stopped at ${used} MB`);
});
reader.on('exit', () => {
  if (child) stop(last.length ? last : [[child.pid]], 'stopped, because memory could no longer be read');
  else process.exit(1);
});
