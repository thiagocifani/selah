import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { BUNDLED_STUDIES, type Study } from '@/data/studies';
import { findVerse, type Verse } from '@/data/verses';
import type { Locale, TKey } from '@/i18n';
import { fetchStudy } from '@/lib/api';
import { isPremium } from '@/lib/entitlement';
import { useStore } from '@/lib/store';

const LOCKED_SECTIONS: TKey[] = [
  'study_summary',
  'study_historical',
  'study_literary',
  'study_original',
  'study_cross',
  'study_questions',
];

export default function StudyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const verse = findVerse(id);
  const premium = isPremium(state.entitlement, now);

  if (!verse) return null;

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('study_title')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <Text style={styles.reference}>{verse.ref[state.locale]}</Text>
          <Text style={styles.verse}>{verse.text[state.locale]}</Text>
          <View style={styles.rule} />
          {premium ? (
            <StudyBody key={`${verse.id}-${state.locale}`} verse={verse} locale={state.locale} />
          ) : (
            <View style={styles.locked}>
              <Text style={styles.lockedTitle}>{t('study_locked_title')}</Text>
              <Text style={styles.paragraph}>{t('study_locked_body')}</Text>
              <View style={styles.lockedList}>
                {LOCKED_SECTIONS.map((key) => (
                  <View key={key} style={styles.lockedRow}>
                    <Icon name="lock" size={14} color={Colors.textTertiary} />
                    <Text style={styles.lockedLabel}>{t(key)}</Text>
                  </View>
                ))}
              </View>
              <PrimaryButton
                label={t(state.entitlement.trialStartedAt ? 'premium_cta_expired' : 'paywall_trial_cta')}
                onPress={() => router.push('/paywall')}
              />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function StudyBody({ verse, locale }: { verse: Verse; locale: Locale }) {
  const { t, actions } = useStore();
  const bundled = BUNDLED_STUDIES[verse.id]?.[locale];
  const [remote, setRemote] = useState<Study | 'loading' | 'failed' | 'locked'>('loading');

  useEffect(() => {
    if (bundled) return;
    let cancelled = false;
    (async () => {
      let result = await fetchStudy(verse, locale, () => cancelled);
      if (!result.ok && result.reason === 'premium_required') {
        // The server may not have heard of a trial started on this phone yet: tell it, ask once more.
        await actions.claimTrial();
        result = await fetchStudy(verse, locale, () => cancelled);
      }
      if (cancelled) return;
      setRemote(result.ok ? result.study : result.reason === 'premium_required' ? 'locked' : 'failed');
    })();
    return () => {
      cancelled = true;
    };
  }, [bundled, verse, locale, actions]);

  const study = bundled ?? remote;

  if (study === 'loading') {
    return (
      <View style={styles.status}>
        <ActivityIndicator color={Colors.accent} />
        <Text style={styles.statusText}>{t('study_loading')}</Text>
      </View>
    );
  }
  if (study === 'failed' || study === 'locked') {
    return (
      <View style={styles.status}>
        <Text style={styles.statusText}>{t(study === 'locked' ? 'study_plus_needed' : 'study_unavailable')}</Text>
        {study === 'locked' && <PrimaryButton label={t('premium')} onPress={() => router.push('/paywall')} />}
      </View>
    );
  }

  return (
    <View style={styles.sections}>
      <Section title={t('study_summary')}>
        <Text style={styles.lead}>{study.summary}</Text>
      </Section>
      <Section title={t('study_historical')} tint="cool">
        <Text style={styles.paragraph}>{study.historical_context}</Text>
      </Section>
      <Section title={t('study_literary')}>
        <Text style={styles.paragraph}>{study.literary_context}</Text>
      </Section>
      {study.original_language.length > 0 && (
        <Section title={t('study_original')}>
          {study.original_language.map((w) => (
            <View key={w.word} style={styles.word}>
              <View style={styles.wordHead}>
                <Text style={styles.wordOriginal}>{w.word}</Text>
                <Text style={styles.wordMeta}>
                  {w.transliteration} · {t(w.language)}
                </Text>
              </View>
              <Text style={styles.paragraph}>{w.meaning}</Text>
            </View>
          ))}
        </Section>
      )}
      {study.cross_references.length > 0 && (
        <Section title={t('study_cross')}>
          {study.cross_references.map((c) => (
            <View key={c.reference} style={styles.cross}>
              <Text style={styles.crossRef}>{c.reference}</Text>
              <Text style={styles.paragraph}>{c.note}</Text>
            </View>
          ))}
        </Section>
      )}
      <Section title={t('study_questions')}>
        {study.reflection_questions.map((q) => (
          <Text key={q} style={styles.question}>
            {q}
          </Text>
        ))}
      </Section>
      <Section title={t('study_application')} tint="warm">
        <Text style={styles.paragraph}>{study.application}</Text>
      </Section>
    </View>
  );
}

function Section({ title, tint, children }: { title: string; tint?: 'cool' | 'warm'; children: React.ReactNode }) {
  return (
    <View style={[styles.section, tint && styles.tinted, tint === 'cool' && styles.cool, tint === 'warm' && styles.warm]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

const body = { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 25, color: Colors.text } as const;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four, alignItems: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth },
  reference: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.accent,
    marginBottom: Spacing.two,
  },
  verse: { fontFamily: Fonts.serif, fontSize: 24, lineHeight: 33, letterSpacing: -0.2, color: Colors.text },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.hairline, marginVertical: Spacing.four },
  sections: { gap: Spacing.four },
  section: { gap: Spacing.two },
  // Context and application sit on a tint, so the long read has places to rest.
  tinted: { padding: Spacing.three, borderRadius: 16 },
  cool: { backgroundColor: '#EFF4FB' },
  warm: { backgroundColor: '#FBF2EC' },
  sectionTitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    color: Colors.textTertiary,
  },
  lead: { fontFamily: Fonts.serif, fontSize: 19, lineHeight: 28, color: Colors.text },
  paragraph: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 28, color: Colors.text },
  word: { gap: Spacing.one, paddingVertical: Spacing.two },
  wordHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: Spacing.two },
  wordOriginal: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.text },
  wordMeta: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.accent },
  cross: { gap: Spacing.half, paddingVertical: Spacing.one },
  crossRef: { ...body, fontWeight: '600' },
  question: { ...body, fontFamily: Fonts.serif, fontSize: 18, lineHeight: 26, paddingVertical: Spacing.one },
  locked: { gap: Spacing.three },
  lockedTitle: { fontFamily: Fonts.serif, fontSize: 28, lineHeight: 34, letterSpacing: -0.4, color: Colors.text },
  lockedList: { gap: 12, paddingVertical: Spacing.two },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lockedLabel: { ...body, color: Colors.textSecondary },
  status: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
  statusText: { ...body, textAlign: 'center', color: Colors.textSecondary },
});
