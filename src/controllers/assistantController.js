'use strict';

const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/apiError');
const assistantService = require('../services/assistant/assistantService');
const openai = require('../services/assistant/openaiClient');
const overviewService = require('../services/overviewService');

const propose = asyncHandler(async (req, res) => {
  const result = await assistantService.propose(req.user.id, req.body?.text);
  res.json({ data: result });
});

const apply = asyncHandler(async (req, res) => {
  const result = await assistantService.apply(req.user.id, req.body?.proposalId, req.body?.basics);
  res.json({ data: result });
});

/** Voice fallback for browsers without the Web Speech API: audio -> text. */
const transcribe = asyncHandler(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length < 1000) {
    throw ApiError.badRequest('Rekaman suara terlalu pendek');
  }
  const text = await openai.transcribe(req.body, req.get('content-type') || 'audio/webm');
  res.json({ data: { text } });
});

const overview = asyncHandler(async (req, res) => {
  res.json({ data: await overviewService.forUser(req.user.id) });
});

module.exports = { propose, apply, transcribe, overview };
