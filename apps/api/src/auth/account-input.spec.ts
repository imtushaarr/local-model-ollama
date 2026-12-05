import { givenAccount } from './account-input.js';

describe('account setup without a terminal', () => {
  it('asks in a terminal when no email is given', () => {
    expect(givenAccount([], {})).toBeUndefined();
  });

  it('reads the password from standard input or the environment', () => {
    expect(
      givenAccount(
        ['--email', ' Me@Example.test ', '--password-stdin'],
        {},
        () => 'correct horse\n',
      ),
    ).toEqual({
      email: 'me@example.test',
      password: 'correct horse',
      reset: false,
    });
    expect(
      givenAccount(['--reset'], {
        ACCOUNT_EMAIL: 'me@example.test',
        ACCOUNT_PASSWORD: 'battery staple',
      }),
    ).toMatchObject({ password: 'battery staple', reset: true });
  });

  it('refuses a missing or short password, and one on the command line', () => {
    const email = ['--email', 'me@example.test'];
    expect(() => givenAccount(email, {})).toThrow('--password-stdin');
    expect(() => givenAccount(email, { ACCOUNT_PASSWORD: 'short' })).toThrow(
      'characters',
    );
    expect(() => givenAccount([...email, '--password', 'x'], {})).toThrow();
  });
});
