import { Ionicons } from "@expo/vector-icons";
import { Link, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useRef, useState, type ComponentRef } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focus } from "./focus";
import { ModalBackdrop } from "./ModalBackdrop";
import { useAssistantName, useTheme } from "../theme/theme";
import { focusWorkspace } from "./WorkspaceFocus";
import { IconButton } from "./IconButton";
import type { WorkspaceLayout } from "./workspaceLayout";
import { radius, stroke } from "./geometry";

export function destinations(assistantName: string) {
  return [
    {
      title: "Today",
      subtitle: "Plan and play your day",
      href: "/today",
      icon: "play-circle-outline",
    },
    {
      title: assistantName,
      subtitle: "Your permanent thread",
      href: "/chat",
      icon: "chatbubble-ellipses-outline",
    },
    {
      title: "Tasks",
      subtitle: "All tasks, with or without a project",
      href: "/tasks",
      icon: "checkbox-outline",
    },
    {
      title: "Routines",
      subtitle: "Reusable plans and daily defaults",
      href: "/routines",
      icon: "repeat-outline",
    },
    { title: "Projects", subtitle: "All your projects", href: "/projects", icon: "folder-outline" },
    {
      title: "Contacts",
      subtitle: "People, notes and what you’re waiting for",
      href: "/contacts",
      icon: "people-outline",
    },
    {
      title: "Settings",
      subtitle: "Workspace preferences",
      href: "/settings",
      icon: "settings-outline",
    },
  ] as const;
}

function NavigationItem(props: {
  readonly title: string;
  readonly href: Href;
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly collapsed?: boolean;
  readonly active?: boolean;
  readonly onSelect?: () => void;
}) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <Link href={props.href} asChild>
      <Pressable
        onPress={() => {
          props.onSelect?.();
          if (props.active) requestAnimationFrame(focusWorkspace);
        }}
        accessibilityRole="link"
        accessibilityLabel={props.title}
        aria-current={props.active ? "page" : undefined}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: 48,
          gap: 11,
          paddingHorizontal: 12,
          borderRadius: radius.control,
          justifyContent: props.collapsed ? "center" : "flex-start",
          backgroundColor: props.active
            ? colors.chromeActive
            : hovered
              ? colors.chromeHover
              : "transparent",
        }}
      >
        <Ionicons
          name={props.icon}
          size={19}
          color={props.active ? colors.chromeInk : colors.chromeMuted}
        />
        {!props.collapsed ? (
          <Text
            numberOfLines={1}
            style={{
              color: colors.chromeInk,
              fontSize: 14,
              fontWeight: props.active ? "600" : "500",
              flex: 1,
            }}
          >
            {props.title}
          </Text>
        ) : null}
      </Pressable>
    </Link>
  );
}

/** The Yatma mark returns to the Today view from every navigation layout. */
function HomeLink(props: {
  readonly active: boolean;
  readonly showTitle?: boolean;
  readonly onSelect?: () => void;
}) {
  const { colors, surface } = useTheme();
  const [pressed, setPressed] = useState(false);
  const neutral = surface === "neutral";
  // Expo Link merges its child's styles as an object, dropping a Pressable style callback.
  const homeStyle = StyleSheet.flatten([
    styles.home,
    props.showTitle && styles.homeWithTitle,
    pressed && { backgroundColor: colors.chromeHover },
  ]);
  return (
    <Link href="/today" asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Home"
        onPress={() => {
          props.onSelect?.();
          if (props.active) requestAnimationFrame(focusWorkspace);
        }}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={homeStyle}
      >
        <View style={[styles.mark, { backgroundColor: neutral ? colors.pine : colors.chromeInk }]}>
          <Ionicons name="leaf-outline" color={neutral ? colors.onPine : colors.chrome} size={18} />
        </View>
        {props.showTitle ? (
          <Text style={[styles.title, { color: colors.chromeInk }]}>Yatma</Text>
        ) : null}
      </Pressable>
    </Link>
  );
}

type NavigationProps = {
  readonly layout: Exclude<WorkspaceLayout, "tabs">;
  readonly projects: readonly { id: string; title: string }[];
  readonly pathname: string;
  readonly personal: boolean;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSwitch: () => void;
  readonly onCreate: () => void;
};

/** Keep the two frequent actions in reach even when the destination list is tucked away. */
function WorkspaceActions(props: {
  collapsed: boolean;
  horizontal: boolean;
  onSwitch: () => void;
  onCreate: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: props.horizontal ? "row" : "column", gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open command menu"
        onPress={props.onSwitch}
        style={({ pressed }) => [
          styles.action,
          { backgroundColor: pressed ? colors.chromeActive : colors.chromeHover },
        ]}
      >
        <Ionicons name="search-outline" size={19} color={colors.chromeInk} />
        {!props.collapsed ? (
          <>
            <Text style={{ color: colors.chromeInk, fontSize: 14 }}>Quick switch</Text>
            {Platform.OS === "web" && !props.horizontal ? (
              <Text style={{ color: colors.chromeMuted, marginLeft: "auto", fontSize: 11 }}>
                ⌘ / Ctrl K
              </Text>
            ) : null}
          </>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        {...focus.primary}
        accessibilityLabel="Create a task"
        onPress={props.onCreate}
        style={({ pressed }) => [
          styles.action,
          {
            backgroundColor: colors.pine,
            borderWidth: stroke.outline,
            borderColor: colors.chromeLine,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Ionicons name="add-outline" size={20} color={colors.onPine} />
        {!props.collapsed ? (
          <Text style={{ color: colors.onPine, fontSize: 14, fontWeight: "600" }}>New task</Text>
        ) : null}
      </Pressable>
    </View>
  );
}

/** One set of routes for the dock, overlay drawer and short anchored menu. */
export function WorkspaceNavigation(props: NavigationProps) {
  const { colors, scheme, surface } = useTheme();
  const assistantName = useAssistantName();
  const insets = useSafeAreaInsets();
  const [minimized, setMinimized] = useState(false);
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState({ x: 12, y: 64 });
  const docked = props.layout === "docked";
  const collapsed = docked && minimized;
  const popover = props.layout === "popover";

  function open() {
    if (!popover) return props.onOpenChange(true);
    trigger.current?.measureInWindow((x, y, _width, height) => {
      setAnchor({ x, y: y + height + 8 });
      props.onOpenChange(true);
    });
  }
  function close() {
    props.onOpenChange(false);
  }

  const actions = (
    <WorkspaceActions
      collapsed={collapsed}
      horizontal={!docked}
      onCreate={props.onCreate}
      onSwitch={props.onSwitch}
    />
  );
  const panel = (
    <View
      {...focus.chrome}
      nativeID="workspace-navigation"
      role="navigation"
      accessibilityLabel="Workspace navigation"
      style={
        popover
          ? [
              styles.popover,
              {
                left: anchor.x,
                top: anchor.y,
                backgroundColor: colors.chrome,
                borderColor: colors.chromeLine,
              },
            ]
          : {
              width: docked ? (collapsed ? 76 : 248) : 320,
              paddingHorizontal: 14,
              backgroundColor: colors.chrome,
              borderRightWidth: stroke.divider,
              borderRightColor: colors.chromeLine,
              paddingTop: insets.top + 8,
              paddingBottom: insets.bottom + 8,
              flexShrink: 0,
            }
      }
    >
      {!popover ? (
        <View style={[styles.brand, collapsed && styles.collapsedBrand]}>
          <HomeLink active={props.pathname === "/today"} showTitle={!collapsed} onSelect={close} />
          <IconButton
            name={
              !docked
                ? "close-outline"
                : collapsed
                  ? "chevron-forward-outline"
                  : "chevron-back-outline"
            }
            size={20}
            color={colors.chromeInk}
            pressedColor={colors.chromeHover}
            style={styles.target}
            accessibilityLabel={
              !docked
                ? "Close workspace navigation"
                : collapsed
                  ? "Expand desktop menu"
                  : "Collapse desktop menu"
            }
            onPress={docked ? () => setMinimized(!minimized) : close}
          />
        </View>
      ) : null}
      <ScrollView
        style={popover ? { flexShrink: 1 } : { flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        {docked ? <View style={{ marginBottom: 16 }}>{actions}</View> : null}
        {destinations(assistantName)
          .filter((item) => item.href !== "/settings")
          .map((item) => (
            <NavigationItem
              key={item.href}
              {...item}
              onSelect={close}
              collapsed={collapsed}
              active={
                props.pathname === item.href ||
                (item.href === "/contacts" && props.pathname.startsWith("/contact/")) ||
                (item.href === "/projects" && props.pathname.startsWith("/project/"))
              }
            />
          ))}
        {!popover && !collapsed && props.projects.length ? (
          <View style={{ marginTop: 20 }}>
            <Text style={[styles.caption, { color: colors.chromeMuted }]}>Projects</Text>
            {props.projects.map((project) => (
              <NavigationItem
                key={project.id}
                title={project.title}
                href={`/project/${project.id}/tasks`}
                icon="ellipse-outline"
                onSelect={close}
                active={props.pathname.startsWith(`/project/${project.id}/`)}
              />
            ))}
          </View>
        ) : null}
        <View style={{ flexGrow: 1, minHeight: 8 }} />
        <View
          style={{
            borderTopWidth: stroke.divider,
            borderColor: colors.chromeLine,
            paddingTop: 8,
          }}
        >
          <NavigationItem
            title="Focus mode"
            href="/focus"
            icon="expand-outline"
            collapsed={collapsed}
            onSelect={close}
          />
          <NavigationItem
            title="Settings"
            href="/settings"
            icon="settings-outline"
            collapsed={collapsed}
            active={props.pathname === "/settings"}
            onSelect={close}
          />
        </View>
        {!popover && !collapsed ? (
          <Text style={[styles.caption, { color: colors.chromeMuted }]}>
            {props.personal ? "Personal workspace" : "Local workspace"}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );

  if (docked) return panel;
  return (
    <View
      {...focus.chrome}
      style={[styles.toolbar, { backgroundColor: colors.chrome, paddingTop: insets.top + 4 }]}
    >
      <StatusBar style={surface === "neutral" && scheme === "light" ? "dark" : "light"} />
      <View style={styles.toolbarNavigation}>
        <Pressable
          ref={trigger}
          accessibilityRole="button"
          accessibilityLabel="Open workspace navigation"
          accessibilityState={{ expanded: props.open }}
          onPress={open}
          style={({ pressed }) => [
            styles.action,
            pressed && { backgroundColor: colors.chromeHover },
          ]}
        >
          <Ionicons name="menu-outline" size={24} color={colors.chromeInk} />
        </Pressable>
        <HomeLink active={props.pathname === "/today"} />
      </View>
      {actions}
      <Modal
        transparent
        visible={props.open}
        onRequestClose={close}
        onShow={() => {
          if (Platform.OS !== "web") return;
          const panel = document.getElementById("workspace-navigation");
          const link =
            panel?.querySelector<HTMLElement>('[aria-current="page"]') ??
            panel?.querySelector<HTMLElement>('[role="link"]');
          link?.focus();
        }}
      >
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            backgroundColor: popover ? "transparent" : colors.overlay,
          }}
        >
          <ModalBackdrop accessibilityLabel="Dismiss workspace navigation" onPress={close} />
          {panel}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingBottom: 4,
  },
  title: { fontSize: 18, fontWeight: "700", letterSpacing: -0.4 },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginBottom: 12,
  },
  collapsedBrand: { flexDirection: "column", gap: 0 },
  toolbarNavigation: { flexDirection: "row", alignItems: "center" },
  home: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 48,
    minHeight: 48,
    borderRadius: radius.control,
    gap: 8,
  },
  homeWithTitle: { flex: 1, justifyContent: "flex-start", paddingHorizontal: 10 },
  mark: {
    height: 28,
    width: 28,
    borderRadius: radius.tile,
    alignItems: "center",
    justifyContent: "center",
  },
  target: { minWidth: 48, minHeight: 48 },
  action: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  caption: { paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontWeight: "600" },
  popover: {
    position: "absolute",
    width: 248,
    maxHeight: "80%",
    borderWidth: stroke.outline,
    borderRadius: radius.overlay,
    padding: 8,
    boxShadow: "0 12px 36px rgba(17, 18, 22, 0.16)",
  },
});
