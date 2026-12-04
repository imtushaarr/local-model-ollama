import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
} from '@nestjs/authentication';
import type { SessionRecord } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity.js';
import type { SignedInUser } from './signed-in-user.js';

/** Turns a session cookie into the account it belongs to. */
@Injectable()
export class SessionAuth extends SessionCookieProvider<SignedInUser> {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ userId }: SessionRecord) {
    return this.users.findOne({
      select: { id: true, email: true, organizationId: true },
      where: { id: userId },
    });
  }
}
