import { useEffect, useState, type ComponentRef, type Ref } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useTheme } from "../../theme/theme";
import { IconButton } from "../../ui/IconButton";
import { radius, stroke } from "../../ui/geometry";

export function MinutesField(props: {
  readonly label: string;
  readonly value: number;
  readonly disabled?: boolean;
  readonly onSave: (minutes: number) => Promise<unknown>;
}) {
  const theme = useTheme();
  const [draft, setDraft] = useState(String(props.value));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setDraft(String(props.value));
  }, [props.value]);
  async function save() {
    const minutes = Number(draft);
    if (!(minutes > 0 && minutes <= 1440)) {
      setError("Use a positive allocation up to 1440 minutes.");
      return;
    }
    setError(null);
    if (minutes !== props.value) await props.onSave(minutes);
  }
  return (
    <View style={{ gap: 4, marginTop: 8 }}>
      <View style={styles.backlogRow}>
        <Text style={{ flex: 1, color: theme.colors.muted, fontSize: theme.type.meta }}>
          {props.label}
        </Text>
        <TextInput
          accessibilityLabel={props.label}
          value={draft}
          onChangeText={setDraft}
          editable={!props.disabled}
          keyboardType="decimal-pad"
          onBlur={() => void save()}
          onSubmitEditing={() => void save()}
          style={[
            styles.input,
            {
              color: theme.colors.ink,
              borderColor: theme.colors.inputBorder,
              minWidth: 64,
              maxWidth: 110,
            },
          ]}
        />
        <Text style={{ color: theme.colors.muted }}>min</Text>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function Action(props: {
  readonly tone?: "danger" | "quiet";
  readonly buttonRef?: Ref<ComponentRef<typeof View>>;
  readonly label: string;
  readonly accessibilityLabel?: string;
  readonly disabled?: boolean;
  readonly selected?: boolean;
  readonly expanded?: boolean;
  readonly onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      ref={props.buttonRef}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityState={{
        disabled: props.disabled,
        selected: props.selected,
        expanded: props.expanded,
      }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[
        styles.button,
        {
          backgroundColor: props.selected ? theme.colors.pineSoft : "transparent",
          opacity: props.disabled ? 0.45 : 1,
        },
      ]}
    >
      <Text
        style={{
          color:
            props.tone === "danger"
              ? theme.colors.danger
              : props.tone === "quiet"
                ? theme.colors.muted
                : theme.colors.pine,
          fontWeight: props.tone === "quiet" ? "400" : "600",
          fontSize: 14,
        }}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backlogRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  button: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.control,
  },
  input: {
    minHeight: 44,
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    paddingHorizontal: 10,
    fontSize: 15,
  },
});

/** A consistent add or remove target across the stack and review rows. */
export function PlanControl({
  title,
  add,
  running,
  disabled,
  onPress,
}: {
  title: string;
  add: boolean;
  running: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <IconButton
      name={add ? "add-outline" : "remove-outline"}
      size={24}
      color={add ? colors.pine : colors.muted}
      accessibilityLabel={add ? "Add " + title + " to today" : "Remove " + title + " from today"}
      tooltip={
        running ? "Pause before removing this item" : add ? "Add to today" : "Remove from today"
      }
      disabled={disabled}
      onPress={onPress}
      style={{
        minWidth: 48,
        minHeight: 48,
        borderRadius: radius.control,
        backgroundColor: add ? colors.pineSoft : colors.wash,
        opacity: disabled ? 0.45 : 1,
      }}
    />
  );
}
