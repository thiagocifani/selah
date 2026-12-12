// Run: node --test scripts/plans.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type AccountSnapshot, adoptAccount, type Syncable, toSyncPayload } from '../src/lib/account.ts';
import { initialEntitlement } from '../src/lib/entitlement.ts';
import { addDays, initialProgress, planReminders, recordRead, REMINDER_HOUR } from '../src/lib/game.ts';
import { followed, markRead, markReadEverywhere, planStatus, type Plans, startRun, stopRun, unread } from '../src/lib/plans.ts';

const D1 = '2026-03-01';
const JOHN = Array.from({ length: 21 }, (_, i) => `43-${i + 1}`);

function readThrough(run = startRun(1, 0), ids: string[], day = D1) {
  for (const id of ids) run = markRead(run, JOHN, id, day);
  return run;
}

test('a chapter counts once, and only if the plan has it', () => {
  const start = startRun(1, 2);
  const one = markRead(start, JOHN, '43-1', D1);
  assert.deepEqual([one.done, one.day, one.dayCount], [['43-1'], D1, 1]);
  assert.equal(markRead(one, JOHN, '43-1', D1), one);
  assert.equal(markRead(one, JOHN, '1-1', D1), one);
  assert.equal(markRead(stopRun(one), JOHN, '43-2', D1).removed, true);
});

test('the count of the day starts over on a new day', () => {
  const run = readThrough(startRun(1, 2), ['43-1', '43-2']);
  assert.equal(run.dayCount, 2);
  const next = markRead(run, JOHN, '43-3', addDays(D1, 1));
  assert.deepEqual([next.day, next.dayCount, next.done.length], [addDays(D1, 1), 1, 3]);
});

test('with no goal there is nothing due and no end date', () => {
  const status = planStatus(readThrough(startRun(1, 0), ['43-1']), JOHN, D1);
  assert.deepEqual(status, { total: 21, read: 1, left: 20, finished: false, readToday: 1, dueToday: 0, daysLeft: null });
});

test('a goal says what is due today and when the plan ends', () => {
  const fresh = planStatus(startRun(1, 3), JOHN, D1);
  assert.deepEqual([fresh.dueToday, fresh.daysLeft], [3, 6]);

  const partly = planStatus(readThrough(startRun(1, 3), ['43-1']), JOHN, D1);
  assert.deepEqual([partly.readToday, partly.dueToday, partly.daysLeft], [1, 2, 6]);

  const met = planStatus(readThrough(startRun(1, 3), ['43-1', '43-2', '43-3', '43-4']), JOHN, D1);
  assert.deepEqual([met.readToday, met.dueToday, met.daysLeft], [4, 0, 6]);
});

test('a missed day is not a debt: the goal is the same and the end moves', () => {
  const run = readThrough(startRun(1, 3), ['43-1', '43-2', '43-3']);
  const later = planStatus(run, JOHN, addDays(D1, 5));
  assert.deepEqual([later.readToday, later.dueToday, later.daysLeft], [0, 3, 5]);
});

test('the last days: less is due than the goal, and the plan finishes', () => {
  const almost = readThrough(startRun(1, 3), JOHN.slice(0, 20));
  const status = planStatus(almost, JOHN, addDays(D1, 1));
  assert.deepEqual([status.left, status.dueToday, status.daysLeft], [1, 1, 0]);
  const done = planStatus(markRead(almost, JOHN, '43-21', addDays(D1, 1)), JOHN, addDays(D1, 1));
  assert.deepEqual([done.finished, done.dueToday, done.daysLeft], [true, 0, null]);
});

test('chapters read out of order are skipped by what comes next', () => {
  const run = readThrough(startRun(1, 0), ['43-2', '43-1', '43-4']);
  assert.deepEqual(unread(run, JOHN, 3), ['43-3', '43-5', '43-6']);
  assert.deepEqual(unread(readThrough(run, JOHN), JOHN, 3), []);
});

test('one chapter read ticks every plan that has it, and only those', () => {
  const plans: Plans = { john: startRun(2, 1), gospels: startRun(1, 0), psalms: startRun(3, 0), gone: stopRun(startRun(4, 1)) };
  const catalog: Record<string, string[]> = { john: JOHN, gospels: ['42-24', ...JOHN], psalms: ['19-1'], gone: JOHN };
  const next = markReadEverywhere(plans, (id) => catalog[id], '43-1', D1);
  assert.deepEqual([next.john.done, next.gospels.done, next.psalms.done, next.gone.done], [['43-1'], ['43-1'], [], []]);
  assert.equal(next.psalms, plans.psalms);
  assert.equal(markReadEverywhere(next, (id) => catalog[id], '43-1', D1), next);
  assert.deepEqual(followed(next), ['gospels', 'john', 'psalms']);
});

// ---- Reminders ----

const at = (day: string, hour: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hour, 0, 0, 0);
};

test('tonight is skipped once the reader has read, unless the plan still has chapters due', () => {
  const read = recordRead(initialProgress, 'a', D1, 5).progress;
  const noon = at(D1, 12);
  assert.equal(planReminders(read, noon).length, 6);
  assert.equal(planReminders(read, noon, 'met').length, 6);

  const due = planReminders(read, noon, 'due');
  assert.equal(due.length, 7);
  assert.deepEqual(due[0], { at: at(D1, REMINDER_HOUR).getTime(), streak: 0, plan: true });
  assert.deepEqual(due[1], { at: at(addDays(D1, 1), REMINDER_HOUR).getTime(), streak: 1, plan: true });
});

test('with nothing read, tonight warns about the streak and names the plan when there is one', () => {
  const yesterday = recordRead(initialProgress, 'a', addDays(D1, -1), 5).progress;
  assert.deepEqual(planReminders(yesterday, at(D1, 12))[0], { at: at(D1, REMINDER_HOUR).getTime(), streak: 1, plan: false });
  assert.deepEqual(planReminders(yesterday, at(D1, 12), 'due')[0], { at: at(D1, REMINDER_HOUR).getTime(), streak: 1, plan: true });
  assert.equal(planReminders(yesterday, at(D1, 21), 'due').length, 6, 'after the hour, tonight is gone');
});

// ---- The account ----

const phone: Syncable = {
  dailyGoal: 5,
  progress: initialProgress,
  saved: [],
  chapters: [],
  notes: {},
  noteEdits: [],
  plans: { john: { startedAt: 1000, perDay: 2, done: ['43-1'], day: D1, dayCount: 1 }, psalms: stopRun(startRun(500, 1)) },
  displayName: null,
  username: null,
  email: 'ana@example.com',
  emailVerified: true,
  entitlement: initialEntitlement,
};

const account: AccountSnapshot = {
  device: { display_name: null, username: null, email: 'ana@example.com' },
  progress: { xp: 0, verses_read: 0, current_streak: 0, longest_streak: 0, last_read_on: null, daily_goal: 5, streak_freezes: 1, goals_met: 0, days: {} },
  saved: [],
  chapters: [],
  notes: {},
  entitlement: { premium_until: null, trial_started_at: null },
};

test('plans go to the account whole, stopped ones included', () => {
  assert.deepEqual(toSyncPayload(phone).plans, {
    john: { started_at: 1000, per_day: 2, done: ['43-1'], day: D1, day_count: 1 },
    psalms: { started_at: 500, removed: true },
  });
});

test('the account answers with the plans as it merged them', () => {
  const next = adoptAccount(
    phone,
    { ...account, plans: { john: { started_at: 1000, per_day: 2, done: ['43-1', '43-2'], day: D1, day_count: 2 }, psalms: { started_at: 500, removed: true } } },
    initialEntitlement,
  );
  assert.deepEqual(next.plans.john, { startedAt: 1000, perDay: 2, done: ['43-1', '43-2'], day: D1, dayCount: 2 });
  assert.equal(next.plans.psalms.removed, true);
  assert.deepEqual(followed(next.plans), ['john']);
});

test('a server that does not keep plans yet leaves them on the phone', () => {
  assert.deepEqual(adoptAccount(phone, account, initialEntitlement).plans, phone.plans);
});
