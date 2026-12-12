import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PlansEntry } from '@/components/plan-card';
import { PressableScale } from '@/components/pressable-scale';
import { BottomTabInset, Colors, Fonts, MaxContentWidth, Ring, RingAccent, Spacing } from '@/constants/theme';
import { type Book, BOOKS, FIRST_NEW_TESTAMENT_BOOK } from '@/data/books';
import { apiConfigured } from '@/lib/api';
import { useStore } from '@/lib/store';

/** Lowercase and without accents, so "genesis" finds "Gênesis" and "exodo" finds "Êxodo". */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export default function BibleScreen() {
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  const readByBook = new Map<number, number>();
  for (const id of state.chapters) {
    const book = Number(id.split('-')[0]);
    readByBook.set(book, (readByBook.get(book) ?? 0) + 1);
  }

  // A match at the start of any word counts: "sam" finds 1 Samuel, "1 j" finds 1 João.
  const needle = fold(query);
  const matches = needle
    ? BOOKS.filter((b) => {
        const name = fold(b.name[state.locale]);
        return name.startsWith(needle) || name.includes(` ${needle}`) || name.replace(/ /g, '').startsWith(needle.replace(/ /g, ''));
      })
    : BOOKS;
  const sections = [
    { title: t('old_testament'), data: matches.filter((b) => b.book < FIRST_NEW_TESTAMENT_BOOK) },
    { title: t('new_testament'), data: matches.filter((b) => b.book >= FIRST_NEW_TESTAMENT_BOOK) },
  ].filter((section) => section.data.length > 0);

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
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListEmptyComponent={
        <View style={styles.column}>
          <Text style={styles.empty}>{t('search_empty', { q: query.trim() })}</Text>
        </View>
      }
      ListHeaderComponent={
        <View style={styles.column}>
          <Text style={styles.heading}>{t('bible_title')}</Text>
          {!apiConfigured && <Text style={styles.note}>{t('bible_offline')}</Text>}
          <View style={[styles.search, focused && styles.searchFocused]}>
            <Icon name="search" size={18} color={Colors.textSecondary} />
            <TextInput
              style={[styles.input, webNoOutline]}
              value={query}
              onChangeText={setQuery}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={t('search_books')}
              placeholderTextColor={Colors.textTertiary}
              accessibilityLabel={t('search_books')}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              enterKeyHint="search"
              selectionColor={Colors.accent}
            />
            {query.length > 0 && (
              <PressableScale style={styles.clear} accessibilityLabel={t('search_clear')} onPress={() => setQuery('')}>
                <Icon name="close" size={12} color={Colors.text} />
              </PressableScale>
            )}
          </View>
          {/* Plans step aside while the reader is looking for a book. */}
          {needle.length === 0 && (
            <View style={styles.plans}>
              <PlansEntry />
            </View>
          )}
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

// `outline-style: none` exists only on web and is not in React Native's style types.
const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  heading: { fontFamily: Fonts.serif, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, color: Colors.text },
  search: {
    marginTop: Spacing.three,
    height: 48,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  // 16px keeps iOS Safari from zooming the page when the field is focused.
  // The pill shows focus with its ring, so the field's own outline is turned off.
  searchFocused: { boxShadow: RingAccent },
  input: { flex: 1, height: 48, fontFamily: Fonts.sans, fontSize: 16, color: Colors.text },
  clear: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.overlay,
  },
  plans: { marginTop: Spacing.three },
  empty: {
    marginTop: Spacing.five,
    fontFamily: Fonts.sans,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    color: Colors.textSecondary,
  },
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
