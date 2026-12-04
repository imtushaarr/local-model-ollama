import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity.js';

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly hasher: PasswordHasher,
  ) {}

  /** The account with this email and password, or null. */
  async verify(email: string, password: string) {
    const user = await this.users.findOneBy({ email });
    // Runs for unknown emails too, so timing does not reveal which exist.
    const matches = await this.hasher.verify(password, user?.passwordHash);
    if (!user || !matches) return null;
    if (this.hasher.needsRehash(user.passwordHash)) {
      await this.users.update(
        { id: user.id, passwordHash: user.passwordHash },
        { passwordHash: await this.hasher.hash(password) },
      );
    }
    return user;
  }

  /** False, changing nothing, unless `current` is the account's password. */
  async changePassword(userId: string, current: string, next: string) {
    const user = await this.users.findOneBy({ id: userId });
    if (!user || !(await this.hasher.verify(current, user.passwordHash))) {
      return false;
    }
    await this.users.update(
      { id: userId },
      { passwordHash: await this.hasher.hash(next) },
    );
    return true;
  }
}
