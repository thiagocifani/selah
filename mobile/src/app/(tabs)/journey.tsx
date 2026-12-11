import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { BottomTabInset, Colors, Fonts, Gradients, MaxContentWidth, Ring, RingAccent, Spacing } from '@/constants/theme';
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

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.four, paddingBottom: insets.bottom + BottomTabInset + Spacing.five },
      ]}>
      <View style={styles.column}>
        <Text style={styles.heading}>{t('journey_title')}</Text>

        <View style={[styles.card, styles.hero]}>
          <View style={styles.heroTop}>
            <Text style={styles.eyebrow}>{t('level', { n: level })}</Text>
            <Text style={styles.xp}>{progress.xp} XP</Text>
          </View>
          <Text style={styles.levelTitle}>{t(`title_${titleIndex(level)}` as TKey)}</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${levelProgress(progress.xp) * 100}%` }]} />
          </View>
          <Text style={styles.caption}>
            {t('xp_to_next', { n: xpForLevel(level + 1) - progress.xp, level: level + 1 })}
          </Text>
        </View>

        <View style={styles.grid}>
          <Stat icon="flame" tint={Colors.flame} value={effectiveStreak(progress, today)} label={t('stat_streak')} />
          <Stat icon="star" tint={Colors.accent} value={progress.longestStreak} label={t('stat_best')} />
          <Stat icon="book" tint={Colors.text} value={progress.versesRead} label={t('stat_verses')} />
          <Stat icon="snow" tint="#3E86B8" value={progress.streakFreezes} label={t('stat_freezes')} />
        </View>
        <Text style={styles.caption}>{t('freeze_hint')}</Text>

        <Text style={styles.sectionTitle}>{t('this_week')}</Text>
        <View style={[styles.card, styles.week]}>
          {week.map((day) => {
            const count = readOn(progress, day);
            const met = count >= dailyGoal;
            const [y, m, d] = day.split('-').map(Number);
            return (
              <View key={day} style={styles.weekDay}>
                <View style={[styles.dot, count > 0 && styles.dotPartial, met && styles.dotMet]}>
                  {met && <Icon name="check" size={14} color={Colors.onAccent} />}
                </View>
                <Text style={[styles.weekLabel, day === today && styles.weekToday]}>
                  {weekdayFormat.format(new Date(y, m - 1, d)).toUpperCase()}
                </Text>
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>{t('achievements')}</Text>
        <View style={styles.chips}>
          {ACHIEVEMENTS.map((a) => {
            const earned = a.earned(progress);
            return (
              <View key={a.id} style={[styles.chip, earned && styles.chipEarned]}>
                <Icon name={earned ? 'star' : 'lock'} size={13} color={earned ? Colors.accent : Colors.textTertiary} />
                <Text style={[styles.chipLabel, earned && styles.chipLabelEarned]}>{t(`ach_${a.id}` as TKey)}</Text>
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>{t('premium')}</Text>
        <View style={[styles.card, styles.premium]}>
          <Text style={styles.body}>{premiumText}</Text>
          <PressableScale style={styles.premiumButton} onPress={() => router.push('/paywall')}>
            <Text style={styles.premiumButtonLabel}>
              {status === 'none' ? t('premium_cta_none') : status === 'expired' ? t('premium_cta_expired') : t('manage')}
            </Text>
          </PressableScale>
        </View>

        {apiConfigured && (
          <>
            <Text style={styles.sectionTitle}>{t('account')}</Text>
            <View style={[styles.card, styles.premium]}>
              <Text style={styles.body}>
                {state.email ? t('account_card_in', { email: state.email }) : t('account_card_out_body')}
              </Text>
              <PressableScale style={styles.premiumButton} onPress={() => router.push('/account')}>
                <Text style={styles.premiumButtonLabel}>{state.email ? t('account_manage') : t('account_open')}</Text>
              </PressableScale>
            </View>
          </>
        )}

        {notificationsSupported && (
          <>
            <Text style={styles.sectionTitle}>{t('notif_section')}</Text>
            <View style={[styles.card, styles.premium]}>
              <Text style={styles.body}>
                {t(notifDenied ? 'notif_denied' : state.notifications ? 'notif_on_body' : 'notif_off_body')}
              </Text>
              <PressableScale style={styles.premiumButton} accessibilityRole="button" onPress={toggleNotifications}>
                <Text style={styles.premiumButtonLabel}>{t(state.notifications ? 'notif_turn_off' : 'notif_turn_on')}</Text>
              </PressableScale>
            </View>
          </>
        )}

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

function Stat({ icon, tint, value, label }: { icon: IconName; tint: string; value: number; label: string }) {
  return (
    <View style={[styles.card, styles.stat]}>
      <Icon name={icon} size={20} color={tint} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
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
  content: { paddingHorizontal: Spacing.four, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  heading: { fontFamily: Fonts.serif, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, color: Colors.text },
  sectionTitle: {
    marginTop: Spacing.three,
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  card: { padding: 20, borderRadius: 24, backgroundColor: Colors.surface, boxShadow: Ring, gap: Spacing.two },
  hero: { padding: Spacing.four, backgroundImage: Gradients.hero, boxShadow: RingAccent },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  xp: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.textSecondary },
  premium: { backgroundImage: Gradients.hero, boxShadow: RingAccent },
  eyebrow: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  levelTitle: { fontFamily: Fonts.serif, fontSize: 40, lineHeight: 46, letterSpacing: -0.8, color: Colors.text },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: Colors.overlay, marginTop: Spacing.one },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: Colors.accent },
  caption: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Colors.textSecondary, fontVariant: ['tabular-nums'] },
  body: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: Colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { flexGrow: 1, flexBasis: '45%', gap: Spacing.one },
  statValue: {
    fontFamily: Fonts.sans,
    fontSize: 34,
    fontWeight: '600',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    color: Colors.text,
    marginTop: Spacing.one,
  },
  statLabel: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.textSecondary },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: Spacing.two },
  dot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.overlay,
  },
  dotPartial: { backgroundColor: 'rgba(138,90,18,0.30)' },
  dotMet: { backgroundColor: Colors.accent },
  weekLabel: { fontFamily: Fonts.sans, fontSize: 12, fontWeight: '600', color: Colors.textTertiary },
  weekToday: { color: Colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  chipEarned: { backgroundColor: Colors.accentSoft, boxShadow: RingAccent },
  chipLabel: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '600', color: Colors.textTertiary },
  chipLabelEarned: { color: Colors.text },
  premiumButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    justifyContent: 'center',
    backgroundColor: Colors.overlay,
    marginTop: Spacing.one,
  },
  premiumButtonLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '500', color: Colors.text },
  segments: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  segmentSlot: { flex: 1 },
  segment: {
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSelected: { backgroundColor: Colors.surfaceRaised, boxShadow: `${Ring}, 0 1px 3px rgba(0,0,0,0.08)` },
  segmentLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', color: Colors.textSecondary },
  segmentLabelSelected: { color: Colors.text },
});
