'use strict';

/**
 * One-shot session flash messages. Always cleared after being read so a
 * refresh never repeats stale feedback.
 */
function flash(req, res, next) {
  if (req.session?.flash) {
    res.locals.flash = req.session.flash;
    delete req.session.flash;
  } else {
    res.locals.flash = null;
  }

  req.setFlash = (type, message) => {
    if (!req.session) return;
    req.session.flash = { type, message };
  };

  next();
}

module.exports = flash;
