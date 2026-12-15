import {
  applyCardDecision,
  cardProgressOf,
  eisenhowerBucket,
  importanceBucket,
  methodDef,
  nextCardPair,
  withCardProgress,
  type OpenPrioritisationSession,
} from "@yatma/core";
import type { Task, TaskId } from "@yatma/core";
import { useLayoutEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, TextInput, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";

import { quadrantColor, useTheme } from "../../theme/theme";
import { TaskCover } from "../task/TaskCover";
import { radius, stroke } from "../../ui/geometry";

const dragSurface =
  Platform.OS === "web" ? { touchAction: "none" as const, minHeight: 48 } : { minHeight: 48 };

/** Pointer capture keeps mouse and touch drags active outside the original web element. */
function webDrag(
  start: () => void,
  move: (x: number, y: number, dy: number, dx: number) => void,
  end: (x: number, y: number, dy: number, dx: number) => void,
  cancel: () => void,
  followScroll = false,
) {
  return (node: ComponentRef<typeof View> | null) => {
    if (Platform.OS !== "web" || !(node instanceof HTMLElement)) return;
    if (followScroll) {
      node.style.cursor = node.onpointerup ? "grabbing" : "grab";
      node.style.userSelect = "none";
    }
    node.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || node.onpointerup) return;
      const { clientX: x, clientY: y, pointerId } = e;
      const listeners = new AbortController();
      const options = { capture: true, signal: listeners.signal };
      node.setPointerCapture(pointerId);
      if (followScroll) node.style.cursor = "grabbing";
      start();
      const anchor = followScroll ? node.parentElement : null;
      const origin = anchor?.getBoundingClientRect();
      let last = e;
      function update() {
        const rect = anchor?.getBoundingClientRect();
        move(
          last.clientX,
          last.clientY,
          last.clientY - y + (origin && rect ? origin.top - rect.top : 0),
          last.clientX - x + (origin && rect ? origin.left - rect.left : 0),
        );
      }
      if (followScroll) {
        document.addEventListener("scroll", update, options);
        window.addEventListener("resize", update, options);
      }
      node.onpointermove = (event) => {
        if (event.pointerId !== pointerId) return;
        last = event;
        update();
      };
      const clear = () => {
        if (followScroll) node.style.cursor = "grab";
        listeners.abort();
        node.onpointerup = null;
        node.onpointermove = null;
        node.onpointercancel = null;
        if (node.hasPointerCapture(pointerId)) node.releasePointerCapture(pointerId);
      };
      const interrupt = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        clear();
        cancel();
      };
      node.onpointerup = (event) => {
        if (event.pointerId !== pointerId) return;
        clear();
        end(event.clientX, event.clientY, event.clientY - y, event.clientX - x);
      };
      node.onpointercancel = interrupt;
      document.addEventListener("lostpointercapture", interrupt, options);
      window.addEventListener(
        "keyup",
        (event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          clear();
          cancel();
        },
        options,
      );
      window.addEventListener(
        "blur",
        () => {
          clear();
          cancel();
        },
        { signal: listeners.signal },
      );
    };
  };
}

export type PrioritisationActivity = {
  readonly tasks: readonly Task[];
  readonly session: OpenPrioritisationSession;
  readonly onChange: (tasks: readonly Task[], session: OpenPrioritisationSession) => void;
  readonly onUndo?: () => void;
  readonly paneWidth: number;
  readonly scrollRank?: (y?: number) => number;
};

function reorderAt<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

function orderBySessionIds(tasks: readonly Task[], ids: readonly TaskId[]): Task[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const ordered = ids.flatMap((id) => {
    const task = byId.get(id);
    return task ? [task] : [];
  });
  const used = new Set(ordered.map((task) => task.id));
  return [...ordered, ...tasks.filter((task) => !used.has(task.id))];
}

function Action(props: {
  readonly label: string;
  readonly caption?: string;
  readonly onPress: () => void;
  readonly selected?: boolean;
  readonly disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: props.selected, disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[
        styles.action,
        {
          borderColor: props.selected ? theme.colors.pine : theme.colors.line,
          backgroundColor: props.selected ? theme.colors.pineSoft : theme.colors.surface,
          opacity: props.disabled ? 0.5 : 1,
        },
      ]}
    >
      <Text style={{ color: theme.colors.ink, fontWeight: props.selected ? "700" : "500" }}>
        {props.caption ?? props.label}
      </Text>
    </Pressable>
  );
}

function TaskLabel(props: { readonly task: Task; readonly index?: number }) {
  const theme = useTheme();
  return (
    <View style={styles.taskLabel}>
      <TaskCover task={props.task} size={32} />
      <Text style={{ color: theme.colors.ink, fontWeight: "600", flex: 1 }}>
        {props.index === undefined ? "" : `${props.index + 1}. `}
        {props.task.title}
      </Text>
    </View>
  );
}

export function EisenhowerBoard(props: {
  readonly activity: PrioritisationActivity;
  readonly disabled: boolean;
}) {
  const theme = useTheme();
  const { tasks, session } = props.activity;
  const placements = useRef<TaskId[]>([]);
  const [matrixWidth, setMatrixWidth] = useState(0);
  const [currentId, setCurrentId] = useState<TaskId | null>(null);
  const [expandedBucket, setExpandedBucket] = useState<string | null>(null);
  const [offset, setOffset] = useState<{ dx: number; dy: number } | null>(null);
  const [dragBucket, setDragBucket] = useState<string | null>(null);
  const cells = useRef(new Map<string, ComponentRef<typeof View>>());
  const bounds = useRef(new Map<string, { x: number; y: number; width: number; height: number }>());
  const queue = tasks.filter((task) => eisenhowerBucket(task.quadrant) === "unsorted");
  const current = tasks.find((task) => task.id === currentId) ?? queue[0];
  const currentIndex = queue.findIndex((task) => task.id === current?.id);
  const baseline = new Map(session.tasks.map((entry) => [entry.id, entry.baseline]));
  const changed = tasks.filter(
    (task) => baseline.has(task.id) && (baseline.get(task.id) ?? null) !== task.quadrant,
  ).length;
  const placed = tasks.filter((task) => eisenhowerBucket(task.quadrant) !== "unsorted").length;
  const buckets = methodDef("eisenhower").buckets ?? [];
  function target(x: number, y: number) {
    for (const [id, cell] of cells.current) {
      const box =
        Platform.OS === "web" && cell instanceof HTMLElement
          ? cell.getBoundingClientRect()
          : bounds.current.get(id);
      if (box && x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height)
        return id;
    }
    return null;
  }
  function cancel() {
    setOffset(null);
    setDragBucket(null);
  }
  function move(x: number, y: number, dy: number, dx: number) {
    if (Math.hypot(dx, dy) < 4) return cancel();
    setOffset({ dx, dy });
    setDragBucket(target(x, y));
  }
  function release(x: number, y: number, dy: number, dx: number) {
    const hit = target(x, y);
    if (current && hit && Math.hypot(dx, dy) >= 4) place(current, hit as Task["quadrant"]);
    cancel();
  }
  // Keep PanResponder's accumulated deltas alive across renders of the moving card.
  const nativeDrag = useRef({ enabled: !!current && !props.disabled, move, release });
  useLayoutEffect(() => {
    nativeDrag.current = { enabled: !!current && !props.disabled, move, release };
  });
  const [dragResponder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => nativeDrag.current.enabled,
      onPanResponderGrant: () => {
        bounds.current.clear();
        for (const [id, cell] of cells.current) {
          cell.measureInWindow((x, y, width, height) =>
            bounds.current.set(id, { x, y, width, height }),
          );
        }
      },
      onPanResponderMove: (_, g) => nativeDrag.current.move(g.moveX, g.moveY, g.dy, g.dx),
      onPanResponderRelease: (_, g) => nativeDrag.current.release(g.moveX, g.moveY, g.dy, g.dx),
      onPanResponderTerminate: cancel,
    }),
  );
  function place(task: Task, quadrant: Task["quadrant"]) {
    if (task.quadrant === quadrant) {
      setCurrentId(null);
      setExpandedBucket(null);
      return;
    }
    placements.current.push(task.id);
    props.activity.onChange(
      tasks.map((entry) => (entry.id === task.id ? { ...entry, quadrant } : entry)),
      session,
    );
    setCurrentId(queue[currentIndex + 1]?.id ?? null);
    setExpandedBucket(null);
  }

  return (
    <View style={styles.board}>
      {current ? (
        <View style={{ gap: 8, zIndex: 1 }}>
          <View style={[styles.currentControls, { justifyContent: "center", gap: 8, zIndex: 1 }]}>
            <Action
              caption="‹"
              label="Previous task"
              disabled={props.disabled || currentIndex <= 0}
              onPress={() => setCurrentId(queue[currentIndex - 1]?.id ?? current.id)}
            />
            <View style={{ flex: 1, maxWidth: 420, zIndex: 1 }}>
              <View
                {...(Platform.OS === "web" ? {} : dragResponder.panHandlers)}
                ref={props.disabled ? undefined : webDrag(cancel, move, release, cancel, true)}
                accessibilityLabel={`Drag ${current.title} to a quadrant`}
                style={[
                  dragSurface,
                  styles.currentCard,
                  {
                    borderColor: offset ? theme.colors.pine : theme.colors.line,
                    backgroundColor: offset ? theme.colors.surface : theme.colors.wash,
                    transform: [{ translateX: offset?.dx ?? 0 }, { translateY: offset?.dy ?? 0 }],
                  },
                  offset ? { boxShadow: "0 6px 16px rgba(0,0,0,0.16)" } : null,
                ]}
              >
                <TaskLabel task={current} />
                <Text style={{ color: theme.colors.muted, fontSize: 20 }}>⠿</Text>
              </View>
            </View>
            <Action
              caption="›"
              label="Next task"
              disabled={props.disabled || currentIndex >= queue.length - 1}
              onPress={() => setCurrentId(queue[currentIndex + 1]?.id ?? current.id)}
            />
          </View>
          <Text style={{ color: theme.colors.muted, fontSize: 12, textAlign: "center" }}>
            {currentIndex < 0 ? "Moving" : currentIndex + 1 + " of " + queue.length} ·{" "}
            {dragBucket
              ? "Release to place in " + buckets.find((b) => b.id === dragBucket)?.short
              : "Drag this task or tap a quadrant."}
          </Text>
        </View>
      ) : (
        <Text style={{ color: theme.colors.muted }}>
          All tasks placed. Select a card to move it.
        </Text>
      )}
      <View style={styles.axisHeader}>
        <Text style={{ color: theme.colors.muted, fontSize: 12 }}>Urgent</Text>
        <Text style={{ color: theme.colors.muted, fontSize: 12 }}>Not urgent</Text>
      </View>
      <View
        style={styles.matrix}
        onLayout={(event) => setMatrixWidth(event.nativeEvent.layout.width)}
      >
        {[0, 2].map((start) => (
          <View
            key={start}
            style={[styles.matrixRow, { minHeight: Math.max(136, (matrixWidth * 0.75 - 8) / 2) }]}
          >
            {buckets.slice(start, start + 2).map((bucket) => {
              const stack = tasks.filter((task) => task.quadrant === bucket.id);
              const expanded = expandedBucket === bucket.id;
              const accent = quadrantColor(
                theme,
                bucket.id as "do" | "schedule" | "delegate" | "eliminate",
              );
              return (
                <View
                  key={bucket.id}
                  collapsable={false}
                  ref={(node) => {
                    if (node) cells.current.set(bucket.id, node);
                    else cells.current.delete(bucket.id);
                  }}
                  style={[
                    styles.cell,
                    {
                      borderWidth: dragBucket === bucket.id ? stroke.selected : stroke.outline,
                      borderColor: dragBucket === bucket.id ? theme.colors.pine : theme.colors.line,
                      backgroundColor:
                        dragBucket === bucket.id ? theme.colors.pineSoft : theme.colors.surface,
                    },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    disabled={!current || props.disabled}
                    accessibilityLabel={
                      current ? `Place ${current.title} in ${bucket.label}` : bucket.label
                    }
                    onPress={() => current && place(current, bucket.id as Task["quadrant"])}
                    style={[StyleSheet.absoluteFill, { borderRadius: radius.card }]}
                    {...(Platform.OS === "web" ? { dataSet: { tooltipText: "" } } : {})}
                  />
                  <View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={{ padding: 12, gap: 4 }}
                  >
                    <View
                      style={{
                        height: 4,
                        width: 24,
                        borderRadius: radius.round,
                        backgroundColor: accent,
                        marginBottom: 2,
                      }}
                    />
                    <Text
                      style={{
                        color: theme.colors.ink,
                        fontWeight: "700",
                        fontSize: 16,
                        paddingRight: 30,
                      }}
                    >
                      {bucket.short}
                    </Text>
                    <Text style={{ color: theme.colors.muted, fontSize: 12 }}>
                      {start === 0 ? "Important" : "Less important"}
                    </Text>
                  </View>
                  {stack.length ? (
                    <View pointerEvents="box-none" style={styles.miniCards}>
                      {stack.map((task) => (
                        <Pressable
                          key={task.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Select ${task.title} in ${bucket.short}`}
                          accessibilityState={{ selected: current?.id === task.id }}
                          {...(Platform.OS === "web"
                            ? { dataSet: { tooltipText: task.title } }
                            : {})}
                          disabled={props.disabled}
                          onPress={() => {
                            setCurrentId(task.id);
                            setExpandedBucket(null);
                          }}
                          style={[
                            styles.miniCard,
                            {
                              borderColor:
                                current?.id === task.id ? theme.colors.pine : theme.colors.line,
                              backgroundColor:
                                current?.id === task.id
                                  ? theme.colors.pineSoft
                                  : theme.colors.surface,
                            },
                          ]}
                        >
                          <TaskCover task={task} size={38} />
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${expanded ? "Close" : "Inspect"} ${bucket.label} stack, ${stack.length} tasks`}
                    disabled={!stack.length}
                    onPress={() => setExpandedBucket(expanded ? null : bucket.id)}
                    style={{
                      position: "absolute",
                      top: 0,
                      right: 0,
                      width: 48,
                      height: 48,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ color: theme.colors.pine, fontWeight: "700" }}>
                      {stack.length}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </View>
      {expandedBucket
        ? tasks
            .filter((t) => t.quadrant === expandedBucket)
            .map((t) => (
              <Action
                key={t.id}
                label={"Move " + t.title}
                onPress={() => {
                  setCurrentId(t.id);
                  setExpandedBucket(null);
                }}
              />
            ))
        : null}
      <View style={[styles.currentControls, { flexWrap: "wrap", minHeight: 48 }]}>
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.muted }}>
          {placed} placed · {tasks.length - placed} left · {changed} changed
        </Text>
        {props.activity.onUndo ? (
          <Action
            label="Undo last change"
            caption="Undo"
            onPress={() => {
              setCurrentId(placements.current.pop() ?? null);
              setExpandedBucket(null);
              props.activity.onUndo?.();
            }}
            disabled={props.disabled}
          />
        ) : null}
      </View>
    </View>
  );
}

export function RankBoard(props: {
  readonly activity: PrioritisationActivity;
  readonly disabled: boolean;
}) {
  const theme = useTheme();
  const { tasks } = props.activity;
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragTarget, setDragTarget] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [moving, setMoving] = useState<number | null>(null);
  const [destination, setDestination] = useState("");
  const heights = useRef(new Map<number, number>());
  const origin = useRef(0);
  function begin(index: number) {
    origin.current = props.activity.scrollRank?.() ?? 0;
    setDragIndex(index);
    setDragTarget(index);
  }
  function drag(index: number, y: number, dy: number) {
    const offset = props.activity.scrollRank?.(y) ?? 0;
    setDragTarget(target(index, dy + offset - origin.current));
  }
  function drop(index: number, dy: number) {
    const distance = dy + (props.activity.scrollRank?.() ?? 0) - origin.current;
    if (Math.abs(distance) < 5) {
      setMoving(index);
      setDestination(String(index + 1));
    } else move(index, target(index, distance));
    setDragIndex(null);
    setDragTarget(null);
  }
  function move(from: number, to: number) {
    if (from === to || !tasks[from] || !tasks[to] || props.disabled) return;
    props.activity.onChange(reorderAt(tasks, from, to), props.activity.session);
    setNotice(tasks[from]!.title + " moved from " + (from + 1) + " to " + (to + 1));
  }
  function target(from: number, dy: number) {
    let i = from;
    const step = dy > 0 ? 1 : -1;
    let remaining = Math.abs(dy);
    while (i + step >= 0 && i + step < tasks.length) {
      const h = (heights.current.get(i + step) ?? 56) + 10;
      if (remaining < h / 2) break;
      remaining -= h;
      i += step;
    }
    return i;
  }
  function grip(index: number) {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !props.disabled,
      onPanResponderGrant: () => begin(index),
      onPanResponderMove: (_, g) => drag(index, g.moveY, g.dy),
      onPanResponderRelease: (_, g) => drop(index, g.dy),
      onPanResponderTerminate: () => {
        setDragIndex(null);
        setDragTarget(null);
      },
    }).panHandlers;
  }
  return (
    <View style={styles.board}>
      <Text style={{ color: theme.colors.muted }}>
        {tasks.length} tasks · drag the grip or tap it to enter a position
      </Text>
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.pine }}>
          {notice}
        </Text>
      ) : null}
      {moving !== null ? (
        <View style={[styles.currentControls, { flexWrap: "wrap" }]}>
          <TextInput
            accessibilityLabel="Position"
            inputMode="numeric"
            style={{ color: theme.colors.ink, minHeight: 48, flex: 1 }}
            value={destination}
            onChangeText={setDestination}
          />
          <Action
            label="Move to position"
            disabled={
              !Number.isInteger(+destination) || +destination < 1 || +destination > tasks.length
            }
            onPress={() => {
              move(moving, +destination - 1);
              setMoving(null);
            }}
          />
          <Action label="Cancel" onPress={() => setMoving(null)} />
        </View>
      ) : null}
      {tasks.map((task, index) => (
        <View
          key={task.id}
          onLayout={(event) => {
            heights.current.set(index, event.nativeEvent.layout.height);
          }}
          style={[
            styles.rankRow,
            {
              borderTopWidth: dragTarget === index ? stroke.emphasis : 0,
              borderColor: dragTarget === index ? theme.colors.pine : theme.colors.line,
              backgroundColor: dragIndex === index ? theme.colors.pineSoft : "transparent",
              opacity: dragIndex === index ? 0.75 : 1,
            },
          ]}
        >
          <TaskLabel task={task} index={index} />
          <View
            {...(Platform.OS === "web" ? {} : grip(index))}
            ref={webDrag(
              () => begin(index),
              (_, y, dy) => drag(index, y, dy),
              (_, __, dy) => drop(index, dy),
              () => {
                setDragIndex(null);
                setDragTarget(null);
              },
            )}
            style={dragSurface}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Drag to reorder ${task.title}`}
              onPress={() => {
                setMoving(index);
                setDestination(String(index + 1));
              }}
              style={[styles.grip, { borderColor: theme.colors.line }]}
            >
              <Text style={{ color: theme.colors.muted, fontSize: 22 }}>⠿</Text>
            </Pressable>
          </View>
          <View style={styles.rankActions}>
            <Action
              caption="↑"
              label={`Move ${task.title} up`}
              disabled={props.disabled || index === 0}
              onPress={() => move(index, index - 1)}
            />
            <Action
              caption="↓"
              label={`Move ${task.title} down`}
              disabled={props.disabled || index === tasks.length - 1}
              onPress={() => move(index, index + 1)}
            />
          </View>
        </View>
      ))}
      {props.activity.onUndo ? (
        <Action label="Undo last move" disabled={props.disabled} onPress={props.activity.onUndo} />
      ) : null}
    </View>
  );
}

export function CardPickBoard(props: {
  readonly activity: PrioritisationActivity;
  readonly disabled: boolean;
}) {
  const theme = useTheme();
  const { session, tasks } = props.activity;
  const progress = cardProgressOf(session);
  const pair = nextCardPair(progress);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const left = pair ? byId.get(pair.candidate) : undefined;
  const right = pair ? byId.get(pair.pivot) : undefined;
  const [winnerTitle, setWinnerTitle] = useState<string | null>(null);
  function pick(winner: TaskId, strength: 1 | 2) {
    const decision = applyCardDecision(progress, winner, strength);
    const nextSession = withCardProgress(session, decision.progress);
    const nextTasks =
      decision.inserted && decision.insertIndex !== null
        ? orderBySessionIds(tasks, [
            ...progress.ranked.slice(0, decision.insertIndex),
            decision.inserted,
            ...progress.ranked.slice(decision.insertIndex),
          ])
        : [...tasks];
    setWinnerTitle(byId.get(winner)?.title ?? null);
    props.activity.onChange(nextTasks, nextSession);
  }
  return (
    <View style={styles.board}>
      <Text style={{ color: theme.colors.muted }}>
        {progress.ranked.length} ranked · {progress.pending.length} left
      </Text>
      {winnerTitle ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: theme.colors.pine, fontWeight: "700" }}
        >
          ✓ {winnerTitle} selected
        </Text>
      ) : null}
      {left && right ? (
        <View
          style={[
            styles.compareRow,
            props.activity.paneWidth < 460 ? { flexDirection: "column" } : null,
          ]}
        >
          {[left, right].map((task) => (
            <View
              key={task.id}
              style={[
                styles.compareCard,
                { borderColor: theme.colors.line, backgroundColor: theme.colors.wash },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`More important: ${task.title}`}
                disabled={props.disabled}
                onPress={() => {
                  pick(task.id, 1);
                }}
                style={styles.comparePick}
              >
                <TaskCover task={task} size={56} />
                <Text
                  style={{ color: theme.colors.ink, fontWeight: "700", fontSize: theme.type.row }}
                >
                  {task.title}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Much more important, x2: ${task.title}`}
                disabled={props.disabled}
                onPress={() => {
                  pick(task.id, 2);
                }}
                style={[styles.x2, { borderColor: theme.colors.pine }]}
              >
                <Text style={{ color: theme.colors.pine, fontWeight: "700" }}>
                  ×2 · Jump to edge
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text style={{ color: theme.colors.ink, fontWeight: "600" }}>
          {progress.pending.length
            ? "A compared task is no longer available."
            : `Ranking complete · ${progress.ranked.length} tasks ranked`}
        </Text>
      )}
      {!progress.pending.length
        ? tasks.map((task, i) => <TaskLabel key={task.id} task={task} index={i} />)
        : null}
      {props.activity.onUndo ? (
        <Action label="Undo last pick" disabled={props.disabled} onPress={props.activity.onUndo} />
      ) : null}
    </View>
  );
}

export function ImportanceBoard(props: {
  readonly activity: PrioritisationActivity;
  readonly disabled: boolean;
}) {
  const theme = useTheme();
  const { tasks, session } = props.activity;
  const [index, setIndex] = useState(0);
  const current = tasks[index];
  const baseline = new Map(session.tasks.map((entry) => [entry.id, entry.baseline]));
  const changed = tasks.filter(
    (task) => (baseline.get(task.id) ?? null) !== (task.priority ?? null),
  ).length;
  const counts = ["high", "medium", "low", "none"].map((value) => ({
    value,
    count: tasks.filter((task) => importanceBucket(task.priority) === value).length,
  }));
  function choose(value: string) {
    if (!current) return;
    props.activity.onChange(
      tasks.map((task) =>
        task.id === current.id
          ? { ...task, priority: value === "none" ? null : (value as Task["priority"]) }
          : task,
      ),
      session,
    );
    setIndex(Math.min(index + 1, tasks.length - 1));
  }
  return (
    <View style={styles.board}>
      <Text style={{ color: theme.colors.muted }}>
        {changed} changed · {counts.map((row) => `${row.count} ${row.value}`).join(" · ")}
      </Text>
      {current ? (
        <>
          <Text style={{ color: theme.colors.muted }}>
            Task {index + 1} of {tasks.length}
          </Text>
          <TaskLabel task={current} />
          <View style={styles.choiceGrid}>
            {["high", "medium", "low", "none"].map((value) => (
              <Action
                key={value}
                label={value[0]!.toUpperCase() + value.slice(1)}
                selected={importanceBucket(current.priority) === value}
                disabled={props.disabled}
                onPress={() => choose(value)}
              />
            ))}
          </View>
          <View style={[styles.currentControls, { flexWrap: "wrap" }]}>
            <Action
              caption="‹"
              label="Previous task"
              disabled={index === 0}
              onPress={() => setIndex(Math.max(0, index - 1))}
            />
            <Action
              caption="›"
              label="Next task"
              disabled={index >= tasks.length - 1}
              onPress={() => setIndex(Math.min(tasks.length - 1, index + 1))}
            />
            <Action
              label="Skip without changing"
              disabled={index >= tasks.length - 1}
              onPress={() => setIndex(Math.min(tasks.length - 1, index + 1))}
            />
          </View>
        </>
      ) : (
        <Text>No tasks in this activity.</Text>
      )}
      {props.activity.onUndo ? (
        <Action
          label="Undo last change"
          disabled={props.disabled}
          onPress={props.activity.onUndo}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { gap: 10 },
  action: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  taskLabel: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  axisHeader: { flexDirection: "row", justifyContent: "space-around" },
  matrix: { width: "100%", gap: 8 },
  matrixRow: { flexDirection: "row", gap: 6 },
  cell: {
    flex: 1,
    minWidth: 0,
    borderWidth: stroke.outline,
    borderRadius: radius.card,
  },
  miniCards: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 0,
    marginHorizontal: 10,
    marginBottom: 10,
  },
  miniCard: {
    width: 48,
    height: 48,
    borderRadius: radius.tile,
    borderWidth: stroke.outline,
    alignItems: "center",
    justifyContent: "center",
  },
  currentCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: stroke.outline,
    borderRadius: radius.card,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  currentControls: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  rankRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: stroke.divider,
  },
  rankActions: { flexDirection: "row", gap: 4 },
  grip: {
    width: 48,
    height: 48,
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  compareRow: { flexDirection: "row", gap: 8 },
  compareCard: {
    flex: 1,
    minWidth: 0,
    borderWidth: stroke.outline,
    borderRadius: radius.card,
    padding: 10,
    gap: 8,
  },
  comparePick: { minHeight: 100, alignItems: "center", justifyContent: "center", gap: 8 },
  x2: {
    minHeight: 48,
    borderWidth: stroke.outline,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
