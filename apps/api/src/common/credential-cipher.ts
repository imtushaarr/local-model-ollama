import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const ALGORITHM = 'aes-256-gcm';

/**
 * Encrypts secrets that must be read back, such as provider API keys. The
 * context names the row a secret belongs to: ciphertext copied elsewhere will
 * not decrypt.
 */
@Injectable()
export class CredentialCipher {
  private readonly key: Buffer;

  constructor(config: ConfigService) {
    this.key = Buffer.from(
      config.get<string>('EXORAI_ENCRYPTION_KEY') ?? '',
      'base64',
    );
    if (this.key.length !== 32) {
      throw new Error(
        'EXORAI_ENCRYPTION_KEY must be 32 bytes in base64. See .env.example.',
      );
    }
  }

  encrypt(secret: string, context: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    cipher.setAAD(Buffer.from(context));
    const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return ['v1', iv, cipher.getAuthTag(), data]
      .map((part) =>
        typeof part === 'string' ? part : part.toString('base64'),
      )
      .join('.');
  }

  decrypt(stored: string, context: string) {
    const [version, ...parts] = stored.split('.');
    if (version !== 'v1' || parts.length !== 3) {
      throw new Error('Unknown credential format');
    }
    const [iv, tag, data] = parts.map((part) => Buffer.from(part, 'base64'));
    const decipher = createDecipheriv(ALGORITHM, this.key, iv, {
      authTagLength: 16,
    });
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      'utf8',
    );
  }
}
