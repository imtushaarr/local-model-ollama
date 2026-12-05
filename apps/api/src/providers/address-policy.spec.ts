import {
  AddressNotAllowedError,
  assertAllowedAddress,
  isListed,
  isPublicAddress,
  providerFetch,
} from './address-policy.js';

describe('provider addresses', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.5',
    '169.254.169.254',
    '100.100.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::',
    '::1',
    'fe80::1',
    'fd00::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '64:ff9b::a00:1',
    '2002:7f00:1::',
  ])('treats %s as restricted', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each(['8.8.8.8', '172.32.0.1', '2606:4700::1111'])(
    'treats %s as public',
    (address) => {
      expect(isPublicAddress(address)).toBe(true);
    },
  );

  it('trusts only what is listed, with a local Ollama outside production', () => {
    const listed = (address: string, env: NodeJS.ProcessEnv) =>
      isListed(new URL(address), env);
    expect(listed('http://127.0.0.1:11434', {})).toBe(true);
    expect(listed('http://127.0.0.1:5432', {})).toBe(false);
    expect(listed('http://127.0.0.1:11434', { NODE_ENV: 'production' })).toBe(
      false,
    );
    const env = { PROVIDER_ALLOWED_HOSTS: 'ollama:11434, gpu.internal' };
    expect(listed('http://ollama:11434', env)).toBe(true);
    expect(listed('http://ollama:80', env)).toBe(false);
    expect(listed('https://GPU.internal', env)).toBe(true);
    expect(listed('http://127.0.0.1:11434', env)).toBe(false);
  });

  describe('as in production', () => {
    beforeAll(() => vi.stubEnv('PROVIDER_ALLOWED_HOSTS', ''));
    afterAll(() => vi.unstubAllEnvs());

    // The last three are other spellings of 127.0.0.1.
    it.each([
      'http://169.254.169.254',
      'http://[::1]:11434',
      'http://localhost:11434',
      'http://2130706433',
      'http://0x7f.1',
      'http://127.0.0.1.',
    ])('refuses to save or call %s', async (address) => {
      await expect(assertAllowedAddress(address)).rejects.toThrow(
        AddressNotAllowedError,
      );
      await expect(providerFetch(address, {})).rejects.toThrow(
        AddressNotAllowedError,
      );
    });

    it('accepts a public address', async () => {
      await expect(
        assertAllowedAddress('http://8.8.8.8:11434'),
      ).resolves.toBeUndefined();
    });
  });
});
