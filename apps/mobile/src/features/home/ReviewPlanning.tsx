import {
  quadrantLabel,
  TRAINING_TASKS,
  type MorningSuggestion,
  type Task,
  type taskTimingSummary,
} from "@yatma/core";
import { Link } from "expo-router";
import { useLayoutEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";

import { focus } from "../../ui/focus";
import type { MorningReviewAction } from "../../application/morningReview";
import { useTheme, withAlpha } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";
import { ActionRow, type RowAction } from "../../ui/ActionRow";
import { IconButton } from "../../ui/IconButton";
import { Action, PlanControl } from "../today/TodayControls";
import { ReviewRow, type MovingTask, type ReviewDrag } from "./ReviewDrag";

function amount(value: number) {
  return Number(value.toFixed(2));
}

function minutesFrom(text: string) {
  const minutes = Number(text.trim().replace(",", "."));
  return minutes > 0 && minutes <= 1440 ? minutes : null;
}

function MinutesInput(props: {
  label: string;
  autoFocus?: boolean;
  value: string;
  onChange: (text: string) => void;
  disabled: boolean;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const invalid = !minutesFrom(props.value);
  return (
    <View
      {...focus.frame}
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderRadius: radius.control,
        borderColor: invalid ? colors.danger : focused ? colors.pine : colors.line,
        borderWidth: stroke.outline,
        backgroundColor: colors.canvas,
      }}
    >
      <TextInput
        autoFocus={props.autoFocus}
        aria-invalid={invalid}
        accessibilityLabel={props.label}
        value={props.value}
        editable={!props.disabled}
        onChangeText={props.onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="decimal-pad"
        style={{
          height: 46,
          width: 86,
          paddingLeft: 4,
          paddingRight: 34,
          fontSize: 16,
          textAlign: "center",
          fontVariant: ["tabular-nums"],
          color: colors.ink,
          borderRadius: radius.control,
        }}
      />
      <Text
        pointerEvents="none"
        style={{ position: "absolute", right: 10, color: colors.muted, fontSize: 13 }}
      >
        min
      </Text>
    </View>
  );
}

/** Keep an empty list visible and give the whole area the same drop behaviour as its rows. */
export function EmptyReviewArea(props: {
  section: "today" | "suggested";
  hasSuggestions?: boolean;
  drag: ReviewDrag;
}) {
  const { colors } = useTheme();
  const today = props.section === "today";
  const active = props.drag.over === props.section;
  const showTarget = today || !!props.drag.moving;
  return (
    <View
      style={{
        minHeight: today ? 104 : 64,
        marginVertical: 4,
        borderRadius: radius.card,
        borderStyle: active ? "solid" : "dashed",
        borderWidth: active ? stroke.selected : stroke.outline,
        borderColor: active ? colors.pine : showTarget ? withAlpha(colors.pine, 0.5) : colors.line,
        backgroundColor: active
          ? withAlpha(colors.pine, 0.14)
          : showTarget
            ? colors.pineSoft
            : colors.surface,
        justifyContent: "center",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 16,
        paddingVertical: 12,
      }}
    >
      <Text
        style={{
          color: showTarget ? colors.pine : colors.muted,
          fontWeight: showTarget ? "600" : "400",
          fontSize: showTarget ? 16 : 14,
          lineHeight: 22,
          textAlign: "center",
        }}
      >
        {today
          ? "No tasks planned for today."
          : props.drag.moving
            ? "Drop here to move off today"
            : "No suggestions right now."}
      </Text>
      {today &&
        (props.hasSuggestions ? (
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: "center" }}>
            {active ? "Release to add this task." : "Drag a task here or tap its plus button."}
          </Text>
        ) : (
          <Link
            href="/tasks"
            style={{
              color: colors.pine,
              fontWeight: "600",
              padding: 12,
              textDecorationLine: "underline",
            }}
          >
            Choose tasks
          </Link>
        ))}
    </View>
  );
}

/** Explicit saves keep a blur from racing the next approval or Finish. */
export function ReviewMinutes(props: {
  label: string;
  minutes: number;
  disabled: boolean;
  onSave: (minutes: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const edit = useRef<ComponentRef<typeof View>>(null);
  const restoreFocus = useRef(false);
  // A save temporarily disables the replacement button. Let the user move on while it saves.
  useLayoutEffect(() => {
    if (!restoreFocus.current || draft !== null || props.disabled) return;
    restoreFocus.current = false;
    if (document.activeElement === document.body) edit.current?.focus();
  }, [draft, props.disabled]);
  if (draft === null)
    return (
      <Action
        buttonRef={edit}
        selected
        label={`${amount(props.minutes)} min`}
        accessibilityLabel={`Edit ${props.label}`}
        disabled={props.disabled}
        onPress={() => setDraft(String(props.minutes))}
      />
    );
  const minutes = minutesFrom(draft);
  function closeEditor() {
    restoreFocus.current = Platform.OS === "web";
    setDraft(null);
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
      <MinutesInput
        autoFocus
        label={props.label}
        value={draft}
        onChange={setDraft}
        disabled={props.disabled}
      />
      <IconButton
        name="checkmark-outline"
        accessibilityLabel={`Save ${props.label}`}
        disabled={!minutes || props.disabled}
        onPress={() => {
          if (minutes) props.onSave(minutes);
          closeEditor();
        }}
      />
      <IconButton
        name="close-outline"
        accessibilityLabel={`Cancel editing ${props.label}`}
        onPress={closeEditor}
      />
    </View>
  );
}

export function DayLoad(props: {
  planned: number;
  budget: number;
  timing: ReturnType<typeof taskTimingSummary>;
  disabled: boolean;
  setBudget: (minutes: number) => void;
}) {
  const { colors } = useTheme();
  const { paired, estimatedMinutes, actualMinutes, remaining, reported, totalMinutes } =
    props.timing;
  const left = amount(props.budget - props.planned);
  const accent = left < 0 ? colors.danger : colors.pine;
  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text style={{ color: colors.ink, fontSize: 17, fontWeight: "600" }}>
          Time available for tasks
        </Text>
        <ReviewMinutes
          label="available minutes"
          minutes={props.budget}
          disabled={props.disabled}
          onSave={props.setBudget}
        />
      </View>
      <View style={{ backgroundColor: colors.wash, borderRadius: radius.round, height: 8 }}>
        <View
          style={{
            width: `${Math.min(100, (props.planned / props.budget) * 100)}%`,
            borderRadius: radius.round,
            height: 8,
            backgroundColor: accent,
          }}
        />
      </View>
      <Text accessibilityLiveRegion="polite" style={{ color: accent, fontWeight: "600" }}>
        {amount(props.planned)} min planned ·{" "}
        {left === 0 ? "Day full" : left > 0 ? `${left} min left` : `${-left} min over`}
      </Text>
      <Text style={{ color: colors.muted, lineHeight: 20 }}>
        {remaining
          ? `Training mode · ${reported} of ${TRAINING_TASKS} tasks timed. Enter actual minutes when you finish a task.`
          : "Training complete · Reporting time is optional."}
        {paired
          ? `\nFor ${paired} estimated ${paired === 1 ? "task" : "tasks"}, you planned ${amount(estimatedMinutes)} min and reported ${amount(actualMinutes)} min.`
          : reported
            ? `\n${amount(totalMinutes)} min reported so far.`
            : ""}
      </Text>
    </View>
  );
}

function suggestionReason(task: MorningSuggestion, yesterday: string) {
  switch (task.signal) {
    case "reply":
      if (task.replyFollowUp || task.items.some((item) => item.gmailMatched))
        return task.messages > 1 ? `${task.messages} new replies` : "Reply received";
      return task.messages > 1 ? `${task.messages} new emails` : "New email";
    case "followUp":
      return task.replyFollowUp
        ? `Follow up · Due ${task.replyFollowUp.followUpOn}`
        : "Follow up today";
    case "capture":
      return task.items.some((item) => item.disposition === "later")
        ? "Review again"
        : "Captured task";
    case "returned":
      return "Moved off today";
    case "carryover":
      return task.scheduledDate === yesterday
        ? "Planned yesterday"
        : `Planned for ${task.scheduledDate}`;
    case "priority":
      if (task.priority)
        return `${task.priority[0]!.toUpperCase()}${task.priority.slice(1)} priority`;
      return task.quadrant ? quadrantLabel(task.quadrant) : "Previously ranked";
  }
}

export function PlanButton({
  item,
  drag,
  running,
}: {
  item: MovingTask;
  drag: ReviewDrag;
  running?: boolean;
}) {
  const add = item.section === "suggested";
  const disabled = drag.disabled || !!running || (add && !item.minutes);
  return (
    <PlanControl
      title={item.title}
      add={add}
      disabled={disabled}
      running={!!running}
      onPress={() => drag.menu(item, add ? "add" : "remove")}
    />
  );
}

export function SuggestionRow(props: {
  task: MorningSuggestion;
  initialMinutes: number;
  drag: ReviewDrag;
  yesterday: string;
  available: number;
  disabled: boolean;
  open: () => void;
  apply: (action: MorningReviewAction, message: string) => void;
}) {
  const { colors } = useTheme();
  const stacked = props.drag.compact;
  const { task, disabled, apply } = props;
  const [draft, setDraft] = useState(String(props.initialMinutes));
  const minutes = minutesFrom(draft);
  const reason = suggestionReason(task, props.yesterday);
  const item: MovingTask = {
    id: task.id,
    title: task.title,
    section: "suggested",
    minutes,
    reviewKey: props.drag.reviewKey,
  };
  const details = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Review ${task.title}`}
      onPress={props.open}
      style={{ minHeight: 48, justifyContent: "center", gap: 3, paddingRight: 8 }}
    >
      <Text
        {...focus.label}
        style={{ color: colors.ink, fontSize: 16, fontWeight: "500", lineHeight: 22 }}
      >
        {task.title}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>{reason}</Text>
    </Pressable>
  );
  const estimate = (
    <MinutesInput
      label={`Estimate minutes for ${task.title}`}
      value={draft}
      onChange={setDraft}
      disabled={disabled}
    />
  );
  function action(
    kind: "done" | "tomorrow" | "next_week" | "cancel",
    label: string,
    icon: RowAction["icon"],
    message: string,
  ): RowAction {
    return {
      icon,
      label,
      accessibilityLabel: `${label} · ${task.title}`,
      disabled,
      danger: kind === "cancel",
      onPress: () =>
        kind === "cancel"
          ? props.drag.menu(item, "cancel")
          : apply({ kind, taskId: task.id }, `${task.title} ${message}.`),
    };
  }
  return (
    <ReviewRow drag={props.drag} item={item}>
      <ActionRow
        title={task.title}
        surface={colors.surface}
        trailing={stacked ? undefined : estimate}
        footer={stacked ? estimate : undefined}
        endAction={<PlanButton item={item} drag={props.drag} />}
        disabled={disabled}
        swipeRight={[
          action("done", "Done", "checkmark-circle-outline", "completed"),
          action("cancel", "Cancel", "close-circle-outline", "cancelled"),
        ]}
        swipeLeft={[
          action("tomorrow", "Tomorrow", "calendar-outline", "moved to tomorrow"),
          action("next_week", "Next week", "calendar-number-outline", "moved to next Monday"),
        ]}
      >
        {details}
      </ActionRow>
      {!minutes ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginTop: 8 }}>
          Enter a positive estimate up to 1440 minutes.
        </Text>
      ) : null}
      {!task.scheduledDate && minutes && minutes > props.available ? (
        <Text style={{ color: colors.danger, marginTop: 8 }}>
          Adding this would put you {amount(minutes - props.available)} min over.
        </Text>
      ) : null}
    </ReviewRow>
  );
}

/** Keep time visible before revealing the actions that change the plan. */
export function PlannedTaskRow(props: {
  drag: ReviewDrag;
  task: Task;
  first: boolean;
  last: boolean;
  hasUpdates: boolean;
  running: boolean;
  minutes: number;
  reviewing: boolean;
  disabled: boolean;
  open: () => void;
  apply: (action: MorningReviewAction, message: string) => void;
}) {
  const { colors } = useTheme();
  const { task, apply, disabled } = props;
  function move(up: boolean): RowAction {
    const direction = up ? "up" : "down";
    return {
      label: up ? "Move up" : "Move down",
      icon: up ? "arrow-up-outline" : "arrow-down-outline",
      accessibilityLabel: `Move ${task.title} ${direction}`,
      disabled: disabled || (up ? props.first : props.last),
      onPress: () => apply({ kind: direction, taskId: task.id }, "Order updated."),
    };
  }
  const item: MovingTask = {
    id: task.id,
    title: task.title,
    section: "today",
    minutes: props.minutes,
    reviewKey: props.drag.reviewKey,
  };
  const time = props.reviewing ? (
    <View style={{ minWidth: 88 }}>
      <ReviewMinutes
        label={`planned minutes for ${task.title}`}
        minutes={props.minutes}
        disabled={disabled}
        onSave={(minutes) => apply({ kind: "allocate", taskId: task.id, minutes }, "Time updated.")}
      />
    </View>
  ) : (
    <Text style={{ color: colors.muted }}>{amount(props.minutes)} min</Text>
  );
  return (
    <ReviewRow drag={props.drag} item={item}>
      <ActionRow
        title={task.title}
        surface={colors.surface}
        disabled={disabled}
        trailing={props.drag.compact ? undefined : time}
        footer={props.drag.compact ? time : undefined}
        endAction={<PlanButton item={item} drag={props.drag} running={props.running} />}
        swipeRight={[move(true), move(false)]}
        swipeLeft={[
          {
            label: "Suggest",
            icon: "return-down-back-outline",
            accessibilityLabel: `Move ${task.title} to suggested`,
            disabled: disabled || props.running,
            onPress: () =>
              apply(
                { kind: "suggest", taskId: task.id, beforeTaskId: null },
                "Task moved to suggestions.",
              ),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={props.open}
          style={{
            minHeight: 48,
            justifyContent: "center",
            paddingRight: 8,
            gap: 3,
          }}
        >
          <Text
            {...focus.label}
            style={{ color: colors.ink, fontSize: 16, fontWeight: "500", lineHeight: 22 }}
          >
            {task.title}
          </Text>
          {props.running ? (
            <Text style={{ color: colors.pine, fontSize: 13 }}>
              Timer running · Pause in Today to move
            </Text>
          ) : null}
          {props.hasUpdates ? (
            <Text style={{ color: colors.pine, fontSize: 13 }}>New email</Text>
          ) : null}
        </Pressable>
      </ActionRow>
    </ReviewRow>
  );
}
