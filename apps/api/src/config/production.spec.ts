import { productionProblems, validateEnvironment } from './production.js';

const good = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://u:p@db:5432/exorai',
  EXORAI_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  SESSION_COOKIE_SECURE: 'true',
  WEB_ORIGINS: 'https://exorai.example.com',
  TRUST_PROXY: '1',
};

describe('production settings', () => {
  it('accepts a complete setup', () => {
    expect(productionProblems(good)).toEqual([]);
  });

  it.each([
    ['DATABASE_URL', ''],
    ['EXORAI_ENCRYPTION_KEY', 'too-short'],
    ['SESSION_COOKIE_SECURE', 'false'],
    ['WEB_ORIGINS', ''],
    ['WEB_ORIGINS', 'http://exorai.example.com'],
    ['WEB_ORIGINS', 'https://exorai.example.com/app'],
    ['TRUST_PROXY', 'yes'],
  ])('refuses %s=%j', (name, value) => {
    expect(() => validateEnvironment({ ...good, [name]: value })).toThrow(name);
  });

  it('asks nothing outside production', () => {
    expect(validateEnvironment({})).toEqual({});
  });
});
