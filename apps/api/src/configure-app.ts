import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/** Settings the running app and the tests must share. */
export function configureApp(app: NestExpressApplication) {
  app.setGlobalPrefix('api');
  // How many reverse proxies stand in front: that many entries of
  // X-Forwarded-For are believed, so that limits count the real caller.
  app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0));
  app.disable('x-powered-by');
  app.use(securityHeaders);
  // Long conversations and images are far larger than the usual 100 kB.
  app.useBodyParser('json', { limit: '10mb' });
}

/** The API serves data only: nothing here may be framed, run or re-typed. */
function securityHeaders(
  _request: Request,
  response: Response,
  next: NextFunction,
) {
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'",
  );
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  next();
}
