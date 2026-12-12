import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { SheetHeader } from '@/components/sheet-header';
import { CardShadow, Colors, Fonts, MaxContentWidth, Spacing, type Tint, Tints } from '@/constants/theme';
import { LOCALE_NAMES, LOCALES, TRANSLATION_NAMES, type TKey } from '@/i18n';
import { apiConfigured } from '@/lib/api';
import { accessStatus, trialDaysLeft } from '@/lib/entitlement';
import { GOAL_OPTIONS } from '@/lib/game';
import { installable } from '@/lib/install';
import { notificationsNeedInstall, notificationsSupported } from '@/lib/notifications';
import { useStore } from '@/lib/store';

const select = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync();
};

/** Everything the reader can change, kept off the Journey screen so that one only shows progress. */
export default function SettingsScreen() {
  const { state, actions, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const [notifDenied, setNotifDenied] = useState(false);
  const toggleNotifications = async () => setNotifDenied(!(await actions.setNotifications(!state.notifications)));
  const { dailyGoal, locale, entitlement } = state;

  const status = accessStatus(entitlement, now);
  const premiumText =
    status === 'trial' ? t('premium_trial', { n: trialDaysLeft(entitlement, now) }) : t(`premium_${status}` as TKey);

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('settings')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <View style={[styles.card, styles.rows]}>
            {installable() && (
              <Row
                icon="download"
                tint="green"
                title={t('install_row')}
                body={t('install_row_body')}
                onPress={() => router.push('/install')}
              />
            )}
            <Row icon="star" tint="gold" title={t('premium')} body={premiumText} onPress={() => router.push('/paywall')} />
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
                body={t(
                  notifDenied
                    ? Platform.OS === 'web'
                      ? 'notif_denied_web'
                      : 'notif_denied'
                    : state.notifications
                      ? 'notif_on_body'
                      : 'notif_off_body',
                )}
                trailing={t(state.notifications ? 'on' : 'off')}
                trailingOn={state.notifications}
                accessibilityLabel={t(state.notifications ? 'notif_turn_off' : 'notif_turn_on')}
                onPress={toggleNotifications}
              />
            )}
            {/* Safari on an iPhone has no notifications until the app is on the Home Screen: say how. */}
            {notificationsNeedInstall && (
              <View style={styles.row} accessible accessibilityLabel={`${t('notif_section')}. ${t('notif_install')}`}>
                <View style={[styles.iconBadge, { backgroundColor: Tints.purple.bg }]}>
                  <Icon name="bell" size={18} color={Tints.purple.ink} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{t('notif_section')}</Text>
                  <Text style={styles.rowBody}>{t('notif_install')}</Text>
                </View>
              </View>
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
              <Segment key={code} label={LOCALE_NAMES[code]} selected={code === locale} onPress={() => actions.setLocale(code)} />
            ))}
          </View>
          <Text style={styles.caption}>{TRANSLATION_NAMES[locale]}</Text>
        </View>
      </ScrollView>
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
  card: { padding: 20, borderRadius: 24, backgroundColor: Colors.surface, boxShadow: CardShadow, gap: 12 },
  iconBadge: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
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
