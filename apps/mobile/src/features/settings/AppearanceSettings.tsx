import { Ionicons } from "@expo/vector-icons";
import { Alert, Platform, Pressable, StyleSheet, Text, View, type ViewProps } from "react-native";

import { accents, type AccentId } from "../../theme/accents";
import type { AppearanceMode } from "../../theme/appearance";
import { useAppearance, useTheme } from "../../theme/theme";

const modes = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
] as const satisfies ReadonlyArray<{ readonly id: AppearanceMode; readonly label: string }>;

/** Tab visits the selected value once. Arrow keys move and select within its group. */
function moveRadio(event: Parameters<NonNullable<ViewProps["onKeyDown"]>>[0]) {
  const key = event.nativeEvent.key;
  if (!["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].includes(key)) return;
  if (typeof HTMLElement === "undefined" || !(event.currentTarget instanceof HTMLElement)) return;
  const options = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'));
  const index = options.findIndex(option => option === document.activeElement);
  if (index === -1) return;
  event.preventDefault();
  const step = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
  const next = options[(index + step + options.length) % options.length];
  next?.focus();
  next?.click();
}

/** Colour swatches and light, dark, or system appearance. */
export function AppearanceSettings() {
  const theme = useTheme();
  const { preference, setPreference } = useAppearance();

  function chooseAccent(accent: AccentId) {
    void setPreference({ mode: preference.mode, accent }).catch(reportSaveError);
  }

  function chooseMode(mode: AppearanceMode) {
    void setPreference({ mode, accent: preference.accent }).catch(reportSaveError);
  }

  return (
    <View>
      <Text style={[styles.label, { color: theme.colors.muted }]}>Colour</Text>
      <View role="radiogroup" accessibilityLabel="Colour" onKeyDown={moveRadio} style={styles.swatches}>
        {accents.map((accent) => {
          const selected = preference.accent === accent.id;
          const fill = theme.scheme === "dark" ? accent.dark : accent.light;
          const mark = theme.scheme === "dark" ? accent.onDark : accent.onLight;
          return (
            <Pressable
              key={accent.id}
              accessibilityRole="radio"
              tabIndex={Platform.OS === "web" ? (selected ? 0 : -1) : undefined}
              accessibilityLabel={`${accent.label} theme`}
              aria-checked={selected}
              accessibilityState={{ checked: selected }}
              onPress={() => chooseAccent(accent.id)}
              style={[
                styles.swatchHit,
                { borderColor: selected ? theme.colors.ink : "transparent" },
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: fill }]}>
                {selected ? <Ionicons name="checkmark" size={16} color={mark} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.chosen, { color: theme.colors.ink }]}>
        {accents.find((accent) => accent.id === preference.accent)?.label}
      </Text>

      <Text style={[styles.label, { color: theme.colors.muted, marginTop: 16 }]}>Appearance</Text>
      <View role="radiogroup" accessibilityLabel="Appearance" onKeyDown={moveRadio} style={[styles.modes, { backgroundColor: theme.colors.wash }]}>
        {modes.map((mode) => {
          const selected = preference.mode === mode.id;
          return (
            <Pressable
              key={mode.id}
              accessibilityRole="radio"
              tabIndex={Platform.OS === "web" ? (selected ? 0 : -1) : undefined}
              accessibilityLabel={`${mode.label} appearance`}
              aria-checked={selected}
              accessibilityState={{ checked: selected }}
              onPress={() => chooseMode(mode.id)}
              style={[
                styles.mode,
                selected
                  ? {
                      backgroundColor: theme.colors.surface,
                      ...selectedShadow,
                    }
                  : null,
              ]}
            >
              <Text
                style={{
                  color: selected ? theme.colors.ink : theme.colors.muted,
                  fontSize: 13,
                  fontWeight: selected ? "600" : "500",
                }}
              >
                {mode.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.preview, { backgroundColor: theme.colors.wash }]}
      >
        <View style={[styles.previewMark, { borderColor: theme.colors.pine }]} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.colors.ink, fontSize: 15, fontWeight: "500" }}>
            Plan the day
          </Text>
          <Text style={{ color: theme.colors.pine, fontSize: 12, marginTop: 2 }}>Today</Text>
        </View>
      </View>
    </View>
  );
}

function reportSaveError(error: unknown) {
  Alert.alert(
    "Could not save theme",
    error instanceof Error ? error.message : "The theme is applied for this session.",
  );
}

const selectedShadow = {
  boxShadow: "0 1px 3px rgba(17, 18, 22, 0.12)",
} as const;

const styles = StyleSheet.create({
  label: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
  },
  swatches: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  swatchHit: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  chosen: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "600",
  },
  modes: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  mode: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  preview: {
    marginTop: 16,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  previewMark: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
});
