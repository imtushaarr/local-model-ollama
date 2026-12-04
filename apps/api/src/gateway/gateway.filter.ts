import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { GatewayError } from './gateway.error.js';

/** Answers every failure the way OpenAI clients expect to read it. */
@Catch()
export class GatewayFilter implements ExceptionFilter {
  private readonly logger = new Logger(GatewayFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const failure = this.describe(error);
    if (response.headersSent || response.destroyed) return void response.end();
    if (failure.retryAfterSeconds) {
      response.setHeader('retry-after', failure.retryAfterSeconds);
    }
    response.status(failure.status).json(failure.body());
  }

  private describe(error: unknown) {
    if (error instanceof GatewayError) return error;
    if (error instanceof HttpException) {
      return new GatewayError(
        error.getStatus(),
        'invalid_request_error',
        error.message,
      );
    }
    this.logger.error(error);
    return new GatewayError(500, 'server_error', 'The gateway failed');
  }
}
