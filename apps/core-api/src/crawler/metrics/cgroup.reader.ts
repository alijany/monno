import { promises as fs } from 'fs';

/**
 * Minimal cgroup v2 reader for the *current* container (the API).
 *
 * Reads the three files that matter for capacity work:
 *  - memory.current  → instantaneous container memory (bytes)
 *  - memory.max      → limit, or "max" when unlimited
 *  - cpu.stat        → cumulative CPU time (usage_usec)
 *
 * Everything is best-effort: on a host/cgroup-v1/permission mismatch the reads
 * fail quietly and return undefined, so metrics degrade gracefully instead of
 * throwing inside a hot sampling loop. (In a dev container the limits are
 * often unset — memory.max == "max" — so we report *usage*, not a limit ratio.)
 */

const MEM_CURRENT = '/sys/fs/cgroup/memory.current';
const MEM_MAX = '/sys/fs/cgroup/memory.max';
const CPU_STAT = '/sys/fs/cgroup/cpu.stat';

async function readNumber(path: string): Promise<number | undefined> {
  try {
    const raw = (await fs.readFile(path, 'utf8')).trim();
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  } catch {
    return undefined;
  }
}

export interface CgroupSample {
  memCurrentBytes?: number;
  /** null = unlimited ("max"); number = byte limit; undefined = unreadable. */
  memMaxBytes?: number | null;
  cpuUsageUsec?: number;
}

export async function readSelfCgroup(): Promise<CgroupSample> {
  const [memCurrentBytes, memMaxRaw, cpuStat] = await Promise.all([
    readNumber(MEM_CURRENT),
    fs.readFile(MEM_MAX, 'utf8').then(
      (s) => s.trim(),
      () => undefined,
    ),
    fs.readFile(CPU_STAT, 'utf8').then(
      (s) => s,
      () => undefined,
    ),
  ]);

  let memMaxBytes: number | null | undefined;
  if (memMaxRaw === undefined) memMaxBytes = undefined;
  else if (memMaxRaw === 'max') memMaxBytes = null;
  else {
    const n = Number(memMaxRaw);
    memMaxBytes = Number.isFinite(n) ? n : undefined;
  }

  let cpuUsageUsec: number | undefined;
  if (cpuStat) {
    const match = cpuStat.match(/usage_usec\s+(\d+)/);
    if (match) cpuUsageUsec = Number(match[1]);
  }

  return { memCurrentBytes, memMaxBytes, cpuUsageUsec };
}
