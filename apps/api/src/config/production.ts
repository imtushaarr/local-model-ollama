/**
 * Settings that must be right before the API serves the public. Checked only
 * when NODE_ENV is "production".
 */
export function productionProblems(env: Record<string, unknown>) {
  const value = (name: string) =>
    typeof env[name] === 'string' ? env[name].trim() : '';
  const problems: string[] = [];

  if (!value('DATABASE_URL')) problems.push('DATABASE_URL is not set');
  if (Buffer.from(value('EXORAI_ENCRYPTION_KEY'), 'base64').length !== 32) {
    problems.push('EXORAI_ENCRYPTION_KEY must be 32 bytes in base64');
  }
  if (value('SESSION_COOKIE_SECURE') !== 'true') {
    problems.push('SESSION_COOKIE_SECURE must be true');
  }
  const origins = value('WEB_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (!origins.length) {
    problems.push(
      'WEB_ORIGINS must name the web app, e.g. https://example.com',
    );
  }
  for (const origin of origins) {
    if (!isHttpsOrigin(origin)) {
      problems.push(
        `WEB_ORIGINS: "${origin}" must be an https:// origin without a path`,
      );
    }
  }
  if (!/^\d+$/.test(value('TRUST_PROXY'))) {
    problems.push(
      'TRUST_PROXY must be the number of reverse proxies in front of the API (0 if none)',
    );
  }
  return problems;
}

/** For `ConfigModule`: refuses to start a production server set up unsafely. */
export function validateEnvironment(env: Record<string, unknown>) {
  if (env.NODE_ENV === 'production') {
    const problems = productionProblems(env);
    if (problems.length) {
      throw new Error(
        `Not starting: fix these production settings.\n- ${problems.join('\n- ')}`,
      );
    }
  }
  return env;
}

function isHttpsOrigin(origin: string) {
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' && url.origin === origin;
  } catch {
    return false;
  }
}
