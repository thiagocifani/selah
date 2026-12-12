import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, Gradients, MaxContentWidth, Ring, Spacing, Tints } from '@/constants/theme';
import { PRICE, type TKey } from '@/i18n';
import { privacyUrl } from '@/lib/api';
import { accessStatus } from '@/lib/entitlement';
import { type Offer, type PlanId, purchases } from '@/lib/purchases';
import { useStore } from '@/lib/store';

const BENEFITS: TKey[] = ['benefit_1', 'benefit_2', 'benefit_3', 'benefit_4'];

// Apple's standard licence agreement, which App Store subscriptions fall under unless the app publishes its own.
const APPLE_TERMS = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export default function PaywallScreen() {
  const { state, actions, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<TKey | null>(null);
  // undefined while the store is being asked, null when it could not be reached.
  const [offer, setOffer] = useState<Offer | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const status = accessStatus(state.entitlement, now);
  const active = status === 'trial' || status === 'subscribed';
  // The reader's pick; until they pick, the first plan on offer (the yearly one when there is one).
  const [choice, setChoice] = useState<PlanId | null>(null);
  const plan = offer?.find((option) => option.id === choice) ?? offer?.[0];
  const trialAvailable = status === 'none' && plan?.trial === true;
  const period = t(plan?.id === 'annual' ? 'period_year' : 'period_month');
  const demoPrices = PRICE[state.locale];
  const privacy = privacyUrl(state.locale);
  // Back from Stripe's payment page: "success" until the server has heard from Stripe too.
  const { checkout } = useLocalSearchParams<{ checkout?: string }>();
  const [slow, setSlow] = useState(false);
  const confirming = checkout === 'success' && !active ? (slow ? 'slow' : 'waiting') : null;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    if (checkout !== 'success' || active) return;
    let cancelled = false;
    (async () => {
      // Stripe tells the server within a few seconds; ask until it has, for half a minute.
      for (let attempt = 0; attempt < 15 && !cancelled; attempt += 1) {
        await actions.refreshPurchases();
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      if (!cancelled) setSlow(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [checkout, active, actions]);

  const manage = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await purchases.manage?.();
    } catch {
      setProblem('paywall_store_unavailable');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    purchases.offer(demoPrices).then((next) => {
      // An offer with nothing in it is the same as no offer: there is nothing to sell.
      if (!cancelled) setOffer(next && next.length > 0 ? next : null);
    });
    return () => {
      cancelled = true;
    };
  }, [demoPrices, attempt]);

  const purchase = async () => {
    setBusy(true);
    setProblem(null);
    try {
      // False means the buyer closed the store sheet: stay here, say nothing.
      if (!plan) return;
      if (await (trialAvailable ? actions.startTrial(plan.id) : actions.subscribe(plan.id))) {
        if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.back();
      }
    } catch {
      setProblem('paywall_error');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    setProblem(null);
    try {
      if (await actions.restore()) router.back();
      else setProblem('paywall_restore_none');
    } catch {
      setProblem('paywall_store_unavailable');
    } finally {
      setBusy(false);
    }
  };

  const terms: TKey = trialAvailable ? 'paywall_trial_terms' : status === 'none' ? 'paywall_plain_terms' : 'paywall_subscribe_terms';

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('premium')} closeLabel={t('close')} onClose={close} />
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
            <>
              <Text style={styles.terms}>{t('paywall_active')}</Text>
              {purchases.manage && !purchases.isDemo && (
                <PressableScale style={styles.secondary} disabled={busy} accessibilityRole="button" onPress={manage}>
                  <Text style={styles.secondaryLabel}>{t('paywall_manage')}</Text>
                </PressableScale>
              )}
              {problem && <Text style={styles.problem}>{t(problem)}</Text>}
            </>
          ) : confirming ? (
            <View style={styles.waiting}>
              {confirming === 'waiting' && <ActivityIndicator color={Colors.accent} />}
              <Text style={styles.terms}>{t(confirming === 'waiting' ? 'paywall_confirming' : 'paywall_confirm_slow')}</Text>
            </View>
          ) : offer === undefined ? (
            <View style={styles.waiting}>
              <ActivityIndicator color={Colors.accent} />
            </View>
          ) : offer === null || !plan ? (
            <>
              <Text style={styles.terms}>{t('paywall_store_unavailable')}</Text>
              <PrimaryButton
                label={t('retry')}
                onPress={() => {
                  setOffer(undefined);
                  setAttempt((n) => n + 1);
                }}
              />
            </>
          ) : (
            <>
              {offer.length > 1 && (
                <View style={styles.plans} accessibilityRole="radiogroup">
                  {offer.map((option) => {
                    const selected = option.id === plan.id;
                    const yearly = option.id === 'annual';
                    return (
                      <PressableScale
                        key={option.id}
                        style={[styles.plan, selected && styles.planOn]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        disabled={busy}
                        onPress={() => setChoice(option.id)}>
                        <View style={[styles.radio, selected && styles.radioOn]}>
                          {selected && <Icon name="check" size={13} color={Colors.onAccent} />}
                        </View>
                        <View style={styles.planText}>
                          <View style={styles.planTop}>
                            <Text style={styles.planName}>{t(yearly ? 'plan_annual' : 'plan_monthly')}</Text>
                            {option.saving !== undefined && (
                              <View style={styles.saving}>
                                <Text style={styles.savingText}>{t('plan_save', { n: option.saving })}</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.planPrice}>
                            {option.price}/{t(yearly ? 'period_year' : 'period_month')}
                            {option.perMonth ? ` · ${t('plan_equals', { price: option.perMonth })}` : ''}
                          </Text>
                        </View>
                      </PressableScale>
                    );
                  })}
                </View>
              )}
              <PrimaryButton
                label={trialAvailable ? t('paywall_trial_cta') : t('paywall_subscribe_cta', { price: plan.price, period })}
                disabled={busy}
                onPress={purchase}
              />
              <Text style={styles.terms}>
                {t(terms, { price: plan.price, period })}
                {!purchases.isDemo && ` ${t(Platform.OS === 'web' ? 'paywall_renews_web' : 'paywall_renews', { period })}`}
              </Text>
              {problem && (
                <Text style={styles.problem} accessibilityLiveRegion="polite">
                  {t(problem)}
                </Text>
              )}
              <PressableScale style={styles.secondary} disabled={busy} accessibilityRole="button" onPress={restore}>
                <Text style={styles.secondaryLabel}>{t('restore')}</Text>
              </PressableScale>
            </>
          )}
          {purchases.isDemo && <Text style={styles.demo}>{t('paywall_demo')}</Text>}

          <View style={styles.legal}>
            {privacy && (
              <PressableScale style={styles.legalLink} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(privacy)}>
                <Text style={styles.legalLabel}>{t('privacy_policy')}</Text>
              </PressableScale>
            )}
            {Platform.OS === 'ios' && (
              <PressableScale
                style={styles.legalLink}
                accessibilityRole="link"
                onPress={() => WebBrowser.openBrowserAsync(APPLE_TERMS)}>
                <Text style={styles.legalLabel}>{t('terms_of_use')}</Text>
              </PressableScale>
            )}
          </View>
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
  problem: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, textAlign: 'center', color: Colors.flame },
  plans: { gap: 10 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 68,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  // The chosen plan gets the ink outline; nothing else on the card changes, so it does not jump.
  planOn: { boxShadow: `inset 0 0 0 2px ${Colors.text}` },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0 0 0 1.5px rgba(37,50,58,0.28)',
  },
  radioOn: { backgroundColor: Colors.text, boxShadow: 'none' },
  planText: { flex: 1, gap: 2 },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planName: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: Colors.text },
  planPrice: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'], color: Colors.textSecondary },
  saving: { height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: 'center', backgroundColor: Tints.green.bg },
  savingText: { fontFamily: Fonts.sans, fontSize: 12, fontWeight: '700', color: Tints.green.ink },
  waiting: { minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  legal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: Spacing.four },
  legalLink: { minHeight: 44, justifyContent: 'center' },
  legalLabel: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.textTertiary, textDecorationLine: 'underline' },
});
