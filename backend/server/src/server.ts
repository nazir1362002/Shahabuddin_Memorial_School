import { createApp } from './app';
import { env } from './config/env';
import { productionProblems } from './config/production-checks';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';

// A live site must not start with a half-finished configuration; say exactly what is wrong.
const problems = productionProblems(env);
if (problems.length > 0) {
  for (const problem of problems) logger.fatal(problem);
  process.exit(1);
}

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'SMSC API listening');
});

/**
 * Neon suspends an idle database and wakes it on the first connection, which can take a few seconds
 * and can fail once. Waking it now (in the background, so the port is already open for the host's
 * health check) means the first visitor does not pay for it.
 */
async function warmUpDatabase(): Promise<void> {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      logger.info({ attempt }, 'Database connection ready');
      return;
    } catch (err) {
      logger.warn({ err, attempt }, 'Database not reachable yet, retrying');
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  logger.error('Database still unreachable after 5 attempts; requests will fail until it is back');
}
void warmUpDatabase();

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    prisma
      .$disconnect()
      .catch((err) => logger.error({ err }, 'Error while disconnecting Prisma'))
      .finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref(); // hard stop if connections hang
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// A rejected promise nobody awaited is a bug, but it should not take the site down.
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});
// After an uncaught exception the process state is unknown: log it and let the host restart us.
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});
