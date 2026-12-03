// `pnpm logs:back`: prints the end of the log that `pnpm dev:back` writes.
// -f / --follow keeps printing new output; -n <count> sets how many lines to show.
// Plain Node because Windows has no tail.
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    follow: { type: 'boolean', short: 'f', default: false },
    lines: { type: 'string', short: 'n', default: '100' },
  },
});

const count = Number(values.lines);
if (!Number.isInteger(count) || count < 0) {
  console.error('[logs:back] -n expects a whole number of lines');
  process.exit(1);
}

const logPath = process.platform === 'win32' ? join(tmpdir(), 'back.log') : '/tmp/back.log';
if (!existsSync(logPath)) {
  console.error(`[logs:back] no log at ${logPath}; start the backend with \`pnpm dev:back\``);
  process.exit(1);
}

const content = readFileSync(logPath);
const lines = content.toString().split('\n');
if (lines.at(-1) === '') lines.pop();
if (count > 0 && lines.length > 0) console.log(lines.slice(-count).join('\n'));

if (values.follow) {
  let offset = content.length;
  setInterval(() => {
    if (!existsSync(logPath)) return;
    const { size } = statSync(logPath);
    // A restarted `dev:back` truncates the file, so start over.
    if (size < offset) offset = 0;
    if (size === offset) return;
    const chunk = Buffer.alloc(size - offset);
    const file = openSync(logPath, 'r');
    const read = readSync(file, chunk, 0, chunk.length, offset);
    closeSync(file);
    offset += read;
    process.stdout.write(chunk.subarray(0, read));
  }, 500);
}
