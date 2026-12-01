'use strict';

const ApiError = require('../utils/apiError');
const lsRepository = require('../repositories/lsRepository');
const { bookProgress } = require('../utils/progress');
const { requireNumber, requireText } = require('../utils/input');

function decorate(book) {
  if (!book) return null;
  return {
    ...book,
    progress: bookProgress(book),
    remaining: Math.max(0, book.total_pages - book.pages_read),
    finished: Boolean(book.finished_at),
  };
}

async function active(userId) {
  return decorate(await lsRepository.findActive(userId));
}

async function finished(userId) {
  return (await lsRepository.listFinished(userId)).map(decorate);
}

async function getForUser(userId, id) {
  const book = await lsRepository.findForUser(id, userId);
  if (!book) throw ApiError.notFound('Buku tidak ditemukan');
  return decorate(book);
}

async function create(userId, input) {
  if (await lsRepository.findActive(userId)) {
    throw ApiError.badRequest('Selesaikan buku yang sedang dibaca sebelum menambah buku baru');
  }
  const title = requireText(input.title, 'Judul buku', { min: 2, max: 200 });
  const totalPages = requireNumber(input.total_pages, 'Total halaman', {
    min: 1,
    max: 20000,
    integer: true,
  });
  const id = await lsRepository.create({ userId, title, totalPages });
  return getForUser(userId, id);
}

/**
 * mode "set": total halaman yang sudah dibaca (mis. "sudah sampai halaman 50").
 * mode "add": tambahan halaman sejak update terakhir (mis. "baca 10 halaman lagi").
 */
async function recordPages(userId, id, rawPages, { mode = 'set', source = 'manual' } = {}) {
  const book = await getForUser(userId, id);
  if (book.finished) throw ApiError.badRequest('Buku ini sudah selesai dibaca');
  const pages = requireNumber(rawPages, 'Halaman', { min: 0, max: 20000, integer: true });
  const target = mode === 'add' ? book.pages_read + pages : pages;
  const pagesRead = Math.min(book.total_pages, Math.max(0, target));
  const isFinished = pagesRead >= book.total_pages;
  await lsRepository.setPages(book.id, pagesRead, isFinished);
  await lsRepository.addLog({ bookId: book.id, pagesRead, source });
  return { before: book, after: await getForUser(userId, id) };
}

async function updateDetails(userId, id, input) {
  const book = await getForUser(userId, id);
  const title = requireText(input.title, 'Judul buku', { min: 2, max: 200 });
  const totalPages = requireNumber(input.total_pages, 'Total halaman', {
    min: Math.max(1, book.pages_read),
    max: 20000,
    integer: true,
  });
  await lsRepository.updateDetails(book.id, { title, totalPages });
  // Re-evaluate completion in case total pages changed.
  await lsRepository.setPages(book.id, book.pages_read, book.pages_read >= totalPages);
  return getForUser(userId, id);
}

async function remove(userId, id) {
  const book = await getForUser(userId, id);
  await lsRepository.remove(book.id);
}

async function logs(bookId) {
  return lsRepository.listLogs(bookId);
}

module.exports = { active, finished, getForUser, create, recordPages, updateDetails, remove, logs };
