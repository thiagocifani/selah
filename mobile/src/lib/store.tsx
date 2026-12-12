import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, type ReactNode, use, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as NativeAppState } from 'react-native';

import { chapterRef, findPlan, planChapters } from '@/data/plans';
import { type Locale, pickLocale, type TKey, translate } from '@/i18n';

import { adoptAccount, type AccountSnapshot, toSyncPayload } from './account';
import * as api from './api';
import { type Entitlement, initialEntitlement, isPremium, withServerEntitlement } from './entitlement';
import { dayKey, initialProgress, planReminders, type Progress, type ReadEvents, recordRead } from './game';
import * as notifications from './notifications';
import { followed, markReadEverywhere, type Plans, planStatus, startRun, stopRun, unread } from './plans';
import { type PlanId, purchases } from './purchases';

const STORAGE_KEY = 'selah.state.v1';

export type AppState = {
  locale: Locale;
  dailyGoal: number;
  progress: Progress;
  saved: string[];
  /** Chapters marked as read, as "book-chapter". */
  chapters: string[];
  /** The reader's own notes, by verse id. */
  notes: Record<string, string>;
  /** Verses whose note changed here and has not reached the account yet. */
  noteEdits: string[];
  /** Reading plans the reader follows (or stopped following), by plan id. */
  plans: Plans;
  /** Public name shown on this person's comments; null until they choose one. */
  displayName: string | null;
  /** Unique handle friends use to send this person a verse; null until they choose one. */
  username: string | null;
  /** Set once this install has an account; progress then follows the person to any phone. */
  email: string | null;
  /** False until the reader opens the confirmation link sent to that address. */
  emailVerified: boolean;
  /** True while something changed here that the account has not received yet. */
  unsynced: boolean;
  /** The reader turned notifications on here (evening reminder, verses from friends). */
  notifications: boolean;
  entitlement: Entitlement;
};

type Actions = {
  setLocale(locale: Locale): void;
  setDailyGoal(goal: number): void;
  setDisplayName(name: string): void;
  setUsername(username: string): void;
  /** Counts a verse as read today and reports what that unlocked. */
  read(verseId: string): ReadEvents;
  toggleSaved(verseId: string): void;
  /** Writes the reader's note on a verse; an empty text deletes it. */
  setNote(verseId: string, text: string): void;
  /** Marks a chapter as read; it earns XP like a verse, once per day. */
  markChapter(book: number, chapter: number): ReadEvents;
  /** Starts following a plan, from its first chapter. `perDay` is the daily goal in chapters; 0 for none. */
  startPlan(planId: string, perDay: number): void;
  /** Changes the daily goal of a plan being followed; 0 removes it. */
  setPlanPace(planId: string, perDay: number): void;
  /** Stops following a plan. Chapters read stay read in the Bible. */
  stopPlan(planId: string): void;
  /** The three purchase actions resolve to whether Plus is active afterwards, and reject when the store fails. */
  startTrial(plan: PlanId): Promise<boolean>;
  subscribe(plan: PlanId): Promise<boolean>;
  restore(): Promise<boolean>;
  /** Tells the server about a trial started where there is no store (the web app). Safe to repeat. */
  claimTrial(): Promise<void>;
  /**
   * Registers this install for pushes again; on launch, when notifications are on. In the web
   * app `reminders` are the ones the server should deliver, replacing those it holds.
   */
  registerPush(reminders?: api.PushReminder[]): Promise<void>;
  /** Turns notifications on or off here. Resolves false when permission was refused. */
  setNotifications(on: boolean): Promise<boolean>;
  /** Asks the store what this buyer owns; on launch and after the account on this phone changes. */
  refreshPurchases(): Promise<void>;
  /** Gives this install an email and password and uploads what it holds. */
  createAccount(email: string, password: string): Promise<api.AccountResult>;
  /** Signs in to an existing account and brings its progress to this phone. */
  signIn(email: string, password: string): Promise<api.AccountResult>;
  /** Leaves the account: this phone starts over, the account keeps everything. */
  signOut(): Promise<void>;
  /** Deletes the account on the server. Resolves false when it could not. */
  deleteAccount(): Promise<boolean>;
  /** Sends pending changes to the account, or reads it when there are none. No-op without an account. */
  sync(): Promise<void>;
};

type Store = {
  state: AppState;
  hydrated: boolean;
  /** Current time, refreshed every minute and when the app returns to the foreground. */
  now: number;
  actions: Actions;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
};

function defaults(): AppState {
  return {
    locale: pickLocale(getLocales()[0]?.languageCode),
    dailyGoal: 5,
    progress: initialProgress,
    saved: [],
    chapters: [],
    notes: {},
    noteEdits: [],
    plans: {},
    displayName: null,
    username: null,
    email: null,
    emailVerified: false,
    unsynced: false,
    notifications: false,
    entitlement: initialEntitlement,
  };
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(defaults);
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef(state);
  const syncing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The reminders the server last took from this browser, so the same list is not sent twice. */
  const sentReminders = useRef<string | null>(null);

  const actions = useMemo<Actions>(() => {
    const store = (next: AppState) => {
      latest.current = next;
      setState(next);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    };
    const adopt = (account: AccountSnapshot) => {
      const s = latest.current;
      store({ ...adoptAccount(s, account, withServerEntitlement(s.entitlement, account.entitlement)), unsynced: false });
      setNow(Date.now());
    };
    // Sends this phone's state to the account, or reads the account when nothing changed here.
    // If the reader does something while the request is in flight, the answer is stale: keep
    // the local state and go again.
    const sync = async () => {
      const before = latest.current;
      if (!before.email || !api.apiConfigured || syncing.current) return;
      syncing.current = true;
      try {
        const account = before.unsynced
          ? await api.syncAccount(toSyncPayload(before), before.locale)
          : await api.fetchAccount(before.locale);
        if (latest.current === before) adopt(account);
        else schedule();
      } catch {
        // Offline or server down: `unsynced` stays set and the next change or launch retries.
      } finally {
        syncing.current = false;
      }
    };
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(sync, 1500);
    };
    // Every change made on this phone goes through here.
    const commit = (next: AppState) => {
      store(next.email ? { ...next, unsynced: true } : next);
      if (next.email) schedule();
    };
    // Takes what a purchase (or the store, on launch) says. Says whether Plus is active now.
    const setEntitlement = (entitlement: Entitlement) => {
      if (entitlement !== latest.current.entitlement) {
        commit({ ...latest.current, entitlement });
        setNow(Date.now());
      }
      return isPremium(entitlement, Date.now());
    };
    const pushKey = () => api.fetchPushKey(latest.current.locale);
    // Points pushes for this install at the account it is signed in to. Quietly does nothing offline.
    const registerPush = async (reminders?: api.PushReminder[]) => {
      if (!latest.current.notifications || !api.apiConfigured) return;
      try {
        const address = await notifications.pushAddress(pushKey);
        if (address) await api.registerPushToken(address, latest.current.locale, reminders);
      } catch {
        // The next launch tries again, and so does the next change to the reminders.
        if (reminders) sentReminders.current = null;
      }
    };
    const unregisterPush = async () => {
      sentReminders.current = null;
      try {
        const address = await notifications.pushAddress(pushKey);
        if (address) await api.unregisterPushToken(address.token);
      } catch {
        // The server forgets the install anyway the first time a push to it bounces.
      }
    };
    // Without a store, the trial this phone started has to be told to the server, which is
    // what hands out the studies. The server's dates win: it started the clock.
    const claimTrial = async () => {
      const started = latest.current.entitlement.trialStartedAt;
      if (!purchases.isDemo || !api.apiConfigured || !started) return;
      try {
        const server = await api.claimTrial(started, latest.current.locale);
        const current = latest.current.entitlement;
        const next = withServerEntitlement(current, server);
        if (next.trialStartedAt !== current.trialStartedAt || next.premiumUntil !== current.premiumUntil) {
          store({ ...latest.current, entitlement: next });
          setNow(Date.now());
        }
      } catch {
        // Offline: the next launch, or the next study opened, tries again.
      }
    };
    return {
      registerPush,
      claimTrial,
      setNotifications: async (on) => {
        if (on) {
          const s = latest.current;
          const granted = await notifications.requestPermission(
            { reminders: translate(s.locale, 'notif_channel_reminders'), messages: translate(s.locale, 'notif_channel_messages') },
            pushKey,
          );
          if (!granted) return false;
          store({ ...latest.current, notifications: true });
          registerPush();
        } else {
          store({ ...latest.current, notifications: false });
          await notifications.cancelReminders();
          unregisterPush();
        }
        return true;
      },
      setLocale: (locale) => commit({ ...latest.current, locale }),
      setDailyGoal: (dailyGoal) => commit({ ...latest.current, dailyGoal }),
      setDisplayName: (displayName) => commit({ ...latest.current, displayName }),
      setUsername: (username) => commit({ ...latest.current, username }),
      read: (verseId) => {
        const s = latest.current;
        const { progress, events } = recordRead(s.progress, verseId, dayKey(new Date()), s.dailyGoal);
        if (events.counted) commit({ ...s, progress });
        return events;
      },
      toggleSaved: (verseId) => {
        const s = latest.current;
        const saved = s.saved.includes(verseId)
          ? s.saved.filter((id) => id !== verseId)
          : [...s.saved, verseId];
        commit({ ...s, saved });
      },
      setNote: (verseId, text) => {
        const s = latest.current;
        const trimmed = text.trim();
        if ((s.notes[verseId] ?? '') === trimmed) return;
        const notes = { ...s.notes };
        if (trimmed) notes[verseId] = trimmed;
        else delete notes[verseId];
        commit({ ...s, notes, noteEdits: s.noteEdits.includes(verseId) ? s.noteEdits : [...s.noteEdits, verseId] });
      },
      markChapter: (book, chapter) => {
        const s = latest.current;
        const id = `${book}-${chapter}`;
        const { progress, events } = recordRead(s.progress, `chapter-${id}`, dayKey(new Date()), s.dailyGoal);
        const chapters = s.chapters.includes(id) ? s.chapters : [...s.chapters, id];
        // A chapter read counts in every plan that has it, wherever it was opened from.
        const plans = markReadEverywhere(s.plans, planChapters, id, dayKey(new Date()));
        commit({ ...s, progress, chapters, plans });
        return events;
      },
      startPlan: (planId, perDay) => {
        const s = latest.current;
        if (!findPlan(planId)) return;
        // A run started later replaces an earlier one, on this phone and on the account.
        const startedAt = Math.max(Date.now(), (s.plans[planId]?.startedAt ?? 0) + 1);
        commit({ ...s, plans: { ...s.plans, [planId]: startRun(startedAt, perDay) } });
      },
      setPlanPace: (planId, perDay) => {
        const s = latest.current;
        const run = s.plans[planId];
        if (!run || run.removed || run.perDay === perDay) return;
        commit({ ...s, plans: { ...s.plans, [planId]: { ...run, perDay } } });
      },
      stopPlan: (planId) => {
        const s = latest.current;
        const run = s.plans[planId];
        if (!run || run.removed) return;
        commit({ ...s, plans: { ...s.plans, [planId]: stopRun(run) } });
      },
      startTrial: async (plan) => {
        const premium = setEntitlement(await purchases.startTrial(latest.current.entitlement, plan));
        await claimTrial();
        return premium;
      },
      subscribe: async (plan) => setEntitlement(await purchases.subscribe(latest.current.entitlement, plan)),
      restore: async () => setEntitlement(await purchases.restore(latest.current.entitlement)),
      refreshPurchases: async () => {
        setEntitlement(await purchases.refresh(latest.current.entitlement));
      },
      sync,
      createAccount: async (email, password) => {
        const result = await api.createAccount(email, password, latest.current.locale);
        if (result.ok) {
          store({ ...latest.current, email: result.account.device.email, emailVerified: false, unsynced: true });
          await sync();
        }
        return result;
      },
      signIn: async (email, password) => {
        const result = await api.signIn(email, password);
        if (!result.ok) return result;
        try {
          // What this phone already holds is added to the account, then the account comes back whole.
          adopt(await api.syncAccount(toSyncPayload(latest.current, true), latest.current.locale));
        } catch {
          adopt(result.account);
        }
        registerPush();
        // The store now answers for the account, which may already be subscribed.
        setEntitlement(await purchases.refresh(latest.current.entitlement));
        return result;
      },
      signOut: async () => {
        if (latest.current.unsynced) await sync();
        // Verses sent to the account stop reaching this install; its own reminders carry on.
        await unregisterPush();
        await api.signOut();
        store({ ...defaults(), locale: latest.current.locale, notifications: latest.current.notifications });
        setNow(Date.now());
      },
      deleteAccount: async () => {
        try {
          await api.deleteAccount(latest.current.locale);
        } catch {
          return false;
        }
        store({ ...defaults(), locale: latest.current.locale, notifications: latest.current.notifications });
        setNow(Date.now());
        return true;
      },
    };
  }, []);

  // The store sells to the account on this phone, whichever it is when a purchase starts.
  useEffect(() => {
    purchases.setBuyer(() => api.publicId(latest.current.locale));
  }, []);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled || !raw) return;
        const stored = JSON.parse(raw) as Partial<AppState>;
        const base = defaults();
        const next: AppState = {
          ...base,
          ...stored,
          progress: { ...base.progress, ...stored.progress },
          entitlement: { ...base.entitlement, ...stored.entitlement },
        };
        latest.current = next;
        setState(next);
      })
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        setHydrated(true);
        actions.sync();
        // Asks whoever sells here (the store, or the server on the web) what this reader owns.
        actions.refreshPurchases();
        actions.registerPush();
        actions.claimTrial();
      });
    return () => {
      cancelled = true;
    };
  }, [actions]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 60_000);
    const sub = NativeAppState.addEventListener('change', (status) => {
      if (status === 'active') {
        tick();
        // Another phone may have read today: catch up when the app comes back.
        actions.sync();
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [actions]);

  // Plans the coming week's evening reminders again whenever what they say could change.
  // A phone schedules them itself; a browser cannot, so the web app hands them to the server.
  const { notifications: notify, locale, progress, plans } = state;
  useEffect(() => {
    if (!hydrated || !notify) return;
    const reminders = eveningReminders(progress, plans, locale, new Date());
    if (!notifications.remindersOnServer) {
      notifications.scheduleReminders(reminders).catch(() => {});
      return;
    }
    const body = JSON.stringify(reminders);
    if (body === sentReminders.current) return;
    // Reading a few verses in a row changes nothing the reminders say; wait for the reader to pause.
    const pause = setTimeout(() => {
      sentReminders.current = body;
      actions.registerPush(reminders);
    }, 1500);
    return () => clearTimeout(pause);
  }, [hydrated, notify, locale, progress, plans, actions]);

  const store = useMemo<Store>(
    () => ({
      state,
      hydrated,
      now,
      actions,
      t: (key, vars) => translate(state.locale, key, vars),
    }),
    [state, hydrated, now, actions],
  );

  return <StoreContext value={store}>{children}</StoreContext>;
}

/**
 * What each evening of the coming week should say. The streak comes first when one is at stake;
 * a plan with a daily goal adds the chapter that is waiting, and a tap opens that plan.
 */
function eveningReminders(progress: Progress, plans: Plans, locale: Locale, now: Date): notifications.LocalReminder[] {
  const today = dayKey(now);
  const goal = followed(plans)
    .map((id) => ({ plan: findPlan(id), run: plans[id] }))
    .find(({ plan, run }) => plan && run.perDay > 0 && !planStatus(run, plan.chapters, today).finished);
  const plan = goal?.plan;
  const due = plan ? planStatus(goal.run, plan.chapters, today).dueToday > 0 : false;
  const ref = plan ? chapterRef(unread(goal.run, plan.chapters, 1)[0], locale) : '';

  return planReminders(progress, now, plan ? (due ? 'due' : 'met') : 'none').map((reminder) => {
    const { at, streak } = reminder;
    if (plan && reminder.plan) {
      return {
        at,
        title: streak > 0 ? translate(locale, 'reminder_streak_title', { n: streak }) : translate(locale, 'reminder_plan_title', { ref }),
        body:
          streak > 0
            ? translate(locale, 'reminder_streak_plan_body', { ref })
            : translate(locale, 'reminder_plan_body', { plan: translate(locale, plan.title) }),
        url: `/plan/${plan.id}`,
      };
    }
    return {
      at,
      title: streak > 0 ? translate(locale, 'reminder_streak_title', { n: streak }) : translate(locale, 'reminder_title'),
      body: translate(locale, streak > 0 ? 'reminder_streak_body' : 'reminder_body'),
      url: '/',
    };
  });
}

export function useStore(): Store {
  const store = use(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
