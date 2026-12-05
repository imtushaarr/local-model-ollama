import { existsSync } from 'node:fs';
import { claimSingleInstance } from '../src/common/single-instance.js';

if (existsSync('.env')) process.loadEnvFile('.env');

// Needs a database. Takes and releases an advisory lock; writes nothing.
describe('single instance (e2e)', () => {
  const claim = () =>
    claimSingleInstance(process.env.DATABASE_URL!, () => {}, 1);

  it('lets one holder in at a time', async () => {
    const release = await claim();
    await expect(claim()).rejects.toThrow('already using this database');
    await release();
    await (
      await claim()
    )();
  });
});
