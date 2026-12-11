import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Platform,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { FeedHeader } from "@/components/feed-header";
import { GoalToast } from "@/components/goal-toast";
import { VerseCard } from "@/components/verse-card";
import {
  BottomTabInset,
  Fonts,
  MaxContentWidth,
  Colors,
  Spacing,
} from "@/constants/theme";
import { type Verse, VERSES } from "@/data/verses";
import {
  dailyOrder,
  dayKey,
  effectiveStreak,
  readOn,
  XP_GOAL_BONUS,
  XP_PER_VERSE,
} from "@/lib/game";
import { apiConfigured } from "@/lib/api";
import {
  loadSocial,
  toggleLike,
  useSocial,
  useUnreadMessages,
} from "@/lib/social";
import { useStore } from "@/lib/store";

type Item = Verse | { id: "end" };

// A verse counts as read after it has filled the screen for a moment, so
// flicking past verses does not earn anything.
const VIEWABILITY = { itemVisiblePercentThreshold: 90, minimumViewTime: 900 };
const TOAST_MS = 3200;

export default function FeedScreen() {
  const { state, actions, hydrated, now, t } = useStore();
  const [height, setHeight] = useState(0);
  const [toast, setToast] = useState<{ xp: number; streak: number } | null>(
    null,
  );

  const today = dayKey(new Date(now));
  const items = useMemo<Item[]>(
    () => [...dailyOrder(VERSES, today), { id: "end" }],
    [today],
  );

  const social = useSocial();
  const unread = useUnreadMessages();
  // The card filling the screen; its verse is at full strength, its neighbours rest.
  const [active, setActive] = useState(0);
  const locale = state.locale;
  useEffect(() => {
    if (apiConfigured && hydrated) loadSocial(VERSES.map((v) => v.id), locale);
  }, [hydrated, locale]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // FlatList requires a stable viewability callback; `actions` never changes identity.
  const onViewable = useCallback(
    ({
      viewableItems,
    }: {
      viewableItems: { item: Item; isViewable: boolean }[];
    }) => {
      for (const token of viewableItems) {
        if (!token.isViewable || token.item.id === "end") continue;
        const events = actions.read(token.item.id);
        if (events.goalReached) {
          // Same moment as the toast appears; one haptic per goal, never per verse.
          if (Platform.OS !== "web") {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
          setToast({ xp: XP_PER_VERSE + XP_GOAL_BONUS, streak: events.streak });
        }
      }
    },
    [actions],
  );

  const labels = useMemo(
    () => ({
      share: t("share"),
      more: t("more"),
      like: t("like"),
      unlike: t("unlike"),
      comments: t("comments"),
      send: t("send_verse"),
      snapshot: t("snapshot"),
    }),
    [t],
  );

  const onShare = (verse: Verse) => {
    Share.share({
      message: `“${verse.text[state.locale]}”\n— ${verse.ref[state.locale]}`,
    }).catch(() => {});
  };
  const onLike = (verse: Verse) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    toggleLike(verse, state.locale);
  };
  const onComments = (id: string) =>
    router.push({ pathname: "/comments/[id]", params: { id } });
  const onSend = (id: string) =>
    router.push({ pathname: "/send/[id]", params: { id } });
  const onSnapshot = (id: string) =>
    router.push({ pathname: "/snapshot/[id]", params: { id } });
  const onMenu = (id: string) =>
    router.push({ pathname: "/verse/[id]", params: { id } });

  const current = items[active];
  const currentId = current && current.id !== "end" ? current.id : null;
  const currentSaved = currentId !== null && state.saved.includes(currentId);

  const readToday = readOn(state.progress, today);
  const goalMet = readToday >= state.dailyGoal;

  return (
    <View
      style={styles.screen}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
    >
      {height > 0 && hydrated && (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) =>
            item.id === "end" ? (
              <View style={[styles.end, { height }]}>
                <Text style={styles.endTitle}>{t("end_title")}</Text>
                <Text style={styles.endBody}>{t("end_body")}</Text>
              </View>
            ) : (
              <VerseCard
                verse={item as Verse}
                locale={state.locale}
                height={height}
                active={index === active}
                social={social[item.id]}
                community={apiConfigured}
                labels={labels}
                onLike={onLike}
                onComments={onComments}
                onSend={onSend}
                onSnapshot={onSnapshot}
                onShare={onShare}
                onMenu={onMenu}
              />
            )
          }
          getItemLayout={(_, index) => ({
            length: height,
            offset: height * index,
            index,
          })}
          pagingEnabled
          scrollEventThrottle={32}
          onScroll={(e) => {
            const index = Math.round(e.nativeEvent.contentOffset.y / height);
            if (index !== active) setActive(index);
          }}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          viewabilityConfig={VIEWABILITY}
          onViewableItemsChanged={onViewable}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
        />
      )}
      <FeedHeader
        streak={effectiveStreak(state.progress, today)}
        readToday={readToday}
        goal={state.dailyGoal}
        inbox={
          apiConfigured
            ? {
                unread,
                label: t("inbox"),
                onPress: () => router.push("/inbox"),
              }
            : undefined
        }
        label={
          goalMet
            ? t("goal_done")
            : t("goal_progress", { n: readToday, goal: state.dailyGoal })
        }
        library={{ label: t("library"), onPress: () => router.push("/library") }}
        bookmark={
          currentId
            ? {
                saved: currentSaved,
                label: currentSaved ? t("saved") : t("save"),
                onPress: () => actions.toggleSaved(currentId),
              }
            : undefined
        }
      />
      {toast && (
        <GoalToast
          title={t("goal_toast_title")}
          body={t("goal_toast_body", { xp: toast.xp, streak: toast.streak })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  end: {
    paddingHorizontal: Spacing.five,
    paddingBottom: BottomTabInset,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  endTitle: {
    maxWidth: MaxContentWidth,
    fontFamily: Fonts.serif,
    fontSize: 26,
    lineHeight: 34,
    textAlign: "center",
    color: Colors.text,
  },
  endBody: {
    maxWidth: 320,
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    color: Colors.textSecondary,
  },
});
