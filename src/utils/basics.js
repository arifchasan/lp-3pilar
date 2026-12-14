'use strict';

const MONTHS = new Map(
  Object.entries({
    januari: 1,
    january: 1,
    jan: 1,
    februari: 2,
    february: 2,
    feb: 2,
    maret: 3,
    march: 3,
    mar: 3,
    april: 4,
    apr: 4,
    mei: 5,
    may: 5,
    juni: 6,
    june: 6,
    jun: 6,
    juli: 7,
    july: 7,
    jul: 7,
    agustus: 8,
    august: 8,
    agu: 8,
    agt: 8,
    aug: 8,
    september: 9,
    sept: 9,
    sep: 9,
    oktober: 10,
    october: 10,
    okt: 10,
    oct: 10,
    november: 11,
    nov: 11,
    desember: 12,
    december: 12,
    des: 12,
    dec: 12,
  }),
);

/**
 * First day (YYYY-MM-01) of the month a Basic named after a month starts:
 * "Desember" => that December on or after `referenceIso` (the LP's start);
 * "Januari 2027" uses the year given. Null when the name has no month.
 */
function basicStartsOn(name, referenceIso) {
  const words =
    String(name || '')
      .toLowerCase()
      .match(/[a-z]+|\d{4}/g) || [];
  const month = words.map((w) => MONTHS.get(w)).find(Boolean);
  if (!month) return null;
  const ref = /^\d{4}-\d{2}/.test(referenceIso || '') ? referenceIso : new Date().toISOString();
  const refYear = Number(ref.slice(0, 4));
  const refMonth = Number(ref.slice(5, 7));
  const explicitYear = words.find((w) => /^\d{4}$/.test(w));
  const year = explicitYear ? Number(explicitYear) : refYear + (month < refMonth ? 1 : 0);
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

module.exports = { basicStartsOn };
