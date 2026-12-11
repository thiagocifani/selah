// Run: node --test scripts/game.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { accessStatus, initialEntitlement, isPremium, startTrial, trialDaysLeft, extendSubscription } from '../src/lib/entitlement.ts';
import { addDays, effectiveStreak, initialProgress, levelForXp, recordRead, xpForLevel } from '../src/lib/game.ts';

const D1 = '2026-03-01';

function readMany(p = initialProgress, day: string, n: number, goal = 5, prefix = 'v') {
  let last;
  for (let i = 0; i < n; i++) {
    last = recordRead(p, `${prefix}${i}`, day, goal);
    p = last.progress;
  }
  return { progress: p, events: last!.events };
}

test('a verse earns XP once per day', () => {
  const a = recordRead(initialProgress, 'x', D1, 5);
  const b = recordRead(a.progress, 'x', D1, 5);
  assert.equal(a.progress.xp, 10);
  assert.equal(b.events.counted, false);
  assert.equal(b.progress.xp, 10);
  const c = recordRead(b.progress, 'x', addDays(D1, 1), 5);
  assert.equal(c.progress.xp, 20);
});

test('reaching the goal pays the bonus exactly once', () => {
  const { progress, events } = readMany(initialProgress, D1, 5);
  assert.equal(events.goalReached, true);
  assert.equal(progress.xp, 5 * 10 + 50);
  assert.equal(progress.goalsMet, 1);
  const more = recordRead(progress, 'extra', D1, 5);
  assert.equal(more.events.goalReached, false);
  assert.equal(more.progress.xp, 110);
});

test('streak grows on consecutive days and resets after a gap without a freeze', () => {
  let p = recordRead(initialProgress, 'a', D1, 5).progress;
  p = recordRead(p, 'a', addDays(D1, 1), 5).progress;
  assert.equal(p.currentStreak, 2);
  p = { ...p, streakFreezes: 0 };
  assert.equal(effectiveStreak(p, addDays(D1, 3)), 0);
  p = recordRead(p, 'a', addDays(D1, 3), 5).progress;
  assert.equal(p.currentStreak, 1);
  assert.equal(p.longestStreak, 2);
});

test('a freeze covers exactly one missed day', () => {
  let p = recordRead(initialProgress, 'a', D1, 5).progress;
  assert.equal(p.streakFreezes, 1);
  assert.equal(effectiveStreak(p, addDays(D1, 2)), 1);
  const r = recordRead(p, 'a', addDays(D1, 2), 5);
  assert.equal(r.events.usedFreeze, true);
  assert.equal(r.progress.currentStreak, 2);
  assert.equal(r.progress.streakFreezes, 0);
  assert.equal(effectiveStreak(p, addDays(D1, 3)), 0);
});

test('a freeze is earned every 7 days, capped at 2', () => {
  let p = initialProgress;
  for (let i = 0; i < 14; i++) p = recordRead(p, 'a', addDays(D1, i), 5).progress;
  assert.equal(p.currentStreak, 14);
  assert.equal(p.streakFreezes, 2);
});

test('streak survives month and DST boundaries', () => {
  let p = recordRead(initialProgress, 'a', '2026-03-28', 5).progress;
  for (const d of ['2026-03-29', '2026-03-30', '2026-03-31', '2026-04-01']) p = recordRead(p, 'a', d, 5).progress;
  assert.equal(p.currentStreak, 5);
});

test('levels', () => {
  assert.equal(levelForXp(0), 1);
  assert.equal(levelForXp(49), 1);
  assert.equal(levelForXp(50), 2);
  assert.equal(levelForXp(xpForLevel(7)), 7);
});

test('trial lasts 7 days, can start only once, then needs a subscription', () => {
  const t0 = Date.parse('2026-03-01T12:00:00Z');
  const day = 86_400_000;
  assert.equal(accessStatus(initialEntitlement, t0), 'none');
  const e = startTrial(initialEntitlement, t0);
  assert.equal(accessStatus(e, t0 + 1), 'trial');
  assert.equal(trialDaysLeft(e, t0 + 1), 7);
  assert.equal(trialDaysLeft(e, t0 + 6.5 * day), 1);
  assert.equal(isPremium(e, t0 + 7 * day - 1), true);
  assert.equal(accessStatus(e, t0 + 7 * day), 'expired');
  assert.deepEqual(startTrial(e, t0 + 8 * day), e);
  const paid = extendSubscription(e, t0 + 8 * day, 30);
  assert.equal(accessStatus(paid, t0 + 9 * day), 'subscribed');
  assert.equal(accessStatus(paid, t0 + 39 * day), 'expired');
});

// ---- Evening reminders ----

test('reminders: one per evening for a week, with the streak at stake', async () => {
  const { planReminders, REMINDER_HOUR, initialProgress } = await import('../src/lib/game.ts');
  const progress = { ...initialProgress, currentStreak: 5, lastReadOn: '2026-12-10', streakFreezes: 0 };
  const plan = planReminders(progress, new Date(2026, 11, 11, 9, 0));
  assert.equal(plan.length, 7);
  assert.deepEqual(plan.map((r) => new Date(r.at).getHours()), Array(7).fill(REMINDER_HOUR));
  assert.equal(new Date(plan[0].at).getDate(), 11);
  // Today the streak can still be kept; from tomorrow on it is already lost.
  assert.deepEqual(plan.map((r) => r.streak), [5, 0, 0, 0, 0, 0, 0]);
});

test('reminders: none today after reading, or once the evening has passed', async () => {
  const { planReminders, initialProgress } = await import('../src/lib/game.ts');
  const read = { ...initialProgress, currentStreak: 5, lastReadOn: '2026-12-11' };
  const afterReading = planReminders(read, new Date(2026, 11, 11, 9, 0));
  assert.equal(new Date(afterReading[0].at).getDate(), 12);
  assert.equal(afterReading[0].streak, 5);
  assert.equal(afterReading.length, 6);

  const late = planReminders({ ...initialProgress }, new Date(2026, 11, 11, 21, 30));
  assert.equal(new Date(late[0].at).getDate(), 12);
  assert.equal(late[0].streak, 0);
});

test('reminders: a freeze keeps the streak at stake for one more day', async () => {
  const { planReminders, initialProgress } = await import('../src/lib/game.ts');
  const progress = { ...initialProgress, currentStreak: 5, lastReadOn: '2026-12-10', streakFreezes: 1 };
  assert.deepEqual(planReminders(progress, new Date(2026, 11, 11, 9, 0)).map((r) => r.streak).slice(0, 3), [5, 5, 0]);
});
