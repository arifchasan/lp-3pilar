'use strict';

const ApiError = require('../utils/apiError');
const enrollmentRepository = require('../repositories/enrollmentRepository');
const { enrollmentProgress, enrollmentCounts, ENROLLMENT_STEPS } = require('../utils/progress');
const { requireText } = require('../utils/input');

function decorate(enrollment) {
  const progress = enrollmentProgress(enrollment);
  return {
    ...enrollment,
    progress,
    complete: progress >= 100,
    // Counts towards the score once its Basic's month has arrived.
    counted: enrollmentCounts(enrollment),
    // The Basic choice appears once the office has confirmed the enrollment.
    needsBasic: progress >= 100 && !enrollment.basic_id,
    steps: ENROLLMENT_STEPS.map((step) => ({
      ...step,
      done: Boolean(enrollment[step.column]),
      at: enrollment[step.column],
    })),
  };
}

async function list(userId) {
  return (await enrollmentRepository.listForUser(userId)).map(decorate);
}

async function getForUser(userId, id) {
  const row = await enrollmentRepository.findForUser(id, userId);
  if (!row) throw ApiError.notFound('Enrollment tidak ditemukan');
  return decorate(row);
}

async function create(userId, input) {
  const title = requireText(input.title, 'Nama enrollment', { min: 2, max: 160 });
  const id = await enrollmentRepository.create(userId, title);
  return getForUser(userId, id);
}

async function setStep(userId, id, stepKey, done) {
  const enrollment = await getForUser(userId, id);
  if (!ENROLLMENT_STEPS.some((step) => step.key === stepKey)) {
    throw ApiError.badRequest('Langkah enrollment tidak dikenal');
  }
  await enrollmentRepository.setStep(enrollment.id, stepKey, Boolean(done));
  return { before: enrollment, after: await getForUser(userId, id) };
}

async function basicsFor(lpId) {
  return enrollmentRepository.listBasics(lpId);
}

/** Chooses which Basic (training batch) a fully enrolled person attends. */
async function setBasic(userId, lpId, id, basicId) {
  const enrollment = await getForUser(userId, id);
  if (!enrollment.complete) {
    throw ApiError.badRequest('Basic dipilih setelah enrollment dikonfirmasi office OK');
  }
  const basics = await basicsFor(lpId);
  const basic = basics.find((b) => b.id === Number(basicId));
  if (!basic) throw ApiError.badRequest('Pilih Basic yang tersedia untuk LP kamu');
  await enrollmentRepository.setBasic(enrollment.id, basic.id);
  return { enrollment, basic };
}

async function remove(userId, id) {
  const enrollment = await getForUser(userId, id);
  await enrollmentRepository.remove(enrollment.id);
}

module.exports = {
  list,
  getForUser,
  create,
  setStep,
  setBasic,
  basicsFor,
  remove,
  STEPS: ENROLLMENT_STEPS,
};
