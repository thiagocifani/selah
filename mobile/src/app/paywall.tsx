import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, Gradients, MaxContentWidth, Spacing } from '@/constants/theme';
import { PRICE, type TKey } from '@/i18n';
import { accessStatus } from '@/lib/entitlement';
import { purchases } from '@/lib/purchases';
import { useStore } from '@/lib/store';

const BENEFITS: TKey[] = ['benefit_1', 'benefit_2', 'benefit_3', 'benefit_4'];

export default function PaywallScreen() {
  const { state, actions, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const status = accessStatus(state.entitlement, now);
  const price = PRICE[state.locale];
  const active = status === 'trial' || status === 'subscribed';
  const trialAvailable = status === 'none';

  const purchase = async () => {
    setBusy(true);
    try {
      await (trialAvailable ? actions.startTrial() : actions.subscribe());
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('premium')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <Text style={styles.title}>{t('paywall_title')}</Text>
          <Text style={styles.sub}>{t('paywall_sub')}</Text>

          <View style={styles.benefits}>
            {BENEFITS.map((key) => (
              <View key={key} style={styles.benefit}>
                <View style={styles.check}>
                  <Icon name="check" size={14} color={Colors.onAccent} />
                </View>
                <Text style={styles.benefitText}>{t(key)}</Text>
              </View>
            ))}
          </View>

          {active ? (
            <Text style={styles.terms}>{t('paywall_active')}</Text>
          ) : (
            <>
              <PrimaryButton
                label={trialAvailable ? t('paywall_trial_cta') : t('paywall_subscribe_cta', { price })}
                disabled={busy}
                onPress={purchase}
              />
              <Text style={styles.terms}>
                {t(trialAvailable ? 'paywall_trial_terms' : 'paywall_subscribe_terms', { price })}
              </Text>
              <PressableScale style={styles.secondary} disabled={busy} onPress={actions.restore}>
                <Text style={styles.secondaryLabel}>{t('restore')}</Text>
              </PressableScale>
            </>
          )}
          {purchases.isDemo && <Text style={styles.demo}>{t('paywall_demo')}</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background, backgroundImage: Gradients.sheet },
  content: { paddingHorizontal: Spacing.four, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  title: { fontFamily: Fonts.serif, fontSize: 36, lineHeight: 42, letterSpacing: -0.6, color: Colors.text },
  sub: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, color: Colors.textSecondary },
  benefits: { gap: Spacing.three, paddingVertical: Spacing.three },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
  },
  benefitText: { flex: 1, fontFamily: Fonts.sans, fontSize: 16, lineHeight: 22, color: Colors.text },
  terms: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, textAlign: 'center', color: Colors.textSecondary },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', color: Colors.textSecondary },
  demo: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, textAlign: 'center', color: Colors.textTertiary },
});
