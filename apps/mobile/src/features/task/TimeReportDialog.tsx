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
import type { TimeReport, TimeRequest } from "../../application/completionTime";
import { useAppStore } from "../../state/atoms";
import { useTheme } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";
import { formatDuration } from "../player/time";

/** Present the current workspace's completion request above any task surface. */
export function TimeReportPrompt() {
  const { timeRequest, closeTimeRequest } = useAppStore();
  if (!timeRequest) return null;
  return (
    <TimeReportDialog
      request={timeRequest}
      onSave={closeTimeRequest}
      onCancel={() => closeTimeRequest()}
    />
  );
}

/** A blank answer is intentional. Estimates and elapsed time are references, never answers. */
function TimeReportDialog(props: {
  request: TimeRequest;
  onSave: (reports: readonly TimeReport[]) => void;
  onCancel: () => void;
}) {
  const { colors, touch } = useTheme();
  const [values, setValues] = useState<Record<string, string>>({});
  const { tasks } = props.request;
  const reports = tasks.map(({ task, updatedAt }) => ({
    taskId: task.id,
    updatedAt,
    minutes: values[task.id]?.trim() ? Number(values[task.id]?.replace(",", ".")) : null,
  }));
  const empty = reports.every(({ minutes }) => minutes === null);
  const valid =
    !empty &&
    reports.every(({ minutes }) => minutes === null || (Number.isFinite(minutes) && minutes > 0));
  return (
    <Modal transparent visible onRequestClose={props.onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          padding: 20,
          backgroundColor: colors.overlay,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <LiftIn
          style={{
            width: "100%",
            maxWidth: 440,
            maxHeight: "90%",
            backgroundColor: colors.canvas,
            borderRadius: radius.overlay,
            padding: 22,
            gap: 12,
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12, padding: 5 }}
          >
            <Text role="heading" style={{ color: colors.ink, fontSize: 23, fontWeight: "600" }}>
              How long did it take?
            </Text>
            <Text style={{ color: colors.muted, lineHeight: 20 }}>
              Logging time is optional. Enter total minutes worked, including earlier days.
              {tasks.length > 1 ? " Leave any unknown times blank." : ""}
            </Text>
            {tasks.map(({ task, trackedSeconds }) => (
              <View key={task.id} style={{ gap: 6 }}>
                <Text style={{ color: colors.ink, fontSize: 17, fontWeight: "500" }}>
                  {task.title}
                </Text>
                {task.estimateMinutes != null || trackedSeconds > 0 ? (
                  <Text style={{ color: colors.muted }}>
                    {[
                      task.estimateMinutes != null && `Estimated ${task.estimateMinutes} min`,
                      trackedSeconds > 0 && `Tracked ${formatDuration(trackedSeconds)} (min:sec)`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                ) : null}
                <TextInput
                  accessibilityLabel={`Actual minutes for ${task.title}`}
                  value={values[task.id] ?? ""}
                  keyboardType="decimal-pad"
                  placeholder="Actual minutes"
                  placeholderTextColor={colors.muted}
                  onChangeText={(text) =>
                    setValues((previous) => ({ ...previous, [task.id]: text }))
                  }
                  onSubmitEditing={() => {
                    if (valid) props.onSave(reports);
                  }}
                  style={{
                    minHeight: touch,
                    paddingHorizontal: 12,
                    borderWidth: stroke.outline,
                    borderColor: colors.inputBorder,
                    color: colors.ink,
                    fontSize: 16,
                    borderRadius: radius.control,
                  }}
                />
              </View>
            ))}
            {empty ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => props.onSave(reports)}
                style={{
                  minHeight: touch,
                  justifyContent: "center",
                  alignItems: "center",
                  backgroundColor: colors.pineSoft,
                  borderRadius: radius.control,
                }}
              >
                <Text style={{ color: colors.pine, fontWeight: "600", textAlign: "center" }}>
                  Complete without logging time
                </Text>
              </Pressable>
            ) : !valid ? (
              <Text accessibilityRole="alert" style={{ color: colors.danger }}>
                Enter a positive number of minutes or leave the field blank.
              </Text>
            ) : null}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <Pressable
                accessibilityRole="button"
                onPress={props.onCancel}
                style={{ minHeight: touch, justifyContent: "center", paddingHorizontal: 12 }}
              >
                <Text style={{ color: colors.ink }}>Keep open</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={!valid}
                onPress={() => props.onSave(reports)}
                style={{
                  minHeight: touch,
                  paddingHorizontal: 16,
                  justifyContent: "center",
                  backgroundColor: colors.pine,
                  opacity: valid ? 1 : 0.5,
                  borderRadius: radius.control,
                }}
              >
                <Text style={{ color: colors.onPine, fontWeight: "600" }}>Save and complete</Text>
              </Pressable>
            </View>
          </ScrollView>
        </LiftIn>
      </KeyboardAvoidingView>
    </Modal>
  );
}
