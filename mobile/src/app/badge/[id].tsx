import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/badge';
import { SheetHeader } from '@/components/sheet-header';
import { CardShadow, Colors, Fonts, MaxContentWidth, Spacing, Tints } from '@/constants/theme';
import type { TKey } from '@/i18n';
import { ACHIEVEMENTS } from '@/lib/game';
import { useStore } from '@/lib/store';

/** One achievement: its badge, what earns it, and how far along the reader is. */
export default function BadgeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();
  const achievement = ACHIEVEMENTS.find((a) => a.id === id);

  if (!achievement) return null;

  const count = Math.min(achievement.count(state.progress), achievement.target);
  const earned = achievement.earned(state.progress);

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('achievements')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <View style={styles.stage}>
            <Badge id={achievement.id} earned={earned} size={168} />
          </View>
          <Text style={styles.title}>{t(`ach_${achievement.id}` as TKey)}</Text>
          <Text style={styles.body}>{t(`ach_desc_${achievement.id}` as TKey)}</Text>

          <View style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardLabel}>{t('badge_progress', { n: count, target: achievement.target })}</Text>
              {earned && (
                <View style={styles.pill}>
                  <Text style={styles.pillLabel}>{t('badge_earned')}</Text>
                </View>
              )}
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(count / achievement.target) * 100}%` }]} />
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 20, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, alignItems: 'center', gap: Spacing.three },
  stage: { paddingTop: Spacing.four, paddingBottom: Spacing.three },
  title: { fontFamily: Fonts.serif, fontSize: 32, lineHeight: 38, letterSpacing: -0.5, textAlign: 'center', color: Colors.text },
  body: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, textAlign: 'center', color: Colors.textSecondary },
  card: {
    alignSelf: 'stretch',
    marginTop: Spacing.three,
    padding: 20,
    borderRadius: 24,
    gap: 12,
    backgroundColor: Colors.surface,
    boxShadow: CardShadow,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  cardLabel: { fontFamily: Fonts.sans, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.text },
  pill: { height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center', backgroundColor: Tints.green.bg },
  pillLabel: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', color: Tints.green.ink },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: Colors.sunken },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: Tints.green.ink },
});
