import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { findVerse } from '@/data/verses';
import { apiConfigured } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { StudyFocus } from '@/lib/study-text';

type Row = { icon: IconName; label: string; hint?: string; tint?: string; onPress: () => void };

/** Everything that can be done with one verse, opened by tapping it in the feed. */
export default function VerseMenuScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, actions, t } = useStore();
  const insets = useSafeAreaInsets();
  const verse = findVerse(id);
  if (!verse) return null;

  const locale = state.locale;
  const saved = state.saved.includes(verse.id);
  const noted = verse.id in state.notes;
  const params = { id: verse.id };
  // One part of the verse's study on its own. It is the same study, so it is written only once.
  const part = (section: StudyFocus) => () => router.push({ pathname: '/study/[id]', params: { ...params, section } });

  const rows: Row[] = [
    { icon: 'bulb', label: t('explain_easier'), hint: t('explain_hint'), onPress: part('summary') },
    { icon: 'language', label: t('study_original'), hint: t('original_hint'), onPress: part('original_language') },
    {
      icon: 'book',
      label: t('go_deeper'),
      hint: t('deeper_hint'),
      onPress: () => router.push({ pathname: '/study/[id]', params }),
    },
    { icon: 'link', label: t('related_verses'), hint: t('related_hint'), onPress: part('cross_references') },
    ...(apiConfigured
      ? ([
          { icon: 'comment', label: t('comments'), onPress: () => router.push({ pathname: '/comments/[id]', params }) },
          { icon: 'plane', label: t('send_verse'), onPress: () => router.push({ pathname: '/send/[id]', params }) },
        ] satisfies Row[])
      : []),
    {
      icon: 'camera',
      label: t('snapshot'),
      hint: t('snapshot_hint'),
      onPress: () => router.push({ pathname: '/snapshot/[id]', params }),
    },
    {
      icon: 'note',
      label: t('note'),
      hint: noted ? state.notes[verse.id].replace(/\s+/g, ' ') : undefined,
      tint: noted ? Colors.accent : undefined,
      onPress: () => router.push({ pathname: '/note/[id]', params }),
    },
    {
      icon: saved ? 'bookmarkFill' : 'bookmark',
      label: saved ? t('saved') : t('save'),
      tint: saved ? Colors.accent : undefined,
      onPress: () => actions.toggleSaved(verse.id),
    },
    {
      icon: 'share',
      label: t('share'),
      onPress: () => {
        Share.share({ message: `“${verse.text[locale]}”\n— ${verse.ref[locale]}` }).catch(() => {});
      },
    },
  ];

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('verse_menu')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <Text style={styles.reference}>{verse.ref[locale]}</Text>
          <Text style={styles.verse}>{verse.text[locale]}</Text>
          <View style={styles.list}>
            {rows.map((row) => (
              <PressableScale key={row.label} style={styles.row} onPress={row.onPress}>
                <Icon name={row.icon} size={24} color={row.tint ?? Colors.text} />
                <View style={styles.rowText}>
                  <Text style={styles.label}>{row.label}</Text>
                  {row.hint && (
                    <Text style={styles.hint} numberOfLines={1}>
                      {row.hint}
                    </Text>
                  )}
                </View>
                <Icon name="chevron" size={20} color={Colors.textTertiary} />
              </PressableScale>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  reference: { fontFamily: Fonts.sans, fontSize: 17, fontWeight: '600', textAlign: 'center', color: Colors.text },
  verse: {
    marginTop: Spacing.two,
    fontFamily: Fonts.serif,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    color: Colors.textSecondary,
  },
  list: { marginTop: Spacing.four, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.hairline },
  row: {
    minHeight: 60,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.hairline,
  },
  rowText: { flex: 1, gap: 2 },
  label: { fontFamily: Fonts.sans, fontSize: 17, color: Colors.text },
  hint: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.textTertiary },
});
