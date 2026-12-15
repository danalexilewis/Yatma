import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  Alert,
  TextInput,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewProps,
} from "react-native";

import { textField } from "../../ui/inputStyle";
import { focus } from "../../ui/focus";
import { accentById, accents } from "../../theme/accents";
import type { AppearanceMode, SurfacePreference } from "../../theme/appearance";
import { createTheme, useAppearance } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";

const modes = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
] as const satisfies ReadonlyArray<{ readonly id: AppearanceMode; readonly label: string }>;

const surfaces = [
  { id: "match", label: "Match accent" },
  { id: "neutral", label: "Neutral" },
  ...accents,
] as const satisfies ReadonlyArray<{ readonly id: SurfacePreference; readonly label: string }>;

/** Tab visits the selected value once. Arrow keys move and select within its group. */
function moveRadio(event: Parameters<NonNullable<ViewProps["onKeyDown"]>>[0]) {
  const key = event.nativeEvent.key;
  if (!["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].includes(key)) return;
  if (typeof HTMLElement === "undefined" || !(event.currentTarget instanceof HTMLElement)) return;
  const options = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'));
  const index = options.findIndex((option) => option === document.activeElement);
  if (index === -1) return;
  event.preventDefault();
  const step = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
  const next = options[(index + step + options.length) % options.length];
  next?.focus();
  next?.click();
}

/** Choose an accent, a surface palette and a light, dark, or system appearance. */
export function AppearanceSettings() {
  const { theme, preference, setPreference } = useAppearance();
  const colors = theme.colors;
  const [paletteWidth, setPaletteWidth] = useState(0);
  // Keep both palettes on the same columns, including in a split settings pane.
  const cellWidth = paletteWidth >= 544 ? "12.5%" : "25%";

  return (
    <View onLayout={(event) => setPaletteWidth(event.nativeEvent.layout.width)}>
      <Text style={[styles.label, { color: colors.muted, marginBottom: 6 }]}>Assistant name</Text>
      <TextInput
        accessibilityLabel="Assistant name"
        maxLength={32}
        style={[textField(colors), { marginBottom: 20 }]}
        placeholder="Cogsworth"
        placeholderTextColor={colors.muted}
        value={preference.assistantName ?? "Cogsworth"}
        onChangeText={(assistantName) =>
          void setPreference({ ...preference, assistantName }).catch(reportSaveError)
        }
      />
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.muted }]}>Accent</Text>
        <Text style={[styles.label, { color: colors.ink }]}>
          {accentById(preference.accent).label}
        </Text>
      </View>
      <View
        role="radiogroup"
        accessibilityLabel="Accent"
        onKeyDown={moveRadio}
        style={styles.swatches}
      >
        {accents.map((accent) => {
          const selected = preference.accent === accent.id;
          const fill = accent[theme.scheme];
          const mark = theme.scheme === "dark" ? accent.onDark : accent.onLight;
          return (
            <Pressable
              key={accent.id}
              accessibilityRole="radio"
              tabIndex={Platform.OS === "web" ? (selected ? 0 : -1) : undefined}
              accessibilityLabel={`${accent.label} accent`}
              aria-checked={selected}
              accessibilityState={{ checked: selected }}
              onPress={() =>
                void setPreference({ ...preference, accent: accent.id }).catch(reportSaveError)
              }
              style={[styles.swatchHit, { width: cellWidth }]}
            >
              <View
                {...focus.mark}
                style={[styles.swatchRing, { borderColor: selected ? colors.ink : "transparent" }]}
              >
                <View style={[styles.swatch, { backgroundColor: fill }]}>
                  {selected ? <Ionicons name="checkmark" size={16} color={mark} /> : null}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, styles.sectionLabel, { color: colors.muted }]}>Surfaces</Text>
      <View
        role="radiogroup"
        accessibilityLabel="Surfaces"
        onKeyDown={moveRadio}
        style={styles.swatches}
      >
        {surfaces.map((surface) => {
          const automatic = surface.id === "match" || surface.id === "neutral";
          const selected = preference.surface === surface.id;
          const sample = createTheme(theme.scheme, preference.accent, surface.id).colors;
          return (
            <Pressable
              key={surface.id}
              accessibilityRole="radio"
              tabIndex={Platform.OS === "web" ? (selected ? 0 : -1) : undefined}
              accessibilityLabel={
                surface.id === "match" ? surface.label : `${surface.label} surfaces`
              }
              aria-checked={selected}
              accessibilityState={{ checked: selected }}
              onPress={() =>
                void setPreference({ ...preference, surface: surface.id }).catch(reportSaveError)
              }
              style={[
                styles.surfaceChoice,
                { width: automatic ? "50%" : cellWidth },
                automatic && styles.automatic,
              ]}
            >
              <View
                {...focus.mark}
                style={[
                  styles.surfaceSwatch,
                  {
                    backgroundColor: sample.chrome,
                    borderColor: selected ? colors.ink : colors.line,
                    borderWidth: selected ? stroke.selected : stroke.outline,
                  },
                ]}
              >
                <View
                  style={[
                    styles.surfaceSample,
                    { backgroundColor: sample.surface, borderColor: sample.line },
                  ]}
                >
                  {selected ? <Ionicons name="checkmark" size={15} color={sample.ink} /> : null}
                  {!selected && surface.id === "match" ? (
                    <Ionicons name="link-outline" size={15} color={sample.muted} />
                  ) : null}
                </View>
              </View>
              <Text
                style={[
                  styles.surfaceLabel,
                  {
                    color: selected ? colors.ink : colors.muted,
                    fontWeight: selected ? "600" : "500",
                  },
                ]}
              >
                {surface.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, styles.sectionLabel, { color: colors.muted }]}>Appearance</Text>
      <View
        role="radiogroup"
        accessibilityLabel="Appearance"
        onKeyDown={moveRadio}
        style={[styles.modes, { backgroundColor: colors.wash }]}
      >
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
              onPress={() =>
                void setPreference({ ...preference, mode: mode.id }).catch(reportSaveError)
              }
              style={[
                styles.mode,
                selected
                  ? {
                      backgroundColor: colors.surface,
                      ...selectedShadow,
                    }
                  : null,
              ]}
            >
              <Text
                style={{
                  color: selected ? colors.ink : colors.muted,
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
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.preview, { backgroundColor: colors.chrome, borderColor: colors.line }]}
      >
        <View
          style={[
            styles.previewCanvas,
            { backgroundColor: colors.canvas, borderColor: colors.line },
          ]}
        >
          <View
            style={[
              styles.previewCard,
              { backgroundColor: colors.surface, borderColor: colors.line },
            ]}
          >
            <View style={[styles.previewMark, { backgroundColor: colors.pine }]}>
              <Ionicons name="checkmark" size={12} color={colors.onPine} />
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={{ color: colors.ink, fontSize: 15, fontWeight: "500" }}>
                Plan the day
              </Text>
              <Text style={{ color: colors.pine, fontSize: 12, marginTop: 2 }}>Today</Text>
            </View>
          </View>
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
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
  },
  sectionLabel: {
    marginTop: 16,
  },
  swatches: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 6,
  },
  swatchHit: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchRing: {
    width: 44,
    height: 44,
    borderRadius: radius.round,
    borderWidth: stroke.selected,
    alignItems: "center",
    justifyContent: "center",
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
  },
  surfaceChoice: {
    minHeight: 60,
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 4,
    paddingVertical: 4,
  },
  automatic: {
    flexDirection: "row",
    minHeight: 48,
    justifyContent: "center",
    gap: 6,
  },
  surfaceSwatch: {
    width: 46,
    height: 32,
    borderRadius: radius.tile,
    padding: 4,
    paddingLeft: 10,
  },
  surfaceSample: {
    flex: 1,
    borderWidth: stroke.outline,
    borderRadius: radius.detail,
    alignItems: "center",
    justifyContent: "center",
  },
  surfaceLabel: {
    textAlign: "center",
    flexShrink: 1,
    fontSize: 12,
  },
  modes: {
    flexDirection: "row",
    borderRadius: radius.card,
    padding: 3,
    gap: 2,
  },
  mode: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  preview: {
    marginTop: 16,
    borderRadius: radius.card,
    borderWidth: stroke.outline,
    padding: 8,
    paddingLeft: 24,
  },
  previewCanvas: {
    borderRadius: radius.tile,
    borderWidth: stroke.outline,
    padding: 8,
  },
  previewCard: {
    borderRadius: radius.tile,
    borderWidth: stroke.outline,
    padding: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  previewMark: {
    width: 18,
    height: 18,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
  },
});
