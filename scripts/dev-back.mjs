// `pnpm dev:back`: runs the API in watch mode and mirrors its output to
// back.log in the system temp directory (/tmp/back.log on Linux and macOS,
// %TEMP%\back.log on Windows), where agents read OTP codes. Plain Node so it
// also works on Windows, which has no bash, tee or /tmp.
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const logPath = process.platform === 'win32' ? join(tmpdir(), 'back.log') : '/tmp/back.log';
const log = createWriteStream(logPath);
console.log(`[dev:back] output mirrored to ${logPath}`);

const child = spawn('pnpm', ['-F', 'core-api', 'start:dev'], {
  stdio: ['inherit', 'pipe', 'pipe'],
  shell: process.platform === 'win32',
});

for (const [source, target] of [
  [child.stdout, process.stdout],
  [child.stderr, process.stderr],
]) {
  source.on('data', (chunk) => {
    target.write(chunk);
    log.write(chunk);
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}

child.on('exit', (code, signal) => {
  log.end();
  process.exit(code ?? (signal ? 1 : 0));
});
