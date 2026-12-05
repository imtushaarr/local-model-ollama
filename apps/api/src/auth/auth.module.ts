import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { minutes, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Request } from 'express';
import type { SignedInUser } from './signed-in-user.js';
import { Session } from '../database/entities/session.entity.js';
import { User } from '../database/entities/user.entity.js';
import { AccountsService } from './accounts.service.js';
import { normalizeEmail } from './accounts.js';
import { AuthController } from './auth.controller.js';
import { clientAddress } from './client-address.js';
import { SESSION_COOKIE } from './session-cookie.js';
import { SessionAuth } from './session.auth.js';
import { SignInDelays } from './sign-in-delays.js';
import { DatabaseSessionStore } from './session.store.js';

/** Where the web app is served from, unless WEB_ORIGINS says otherwise. */
const LOCAL_WEB = 'http://localhost:3000,http://127.0.0.1:3000';

/**
 * Signing in with email and password. Importing this protects every route of
 * the app that is not marked `@Public()`.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([User, Session]),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        session: {
          cookieName: SESSION_COOKIE,
          absoluteTtl: '14d',
          idleTtl: '3d',
          // Must be on wherever the app is served over HTTPS.
          cookie: { secure: config.get('SESSION_COOKIE_SECURE') === 'true' },
          trustedOrigins: (config.get<string>('WEB_ORIGINS') ?? LOCAL_WEB)
            .split(',')
            .map((origin) => origin.trim()),
        },
      }),
    }),
    // Slows down password guessing, at sign-in and when changing a password.
    // Every limit includes who is calling: nothing a stranger sends can use up
    // the attempts of the account's owner somewhere else.
    ThrottlerModule.forRoot({
      errorMessage: 'Too many attempts. Try again later.',
      throttlers: [
        {
          name: 'account',
          ttl: minutes(15),
          limit: 10,
          // Signed in, the account itself; else this caller against that email.
          getTracker: (request) => {
            const { body, user, ip } = request as Request & {
              user?: SignedInUser;
              body?: { email?: unknown };
            };
            return (
              user?.id ??
              `${clientAddress(ip)}|${normalizeEmail(String(body?.email))}`
            );
          },
        },
        // One address, whichever emails it names. The default tracker.
        { name: 'address', ttl: minutes(1), limit: 30 },
      ],
    }),
  ],
  controllers: [AuthController],
  providers: [
    AccountsService,
    SessionAuth,
    DatabaseSessionStore,
    { provide: SignInDelays, useFactory: () => new SignInDelays() },
  ],
})
export class AuthModule {}
