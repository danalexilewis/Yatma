import { Ionicons } from "@expo/vector-icons";
import type { Task, DayEntry } from "@yatma/core";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Animated, Platform, Pressable, type FlatList, Text, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";

import type { FutureSide } from "../../application/morningReviewPreference";
import { useTheme } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";
import { useDesktopLayout } from "../../ui/useDesktopLayout";
import { webDrag } from "../../ui/webDrag";
import type { ReviewMenu } from "./ReviewMoveDialog";
import {
  reviewDropTarget,
  type DropTarget,
  type ReviewSection,
  type RowBounds,
} from "./reviewDrop";

const gripSize = 48;
const cardInset = 8;
const cardGap = 8;

export type MovingTask = {
  id: string;
  title: string;
  section: ReviewSection;
  minutes: number | null;
  reviewKey: string;
};
type RowView = ComponentRef<typeof View>;
type Point = { absoluteX: number; absoluteY: number };
type Rect = { x: number; y: number; width: number; height: number };
type Drag = {
  task: MovingTask;
  point: Point;
  board?: Rect;
  viewport?: Rect;
  startScroll: number;
};
type Indicator = { task: MovingTask; target: DropTarget | null; edge: number; width: number };

function measure(view: RowView | null, save: (rect: Rect) => void) {
  if (Platform.OS === "web" && view instanceof HTMLElement) save(view.getBoundingClientRect());
  else view?.measureInWindow((x, y, width, height) => save({ x, y, width, height }));
}

/** Track a single pointer relative to the scrolling review, with a stationary insertion line. */
export function useReviewDrag(props: {
  today: readonly Task[];
  suggested: readonly Task[];
  side: FutureSide;
  compact: boolean;
  reviewKey: string;
  disabled: boolean;
  drop: (task: MovingTask, target: DropTarget) => void;
  menu: (task: MovingTask, mode?: ReviewMenu["mode"]) => void;
}) {
  const viewport = useRef<RowView>(null);
  const scroll = useRef<Pick<FlatList<DayEntry>, "scrollToOffset">>(null);
  const board = useRef<RowView>(null);
  const offset = useRef(0);
  const contentHeight = useRef(0);
  const bounds = useRef(new Map<string, RowBounds>());
  const nodes = useRef(new Map<string, RowView>());
  const active = useRef<Drag | null>(null);
  const frame = useRef<number | null>(null);
  const [cursor] = useState(() => new Animated.ValueXY());
  const [indicator, setIndicator] = useState<Indicator | null>(null);

  function cancel() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    active.current = null;
    setIndicator(null);
  }

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && active.current) {
        event.preventDefault();
        cancel();
      }
    }
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.addEventListener("keydown", escape);
      window.addEventListener("blur", cancel);
      window.addEventListener("resize", cancel);
    }
    return () => {
      cancel();
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.removeEventListener("keydown", escape);
        window.removeEventListener("blur", cancel);
        window.removeEventListener("resize", cancel);
      }
    };
  }, [props.reviewKey, props.disabled, props.side]);

  function begin(task: MovingTask, point: Point) {
    if (props.disabled || active.current) return;
    const drag: Drag = { task, point, startScroll: offset.current };
    active.current = drag;
    measure(viewport.current, (rect) => {
      drag.viewport = rect;
    });
    measure(board.current, (rect) => {
      drag.board = rect;
      // The list virtualizes rows. Measure each mounted cell relative to the fixed overlay.
      bounds.current.clear();
      for (const [id, node] of nodes.current) {
        measure(node, (row) =>
          bounds.current.set(id, { id, top: row.y - rect.y, height: row.height }),
        );
      }
    });
    frame.current = requestAnimationFrame(tick);
  }

  function locate(drag: Drag) {
    const { viewport: pane, board: list, point } = drag;
    if (!pane || !list) return null;
    const x = point.absoluteX - list.x;
    const y = point.absoluteY - list.y;
    const delta = offset.current - drag.startScroll;
    for (const row of bounds.current.values()) row.top -= delta;
    drag.startScroll = offset.current;
    const inPane =
      point.absoluteY >= pane.y &&
      point.absoluteY < pane.y + pane.height &&
      point.absoluteX >= pane.x &&
      point.absoluteX < pane.x + pane.width;
    const edge = Math.max(-8, 72 - (pane.width - list.width) / 2);
    const split = nodes.current.has("suggested")
      ? (bounds.current.get("suggested")?.top ?? list.height) - 10
      : Infinity;
    function rows(tasks: readonly Task[]) {
      return tasks.flatMap((task) => bounds.current.get(task.id) ?? []);
    }
    // Compact cards have a second line of controls below the grip.
    const gripDistance = props.side === "right" ? x : list.width - x;
    const onGrip = props.compact && gripDistance <= gripSize;
    const target = inPane
      ? reviewDropTarget(
          { x, y },
          {
            width: list.width,
            height: list.height,
            split,
            side: props.side,
            edge,
            today: rows(props.today),
            suggested: rows(props.suggested),
            gripCenter: onGrip ? cardGap / 2 + stroke.outline + cardInset + gripSize / 2 : null,
          },
          drag.task.id,
        )
      : null;
    return { x, y, edge, target, width: list.width };
  }

  function tick() {
    const drag = active.current;
    if (!drag) return;
    const hit = locate(drag);
    if (hit && drag.viewport) {
      const { x, y, target, edge, width } = hit;
      cursor.setValue({ x: Math.max(0, Math.min(x - 22, width - 224)), y });
      setIndicator((prev) =>
        prev?.task === drag.task &&
        prev.target?.section === target?.section &&
        (target && "line" in target
          ? prev.target && "line" in prev.target && prev.target.line === target.line
          : true)
          ? prev
          : { task: drag.task, target, edge, width },
      );
      const local = drag.point.absoluteY - drag.viewport.y;
      const height = drag.viewport.height;
      if (target?.section !== "future" && local >= 0 && local <= height) {
        const amount = Math.max(
          -12,
          Math.min(
            12,
            (local < 64 ? local - 64 : local > height - 64 ? local - height + 64 : 0) / 4,
          ),
        );
        const next = Math.max(0, Math.min(contentHeight.current - height, offset.current + amount));
        if (next !== offset.current)
          scroll.current?.scrollToOffset({ offset: next, animated: false });
      }
    }
    frame.current = requestAnimationFrame(tick);
  }

  function finish(point: Point, canceled: boolean) {
    const drag = active.current;
    cancel();
    if (!drag || canceled || props.disabled || drag.task.reviewKey !== props.reviewKey) return;
    drag.point = point;
    const hit = locate(drag);
    if (hit?.target) props.drop(drag.task, hit.target);
  }

  function layout(id: string) {
    return {
      ref: (node: RowView | null) => {
        if (!node) {
          nodes.current.delete(id);
          return;
        }
        nodes.current.set(id, node);
        const drag = active.current;
        const rect = drag?.board;
        if (drag && rect && !bounds.current.has(id)) {
          measure(node, (row) => {
            if (active.current === drag)
              bounds.current.set(id, { id, top: row.y - rect.y, height: row.height });
          });
        }
      },
    };
  }

  return {
    ...props,
    viewport,
    scroll,
    offset,
    contentHeight,
    layout,
    board,
    begin,
    finish,
    cancel,
    move(point: Point) {
      if (active.current) active.current.point = point;
    },
    moving: indicator?.task.id,
    over: indicator?.target?.section,
    overlay: indicator ? (
      <DragOverlay indicator={indicator} cursor={cursor} side={props.side} />
    ) : null,
  };
}

export type ReviewDrag = ReturnType<typeof useReviewDrag>;

/** Keep pan ownership on the grip. The rest of the row retains swipe, scrolling and editing. */
export function ReviewRow(props: { drag: ReviewDrag; item: MovingTask; children: ReactNode }) {
  const { colors } = useTheme();
  const desktop = useDesktopLayout();
  const [hovered, setHovered] = useState(false);
  const { drag, item } = props;
  const dragged = useRef(false);
  const pan = usePanGesture({
    enabled: !drag.disabled,
    minDistance: 5,
    maxPointers: 1,
    runOnJS: true,
    activeCursor: "grabbing",
    onBegin: () => {
      dragged.current = false;
    },
    onActivate: (event) => {
      dragged.current = true;
      drag.begin(item, event);
    },
    onUpdate: drag.move,
    onDeactivate: (event) => drag.finish(event, event.canceled),
  });
  const moving = drag.moving === item.id;
  function pointerMove(absoluteX: number, absoluteY: number, dy: number, dx: number) {
    const point = { absoluteX, absoluteY };
    if (dragged.current) drag.move(point);
    else if (Math.hypot(dx, dy) >= 5) {
      dragged.current = true;
      drag.begin(item, point);
    }
  }
  const handle = (
    <Pressable
      ref={
        Platform.OS !== "web" || drag.disabled
          ? undefined
          : webDrag(
              () => {
                dragged.current = false;
              },
              pointerMove,
              (absoluteX, absoluteY) => {
                if (dragged.current) drag.finish({ absoluteX, absoluteY }, false);
              },
              drag.cancel,
              true,
            )
      }
      accessibilityRole="button"
      accessibilityLabel={`Move ${item.title}`}
      accessibilityHint="Drag to a position or tap to choose a move"
      disabled={drag.disabled}
      onKeyDown={(event) => {
        if (event.nativeEvent.key === "Enter" || event.nativeEvent.key === " ")
          dragged.current = false;
      }}
      onPress={() => {
        if (!dragged.current) drag.menu(item);
      }}
      style={({ pressed }) => ({
        width: gripSize,
        height: gripSize,
        alignItems: "center",
        justifyContent: "center",
        ...(Platform.OS === "web" ? { touchAction: "none" as const } : {}),
        borderRadius: radius.control,
        backgroundColor: pressed ? colors.wash : "transparent",
      })}
    >
      <Ionicons name="reorder-two-outline" size={22} color={moving ? colors.pine : colors.muted} />
    </Pressable>
  );
  return (
    <View {...drag.layout(item.id)} style={{ paddingVertical: cardGap / 2 }}>
      <View
        onPointerEnter={desktop ? () => setHovered(true) : undefined}
        onPointerLeave={() => setHovered(false)}
        style={{
          overflow: "hidden",
          flexDirection: drag.side === "left" ? "row-reverse" : "row",
          alignItems: drag.compact ? "flex-start" : "center",
          borderRadius: radius.card,
          borderWidth: stroke.outline,
          borderColor: moving || (desktop && hovered && !drag.moving) ? colors.pine : colors.line,
          backgroundColor: colors.surface,
          opacity: moving ? 0.4 : 1,
          paddingVertical: cardInset,
          paddingRight: drag.side === "right" ? (desktop ? 16 : 8) : 0,
          paddingLeft: drag.side === "left" ? 16 : 0,
        }}
      >
        {Platform.OS === "web" ? handle : <GestureDetector gesture={pan}>{handle}</GestureDetector>}
        <View style={{ flex: 1, minWidth: 0 }}>{props.children}</View>
      </View>
    </View>
  );
}

function DragOverlay({
  indicator,
  cursor,
  side,
}: {
  indicator: Indicator;
  cursor: Animated.ValueXY;
  side: FutureSide;
}) {
  const { colors } = useTheme();
  const { task, target, edge } = indicator;
  const future = target?.section === "future";
  return (
    <View
      pointerEvents="none"
      aria-hidden
      style={{ position: "absolute", top: 0, left: 0, right: 0 }}
    >
      {target && "line" in target && target.line !== null ? (
        <View
          style={{
            position: "absolute",
            top: target.line - 1,
            height: stroke.emphasis,
            left: 0,
            right: 0,
            borderRadius: radius.round,
            backgroundColor: colors.pine,
          }}
        />
      ) : null}
      <Animated.View
        style={{
          position: "absolute",
          top: -36,
          [side]: edge - 64,
          width: 64,
          height: 72,
          transform: [{ translateY: cursor.y }],
          borderRadius: radius.control,
          backgroundColor: future ? colors.pine : colors.pineSoft,
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
        }}
      >
        <Ionicons name="calendar-outline" size={22} color={future ? colors.onPine : colors.pine} />
        <Text
          style={{ fontSize: 13, fontWeight: "600", color: future ? colors.onPine : colors.pine }}
        >
          Later
        </Text>
      </Animated.View>
      {!future ? (
        <Animated.View
          style={{
            position: "absolute",
            top: -54,
            width: Math.min(224, indicator.width),
            transform: cursor.getTranslateTransform(),
            borderRadius: radius.control,
            backgroundColor: colors.pine,
            paddingHorizontal: 12,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Ionicons name="reorder-two-outline" size={20} color={colors.onPine} />
          <Text numberOfLines={1} style={{ flex: 1, color: colors.onPine, fontWeight: "600" }}>
            {task.title}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}
