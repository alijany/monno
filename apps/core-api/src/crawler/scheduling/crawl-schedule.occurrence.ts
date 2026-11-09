import { CronTime } from 'cron';

/**
 * Look-back windows for {@link latestOccurrence}, smallest first. A dense cron
 * finds its newest occurrence in the first window; a sparse one only reaches a
 * wider window when the narrower held none, so the walk stays short either
 * way (at most one step per second of the first window).
 */
const WINDOWS_MS = [3_600_000, 86_400_000, 32 * 86_400_000, 400 * 86_400_000];
const MAX_STEPS = 4_000;

/**
 * The newest instant at or before `now` that the cron, read in `timezone`,
 * was due — the schedule occurrence a tick or a restart is about. The cron
 * library only steps forward, so this walks forward from the start of a
 * window and keeps the last step that is not in the future.
 */
export function latestOccurrence(
  cron: string,
  timezone: string,
  now: Date,
): Date | undefined {
  const time = new CronTime(cron, timezone);
  const end = now.getTime();
  for (const windowMs of WINDOWS_MS) {
    let latest: Date | undefined;
    // `getNextDateFrom` is strictly after its start, so start just before
    // the window to include an occurrence exactly on its edge.
    let cursor = time.getNextDateFrom(new Date(end - windowMs - 1), timezone);
    for (let step = 0; step < MAX_STEPS && cursor.toMillis() <= end; step++) {
      latest = cursor.toJSDate();
      cursor = time.getNextDateFrom(cursor, timezone);
    }
    if (latest) return latest;
  }
  return undefined;
}

/**
 * The `n`th instant strictly after `anchor` that the cron, read in
 * `timezone`, is due — real due instants, so irregular crons and DST
 * transitions count exactly as the scheduler will fire them.
 */
export function occurrenceAfter(
  cron: string,
  timezone: string,
  anchor: Date,
  n: number,
): Date {
  const time = new CronTime(cron, timezone);
  let cursor = time.getNextDateFrom(anchor, timezone);
  for (let i = 1; i < n; i++) cursor = time.getNextDateFrom(cursor, timezone);
  return cursor.toJSDate();
}
