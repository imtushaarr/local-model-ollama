import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Ip,
  Post,
  StandardSchemaValidationPipe,
  UnauthorizedException,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import {
  CurrentSession,
  CurrentUser,
  Public,
  SessionService,
  SignInService,
} from '@nestjs/authentication';
import type { SessionRecord } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AccountsService } from './accounts.service.js';
import { changePassword, signIn } from './auth.schemas.js';
import { clientAddress } from './client-address.js';
import type { ChangePassword, SignIn } from './auth.schemas.js';
import { SignInDelays } from './sign-in-delays.js';
import type { SignedInUser } from './signed-in-user.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly sessions: SignInService,
    private readonly allSessions: SessionService,
    private readonly delays: SignInDelays,
  ) {}

  @Public()
  @Post('sign-in')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @UsePipes(new StandardSchemaValidationPipe())
  async signIn(@Body({ schema: signIn }) body: SignIn, @Ip() ip: string) {
    const who = `${clientAddress(ip)}|${body.email}`;
    const user = await this.accounts.verify(body.email, body.password);
    if (!user) {
      await this.delays.failed(who);
      throw new UnauthorizedException('Wrong email or password');
    }
    this.delays.succeeded(who);
    await this.sessions.signIn(user.id, { method: 'password' });
    return { email: user.email };
  }

  @Public()
  @Post('sign-out')
  @HttpCode(204)
  async signOut() {
    await this.sessions.signOut();
  }

  /** Logs out every other browser, and gives this one a new session. */
  @Post('password')
  @HttpCode(204)
  @UseGuards(ThrottlerGuard)
  @UsePipes(new StandardSchemaValidationPipe())
  async changePassword(
    @CurrentUser() user: SignedInUser,
    @CurrentSession() session: SessionRecord,
    @Body({ schema: changePassword }) body: ChangePassword,
  ) {
    const changed = await this.accounts.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
    );
    // Not a 401: the session is fine, and the web app would log it out.
    if (!changed) {
      throw new BadRequestException('The current password is wrong');
    }
    await this.allSessions.revokeAll(user.id, { except: session.id });
    await this.sessions.rotateSession();
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@CurrentUser() user: SignedInUser) {
    return { email: user.email };
  }
}
