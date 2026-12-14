'use strict';

const ApiError = require('../utils/apiError');
const gameRepository = require('../repositories/gameRepository');
const { requireNumber, requireText } = require('../utils/input');

/**
 * 100 Hours Game: each SG chases six targets until the deadline. Action steps,
 * IPS and enrollment are items every member writes and ticks off; buddy photo,
 * SG photo and jingle are boxes the whole SG shares.
 */
const DEADLINE = new Date('2026-12-17T12:00:00Z'); // Kamis 17 Des 2026, 19.00 WIB
const DEADLINE_LABEL = 'Kamis, 19.00 WIB';
const GAME_HOURS = 100;

const ITEM_KINDS = [
  {
    key: 'action',
    column: 'action_steps',
    label: 'Action Steps',
    short: 'Action step',
    hint: 'Langkah kecil yang akan kamu kerjakan',
    placeholder: 'mis. jalan kaki 30 menit',
  },
  {
    key: 'ips',
    column: 'ips',
    label: 'IPS',
    short: 'IPS',
    hint: 'Interpersonal service: melayani orang lain. Anggota SG bisa melihat list-mu',
    placeholder: 'mis. bantu angkat galon',
  },
  {
    key: 'enroll',
    column: 'enrollments',
    label: 'Enrollment',
    short: 'Enrollment',
    shared: true,
    hint: 'Nama orang yang akan di-approach. List bersama: semua anggota SG bisa isi dan centang',
    placeholder: 'mis. Deny (teman kantor)',
  },
];

const CHECK_KINDS = [
  { key: 'buddy', column: 'buddy_photos', label: 'Foto Buddy', slotLabel: 'Pasangan buddy' },
  { key: 'sg_photo', column: 'sg_photos', label: 'Foto SG', slotLabel: 'Foto SG' },
  { key: 'jingle', column: 'jingles', label: 'Jingle', slotLabel: 'Jingle' },
];

const TARGET_FIELDS = [...ITEM_KINDS, ...CHECK_KINDS].map((k) => ({
  key: k.key,
  column: k.column,
  label: k.label,
}));

const MAX_SLOTS = 20;

function split(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  return { hours: Math.floor(s / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

function clock(now = new Date()) {
  const start = new Date(DEADLINE.getTime() - GAME_HOURS * 3600 * 1000);
  const msLeft = DEADLINE.getTime() - now.getTime();
  return {
    deadline: DEADLINE,
    start,
    deadlineLabel: DEADLINE_LABEL,
    over: msLeft <= 0,
    started: now.getTime() >= start.getTime(),
    elapsed: split(Math.floor((now.getTime() - start.getTime()) / 1000)),
    left: split(Math.ceil(msLeft / 1000)),
  };
}

function metric(done, target) {
  return { done, target, complete: target > 0 && done >= target };
}

/** Progress of every SG in an LP plus the LP total, in the WhatsApp report's order. */
async function board(lpId) {
  const [groups, items, checks] = await Promise.all([
    gameRepository.listGroups(lpId),
    gameRepository.listItemsForLp(lpId),
    gameRepository.listChecksForLp(lpId),
  ]);

  const sgs = groups.map((g) => {
    const mine = items.filter((i) => i.sg_id === g.id);
    const metrics = {};
    for (const kind of ITEM_KINDS) {
      const ofKind = mine.filter((i) => i.kind === kind.key);
      metrics[kind.key] = {
        ...metric(ofKind.filter((i) => i.done_at).length, g[kind.column]),
        planned: ofKind.length,
      };
    }
    for (const kind of CHECK_KINDS) {
      const target = g[kind.column];
      const slots = checks.filter(
        (c) => c.sg_id === g.id && c.kind === kind.key && c.slot <= target,
      );
      metrics[kind.key] = {
        ...metric(slots.length, target),
        slots: Array.from({ length: target }, (_, i) => {
          const hit = slots.find((c) => c.slot === i + 1);
          return {
            slot: i + 1,
            done: Boolean(hit),
            by: hit?.done_by_name || null,
            at: hit?.done_at,
          };
        }),
      };
    }
    return {
      id: g.id,
      name: g.name,
      metrics,
      hasTargets: TARGET_FIELDS.some((f) => g[f.column] > 0),
      updatedAt: g.updated_at,
      updatedBy: g.updated_by_name,
    };
  });

  const active = sgs.filter((s) => s.hasTargets);
  const total = {};
  for (const field of TARGET_FIELDS) {
    total[field.key] = metric(
      active.reduce((sum, s) => sum + s.metrics[field.key].done, 0),
      active.reduce((sum, s) => sum + s.metrics[field.key].target, 0),
    );
  }
  return { sgs, active, total };
}

const weekdayFormatter = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const timeFormatter = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Jakarta',
});

function lpTitle(code) {
  return code === '201' ? 'LP 201FUL' : `LP ${code}`;
}

/** The progress report as plain text, ready to paste into the WhatsApp group. */
function whatsappText(lpCode, data, now = new Date()) {
  const line = (label, m) => `* ${label}: ${m.done}/${m.target}${m.complete ? ' ✅' : ''}`;
  const block = (metrics) => TARGET_FIELDS.map((f) => line(f.label, metrics[f.key])).join('\n');
  const time = timeFormatter.format(now).replace(':', '.');
  const parts = [
    `🔥 100 HOURS GAME – ${lpTitle(lpCode)}🔥`,
    'PROGRESS & CHECKING RESULT',
    `📆 ${weekdayFormatter.format(now)} by ${time}`,
    ...data.active.map((s) => `${s.name.toUpperCase()}\n${block(s.metrics)}`),
    `📊 TOTAL PROGRESS ${lpTitle(lpCode)}\n${block(data.total)}`,
    `⏳ Deadline: ${DEADLINE_LABEL}`,
  ];
  return parts.join('\n\n');
}

const dayFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});

/** "14-12-2026" in WIB. */
function dayLabel(value) {
  return dayFormatter.format(value instanceof Date ? value : new Date(value)).replace(/\//g, '-');
}

function decorateItem(item) {
  return { ...item, done: Boolean(item.done_at), day: dayLabel(item.created_at) };
}

/** Items grouped by the WIB day they were written, newest day first. */
function groupByDay(items, today) {
  const days = new Map();
  for (const item of items) {
    if (!days.has(item.day)) days.set(item.day, []);
    days.get(item.day).push(item);
  }
  return [...days.entries()]
    .map(([day, ofDay]) => ({
      day,
      isToday: day === today,
      items: ofDay,
      done: ofDay.filter((i) => i.done).length,
    }))
    .sort((a, b) =>
      b.day.split('-').reverse().join('').localeCompare(a.day.split('-').reverse().join('')),
    );
}

/**
 * Items on the member's page, by kind and then by day. Action steps and IPS are the
 * member's own; IPS of the other SG members come along read-only as `peers`.
 * Enrollment is one list for the whole SG.
 */
async function itemsFor(user, now = new Date()) {
  const [own, shared] = await Promise.all([
    gameRepository.listItemsForUser(user.id),
    gameRepository.listSharedItemsForSg(user.sgId),
  ]);
  const today = dayLabel(now);
  const mark = (item) => ({ ...decorateItem(item), mine: item.user_id === user.id });
  return ITEM_KINDS.map((kind) => {
    const items = kind.shared
      ? shared.filter((i) => i.kind === kind.key).map(mark)
      : own.filter((i) => i.kind === kind.key).map(decorateItem);
    let peers = [];
    if (kind.key === 'ips') {
      const byMember = new Map();
      for (const item of shared) {
        if (item.kind !== 'ips' || item.user_id === user.id) continue;
        if (!byMember.has(item.user_id)) {
          byMember.set(item.user_id, { name: item.author_name, items: [] });
        }
        byMember.get(item.user_id).items.push(decorateItem(item));
      }
      peers = [...byMember.values()]
        .map((p) => ({ ...p, done: p.items.filter((i) => i.done).length }))
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    return {
      ...kind,
      items,
      days: groupByDay(items, today),
      done: items.filter((i) => i.done).length,
      peers,
    };
  });
}

/** Per-member contribution inside one SG. */
async function membersOf(sgId, lpId) {
  const [members, items] = await Promise.all([
    gameRepository.listMembers(sgId),
    gameRepository.listItemsForLp(lpId),
  ]);
  return members.map((m) => {
    const mine = items.filter((i) => i.user_id === m.id);
    const counts = {};
    for (const kind of ITEM_KINDS) {
      const ofKind = mine.filter((i) => i.kind === kind.key);
      counts[kind.key] = { done: ofKind.filter((i) => i.done_at).length, planned: ofKind.length };
    }
    return { ...m, counts };
  });
}

async function saveTargets(user, input) {
  const targets = {};
  for (const field of TARGET_FIELDS) {
    const max = ITEM_KINDS.some((k) => k.key === field.key) ? 1000 : MAX_SLOTS;
    targets[field.column] = requireNumber(input[field.column], `Target ${field.label}`, {
      min: 0,
      max,
      integer: true,
    });
  }
  await gameRepository.saveTargets(user.sgId, user.id, targets);
  return targets;
}

/** Adds one item per non-empty line, so several can be written at once. */
async function addItem(userId, input) {
  const kind = ITEM_KINDS.find((k) => k.key === input.kind);
  if (!kind) throw ApiError.badRequest('Jenis isian tidak dikenal');
  const lines = String(input.title || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
  if (lines.length === 0) throw ApiError.badRequest(`${kind.short} wajib diisi`);
  const titles = lines.map((line) => requireText(line, kind.short, { min: 2, max: Infinity }));
  for (const title of titles) await gameRepository.createItem(userId, kind.key, title);
  return { kind, titles };
}

/** Own items, plus enrollment written by anyone in the same SG. */
async function findItem(user, id) {
  const item = await gameRepository.findItem(id);
  const allowed =
    item &&
    (item.user_id === user.id ||
      (ITEM_KINDS.find((k) => k.key === item.kind)?.shared && item.sg_id === user.sgId));
  if (!allowed) throw ApiError.notFound('Isian tidak ditemukan');
  return item;
}

async function setItemDone(user, id, done) {
  const item = await findItem(user, id);
  await gameRepository.setItemDone(item.id, Boolean(done));
  return item;
}

async function removeItem(user, id) {
  const item = await findItem(user, id);
  await gameRepository.removeItem(item.id);
  return item;
}

async function setCheck(user, input) {
  const kind = CHECK_KINDS.find((k) => k.key === input.kind);
  if (!kind) throw ApiError.badRequest('Ceklis tidak dikenal');
  const groups = await gameRepository.listGroups(user.lpId);
  const group = groups.find((g) => g.id === user.sgId);
  const target = group ? group[kind.column] : 0;
  const slot = Number.parseInt(String(input.slot || ''), 10);
  if (!Number.isInteger(slot) || slot < 1 || slot > target) {
    throw ApiError.badRequest(`${kind.label} nomor itu tidak ada di target SG`);
  }
  const done = input.done === '1';
  await gameRepository.setCheck(user.sgId, kind.key, slot, user.id, done);
  return { kind, slot, done };
}

module.exports = {
  board,
  clock,
  whatsappText,
  itemsFor,
  membersOf,
  saveTargets,
  addItem,
  setItemDone,
  removeItem,
  setCheck,
  lpTitle,
  dayLabel,
  ITEM_KINDS,
  CHECK_KINDS,
  TARGET_FIELDS,
  DEADLINE,
};
