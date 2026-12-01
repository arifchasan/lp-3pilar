'use strict';

const ApiError = require('../utils/apiError');
const { safeRedirect } = require('../utils/url');

/**
 * Wraps a POST handler for HTML forms: user-facing validation errors become
 * a flash message and a redirect back, so pages never dead-end.
 * The handler returns `{ message, redirect }` on success.
 */
function formAction(handler, fallback = '/') {
  return async function formHandler(req, res, next) {
    const back = safeRedirect(req.body?._back) || fallback;
    try {
      const result = (await handler(req, res)) || {};
      if (res.headersSent) return;
      if (result.message) req.setFlash('success', result.message);
      res.redirect(result.redirect || back);
    } catch (error) {
      if (error instanceof ApiError && error.status < 500 && error.status !== 404) {
        req.setFlash('danger', error.message);
        req.session.formValues = req.body ? { ...req.body, _csrf: undefined } : null;
        res.redirect(back);
        return;
      }
      next(error);
    }
  };
}

/** Reads (and clears) values from a failed form submission. */
function takeFormValues(req) {
  const values = req.session?.formValues || {};
  if (req.session) delete req.session.formValues;
  return values;
}

module.exports = { formAction, takeFormValues };
