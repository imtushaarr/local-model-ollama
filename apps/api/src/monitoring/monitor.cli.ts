// Watches a running Exorai and reports to ERROR_WEBHOOK_URL when the web app,
// the API or the database stops answering, or backups stop being made:
//   node dist/monitoring/monitor.cli.js
import { setTimeout as sleep } from 'node:timers/promises';
import { ErrorReporter } from './error-reporter.js';
import { backupCheck, httpCheck, tracker } from './watch.js';

const env = process.env;
const interval = Number(env.MONITOR_INTERVAL_SECONDS ?? 60) * 1_000;
// Each message is already sent once per change, so repeats are not held back.
const reporter = new ErrorReporter({ repeatAfterMs: 0 });

const watched = [
  {
    news: tracker('API'),
    check: httpCheck(env.MONITOR_API_URL ?? 'http://127.0.0.1:4000/api/health'),
  },
  {
    news: tracker('Web app'),
    check: httpCheck(env.MONITOR_WEB_URL ?? 'http://127.0.0.1:3000/login'),
  },
];
if (env.MONITOR_BACKUP_DIR) {
  watched.push({
    news: tracker('Database backup', 1),
    check: backupCheck(
      env.MONITOR_BACKUP_DIR,
      Number(env.MONITOR_BACKUP_MAX_AGE_HOURS ?? 26),
    ),
  });
}

if (!env.ERROR_WEBHOOK_URL) {
  console.warn('ERROR_WEBHOOK_URL is not set: problems are only logged here.');
}
process.on('SIGTERM', () => process.exit(0));

// Gives everything a chance to start.
await sleep(interval);
for (;;) {
  for (const { news, check } of watched) {
    const message = news(await check());
    if (!message) continue;
    console.log(`${new Date().toISOString()} ${message}`);
    await reporter.report('monitor', message);
  }
  await sleep(interval);
}
