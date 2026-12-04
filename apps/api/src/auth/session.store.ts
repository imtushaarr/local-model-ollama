import { Injectable } from '@nestjs/common';
import { AuthenticationStorage } from '@nestjs/authentication';
import type { SessionRecord, SessionStore } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { Session } from '../database/entities/session.entity.js';

/** Keeps sessions in PostgreSQL, so signing in survives a restart. */
@Injectable()
export class DatabaseSessionStore implements SessionStore {
  constructor(
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }

  async getSession(id: string) {
    const found = await this.sessions.findOneBy({ id });
    return found ? record(found) : undefined;
  }

  async createSession({
    id,
    userId,
    createdAt,
    expiresAt,
    lastActiveAt,
  }: SessionRecord) {
    // Expired sessions are cleared as new ones arrive.
    await this.sessions.delete({ expiresAt: LessThan(new Date()) });
    await this.sessions.insert({
      id,
      userId,
      createdAt,
      expiresAt,
      lastActiveAt,
    });
  }

  async touchSession(id: string, lastActiveAt: Date) {
    // One conditional update: it must never bring a deleted session back.
    await this.sessions.update(
      { id, lastActiveAt: LessThan(lastActiveAt) },
      { lastActiveAt },
    );
  }

  async deleteSession(id: string) {
    const { affected } = await this.sessions.delete({ id });
    return affected === 1;
  }

  async listUserSessions(userId: string) {
    return (await this.sessions.findBy({ userId })).map(record);
  }

  async deleteUserSessions(userId: string) {
    await this.sessions.delete({ userId });
  }
}

const record = ({
  id,
  userId,
  createdAt,
  expiresAt,
  lastActiveAt,
}: Session) => ({
  id,
  userId,
  createdAt,
  expiresAt,
  lastActiveAt,
});
