import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PlanCard } from '@/components/plan-card';
import { PressableScale } from '@/components/pressable-scale';
import { ScreenHeader } from '@/components/screen-header';
import { CardShadow, Colors, Fonts, MaxContentWidth, Spacing, Tints } from '@/constants/theme';
import { PLANS } from '@/data/plans';
import { followed } from '@/lib/plans';
import { useStore } from '@/lib/store';

/** Every reading plan: the ones being followed first, then the rest, shortest first. */
export default function PlansScreen() {
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();
  const mine = followed(state.plans);
  const others = PLANS.filter((plan) => !mine.includes(plan.id));
  // Until the reader has followed a plan, point at the one that is easiest to finish.
  const starter = Object.keys(state.plans).length === 0 ? PLANS[0].id : null;

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('bible_title')} backLabel={t('back')} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <Text style={styles.heading}>{t('plans_title')}</Text>
          <Text style={styles.intro}>{t('plans_intro')}</Text>

          {mine.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>{t('plans_yours')}</Text>
              {mine.map((id) => {
                const plan = PLANS.find((p) => p.id === id);
                return plan ? <PlanCard key={id} plan={plan} run={state.plans[id]} /> : null;
              })}
            </>
          )}

          {others.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>{t(mine.length > 0 ? 'plans_others' : 'plans_all')}</Text>
              <View style={styles.card}>
                {others.map((plan, index) => (
                  <PressableScale
                    key={plan.id}
                    hitSlop={0}
                    style={[styles.row, index > 0 && styles.rowRule]}
                    onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}>
                    <View style={[styles.iconBadge, { backgroundColor: Tints[plan.tint].bg }]}>
                      <Icon name={plan.icon} size={18} color={Tints[plan.tint].ink} />
                    </View>
                    <View style={styles.rowText}>
                      <Text style={styles.rowTitle}>{t(plan.title)}</Text>
                      <Text style={styles.rowBody}>{t(plan.body)}</Text>
                      <View style={styles.rowMeta}>
                        <Text style={styles.rowCount}>{t('chapters_count', { n: plan.chapters.length })}</Text>
                        {plan.id === starter && (
                          <View style={styles.tag}>
                            <Text style={styles.tagLabel}>{t('plan_starter')}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                    <Icon name="chevron" size={16} color={Colors.textTertiary} />
                  </PressableScale>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 20, paddingTop: Spacing.three, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: 12 },
  heading: { fontFamily: Fonts.serif, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, color: Colors.text },
  intro: { marginTop: -4, fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, color: Colors.textSecondary },
  sectionTitle: {
    marginTop: Spacing.three,
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: Colors.textSecondary,
  },
  card: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 24, backgroundColor: Colors.surface, boxShadow: CardShadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.hairline },
  iconBadge: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: Colors.text },
  rowBody: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 18, color: Colors.textSecondary },
  rowMeta: { marginTop: 4, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  rowCount: { fontFamily: Fonts.sans, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'], color: Colors.textTertiary },
  tag: { height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: 'center', backgroundColor: Tints.green.bg },
  tagLabel: { fontFamily: Fonts.sans, fontSize: 11, fontWeight: '700', color: Tints.green.ink },
});
