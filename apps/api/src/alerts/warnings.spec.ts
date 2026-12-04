import { warningsFor } from './warnings.js';
import type { WatchedKey } from './warnings.js';

const now = new Date('2026-06-15T12:00:00Z');
const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000);

const key = (changes: Partial<WatchedKey> = {}): WatchedKey => ({
  seriesId: 's',
  name: 'Production',
  customer: { name: 'Acme' },
  revokedAt: null,
  expiresAt: null,
  creditLimitUsd: null,
  spentUsd: '0',
  ...changes,
});

const warn = (changes: Partial<WatchedKey>) =>
  warningsFor([key(changes)], [], [], now).map((w) => [w.kind, w.severity]);

describe('warningsFor', () => {
  it('watches credit from 80% used', () => {
    expect(warn({ creditLimitUsd: '10', spentUsd: '7.99' })).toEqual([]);
    expect(warn({ creditLimitUsd: '10', spentUsd: '8' })).toEqual([
      ['credit', 'warning'],
    ]);
    expect(warn({ creditLimitUsd: '10', spentUsd: '10' })).toEqual([
      ['credit', 'critical'],
    ]);
  });

  it('watches expiry a week either side', () => {
    expect(warn({ expiresAt: inDays(8) })).toEqual([]);
    expect(warn({ expiresAt: inDays(6) })).toEqual([['expiry', 'warning']]);
    expect(warn({ expiresAt: inDays(-1) })).toEqual([['expiry', 'critical']]);
    expect(warn({ expiresAt: inDays(-8) })).toEqual([]);
  });

  it('says nothing about revoked keys', () => {
    expect(
      warn({ revokedAt: now, creditLimitUsd: '1', spentUsd: '1' }),
    ).toEqual([]);
  });

  it('needs both enough failures and a large enough share', () => {
    const failing = (failed: number, requests: number) =>
      warningsFor(
        [key()],
        [{ seriesId: 's', failed, requests, lastError: null }],
        [],
        now,
      ).map((w) => w.severity);
    expect(failing(2, 2)).toEqual([]);
    expect(failing(3, 100)).toEqual([]);
    expect(failing(3, 10)).toEqual(['warning']);
    expect(failing(5, 10)).toEqual(['critical']);
  });

  it('reports budgets that are near or over, the serious first', () => {
    const budget = (id: string, spentUsd: string, enabled = true) => ({
      id,
      name: id,
      period: 'monthly' as const,
      thresholdUsd: '100',
      spentUsd,
      enabled,
    });
    const found = warningsFor(
      [],
      [],
      [
        budget('near', '80'),
        budget('over', '101'),
        budget('fine', '1'),
        budget('off', '500', false),
      ],
      now,
    );
    expect(found.map((w) => w.name)).toEqual(['over', 'near']);
  });
});
