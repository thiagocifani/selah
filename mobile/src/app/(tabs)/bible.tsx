import { router } from 'expo-router';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/pressable-scale';
import { BottomTabInset, Colors, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { type Book, BOOKS, FIRST_NEW_TESTAMENT_BOOK } from '@/data/books';
import { apiConfigured } from '@/lib/api';
import { useStore } from '@/lib/store';

const OLD = BOOKS.filter((b) => b.book < FIRST_NEW_TESTAMENT_BOOK);
const NEW = BOOKS.filter((b) => b.book >= FIRST_NEW_TESTAMENT_BOOK);

export default function BibleScreen() {
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();

  const readByBook = new Map<number, number>();
  for (const id of state.chapters) {
    const book = Number(id.split('-')[0]);
    readByBook.set(book, (readByBook.get(book) ?? 0) + 1);
  }

  const sections = [
    { title: t('old_testament'), data: OLD },
    { title: t('new_testament'), data: NEW },
  ];

  return (
    <SectionList<Book>
      style={styles.screen}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.four,
        paddingBottom: insets.bottom + BottomTabInset + Spacing.five,
        paddingHorizontal: Spacing.four,
      }}
      sections={sections}
      keyExtractor={(b) => String(b.book)}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View style={styles.column}>
          <Text style={styles.heading}>{t('bible_title')}</Text>
          {!apiConfigured && <Text style={styles.note}>{t('bible_offline')}</Text>}
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.column}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
        </View>
      )}
      renderItem={({ item }) => {
        const read = readByBook.get(item.book) ?? 0;
        return (
          <View style={styles.column}>
            <PressableScale
              style={styles.row}
              hitSlop={0}
              onPress={() => router.push({ pathname: '/read/[book]', params: { book: String(item.book) } })}>
              <Text style={styles.name}>{item.name[state.locale]}</Text>
              <Text style={[styles.count, read > 0 && styles.countActive]}>
                {read > 0 ? `${read}/${item.chapters}` : item.chapters}
              </Text>
            </PressableScale>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  heading: { fontFamily: Fonts.serif, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, color: Colors.text },
  note: { marginTop: Spacing.two, fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, color: Colors.textSecondary },
  sectionTitle: {
    marginTop: Spacing.four,
    marginBottom: Spacing.two,
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.hairline,
  },
  name: { flex: 1, fontFamily: Fonts.serif, fontSize: 19, color: Colors.text },
  count: { fontFamily: Fonts.sans, fontSize: 14, fontVariant: ['tabular-nums'], color: Colors.textTertiary },
  countActive: { color: Colors.accent },
});
