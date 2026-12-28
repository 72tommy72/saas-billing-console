import { ConsoleLogger, LogLevel } from '@nestjs/common';

const LEVELS: LogLevel[] = [
  'fatal',
  'error',
  'warn',
  'log',
  'debug',
  'verbose',
];

/**
 * Application logger. JSON lines in production (LOG_FORMAT=json) so logs can be shipped
 * to any aggregator; human-readable output in development. Reads process.env directly
 * because it is created before the configuration module is initialised.
 */
export function createAppLogger(): ConsoleLogger {
  const format =
    process.env.LOG_FORMAT ??
    (process.env.NODE_ENV === 'production' ? 'json' : 'pretty');
  const level = (process.env.LOG_LEVEL ?? 'log') as LogLevel;
  const index = Math.max(LEVELS.indexOf(level), LEVELS.indexOf('error'));
  return new ConsoleLogger({
    json: format === 'json',
    colors: format !== 'json',
    logLevels: LEVELS.slice(0, index + 1),
  });
}
