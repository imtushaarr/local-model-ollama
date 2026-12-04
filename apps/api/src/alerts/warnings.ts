import type { AlertPeriod } from '../database/entities/alert.entity.js';

/** When a limit counts as running out. */
export const NEARLY_SPENT = 0.8;
export const EXPIRY_NOTICE_DAYS = 7;
/** Requests that failed in the last day, before it is worth a warning. */
export const FAILURES = { count: 3, share: 0.2, criticalShare: 0.5 };

const DAY = 24 * 60 * 60 * 1000;

export type Severity = 'critical' | 'warning';

interface About {
  /** Stays the same for as long as the condition lasts. */
  id: string;
  severity: Severity;
  name: string;
}

export type Warning = About &
  (
    | { kind: 'credit'; owner: string; spentUsd: string; limitUsd: string }
    | { kind: 'expiry'; owner: string; expiresAt: Date; expired: boolean }
    | {
        kind: 'failures';
        owner: string;
        failed: number;
        requests: number;
        lastError: string | null;
      }
    | {
        kind: 'budget';
        period: AlertPeriod;
        spentUsd: string;
        limitUsd: string;
      }
  );

export interface WatchedKey {
  seriesId: string;
  name: string;
  customer: { name: string };
  revokedAt: Date | null;
  expiresAt: Date | null;
  creditLimitUsd: string | null;
  spentUsd: string;
}

export interface Failures {
  seriesId: string;
  failed: number;
  requests: number;
  lastError: string | null;
}

export interface BudgetState {
  id: string;
  name: string;
  period: AlertPeriod;
  thresholdUsd: string;
  spentUsd: string;
  enabled: boolean;
}

export const budgetStatus = ({ spentUsd, thresholdUsd }: BudgetState) => {
  const used = Number(spentUsd) / Number(thresholdUsd);
  return used >= 1 ? 'exceeded' : used >= NEARLY_SPENT ? 'near' : 'ok';
};

/** What deserves attention now, the most serious first. */
export function warningsFor(
  keys: WatchedKey[],
  failures: Failures[],
  budgets: BudgetState[],
  now = new Date(),
): Warning[] {
  const found: Warning[] = [];

  // A revoked key is finished with: nothing about it needs doing.
  for (const key of keys.filter((key) => !key.revokedAt)) {
    const about = { name: key.name, owner: key.customer.name };
    const left = key.expiresAt && key.expiresAt.getTime() - now.getTime();
    const expired = left !== null && left <= 0;
    // Long-expired keys stop nagging.
    if (left !== null && Math.abs(left) <= EXPIRY_NOTICE_DAYS * DAY) {
      found.push({
        ...about,
        id: `expiry:${key.seriesId}`,
        kind: 'expiry',
        severity: expired ? 'critical' : 'warning',
        expiresAt: key.expiresAt!,
        expired,
      });
    }
    if (expired || key.creditLimitUsd === null) continue;
    const spent = Number(key.spentUsd);
    const limit = Number(key.creditLimitUsd);
    if (spent >= limit * NEARLY_SPENT) {
      found.push({
        ...about,
        id: `credit:${key.seriesId}`,
        kind: 'credit',
        severity: spent >= limit ? 'critical' : 'warning',
        spentUsd: key.spentUsd,
        limitUsd: key.creditLimitUsd,
      });
    }
  }

  for (const { seriesId, failed, requests, lastError } of failures) {
    const key = keys.find((k) => k.seriesId === seriesId && !k.revokedAt);
    const share = failed / requests;
    if (!key || failed < FAILURES.count || share < FAILURES.share) continue;
    found.push({
      id: `failures:${seriesId}`,
      kind: 'failures',
      severity: share >= FAILURES.criticalShare ? 'critical' : 'warning',
      name: key.name,
      owner: key.customer.name,
      failed,
      requests,
      lastError,
    });
  }

  for (const budget of budgets.filter((budget) => budget.enabled)) {
    const status = budgetStatus(budget);
    if (status === 'ok') continue;
    found.push({
      id: `budget:${budget.id}`,
      kind: 'budget',
      severity: status === 'exceeded' ? 'critical' : 'warning',
      name: budget.name,
      period: budget.period,
      spentUsd: budget.spentUsd,
      limitUsd: budget.thresholdUsd,
    });
  }

  return found.sort(
    (a, b) =>
      Number(b.severity === 'critical') - Number(a.severity === 'critical'),
  );
}
