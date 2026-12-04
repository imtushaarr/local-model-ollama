import type { PasswordHasher } from '@nestjs/authentication';
import type { DataSource } from 'typeorm';
import { DEFAULT_ORGANIZATION_ID } from '../database/default-organization.js';
import { Organization } from '../database/entities/organization.entity.js';
import { Session } from '../database/entities/session.entity.js';
import { User } from '../database/entities/user.entity.js';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 256;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/**
 * Creates an account, or gives an existing one a new password and signs it out
 * everywhere. There is no sign-up page: this is how accounts are made.
 *
 * The first account takes over the default organization, with everything made
 * before accounts existed. Each later one starts with an empty organization.
 */
export async function saveAccount(
  dataSource: DataSource,
  hasher: PasswordHasher,
  email: string,
  password: string,
  firstOrganizationId: string = DEFAULT_ORGANIZATION_ID,
) {
  const address = normalizeEmail(email);
  const passwordHash = await hasher.hash(password);

  return dataSource.transaction(async (manager) => {
    const existing = await manager.findOneBy(User, { email: address });
    if (existing) {
      await manager.update(User, { id: existing.id }, { passwordHash });
      await manager.delete(Session, { userId: existing.id });
      return { created: false, organizationId: existing.organizationId };
    }

    // Locked, so that two first accounts cannot both claim it.
    await manager.findOne(Organization, {
      where: { id: firstOrganizationId },
      lock: { mode: 'pessimistic_write' },
    });
    const claimed = await manager.existsBy(User, {
      organizationId: firstOrganizationId,
    });
    const organizationId = claimed
      ? (
          await manager.save(
            manager.create(Organization, { name: address.slice(0, 120) }),
          )
        ).id
      : firstOrganizationId;
    await manager.insert(User, {
      email: address,
      passwordHash,
      organizationId,
    });
    return { created: true, organizationId };
  });
}
