import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { PrimaryButton } from '@/components/primary-button';
import { SheetHeader } from '@/components/sheet-header';
import { Colors, Fonts, MaxContentWidth, Ring, Spacing } from '@/constants/theme';
import { findVerse } from '@/data/verses';
import {
  type Comment,
  deleteComment,
  fetchComments,
  postComment,
  refusalKey,
  reportComment,
  saveDisplayName,
} from '@/lib/api';
import { setCommentCount } from '@/lib/social';
import type { TKey } from '@/i18n';
import { useStore } from '@/lib/store';

const MAX_LENGTH = 500;

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; comments: Comment[] };

function ago(iso: string, now: number, locale: string, justNow: string): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return justNow;
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))} d`;
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

export default function CommentsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, actions, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const verse = findVerse(id);
  const locale = state.locale;

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<TKey | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  useEffect(() => {
    if (!verse) return;
    let cancelled = false;
    fetchComments(verse, locale).then(
      (comments) => {
        if (cancelled) return;
        setLoad({ status: 'ready', comments });
        // The sheet shows one page; a longer thread keeps the count the feed already has.
        if (comments.length < 50) setCommentCount(verse.id, comments.length);
      },
      () => !cancelled && setLoad({ status: 'error' }),
    );
    return () => {
      cancelled = true;
    };
  }, [verse, locale, attempt]);

  if (!verse) return null;

  const comments = load.status === 'ready' ? load.comments : [];
  const needsName = !state.displayName;
  const cleanName = name.trim().replace(/\s+/g, ' ');
  const canSend = !sending && body.trim().length > 0 && (!needsName || (cleanName.length >= 2 && cleanName.length <= 24));

  const update = (next: Comment[]) => {
    setLoad({ status: 'ready', comments: next });
    setCommentCount(verse.id, next.length);
  };

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setFailed(null);
    try {
      if (needsName) actions.setDisplayName(await saveDisplayName(cleanName, locale));
      const created = await postComment(verse, body.trim(), locale);
      update([created, ...comments]);
      setBody('');
    } catch (error) {
      setFailed(refusalKey(error) ?? 'comment_post_error');
    } finally {
      setSending(false);
    }
  };

  const remove = (comment: Comment) => {
    if (confirming !== comment.id) return setConfirming(comment.id);
    setConfirming(null);
    update(comments.filter((c) => c.id !== comment.id));
    deleteComment(comment.id, locale).catch(() => setAttempt((n) => n + 1));
  };

  const report = (comment: Comment) => {
    // Reported comments leave this reader's list at once; the server hides them for all after a few reports.
    setLoad({ status: 'ready', comments: comments.filter((c) => c.id !== comment.id) });
    reportComment(comment.id, locale).catch(() => {});
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetHeader title={t('comments')} closeLabel={t('close')} onClose={() => router.back()} />
      <FlatList
        data={comments}
        keyExtractor={(comment) => String(comment.id)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.column}>
            <Text style={styles.reference}>{verse.ref[locale]}</Text>
            <Text style={styles.verse} numberOfLines={4}>
              {verse.text[locale]}
            </Text>
            <Text style={styles.note}>{t('community_note')}</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={[styles.column, styles.state]}>
            {load.status === 'loading' && <ActivityIndicator color={Colors.accent} />}
            {load.status === 'ready' && <Text style={styles.stateText}>{t('comments_empty')}</Text>}
            {load.status === 'error' && (
              <>
                <Text style={styles.stateText}>{t('comment_error')}</Text>
                <PrimaryButton
                  label={t('retry')}
                  onPress={() => {
                    setLoad({ status: 'loading' });
                    setAttempt((n) => n + 1);
                  }}
                />
              </>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.column, styles.comment]}>
            <View style={styles.avatar}>
              <Text style={styles.initial}>{item.author.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={styles.commentBody}>
              <View style={styles.meta}>
                <Text style={styles.author} numberOfLines={1}>
                  {item.mine ? t('you') : item.author}
                </Text>
                <Text style={styles.time}>{ago(item.created_at, now, locale, t('just_now'))}</Text>
              </View>
              <Text style={styles.text}>{item.body}</Text>
              <PressableScale
                style={styles.action}
                hitSlop={10}
                onPress={() => (item.mine ? remove(item) : report(item))}>
                <Icon name={item.mine ? 'trash' : 'flag'} size={13} color={Colors.textTertiary} />
                <Text style={styles.actionLabel}>
                  {item.mine ? t(confirming === item.id ? 'delete_confirm' : 'delete_comment') : t('report')}
                </Text>
              </PressableScale>
            </View>
          </View>
        )}
      />

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
        <View style={styles.column}>
          {failed && <Text style={styles.error}>{t(failed)}</Text>}
          {needsName && (
            <>
              <TextInput
                style={[styles.field, styles.input, webNoOutline]}
                value={name}
                onChangeText={setName}
                maxLength={24}
                placeholder={t('name_placeholder')}
                placeholderTextColor={Colors.textTertiary}
                accessibilityLabel={t('name_label')}
                autoComplete="nickname"
                autoCorrect={false}
                selectionColor={Colors.accent}
              />
              <Text style={styles.hint}>{t('name_hint')}</Text>
            </>
          )}
          <View style={[styles.field, styles.row]}>
            <TextInput
              style={[styles.input, styles.bodyInput, webNoOutline]}
              value={body}
              onChangeText={setBody}
              maxLength={MAX_LENGTH}
              multiline
              placeholder={t('comment_placeholder')}
              placeholderTextColor={Colors.textTertiary}
              accessibilityLabel={t('comment_placeholder')}
              selectionColor={Colors.accent}
            />
            <PressableScale
              style={[styles.send, !canSend && styles.sendDisabled]}
              disabled={!canSend}
              accessibilityLabel={t('comment_send')}
              onPress={send}>
              {sending ? (
                <ActivityIndicator size="small" color={Colors.text} />
              ) : (
                <Icon name="send" size={20} color={Colors.text} />
              )}
            </PressableScale>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// `outline-style: none` exists only on web and is not in React Native's style types.
const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  list: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.four },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  reference: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: Colors.accent,
  },
  verse: { marginTop: Spacing.two, fontFamily: Fonts.serif, fontSize: 19, lineHeight: 28, color: Colors.text },
  note: {
    marginTop: Spacing.three,
    marginBottom: Spacing.two,
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textTertiary,
  },
  state: { paddingVertical: Spacing.five, alignItems: 'center', gap: Spacing.three },
  stateText: {
    maxWidth: 320,
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    color: Colors.textSecondary,
  },
  comment: { flexDirection: 'row', gap: 12, paddingVertical: Spacing.three },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accentSoft,
  },
  initial: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600', color: Colors.accent },
  commentBody: { flex: 1, gap: 4 },
  meta: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  author: { flexShrink: 1, fontFamily: Fonts.sans, fontSize: 14, fontWeight: '600', color: Colors.text },
  time: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.textTertiary, fontVariant: ['tabular-nums'] },
  text: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: Colors.text },
  action: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, marginTop: 4 },
  actionLabel: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.textTertiary },
  composer: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.hairline,
  },
  field: { borderRadius: 24, backgroundColor: Colors.surfaceRaised, boxShadow: Ring },
  // 16px keeps iOS Safari from zooming the page when a field is focused.
  input: { minHeight: 48, paddingHorizontal: 16, fontFamily: Fonts.sans, fontSize: 16, color: Colors.text },
  hint: { marginTop: 6, marginBottom: Spacing.two, marginLeft: 16, fontFamily: Fonts.sans, fontSize: 12, color: Colors.textTertiary },
  row: { flexDirection: 'row', alignItems: 'flex-end', padding: 4 },
  bodyInput: { flex: 1, minHeight: 40, maxHeight: 120, paddingVertical: 10, paddingHorizontal: 12, lineHeight: 21 },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.overlay,
  },
  sendDisabled: { opacity: 0.35 },
  error: { marginBottom: Spacing.two, fontFamily: Fonts.sans, fontSize: 13, color: Colors.flame },
});
