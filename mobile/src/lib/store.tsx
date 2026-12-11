import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, type ReactNode, use, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as NativeAppState } from 'react-native';

import { type Locale, pickLocale, type TKey, translate } from '@/i18n';

import { type Entitlement, initialEntitlement } from './entitlement';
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
    entitlement: initialEntitlement,
  };
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(defaults);
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef(state);

  const actions = useMemo<Actions>(() => {
    const commit = (next: AppState) => {
      latest.current = next;
      setState(next);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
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
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 60_000);
    const sub = NativeAppState.addEventListener('change', (status) => {
      if (status === 'active') tick();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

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
