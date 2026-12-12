import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { useFinishDate } from '@/components/plan-card';
import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { ScreenHeader } from '@/components/screen-header';
import { CardShadow, Colors, Fonts, MaxContentWidth, Spacing, Tints } from '@/constants/theme';
import { chapterRef, findPlan, parseChapter, type Plan } from '@/data/plans';
import { dayKey } from '@/lib/game';
import { PACE_OPTIONS, type PlanRun, planStatus, unread } from '@/lib/plans';
import { useStore } from '@/lib/store';

const select = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync();
};

const openChapter = (id: string) => {
  const { book, chapter } = parseChapter(id);
  router.push({ pathname: '/read/[book]/[chapter]', params: { book: String(book), chapter: String(chapter) } });
};

/** How many chapters of the plan to list under "Up next". */
const AHEAD = 3;

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();
  const plan = findPlan(id);
  if (!plan) return null;
  const run = state.plans[plan.id];

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('plans_title')} backLabel={t('back')} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <View style={[styles.iconBadge, { backgroundColor: Tints[plan.tint].bg }]}>
            <Icon name={plan.icon} size={22} color={Tints[plan.tint].ink} />
          </View>
          <Text style={styles.heading}>{t(plan.title)}</Text>
          <Text style={styles.intro}>{t(plan.body)}</Text>
          {run && !run.removed ? <Following plan={plan} run={run} /> : <Offer plan={plan} />}
        </View>
      </ScrollView>
    </View>
  );
}

/** A plan not being followed: choose a goal, or none, and start. */
function Offer({ plan }: { plan: Plan }) {
  const { actions, t } = useStore();
  const [perDay, setPerDay] = useState(plan.pace);

  return (
    <>
      <Text style={styles.meta}>{t('chapters_count', { n: plan.chapters.length })}</Text>
      <Pace perDay={perDay} left={plan.chapters.length} dueToday={Math.min(perDay, plan.chapters.length)} onChange={setPerDay} />
      <View style={styles.action}>
        <PrimaryButton
          label={t('plan_start')}
          onPress={() => {
            if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            actions.startPlan(plan.id, perDay);
          }}
        />
      </View>
    </>
  );
}

/** A plan being followed: where the reader is, what to read now, and the goal. */
function Following({ plan, run }: { plan: Plan; run: PlanRun }) {
  const { state, actions, now, t } = useStore();
  const status = planStatus(run, plan.chapters, dayKey(new Date(now)));
  const finishDate = useFinishDate(status.daysLeft);
  const [confirmStop, setConfirmStop] = useState(false);
  useEffect(() => {
    if (!confirmStop) return;
    const timer = setTimeout(() => setConfirmStop(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmStop]);

  const hasGoal = run.perDay > 0;
  const goalMet = hasGoal && status.dueToday === 0;
  // With a goal still open, exactly what today asks; otherwise a short look ahead.
  const list = unread(run, plan.chapters, hasGoal && !goalMet ? status.dueToday : AHEAD);
  const ref = (chapterId: string) => chapterRef(chapterId, state.locale);

  const mark = (chapterId: string) => {
    const { book, chapter } = parseChapter(chapterId);
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    actions.markChapter(book, chapter);
  };

  const ends =
    status.daysLeft === null ? t('plan_no_deadline') : status.daysLeft === 0 ? t('plan_ends_today') : t('plan_ends', { date: finishDate ?? '' });

  return (
    <>
      <View style={styles.card}>
        <View style={styles.progressTop}>
          <Text style={styles.progressCount}>{t('plan_progress', { n: status.read, total: status.total })}</Text>
          <Text style={styles.progressPercent}>{Math.floor((status.read / status.total) * 100)}%</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(status.read / status.total) * 100}%` }]} />
        </View>
        {!status.finished && <Text style={styles.caption}>{ends}</Text>}
      </View>

      {status.finished ? (
        <View style={[styles.card, styles.done]}>
          <View style={styles.doneBadge}>
            <Icon name="check" size={20} color={Tints.green.ink} />
          </View>
          <Text style={styles.doneTitle}>{t('plan_finished')}</Text>
          <Text style={styles.doneBody}>{t('plan_finished_body', { n: status.total })}</Text>
        </View>
      ) : (
        <>
          {goalMet && (
            <View style={styles.banner}>
              <Icon name="check" size={16} color={Tints.green.ink} />
              <View style={styles.bannerText}>
                <Text style={styles.bannerTitle}>{t('plan_today_done')}</Text>
                <Text style={styles.bannerBody}>{t('plan_today_done_body')}</Text>
              </View>
            </View>
          )}
          <View style={styles.sectionRow}>
            <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>{hasGoal && !goalMet ? t('plan_today') : t('plan_next')}</Text>
            {hasGoal && !goalMet && (
              <Text style={styles.sectionCount}>{t('plan_today_count', { n: Math.min(status.readToday, run.perDay), goal: run.perDay })}</Text>
            )}
          </View>
          <View style={[styles.card, styles.rows]}>
            {list.map((chapterId, index) => (
              <View key={chapterId} style={[styles.row, index > 0 && styles.rowRule]}>
                <PressableScale style={styles.tick} accessibilityLabel={t('plan_mark', { ref: ref(chapterId) })} onPress={() => mark(chapterId)}>
                  <Icon name="circle" size={24} color={Colors.textTertiary} />
                </PressableScale>
                <View style={styles.rowSlot}>
                  <PressableScale
                    style={styles.rowMain}
                    hitSlop={0}
                    accessibilityLabel={t('plan_read', { ref: ref(chapterId) })}
                    onPress={() => openChapter(chapterId)}>
                    <Text style={styles.rowTitle}>{ref(chapterId)}</Text>
                    <Icon name="chevron" size={16} color={Colors.textTertiary} />
                  </PressableScale>
                </View>
              </View>
            ))}
          </View>
          <PrimaryButton label={t('plan_read', { ref: ref(list[0]) })} onPress={() => openChapter(list[0])} />

          <Pace perDay={run.perDay} left={status.left} dueToday={status.dueToday} onChange={(perDay) => actions.setPlanPace(plan.id, perDay)} />
        </>
      )}

      <View style={styles.footer}>
        {status.finished && <PrimaryButton label={t('plan_restart')} onPress={() => actions.startPlan(plan.id, run.perDay)} />}
        <PressableScale
          style={styles.stop}
          onPress={() => {
            if (!confirmStop) return setConfirmStop(true);
            actions.stopPlan(plan.id);
            if (router.canGoBack()) router.back();
            else router.replace('/plans');
          }}>
          <Text style={[styles.stopLabel, confirmStop && styles.stopConfirm]}>{t(confirmStop ? 'plan_stop_confirm' : 'plan_stop')}</Text>
        </PressableScale>
        <Text style={styles.hint}>{t('plan_stop_hint')}</Text>
      </View>
    </>
  );
}

/** The daily goal: none, or a number of chapters, with the day that pace ends on. */
function Pace(props: { perDay: number; left: number; dueToday: number; onChange: (perDay: number) => void }) {
  const { t } = useStore();
  const { perDay, left, dueToday } = props;
  const daysLeft = perDay > 0 && left > 0 ? Math.ceil((left - dueToday) / perDay) : null;
  const finishDate = useFinishDate(daysLeft);
  const paceLabel = (n: number) => (n === 0 ? t('plan_pace_none') : n === 1 ? t('plan_pace_one') : t('plan_pace_many', { n }));

  return (
    <>
      <Text style={styles.sectionTitle}>{t('plan_pace')}</Text>
      <View style={styles.segments}>
        {PACE_OPTIONS.map((option) => (
          <View key={option} style={option === 0 ? styles.segmentWide : styles.segmentSlot}>
            <PressableScale
              style={[styles.segment, option === perDay && styles.segmentSelected]}
              accessibilityLabel={paceLabel(option)}
              accessibilityState={{ selected: option === perDay }}
              onPress={() => {
                if (option !== perDay) select();
                props.onChange(option);
              }}>
              <Text style={[styles.segmentLabel, option === perDay && styles.segmentLabelSelected]}>
                {option === 0 ? t('plan_pace_none') : option}
              </Text>
            </PressableScale>
          </View>
        ))}
      </View>
      <Text style={styles.caption}>
        {perDay === 0
          ? t('plan_pace_none_hint')
          : `${paceLabel(perDay)} ${daysLeft === 0 ? `${t('plan_ends_today')}.` : t('plan_pace_ends', { date: finishDate ?? '' })}`}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 20, paddingTop: Spacing.three, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: 12 },
  iconBadge: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  heading: { marginTop: 4, fontFamily: Fonts.serif, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, color: Colors.text },
  intro: { marginTop: -4, fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, color: Colors.textSecondary },
  meta: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.textTertiary },
  caption: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'], color: Colors.textSecondary },
  action: { marginTop: Spacing.three },

  card: { padding: 20, borderRadius: 24, backgroundColor: Colors.surface, boxShadow: CardShadow, gap: 12 },
  progressTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.three },
  progressCount: { flex: 1, fontFamily: Fonts.sans, fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.3, fontVariant: ['tabular-nums'], color: Colors.text },
  progressPercent: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.accent },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: Colors.sunken },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: Colors.accent },

  sectionRow: { marginTop: Spacing.three, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sectionTitle: {
    marginTop: Spacing.three,
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: Colors.textSecondary,
  },
  sectionTitleInRow: { marginTop: 0 },
  sectionCount: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.text },

  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: Tints.green.bg },
  bannerText: { flex: 1, gap: 2 },
  bannerTitle: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '700', color: Tints.green.ink },
  bannerBody: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 18, color: Tints.green.ink },

  rows: { paddingVertical: 4, paddingLeft: 8, paddingRight: 16, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.hairline },
  tick: { width: 48, height: 56, alignItems: 'center', justifyContent: 'center' },
  // The pressable sizes to its content, so the slot is what stretches across the row.
  rowSlot: { flex: 1 },
  rowMain: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  rowTitle: { flex: 1, fontFamily: Fonts.serif, fontSize: 19, color: Colors.text },

  done: { alignItems: 'center', paddingVertical: Spacing.four, gap: 6 },
  doneBadge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: Tints.green.bg },
  doneTitle: { marginTop: 6, fontFamily: Fonts.serif, fontSize: 24, lineHeight: 30, color: Colors.text },
  doneBody: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 22, textAlign: 'center', color: Colors.textSecondary },

  segments: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: Colors.sunken },
  segmentSlot: { flex: 1 },
  segmentWide: { flex: 2 },
  segment: { minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  segmentSelected: { backgroundColor: Colors.surface, boxShadow: '0 1px 3px rgba(37,50,58,0.12)' },
  segmentLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.textSecondary },
  segmentLabelSelected: { color: Colors.text },

  footer: { marginTop: Spacing.four, gap: Spacing.two },
  stop: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  stopLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', color: Colors.textSecondary },
  stopConfirm: { color: Tints.coral.ink },
  hint: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, textAlign: 'center', color: Colors.textTertiary },
});
