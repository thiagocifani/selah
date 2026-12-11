import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/pressable-scale';
import { ScreenHeader } from '@/components/screen-header';
import { Colors, Fonts, MaxContentWidth, Ring, RingAccent, Spacing } from '@/constants/theme';
import { findBook } from '@/data/books';
import { useStore } from '@/lib/store';

export default function BookScreen() {
  const params = useLocalSearchParams<{ book: string }>();
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();
  const book = findBook(Number(params.book));
  if (!book) return null;

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('bible_title')} backLabel={t('back')} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <Text style={styles.heading}>{book.name[state.locale]}</Text>
          <Text style={styles.caption}>{t('chapters_count', { n: book.chapters })}</Text>
          <View style={styles.grid}>
            {Array.from({ length: book.chapters }, (_, i) => i + 1).map((chapter) => {
              const read = state.chapters.includes(`${book.book}-${chapter}`);
              return (
                <PressableScale
                  key={chapter}
                  hitSlop={0}
                  style={[styles.cell, read && styles.cellRead]}
                  accessibilityLabel={t('chapter_n', { n: chapter })}
                  accessibilityState={{ selected: read }}
                  onPress={() =>
                    router.push({
                      pathname: '/read/[book]/[chapter]',
                      params: { book: String(book.book), chapter: String(chapter) },
                    })
                  }>
                  <Text style={[styles.cellLabel, read && styles.cellLabelRead]}>{chapter}</Text>
                </PressableScale>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four, paddingTop: Spacing.three, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.two },
  heading: { fontFamily: Fonts.serif, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, color: Colors.text },
  caption: { fontFamily: Fonts.sans, fontSize: 14, color: Colors.textSecondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: Spacing.three },
  cell: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  cellRead: { backgroundColor: Colors.accentSoft, boxShadow: RingAccent },
  cellLabel: { fontFamily: Fonts.sans, fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.text },
  cellLabelRead: { color: Colors.accent },
});
