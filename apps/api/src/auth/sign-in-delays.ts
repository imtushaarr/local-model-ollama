import { setTimeout as sleep } from 'node:timers/promises';

const FREE_FAILURES = 3;
const MAX_STEPS = 10;
const FORGET_MS = 15 * 60_000;
const MAX_ENTRIES = 10_000;

/**
 * Makes each wrong password answer more slowly than the one before. Nobody is
 * locked out by this, and a correct password is never delayed.
 */
export class SignInDelays {
  private readonly failures = new Map<string, { count: number; at: number }>();

  constructor(private readonly stepMs = 500) {}

  /** Counts a failure and waits as long as it has earned. */
  async failed(who: string) {
    const wait = this.record(who);
    if (wait) await sleep(wait);
  }

  succeeded(who: string) {
    this.failures.delete(who);
  }

  /** The delay in milliseconds: none at first, then doubling up to 5 s. */
  record(who: string, now = Date.now()) {
    const seen = this.failures.get(who);
    const count = seen && now - seen.at < FORGET_MS ? seen.count + 1 : 1;
    // Re-inserted, so the oldest entry is always first.
    this.failures.delete(who);
    this.failures.set(who, { count, at: now });
    if (this.failures.size > MAX_ENTRIES) {
      this.failures.delete(this.failures.keys().next().value!);
    }
    const steps = Math.min(count - FREE_FAILURES, MAX_STEPS);
    return steps > 0 ? Math.min(this.stepMs * 2 ** (steps - 1), 5_000) : 0;
  }
}
