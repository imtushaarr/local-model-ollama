import type { NestExpressApplication } from '@nestjs/platform-express';

/** Settings the running app and the tests must share. */
export function configureApp(app: NestExpressApplication) {
  app.setGlobalPrefix('api');
  // Long conversations and images are far larger than the usual 100 kB.
  app.useBodyParser('json', { limit: '10mb' });
}
