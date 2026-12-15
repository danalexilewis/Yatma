import { addCalendarDays, scheduledDateForPreset, startOfNextMonth, type Task } from "@yatma/core";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { LiftIn } from "../../ui/Motion";
import type { AddPlacement } from "../../application/morningReview";
import { useTheme } from "../../theme/theme";
import { DateEditor } from "../../ui/DateEditor";
import { radius, stroke } from "../../ui/geometry";
import type { MovingTask } from "./ReviewDrag";
import type { ReviewSlot } from "./reviewDrop";

const headings = {
  move: "Move task",
  add: "Add to today",
  remove: "Remove from today",
  future: "Choose a future date",
  cancel: "Cancel task?",
};
export type ReviewMenu = { task: MovingTask; mode: keyof typeof headings };

/** Each entry point opens its own choices. No scheduling or timer changes happen on open. */
export function ReviewMoveDialog(
  props: ReviewMenu & {
    date: string;
    rows: readonly Task[];
    playing?: string | undefined;
    move: (slot: ReviewSlot) => void;
    add: (placement: AddPlacement) => void;
    defer: (date: string | null) => void;
    remove: () => void;
    cancelTask: (reason: string) => void;
    close: () => void;
  },
) {
  const { task, rows, date, close, move, defer, mode } = props;
  const { colors } = useTheme();
  const [confirming, setConfirming] = useState(mode === "cancel");
  const [reason, setReason] = useState("");
  const index = rows.findIndex((row) => row.id === task.id);
  const tomorrow = addCalendarDays(date, 1);
  const monday = scheduledDateForPreset(date, "next_week")!;
  const month = startOfNextMonth(date);
  const format = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

  function option(label: string, onPress: () => void, detail?: string, danger = false) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 52,
          paddingHorizontal: 8,
          gap: 12,
          borderRadius: radius.control,
          backgroundColor: pressed ? colors.wash : "transparent",
        })}
      >
        <Text
          style={{ color: danger ? colors.danger : colors.pine, fontWeight: "600", fontSize: 16 }}
        >
          {label}
        </Text>
        {detail ? (
          <Text
            numberOfLines={2}
            style={{ color: colors.muted, flexShrink: 1, textAlign: "right" }}
          >
            {detail}
          </Text>
        ) : null}
      </Pressable>
    );
  }

  function choices() {
    if (confirming)
      return (
        <View style={{ paddingHorizontal: 8, gap: 12, paddingVertical: 12 }}>
          <Text style={{ color: colors.ink, fontWeight: "500" }}>
            Reason for cancelling (optional)
          </Text>
          <TextInput
            accessibilityLabel="Cancellation reason"
            multiline
            maxLength={280}
            value={reason}
            onChangeText={setReason}
            placeholder="Why is this no longer needed?"
            placeholderTextColor={colors.muted}
            style={{
              color: colors.ink,
              fontSize: 16,
              minHeight: 96,
              padding: 12,
              textAlignVertical: "top",
              borderWidth: stroke.outline,
              borderRadius: radius.control,
              borderColor: colors.line,
              backgroundColor: colors.canvas,
            }}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => props.cancelTask(reason)}
            style={({ pressed }) => ({
              minHeight: 48,
              borderRadius: radius.control,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: stroke.outline,
              borderColor: colors.danger,
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <Text style={{ color: colors.danger, fontSize: 16, fontWeight: "600" }}>
              Confirm cancellation
            </Text>
          </Pressable>
        </View>
      );
    if (mode === "add")
      return (
        <>
          {option(
            "Start now",
            () => props.add("now"),
            props.playing ? "Switch the timer" : "Start the timer",
          )}
          {option(
            "Set next",
            () => props.add("next"),
            props.playing ? "After " + props.playing : "First in Today",
          )}
          {option("Add to end", () => props.add("end"), "Last in Today")}
        </>
      );
    return (
      <>
        {mode === "move" ? (
          <View style={{ borderBottomWidth: stroke.divider, borderColor: colors.line }}>
            {index > 0
              ? option("Move up", () =>
                  move({ section: task.section, beforeTaskId: rows[index - 1]!.id }),
                )
              : null}
            {index >= 0 && index < rows.length - 1
              ? option("Move down", () =>
                  move({ section: task.section, beforeTaskId: rows[index + 2]?.id ?? null }),
                )
              : null}
            {task.section === "today"
              ? option("Move to suggested", () =>
                  move({ section: "suggested", beforeTaskId: null }),
                )
              : option("Add to today", () => move({ section: "today", beforeTaskId: null }))}
          </View>
        ) : null}
        {option("Tomorrow", () => defer(tomorrow), format.format(new Date(tomorrow)))}
        {option("Next week", () => defer(monday), format.format(new Date(monday)))}
        {option("Next month", () => defer(month), format.format(new Date(month)))}
        {mode === "remove" ? (
          <>
            {option("Unschedule", props.remove, "Keep in Tasks")}
            {option("Cancel task", () => setConfirming(true), undefined, true)}
          </>
        ) : (
          <View style={{ paddingHorizontal: 8, marginVertical: 6 }}>
            <DateEditor
              value={null}
              label="Future date"
              showQuickChoices={false}
              onSave={async (value) => defer(value)}
            />
          </View>
        )}
      </>
    );
  }

  return (
    <Modal transparent visible onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          backgroundColor: colors.overlay,
          padding: 20,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Pressable
          accessible={false}
          focusable={false}
          onPress={close}
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
        />
        <LiftIn
          role="dialog"
          aria-label={headings[confirming ? "cancel" : mode]}
          style={{
            maxWidth: 420,
            width: "100%",
            maxHeight: "90%",
            backgroundColor: colors.surface,
            padding: 16,
            borderRadius: radius.overlay,
          }}
        >
          <ScrollView keyboardShouldPersistTaps="handled">
            <View
              style={{
                paddingHorizontal: 8,
                gap: 6,
                paddingVertical: 12,
                borderBottomWidth: stroke.divider,
                borderColor: colors.line,
              }}
            >
              <Text role="heading" style={{ color: colors.ink, fontSize: 22, fontWeight: "600" }}>
                {headings[confirming ? "cancel" : mode]}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 21 }}>
                {task.title}
              </Text>
            </View>
            {choices()}
            <View style={{ borderTopWidth: stroke.divider, borderColor: colors.line }}>
              {option(
                confirming ? "Keep task" : mode === "remove" ? "Keep in Today" : "Cancel",
                close,
              )}
            </View>
          </ScrollView>
        </LiftIn>
      </KeyboardAvoidingView>
    </Modal>
  );
}
