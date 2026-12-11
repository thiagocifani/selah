import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors, Fonts, Ring, Spacing } from '@/constants/theme';
import { saveUsername } from '@/lib/api';
import { useStore } from '@/lib/store';

import { PrimaryButton } from './primary-button';

/** Lets the person claim the unique @handle friends use to send them verses. */
export function UsernameForm() {
  const { state, actions, t } = useStore();
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'taken' | 'invalid' | 'blocked' | 'offline' | null>(null);

  const valid = /^[a-z0-9_]{3,20}$/.test(value);

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const result = await saveUsername(value, state.locale);
    setSaving(false);
    if (result.ok) actions.setUsername(result.username);
    else setError(result.reason);
  };

  return (
    <View style={styles.form}>
      <Text style={styles.title}>{t('username_title')}</Text>
      <Text style={styles.body}>{t('username_body')}</Text>
      <View style={styles.field}>
        <Text style={styles.at}>@</Text>
        <TextInput
          style={[styles.input, webNoOutline]}
          value={value}
          onChangeText={(text) => {
            setValue(text.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20));
            setError(null);
          }}
          placeholder={t('username_placeholder')}
          placeholderTextColor={Colors.textTertiary}
          accessibilityLabel={t('username_title')}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          returnKeyType="done"
          onSubmitEditing={save}
          selectionColor={Colors.accent}
        />
      </View>
      {error && <Text style={styles.error}>{t(`username_${error}`)}</Text>}
      <PrimaryButton label={t('username_save')} disabled={!valid || saving} onPress={save} />
    </View>
  );
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  form: { gap: Spacing.three },
  title: { fontFamily: Fonts.serif, fontSize: 24, lineHeight: 31, color: Colors.text },
  body: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 22, color: Colors.textSecondary },
  field: {
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  at: { fontFamily: Fonts.sans, fontSize: 16, color: Colors.textSecondary },
  input: { flex: 1, height: 52, fontFamily: Fonts.sans, fontSize: 16, color: Colors.text },
  error: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.flame },
});
