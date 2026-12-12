import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { ScreenHeader } from '@/components/screen-header';
import { Colors, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { type Book, findBook } from '@/data/books';
import { chapterRef, findPlan, parseChapter, type Plan } from '@/data/plans';
import type { Locale } from '@/i18n';
import { type ChapterVerse, fetchChapter } from '@/lib/api';
import { dayKey } from '@/lib/game';
import { followed, planStatus } from '@/lib/plans';
import { useStore } from '@/lib/store';

export default function ChapterScreen() {
  const params = useLocalSearchParams<{ book: string; chapter: string }>();
  const { state } = useStore();
  const book = findBook(Number(params.book));
  const chapter = Number(params.chapter);
  if (!book || !(chapter >= 1 && chapter <= book.chapters)) return null;
  // Keyed so that changing chapter or language starts from a clean loading state.
  return <Chapter key={`${book.book}-${chapter}-${state.locale}`} book={book} chapter={chapter} locale={state.locale} />;
}

function Chapter({ book, chapter, locale }: { book: Book; chapter: number; locale: Locale }) {
  const { state, actions, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; verses: ChapterVerse[] | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchChapter(locale, book.book, chapter)
      .then((verses) => !cancelled && setResult({ attempt, verses }))
      .catch(() => !cancelled && setResult({ attempt, verses: null }));
    return () => {
      cancelled = true;
    };
  }, [locale, book.book, chapter, attempt]);

  const loading = result === null || result.attempt !== attempt;
  const verses = loading ? null : result.verses;
  const title = `${book.name[locale]} ${chapter}`;
  const today = dayKey(new Date(now));
  const readToday =
    state.progress.lastReadOn === today &&
    state.progress.readToday.includes(`chapter-${book.book}-${chapter}`);
  // Opened from a plan or not, a chapter that belongs to a plan the reader follows carries on
  // through that plan: its next chapter may be in another book.
  const id = `${book.book}-${chapter}`;
  const plansHere = followed(state.plans)
    .map((planId) => findPlan(planId))
    .filter((candidate): candidate is Plan => candidate !== undefined && candidate.chapters.includes(id));
  const plan = plansHere[0];
  const run = plan ? state.plans[plan.id] : undefined;
  const status = plan && run ? planStatus(run, plan.chapters, today) : null;
  const next =
    plansHere.map((p) => p.chapters[p.chapters.indexOf(id) + 1]).find((following) => following !== undefined) ??
    (chapter < book.chapters ? `${book.book}-${chapter + 1}` : null);
  const nextInBook = next === `${book.book}-${chapter + 1}`;
  const planLine =
    plan && run && status
      ? status.finished
        ? t('plan_finished')
        : run.perDay === 0
          ? t('plan_progress', { n: status.read, total: status.total })
          : status.dueToday === 0
            ? t('plan_today_done')
            : t('plan_today_count', { n: Math.min(status.readToday, run.perDay), goal: run.perDay })
      : null;

  const markRead = () => {
    const events = actions.markChapter(book.book, chapter);
    if (events.counted && Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={title} backLabel={t('back')} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          {loading && (
            <View style={styles.status}>
              <ActivityIndicator color={Colors.accent} />
            </View>
          )}
          {!loading && !verses && (
            <View style={styles.status}>
              <Text style={styles.statusText}>{t('chapter_error')}</Text>
              <PrimaryButton label={t('retry')} onPress={() => setAttempt((n) => n + 1)} />
            </View>
          )}
          {verses && (
            <>
              <Text style={styles.heading}>{title}</Text>
              <Text style={styles.text} selectable>
                {verses.map((v) => (
                  <Text key={v.verse}>
                    <Text style={styles.number}>{v.verse} </Text>
                    {v.text.trim()}{' '}
                  </Text>
                ))}
              </Text>
              <View style={styles.footer}>
                {plan && planLine && (
                  <PressableScale
                    style={styles.plan}
                    accessibilityLabel={`${t(plan.title)}. ${planLine}`}
                    onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}>
                    <Text style={styles.planLabel} numberOfLines={1}>
                      {t(plan.title)} · {planLine}
                    </Text>
                  </PressableScale>
                )}
                <PrimaryButton label={readToday ? t('marked_read') : t('mark_read')} disabled={readToday} onPress={markRead} />
                {next && (
                  <PressableScale
                    style={styles.next}
                    onPress={() => {
                      const to = parseChapter(next);
                      router.replace({ pathname: '/read/[book]/[chapter]', params: { book: String(to.book), chapter: String(to.chapter) } });
                    }}>
                    <Text style={styles.nextLabel}>
                      {nextInBook ? t('next_chapter') : t('plan_continue', { ref: chapterRef(next, locale) })}
                    </Text>
                  </PressableScale>
                )}
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four, paddingTop: Spacing.three, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  heading: { fontFamily: Fonts.serif, fontSize: 30, lineHeight: 38, color: Colors.text },
  text: { fontFamily: Fonts.serif, fontSize: 20, lineHeight: 33, color: Colors.text },
  number: { fontFamily: Fonts.sans, fontSize: 12, fontWeight: '700', color: Colors.accent },
  footer: { gap: Spacing.two, marginTop: Spacing.four },
  plan: { minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  planLabel: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.accent },
  next: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  nextLabel: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: Colors.text },
  status: { gap: Spacing.three, paddingVertical: Spacing.six, alignItems: 'stretch' },
  statusText: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, textAlign: 'center', color: Colors.textSecondary },
});
