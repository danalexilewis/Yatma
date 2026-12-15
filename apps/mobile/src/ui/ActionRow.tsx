import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Swipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";

import { LiftIn } from "./Motion";
import { useTheme } from "../theme/theme";
import { IconButton } from "./IconButton";
import { useDesktopLayout } from "./useDesktopLayout";

export type RowAction = {
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly danger?: boolean;
};

type Actions = readonly [RowAction] | readonly [RowAction, RowAction];
type SwipeProps = {
  readonly swipeRight: Actions;
  readonly swipeLeft: Actions;
  readonly children: ReactNode;
  readonly surface?: string;
  readonly disabled?: boolean;
  readonly onSwipe?: () => void;
  readonly onFocusChange?: (focused: boolean) => void;
};

// Hold the ref so a rerender can replace the gesture handle while its row is open.
let opened: RefObject<SwipeableMethods | null> | null = null;

/** Swipe reveals choices. A separate press is always required, even after a full swipe. */
export function SwipeRow({
  swipeRight,
  swipeLeft,
  children,
  surface,
  disabled,
  onSwipe,
  onFocusChange,
}: SwipeProps) {
  const desktop = useDesktopLayout();
  const { colors } = useTheme();
  const row = useRef<SwipeableMethods>(null);
  const [side, setSide] = useState<"left" | "right" | null>(null);
  useEffect(() => {
    if (desktop) setSide(null);
    return () => {
      if (opened === row) opened = null;
    };
  }, [desktop]);
  // Pressable filters focus events from its children. A web View keeps the row
  // revealed as focus moves between the title and its shortcuts.
  if (desktop) {
    return (
      <View
        tabIndex={-1}
        onFocus={() => onFocusChange?.(true)}
        onBlur={(event) => {
          if (
            "relatedTarget" in event &&
            event.relatedTarget instanceof Node &&
            event.currentTarget instanceof HTMLElement &&
            event.currentTarget.contains(event.relatedTarget)
          )
            return;
          onFocusChange?.(false);
        }}
      >
        {children}
      </View>
    );
  }

  function panel(direction: "left" | "right", actions: Actions) {
    // Measure the rail before the drag, without exposing hidden controls to Tab or VoiceOver.
    return (
      <View
        style={{ flexDirection: "row", width: 84 * actions.length, backgroundColor: colors.wash }}
      >
        {side === direction
          ? actions.map((action) => (
              <ActionTile key={action.label} action={action} onClose={() => row.current?.close()} />
            ))
          : null}
      </View>
    );
  }

  return (
    <Swipeable
      ref={row}
      enabled={!disabled}
      overshootLeft={false}
      overshootRight={false}
      dragOffsetFromLeft={18}
      dragOffsetFromRight={-18}
      leftThreshold={42}
      rightThreshold={42}
      childrenContainerStyle={{ backgroundColor: surface ?? colors.canvas }}
      renderLeftActions={() => panel("right", swipeRight)}
      renderRightActions={() => panel("left", swipeLeft)}
      onSwipeableOpenStartDrag={(direction) => {
        if (opened !== row) opened?.current?.close();
        opened = row;
        onSwipe?.();
        setSide(direction);
      }}
      onSwipeableWillOpen={setSide}
      onSwipeableClose={() => {
        if (opened === row) opened = null;
        setSide(null);
      }}
    >
      <View pointerEvents={side ? "none" : "auto"} aria-hidden={!!side}>
        {children}
      </View>
      {side ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close row actions"
          style={StyleSheet.absoluteFill}
          onPress={() => row.current?.close()}
        />
      ) : null}
    </Swipeable>
  );
}

function ActionTile({ action, onClose }: { action: RowAction; onClose: () => void }) {
  const { colors } = useTheme();
  const color = action.danger ? colors.danger : colors.pine;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={action.accessibilityLabel}
      disabled={action.disabled}
      onPress={() => {
        onClose();
        action.onPress();
      }}
      style={({ pressed }) => [
        styles.tile,
        {
          opacity: action.disabled ? 0.4 : 1,
          backgroundColor: pressed ? colors.pineSoft : colors.wash,
        },
      ]}
    >
      <Ionicons name={action.icon} size={20} color={color} />
      <Text style={{ color, fontSize: 12, fontWeight: "600", textAlign: "center" }}>
        {action.label}
      </Text>
    </Pressable>
  );
}

/** A stable title column with hover and keyboard tools, or swipe and a tap alternative. */
export function ActionRow(
  props: SwipeProps & {
    title: string;
    trailing?: ReactNode;
    footer?: ReactNode;
    footerGap?: number;
    endAction?: ReactNode;
  },
) {
  const desktop = useDesktopLayout();
  const { colors, touch } = useTheme();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const actions = [...props.swipeRight, ...props.swipeLeft];
  const visible = desktop && (hovered || focused);
  const more = desktop ? null : (
    <IconButton
      name={expanded ? "close-outline" : "ellipsis-horizontal"}
      style={props.footer ? { minWidth: 48, minHeight: 48 } : undefined}
      accessibilityLabel={`${expanded ? "Hide actions" : "Actions"} for ${props.title}`}
      onPress={() => setExpanded(!expanded)}
    />
  );
  return (
    <SwipeRow {...props} onSwipe={() => setExpanded(false)} onFocusChange={setFocused}>
      <View
        onPointerEnter={() => setHovered(desktop)}
        onPointerMove={desktop && !hovered ? () => setHovered(true) : undefined}
        onPointerLeave={() => setHovered(false)}
        style={[styles.row, visible && !props.surface && { backgroundColor: colors.wash }]}
      >
        <View style={[styles.row, { flex: 1, flexWrap: "wrap", rowGap: 6 }]}>
          <View style={{ flexGrow: 1, flexBasis: props.surface ? 96 : 130, minWidth: 0 }}>
            {props.children}
          </View>
          {desktop ? (
            <View
              style={[
                styles.row,
                { width: actions.length * touch, justifyContent: "flex-end", marginLeft: "auto" },
              ]}
            >
              {visible
                ? actions.map((action) => (
                    <IconButton
                      outsideFocus
                      key={action.label}
                      name={action.icon}
                      tooltip={action.label}
                      accessibilityLabel={action.accessibilityLabel}
                      disabled={action.disabled}
                      onPress={action.onPress}
                      color={action.danger ? colors.danger : colors.pine}
                    />
                  ))
                : null}
            </View>
          ) : null}
          {props.trailing ? (
            <View style={{ marginLeft: "auto", paddingLeft: 6 }}>{props.trailing}</View>
          ) : null}
        </View>
        {!props.footer ? more : null}
        {props.endAction ? (
          <View style={{ marginLeft: 8, alignSelf: props.footer ? "flex-start" : "center" }}>
            {props.endAction}
          </View>
        ) : null}
      </View>
      {props.footer ? (
        <View style={[styles.row, { gap: 4, marginTop: props.footerGap ?? 6 }]}>
          <View style={{ flex: 1, alignItems: "flex-start" }}>{props.footer}</View>
          {more}
        </View>
      ) : null}
      {!desktop && expanded ? (
        <LiftIn style={styles.row}>
          {actions.map((action) => (
            <ActionTile key={action.label} action={action} onClose={() => setExpanded(false)} />
          ))}
        </LiftIn>
      ) : null}
    </SwipeRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  tile: {
    flex: 1,
    minHeight: 56,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 5,
  },
});
