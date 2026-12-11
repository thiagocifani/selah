import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, MaxContentWidth, Ring, Spacing } from '@/constants/theme';
import { ALL_VERSES } from '@/data/verses';
import { apiConfigured } from '@/lib/api';
import { loadSocial, useSocial } from '@/lib/social';
import { useStore } from '@/lib/store';

type Shelf = 'liked' | 'saved';

/** The reader's own verses: the ones they liked and the ones they saved. */
export default function LibraryScreen() {
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();
  const social = useSocial();
  const locale = state.locale;
  // Likes live on the server; without one, only saved verses exist.
  const [shelf, setShelf] = useState<Shelf>(apiConfigured ? 'liked' : 'saved');

  useEffect(() => {
    // Opened directly (a deep link), the feed has not loaded the likes yet.
    if (apiConfigured) loadSocial(ALL_VERSES.map((v) => v.id), locale);
  }, [locale]);

  const verses =
    shelf === 'liked' ? ALL_VERSES.filter((v) => social[v.id]?.liked) : ALL_VERSES.filter((v) => state.saved.includes(v.id));
  const shelves: Shelf[] = apiConfigured ? ['liked', 'saved'] : ['saved'];

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('library')} closeLabel={t('close')} onClose={() => router.back()} />
      <FlatList
        data={verses}
        keyExtractor={(verse) => verse.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
        ListHeaderComponent={
          shelves.length > 1 ? (
            <View style={[styles.column, styles.segments]} accessibilityRole="tablist">
              {shelves.map((option) => (
                <View key={option} style={styles.segmentSlot}>
                  <PressableScale
                    style={[styles.segment, shelf === option && styles.segmentOn]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: shelf === option }}
                    onPress={() => setShelf(option)}>
                    <Text style={[styles.segmentLabel, shelf === option && styles.segmentLabelOn]}>
                      {t(option === 'liked' ? 'library_liked' : 'library_saved')}
                    </Text>
                  </PressableScale>
                </View>
              ))}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={[styles.column, styles.empty]}>
            <Icon name={shelf === 'liked' ? 'heart' : 'bookmark'} size={28} color={Colors.textTertiary} />
            <Text style={styles.emptyText}>{t(shelf === 'liked' ? 'liked_empty' : 'saved_empty')}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.column}>
            <PressableScale
              style={styles.row}
              onPress={() => router.push({ pathname: '/verse/[id]', params: { id: item.id } })}>
              <View style={styles.rowText}>
                <Text style={styles.reference}>{item.ref[locale]}</Text>
                <Text style={styles.verse} numberOfLines={4}>
                  {item.text[locale]}
                </Text>
              </View>
              <Icon name="chevron" size={20} color={Colors.textTertiary} />
            </PressableScale>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  list: { paddingHorizontal: Spacing.four },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  segments: {
    marginBottom: Spacing.two,
    padding: 4,
    borderRadius: 24,
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  // The pressable wraps its child, so the equal split lives on this slot.
  segmentSlot: { flex: 1 },
  segment: { height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: Colors.surfaceRaised, boxShadow: `${Ring}, 0 1px 3px rgba(0,0,0,0.08)` },
  segmentLabel: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '500', color: Colors.textSecondary },
  segmentLabelOn: { color: Colors.text },
  empty: { paddingVertical: Spacing.six, alignItems: 'center', gap: Spacing.three },
  emptyText: {
    maxWidth: 300,
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    color: Colors.textSecondary,
  },
  row: {
    paddingVertical: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.hairline,
  },
  rowText: { flex: 1, gap: 6 },
  reference: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  verse: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 26, color: Colors.text },
});
