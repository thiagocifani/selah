import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, type ReactNode, use, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as NativeAppState } from 'react-native';

import { type Locale, pickLocale, type TKey, translate } from '@/i18n';

import { adoptAccount, type AccountSnapshot, toSyncPayload } from './account';
import * as api from './api';
import { type Entitlement, initialEntitlement, withServerEntitlement } from './entitlement';
import { dayKey, initialProgress, type Progress, type ReadEvents, recordRead } from './game';
import { purchases } from './purchases';

const STORAGE_KEY = 'selah.state.v1';

export type AppState = {
  locale: Locale;
  dailyGoal: number;
  progress: Progress;
  saved: string[];
  /** Chapters marked as read, as "book-chapter". */
  chapters: string[];
  /** Public name shown on this person's comments; null until they choose one. */
  displayName: string | null;
  /** Unique handle friends use to send this person a verse; null until they choose one. */
  username: string | null;
  /** Set once this install has an account; progress then follows the person to any phone. */
  email: string | null;
  /** True while something changed here that the account has not received yet. */
  unsynced: boolean;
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
  /** Marks a chapter as read; it earns XP like a verse, once per day. */
  markChapter(book: number, chapter: number): ReadEvents;
  startTrial(): Promise<void>;
  subscribe(): Promise<void>;
  restore(): Promise<void>;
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
    displayName: null,
    username: null,
    email: null,
    unsynced: false,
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
    const setEntitlement = (entitlement: Entitlement) => {
      commit({ ...latest.current, entitlement });
      setNow(Date.now());
    };
    return {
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
      markChapter: (book, chapter) => {
        const s = latest.current;
        const id = `${book}-${chapter}`;
        const { progress, events } = recordRead(s.progress, `chapter-${id}`, dayKey(new Date()), s.dailyGoal);
        const chapters = s.chapters.includes(id) ? s.chapters : [...s.chapters, id];
        commit({ ...s, progress, chapters });
        return events;
      },
      startTrial: async () => setEntitlement(await purchases.startTrial(latest.current.entitlement)),
      subscribe: async () => setEntitlement(await purchases.subscribe(latest.current.entitlement)),
      restore: async () => setEntitlement(await purchases.restore(latest.current.entitlement)),
      sync,
      createAccount: async (email, password) => {
        const result = await api.createAccount(email, password, latest.current.locale);
        if (result.ok) {
          store({ ...latest.current, email: result.account.device.email, unsynced: true });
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
        return result;
      },
      signOut: async () => {
        if (latest.current.unsynced) await sync();
        await api.signOut();
        store({ ...defaults(), locale: latest.current.locale });
        setNow(Date.now());
      },
      deleteAccount: async () => {
        try {
          await api.deleteAccount(latest.current.locale);
        } catch {
          return false;
        }
        store({ ...defaults(), locale: latest.current.locale });
        setNow(Date.now());
        return true;
      },
    };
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

export function useStore(): Store {
  const store = use(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
