'use strict';

const session = require('express-session');
const env = require('./env');
const sessionRepository = require('../repositories/sessionRepository');
const { logger } = require('../utils/logger');

const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

class MySQLSessionStore extends session.Store {
  constructor() {
    super();
    this.cleanupTimer = setInterval(() => {
      sessionRepository
        .deleteExpired()
        .then((removed) => {
          if (removed > 0) logger.debug('Expired sessions removed', { removed });
        })
        .catch((error) => logger.error('Session cleanup failed', { error: error.message }));
    }, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref?.();
  }

  get(sid, callback) {
    sessionRepository
      .find(sid)
      .then((row) => {
        if (!row) return callback(null, null);
        try {
          return callback(null, JSON.parse(row.data));
        } catch (error) {
          logger.warn('Corrupt session payload discarded', { error: error.message });
          sessionRepository.remove(sid).catch(() => {});
          return callback(null, null);
        }
      })
      .catch(callback);
  }

  set(sid, sessionData, callback) {
    const expiresAt = this.#expiryFor(sessionData);
    sessionRepository
      .upsert(sid, JSON.stringify(sessionData), expiresAt)
      .then(() => callback(null))
      .catch(callback);
  }

  touch(sid, sessionData, callback) {
    sessionRepository
      .touch(sid, this.#expiryFor(sessionData))
      .then(() => callback(null))
      .catch(callback);
  }

  destroy(sid, callback) {
    sessionRepository
      .remove(sid)
      .then(() => callback(null))
      .catch(callback);
  }

  clear(callback = () => {}) {
    sessionRepository
      .deleteExpired()
      .then(() => callback(null))
      .catch(callback);
  }

  #expiryFor(sessionData) {
    const expires = sessionData?.cookie?.expires;
    const milliseconds = expires ? new Date(expires).getTime() - Date.now() : env.session.ttlMs;
    return new Date(Date.now() + Math.max(milliseconds, 60 * 1000));
  }

  close() {
    clearInterval(this.cleanupTimer);
  }
}

function createSessionMiddleware() {
  const store = new MySQLSessionStore();
  const middleware = session({
    name: env.session.cookieName,
    secret: env.session.secret,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    proxy: env.http.trustProxy !== false,
    cookie: {
      httpOnly: true,
      secure: env.session.secure,
      sameSite: 'lax',
      maxAge: env.session.ttlMs,
      path: '/',
    },
  });

  return { middleware, store };
}

module.exports = { createSessionMiddleware, MySQLSessionStore };
