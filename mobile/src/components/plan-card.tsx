import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { CardShadow, Colors, Fonts, Tints } from '@/constants/theme';
import { chapterRef, type Plan, PLANS } from '@/data/plans';
import { addDays, dayKey } from '@/lib/game';
import { followed, type PlanRun, planStatus, unread } from '@/lib/plans';
import { useStore } from '@/lib/store';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

/** The day a plan ends at its pace, as "14 Mar" (with the year when it is not this one); null with no goal or when finished. */
export function useFinishDate(daysLeft: number | null): string | null {
  const { state, now } = useStore();
  if (daysLeft === null) return null;
  const today = new Date(now);
  const [y, m, d] = addDays(dayKey(today), daysLeft).split('-').map(Number);
  const format: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
  if (y !== today.getFullYear()) format.year = 'numeric';
  return new Intl.DateTimeFormat(state.locale, format).format(new Date(y, m - 1, d));
}

/** A plan the reader follows: how far they are, and what today asks. Opens the plan. */
export function PlanCard({ plan, run }: { plan: Plan; run: PlanRun }) {
  const { state, now, t } = useStore();
  const status = planStatus(run, plan.chapters, dayKey(new Date(now)));
  const next = unread(run, plan.chapters, 1)[0];
  const goalMet = run.perDay > 0 && status.dueToday === 0 && !status.finished;

  const line = status.finished
    ? t('plan_finished')
    : run.perDay > 0
      ? goalMet
        ? t('plan_today_done')
        : `${t('plan_today_count', { n: Math.min(status.readToday, run.perDay), goal: run.perDay })} · ${chapterRef(next, state.locale)}`
      : `${t('plan_next')}: ${chapterRef(next, state.locale)}`;

  return (
    <PressableScale
      style={styles.card}
      accessibilityLabel={`${t(plan.title)}. ${t('plan_progress', { n: status.read, total: status.total })}. ${line}`}
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}>
      <View style={styles.top}>
        <View style={[styles.iconBadge, { backgroundColor: Tints[plan.tint].bg }]}>
          <Icon name={plan.icon} size={18} color={Tints[plan.tint].ink} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {t(plan.title)}
          </Text>
          <Text style={styles.caption}>{t('plan_progress', { n: status.read, total: status.total })}</Text>
        </View>
        <Icon name="chevron" size={16} color={Colors.textTertiary} />
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(status.read / status.total) * 100}%` }]} />
      </View>
      <View style={styles.bottom}>
        {(goalMet || status.finished) && <Icon name="check" size={14} color={Tints.green.ink} />}
        <Text style={[styles.line, (goalMet || status.finished) && styles.lineDone]} numberOfLines={1}>
          {line}
        </Text>
      </View>
    </PressableScale>
  );
}

/**
 * The way into reading plans from a tab: the plans being followed, then one row that leads to
 * all of them.
 */
export function PlansEntry() {
  const { state, t } = useStore();
  const mine = followed(state.plans)
    .map((id) => ({ plan: PLANS.find((p) => p.id === id), run: state.plans[id] }))
    .filter((entry): entry is { plan: Plan; run: PlanRun } => entry.plan !== undefined);

  return (
    <View style={styles.entry}>
      {mine.map(({ plan, run }) => (
        <PlanCard key={plan.id} plan={plan} run={run} />
      ))}
      <PressableScale style={[styles.card, styles.row]} onPress={() => router.push('/plans')}>
        <View style={[styles.iconBadge, { backgroundColor: Tints.gold.bg }]}>
          <Icon name="calendar" size={18} color={Tints.gold.ink} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title}>{t(mine.length > 0 ? 'plans_others' : 'plans_title')}</Text>
          <Text style={styles.caption}>{t('plans_card_body')}</Text>
        </View>
        <Icon name="chevron" size={16} color={Colors.textTertiary} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  entry: { gap: 12 },
  card: { padding: 16, borderRadius: 24, backgroundColor: Colors.surface, boxShadow: CardShadow, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconBadge: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: Colors.text },
  caption: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'], color: Colors.textSecondary },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: Colors.sunken },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: Colors.accent },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  line: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.text },
  lineDone: { color: Tints.green.ink },
});
