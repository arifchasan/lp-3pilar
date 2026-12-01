'use strict';

const ApiError = require('../utils/apiError');
const groupRepository = require('../repositories/groupRepository');

/** Validates the LP + SG pair chosen in a form. */
async function resolveChoice(input) {
  const sgId = Number.parseInt(String(input.sg_id || ''), 10);
  const lpId = Number.parseInt(String(input.lp_id || ''), 10);
  if (!Number.isInteger(lpId)) throw ApiError.badRequest('Pilih LP kamu');
  if (!Number.isInteger(sgId)) throw ApiError.badRequest('Pilih Small Group (SG) kamu');
  const group = await groupRepository.findGroup(sgId);
  if (!group || group.lp_id !== lpId) {
    throw ApiError.badRequest('SG tersebut tidak ada di LP yang dipilih');
  }
  return { lpId: group.lp_id, sgId: group.id, group };
}

module.exports = { resolveChoice, listLpsWithGroups: groupRepository.listLpsWithGroups };
