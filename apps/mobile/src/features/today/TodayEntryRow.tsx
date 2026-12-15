import { Ionicons } from "@expo/vector-icons";
import { deriveEntryTime, type DayEntry } from "@yatma/core";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { focus } from "../../ui/focus";
import { ModalBackdrop } from "../../ui/ModalBackdrop";
import { LiftIn } from "../../ui/Motion";
import { Action, PlanControl } from "./TodayControls";
import { EntryDetailsDialog } from "../player/EntryDetailsDialog";
import { useStackPlayer } from "../player/PlayerProvider";
import { formatDuration } from "../player/time";
import { TaskCover } from "../task/TaskCover";
import { TaskMetadata } from "../task/TaskMetadata";
import { TaskStatusCircle } from "../task/TaskStatusCircle";
import { useTaskNavigation } from "../task/useTaskNavigation";
import { useTheme } from "../../theme/theme";
import { SwipeRow, type RowAction } from "../../ui/ActionRow";
import { useReducedMotion } from "../../ui/useReducedMotion";
import { useDesktopLayout } from "../../ui/useDesktopLayout";
import { IconButton } from "../../ui";
import { radius, stroke } from "../../ui/geometry";

/** Compact daily rows keep one-tap actions together and task details in a dialog. */
export function TodayEntryRow(props: {
  readonly entry: DayEntry;
  readonly planButton?: ReactNode;
  readonly hasUpdates?: boolean;
  readonly focused?: boolean;
  readonly onFocusRow?: () => void;
  readonly onSwipe?: () => void;
  readonly drag: () => void;
  readonly dragging: boolean;
  readonly moveUp?: () => void;
  readonly moveDown?: () => void;
}) {
  const player = useStackPlayer();
  const theme = useTheme();
  const navigation = useTaskNavigation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [compact, setCompact] = useState(width < 540);
  const desktop = useDesktopLayout();
  const [hovered, setHovered] = useState(false);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [editing, setEditing] = useState(false);
  const reducedMotion = useReducedMotion();
  const actionsVisible = desktop ? hovered || keyboardFocused : !!props.focused;
  const [actionsMounted, setActionsMounted] = useState(actionsVisible);
  const actionsOpacity = useRef(new Animated.Value(actionsVisible ? 1 : 0)).current;
  useEffect(() => {
    if (actionsVisible) setActionsMounted(true);
    const animation = Animated.timing(actionsOpacity, {
      toValue: actionsVisible ? 1 : 0,
      duration: reducedMotion ? 0 : 160,
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start(({ finished }) => {
      if (finished && !actionsVisible) setActionsMounted(false);
    });
    return () => animation.stop();
  }, [actionsVisible, actionsOpacity, reducedMotion]);
  const { entry } = props;
  const task = entry.taskId ? player.state.folded.tasks.get(entry.taskId) : undefined;
  const title = task?.title ?? entry.title;
  const intervals = [...player.state.folded.workIntervals.values()];
  const time = deriveEntryTime(entry, intervals, player.now);
  const current = player.selected?.id === entry.id;
  const disabled = player.runtimeState.pending || props.dragging;
  const rowColor =
    props.dragging || current ? theme.colors.pineSoft : hovered ? theme.colors.wash : "transparent";
  const remote = intervals.some(
    (interval) =>
      interval.entryId === entry.id &&
      interval.endedAt === null &&
      interval.deviceId !== player.state.deviceId,
  );

  function openDetails() {
    if (!entry.taskId) return setEditing(true);
    if (props.hasUpdates) navigation.openTask(entry.taskId, undefined, "updates");
    else navigation.openTask(entry.taskId);
  }

  const extraMinutes =
    time.remainingSeconds === 0 ? player.preferences.defaultAllocationMinutes : undefined;
  const allowance = extraMinutes ? `, add ${extraMinutes} minutes` : "";
  const playback: RowAction = {
    label: time.running ? "Pause" : "Play",
    icon: time.running ? "pause-outline" : "play-outline",
    accessibilityLabel: `${time.running ? "Pause" : "Start"} ${title}`,
    disabled: disabled || remote,
    onPress: () => {
      player.select(entry.id);
      void (time.running ? player.runtime.pause(entry.id) : player.runtime.play(entry.id));
    },
  };
  const finish: RowAction = {
    label: "Finish",
    icon: "checkmark-circle-outline",
    accessibilityLabel: `Finish ${title}`,
    disabled,
    onPress: () => void player.runtime.finish(entry.id),
  };
  const later: RowAction = {
    label: "Later",
    icon: "play-skip-forward-outline",
    accessibilityLabel: `Later: ${title}${allowance}`,
    disabled,
    onPress: () => void player.runtime.later(entry.id, extraMinutes),
  };
  const tomorrow: RowAction = {
    label: "Tomorrow",
    icon: "calendar-outline",
    accessibilityLabel: `Tomorrow: ${title}${allowance}`,
    disabled,
    onPress: () => void player.runtime.tomorrow(entry.id, extraMinutes),
  };
  const removeLabel = entry.kind === "break" ? "Skip break" : "Remove activity";
  const actions: RowAction[] = [playback];
  if (current)
    actions.push(finish, {
      label: "Focus",
      icon: "expand-outline",
      accessibilityLabel: `Focus on ${title}`,
      disabled,
      onPress: () => router.push("/focus"),
    });
  actions.push(later, tomorrow);

  const shortcuts = actionsMounted ? (
    <Animated.View
      pointerEvents={actionsVisible ? "auto" : "none"}
      aria-hidden={!actionsVisible}
      accessibilityElementsHidden={!actionsVisible}
      importantForAccessibility={actionsVisible ? "auto" : "no-hide-descendants"}
      style={[styles.actions, { opacity: actionsOpacity }]}
    >
      {actions.map((action) => (
        <IconButton
          outsideFocus
          key={action.label}
          name={action.icon}
          tooltip={action.label}
          accessibilityLabel={action.accessibilityLabel}
          disabled={action.disabled}
          color={action === playback ? theme.colors.pine : undefined}
          onPress={action.onPress}
        />
      ))}
    </Animated.View>
  ) : null;

  const mobileCard = compact && !desktop && !!entry.taskId;
  const handle = (
    <Pressable
      {...focus.inset}
      accessibilityRole="adjustable"
      accessibilityLabel={`Reorder ${title}`}
      accessibilityHint="Drag to reorder, or use the up and down arrow keys"
      accessibilityState={{ disabled: player.runtimeState.pending }}
      accessibilityActions={[
        ...(props.moveUp ? [{ name: "increment" as const, label: "Move up" }] : []),
        ...(props.moveDown ? [{ name: "decrement" as const, label: "Move down" }] : []),
      ]}
      onAccessibilityAction={(event) => {
        if (disabled) return;
        if (event.nativeEvent.actionName === "increment") props.moveUp?.();
        if (event.nativeEvent.actionName === "decrement") props.moveDown?.();
      }}
      onKeyDown={(event) => {
        if (disabled) return;
        if (event.nativeEvent.key === "ArrowUp" && props.moveUp) {
          event.preventDefault();
          props.moveUp();
        }
        if (event.nativeEvent.key === "ArrowDown" && props.moveDown) {
          event.preventDefault();
          props.moveDown();
        }
      }}
      {...(Platform.OS === "web" ? { delayPressIn: 0 } : {})}
      onPressIn={props.drag}
      disabled={player.runtimeState.pending}
      style={styles.handle}
    >
      <Ionicons name="reorder-two-outline" size={22} color={theme.colors.muted} />
    </Pressable>
  );
  const status = entry.taskId ? (
    <TaskStatusCircle taskId={entry.taskId} fallbackLabel={title} />
  ) : null;
  const cover = task ? (
    <TaskCover
      task={task}
      project={task.projectId ? player.state.folded.projects.get(task.projectId) : undefined}
      size={mobileCard ? 48 : 36}
    />
  ) : null;
  const details = (
    <Pressable
      accessibilityRole={entry.taskId ? "link" : "button"}
      accessibilityLabel={`Open details: ${title}`}
      delayLongPress={250}
      onLongPress={disabled ? undefined : props.drag}
      disabled={props.dragging}
      onPress={openDetails}
      style={[styles.copy, mobileCard ? styles.mobileCopy : task && { marginLeft: 10 }]}
    >
      <Text
        {...focus.label}
        selectable={false}
        style={{
          color: theme.colors.ink,
          fontSize: theme.type.row,
          fontWeight: current ? "600" : "500",
          lineHeight: 22,
        }}
      >
        {title}
      </Text>
      <TaskMetadata task={task} entry={entry} />
      {props.hasUpdates ? <Text style={{ color: theme.colors.pine }}>New email</Text> : null}
      {current ? (
        <Text style={{ color: theme.colors.muted, fontSize: theme.type.meta, marginTop: 3 }}>
          {time.running ? "Playing" : "Current"} ·{" "}
          {time.overtimeSeconds > 0
            ? `+${formatDuration(time.overtimeSeconds)} over`
            : `${formatDuration(time.remainingSeconds)} remaining`}
          {remote ? " · Running on another device" : ""}
        </Text>
      ) : null}
    </Pressable>
  );
  const controls = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        width: compact && entry.taskId && !mobileCard ? "100%" : undefined,
      }}
    >
      {desktop ? <View style={{ width: actions.length * theme.touch }}>{shortcuts}</View> : null}
      {!desktop ? (
        <IconButton
          outsideFocus
          name="ellipsis-horizontal"
          tooltip="Playback actions"
          accessibilityLabel={`Playback actions for ${title}`}
          onPress={() => props.onFocusRow?.()}
        />
      ) : null}
      {props.planButton ?? (
        <PlanControl
          title={title}
          add={false}
          running={time.running}
          disabled={disabled || time.running || remote}
          onPress={() => setRemoving(true)}
        />
      )}
    </View>
  );

  return (
    <SwipeRow
      swipeRight={current ? [playback, finish] : [playback]}
      swipeLeft={[later, tomorrow]}
      disabled={disabled}
      onSwipe={props.onSwipe}
      onFocusChange={setKeyboardFocused}
    >
      <Pressable
        tabIndex={Platform.OS === "web" ? -1 : undefined}
        onLayout={(event) => setCompact(event.nativeEvent.layout.width < 540)}
        onPointerEnter={() => setHovered(desktop)}
        onPointerMove={desktop && !hovered ? () => setHovered(true) : undefined}
        onPointerLeave={() => setHovered(false)}
        onPress={props.dragging ? undefined : openDetails}
        style={[
          styles.entry,
          mobileCard && styles.mobileCard,
          {
            backgroundColor: rowColor,
            borderColor: props.dragging ? theme.colors.pine : "transparent",
            opacity: props.dragging ? 0.9 : 1,
          },
        ]}
      >
        <View style={mobileCard ? undefined : styles.row}>
          {mobileCard ? (
            <>
              <View style={styles.mobileTop}>
                {cover}
                {details}
                {controls}
              </View>
              <View style={styles.mobileBottom}>
                {handle}
                <View style={styles.mobileStatus}>{status}</View>
              </View>
            </>
          ) : (
            <>
              {handle}
              {status}
              {cover}
              {details}
              {controls}
            </>
          )}
        </View>
        {!desktop ? shortcuts : null}
      </Pressable>
      {editing ? <EntryDetailsDialog entry={entry} onClose={() => setEditing(false)} /> : null}
      {removing ? (
        <Modal visible transparent onRequestClose={() => setRemoving(false)}>
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              padding: 20,
              backgroundColor: theme.colors.overlay,
            }}
          >
            <ModalBackdrop onPress={() => setRemoving(false)} />
            <LiftIn
              role="dialog"
              aria-label={removeLabel}
              style={{
                width: "100%",
                maxWidth: 420,
                padding: 24,
                gap: 12,
                borderRadius: radius.overlay,
                backgroundColor: theme.colors.surface,
              }}
            >
              <Text
                role="heading"
                style={{ fontSize: 22, fontWeight: "600", color: theme.colors.ink }}
              >
                {removeLabel}?
              </Text>
              <Text style={{ color: theme.colors.muted }}>
                {title} · {entry.allocationMinutes} min
              </Text>
              <Action tone="quiet" label="Keep in Today" onPress={() => setRemoving(false)} />
              <Action
                tone="danger"
                label={removeLabel}
                disabled={disabled || time.running || remote}
                onPress={() => {
                  setRemoving(false);
                  void player.runtime.execute([{ type: "day.remove", entryId: entry.id }]);
                }}
              />
            </LiftIn>
          </View>
        </Modal>
      ) : null}
    </SwipeRow>
  );
}

const styles = StyleSheet.create({
  entry: {
    position: "relative",
    borderRadius: radius.card,
    borderWidth: stroke.outline,
    paddingHorizontal: 4,
    paddingVertical: 2,
    marginVertical: 1,
  },
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  mobileCard: { paddingHorizontal: 8, paddingVertical: 6 },
  mobileTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  mobileCopy: { minWidth: 0, paddingVertical: 0 },
  mobileBottom: { flexDirection: "row", alignItems: "center", gap: 4 },
  mobileStatus: { marginLeft: "auto", minWidth: 48, alignItems: "center" },
  handle: { width: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 120, minHeight: 48, justifyContent: "center", paddingVertical: 6 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    marginLeft: "auto",
  },
});
