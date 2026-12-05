import { ConsoleLogger } from '@nestjs/common';
import { errorReporter, type ErrorReporter } from './error-reporter.js';

/** Logs as usual, and reports whatever is logged as an error. */
export class ReportingLogger extends ConsoleLogger {
  private reporter: ErrorReporter = errorReporter;

  override error(message: unknown, ...rest: unknown[]) {
    super.error(message, ...(rest as [string?]));
    const stack =
      message instanceof Error
        ? message.stack
        : rest.find(
            (part): part is string =>
              typeof part === 'string' && part.includes('\n    at '),
          );
    void this.reporter.report('api', describe(message), stack);
  }
}

function describe(message: unknown) {
  if (message instanceof Error) return `${message.name}: ${message.message}`;
  return typeof message === 'string' ? message : JSON.stringify(message);
}
