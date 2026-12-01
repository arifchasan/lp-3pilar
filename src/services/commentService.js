'use strict';

const commentRepository = require('../repositories/commentRepository');
const userRepository = require('../repositories/userRepository');
const format = require('../utils/format');
const ApiError = require('../utils/apiError');

const MAX_LENGTH = 1000;

/** Trims, keeps single line breaks (max one blank line) and collapses other whitespace. */
function cleanBody(value) {
  const text = (typeof value === 'string' ? value : '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) throw ApiError.badRequest('Komentar tidak boleh kosong');
  if (text.length > MAX_LENGTH) {
    throw ApiError.badRequest(`Komentar maksimal ${MAX_LENGTH} karakter`);
  }
  return text;
}

/** Threads for the given participants, shaped for the view (isMine marks the viewer's own). */
async function threadsFor(subjectIds, viewerId) {
  const grouped = await commentRepository.listForSubjects(subjectIds);
  const threads = new Map();
  for (const [subjectId, rows] of grouped) {
    threads.set(
      subjectId,
      rows.map((row) => ({
        id: row.id,
        body: row.body,
        authorName: row.author_name,
        authorInitials: format.initials(row.author_name),
        isMine: row.author_user_id === viewerId,
        isSubject: row.author_user_id === row.subject_user_id,
        createdAt: row.created_at,
      })),
    );
  }
  return threads;
}

/** Participants can talk about anyone in their own LP (including themselves). */
async function add(author, subjectId, rawBody) {
  const subject = subjectId ? await userRepository.findById(subjectId) : null;
  if (!subject || !subject.lp_id || subject.lp_id !== author.lpId) {
    throw ApiError.notFound('Peserta tidak ditemukan');
  }
  const body = cleanBody(rawBody);
  await commentRepository.create({ subjectId: subject.id, authorId: author.id, body });
  return subject;
}

/** Authors can delete their own comments. */
async function remove(author, commentId) {
  const comment = commentId ? await commentRepository.findById(commentId) : null;
  if (!comment || comment.author_user_id !== author.id) {
    throw ApiError.notFound('Komentar tidak ditemukan');
  }
  await commentRepository.remove(comment.id);
  return comment;
}

module.exports = { threadsFor, add, remove, cleanBody, MAX_LENGTH };
