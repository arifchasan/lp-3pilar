'use strict';

const fs = require('fs');
const http = require('http');
const https = require('https');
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

  // Optional HTTPS listener so phones on the LAN get a secure context (microphone).
  let httpsServer = null;
  if (env.https) {
    try {
      httpsServer = https.createServer(
        { key: fs.readFileSync(env.https.keyFile), cert: fs.readFileSync(env.https.certFile) },
        app,
      );
      await new Promise((resolve, reject) => {
        httpsServer.once('error', reject);
        httpsServer.listen(env.https.port, env.app.host, () => {
          httpsServer.off('error', reject);
          resolve();
        });
      });
      logger.info('HTTPS server listening', { port: env.https.port });
    } catch (error) {
      httpsServer = null;
      logger.error('HTTPS server could not start', { error: error.message });
    }
  }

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
      await Promise.all([
        new Promise((resolve) => server.close(resolve)),
        httpsServer ? new Promise((resolve) => httpsServer.close(resolve)) : Promise.resolve(),
      ]);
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
