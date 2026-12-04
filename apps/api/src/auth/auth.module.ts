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
import { SESSION_COOKIE } from './session-cookie.js';
import { SessionAuth } from './session.auth.js';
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
    ThrottlerModule.forRoot({
      errorMessage: 'Too many attempts. Try again later.',
      throttlers: [
        {
          name: 'account',
          ttl: minutes(15),
          limit: 10,
          // The account being guessed at: named when signing in, else signed in.
          getTracker: (request) => {
            const { body, user } = request as Request & { user?: SignedInUser };
            return user?.id ?? normalizeEmail(String(body?.email));
          },
        },
        // Each check is deliberately costly, whichever email it names.
        {
          name: 'everyone',
          ttl: minutes(1),
          limit: 30,
          getTracker: () => 'all',
        },
      ],
    }),
  ],
  controllers: [AuthController],
  providers: [AccountsService, SessionAuth, DatabaseSessionStore],
})
export class AuthModule {}
