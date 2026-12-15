import { focus } from "./focus";
import { inputFrame } from "./inputStyle";
import { Ionicons } from "@expo/vector-icons";
import { useGlobalSearchParams, usePathname, useRouter, type Href } from "expo-router";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets, SafeAreaInsetsContext } from "react-native-safe-area-context";

import { ModalBackdrop } from "./ModalBackdrop";
import { requestCaptureOpen } from "../features/capture/captureIntent";
import { useTaskNavigation } from "../features/task/useTaskNavigation";
import { useAppStore } from "../state/atoms";
import { useAssistantName, useTheme } from "../theme/theme";
import { ListBox } from "./ListBox";
import { IconButton } from "./IconButton";
import { WorkspaceFocus, focusWorkspace } from "./WorkspaceFocus";
import { workspaceLayout } from "./workspaceLayout";
import { destinations, WorkspaceNavigation } from "./WorkspaceNavigation";
import { useReducedMotion } from "./useReducedMotion";
import { radius, stroke } from "./geometry";

type MenuItem = {
  readonly title: string;
  readonly subtitle: string;
  readonly href?: Href;
  readonly capture?: boolean;
  readonly taskId?: string;
};
const WorkspaceMenuContext = createContext<(() => void) | null>(null);

export function useWorkspaceMenu() {
  return useContext(WorkspaceMenuContext);
}

/** Adaptive workspace navigation and keyboard switcher over the existing route tree. */
export function WorkspaceShell(props: { readonly children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const layout = workspaceLayout(width, height);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const canSwitch = layout !== "tabs";
  const keyboard = Platform.OS === "web";
  const pathname = usePathname();
  const { origin } = useGlobalSearchParams<{ origin?: string }>();
  const router = useRouter();
  const navigation = useTaskNavigation();
  const theme = useTheme();
  const assistantName = useAssistantName();
  const { state } = useAppStore();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const restoreOnDismiss = useRef(false);
  const returnFocus = useRef<Element | null>(null);
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  const focusMode = pathname === "/focus" || (pathname.startsWith("/task/") && origin === "/focus");
  const toolbar = !focusMode && (layout === "drawer" || layout === "popover");
  const projects = [...state.folded.projects.values()].filter(
    (project) => project.archivedAt === null,
  );
  const needle = query.trim().toLowerCase();
  const allItems: MenuItem[] = [
    ...destinations(assistantName),
    { title: "Focus mode", subtitle: "Timer, soundscape and upcoming work", href: "/focus" },
    { title: "New task", subtitle: "Capture a task in your conversation", capture: true },
    ...projects.map((project) => ({
      title: project.title,
      subtitle: "Project",
      href: `/project/${project.id}/tasks` as Href,
    })),
    ...(needle
      ? [...state.folded.tasks.values()]
          .filter((task) => task.deletedAt === null)
          .map((task) => ({
            title: task.title,
            subtitle: [task.taskCode, task.status === "done" ? "Completed task" : "Task"]
              .filter(Boolean)
              .join(" · "),
            href: `/task/${task.id}` as Href,
            taskId: task.id,
          }))
      : []),
  ];
  const items = allItems
    .filter((item) => `${item.title} ${item.subtitle}`.toLowerCase().includes(needle))
    .slice(0, 30);
  const currentHighlight = Math.min(highlighted, Math.max(0, items.length - 1));

  function openMenu() {
    setNavigationOpen(false);
    returnFocus.current = keyboard ? document.activeElement : null;
    setQuery("");
    setHighlighted(0);
    setMenuOpen(true);
  }
  function closeMenu(restore = true) {
    restoreOnDismiss.current = restore;
    setMenuOpen(false);
  }
  function restoreMenuFocus() {
    if (!keyboard || !restoreOnDismiss.current) return;
    restoreOnDismiss.current = false;
    const element = returnFocus.current;
    // Wait until the modal has released its focus trap.
    requestAnimationFrame(() => {
      if (element instanceof HTMLElement && element.isConnected) element.focus();
    });
  }
  function activate(item: MenuItem) {
    closeMenu(false);
    if (item.capture) {
      router.navigate("/chat");
      requestAnimationFrame(requestCaptureOpen);
    } else if (item.taskId) navigation.openTask(item.taskId, returnFocus.current);
    else if (item.href) {
      router.navigate(item.href);
      if (item.href === pathname) requestAnimationFrame(focusWorkspace);
    }
  }
  useEffect(() => {
    if (!keyboard || !canSwitch) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.isComposing) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (menuOpen) closeMenu();
        else openMenu();
      } else if (menuOpen && event.key === "Escape") {
        event.preventDefault();
        closeMenu();
      } else if (menuOpen) {
        const input = document.getElementById("workspace-search");
        const result = document.getElementById(`workspace-result-${currentHighlight}`);
        const dismiss = document.getElementById("workspace-dismiss");
        if (event.key === "Tab") {
          // Treat the results as one tab stop, including when there are no matches.
          const stops = [input, result, dismiss].filter((el): el is HTMLElement => !!el);
          const index = stops.findIndex((el) => el === event.target);
          event.preventDefault();
          stops[(index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
        } else if (items.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
          event.preventDefault();
          const next =
            (currentHighlight + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
          setHighlighted(next);
          if (event.target !== input) document.getElementById(`workspace-result-${next}`)?.focus();
        } else if (event.key === "Enter" && event.target === input && items[currentHighlight]) {
          event.preventDefault();
          activate(items[currentHighlight]!);
        }
      }
    }
    // RN Web TextInput stops bubbling keyboard events; capture keeps menu keys available while searching.
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  });
  useEffect(() => {
    if (!canSwitch) setMenuOpen(false);
  }, [canSwitch]);
  useEffect(() => {
    setNavigationOpen(false);
  }, [layout, pathname, state.accountId]);
  useEffect(() => {
    setMenuOpen(false);
  }, [state.accountId]);
  useEffect(() => {
    if (keyboard && menuOpen)
      document
        .getElementById(`workspace-result-${currentHighlight}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [keyboard, menuOpen, currentHighlight]);

  return (
    <WorkspaceMenuContext.Provider value={openMenu}>
      <View style={{ flex: 1, flexDirection: toolbar ? "column" : "row", minHeight: 0 }}>
        <WorkspaceFocus pathname={pathname} />
        {canSwitch && !focusMode ? (
          <WorkspaceNavigation
            layout={layout}
            pathname={pathname}
            projects={projects}
            personal={!!state.accountId}
            open={navigationOpen}
            onOpenChange={setNavigationOpen}
            onSwitch={openMenu}
            onCreate={() => activate({ title: "New task", subtitle: "", capture: true })}
          />
        ) : null}
        <View
          key="workspace-content"
          nativeID="workspace-content"
          role="main"
          tabIndex={-1}
          style={{ flex: 1, minWidth: 0, minHeight: 0 }}
        >
          <SafeAreaInsetsContext.Provider value={toolbar ? { ...insets, top: 0 } : insets}>
            {props.children}
          </SafeAreaInsetsContext.Provider>
        </View>
        <Modal
          transparent
          visible={menuOpen && canSwitch}
          animationType={keyboard || reducedMotion ? "none" : "fade"}
          onRequestClose={() => closeMenu()}
          onDismiss={restoreMenuFocus}
          onShow={() => search.current?.focus()}
        >
          <View
            style={{
              flex: 1,
              backgroundColor: theme.colors.overlay,
              paddingTop: 100,
              alignItems: "center",
            }}
          >
            <ModalBackdrop accessibilityLabel="Close command menu" onPress={() => closeMenu()} />
            <View
              role="dialog"
              aria-label="Quick switch"
              style={{
                width: "90%",
                maxWidth: 580,
                maxHeight: Math.min(680, height * 0.7),
                backgroundColor: theme.colors.surface,
                borderRadius: radius.overlay,
                overflow: "hidden",
                borderWidth: stroke.outline,
                borderColor: theme.colors.line,
                boxShadow: "0 24px 80px rgba(17, 18, 22, 0.18)",
              }}
            >
              <View
                {...focus.frame}
                style={{
                  ...inputFrame(theme.colors),
                  margin: 12,
                  paddingHorizontal: 12,
                  gap: 8,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <Ionicons name="search-outline" size={22} color={theme.colors.pine} />
                <TextInput
                  ref={search}
                  nativeID="workspace-search"
                  {...(keyboard
                    ? {
                        role: "combobox" as const,
                        "aria-expanded": true,
                        "aria-autocomplete": "list",
                        "aria-controls": "workspace-results",
                        "aria-activedescendant": items.length
                          ? `workspace-result-${currentHighlight}`
                          : undefined,
                      }
                    : {})}
                  autoFocus
                  accessibilityLabel="Search pages, projects and tasks"
                  placeholder="Where would you like to go?"
                  placeholderTextColor={theme.colors.muted}
                  value={query}
                  onChangeText={(text) => {
                    setQuery(text);
                    setHighlighted(0);
                  }}
                  style={{
                    flex: 1,
                    color: theme.colors.ink,
                    fontSize: 17,
                    minHeight: 44,
                    minWidth: 0,
                  }}
                />
                <IconButton
                  name="close-outline"
                  nativeID="workspace-dismiss"
                  accessibilityLabel="Dismiss quick switch"
                  onPress={() => closeMenu()}
                />
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={{ flexShrink: 1 }}
                contentContainerStyle={{ padding: 8 }}
              >
                <ListBox id="workspace-results" label="Quick switch results">
                  {items.map((item, index) => (
                    <Pressable
                      key={`${item.subtitle}:${item.title}:${item.href ?? "capture"}`}
                      nativeID={`workspace-result-${index}`}
                      role={keyboard ? "option" : "button"}
                      tabIndex={keyboard ? (currentHighlight === index ? 0 : -1) : undefined}
                      aria-selected={currentHighlight === index}
                      accessibilityState={{ selected: currentHighlight === index }}
                      onFocus={() => setHighlighted(index)}
                      onPress={() => activate(item)}
                      style={{
                        minHeight: 62,
                        paddingHorizontal: 16,
                        paddingRight: 48,
                        borderRadius: radius.control,
                        paddingVertical: 10,
                        backgroundColor:
                          currentHighlight === index ? theme.colors.pineSoft : "transparent",
                        justifyContent: "center",
                      }}
                    >
                      <Text style={{ color: theme.colors.ink, fontSize: 15, fontWeight: "600" }}>
                        {item.title}
                      </Text>
                      <Text style={{ color: theme.colors.muted, fontSize: 12, marginTop: 3 }}>
                        {item.subtitle}
                      </Text>
                      {currentHighlight === index ? (
                        <View style={{ position: "absolute", right: 16 }}>
                          <Ionicons
                            name="return-down-back-outline"
                            size={20}
                            color={theme.colors.ink}
                          />
                        </View>
                      ) : null}
                    </Pressable>
                  ))}
                </ListBox>
                {!items.length ? (
                  <Text style={{ color: theme.colors.muted, padding: 24 }}>
                    No matching pages or tasks.
                  </Text>
                ) : null}
              </ScrollView>
              {keyboard ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={{
                    color: theme.colors.muted,
                    fontSize: 11,
                    padding: 14,
                    borderTopWidth: stroke.divider,
                    borderTopColor: theme.colors.line,
                  }}
                >
                  {items[currentHighlight]?.title ?? "No matches"} · ↑ ↓ choose · Tab move focus ·
                  Enter open · Esc close
                </Text>
              ) : null}
            </View>
          </View>
        </Modal>
      </View>
    </WorkspaceMenuContext.Provider>
  );
}
