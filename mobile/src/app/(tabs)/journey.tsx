import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { BottomTabInset, CardShadow, Colors, Fonts, Gradients, MaxContentWidth, Spacing, type Tint, Tints } from '@/constants/theme';
import { LOCALE_NAMES, LOCALES, TRANSLATION_NAMES, type TKey } from '@/i18n';
import { apiConfigured } from '@/lib/api';
import { accessStatus, trialDaysLeft } from '@/lib/entitlement';
import {
  ACHIEVEMENTS,
  addDays,
  dayKey,
  effectiveStreak,
  GOAL_OPTIONS,
  levelForXp,
  levelProgress,
  readOn,
  titleIndex,
  xpForLevel,
} from '@/lib/game';
import { notificationsSupported } from '@/lib/notifications';
import { useStore } from '@/lib/store';

const select = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync();
};

export default function JourneyScreen() {
  const { state, actions, now, t } = useStore();
  const [notifDenied, setNotifDenied] = useState(false);
  const toggleNotifications = async () => setNotifDenied(!(await actions.setNotifications(!state.notifications)));
  const insets = useSafeAreaInsets();
  const { progress, dailyGoal, locale, entitlement } = state;

  const today = dayKey(new Date(now));
  const level = levelForXp(progress.xp);
  const status = accessStatus(entitlement, now);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });

  const premiumText =
    status === 'trial'
      ? t('premium_trial', { n: trialDaysLeft(entitlement, now) })
      : t(`premium_${status}` as TKey);

  const streak = effectiveStreak(progress, today);
  const readToday = Math.min(readOn(progress, today), dailyGoal);
  const goalMet = readToday >= dailyGoal;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + BottomTabInset + Spacing.five },
      ]}>
      <View style={styles.column}>
        <Text style={styles.heading}>{t('journey_title')}</Text>

        {/* Where the reader stands: the one dark card on the page. */}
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

        <View style={styles.grid}>
          <Stat icon="flame" tint="orange" value={streak} label={t('stat_streak')} />
          <Stat icon="star" tint="gold" value={progress.longestStreak} label={t('stat_best')} />
          <Stat icon="book" tint="blue" value={progress.versesRead} label={t('stat_verses')} />
          <Stat icon="snow" tint="teal" value={progress.streakFreezes} label={t('stat_freezes')} />
        </View>
        <Text style={styles.caption}>{t('freeze_hint')}</Text>

        <Text style={styles.sectionTitle}>{t('achievements')}</Text>
        <View style={styles.chips}>
          {ACHIEVEMENTS.map((a) => {
            const earned = a.earned(progress);
            return (
              <View key={a.id} style={[styles.chip, earned && styles.chipEarned]}>
                <Icon name={earned ? 'star' : 'lock'} size={13} color={earned ? Tints.gold.ink : Colors.textTertiary} />
                <Text style={[styles.chipLabel, earned && styles.chipLabelEarned]}>{t(`ach_${a.id}` as TKey)}</Text>
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>{t('settings')}</Text>
        <View style={[styles.card, styles.rows]}>
          <Row
            icon="star"
            tint="gold"
            title={t('premium')}
            body={premiumText}
            onPress={() => router.push('/paywall')}
          />
          {apiConfigured && (
            <Row
              icon="person"
              tint="blue"
              title={t('account')}
              body={state.email ? t('account_card_in', { email: state.email }) : t('account_card_out_body')}
              onPress={() => router.push('/account')}
            />
          )}
          {notificationsSupported && (
            <Row
              icon="bell"
              tint="purple"
              title={t('notif_section')}
              body={t(notifDenied ? 'notif_denied' : state.notifications ? 'notif_on_body' : 'notif_off_body')}
              trailing={t(state.notifications ? 'on' : 'off')}
              trailingOn={state.notifications}
              accessibilityLabel={t(state.notifications ? 'notif_turn_off' : 'notif_turn_on')}
              onPress={toggleNotifications}
            />
          )}
        </View>

        <Text style={styles.sectionTitle}>{t('daily_goal')}</Text>
        <View style={styles.segments}>
          {GOAL_OPTIONS.map((goal) => (
            <Segment
              key={goal}
              label={String(goal)}
              selected={goal === dailyGoal}
              accessibilityLabel={t('verses_per_day', { n: goal })}
              onPress={() => actions.setDailyGoal(goal)}
            />
          ))}
        </View>

        <Text style={styles.sectionTitle}>{t('language')}</Text>
        <View style={styles.segments}>
          {LOCALES.map((code) => (
            <Segment
              key={code}
              label={LOCALE_NAMES[code]}
              selected={code === locale}
              onPress={() => actions.setLocale(code)}
            />
          ))}
        </View>
        <Text style={styles.caption}>{TRANSLATION_NAMES[locale]}</Text>
      </View>
    </ScrollView>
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

/** One line of the settings card: what it is, how it stands, and where tapping leads. */
function Row(props: {
  icon: IconName;
  tint: Tint;
  title: string;
  body: string;
  /** A short state ("On") shown in place of the chevron. */
  trailing?: string;
  trailingOn?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.title}
      onPress={props.onPress}>
      <View style={[styles.iconBadge, { backgroundColor: Tints[props.tint].bg }]}>
        <Icon name={props.icon} size={18} color={Tints[props.tint].ink} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{props.title}</Text>
        <Text style={styles.rowBody}>{props.body}</Text>
      </View>
      {props.trailing ? (
        <View style={[styles.state, props.trailingOn && styles.stateOn]}>
          <Text style={[styles.stateLabel, props.trailingOn && styles.stateLabelOn]}>{props.trailing}</Text>
        </View>
      ) : (
        <Icon name="chevron" size={16} color={Colors.textTertiary} />
      )}
    </PressableScale>
  );
}

function Segment(props: { label: string; selected: boolean; accessibilityLabel?: string; onPress: () => void }) {
  return (
    <View style={styles.segmentSlot}>
      <PressableScale
        style={[styles.segment, props.selected && styles.segmentSelected]}
        accessibilityLabel={props.accessibilityLabel}
        accessibilityState={{ selected: props.selected }}
        onPress={() => {
          if (!props.selected) select();
          props.onPress();
        }}>
        <Text style={[styles.segmentLabel, props.selected && styles.segmentLabelSelected]}>{props.label}</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 20, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  heading: { fontFamily: Fonts.serif, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, color: Colors.text },
  sectionTitle: {
    marginTop: Spacing.three,
    marginBottom: -4,
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: Colors.textSecondary,
  },
  caption: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Colors.textSecondary, fontVariant: ['tabular-nums'] },

  hero: {
    padding: Spacing.four,
    borderRadius: 28,
    gap: Spacing.two,
    backgroundColor: Colors.ink,
    backgroundImage: Gradients.ink,
    boxShadow: '0 12px 28px rgba(31,42,49,0.22)',
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  levelBadge: { height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center', backgroundColor: 'rgba(224,172,74,0.18)' },
  levelBadgeText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: Colors.gold,
  },
  heroXp: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], color: 'rgba(255,255,255,0.78)' },
  heroTitle: { marginTop: Spacing.two, fontFamily: Fonts.serif, fontSize: 44, lineHeight: 48, letterSpacing: -1, color: '#FFFFFF' },
  heroTrack: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.14)', marginTop: Spacing.two },
  heroFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: Colors.gold },
  heroCaption: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'], color: 'rgba(255,255,255,0.72)' },

  card: { padding: 20, borderRadius: 24, backgroundColor: Colors.surface, boxShadow: CardShadow, gap: 12 },
  cardTitle: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  todayTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  todayText: { flex: 1, gap: 2 },
  todayCount: { fontFamily: Fonts.sans, fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.3, fontVariant: ['tabular-nums'], color: Colors.text },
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

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: Colors.sunken,
  },
  chipEarned: { backgroundColor: Tints.gold.bg },
  chipLabel: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '600', color: Colors.textTertiary },
  chipLabelEarned: { color: Tints.gold.ink },

  rows: { paddingVertical: 6, paddingHorizontal: 16, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: Colors.text },
  rowBody: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 18, color: Colors.textSecondary },
  state: { height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center', backgroundColor: Colors.sunken },
  stateOn: { backgroundColor: Tints.green.bg },
  stateLabel: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  stateLabelOn: { color: Tints.green.ink },

  segments: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: Colors.sunken },
  segmentSlot: { flex: 1 },
  segment: { minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  segmentSelected: { backgroundColor: Colors.surface, boxShadow: '0 1px 3px rgba(37,50,58,0.12)' },
  segmentLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', color: Colors.textSecondary },
  segmentLabelSelected: { color: Colors.text },
});
