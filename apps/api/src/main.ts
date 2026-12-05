import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { errorReporter } from './monitoring/error-reporter.js';
import { ReportingLogger } from './monitoring/reporting-logger.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ReportingLogger(),
    // Failures to start are thrown to the handler below, which reports them.
    abortOnError: false,
  });
  configureApp(app);
  app.enableShutdownHooks();

  const config = app.get(ConfigService);
  // Bound to localhost unless HOST says otherwise.
  await app.listen(
    config.get<string>('PORT') ?? 4000,
    config.get<string>('HOST') ?? '127.0.0.1',
  );
}

/** Reports what nothing else caught, then stops, to be started afresh. */
async function crash(error: unknown) {
  const failure = error instanceof Error ? error : new Error(String(error));
  new Logger('Crash').error(failure.message, failure.stack);
  await errorReporter.report(
    'api',
    `Crashed: ${failure.message}`,
    failure.stack,
  );
  process.exit(1);
}

// Unhandled rejections arrive here too.
process.on('uncaughtException', (error) => void crash(error));
await bootstrap().catch(crash);
