import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/badge';
import { Icon, type IconName } from '@/components/icon';
import { PlansEntry } from '@/components/plan-card';
import { PressableScale } from '@/components/pressable-scale';
import { BottomTabInset, CardShadow, Colors, Fonts, Gradients, MaxContentWidth, Spacing, type Tint, Tints } from '@/constants/theme';
import type { TKey } from '@/i18n';
import {
  ACHIEVEMENTS,
  addDays,
  dayKey,
  effectiveStreak,
  levelForXp,
  levelProgress,
  readOn,
  titleIndex,
  xpForLevel,
} from '@/lib/game';
import { useStore } from '@/lib/store';

const select = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync();
};

type Tab = 'progress' | 'achievements';

/**
 * How the reader is doing, and nothing else: progress on one tab, achievements on the other.
 * Settings live on their own screen, behind the button in the header. The header stays put
 * while the content scrolls under it.
 */
export default function JourneyScreen() {
  const { state, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('progress');
  const { progress, dailyGoal, locale } = state;

  const today = dayKey(new Date(now));
  const level = levelForXp(progress.xp);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
  const streak = effectiveStreak(progress, today);
  const readToday = Math.min(readOn(progress, today), dailyGoal);
  const goalMet = readToday >= dailyGoal;
  const earned = ACHIEVEMENTS.filter((a) => a.earned(progress)).length;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.three }]}>
        <View style={styles.column}>
          <View style={styles.titleRow}>
            <Text style={styles.heading}>{t('journey_title')}</Text>
            <PressableScale style={styles.more} accessibilityRole="button" accessibilityLabel={t('settings')} onPress={() => router.push('/settings')}>
              <Icon name="more" size={20} color={Colors.text} />
            </PressableScale>
          </View>
          <View style={styles.segments} accessibilityRole="tablist">
            {(['progress', 'achievements'] as const).map((option) => (
              <View key={option} style={styles.segmentSlot}>
                <PressableScale
                  style={[styles.segment, tab === option && styles.segmentSelected]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === option }}
                  onPress={() => {
                    if (tab !== option) select();
                    setTab(option);
                  }}>
                  <Text style={[styles.segmentLabel, tab === option && styles.segmentLabelSelected]}>
                    {option === 'progress' ? t('journey_tab_progress') : `${t('achievements')} · ${earned}/${ACHIEVEMENTS.length}`}
                  </Text>
                </PressableScale>
              </View>
            ))}
          </View>
        </View>
      </View>

      <ScrollView
        key={tab}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.five }]}>
        {tab === 'progress' ? (
          <View style={styles.column}>
            {/* Where the reader stands: the one card with the logo's gold in it. */}
            <View style={styles.hero}>
              <View style={styles.heroTop}>
                <View style={styles.levelBadge}>
                  <Text style={styles.levelBadgeText}>{t('level', { n: level })}</Text>
                </View>
                <Text style={styles.heroXp}>{progress.xp} XP</Text>
              </View>
              <Text style={styles.heroTitle}>{t(`title_${titleIndex(level)}` as TKey)}</Text>
              <View style={styles.heroTrack}>
                <View style={[styles.heroFill, { width: `${Math.max(4, levelProgress(progress.xp) * 100)}%` }]} />
              </View>
              <Text style={styles.heroCaption}>
                {t('xp_to_next', { n: xpForLevel(level + 1) - progress.xp, level: level + 1 })}
              </Text>
            </View>

            {/* Today, then the week it belongs to. */}
            <View style={styles.card}>
              <View style={styles.todayTop}>
                <View style={styles.todayText}>
                  <Text style={styles.cardTitle}>{t('today_goal')}</Text>
                  <Text style={styles.todayCount}>
                    {goalMet ? t('today_done') : t('today_count', { n: readToday, goal: dailyGoal })}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: goalMet ? Tints.green.bg : Colors.sunken }]}>
                  {goalMet ? (
                    <Icon name="check" size={18} color={Tints.green.ink} />
                  ) : (
                    <Text style={styles.badgeText}>{t('today_left', { n: dailyGoal - readToday })}</Text>
                  )}
                </View>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${(readToday / dailyGoal) * 100}%` }]} />
              </View>

              <View style={styles.rule} />

              <Text style={styles.cardTitle}>{t('this_week')}</Text>
              <View style={styles.week}>
                {week.map((day) => {
                  const count = readOn(progress, day);
                  const met = count >= dailyGoal;
                  const [y, m, d] = day.split('-').map(Number);
                  return (
                    <View key={day} style={styles.weekDay}>
                      <View style={[styles.dot, count > 0 && styles.dotPartial, met && styles.dotMet]}>
                        {met ? (
                          <Icon name="check" size={15} color={Colors.onAccent} />
                        ) : (
                          count > 0 && <Text style={styles.dotCount}>{count}</Text>
                        )}
                      </View>
                      <Text style={[styles.weekLabel, day === today && styles.weekToday]}>
                        {weekdayFormat.format(new Date(y, m - 1, d)).toUpperCase()}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            <PlansEntry />

            <View style={styles.grid}>
              <Stat icon="flame" tint="orange" value={streak} label={t('stat_streak')} />
              <Stat icon="star" tint="gold" value={progress.longestStreak} label={t('stat_best')} />
              <Stat icon="book" tint="blue" value={progress.versesRead} label={t('stat_verses')} />
              <Stat icon="snow" tint="teal" value={progress.streakFreezes} label={t('stat_freezes')} />
            </View>
            <Text style={styles.caption}>{t('freeze_hint')}</Text>
          </View>
        ) : (
          <View style={styles.column}>
            <View style={styles.badges}>
              {ACHIEVEMENTS.map((a) => {
                const done = a.earned(progress);
                const name = t(`ach_${a.id}` as TKey);
                return (
                  <View key={a.id} style={styles.badgeSlot}>
                    <PressableScale
                      style={styles.badgeTile}
                      accessibilityRole="button"
                      accessibilityLabel={`${name}. ${done ? t('badge_earned') : t('badge_progress', { n: Math.min(a.count(progress), a.target), target: a.target })}`}
                      accessibilityHint={t('badge_open')}
                      onPress={() => router.push({ pathname: '/badge/[id]', params: { id: a.id } })}>
                      <Badge id={a.id} earned={done} size={84} />
                      <Text style={[styles.badgeName, !done && styles.badgeNameLocked]} numberOfLines={2}>
                        {name}
                      </Text>
                      {!done && (
                        <Text style={styles.badgeCount}>
                          {t('badge_progress', { n: Math.min(a.count(progress), a.target), target: a.target })}
                        </Text>
                      )}
                    </PressableScale>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ icon, tint, value, label }: { icon: IconName; tint: Tint; value: number; label: string }) {
  return (
    <View style={[styles.card, styles.stat]}>
      <View style={[styles.iconBadge, { backgroundColor: Tints[tint].bg }]}>
        <Icon name={icon} size={18} color={Tints[tint].ink} />
      </View>
      <View style={styles.statText}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel} numberOfLines={2}>
          {label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  // Pinned: the title, the way to settings and the two tabs never scroll away.
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.hairline,
    zIndex: 1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  more: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    boxShadow: CardShadow,
  },
  content: { paddingHorizontal: 20, paddingTop: Spacing.three, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  heading: { fontFamily: Fonts.serif, fontSize: 32, lineHeight: 38, letterSpacing: -0.5, color: Colors.text },
  caption: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Colors.textSecondary, fontVariant: ['tabular-nums'] },

  hero: {
    padding: Spacing.four,
    borderRadius: 28,
    gap: Spacing.two,
    backgroundColor: '#FDF4E3',
    backgroundImage: Gradients.level,
    boxShadow: '0 0 0 1px rgba(138,90,18,0.10), 0 1px 2px rgba(138,90,18,0.05), 0 10px 24px rgba(138,90,18,0.08)',
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  levelBadge: { height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center', backgroundColor: 'rgba(138,90,18,0.12)' },
  levelBadgeText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  heroXp: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.textSecondary },
  heroTitle: { marginTop: Spacing.two, fontFamily: Fonts.serif, fontSize: 44, lineHeight: 48, letterSpacing: -1, color: Colors.text },
  heroTrack: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(138,90,18,0.14)', marginTop: Spacing.two },
  heroFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: Colors.accent },
  heroCaption: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'], color: Colors.textSecondary },

  card: { padding: 20, borderRadius: 24, backgroundColor: Colors.surface, boxShadow: CardShadow, gap: 12 },
  cardTitle: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  todayTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  todayText: { flex: 1, gap: 2 },
  todayCount: {
    fontFamily: Fonts.sans,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
    color: Colors.text,
  },
  badge: { minWidth: 36, height: 36, paddingHorizontal: 12, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.textSecondary },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: Colors.sunken },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: Tints.green.ink },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.hairline, marginVertical: 4 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: 6 },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.sunken },
  dotPartial: { backgroundColor: Tints.green.bg },
  dotMet: { backgroundColor: Tints.green.ink },
  dotCount: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'], color: Tints.green.ink },
  weekLabel: { fontFamily: Fonts.sans, fontSize: 11, fontWeight: '600', color: Colors.textTertiary },
  weekToday: { color: Colors.text, fontWeight: '800' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { flexGrow: 1, flexBasis: '45%', padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  statText: { flex: 1 },
  iconBadge: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  statValue: {
    fontFamily: Fonts.sans,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    color: Colors.text,
  },
  statLabel: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 16, color: Colors.textSecondary },

  // Three badges to a row; each opens its own page.
  badges: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 12 },
  badgeSlot: { width: '33.333%', paddingHorizontal: 6 },
  badgeTile: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  badgeName: { marginTop: 4, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 17, fontWeight: '600', textAlign: 'center', color: Colors.text },
  badgeNameLocked: { color: Colors.textSecondary },
  badgeCount: { fontFamily: Fonts.sans, fontSize: 12, fontVariant: ['tabular-nums'], color: Colors.textTertiary },

  segments: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: Colors.sunken },
  segmentSlot: { flex: 1 },
  segment: { minHeight: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  segmentSelected: { backgroundColor: Colors.surface, boxShadow: '0 1px 3px rgba(37,50,58,0.12)' },
  segmentLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', color: Colors.textSecondary },
  segmentLabelSelected: { color: Colors.text },
});
