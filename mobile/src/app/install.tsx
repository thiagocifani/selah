import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { CardShadow, Colors, Fonts, MaxContentWidth, Spacing, Tints } from '@/constants/theme';
import type { TKey } from '@/i18n';
import { canPromptInstall, installed, installPlatform, onInstallOffer, promptInstall } from '@/lib/install';
import { useStore } from '@/lib/store';

const STEPS: Record<'ios' | 'android', TKey[]> = {
  ios: ['install_ios_1', 'install_ios_2', 'install_ios_3'],
  android: ['install_android_1', 'install_android_2'],
};

/**
 * How to put Selah on the home screen. Where the browser can install it (Chrome on Android)
 * there is one button; elsewhere, the steps for that phone. The landing page links here.
 */
export default function InstallScreen() {
  const { t } = useStore();
  const insets = useSafeAreaInsets();
  // Re-read the browser's state whenever its install offer arrives or the app gets installed.
  const [, refresh] = useState(0);
  useEffect(() => onInstallOffer(() => refresh((n) => n + 1)), []);

  const done = installed();
  const direct = canPromptInstall();
  const platform = installPlatform();
  const steps = STEPS[platform === 'ios' ? 'ios' : 'android'];

  return (
    <View style={styles.screen}>
      <SheetHeader title="Selah" closeLabel={t('close')} onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <View style={styles.mark}>
            <Icon name="download" size={26} color={Tints.green.ink} />
          </View>
          <Text style={styles.title}>{t('install_title')}</Text>
          <Text style={styles.body}>{t(done ? 'install_done' : 'install_body')}</Text>

          {!done &&
            (direct ? (
              <PrimaryButton label={t('install_button')} onPress={() => promptInstall()} />
            ) : (
              <View style={styles.card}>
                {steps.map((key, index) => (
                  <View key={key} style={styles.step}>
                    <View style={styles.number}>
                      <Text style={styles.numberText}>{index + 1}</Text>
                    </View>
                    <Text style={styles.stepText}>{t(key)}</Text>
                  </View>
                ))}
              </View>
            ))}

          <View style={styles.soon}>
            <Text style={styles.soonText}>{t('install_soon')}</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: 20, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  mark: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Tints.green.bg,
    marginTop: Spacing.two,
  },
  title: { fontFamily: Fonts.serif, fontSize: 32, lineHeight: 38, letterSpacing: -0.5, color: Colors.text },
  body: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 24, color: Colors.textSecondary },
  card: { padding: 20, borderRadius: 24, gap: Spacing.three, backgroundColor: Colors.surface, boxShadow: CardShadow },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  number: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.sunken },
  numberText: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '700', color: Colors.text },
  stepText: { flex: 1, fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: Colors.text },
  soon: { padding: Spacing.three, borderRadius: 18, backgroundColor: Tints.gold.bg },
  soonText: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 21, color: Tints.gold.ink },
});
