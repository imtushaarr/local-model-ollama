import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  StandardSchemaValidationPipe,
  UnauthorizedException,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { CurrentUser, Public, SignInService } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AccountsService } from './accounts.service.js';
import { signIn } from './auth.schemas.js';
import type { SignIn } from './auth.schemas.js';
import type { SignedInUser } from './signed-in-user.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly sessions: SignInService,
  ) {}

  @Public()
  @Post('sign-in')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @UsePipes(new StandardSchemaValidationPipe())
  async signIn(@Body({ schema: signIn }) body: SignIn) {
    const user = await this.accounts.verify(body.email, body.password);
    if (!user) throw new UnauthorizedException('Wrong email or password');
    await this.sessions.signIn(user.id, { method: 'password' });
    return { email: user.email };
  }

  @Public()
  @Post('sign-out')
  @HttpCode(204)
  async signOut() {
    await this.sessions.signOut();
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@CurrentUser() user: SignedInUser) {
    return { email: user.email };
  }
}
