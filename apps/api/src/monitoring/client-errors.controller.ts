import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  StandardSchemaValidationPipe,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { errorReporter, scrub } from './error-reporter.js';

const clientError = z.strictObject({
  source: z.enum(['web', 'browser']),
  message: z.string().min(1).max(500),
  path: z.string().max(200).optional(),
  digest: z.string().max(100).optional(),
});

/**
 * Failures of the web app. Open to anyone, since the login page fails too, so
 * it is limited per address and its reports have an allowance of their own.
 */
@Public()
@Controller('client-errors')
@UseGuards(ThrottlerGuard)
@SkipThrottle({ account: true })
export class ClientErrorsController {
  private readonly logger = new Logger('WebApp');

  @Post()
  @HttpCode(204)
  @UsePipes(new StandardSchemaValidationPipe())
  report(@Body({ schema: clientError }) body: z.infer<typeof clientError>) {
    const where = body.path?.split(/[?#]/)[0];
    const message = [
      body.message,
      where && `at ${where}`,
      body.digest && `(digest ${body.digest})`,
    ]
      .filter(Boolean)
      .join(' ');
    // A warning: `error` would also report it as a failure of the API.
    this.logger.warn(scrub(message, 800).replace(/\s+/g, ' '));
    void errorReporter.report(body.source, message);
  }
}
