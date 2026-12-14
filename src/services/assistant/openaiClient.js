'use strict';

const env = require('../../config/env');
const ApiError = require('../../utils/apiError');
const { logger } = require('../../utils/logger');

function ensureEnabled() {
  if (!env.openai.enabled) {
    throw new ApiError(
      503,
      'Asisten AI belum dikonfigurasi (OPENAI_API_KEY kosong).',
      'AI_NOT_CONFIGURED',
    );
  }
}

async function request(path, init) {
  ensureEnabled();
  let response;
  try {
    response = await fetch(`${env.openai.baseUrl}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${env.openai.apiKey}`, ...(init.headers || {}) },
      signal: AbortSignal.timeout(env.openai.timeoutMs),
    });
  } catch (error) {
    logger.error('OpenAI request failed', { path, error: error.message });
    throw new ApiError(502, 'Layanan AI tidak dapat dihubungi. Coba lagi.', 'AI_UNAVAILABLE');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    logger.error('OpenAI returned an error', {
      path,
      status: response.status,
      error: body?.error?.message,
    });
    throw new ApiError(502, 'Layanan AI sedang bermasalah. Coba lagi.', 'AI_UNAVAILABLE');
  }
  return body;
}

/** Chat completion constrained to a JSON schema (Structured Outputs). */
async function structuredChat({ system, user, schemaName, schema }) {
  const body = await request('/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: env.openai.model,
      temperature: 0,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: schemaName, strict: true, schema },
      },
    }),
  });
  const content = body?.choices?.[0]?.message?.content;
  try {
    return JSON.parse(content);
  } catch {
    throw new ApiError(502, 'Jawaban AI tidak dapat dibaca. Coba lagi.', 'AI_BAD_RESPONSE');
  }
}

async function transcribe(buffer, mimeType = 'audio/webm') {
  const extension = (mimeType.split('/')[1] || 'webm').split(';')[0].replace('x-', '');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), `voice.${extension}`);
  form.append('model', env.openai.transcribeModel);
  form.append('language', 'id');
  // Vocabulary hint so program terms are spelled the way the parser expects.
  form.append(
    'prompt',
    'PPG, enroll, enrollment, konfirmasi office, office OK, Basic, CS, community service, LS, leadership study, halaman, buku, jam, berat badan, kg.',
  );
  const body = await request('/audio/transcriptions', { method: 'POST', body: form });
  return String(body?.text || '').trim();
}

module.exports = { structuredChat, transcribe, ensureEnabled };
