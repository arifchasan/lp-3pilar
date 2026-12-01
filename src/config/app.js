'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const env = require('./env');
const { createSessionMiddleware } = require('./session');
const requestContext = require('../middlewares/requestContext');
const csrfProtection = require('../middlewares/csrf');
const flash = require('../middlewares/flash');
const { loadUser } = require('../middlewares/auth');
const viewLocals = require('../middlewares/locals');
const routes = require('../routes');
const notFound = require('../middlewares/notFound');
const errorHandler = require('../middlewares/errorHandler');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.http.trustProxy);
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '../views'));
  app.set('view cache', env.isProduction);
  app.set('etag', 'strong');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'"],
          'img-src': ["'self'", 'data:'],
          'font-src': ["'self'"],
          'connect-src': ["'self'"],
          'object-src': ["'none'"],
          'base-uri': ["'self'"],
          'form-action': ["'self'"],
          'frame-ancestors': ["'none'"],
          'upgrade-insecure-requests': env.isProduction ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: env.isProduction
        ? { maxAge: 31536000, includeSubDomains: true, preload: false }
        : false,
    }),
  );
  if (env.https) {
    // Phones on the LAN open http://<ip>:3000, where browsers block the microphone.
    // Send them to the HTTPS listener instead (localhost keeps working over HTTP).
    app.use((req, res, next) => {
      const local = ['localhost', '127.0.0.1', '::1'].includes(req.hostname);
      if (req.secure || local || !['GET', 'HEAD'].includes(req.method)) return next();
      if (req.path.startsWith('/health')) return next();
      return res.redirect(302, `https://${req.hostname}:${env.https.port}${req.originalUrl}`);
    });
  }
  app.use((req, res, next) => {
    // Microphone is needed for voice input on our own origin only.
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    next();
  });
  app.use(compression());
  app.use(requestContext);

  app.use(express.urlencoded({ extended: false, limit: '64kb', parameterLimit: 100 }));
  app.use(express.json({ limit: '64kb' }));

  app.use(
    '/static',
    express.static(path.join(__dirname, '../public'), {
      index: false,
      maxAge: env.isProduction ? '30d' : 0,
      etag: true,
      immutable: env.isProduction,
      dotfiles: 'ignore',
    }),
  );

  const { middleware: sessionMiddleware, store: sessionStore } = createSessionMiddleware();
  app.use(sessionMiddleware);
  // Locals must exist before CSRF rejection so error pages can render.
  app.use(viewLocals);
  app.use(csrfProtection);
  app.use(flash);
  app.use(loadUser);

  app.use(routes);
  app.use(notFound);
  app.use(errorHandler);

  app.locals.sessionStore = sessionStore;
  return { app, sessionStore };
}

module.exports = { createApp };
