import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { CardShadow, Colors, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { BUNDLED_STUDIES, type Study } from '@/data/studies';
import { findVerse, type Verse } from '@/data/verses';
import type { Locale, TKey } from '@/i18n';
import { fetchStudy } from '@/lib/api';
import { isPremium } from '@/lib/entitlement';
import { useStore } from '@/lib/store';
import { sectionText, type StudyLabels, type StudySection, studyText } from '@/lib/study-text';

// A browser with no share sheet (most desktops) gets no Share shortcut: Copy covers it.
const CAN_SHARE = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && 'share' in navigator);
const COPIED_MS = 1600;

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
  const { state, t, actions } = useStore();
  const bundled = BUNDLED_STUDIES[verse.id]?.[locale];
  const [remote, setRemote] = useState<Study | 'loading' | 'failed' | 'locked'>('loading');
  // What was just copied (a section, or the whole study), so its button can say so for a moment.
  const [copied, setCopied] = useState<StudySection | 'all' | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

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

  const labels: StudyLabels = {
    summary: t('study_summary'),
    historical_context: t('study_historical'),
    literary_context: t('study_literary'),
    original_language: t('study_original'),
    cross_references: t('study_cross'),
    reflection_questions: t('study_questions'),
    application: t('study_application'),
    greek: t('greek'),
    hebrew: t('hebrew'),
  };
  const whole = () => studyText(study, { reference: verse.ref[locale], text: verse.text[locale] }, labels);
  const copy = async (what: StudySection | 'all') => {
    const done = await Clipboard.setStringAsync(what === 'all' ? whole() : sectionText(study, what, labels)).catch(() => false);
    if (done) setCopied(what);
  };
  // Every section carries its own copy button, next to its title.
  const section = (key: StudySection) => ({
    title: labels[key],
    copyLabel: t(copied === key ? 'copied' : 'copy_section', { section: labels[key] }),
    copied: copied === key,
    onCopy: () => copy(key),
  });

  const saved = state.saved.includes(verse.id);
  const note = state.notes[verse.id];
  const openNote = () => router.push({ pathname: '/note/[id]', params: { id: verse.id } });

  return (
    <View style={styles.sections}>
      <Section {...section('summary')}>
        <Text style={styles.lead}>{study.summary}</Text>
      </Section>
      <Section {...section('historical_context')} tint="cool">
        <Text style={styles.paragraph}>{study.historical_context}</Text>
      </Section>
      <Section {...section('literary_context')}>
        <Text style={styles.paragraph}>{study.literary_context}</Text>
      </Section>
      {study.original_language.length > 0 && (
        <Section {...section('original_language')}>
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
        <Section {...section('cross_references')}>
          {study.cross_references.map((c) => (
            <View key={c.reference} style={styles.cross}>
              <Text style={styles.crossRef}>{c.reference}</Text>
              <Text style={styles.paragraph}>{c.note}</Text>
            </View>
          ))}
        </Section>
      )}
      <Section {...section('reflection_questions')}>
        {study.reflection_questions.map((q) => (
          <Text key={q} style={styles.question}>
            {q}
          </Text>
        ))}
      </Section>
      <Section {...section('application')} tint="warm">
        <Text style={styles.paragraph}>{study.application}</Text>
      </Section>

      {note !== undefined && (
        <PressableScale style={styles.note} accessibilityHint={t('note')} onPress={openNote}>
          <Text style={styles.sectionTitle}>{t('note_title')}</Text>
          <Text style={styles.paragraph}>{note}</Text>
        </PressableScale>
      )}

      <View style={styles.actions}>
        <Action
          icon={saved ? 'bookmarkFill' : 'bookmark'}
          label={t(saved ? 'saved' : 'save')}
          on={saved}
          selected={saved}
          onPress={() => actions.toggleSaved(verse.id)}
        />
        <Action icon="note" label={t('note')} on={note !== undefined} onPress={openNote} />
        <Action
          icon={copied === 'all' ? 'check' : 'copy'}
          label={t(copied === 'all' ? 'copied' : 'copy')}
          on={copied === 'all'}
          onPress={() => copy('all')}
        />
        {CAN_SHARE && (
          <Action
            icon="share"
            label={t('share')}
            onPress={() => {
              Share.share({ message: whole() }).catch(() => {});
            }}
          />
        )}
      </View>
    </View>
  );
}

function Section({
  title,
  tint,
  copyLabel,
  copied,
  onCopy,
  children,
}: {
  title: string;
  tint?: 'cool' | 'warm';
  copyLabel: string;
  copied: boolean;
  onCopy: () => void;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.section, tint && styles.tinted, tint === 'cool' && styles.cool, tint === 'warm' && styles.warm]}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <PressableScale style={styles.sectionCopy} hitSlop={12} accessibilityLabel={copyLabel} onPress={onCopy}>
          <Icon name={copied ? 'check' : 'copy'} size={15} color={copied ? Colors.accent : Colors.textTertiary} />
        </PressableScale>
      </View>
      {children}
    </View>
  );
}

/** One of the shortcuts under a study: an icon over its name. */
function Action({
  icon,
  label,
  on,
  selected,
  onPress,
}: {
  icon: IconName;
  label: string;
  /** Tinted: the verse is saved, has a note, or was just copied. */
  on?: boolean;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={styles.actionSlot}>
      <PressableScale
        style={styles.action}
        accessibilityLabel={label}
        accessibilityState={selected === undefined ? undefined : { selected }}
        onPress={onPress}>
        <Icon name={icon} size={24} color={on ? Colors.accent : Colors.textSecondary} />
        <Text style={[styles.actionLabel, on && styles.actionLabelOn]} numberOfLines={1}>
          {label}
        </Text>
      </PressableScale>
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
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  sectionCopy: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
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
  // The reader's own words: a white card, the only one on the page.
  note: { gap: Spacing.two, padding: Spacing.three, borderRadius: 16, backgroundColor: Colors.surface, boxShadow: CardShadow },
  actions: {
    flexDirection: 'row',
    marginTop: Spacing.two,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.hairline,
  },
  // The pressable wraps its child, so the equal split lives on this slot.
  actionSlot: { flex: 1 },
  action: { minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionLabel: { fontFamily: Fonts.sans, fontSize: 13, fontWeight: '500', color: Colors.textSecondary },
  actionLabelOn: { color: Colors.accent },
  locked: { gap: Spacing.three },
  lockedTitle: { fontFamily: Fonts.serif, fontSize: 28, lineHeight: 34, letterSpacing: -0.4, color: Colors.text },
  lockedList: { gap: 12, paddingVertical: Spacing.two },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lockedLabel: { ...body, color: Colors.textSecondary },
  status: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
  statusText: { ...body, textAlign: 'center', color: Colors.textSecondary },
});
