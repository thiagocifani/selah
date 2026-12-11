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
import type { Locale } from '@/i18n';
import { type ChapterVerse, fetchChapter } from '@/lib/api';
import { dayKey } from '@/lib/game';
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
  const readToday =
    state.progress.lastReadOn === dayKey(new Date(now)) &&
    state.progress.readToday.includes(`chapter-${book.book}-${chapter}`);
  const hasNext = chapter < book.chapters;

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
                <PrimaryButton label={readToday ? t('marked_read') : t('mark_read')} disabled={readToday} onPress={markRead} />
                {hasNext && (
                  <PressableScale
                    style={styles.next}
                    onPress={() =>
                      router.replace({
                        pathname: '/read/[book]/[chapter]',
                        params: { book: String(book.book), chapter: String(chapter + 1) },
                      })
                    }>
                    <Text style={styles.nextLabel}>{t('next_chapter')}</Text>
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
  next: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  nextLabel: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: Colors.text },
  status: { gap: Spacing.three, paddingVertical: Spacing.six, alignItems: 'stretch' },
  statusText: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, textAlign: 'center', color: Colors.textSecondary },
});
