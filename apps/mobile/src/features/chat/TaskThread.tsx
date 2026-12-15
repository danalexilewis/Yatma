import { ChatProgress } from "./ChatProgress";
import { CloudWelcome } from "../auth/CloudWelcome";
import { ConversationToday } from "./ConversationToday";
import { TaskReview, ReviewReceipt } from "./TaskReviewPanel";
import type { useConversationActivity } from "./useConversationActivity";
import { threadMessageKey } from "@yatma/core";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { presentTaskLists, type PresentedTimelineRow } from "./backlogList";
import { DeliverableCard } from "./DeliverableCard";
import { PrioritisationCard } from "./PrioritisationCard";
import { MessageLines, MessagePartView } from "./RefUnfurl";
import { TaskListSummary } from "./TaskListSummary";
import {
  planStickCorrection,
  planStickToEnd,
  planThreadScroll,
  readThreadViewport,
} from "./threadScroll";
import { useThreadTimeline, type ActiveThreadTurn } from "./useThreadTimeline";
import { useAppStore } from "../../state/atoms";
import { useAssistantName, useTheme } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";

/** One bounded virtual list. The latest page is pinned to the bottom; scrolling up loads history. */
export function TaskThread(props: {
  readonly activity: ReturnType<typeof useConversationActivity>;
  readonly activeTurn?: ActiveThreadTurn;
  readonly activeTool?: string | null;
  readonly busy?: boolean;
  readonly followRequest: number;
  readonly focusMessage?: {
    readonly chatId: string;
    readonly messageId: string;
    readonly request: number;
  } | null;
  readonly reviewAction: ReactNode;
  readonly footer?: ReactNode;
  readonly planSetup?: boolean;
  readonly onSelectFollowup?: (question: string) => void;
}) {
  const theme = useTheme();
  const assistantName = useAssistantName();
  const store = useAppStore();
  const timeline = useThreadTimeline(store.state.folded, props.activeTurn);
  const [expandedLists, setExpandedLists] = useState<ReadonlySet<string>>(() => new Set());
  const a = props.activity;
  const active = a.active;
  const emptyLocalThread = timeline.messages.length === 0;
  const [paneWidth, setPaneWidth] = useState(0);
  const rows = presentTaskLists(timeline.rows, {
    latestKey: timeline.latestTaskListKey,
    expandedKeys: expandedLists,
  }).filter((row, index, all) => {
    if (row.entry.message.id === active?.messageId) return false;
    const next = all[index + 1];
    return !(row.kind === "heading" && next && sameMessage(row, next) && isReceipt(next));
  });
  const scroll = useRef<FlatList<PresentedTimelineRow>>(null);
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;
  const viewportHeight = useRef(0);
  const paneTop = useRef(0);
  const pane = useRef<ComponentRef<typeof View>>(null);
  function scrollRank(y?: number) {
    const offset = scrollOffset.current;
    if (y === undefined) return offset;
    const relative = y - paneTop.current;
    const delta = relative < 48 ? -12 : relative > viewportHeight.current - 48 ? 12 : 0;
    if (delta) {
      const next = Math.max(
        0,
        Math.min(previousHeight.current - viewportHeight.current, offset + delta),
      );
      scroll.current?.scrollToOffset({ offset: next, animated: false });
      return next;
    }
    return offset;
  }
  const [paneHeight, setPaneHeight] = useState(0);
  const todayHeight = useRef(0);
  const activityHeight = useRef(0);
  const previousHeight = useRef(0);
  const previousFirstKey = useRef<string | undefined>(undefined);
  const scrollOffset = useRef(0);
  const positioned = useRef(false);
  const seenBottom = useRef(false);
  const programmatic = useRef(false);
  const pendingFocus = useRef<string | null>(null);
  const pendingFocusId = useRef<string | null>(null);
  const seenFocus = useRef(0);
  const autoFills = useRef(0);
  const holdFollow = useRef(false);
  const stickGeneration = useRef(0);
  const focusRetries = useRef(0);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  function stickToEnd() {
    const sectionHeight = active ? activityHeight.current : props.busy ? 0 : todayHeight.current;
    if (sectionHeight > viewportHeight.current) {
      scroll.current?.scrollToOffset({
        offset: Math.max(0, previousHeight.current - sectionHeight - 24),
        animated: false,
      });
      return;
    }
    const plan = planStickToEnd({
      height: previousHeight.current,
      viewport: viewportHeight.current,
      offset: scrollOffset.current,
    });
    if (plan.type === "none") {
      seenBottom.current = true;
      return;
    }
    const generation = ++stickGeneration.current;
    const issued = plan.type === "offset" ? plan.offset : null;
    if (issued !== null) scrollOffset.current = issued;
    programmatic.current = true;
    if (plan.type === "end") scroll.current?.scrollToEnd({ animated: false });
    else scroll.current?.scrollToOffset({ offset: plan.offset, animated: false });
    requestAnimationFrame(() => {
      if (stickGeneration.current !== generation) return;
      const correction = planStickCorrection({
        height: previousHeight.current,
        viewport: viewportHeight.current,
        issuedOffset: issued,
      });
      if (correction.type === "offset") {
        scrollOffset.current = correction.offset;
        scroll.current?.scrollToOffset({
          offset: correction.offset,
          animated: false,
        });
      }
      requestAnimationFrame(() => {
        if (stickGeneration.current !== generation) return;
        programmatic.current = false;
        seenBottom.current = true;
      });
    });
  }
  function applyContentSize(height: number) {
    const firstKey = timelineRef.current.rows[0]?.key;
    const hold = holdFollow.current;
    holdFollow.current = false;
    const plan = planThreadScroll({
      following: timelineRef.current.isFollowing() && !hold,
      pendingFocus: pendingFocus.current !== null,
      hasOlder: timelineRef.current.hasOlder,
      grewUp: previousFirstKey.current !== undefined && firstKey !== previousFirstKey.current,
      viewport: viewportHeight.current,
      height,
      previousHeight: previousHeight.current,
      offset: scrollOffset.current,
    });
    previousFirstKey.current = firstKey;
    previousHeight.current = height;
    if (plan.type === "end") {
      // Start at the welcome on small screens until a reply or an explicit jump to Today.
      if (emptyLocalThread && !props.followRequest) return;
      stickToEnd();
      if (viewportHeight.current > 0 && height > 0) positioned.current = true;
      if (plan.fillOlder && autoFills.current < 2) {
        autoFills.current += 1;
        timelineRef.current.pageOlder();
      }
      return;
    }
    if (plan.type === "pin") {
      scrollOffset.current = plan.offset;
      programmatic.current = true;
      scroll.current?.scrollToOffset({ offset: plan.offset, animated: false });
      requestAnimationFrame(() => {
        programmatic.current = false;
      });
    }
  }
  useEffect(() => {
    setExpandedLists(new Set());
  }, [store.state.accountId]);
  useEffect(() => {
    const focus = props.focusMessage;
    if (!focus || focus.request === seenFocus.current) return;
    seenFocus.current = focus.request;
    focusRetries.current = 0;
    const key = timelineRef.current.reveal(focus);
    if (!key) return;
    pendingFocus.current = key;
    pendingFocusId.current = threadRowId(focus.chatId, focus.messageId);
    setFocusedKey(key);
  }, [props.focusMessage]);
  useEffect(() => {
    const key = pendingFocus.current;
    if (!key) return;
    const index = rows.findIndex((row) => threadMessageKey(row.entry) === key);
    if (index < 0) return;
    pendingFocus.current = null;
    positioned.current = true;
    seenBottom.current = true;
    programmatic.current = true;
    const focusId = pendingFocusId.current;
    requestAnimationFrame(() => {
      if (!revealThreadRow(focusId))
        scroll.current?.scrollToIndex({
          index,
          viewPosition: 0.15,
          animated: false,
        });
      programmatic.current = false;
    });
  }, [rows, focusedKey]);
  useEffect(() => {
    if (!props.followRequest) return;
    setFocusedKey(null);
    pendingFocus.current = null;
    timelineRef.current.jumpToLatest();
    stickToEnd();
  }, [props.followRequest]);
  function jumpToLatest() {
    setFocusedKey(null);
    pendingFocus.current = null;
    timeline.jumpToLatest();
    stickToEnd();
  }
  function toggleTaskList(key: string) {
    holdFollow.current = true;
    setExpandedLists((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  function renderRow({ item, index }: { item: PresentedTimelineRow; index: number }) {
    const user = item.entry.message.role === "user";
    const focused = focusedKey !== null && threadMessageKey(item.entry) === focusedKey;
    const first = !sameMessage(rows[index - 1], item);
    const last = !sameMessage(item, rows[index + 1]);
    return (
      <View
        nativeID={first ? threadRowId(item.entry.chatId, item.entry.message.id) : undefined}
        {...(Platform.OS === "web" && active ? { inert: true } : {})}
        pointerEvents={active ? "none" : "auto"}
        accessibilityElementsHidden={!!active}
        importantForAccessibility={active ? "no-hide-descendants" : "auto"}
        style={[styles.column, { paddingHorizontal: theme.space.screenX }]}
      >
        <View
          style={[
            styles.message,
            {
              marginTop: first && index > 0 ? (isReceipt(item) ? 6 : 16) : 0,
              paddingTop: first && !isReceipt(item) ? (user ? 10 : 4) : 0,
              paddingBottom: isReceipt(item) ? 0 : last ? 8 : 2,
              borderTopLeftRadius: first ? radius.card : 0,
              borderTopRightRadius: first ? radius.card : 0,
              borderBottomLeftRadius: last ? radius.card : 0,
              borderBottomRightRadius: last ? radius.card : 0,
              backgroundColor: focused
                ? theme.colors.pineSoft
                : user
                  ? theme.colors.wash
                  : "transparent",
              marginLeft: user ? 24 : 0,
              paddingHorizontal: user ? 14 : 0,
            },
          ]}
        >
          {item.kind === "heading" ? (
            <Text
              style={{
                color: theme.colors.muted,
                fontSize: 11,
                paddingTop: 2,
                paddingBottom: 4,
              }}
            >
              {user
                ? "You · "
                : item.entry.message.role === "assistant"
                  ? `${assistantName} · `
                  : ""}
              {new Date(item.entry.message.at).toLocaleString([], {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}
            </Text>
          ) : item.kind === "followups" ? (
            <View style={{ gap: 8, paddingTop: 6, paddingBottom: 8 }}>
              {item.questions.map((question, questionIndex) => (
                <Pressable
                  key={`${questionIndex}:${question}`}
                  accessibilityRole="button"
                  accessibilityLabel={question}
                  disabled={props.busy || !props.onSelectFollowup}
                  onPress={() => props.onSelectFollowup?.(question)}
                  style={{
                    minHeight: 44,
                    justifyContent: "center",
                    borderWidth: stroke.outline,
                    borderColor: theme.colors.line,
                    borderRadius: radius.card,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    backgroundColor: "transparent",
                    opacity: props.busy ? 0.5 : 1,
                  }}
                >
                  <Text
                    style={{
                      color: theme.colors.pine,
                      fontSize: theme.type.row,
                      lineHeight: 22,
                    }}
                  >
                    {question}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : item.kind === "lines" ? (
            <MessageLines parts={item.parts} />
          ) : item.kind === "taskListSummary" ? (
            <TaskListSummary
              row={item}
              onToggle={() => toggleTaskList(threadMessageKey(item.entry))}
            />
          ) : item.kind === "reviewReceipt" ? (
            <ReviewReceipt at={item.entry.message.at} text={item.entry.message.text} />
          ) : item.kind === "deliverable" ? (
            <DeliverableCard deliverable={item.deliverable} />
          ) : item.kind === "prioritise" ? (
            <PrioritisationCard
              at={item.entry.message.at}
              session={item.session}
              messageId={item.entry.message.id}
              busy={props.busy}
              paneHeight={Math.max(0, paneHeight - 32)}
            />
          ) : (
            <MessagePartView part={item.part} />
          )}
        </View>
      </View>
    );
  }
  return (
    <View ref={pane} style={styles.frame}>
      <FlatList
        ref={scroll}
        style={[
          styles.frame,
          // The browser's scroll anchor fights our own placement and shows up as a hitch.
          Platform.OS === "web"
            ? ({ overflowAnchor: "none" } as unknown as typeof styles.frame)
            : null,
        ]}
        data={rows}
        extraData={{ focusedKey, busy: props.busy, expandedLists, paneHeight }}
        keyExtractor={(row) => row.key}
        renderItem={renderRow}
        accessibilityLabel="Conversation"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        initialNumToRender={Math.max(24, rows.length)}
        maxToRenderPerBatch={24}
        windowSize={9}
        onLayout={(event) => {
          const height = event.nativeEvent.layout.height;
          viewportHeight.current = height;
          setPaneHeight(height);
          setPaneWidth(event.nativeEvent.layout.width);
          pane.current?.measureInWindow((_x, y) => {
            paneTop.current = y;
          });
          if (previousHeight.current > 0) applyContentSize(previousHeight.current);
        }}
        onScroll={(event) => {
          const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
          const reading = readThreadViewport({
            offset: contentOffset.y,
            viewport: layoutMeasurement.height,
            contentHeight: contentSize.height,
          });
          scrollOffset.current = contentOffset.y;
          if (reading.atBottom) seenBottom.current = true;
          if (programmatic.current) return;
          if (positioned.current) timelineRef.current.reportViewport(reading.atBottom);
          if (positioned.current && seenBottom.current && reading.nearTop)
            timelineRef.current.pageOlder();
        }}
        scrollEventThrottle={32}
        onContentSizeChange={(_width, height) => applyContentSize(height)}
        onScrollToIndexFailed={(info) => {
          if (revealThreadRow(pendingFocusId.current)) return;
          if (focusRetries.current >= 1) return;
          focusRetries.current += 1;
          const offset = Math.max(0, info.averageItemLength * info.index - 40);
          scroll.current?.scrollToOffset({ offset, animated: false });
          requestAnimationFrame(() => {
            if (revealThreadRow(pendingFocusId.current)) return;
            scroll.current?.scrollToIndex({
              index: info.index,
              viewPosition: 0.15,
              animated: false,
            });
          });
        }}
        ListFooterComponent={
          <View style={[styles.column, { paddingHorizontal: theme.space.screenX }]}>
            {props.busy && (!props.activeTurn?.text || props.activeTool) ? (
              <ChatProgress tool={props.activeTool} />
            ) : null}
            {active ? (
              <View
                onLayout={(e) => {
                  activityHeight.current = e.nativeEvent.layout.height;
                  if (timeline.isFollowing()) stickToEnd();
                }}
                key={active.messageId}
                accessibilityLabel="Current activity"
                style={{ paddingHorizontal: 8 }}
                pointerEvents={a.saving || a.stale ? "none" : "auto"}
              >
                {active.scope ? (
                  <TaskReview
                    scope={active.scope}
                    tasks={active.tasks}
                    baseline={active.baseline}
                    onChange={a.change}
                  />
                ) : active.session ? (
                  <PrioritisationCard
                    messageId={active.messageId}
                    session={active.session}
                    paneHeight={Math.max(0, paneHeight - 32)}
                    busy={a.saving || a.stale}
                    activity={{
                      tasks: active.tasks,
                      session: active.session,
                      onChange: a.change,
                      onUndo: a.undo,
                      paneWidth,
                      scrollRank,
                    }}
                  />
                ) : null}
              </View>
            ) : null}
            {props.footer}
            {(emptyLocalThread || props.planSetup) && !props.busy && (
              <CloudWelcome planning={props.planSetup} />
            )}
            {!active && !props.busy && (
              <ConversationToday
                reviewAction={props.reviewAction}
                onHeight={(height) => {
                  todayHeight.current = height;
                  if ((!emptyLocalThread || props.followRequest) && timeline.isFollowing())
                    stickToEnd();
                }}
              />
            )}
          </View>
        }
      />
      {!active && !timeline.followingLatest ? (
        <ThreadAction
          label={props.busy ? "New reply · Jump to latest" : "Jump to latest"}
          onPress={jumpToLatest}
        />
      ) : null}
    </View>
  );
}

function sameMessage(left?: PresentedTimelineRow, right?: PresentedTimelineRow) {
  if (!left || !right) return false;
  return threadMessageKey(left.entry) === threadMessageKey(right.entry);
}

function isReceipt(row: PresentedTimelineRow) {
  return (
    row.kind === "reviewReceipt" || (row.kind === "prioritise" && row.session.status === "closed")
  );
}

function threadRowId(chatId: string, messageId: string) {
  return `thread-${chatId}-${messageId}`;
}

/** Brings a loaded message row into view. Web can see the row once FlatList has mounted it. */
function revealThreadRow(id: string | null) {
  if (!id || Platform.OS !== "web" || typeof document === "undefined") return false;
  const node = document.getElementById(id);
  if (!node) return false;
  node.scrollIntoView({
    block: "center",
    inline: "nearest",
    behavior: "instant",
  });
  return true;
}

function ThreadAction(props: { readonly label: string; readonly onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={[
        styles.action,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.line,
        },
      ]}
    >
      <Text style={{ color: theme.colors.pine, fontWeight: "600" }}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, width: "100%", minWidth: 0, position: "relative" },
  content: {
    flexGrow: 1,
    justifyContent: "flex-end",
    paddingTop: 8,
    paddingBottom: 24,
  },
  column: { width: "100%", maxWidth: 760, alignSelf: "center", minWidth: 0 },
  message: {
    alignSelf: "stretch",
    minWidth: 0,
  },
  action: {
    position: "absolute",
    zIndex: 2,
    bottom: 16,
    alignSelf: "center",
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.control,
    borderWidth: stroke.outline,
  },
});
