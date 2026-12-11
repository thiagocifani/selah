import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { PressableScale } from "@/components/pressable-scale";
import { PrimaryButton } from "@/components/primary-button";
import { SheetHeader } from "@/components/sheet-header";
import { UsernameForm } from "@/components/username-form";
import {
  Colors,
  Fonts,
  MaxContentWidth,
  Ring,
  Spacing,
} from "@/constants/theme";
import { findBook } from "@/data/books";
import { findVerse } from "@/data/verses";
import {
  blockSender,
  fetchMessages,
  markMessagesRead,
  type Message,
} from "@/lib/api";
import { setUnreadMessages } from "@/lib/social";
import { useStore } from "@/lib/store";

type Box = "inbox" | "sent";
type Load = { key: string; messages: Message[] | null };

function ago(
  iso: string,
  now: number,
  locale: string,
  justNow: string,
): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return justNow;
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))} d`;
  return new Date(iso).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
  });
}

export default function InboxScreen() {
  const { state, now, t } = useStore();
  const insets = useSafeAreaInsets();
  const locale = state.locale;
  const [box, setBox] = useState<Box>("inbox");
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  const key = `${box}-${locale}-${attempt}`;
  useEffect(() => {
    let cancelled = false;
    fetchMessages(box, locale).then(
      (messages) => {
        if (cancelled) return;
        setLoad({ key, messages });
        if (box === "inbox") {
          // Opening the inbox is reading it.
          setUnreadMessages(0);
          markMessagesRead(locale).catch(() => {});
        }
      },
      () => !cancelled && setLoad({ key, messages: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [box, locale, key]);

  const loading = load?.key !== key;
  const messages = loading ? [] : (load.messages ?? []);
  const failed = !loading && load.messages === null;

  const block = (message: Message) => {
    if (confirming !== message.id) return setConfirming(message.id);
    setConfirming(null);
    setLoad({
      key,
      messages: messages.filter((m) => m.username !== message.username),
    });
    blockSender(message.id, locale).catch(() => setAttempt((n) => n + 1));
  };

  return (
    <View style={styles.screen}>
      <SheetHeader
        title={t("inbox")}
        closeLabel={t("close")}
        onClose={() => router.back()}
      />
      <FlatList
        data={messages}
        keyExtractor={(message) => String(message.id)}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
        ListHeaderComponent={
          <View style={styles.column}>
            {state.username ? (
              <Text style={styles.me}>
                {t("you_are", { u: state.username })}
              </Text>
            ) : (
              <View style={styles.claim}>
                <UsernameForm />
              </View>
            )}
            <View style={styles.segments} accessibilityRole="tablist">
              {(["inbox", "sent"] as const).map((option) => (
                <View key={option} style={styles.segmentSlot}>
                  <PressableScale
                    style={[styles.segment, box === option && styles.segmentOn]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: box === option }}
                    onPress={() => setBox(option)}
                  >
                    <Text
                      style={[
                        styles.segmentLabel,
                        box === option && styles.segmentLabelOn,
                      ]}
                    >
                      {t(option === "inbox" ? "inbox_received" : "inbox_sent")}
                    </Text>
                  </PressableScale>
                </View>
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={[styles.column, styles.state]}>
            {loading && <ActivityIndicator color={Colors.accent} />}
            {failed && (
              <>
                <Text style={styles.stateText}>{t("comment_error")}</Text>
                <PrimaryButton
                  label={t("retry")}
                  onPress={() => setAttempt((n) => n + 1)}
                />
              </>
            )}
            {!loading && !failed && (
              <Text style={styles.stateText}>
                {t(box === "inbox" ? "inbox_empty" : "inbox_sent_empty")}
              </Text>
            )}
          </View>
        }
        renderItem={({ item }) => {
          const verse = findVerse(`${item.book}-${item.chapter}-${item.verse}`);
          const reference =
            verse?.ref[locale] ??
            `${findBook(item.book)?.name[locale] ?? ""} ${item.chapter}:${item.verse}`.trim();
          return (
            <View style={[styles.column, styles.card]}>
              <View style={styles.meta}>
                <Text style={styles.who} numberOfLines={1}>
                  {t(box === "inbox" ? "inbox_from" : "inbox_to", {
                    u: item.username,
                  })}
                </Text>
                <Text style={styles.time}>
                  {ago(item.created_at, now, locale, t("just_now"))}
                </Text>
              </View>
              <Text style={styles.reference}>{reference}</Text>
              {verse && <Text style={styles.verse}>{verse.text[locale]}</Text>}
              {item.note && <Text style={styles.note}>{item.note}</Text>}
              <View style={styles.actions}>
                {verse ? (
                  <PressableScale
                    style={styles.action}
                    hitSlop={10}
                    onPress={() =>
                      router.push({
                        pathname: "/study/[id]",
                        params: { id: verse.id },
                      })
                    }
                  >
                    <Icon name="book" size={14} color={Colors.accent} />
                    <Text style={[styles.actionLabel, styles.actionAccent]}>
                      {t("go_deeper")}
                    </Text>
                  </PressableScale>
                ) : (
                  <PressableScale
                    style={styles.action}
                    hitSlop={10}
                    onPress={() =>
                      router.push({
                        pathname: "/read/[book]/[chapter]",
                        params: {
                          book: String(item.book),
                          chapter: String(item.chapter),
                        },
                      })
                    }
                  >
                    <Icon name="book" size={14} color={Colors.accent} />
                    <Text style={[styles.actionLabel, styles.actionAccent]}>
                      {t("tab_bible")}
                    </Text>
                  </PressableScale>
                )}
                {box === "inbox" && (
                  <PressableScale
                    style={styles.action}
                    hitSlop={10}
                    onPress={() => block(item)}
                  >
                    <Icon name="block" size={14} color={Colors.textTertiary} />
                    <Text style={styles.actionLabel}>
                      {confirming === item.id
                        ? t("block_confirm", { u: item.username })
                        : t("block")}
                    </Text>
                  </PressableScale>
                )}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  list: { paddingHorizontal: Spacing.four, gap: Spacing.three },
  column: { width: "100%", maxWidth: MaxContentWidth, alignSelf: "center" },
  me: { fontFamily: Fonts.sans, fontSize: 14, color: Colors.textSecondary },
  claim: {
    padding: Spacing.three,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  segments: {
    marginTop: Spacing.three,
    padding: 4,
    borderRadius: 24,
    flexDirection: "row",
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  // The pressable wraps its child, so the equal split lives on this slot.
  segmentSlot: { flex: 1 },
  segment: {
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentOn: { backgroundColor: Colors.surfaceRaised, boxShadow: `${Ring}, 0 1px 3px rgba(0,0,0,0.08)` },
  segmentLabel: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: "600",
    color: Colors.textSecondary,
  },
  segmentLabelOn: { color: Colors.text },
  state: {
    paddingVertical: Spacing.five,
    alignItems: "center",
    gap: Spacing.three,
  },
  stateText: {
    maxWidth: 320,
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    color: Colors.textSecondary,
  },
  card: {
    padding: Spacing.three,
    borderRadius: 20,
    gap: 6,
    backgroundColor: Colors.surface,
    boxShadow: Ring,
  },
  meta: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
  },
  who: {
    flexShrink: 1,
    fontFamily: Fonts.sans,
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
  },
  time: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.textTertiary,
    fontVariant: ["tabular-nums"],
  },
  reference: {
    marginTop: 4,
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: Colors.accent,
  },
  verse: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    lineHeight: 26,
    color: Colors.text,
  },
  note: {
    marginTop: 4,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: Colors.accentSoft,
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 21,
    color: Colors.textSecondary,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  action: { flexDirection: "row", alignItems: "center", gap: 6 },
  actionLabel: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.textTertiary,
  },
  actionAccent: { fontWeight: "600", color: Colors.accent },
});
