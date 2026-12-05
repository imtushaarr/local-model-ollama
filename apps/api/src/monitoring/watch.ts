import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** Undefined when healthy, else what is wrong. */
export type Check = () => Promise<string | undefined>;

export function httpCheck(url: string, send: typeof fetch = fetch): Check {
  return async () => {
    try {
      const response = await send(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      const body = await response.text();
      if (response.ok) return undefined;
      // The API's health check says when the database is the trouble.
      return body.includes('"database":"down"')
        ? 'the database is down'
        : `answered HTTP ${response.status}`;
    } catch {
      return 'does not answer';
    }
  };
}

/** Fails when the newest database backup is older than allowed. */
export function backupCheck(directory: string, maxAgeHours: number): Check {
  return async () => {
    const names = await readdir(directory).catch((): string[] => []);
    const times = await Promise.all(
      names
        .filter((name) => name.endsWith('.dump.gpg'))
        .map(async (name) => (await stat(join(directory, name))).mtimeMs),
    );
    if (!times.length) return 'there is none yet';
    const hours = (Date.now() - Math.max(...times)) / 3_600_000;
    return hours > maxAgeHours
      ? `the newest is ${Math.floor(hours)} hours old`
      : undefined;
  };
}

/**
 * Turns single results into news: a failure only once it has lasted, and the
 * recovery from one that was told.
 */
export function tracker(name: string, threshold = 3) {
  let failures = 0;
  return (problem: string | undefined) => {
    if (problem) {
      failures++;
      return failures === threshold ? `${name}: ${problem}` : undefined;
    }
    const told = failures >= threshold;
    failures = 0;
    return told ? `${name}: recovered` : undefined;
  };
}
