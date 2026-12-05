import { clientAddress } from './client-address.js';
import { SignInDelays } from './sign-in-delays.js';

describe('SignInDelays', () => {
  it('doubles the wait after three failures, up to five seconds', () => {
    const delays = new SignInDelays();
    const waits = Array.from({ length: 9 }, () => delays.record('a', 0));
    expect(waits).toEqual([0, 0, 0, 500, 1000, 2000, 4000, 5000, 5000]);
    expect(delays.record('b', 0)).toBe(0);
  });

  it('starts again after a success or a quiet quarter hour', () => {
    const delays = new SignInDelays();
    for (let i = 0; i < 5; i++) delays.record('a', 0);
    delays.succeeded('a');
    expect(delays.record('a', 0)).toBe(0);
    for (let i = 0; i < 5; i++) delays.record('a', 0);
    expect(delays.record('a', 16 * 60_000)).toBe(0);
  });
});

describe('clientAddress', () => {
  it('counts an IPv6 /64 as one caller', () => {
    expect(clientAddress('2a01:4f8:1:2::10')).toBe('2a01:4f8:1:2::/64');
    expect(clientAddress('2a01:4f8:0001:0002:aaaa:bbbb:cccc:dddd')).toBe(
      '2a01:4f8:1:2::/64',
    );
    expect(clientAddress('::ffff:203.0.113.9')).toBe('203.0.113.9');
    expect(clientAddress('203.0.113.9')).toBe('203.0.113.9');
  });
});
