'use strict';

const http = require('http');
const env = require('./config/env');
const database = require('./config/database');
const { logger } = require('./utils/logger');
const { createApp } = require('./config/app');

const SHUTDOWN_TIMEOUT_MS = 10000;

async function start() {
  const databaseReachable = await database.ping();
  if (!databaseReachable) {
    logger.error('Database is not reachable during startup');
    if (env.isProduction) {
      process.exit(1);
    }
  }

  for (const warning of env.warnings) {
    logger.warn('Configuration warning', { warning });
  }

  const { app, sessionStore } = createApp();
  const server = http.createServer(app);

  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.requestTimeout = 30000;

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(env.app.port, env.app.host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  logger.info('HTTP server listening', {
    url: env.app.url,
    host: env.app.host,
    port: env.app.port,
    environment: env.nodeEnv,
    version: env.version,
    pid: process.pid,
  });

  // Signals PM2 (wait_ready: true) that the app is accepting connections.
  if (typeof process.send === 'function') {
    process.send('ready');
  }

  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Graceful shutdown started', { signal });

    const forceExit = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    try {
      await new Promise((resolve) => server.close(resolve));
      server.closeIdleConnections?.();
      sessionStore.close();
      await database.close();
      clearTimeout(forceExit);
      logger.info('Graceful shutdown complete');
      process.exit(0);
    } catch (error) {
      logger.error('Error during shutdown', { error: error.message });
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', {
      error: reason instanceof Error ? reason.message : String(reason),
      stack: reason instanceof Error ? reason.stack : undefined,
    });
  });

  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', { error: error.message, stack: error.stack });
    shutdown('uncaughtException');
  });

  return server;
}

if (require.main === module) {
  start().catch((error) => {
    logger.error('Failed to start application', { error: error.message, stack: error.stack });
    process.exit(1);
  });
}

module.exports = { start };
