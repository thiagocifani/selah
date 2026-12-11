import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, MaxContentWidth, Ring, Spacing } from '@/constants/theme';
import { ALL_VERSES } from '@/data/verses';
import type { TKey } from '@/i18n';
import { type AccountError, type EmailRequest, privacyUrl, requestPasswordReset, resendConfirmation } from '@/lib/api';
import { loadSocial, resetSocial } from '@/lib/social';
import { useStore } from '@/lib/store';

type Mode = 'create' | 'sign_in';

/** Create an account or sign in, so progress follows the reader to another phone. */
export default function AccountScreen() {
  const { state, actions, t } = useStore();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('create');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AccountError | 'delete_failed' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // What came of asking for an email (a reset link, or the confirmation again).
  const [mail, setMail] = useState<{ key: TKey; ok: boolean } | null>(null);
  const privacy = privacyUrl(state.locale);
  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());
  const ready = validEmail && password.length >= 8;

  const MAIL_PROBLEMS: Record<Exclude<EmailRequest, 'sent' | 'verified'>, TKey> = {
    unavailable: 'account_email_unavailable',
    rate_limited: 'account_err_rate_limited',
    offline: 'account_err_offline',
  };

  const forgot = async () => {
    if (busy) return;
    setError(null);
    if (!validEmail) return setMail({ key: 'account_reset_need_email', ok: false });
    setBusy(true);
    const outcome = await requestPasswordReset(email.trim());
    setBusy(false);
    setMail(outcome === 'sent' || outcome === 'verified' ? { key: 'account_reset_sent', ok: true } : { key: MAIL_PROBLEMS[outcome], ok: false });
  };

  const resend = async () => {
    if (busy) return;
    setBusy(true);
    const outcome = await resendConfirmation(state.locale);
    setBusy(false);
    // Already confirmed (the link was opened on another device): read the account again.
    if (outcome === 'verified') return void actions.sync();
    setMail(outcome === 'sent' ? { key: 'account_resend_sent', ok: true } : { key: MAIL_PROBLEMS[outcome], ok: false });
  };


  // Likes, counts and the inbox belong to whoever is signed in: read them again.
  const reloadSocial = () => {
    resetSocial();
    loadSocial(ALL_VERSES.map((v) => v.id), state.locale);
  };

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    setMail(null);
    const result =
      mode === 'create'
        ? await actions.createAccount(email.trim(), password)
        : await actions.signIn(email.trim(), password);
    setBusy(false);
    if (!result.ok) return setError(result.reason);
    setPassword('');
    if (mode === 'sign_in') reloadSocial();
  };

  const signOut = async () => {
    if (busy) return;
    setBusy(true);
    await actions.signOut();
    setBusy(false);
    reloadSocial();
  };

  const remove = async () => {
    if (busy) return;
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy(true);
    const removed = await actions.deleteAccount();
    setBusy(false);
    setConfirmDelete(false);
    if (removed) reloadSocial();
    else setError('delete_failed');
  };

  return (
    <View style={styles.screen}>
      <SheetHeader title={t('account')} closeLabel={t('close')} onClose={() => router.back()} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        {state.email ? (
          <View style={styles.column}>
            <Text style={styles.title}>{t('account_signed_in')}</Text>
            <Text style={styles.email} numberOfLines={1}>
              {state.email}
            </Text>
            <Text style={styles.body}>{t(state.unsynced ? 'account_pending' : 'account_synced')}</Text>
            <Text style={styles.body}>{t('account_body')}</Text>

            {!state.emailVerified && (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>{t('account_unverified')}</Text>
                <PressableScale style={styles.link} disabled={busy} accessibilityRole="button" onPress={resend}>
                  <Text style={styles.linkLabel}>{t('account_resend')}</Text>
                </PressableScale>
                {mail && <Text style={mail.ok ? styles.hint : styles.error}>{t(mail.key)}</Text>}
              </View>
            )}

            <View style={styles.block}>
              <PrimaryButton label={t('account_sign_out')} disabled={busy} onPress={signOut} />
              <Text style={styles.hint}>{t('account_sign_out_hint')}</Text>
            </View>

            <View style={styles.block}>
              <PressableScale style={styles.danger} disabled={busy} accessibilityRole="button" onPress={remove}>
                <Text style={styles.dangerLabel}>{t(confirmDelete ? 'account_delete_confirm' : 'account_delete')}</Text>
              </PressableScale>
              <Text style={styles.hint}>{t('account_delete_hint')}</Text>
              {error === 'delete_failed' && <Text style={styles.error}>{t('account_delete_failed')}</Text>}
            </View>
          </View>
        ) : (
          <View style={styles.column}>
            <Text style={styles.title}>{t('account_title')}</Text>
            <Text style={styles.body}>{t('account_body')}</Text>

            <View style={styles.segments} accessibilityRole="tablist">
              {(['create', 'sign_in'] as const).map((option) => (
                <View key={option} style={styles.segmentSlot}>
                  <PressableScale
                    style={[styles.segment, mode === option && styles.segmentOn]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: mode === option }}
                    onPress={() => {
                      setMode(option);
                      setError(null);
                      setMail(null);
                    }}>
                    <Text style={[styles.segmentLabel, mode === option && styles.segmentLabelOn]}>
                      {t(option === 'create' ? 'account_create' : 'account_sign_in')}
                    </Text>
                  </PressableScale>
                </View>
              ))}
            </View>

            <TextInput
              style={[styles.input, webNoOutline]}
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                setError(null);
              }}
              placeholder={t('account_email')}
              placeholderTextColor={Colors.textTertiary}
              accessibilityLabel={t('account_email')}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
              selectionColor={Colors.accent}
            />
            <TextInput
              style={[styles.input, webNoOutline]}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setError(null);
              }}
              placeholder={t('account_password')}
              placeholderTextColor={Colors.textTertiary}
              accessibilityLabel={t('account_password')}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              textContentType={mode === 'create' ? 'newPassword' : 'password'}
              returnKeyType="done"
              onSubmitEditing={submit}
              selectionColor={Colors.accent}
            />
            {mode === 'create' && <Text style={styles.hint}>{t('account_password_hint')}</Text>}
            {error && error !== 'delete_failed' && <Text style={styles.error}>{t(`account_err_${error}`)}</Text>}

            <PrimaryButton
              label={t(mode === 'create' ? 'account_create' : 'account_sign_in')}
              disabled={!ready || busy}
              onPress={submit}
            />
            {mode === 'sign_in' && (
              <PressableScale style={styles.link} disabled={busy} accessibilityRole="button" onPress={forgot}>
                <Text style={styles.linkLabel}>{t('account_forgot')}</Text>
              </PressableScale>
            )}
            {mail && (
              <Text style={mail.ok ? styles.body : styles.error} accessibilityLiveRegion="polite">
                {t(mail.key)}
              </Text>
            )}
          </View>
        )}
        {privacy && (
          <View style={styles.column}>
            <PressableScale style={styles.link} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(privacy)}>
              <Text style={styles.privacyLabel}>{t('privacy_policy')}</Text>
            </PressableScale>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.four },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.three },
  title: { fontFamily: Fonts.serif, fontSize: 28, lineHeight: 35, letterSpacing: -0.3, color: Colors.text },
  body: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 22, color: Colors.textSecondary },
  email: { fontFamily: Fonts.sans, fontSize: 17, fontWeight: '500', color: Colors.text },
  hint: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Colors.textTertiary },
  error: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Colors.flame },
  block: { marginTop: Spacing.three, gap: Spacing.two },
  segments: { flexDirection: 'row', padding: 4, borderRadius: 24, backgroundColor: Colors.surface },
  segmentSlot: { flex: 1 },
  segment: { height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: Colors.surfaceRaised, boxShadow: Ring },
  segmentLabel: { fontFamily: Fonts.sans, fontSize: 14, color: Colors.textSecondary },
  segmentLabelOn: { color: Colors.text, fontWeight: '500' },
  input: {
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 26,
    fontFamily: Fonts.sans,
    fontSize: 16,
    color: Colors.text,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  notice: { padding: Spacing.three, borderRadius: 16, gap: Spacing.one, backgroundColor: Colors.surface },
  noticeText: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 21, color: Colors.text },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '500', color: Colors.accent },
  privacyLabel: { fontFamily: Fonts.sans, fontSize: 13, color: Colors.textTertiary, textDecorationLine: 'underline' },
  danger: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  dangerLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '500', color: Colors.flame },
});
