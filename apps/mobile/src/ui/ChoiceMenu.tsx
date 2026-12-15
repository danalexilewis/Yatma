import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type PressableStateCallbackType,
} from "react-native";
import { useTheme } from "../theme/theme";
import { useReducedMotion } from "./useReducedMotion";
import { radius, stroke } from "./geometry";
import { ModalBackdrop } from "./ModalBackdrop";

type Option = { label: string; selected?: boolean; onPress: () => void };
// React Native Web supplies hover state; native Pressable only supplies pressed.
type MenuPressState = PressableStateCallbackType & { hovered?: boolean };
export type ChoiceMenuGroup = { title?: string; options: Option[] };

/**
 * Anchored desktop menu; a bounded bottom sheet on narrow touch layouts.
 * The measured anchor is kept while the web modal fades out, so the panel
 * does not jump to the corner before it unmounts.
 */
export function ChoiceMenu(props: {
  label: string;
  field?: boolean;
  groups: ChoiceMenuGroup[];
  active?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const window = useWindowDimensions();
  const firstChoice = useRef<ComponentRef<typeof View>>(null);
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{
    x: number;
    top: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const { width, height } = anchor ?? window;
  const compact = width < 700;
  useEffect(() => {
    if (open && (width !== window.width || height !== window.height)) close();
  }, [open, width, height, window.width, window.height]);
  const below = height - (anchor?.y ?? 0);
  const above = !compact && anchor && below < 184 && anchor.top > below;
  function openMenu() {
    trigger.current?.measureInWindow((x, y, _width, measuredHeight) => {
      setAnchor({ width: window.width, height: window.height, x, top: y, y: y + measuredHeight });
      setOpen(true);
    });
  }
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <>
      <Pressable
        ref={trigger}
        onLayout={() => {
          if (!open || !anchor) return;
          trigger.current?.measureInWindow((x, y) => {
            if (x !== anchor.x || y !== anchor.top) close();
          });
        }}
        accessibilityRole="button"
        accessibilityLabel={props.accessibilityLabel ?? props.label}
        aria-expanded={open}
        accessibilityState={{ expanded: open, disabled: props.disabled }}
        disabled={props.disabled}
        onPress={openMenu}
        style={({ hovered, pressed }: MenuPressState) => [
          styles.button,
          props.field && {
            minHeight: 44,
            borderWidth: stroke.outline,
            borderColor: theme.colors.line,
            backgroundColor: theme.colors.surface,
          },
          {
            backgroundColor:
              hovered || pressed || props.active
                ? theme.colors.pineSoft
                : props.field
                  ? theme.colors.surface
                  : "transparent",
            opacity: props.disabled ? 0.4 : 1,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={{
            color: props.active ? theme.colors.pine : theme.colors.ink,
            fontSize: 13,
            fontWeight: "500",
            maxWidth: props.field ? undefined : window.width < 700 ? 92 : 180,
            flex: props.field ? 1 : undefined,
          }}
        >
          {props.label}
        </Text>
        <Ionicons name="chevron-down" size={12} color={theme.colors.muted} />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType={reduced ? "none" : "fade"}
        onRequestClose={close}
        onShow={() => firstChoice.current?.focus()}
      >
        <ModalBackdrop
          accessibilityLabel="Close menu"
          onPress={close}
          backgroundColor={compact ? "#0005" : "transparent"}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.menu,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.line,
              maxHeight: compact ? height * 0.7 : Math.max(0, (above ? anchor.top : below) - 24),
            },
            compact
              ? { left: 12, right: 12, bottom: 24 }
              : {
                  left: Math.max(12, Math.min(anchor?.x ?? 0, width - 292)),
                  ...(above ? { bottom: height - anchor.top + 4 } : { top: (anchor?.y ?? 0) + 4 }),
                  width: 280,
                },
          ]}
        >
          <ScrollView keyboardShouldPersistTaps="handled">
            {props.groups.map((group, index) => (
              <View key={group.title ?? index} style={styles.group}>
                {group.title ? (
                  <Text style={[styles.groupTitle, { color: theme.colors.muted }]}>
                    {group.title}
                  </Text>
                ) : null}
                {group.options.map((option, choice) => (
                  <Pressable
                    key={option.label}
                    ref={index === 0 && choice === 0 ? firstChoice : undefined}
                    aria-checked={!!option.selected}
                    accessibilityRole="radio"
                    accessibilityLabel={option.label}
                    accessibilityState={{ selected: option.selected ?? false }}
                    onPress={() => {
                      option.onPress();
                      close();
                    }}
                    style={({ hovered, pressed }: MenuPressState) => [
                      styles.option,
                      {
                        backgroundColor:
                          hovered || pressed || option.selected
                            ? theme.colors.pineSoft
                            : "transparent",
                      },
                    ]}
                  >
                    <Text style={{ flex: 1, color: theme.colors.ink, fontSize: 14 }}>
                      {option.label}
                    </Text>
                    {option.selected ? (
                      <Ionicons name="checkmark" size={16} color={theme.colors.pine} />
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: radius.control,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  menu: {
    position: "absolute",
    borderWidth: stroke.outline,
    borderRadius: radius.overlay,
    padding: 6,
    boxShadow: "0 8px 32px #0003",
  },
  group: { paddingVertical: 4 },
  groupTitle: { fontSize: 11, fontWeight: "600", paddingHorizontal: 10, paddingVertical: 8 },
  option: {
    minHeight: 40,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.control,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
});
