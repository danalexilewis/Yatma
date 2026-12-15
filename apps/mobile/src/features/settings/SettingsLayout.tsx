import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type PressableStateCallbackType,
  type ViewProps,
} from "react-native";

import { useTheme } from "../../theme/theme";
import { Screen, ScreenHeader } from "../../ui";
import { ChoiceMenu } from "../../ui/ChoiceMenu";
import { radius, stroke } from "../../ui/geometry";

const groups = [
  {
    title: "Preferences",
    items: [
      { id: "appearance", label: "Appearance" },
      { id: "morning-review", label: "Morning review" },
      ...(Platform.OS === "web"
        ? []
        : ([{ id: "notifications", label: "Notifications" }] as const)),
      { id: "prioritisation", label: "Prioritisation" },
    ],
  },
  {
    title: "Conversation",
    items: [
      { id: "ai-chat", label: "AI chat" },
      { id: "connected-agents", label: "Connected agents" },
      { id: "skills", label: "Skills" },
      { id: "dictation", label: "Dictation" },
    ],
  },
  {
    title: "Workspace",
    items: [
      { id: "gmail", label: "Gmail" },
      { id: "storage", label: "Storage" },
      { id: "account", label: "Account" },
    ],
  },
] as const;

type Item = (typeof groups)[number]["items"][number];
const sections = groups.flatMap<Item>((group) => group.items);
type PressState = PressableStateCallbackType & { hovered?: boolean };

/** The vertical tab list is one Tab stop. Arrow keys select the adjacent panel. */
function moveTab(event: Parameters<NonNullable<ViewProps["onKeyDown"]>>[0]) {
  const key = event.nativeEvent.key;
  if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
  if (typeof HTMLElement === "undefined" || !(event.currentTarget instanceof HTMLElement)) return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
  const index = tabs.findIndex((tab) => tab === document.activeElement);
  if (index === -1) return;
  event.preventDefault();
  const offset = key === "ArrowDown" ? 1 : -1;
  const next =
    key === "Home"
      ? 0
      : key === "End"
        ? tabs.length - 1
        : (index + offset + tabs.length) % tabs.length;
  tabs[next]?.focus();
  tabs[next]?.click();
}

function SettingsMenu({ selected, select, visible }: {
  selected: Item;
  select: (item: Item) => void;
  visible: (item: Item) => boolean;
}) {
  const { colors, type } = useTheme();
  return (
    <View
      role="tablist"
      aria-orientation="vertical"
      accessibilityLabel="Settings sections"
      onKeyDown={moveTab}
    >
      {groups.map((group) => (
        <View key={group.title} style={{ marginBottom: 16 }}>
          <Text style={[styles.groupTitle, { color: colors.muted, fontSize: type.meta }]}>
            {group.title}
          </Text>
          {group.items.filter(visible).map((item) => {
            const active = item.id === selected.id;
            return (
              <Pressable
                key={item.id}
                role="tab"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                aria-selected={active}
                aria-controls={active ? "settings-panel" : undefined}
                tabIndex={Platform.OS === "web" ? (active ? 0 : -1) : undefined}
                onPress={() => select(item)}
                style={({ pressed, hovered }: PressState) => [
                  styles.item,
                  {
                    backgroundColor: active
                      ? colors.pineSoft
                      : pressed || hovered
                        ? colors.wash
                        : "transparent",
                  },
                ]}
              >
                {active && <View style={[styles.marker, { backgroundColor: colors.pine }]} />}
                <Text
                  style={{ color: colors.ink, fontSize: 15, fontWeight: active ? "600" : "400" }}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Keep the section in the URL so reload and direct links open the same settings. */
export function SettingsLayout({ panels }: { panels: Record<Item["id"], ReactNode> }) {
  const { colors, space } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const sidebar = useRef<ComponentRef<typeof View>>(null);
  const [available, setAvailable] = useState<number>();
  const [drafts, setDrafts] = useState<readonly Item[]>([]);
  const { section } = useLocalSearchParams<{ section?: string }>();
  const router = useRouter();
  function visible(item: Item) {
    return panels[item.id] !== null;
  }
  const selected = sections.find((item) => visible(item) && item.id === section) ?? groups[0].items[0];
  const compact = (available ?? width) / Math.max(1, fontScale) < 680;
  const wasCompact = useRef(compact);
  useEffect(() => {
    const expanded = wasCompact.current && !compact;
    wasCompact.current = compact;
    if (!expanded || Platform.OS !== "web") return;
    // The modal releases focus after unmount. Leave an active form field alone.
    const frame = requestAnimationFrame(() => {
      const menu = sidebar.current;
      if (document.activeElement === document.body && menu instanceof HTMLElement) {
        menu.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [compact]);
  function select(item: Item) {
    if (item.id === selected.id) return;
    // Preserve unfinished edits, but discard any pasted API key on leaving AI chat.
    if (
      (selected.id === "morning-review" || selected.id === "skills") &&
      !drafts.includes(selected)
    ) {
      setDrafts([...drafts, selected]);
    }
    router.setParams({ section: item.id });
  }

  return (
    <Screen>
      <View
        onLayout={(event) => setAvailable(event.nativeEvent.layout.width)}
        style={[styles.layout, { flexDirection: compact ? "column" : "row" }]}
      >
        {compact ? (
          <View style={{ paddingBottom: 16 }}>
            <ScreenHeader backToMore title="Settings" />
            <View style={{ paddingHorizontal: space.screenX }}>
              <ChoiceMenu
                field
                label={selected.label}
                accessibilityLabel={`Settings section, ${selected.label}`}
                groups={groups.map((group) => ({
                  title: group.title,
                  options: group.items.filter(visible).map((item) => ({
                    label: item.label,
                    selected: item.id === selected.id,
                    onPress: () => select(item),
                  })),
                }))}
              />
            </View>
          </View>
        ) : (
          <ScrollView
            style={[
              styles.sidebar,
              { borderColor: colors.line, width: 224 * Math.max(1, fontScale) },
            ]}
            contentContainerStyle={{ paddingTop: 16, paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
          >
            <ScreenHeader backToMore title="Settings" />
            <View style={{ paddingHorizontal: 12, paddingTop: 8 }} ref={sidebar}>
              <SettingsMenu selected={selected} select={select} visible={visible} />
            </View>
          </ScrollView>
        )}
        {sections.map((item) => {
          const active = item === selected;
          if (!active && !drafts.includes(item)) return null;
          return (
            <ScrollView
              key={item.id}
              style={{ flex: 1, minWidth: 0, display: active ? "flex" : "none" }}
              contentContainerStyle={{
                paddingHorizontal: compact ? space.screenX : 32,
                paddingBottom: 48,
              }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                nativeID={active ? "settings-panel" : undefined}
                role={compact ? undefined : "tabpanel"}
                accessibilityLabel={item.label}
                style={styles.panel}
              >
                {!compact && (
                  <Text
                    role="heading"
                    aria-level={2}
                    style={[styles.title, { color: colors.ink, borderColor: colors.line }]}
                  >
                    {item.label}
                  </Text>
                )}
                {panels[item.id]}
              </View>
            </ScrollView>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  layout: { flex: 1, minHeight: 0 },
  sidebar: { flexGrow: 0, flexShrink: 0, borderRightWidth: stroke.divider },
  groupTitle: { fontWeight: "600", paddingHorizontal: 12, paddingVertical: 8 },
  item: {
    justifyContent: "center",
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: radius.control,
  },
  marker: {
    position: "absolute",
    left: 0,
    height: 20,
    width: stroke.emphasis,
    borderRadius: radius.round,
  },
  panel: { width: "100%", maxWidth: 704, alignSelf: "center", gap: 24 },
  title: {
    fontSize: 22,
    fontWeight: "600",
    letterSpacing: -0.4,
    lineHeight: 32,
    paddingTop: 24,
    paddingBottom: 16,
    borderBottomWidth: stroke.divider,
  },
});
