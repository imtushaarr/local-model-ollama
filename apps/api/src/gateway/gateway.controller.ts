import { once } from 'node:events';
import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Res,
  UseFilters,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import type { Response } from 'express';
import { GatewayFilter } from './gateway.filter.js';
import { GatewayService } from './gateway.service.js';
import type { Reply } from './gateway.service.js';

/**
 * The address applications call, in OpenAI's shape. `@Public()` only exempts it
 * from sign-in: every request must carry an Exorai key.
 */
@Public()
@Controller('v1')
@UseFilters(GatewayFilter)
export class GatewayController {
  constructor(private readonly gateway: GatewayService) {}

  @Get('models')
  models(@Headers('authorization') authorization: string | undefined) {
    return this.gateway.models(authorization);
  }

  @Post('chat/completions')
  async chat(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: unknown,
    @Res() response: Response,
  ) {
    await this.gateway.chat(authorization, body, replyTo(response));
  }
}

function replyTo(response: Response): Reply {
  const gone = new AbortController();
  response.on('close', () => {
    if (!response.writableFinished) gone.abort(new Error('The caller left'));
  });
  return {
    signal: gone.signal,
    json: (body) => {
      if (!response.destroyed) response.status(200).json(body);
    },
    async event(data) {
      if (response.destroyed) return;
      if (!response.headersSent) {
        response.status(200).set({
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          'x-accel-buffering': 'no',
        });
      }
      const text = typeof data === 'string' ? data : JSON.stringify(data);
      // Waits for a slow reader instead of piling up in memory.
      if (!response.write(`data: ${text}\n\n`)) {
        await once(response, 'drain', { signal: gone.signal }).catch(() => {});
      }
    },
    end: () => void response.end(),
  };
}
