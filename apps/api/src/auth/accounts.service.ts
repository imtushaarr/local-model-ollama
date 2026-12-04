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
}
