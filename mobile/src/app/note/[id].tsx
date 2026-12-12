import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, MaxContentWidth, Ring, Spacing } from '@/constants/theme';
import { findVerse, type Verse } from '@/data/verses';
import { useStore } from '@/lib/store';

// The server refuses anything longer (Progress::MAX_NOTE_LENGTH).
const MAX_LENGTH = 2000;

/** The reader's own note on one verse. Kept on the phone and, with an account, on the server. */
export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, hydrated } = useStore();
  const verse = findVerse(id);
  // Opened directly (a reloaded web page), the saved note arrives a moment after the screen.
  if (!verse || !hydrated) return null;
  return <NoteEditor verse={verse} saved={state.notes[verse.id] ?? ''} />;
}

function NoteEditor({ verse, saved }: { verse: Verse; saved: string }) {
  const { state, actions, t } = useStore();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(saved);
  const [confirming, setConfirming] = useState(false);
  const changed = text.trim() !== saved;

  const write = (next: string) => {
    actions.setNote(verse.id, next);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetHeader title={t('note_title')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={styles.column}>
          <Text style={styles.reference}>{verse.ref[state.locale]}</Text>
          <Text style={styles.verse} numberOfLines={4}>
            {verse.text[state.locale]}
          </Text>
          <TextInput
            style={[styles.input, webNoOutline]}
            value={text}
            onChangeText={(next) => {
              setText(next);
              setConfirming(false);
            }}
            maxLength={MAX_LENGTH}
            multiline
            autoFocus={saved === ''}
            textAlignVertical="top"
            placeholder={t('note_placeholder')}
            placeholderTextColor={Colors.textTertiary}
            accessibilityLabel={t('note_title')}
            selectionColor={Colors.accent}
          />
          <Text style={styles.hint}>{t('note_private')}</Text>
          <PrimaryButton label={t('note_save')} disabled={!changed} onPress={() => write(text)} />
          {saved !== '' && (
            <PressableScale style={styles.remove} onPress={() => (confirming ? write('') : setConfirming(true))}>
              <Text style={styles.removeLabel}>{t(confirming ? 'delete_confirm' : 'note_delete')}</Text>
            </PressableScale>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// `outline-style: none` exists only on web and is not in React Native's style types.
const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  reference: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  verse: { marginTop: Spacing.two, fontFamily: Fonts.serif, fontSize: 17, lineHeight: 25, color: Colors.textSecondary },
  // 16px or more keeps iOS Safari from zooming the page when the field is focused.
  input: {
    marginTop: Spacing.four,
    minHeight: 180,
    padding: Spacing.three,
    borderRadius: 16,
    fontFamily: Fonts.serif,
    fontSize: 18,
    lineHeight: 27,
    color: Colors.text,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  hint: {
    marginTop: Spacing.two,
    marginBottom: Spacing.four,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.textTertiary,
  },
  remove: { minHeight: 48, marginTop: Spacing.two, alignItems: 'center', justifyContent: 'center' },
  removeLabel: { fontFamily: Fonts.sans, fontSize: 15, color: Colors.flame },
});
