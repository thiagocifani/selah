// Run: node --test scripts/account.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type AccountSnapshot, adoptAccount, type Syncable, toSyncPayload } from '../src/lib/account.ts';
import { accessStatus, initialEntitlement, withServerEntitlement } from '../src/lib/entitlement.ts';
import { initialProgress } from '../src/lib/game.ts';
import { entitlementFromStore, type StoreEntitlement } from '../src/lib/store-entitlement.ts';

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const T0 = Date.parse('2026-12-01T10:00:00.000Z');

const phone: Syncable = {
  dailyGoal: 5,
  progress: { ...initialProgress, xp: 40, versesRead: 4, currentStreak: 1, longestStreak: 1, lastReadOn: '2026-12-11', days: { '2026-12-11': 4 }, readToday: ['43-3-16'] },
  saved: ['19-23-1'],
  chapters: ['19-23'],
  notes: { '19-23-1': 'My shepherd.', '43-3-16': 'God gave first.' },
  noteEdits: ['43-3-16', '45-8-28'],
  plans: {},
  displayName: null,
  username: null,
  email: null,
  emailVerified: false,
  entitlement: initialEntitlement,
};

const account: AccountSnapshot = {
  device: { display_name: 'Ana', username: 'ana', email: 'ana@example.com' },
  progress: { xp: 900, verses_read: 80, current_streak: 30, longest_streak: 31, last_read_on: '2026-12-11', daily_goal: 20, streak_freezes: 2, goals_met: 12, days: { '2026-12-10': 20, '2026-12-11': 4 } },
  saved: ['43-3-16', '19-23-1'],
  chapters: ['43-3', '19-23'],
  notes: { '1-1-1': 'Beginning.' },
  entitlement: { trial_started_at: null, premium_until: null },
};

test('the payload carries progress in the server\'s field names', () => {
  const payload = toSyncPayload(phone);
  assert.deepEqual(payload.progress, {
    xp: 40, verses_read: 4, current_streak: 1, longest_streak: 1, last_read_on: '2026-12-11',
    daily_goal: 5, streak_freezes: 1, goals_met: 0, days: { '2026-12-11': 4 },
  });
  assert.deepEqual([payload.saved, payload.chapters, payload.trial_started_at], [['19-23-1'], ['19-23'], null]);
  assert.equal('merge' in payload, false);
  assert.equal(toSyncPayload(phone, true).merge, true);
  assert.equal('last_read_on' in toSyncPayload({ ...phone, progress: initialProgress }).progress, false);
});

test('a new phone takes the account whole', () => {
  const next = adoptAccount(phone, account, initialEntitlement);
  assert.deepEqual(
    [next.progress.xp, next.progress.versesRead, next.progress.currentStreak, next.progress.longestStreak, next.progress.goalsMet, next.progress.streakFreezes],
    [900, 80, 30, 31, 12, 2],
  );
  assert.deepEqual([next.dailyGoal, next.saved, next.chapters], [20, ['43-3-16', '19-23-1'], ['43-3', '19-23']]);
  assert.deepEqual([next.displayName, next.username, next.email, next.emailVerified], ['Ana', 'ana', 'ana@example.com', false]);
  assert.equal(adoptAccount(phone, { ...account, device: { ...account.device, email_verified: true } }, initialEntitlement).emailVerified, true);
  // Same reading day: the verses already rewarded here today stay rewarded.
  assert.deepEqual(next.progress.readToday, ['43-3-16']);
});

test('only the notes changed here are sent, a deleted one as empty text; joining sends them all', () => {
  assert.deepEqual(toSyncPayload(phone).notes, { '43-3-16': 'God gave first.', '45-8-28': '' });
  assert.deepEqual(toSyncPayload({ ...phone, noteEdits: [] }).notes, {});
  assert.deepEqual(toSyncPayload(phone, true).notes, phone.notes);
});

test('the account\'s notes replace the phone\'s, unless the server does not keep notes yet', () => {
  const next = adoptAccount(phone, account, initialEntitlement);
  assert.deepEqual([next.notes, next.noteEdits], [{ '1-1-1': 'Beginning.' }, []]);
  const { notes: _none, ...older } = account;
  const kept = adoptAccount(phone, older, initialEntitlement);
  assert.deepEqual([kept.notes, kept.noteEdits], [phone.notes, phone.noteEdits]);
});

test('verses rewarded today are forgotten when the account last read on another day', () => {
  const next = adoptAccount(phone, { ...account, progress: { ...account.progress, last_read_on: '2026-12-12' } }, initialEntitlement);
  assert.deepEqual(next.progress.readToday, []);
});

test('the trial belongs to the account: a new phone does not get a second one', () => {
  // The account began its trial 10 days ago; this phone started its own today.
  const local = { trialStartedAt: iso(T0 + 10 * DAY), premiumUntil: iso(T0 + 17 * DAY) };
  const merged = withServerEntitlement(local, { trial_started_at: iso(T0), premium_until: null });
  assert.equal(merged.trialStartedAt, iso(T0));
  assert.equal(merged.premiumUntil, iso(T0 + 7 * DAY));
  assert.equal(accessStatus(merged, T0 + 10 * DAY), 'expired');
});

test('a trial still running on the account keeps running here', () => {
  const merged = withServerEntitlement(initialEntitlement, { trial_started_at: iso(T0), premium_until: null });
  assert.equal(accessStatus(merged, T0 + 3 * DAY), 'trial');
});

test('a paid period is kept, whichever side knows about it', () => {
  const server = withServerEntitlement(initialEntitlement, { trial_started_at: iso(T0), premium_until: iso(T0 + 40 * DAY) });
  assert.equal(accessStatus(server, T0 + 20 * DAY), 'subscribed');
  const local = withServerEntitlement({ trialStartedAt: iso(T0), premiumUntil: iso(T0 + 37 * DAY) }, { trial_started_at: iso(T0), premium_until: null });
  assert.equal(local.premiumUntil, iso(T0 + 37 * DAY));
});

test('no trial anywhere stays no trial', () => {
  assert.deepEqual(withServerEntitlement(initialEntitlement, { trial_started_at: null, premium_until: null }), initialEntitlement);
});

// ---- What the store says (RevenueCat entitlement info) ----

const bought: StoreEntitlement = { isActive: true, periodType: 'TRIAL', originalPurchaseDate: iso(T0), expirationDate: iso(T0 + 7 * DAY) };

test('someone who never bought anything keeps what they have', () => {
  const local = { trialStartedAt: iso(T0), premiumUntil: iso(T0 + 7 * DAY) };
  assert.equal(entitlementFromStore(local, null, T0 + DAY), local);
  assert.equal(entitlementFromStore(initialEntitlement, null, T0), initialEntitlement);
});

test('a store trial reads as a trial, then as a subscription once it renews', () => {
  const trial = entitlementFromStore(initialEntitlement, bought, T0 + DAY);
  assert.deepEqual(trial, { trialStartedAt: iso(T0), premiumUntil: iso(T0 + 7 * DAY) });
  assert.equal(accessStatus(trial, T0 + DAY), 'trial');

  const renewed = entitlementFromStore(trial, { ...bought, periodType: 'NORMAL', expirationDate: iso(T0 + 37 * DAY) }, T0 + 8 * DAY);
  assert.equal(accessStatus(renewed, T0 + 8 * DAY), 'subscribed');
  assert.equal(renewed.trialStartedAt, iso(T0));
});

test('an expired or refunded subscription ends access, and the trial stays spent', () => {
  const active = { trialStartedAt: iso(T0), premiumUntil: iso(T0 + 37 * DAY) };
  const expired = entitlementFromStore(active, { ...bought, isActive: false, periodType: 'NORMAL', expirationDate: iso(T0 + 37 * DAY) }, T0 + 40 * DAY);
  assert.equal(accessStatus(expired, T0 + 40 * DAY), 'expired');

  // Refunded: the store says inactive while the paid period would still be running.
  const refunded = entitlementFromStore(active, { ...bought, isActive: false, periodType: 'NORMAL', expirationDate: iso(T0 + 37 * DAY) }, T0 + 20 * DAY);
  assert.equal(accessStatus(refunded, T0 + 20 * DAY + 1), 'expired');
});

test('a purchase with no trial still marks the trial as spent', () => {
  const next = entitlementFromStore(initialEntitlement, { ...bought, periodType: 'NORMAL', expirationDate: iso(T0 + 30 * DAY) }, T0 + 10 * DAY);
  assert.equal(next.trialStartedAt, iso(T0));
  assert.equal(accessStatus(next, T0 + 10 * DAY), 'subscribed');
});

test('nothing new from the store returns the same object, so no sync is triggered', () => {
  const local = { trialStartedAt: iso(T0), premiumUntil: iso(T0 + 7 * DAY) };
  assert.equal(entitlementFromStore(local, bought, T0 + DAY), local);
});

test('access with no end date stays open', () => {
  const next = entitlementFromStore(initialEntitlement, { ...bought, periodType: 'NORMAL', expirationDate: null }, T0);
  assert.equal(accessStatus(next, T0 + 3650 * DAY), 'subscribed');
});

// ---- Plans ----

test('the yearly plan is offered first, with what it saves', async () => {
  const { demoOffer, yearlySaving } = await import('../src/lib/purchases-plans.ts');
  const offer = demoOffer({ monthly: 'R$ 9,99', annual: 'R$ 95,90', annualPerMonth: 'R$ 7,99' });
  assert.deepEqual(offer.map((plan) => plan.id), ['annual', 'monthly']);
  assert.deepEqual([offer[0].price, offer[0].perMonth, offer[0].saving], ['R$ 95,90', 'R$ 7,99', 20]);
  assert.equal(offer[1].saving, undefined);

  // R$ 9,99 a month against R$ 95,90 a year is the 20% the paywall promises.
  assert.equal(yearlySaving(999, 9590), 20);
  assert.equal(yearlySaving(999, 11988), undefined);
  assert.equal(yearlySaving(0, 9590), undefined);
});
