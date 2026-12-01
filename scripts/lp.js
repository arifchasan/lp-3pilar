#!/usr/bin/env node
'use strict';

/**
 * Manage LPs and their Small Groups.
 *   npm run lp -- list
 *   npm run lp -- add 202 "Avengers" "Garuda" "Wolf"
 *   npm run lp -- basic 202 Februari Maret April   (pilihan Basic, sesuai urutan)
 *   npm run lp -- periode 201 2026-09-01 2027-01-31  (mulai & selesai program)
 */

const database = require('../src/config/database');
const groupRepository = require('../src/repositories/groupRepository');
const leaderboardRepository = require('../src/repositories/leaderboardRepository');

async function main() {
  const [command, code, ...groups] = process.argv.slice(2);

  if (command === 'add') {
    if (!code || !/^[A-Za-z0-9-]{1,20}$/.test(code) || groups.length === 0) {
      throw new Error('Usage: npm run lp -- add <kode LP> "<SG 1>" "<SG 2>" ...');
    }
    const existing = await groupRepository.findLpByCode(code);
    const lpId = existing ? existing.id : await groupRepository.createLp(code);
    for (const name of groups) {
      const trimmed = name.trim().slice(0, 80);
      if (trimmed) await groupRepository.createGroup(lpId, trimmed);
    }
  } else if (command === 'basic') {
    const lp = code ? await groupRepository.findLpByCode(code) : null;
    if (!lp || groups.length === 0) {
      throw new Error(
        'Usage: npm run lp -- basic <kode LP yang sudah ada> <Basic 1> <Basic 2> ...',
      );
    }
    for (const [index, name] of groups.entries()) {
      const trimmed = name.trim().slice(0, 80);
      if (trimmed) await groupRepository.createBasic(lp.id, trimmed, index + 1);
    }
  } else if (command === 'periode') {
    const [start, end] = groups;
    const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !Number.isNaN(Date.parse(v));
    if (!code || !isDate(start) || !isDate(end) || start >= end) {
      throw new Error(
        'Usage: npm run lp -- periode <kode LP> <YYYY-MM-DD mulai> <YYYY-MM-DD selesai>',
      );
    }
    if (!(await leaderboardRepository.setPeriod(code, start, end))) {
      throw new Error(`LP ${code} tidak ditemukan`);
    }
  } else if (command !== 'list' && command !== undefined) {
    throw new Error('Unknown command. Use "list", "add", "basic" or "periode".');
  }

  for (const lp of await groupRepository.listLpsWithGroups()) {
    const basics = (await groupRepository.listBasics(lp.id)).map((b) => b.name);
    const period = (await leaderboardRepository.listLps()).find((l) => l.id === lp.id);
    process.stdout.write(
      `LP ${lp.code}: SG ${lp.groups.map((g) => g.name).join(', ') || '-'} | Basic ${basics.join(', ') || '-'} | Periode ${period?.start_date || '?'} s/d ${period?.end_date || '?'}\n`,
    );
  }
}

main()
  .catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  })
  .finally(() => database.close());
