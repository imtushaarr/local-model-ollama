import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  app.enableShutdownHooks();

  const config = app.get(ConfigService);
  // Bound to localhost only: the management API has no authentication yet.
  await app.listen(
    config.get<string>('PORT') ?? 4000,
    config.get<string>('HOST') ?? '127.0.0.1',
  );
}
await bootstrap();
