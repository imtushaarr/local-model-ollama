import { createHash, randomBytes } from 'node:crypto';

const PREFIX_LENGTH = 12;

/**
 * A key is 256 random bits, so a plain SHA-256 is enough to store it: there is
 * nothing to guess, and a request's key can be looked up by its hash.
 */
export const hashApiKey = (secret: string) =>
  createHash('sha256').update(secret).digest('hex');

export function generateApiKey() {
  const secret = `exo_${randomBytes(32).toString('base64url')}`;
  return {
    secret,
    keyPrefix: secret.slice(0, PREFIX_LENGTH),
    keyHash: hashApiKey(secret),
  };
}
