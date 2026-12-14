/* 3 Pilar LP — progressive enhancement. Every page works without this file. */
(function () {
  'use strict';

  var csrfMeta = document.querySelector('meta[name="csrf-token"]');
  var csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function api(path, options) {
    options = options || {};
    var headers = Object.assign(
      { 'X-CSRF-Token': csrfToken, Accept: 'application/json' },
      options.headers || {},
    );
    return fetch(path, {
      method: options.method || 'GET',
      credentials: 'same-origin',
      headers: headers,
      body: options.body,
    }).then(function (response) {
      return response
        .json()
        .catch(function () {
          return {};
        })
        .then(function (json) {
          if (!response.ok) {
            var message = (json.error && json.error.message) || 'Terjadi kesalahan. Coba lagi.';
            throw new Error(message);
          }
          return json.data;
        });
    });
  }

  function postJson(path, payload) {
    return api(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  /* ------------------------------------------------------------ toasts */
  function dismissToast(toast) {
    if (!toast || toast.classList.contains('is-leaving')) return;
    toast.classList.add('is-leaving');
    setTimeout(function () {
      toast.remove();
    }, 260);
  }

  function showToast(message, type) {
    var region = $('.toast-region');
    if (!region) return;
    var toast = el('div', 'toast toast-' + (type || 'success'));
    toast.setAttribute('role', 'status');
    toast.appendChild(el('p', '', message));
    region.innerHTML = '';
    region.appendChild(toast);
    setTimeout(function () {
      dismissToast(toast);
    }, 3500);
  }

  document.querySelectorAll('[data-toast]').forEach(function (toast) {
    var isError =
      toast.classList.contains('toast-danger') || toast.classList.contains('toast-warning');
    setTimeout(
      function () {
        dismissToast(toast);
      },
      isError ? 7000 : 4000,
    );
  });

  document.addEventListener('click', function (event) {
    var close = event.target.closest('[data-dismiss-toast]');
    if (close) dismissToast(close.closest('.toast'));
  });

  /* ------------------------------------------------------------ comment box */
  function autogrow(area) {
    area.style.height = 'auto';
    area.style.height = Math.min(area.scrollHeight + 2, 160) + 'px';
  }
  document.addEventListener('input', function (event) {
    if (event.target.matches('textarea[data-autogrow]')) autogrow(event.target);
  });
  // Cmd/Ctrl + Enter sends; plain Enter adds a new line.
  document.addEventListener('keydown', function (event) {
    var area = event.target;
    if (!area.matches || !area.matches('textarea[data-autogrow]')) return;
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && area.value.trim()) {
      event.preventDefault();
      area.form.requestSubmit();
    }
  });

  /* ------------------------------------------------------------ show / hide password */
  document.addEventListener('click', function (event) {
    var toggle = event.target.closest('[data-password-toggle]');
    if (!toggle) return;
    var input = document.getElementById(toggle.dataset.passwordToggle);
    if (!input) return;
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Sembunyikan' : 'Tampilkan';
    toggle.setAttribute('aria-pressed', show ? 'true' : 'false');
    toggle.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
  });

  /* ------------------------------------------------------------ confirm dialogs */
  var confirmDialog = $('#confirm-dialog');
  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form.matches('[data-confirm]') || form.dataset.confirmed === '1') return;
    if (!confirmDialog || typeof confirmDialog.showModal !== 'function') {
      if (!window.confirm(form.dataset.confirm)) event.preventDefault();
      return;
    }
    event.preventDefault();
    $('#confirm-message', confirmDialog).textContent = form.dataset.confirm;
    confirmDialog.returnValue = '';
    confirmDialog.showModal();
    confirmDialog.addEventListener(
      'close',
      function () {
        if (confirmDialog.returnValue === 'confirm') {
          form.dataset.confirmed = '1';
          form.requestSubmit ? form.requestSubmit() : form.submit();
        }
      },
      { once: true },
    );
  });

  // Prevent double submits on regular forms.
  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (event.defaultPrevented || form.matches('[data-assistant-form]')) return;
    setTimeout(function () {
      form.querySelectorAll('button[type="submit"]').forEach(function (button) {
        button.disabled = true;
      });
    }, 0);
  });

  /* ------------------------------------------------------------ countdown (100 Hours Game) */
  document.querySelectorAll('[data-countdown]').forEach(function (box) {
    var deadline = Date.parse(box.getAttribute('data-deadline'));
    var start = Date.parse(box.getAttribute('data-start'));
    if (isNaN(deadline) || isNaN(start)) return;
    var units = {};
    box.querySelectorAll('[data-unit]').forEach(function (el) {
      units[el.getAttribute('data-unit')] = el;
    });
    var label = $('[data-countdown-label]', box);
    var elapsed = $('[data-countdown-elapsed]', box);
    var pad = function (n) {
      return (n < 10 ? '0' : '') + n;
    };
    var timer;
    function tick() {
      var now = Date.now();
      var left = Math.max(0, Math.ceil((deadline - now) / 1000));
      units.hours.textContent = Math.floor(left / 3600);
      units.minutes.textContent = pad(Math.floor((left % 3600) / 60));
      units.seconds.textContent = pad(left % 60);
      var run = Math.max(
        0,
        Math.min(Math.floor((now - start) / 60000), (deadline - start) / 60000),
      );
      if (elapsed) elapsed.textContent = Math.floor(run / 60) + ' jam ' + (run % 60) + ' menit';
      if (left === 0) {
        box.classList.add('is-over');
        if (label) label.textContent = '⏰ Waktu habis';
        clearInterval(timer);
      }
    }
    tick();
    timer = setInterval(tick, 1000);
  });

  /* ------------------------------------------------------------ tabs (100 Hours Game) */
  // Saving redirects to #isi-<kind>: reopen that tab, and keep the hash in step on switch.
  var gameTabs = document.querySelectorAll('.game-tab-radio');
  if (gameTabs.length) {
    var fromHash = /^#isi-(\w+)$/.exec(location.hash);
    var wanted = fromHash && document.getElementById('tab-' + fromHash[1]);
    if (wanted) wanted.checked = true;
    gameTabs.forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) history.replaceState(null, '', '#isi-' + radio.value);
      });
    });
  }

  /* ------------------------------------------------------------ copy text (100 Hours Game) */
  document.querySelectorAll('[data-copy]').forEach(function (button) {
    button.addEventListener('click', function () {
      var source = document.querySelector(button.getAttribute('data-copy'));
      if (!source) return;
      var text = source.textContent;
      var label = button.textContent;
      function done(ok) {
        button.textContent = ok ? 'Tersalin ✓' : 'Gagal menyalin, salin manual';
        setTimeout(function () {
          button.textContent = label;
        }, 2000);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(
          function () {
            done(true);
          },
          function () {
            done(false);
          },
        );
      } else {
        var range = document.createRange();
        range.selectNodeContents(source);
        var selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        done(document.execCommand('copy'));
      }
    });
  });

  /* ------------------------------------------------------------ report print */
  document.querySelectorAll('[data-print]').forEach(function (button) {
    button.addEventListener('click', function () {
      document.querySelectorAll('details').forEach(function (d) {
        d.open = true;
      });
      window.print();
    });
  });
  // Open the participant linked from the summary (#peserta-ID).
  if (location.hash.indexOf('#peserta-') === 0) {
    var target = document.getElementById(location.hash.slice(1));
    if (target && target.tagName !== 'DETAILS') target = $('details', target);
    if (target) target.open = true;
  }

  /* ------------------------------------------------------------ comment chat windows */
  function openChat(chat) {
    if (!chat) return;
    if (typeof chat.showModal === 'function') chat.showModal();
    else chat.setAttribute('open', '');
    var scroller = $('[data-chat-scroll]', chat);
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    var area = $('textarea', chat);
    // Don't pop the keyboard over the conversation on phones.
    if (area && window.matchMedia('(hover: hover)').matches) area.focus();
  }
  function closeChat(chat) {
    if (typeof chat.close === 'function') chat.close();
    else chat.removeAttribute('open');
    if (location.hash.indexOf('#chat-') === 0) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }
  document.addEventListener('click', function (event) {
    var opener = event.target.closest('[data-chat-open]');
    if (opener) {
      openChat(document.getElementById(opener.dataset.chatOpen));
      return;
    }
    var closer = event.target.closest('[data-chat-close]');
    if (closer) {
      closeChat(closer.closest('dialog'));
      return;
    }
    if (event.target.matches && event.target.matches('dialog.chat-window')) {
      closeChat(event.target); // backdrop tap
    }
  });
  // Re-open the conversation after sending or deleting (#chat-ID).
  if (location.hash.indexOf('#chat-') === 0) {
    openChat(document.getElementById(location.hash.slice(1)));
  }

  /* ------------------------------------------------------------ PPG form */
  var ppgForm = $('[data-ppg-form]');
  if (ppgForm) {
    var numeric = $('[data-numeric-fields]', ppgForm);
    var hint = $('[data-ppg-hint]', ppgForm);
    var updatePpgForm = function () {
      var checked = $('[data-metric-type]:checked', ppgForm);
      var type = checked ? checked.value : 'decrease';
      numeric.hidden = type === 'percent';
      numeric
        .querySelectorAll('input[name="start_value"], input[name="target_value"]')
        .forEach(function (input) {
          input.required = type !== 'percent';
        });
      var start = ppgForm.elements.start_value.value || (type === 'increase' ? '0' : '78');
      var target = ppgForm.elements.target_value.value || (type === 'increase' ? '18' : '68');
      var unit = ppgForm.elements.unit.value || (type === 'increase' ? 'bab' : 'kg');
      if (type === 'percent') {
        hint.textContent = 'Kamu mengisi persentase langsung setiap minggu, mis. 40% → 65% → 100%.';
      } else if (type === 'increase') {
        hint.textContent =
          'Dari ' +
          start +
          ' ke ' +
          target +
          ' ' +
          unit +
          '. Mencapai ' +
          target +
          ' ' +
          unit +
          ' = 100%.';
      } else {
        hint.textContent =
          'Dari ' +
          start +
          ' turun ke ' +
          target +
          ' ' +
          unit +
          '. Mencapai ' +
          target +
          ' ' +
          unit +
          ' = 100%.';
      }
    };
    ppgForm.addEventListener('input', updatePpgForm);
    ppgForm.addEventListener('change', updatePpgForm);
    updatePpgForm();
  }

  /* ------------------------------------------------------------ LP -> SG list */
  // The SG list is rebuilt for the chosen LP (hiding <option>s doesn't work on iOS).
  document.querySelectorAll('[data-group-fields]').forEach(function (wrapper) {
    var lpSelect = $('[data-lp-select]', wrapper);
    var sgSelect = $('[data-sg-select]', wrapper);
    var groupsByLp = {};
    try {
      groupsByLp = JSON.parse(wrapper.dataset.groups || '{}');
    } catch (error) {
      return;
    }
    lpSelect.addEventListener('change', function () {
      var groups = groupsByLp[lpSelect.value] || [];
      sgSelect.textContent = '';
      var placeholder = el('option', '', groups.length ? 'Pilih SG' : 'Belum ada SG di LP ini');
      placeholder.value = '';
      placeholder.disabled = true;
      placeholder.selected = true;
      sgSelect.appendChild(placeholder);
      groups.forEach(function (group) {
        var option = el('option', '', group.name);
        option.value = String(group.id);
        sgSelect.appendChild(option);
      });
      sgSelect.disabled = groups.length === 0;
      if (groups.length) sgSelect.focus();
    });
  });

  /* ------------------------------------------------------------ assistant sheet */
  var sheet = $('#assistant');
  if (!sheet) return;

  var aiEnabled = sheet.dataset.ai === '1';
  var form = $('[data-assistant-form]', sheet);
  var input = $('[data-assistant-input]', sheet);
  var submitButton = $('[data-assistant-submit]', sheet);
  var resultBox = $('[data-assistant-result]', sheet);
  var chipsBox = $('[data-assistant-chips]', sheet);
  var micButton = $('[data-mic]', sheet);
  var micStatus = $('[data-mic-status]', sheet);
  var chipsLoaded = false;

  function openSheet() {
    if (typeof sheet.showModal === 'function') sheet.showModal();
    else sheet.setAttribute('open', '');
    resetResult();
    setTimeout(function () {
      input.focus();
    }, 50);
    loadChips();
  }

  function closeSheet() {
    stopListening();
    if (typeof sheet.close === 'function') sheet.close();
    else sheet.removeAttribute('open');
  }

  document.querySelectorAll('[data-open-assistant]').forEach(function (button) {
    button.addEventListener('click', openSheet);
  });
  $('[data-close-assistant]', sheet).addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (event) {
    if (event.target === sheet) closeSheet(); // backdrop tap
  });

  function loadChips() {
    if (chipsLoaded) return;
    chipsLoaded = true;
    api('/api/v1/overview')
      .then(function (data) {
        var ideas = [];
        (data.ppgs || []).forEach(function (ppg) {
          if (ppg.metric_type === 'percent') {
            ideas.push(
              ppg.title + ' sudah ' + Math.min(100, Math.round(ppg.current_value) + 10) + '%',
            );
          } else ideas.push(ppg.title + ' sekarang ');
        });
        if (data.book) {
          ideas.push(
            'Buku sudah saya baca ' +
              Math.min(data.book.total_pages, data.book.pages_read + 10) +
              ' halaman',
          );
        }
        ideas.push('Community service minggu ini 2 jam');
        if ((data.enrollments || []).length) ideas.push('Enrollment sudah konfirmasi office OK');
        chipsBox.innerHTML = '';
        ideas.slice(0, 6).forEach(function (idea) {
          var chip = el('button', 'chip', idea.trim());
          chip.type = 'button';
          chip.addEventListener('click', function () {
            input.value = idea;
            input.focus();
            input.setSelectionRange(idea.length, idea.length);
          });
          chipsBox.appendChild(chip);
        });
      })
      .catch(function () {
        chipsLoaded = false;
      });
  }

  function resetResult() {
    resultBox.hidden = true;
    resultBox.innerHTML = '';
    form.hidden = false;
    submitButton.disabled = false;
  }

  function busy(button, label) {
    button.disabled = true;
    button.dataset.label = button.innerHTML;
    button.textContent = label;
  }

  function unbusy(button) {
    button.disabled = false;
    if (button.dataset.label) button.innerHTML = button.dataset.label;
  }

  var TONES = { PPG: 'ppg', Enrollment: 'enroll', CS: 'cs', LS: 'ls' };

  var basicChoices = {};

  function renderBasicOptions(preview, card) {
    var box = el('div', 'preview-basic');
    box.appendChild(el('p', 'basic-title', '🎉 Lengkap! Ikut Basic yang mana?'));
    var options = el('div', 'basic-options');
    preview.basicOptions.forEach(function (option) {
      var button = el('button', 'basic-option', option.name);
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', function () {
        var selected = basicChoices[preview.index] === option.id;
        options.querySelectorAll('.basic-option').forEach(function (b) {
          b.classList.remove('is-selected');
          b.setAttribute('aria-pressed', 'false');
        });
        if (selected) {
          delete basicChoices[preview.index];
        } else {
          basicChoices[preview.index] = option.id;
          button.classList.add('is-selected');
          button.setAttribute('aria-pressed', 'true');
        }
      });
      options.appendChild(button);
    });
    box.appendChild(options);
    box.appendChild(
      el('p', 'muted small', 'Boleh dilewati, Basic bisa dipilih nanti di halaman Enroll.'),
    );
    card.appendChild(box);
  }

  function renderPreview(preview) {
    var card = el('div', 'preview tone-' + (TONES[preview.pillar] || 'ppg'));
    var top = el('div', 'preview-top');
    var left = el('div');
    left.appendChild(el('div', 'preview-pillar', preview.pillar));
    left.appendChild(el('div', 'preview-title', preview.title));
    top.appendChild(left);
    var pct = el('div', 'preview-pct');
    var before = el('span', '', Math.round(preview.before) + '% → ');
    pct.appendChild(before);
    pct.appendChild(document.createTextNode(Math.round(preview.after) + '%'));
    top.appendChild(pct);
    card.appendChild(top);
    card.appendChild(el('div', 'preview-detail', preview.detail));
    if (preview.basicOptions && preview.basicOptions.length) renderBasicOptions(preview, card);
    return card;
  }

  function renderProposal(data) {
    basicChoices = {};
    resultBox.innerHTML = '';
    resultBox.hidden = false;
    if (data.reply) resultBox.appendChild(el('p', 'assistant-reply', data.reply));
    (data.previews || []).forEach(function (preview) {
      resultBox.appendChild(renderPreview(preview));
    });
    (data.problems || []).forEach(function (problem) {
      resultBox.appendChild(el('p', 'problem', '⚠︎ ' + problem));
    });

    var actions = el('div', 'result-actions');
    var back = el('button', 'button button-ghost', data.proposalId ? 'Ubah' : 'Coba lagi');
    back.type = 'button';
    back.addEventListener('click', function () {
      resetResult();
      input.focus();
    });
    actions.appendChild(back);

    if (data.proposalId) {
      form.hidden = true;
      var save = el('button', 'button', 'Simpan update');
      save.type = 'button';
      save.addEventListener('click', function () {
        busy(save, 'Menyimpan…');
        postJson('/api/v1/assistant/apply', { proposalId: data.proposalId, basics: basicChoices })
          .then(function (result) {
            if (result.failed && result.failed.length && !result.applied.length) {
              throw new Error(result.failed[0]);
            }
            closeSheet();
            input.value = '';
            showToast('✓ ' + result.applied.length + ' update tersimpan', 'success');
            setTimeout(function () {
              window.location.reload();
            }, 700);
          })
          .catch(function (error) {
            unbusy(save);
            resultBox.appendChild(el('p', 'problem', '⚠︎ ' + error.message));
          });
      });
      actions.appendChild(save);
    } else {
      actions.style.gridTemplateColumns = '1fr';
    }
    resultBox.appendChild(actions);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (listening) {
      // Still recording: finish it; the transcript is processed right after.
      stopListening();
      return;
    }
    var text = input.value.trim();
    if (text.length < 2) {
      input.focus();
      return;
    }
    busy(submitButton, 'Memproses…');
    postJson('/api/v1/assistant/propose', { text: text })
      .then(function (data) {
        unbusy(submitButton);
        renderProposal(data);
      })
      .catch(function (error) {
        unbusy(submitButton);
        renderProposal({ reply: error.message, previews: [], problems: [] });
      });
  });

  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) form.requestSubmit();
  });

  /* ------------------------------------------------------------ voice input */
  // With an OpenAI key, voice is recorded and transcribed by Whisper on the
  // server: one microphone permission, consistent results on every browser.
  // The browser's own speech recognition is only a fallback without a key.
  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  var canRecord =
    aiEnabled &&
    !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
    !!window.MediaRecorder;
  var listening = false;
  var micBusy = false;
  var stopCurrent = null;

  function setListening(state, status) {
    listening = state;
    micButton.classList.toggle('is-listening', state);
    micButton.setAttribute('aria-label', state ? 'Berhenti' : 'Mulai bicara');
    micStatus.textContent = status || '';
  }

  function setBusy(state) {
    micBusy = state;
    micButton.disabled = state;
    micButton.classList.toggle('is-busy', state);
  }

  function stopListening() {
    if (listening && stopCurrent) stopCurrent();
  }

  function autoSubmit() {
    if (input.value.trim().length >= 2) form.requestSubmit();
  }

  function appendText(text) {
    var base = input.value.trim();
    input.value = ((base ? base + ' ' : '') + text).trim();
  }

  var DENIED_HELP =
    'Izin mikrofon diblokir. Ketuk ikon gembok/“aA” di bilah alamat → Mikrofon → Izinkan, lalu muat ulang.';

  /* ---- shared microphone: asked once, reused while the assistant is open */
  var micStream = null;
  var micRequest = null;
  var audioContext = null;

  function streamIsLive(stream) {
    return (
      stream &&
      stream.getAudioTracks().some(function (track) {
        return track.readyState === 'live';
      })
    );
  }

  function getMic() {
    if (streamIsLive(micStream)) return Promise.resolve(micStream);
    if (micRequest) return micRequest;
    micRequest = navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(function (stream) {
        micStream = stream;
        micRequest = null;
        return stream;
      })
      .catch(function (error) {
        micRequest = null;
        throw error;
      });
    return micRequest;
  }

  function releaseMic() {
    stopListening();
    if (micStream) {
      micStream.getTracks().forEach(function (track) {
        track.stop();
      });
    }
    micStream = null;
    if (audioContext && audioContext.state !== 'closed') audioContext.close();
    audioContext = null;
  }

  // Turn the microphone off when the assistant closes or the page goes away.
  sheet.addEventListener('close', releaseMic);
  window.addEventListener('pagehide', releaseMic);

  function pickMimeType() {
    var types = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < types.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return '';
  }

  /** Calls onSilence once speech has started and then stopped for a moment. */
  /** iOS only runs audio analysis when it is started from the tap itself. */
  function unlockAudio() {
    var Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      if (!audioContext || audioContext.state === 'closed') audioContext = new Context();
      if (audioContext.state !== 'running') audioContext.resume();
    } catch (error) {
      audioContext = null;
    }
  }

  /**
   * Calls onSilence once speech has started and then stopped for a moment.
   * If the analyser never hears anything at all (audio analysis blocked), it
   * stays quiet and recording ends with a tap on the mic or "Proses".
   */
  function watchSilence(stream, onSilence, onNoSpeech) {
    if (!audioContext) return function () {};
    var source = audioContext.createMediaStreamSource(stream);
    var analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    var samples = new Float32Array(analyser.fftSize);
    var started = Date.now();
    var heardAt = 0;
    var spoke = false;
    var alive = false;
    var timer = setInterval(function () {
      analyser.getFloatTimeDomainData(samples);
      var sum = 0;
      for (var i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
      var level = Math.sqrt(sum / samples.length);
      var now = Date.now();
      if (level > 0) alive = true;
      if (!alive) return;
      if (level > 0.02) {
        spoke = true;
        heardAt = now;
      } else if (spoke && now - heardAt > 1600) {
        stop();
        onSilence();
      } else if (!spoke && now - started > 8000) {
        stop();
        onNoSpeech();
      }
    }, 100);
    function stop() {
      clearInterval(timer);
      try {
        source.disconnect();
      } catch (error) {
        /* already disconnected */
      }
    }
    return stop;
  }

  function startRecording() {
    unlockAudio();
    var cancelled = false;
    // Tapping again while the permission prompt is still open cancels it.
    stopCurrent = function () {
      cancelled = true;
      stopCurrent = null;
      setListening(false, '');
    };
    setListening(true, 'Menyiapkan mikrofon… izinkan jika diminta');
    getMic()
      .then(function (stream) {
        if (cancelled) return;
        var mimeType = pickMimeType();
        var recorder = mimeType
          ? new MediaRecorder(stream, { mimeType: mimeType })
          : new MediaRecorder(stream);
        var chunks = [];
        var noSpeech = false;
        var stopWatch = function () {};
        var maxTimer = null;

        function finish() {
          if (recorder.state === 'recording') recorder.stop();
        }
        stopCurrent = finish;

        recorder.ondataavailable = function (event) {
          if (event.data && event.data.size) chunks.push(event.data);
        };
        recorder.onstop = function () {
          stopWatch();
          clearTimeout(maxTimer);
          stopCurrent = null;
          var type = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
          var blob = new Blob(chunks, { type: type });
          if (noSpeech || blob.size < 1500) {
            setListening(
              false,
              noSpeech
                ? 'Tidak ada suara terdeteksi. Ketuk mikrofon lalu bicara.'
                : 'Rekaman terlalu pendek. Coba lagi.',
            );
            return;
          }
          setListening(false, 'Mengubah suara ke teks…');
          setBusy(true);
          api('/api/v1/assistant/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': type },
            body: blob,
          })
            .then(function (data) {
              micStatus.textContent = '';
              if (!data.text) {
                micStatus.textContent = 'Suara tidak terdengar jelas. Coba lagi.';
                return;
              }
              appendText(data.text);
              autoSubmit();
            })
            .catch(function (error) {
              micStatus.textContent = error.message || 'Gagal mengubah suara ke teks.';
            })
            .then(function () {
              setBusy(false);
            });
        };

        // Safari's MP4 recorder is most reliable without timeslices.
        if (/mp4/.test(recorder.mimeType || mimeType)) recorder.start();
        else recorder.start(250);
        setListening(true, 'Mendengarkan… bicara, lalu diam sebentar atau ketuk Proses');
        stopWatch = watchSilence(stream, finish, function () {
          noSpeech = true;
          finish();
        });
        maxTimer = setTimeout(finish, 60000);
      })
      .catch(function (error) {
        if (cancelled) return;
        stopCurrent = null;
        var denied = error && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
        var missing = error && error.name === 'NotFoundError';
        setListening(
          false,
          denied
            ? DENIED_HELP
            : missing
              ? 'Mikrofon tidak ditemukan.'
              : 'Mikrofon tidak bisa dipakai. Coba lagi.',
        );
      });
  }

  function startRecognition() {
    var finalText = '';
    var failed = false;
    var base = input.value.trim();
    var recognition = new Recognition();
    recognition.lang = 'id-ID';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    stopCurrent = function () {
      recognition.stop();
    };
    recognition.onresult = function (event) {
      var interim = '';
      finalText = '';
      // Rebuild from all results: some Android builds resend earlier ones.
      for (var i = 0; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalText += event.results[i][0].transcript + ' ';
        else interim += event.results[i][0].transcript;
      }
      input.value = ((base ? base + ' ' : '') + (finalText + interim)).trim();
    };
    recognition.onerror = function (event) {
      if (event.error === 'aborted') return;
      failed = true;
      var message =
        event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? DENIED_HELP
          : event.error === 'no-speech'
            ? 'Tidak ada suara terdeteksi. Ketuk mikrofon lalu bicara.'
            : event.error === 'network'
              ? 'Koneksi ke layanan suara terputus. Coba lagi.'
              : 'Voice input gagal (' + event.error + '). Coba lagi.';
      setListening(false, message);
    };
    recognition.onend = function () {
      stopCurrent = null;
      if (!failed) setListening(false, '');
      if (!failed && finalText.trim()) autoSubmit();
    };
    try {
      recognition.start();
      setListening(true, 'Mendengarkan… bicara sekarang');
    } catch (error) {
      setListening(false, 'Voice input tidak bisa dimulai. Coba lagi.');
    }
  }

  if (!window.isSecureContext) {
    // Browsers only allow the microphone on HTTPS (or localhost).
    micButton.hidden = false;
    micButton.classList.add('is-disabled');
    micButton.addEventListener('click', function () {
      var httpsUrl = 'https://' + location.hostname + ':3443' + location.pathname;
      micStatus.textContent = '';
      micStatus.appendChild(
        document.createTextNode('Mikrofon hanya bisa dipakai lewat HTTPS. Buka '),
      );
      var link = el('a', '', httpsUrl);
      link.href = httpsUrl;
      micStatus.appendChild(link);
    });
  } else if (canRecord || Recognition) {
    micButton.hidden = false;
    micButton.addEventListener('click', function () {
      if (micBusy) return;
      if (listening) return stopListening();
      if (canRecord) startRecording();
      else startRecognition();
    });
    // Tell people up front when the permission is already blocked.
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'microphone' })
        .then(function (status) {
          function show() {
            if (status.state === 'denied') micStatus.textContent = DENIED_HELP;
            else if (micStatus.textContent === DENIED_HELP) micStatus.textContent = '';
          }
          show();
          status.onchange = show;
        })
        .catch(function () {
          /* not supported (e.g. older Safari) */
        });
    }
  }
})();
