'use strict';

/**
 * Progressive enhancement only: the application is fully usable without this
 * file. Adds client-side form validation, submit loading states, confirm
 * dialogs and dismissible flash messages.
 */
(function initApp() {
  var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function fieldLabel(field) {
    var label = field.id ? document.querySelector('label[for="' + field.id + '"]') : null;
    if (!label) return 'This field';
    return label.textContent.replace(/optional/i, '').trim() || 'This field';
  }

  function errorId(field) {
    return (field.id || field.name || 'field') + '-client-error';
  }

  function clearClientError(field) {
    var existing = document.getElementById(errorId(field));
    if (existing) existing.remove();
    if (field.getAttribute('aria-invalid') === 'true' && !field.dataset.serverInvalid) {
      field.removeAttribute('aria-invalid');
    }
  }

  function showClientError(field, message) {
    clearClientError(field);
    var paragraph = document.createElement('p');
    paragraph.className = 'field-error';
    paragraph.id = errorId(field);
    paragraph.setAttribute('role', 'alert');
    paragraph.textContent = message;
    field.insertAdjacentElement('afterend', paragraph);
    field.setAttribute('aria-invalid', 'true');

    var describedBy = field.getAttribute('aria-describedby') || '';
    if (describedBy.indexOf(paragraph.id) === -1) {
      field.setAttribute('aria-describedby', (describedBy + ' ' + paragraph.id).trim());
    }
  }

  function validateField(field) {
    if (field.disabled || field.type === 'hidden' || field.type === 'submit') return null;
    var value = String(field.value || '').trim();
    var label = fieldLabel(field);

    if (field.required && value === '') return label + ' is required';
    if (value === '') return null;

    if (field.dataset.rule === 'email' && !EMAIL_PATTERN.test(value)) {
      return 'Enter a valid email address';
    }
    if (field.dataset.rule === 'name' && value.length < 2) {
      return label + ' must be at least 2 characters';
    }
    if (field.dataset.rule === 'match') {
      var target = document.getElementById(field.dataset.matchTarget || '');
      if (target && value !== target.value) return 'Values do not match';
    }

    var minLength = Number(field.getAttribute('minlength'));
    if (minLength && value.length < minLength) {
      return label + ' must be at least ' + minLength + ' characters';
    }
    var maxLength = Number(field.getAttribute('maxlength'));
    if (maxLength && value.length > maxLength) {
      return label + ' must be at most ' + maxLength + ' characters';
    }

    if (field.type === 'number') {
      var number = Number(value);
      if (!isFinite(number)) return label + ' must be a number';
      var min = field.getAttribute('min');
      var max = field.getAttribute('max');
      if (min !== null && number < Number(min)) return label + ' must be at least ' + min;
      if (max !== null && number > Number(max)) return label + ' must be at most ' + max;
    }

    if (field.type === 'email' && !EMAIL_PATTERN.test(value)) {
      return 'Enter a valid email address';
    }

    return null;
  }

  function setupValidation(form) {
    form.addEventListener('submit', function onSubmit(event) {
      var firstInvalid = null;
      var fields = form.querySelectorAll('input, select, textarea');

      Array.prototype.forEach.call(fields, function (field) {
        var message = validateField(field);
        if (message) {
          showClientError(field, message);
          if (!firstInvalid) firstInvalid = field;
        } else {
          clearClientError(field);
        }
      });

      if (firstInvalid) {
        event.preventDefault();
        firstInvalid.focus();
        if (firstInvalid.scrollIntoView) {
          firstInvalid.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        return;
      }

      var submit = form.querySelector('button[type="submit"]');
      if (submit && !submit.disabled) {
        submit.dataset.originalLabel = submit.textContent;
        submit.disabled = true;
        submit.textContent = submit.dataset.loadingText || 'Please wait…';
        submit.classList.add('is-loading');
      }
    });

    form.addEventListener(
      'input',
      function onInput(event) {
        var field = event.target;
        if (!field.matches('input, select, textarea')) return;
        if (field.dataset.rule === 'match') {
          clearClientError(field);
          return;
        }
        if (document.getElementById(errorId(field))) clearClientError(field);
      },
      true,
    );
  }

  function setupFlashMessages() {
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-dismiss-alert]'),
      function (button) {
        button.addEventListener('click', function () {
          var alert = button.closest('.alert');
          if (alert) alert.remove();
        });
      },
    );

    Array.prototype.forEach.call(document.querySelectorAll('.alert-success'), function (alert) {
      window.setTimeout(function () {
        alert.remove();
      }, 9000);
    });
  }

  function setupConfirmDialogs() {
    var dialog = document.getElementById('confirm-dialog');
    var messageElement = document.getElementById('confirm-message');
    var titleElement = document.getElementById('confirm-title');

    Array.prototype.forEach.call(document.querySelectorAll('form[data-confirm]'), function (form) {
      var confirmed = false;

      form.addEventListener('submit', function onSubmit(event) {
        if (confirmed) return;

        var message = form.dataset.confirm || 'Are you sure?';

        if (!dialog || typeof dialog.showModal !== 'function') {
          if (!window.confirm(message)) {
            event.preventDefault();
          } else {
            confirmed = true;
          }
          return;
        }

        event.preventDefault();
        if (messageElement) messageElement.textContent = message;
        if (titleElement) titleElement.textContent = form.dataset.confirmTitle || 'Please confirm';
        dialog.returnValue = '';
        dialog.showModal();

        function onClose() {
          dialog.removeEventListener('close', onClose);
          if (dialog.returnValue === 'confirm') {
            confirmed = true;
            if (typeof form.requestSubmit === 'function') {
              form.requestSubmit();
            } else {
              form.submit();
            }
          }
        }

        dialog.addEventListener('close', onClose);
      });
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('form[data-validate]'), setupValidation);
  setupFlashMessages();
  setupConfirmDialogs();
})();
