import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { UsernameForm } from '@/components/username-form';
import { Colors, Fonts, MaxContentWidth, Ring, Spacing } from '@/constants/theme';
import { findVerse } from '@/data/verses';
import { type Person, refusalKey, searchUsers, sendVerse } from '@/lib/api';
import type { TKey } from '@/i18n';
import { useStore } from '@/lib/store';

const NOTE_MAX = 280;
const SEARCH_DELAY_MS = 250;

export default function SendScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, t } = useStore();
  const insets = useSafeAreaInsets();
  const verse = findVerse(id);
  const locale = state.locale;

  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; people: Person[] } | null>(null);
  const [to, setTo] = useState<Person | null>(null);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [refusal, setRefusal] = useState<TKey | null>(null);

  const needle = query.trim().replace(/^@/, '').toLowerCase();
  const searchable = needle.length >= 2;

  useEffect(() => {
    if (!searchable) return;
    let cancelled = false;
    // Wait for a pause in typing, so each keystroke is not a request.
    const timer = setTimeout(() => {
      searchUsers(needle, locale).then(
        (people) => !cancelled && setFound({ query: needle, people }),
        () => !cancelled && setFound({ query: needle, people: [] }),
      );
    }, SEARCH_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [needle, searchable, locale]);

  if (!verse) return null;

  const results = searchable && found?.query === needle ? found.people : null;

  const send = async () => {
    if (!to || status === 'sending') return;
    setStatus('sending');
    try {
      await sendVerse(verse, to.username, note.trim(), locale);
      setStatus('sent');
    } catch (error) {
      setRefusal(refusalKey(error));
      setStatus('error');
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetHeader title={t('send_title')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <View style={styles.quote}>
            <Text style={styles.reference}>{verse.ref[locale]}</Text>
            <Text style={styles.verse} numberOfLines={5}>
              {verse.text[locale]}
            </Text>
          </View>

          {!state.username ? (
            <UsernameForm />
          ) : status === 'sent' && to ? (
            <View style={styles.sent}>
              <View style={styles.check}>
                <Icon name="check" size={24} color={Colors.accent} />
              </View>
              <Text style={styles.sentText}>{t('send_done', { u: to.username })}</Text>
              <PrimaryButton label={t('done')} onPress={() => router.back()} />
            </View>
          ) : to ? (
            <>
              <View style={styles.chosen}>
                <Text style={styles.chosenText} numberOfLines={1}>
                  {t('send_to', { u: to.username })}
                </Text>
                <PressableScale hitSlop={12} onPress={() => setTo(null)}>
                  <Text style={styles.change}>{t('send_change')}</Text>
                </PressableScale>
              </View>
              <TextInput
                style={[styles.note, webNoOutline]}
                value={note}
                onChangeText={setNote}
                maxLength={NOTE_MAX}
                multiline
                placeholder={t('send_note')}
                placeholderTextColor={Colors.textTertiary}
                accessibilityLabel={t('send_note')}
                selectionColor={Colors.accent}
              />
              {status === 'error' && <Text style={styles.error}>{t(refusal ?? 'send_error')}</Text>}
              <PrimaryButton label={t('send_button')} disabled={status === 'sending'} onPress={send} />
            </>
          ) : (
            <>
              <View style={styles.search}>
                <Icon name="search" size={18} color={Colors.textSecondary} />
                <TextInput
                  style={[styles.input, webNoOutline]}
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('send_search')}
                  placeholderTextColor={Colors.textTertiary}
                  accessibilityLabel={t('send_search')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  selectionColor={Colors.accent}
                />
              </View>
              {!searchable && <Text style={styles.hint}>{t('send_search_hint')}</Text>}
              {results?.length === 0 && <Text style={styles.hint}>{t('send_none')}</Text>}
              {results?.map((person) => (
                <PressableScale key={person.username} style={styles.person} onPress={() => setTo(person)}>
                  <View style={styles.avatar}>
                    <Text style={styles.initial}>{person.username.slice(0, 1).toUpperCase()}</Text>
                  </View>
                  <View style={styles.personText}>
                    <Text style={styles.handle} numberOfLines={1}>
                      @{person.username}
                    </Text>
                    {person.name && (
                      <Text style={styles.name} numberOfLines={1}>
                        {person.name}
                      </Text>
                    )}
                  </View>
                </PressableScale>
              ))}
              <Text style={styles.me}>{t('you_are', { u: state.username })}</Text>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.three },
  quote: { padding: Spacing.three, borderRadius: 20, gap: Spacing.two, backgroundColor: Colors.surface, boxShadow: Ring },
  reference: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  verse: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 26, color: Colors.text },
  search: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  input: { flex: 1, height: 48, fontFamily: Fonts.sans, fontSize: 16, color: Colors.text },
  hint: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, color: Colors.textSecondary },
  me: { marginTop: Spacing.two, fontFamily: Fonts.sans, fontSize: 13, color: Colors.textTertiary },
  person: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accentSoft,
  },
  initial: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: Colors.accent },
  personText: { flex: 1 },
  handle: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600', color: Colors.text },
  name: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.textSecondary },
  chosen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  chosenText: { flex: 1, fontFamily: Fonts.sans, fontSize: 17, fontWeight: '600', color: Colors.text },
  change: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', color: Colors.accent },
  note: {
    minHeight: 96,
    padding: 16,
    borderRadius: 20,
    fontFamily: Fonts.sans,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
    color: Colors.text,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  error: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.flame },
  sent: { alignItems: 'stretch', gap: Spacing.three, paddingTop: Spacing.three },
  check: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accentSoft,
  },
  sentText: { fontFamily: Fonts.serif, fontSize: 22, lineHeight: 29, textAlign: 'center', color: Colors.text },
});
