import {
  PERSONAL_THREAD_ID,
  Task,
  PrioritisationSession,
  parsePrioritisationMessage,
  type OpenPrioritisationSession,
  sortTasksByPosition,
} from "@yatma/core";
import { Schema } from "effect";
import { useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { getSyncMeta, setSyncMeta } from "../../db/database";
import { useAppStore } from "../../state/atoms";
import { formatReviewReceipt, selectReviewTasks } from "./taskReview";

type Scope = "today" | "backlog";
type Frame = { tasks: readonly Task[]; session: OpenPrioritisationSession | null };
type Draft = Frame & {
  messageId: string;
  scope: Scope | null;
  baseline: readonly Task[];
  original: OpenPrioritisationSession | null;
};
const checkpoint = Schema.Struct({
  messageId: Schema.String,
  scope: Schema.NullOr(Schema.Literals(["today", "backlog"])),
  tasks: Schema.Array(Task),
  baseline: Schema.Array(Task),
  session: Schema.NullOr(PrioritisationSession),
  original: Schema.NullOr(PrioritisationSession),
});
function restore(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const d = Schema.decodeUnknownSync(checkpoint)(JSON.parse(raw));
    if ((d.session && d.session.status !== "open") || (d.original && d.original.status !== "open"))
      return null;
    const ids = new Set(d.baseline.map((t) => t.id));
    if (
      !ids.size ||
      ids.size !== d.tasks.length ||
      new Set(d.tasks.map((t) => t.id)).size !== ids.size ||
      d.tasks.some((t) => !ids.has(t.id))
    )
      return null;
    if (
      d.scope
        ? d.session || d.original
        : !d.session || !d.original || d.session.method !== d.original.method
    )
      return null;
    return { ...d, session: d.session, original: d.original };
  } catch {
    return null;
  }
}

/** Coordinate the dock and the visible activity independently of virtual row lifetime. */
export function useConversationActivity(busy: boolean) {
  const store = useAppStore();
  const { accountId, folded, ready } = store.state;
  const key = "conversation-draft-v1:" + JSON.stringify(accountId);
  const current = useRef(key);
  current.current = key;
  const [loaded, setLoaded] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [history, setHistory] = useState<Frame[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const messages = folded.chats.get(PERSONAL_THREAD_ID)?.messages;
  const open = messages?.findLast(
    (m) =>
      m.role === "system" &&
      m.text.includes("```prioritise") &&
      parsePrioritisationMessage(m.text).session?.status === "open",
  );
  const active = loaded === key ? draft : null;
  const stale =
    !!active &&
    (active.scope
      ? !!open
      : open?.id !== active.messageId ||
        JSON.stringify(parsePrioritisationMessage(open.text).session) !==
          JSON.stringify(active.original));
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setHistory([]);
    setError("");
    setSaving(false);
    lock.current = false;
    getSyncMeta(key)
      .then((raw) => {
        if (!alive) return;
        const restored = restore(raw);
        setDraft(
          restored &&
            messages?.some(
              (m) =>
                m.id === restored.messageId &&
                (restored.scope || parsePrioritisationMessage(m.text).session?.status !== "open"),
            )
            ? null
            : restored,
        );
        setLoaded(key);
      })
      .catch(() => {
        if (alive) {
          setDraft(null);
          setLoaded(key);
          setError("Could not restore the activity.");
        }
      });
    return () => {
      alive = false;
    };
  }, [key, ready]);
  useEffect(() => {
    if (loaded !== key || !ready || busy || draft || !open || saving) return;
    const session = parsePrioritisationMessage(open.text).session;
    if (session?.status !== "open") return;
    const tasks = sortTasksByPosition(
      session.tasks.flatMap(({ id }) => {
        const t = folded.tasks.get(id);
        return t && !t.deletedAt ? [t] : [];
      }),
    );
    setDraft({
      messageId: open.id,
      scope: null,
      session,
      original: session,
      baseline: tasks,
      tasks,
    });
  }, [loaded, key, ready, busy, draft, open, saving]);
  useEffect(() => {
    if (!active) return;
    Keyboard.dismiss();
  }, [active?.messageId]);
  useEffect(() => {
    if (!active || saving) return;
    void setSyncMeta(key, JSON.stringify(active)).catch(() => {
      if (current.current === key)
        setError("Draft could not be saved on this device. Keep this conversation open.");
    });
  }, [active, key]);
  function startList(scope: Scope, messageId: string) {
    if (active || open || busy || loaded !== key)
      throw new Error("Finish the current activity first.");
    const tasks = selectReviewTasks(folded, scope);
    if (!tasks.length)
      throw new Error(
        scope === "today" ? "No tasks planned for today." : "Your open backlog is empty.",
      );
    setDraft({ messageId, scope, session: null, original: null, baseline: tasks, tasks });
    setError("");
  }
  function change(tasks: readonly Task[], session: OpenPrioritisationSession | null = null) {
    if (!active || saving || stale) return;
    setHistory((h) => [...h.slice(-29), { tasks: active.tasks, session: active.session }]);
    setDraft({ ...active, tasks, session });
    setError("");
  }
  function undo() {
    const last = history.at(-1);
    if (!last || !active || saving || stale) return;
    setHistory(history.slice(0, -1));
    setDraft({ ...active, ...last });
  }
  async function finish(discard: boolean) {
    if (!active || lock.current || (!discard && stale)) return;
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      if (!(discard && (active.scope || stale))) {
        await store.finishActivity({
          messageId: active.messageId,
          baseline: active.baseline,
          tasks: active.tasks,
          session: active.original,
          discard,
          ...(active.scope
            ? { reviewText: formatReviewReceipt(active.scope, active.baseline, active.tasks) }
            : {}),
        });
      }
      if (current.current !== key) return;
      await setSyncMeta(key, "").catch(() => {
        if (current.current === key) setError("Could not clear the saved draft.");
      });
      if (current.current === key) {
        setDraft(null);
        setHistory([]);
      }
    } catch (e) {
      if (current.current === key)
        setError(e instanceof Error ? e.message : "Could not save. Try again.");
    } finally {
      if (current.current === key) {
        setSaving(false);
        lock.current = false;
      }
    }
  }
  const changed =
    active?.tasks.filter((t, i) => {
      const b = active.baseline[i];
      return (
        !b ||
        b.id !== t.id ||
        b.title !== t.title ||
        b.status !== t.status ||
        b.quadrant !== t.quadrant ||
        b.priority !== t.priority
      );
    }).length ?? 0;
  return {
    active,
    change,
    startList,
    finish,
    undo: history.length ? undo : undefined,
    saving,
    changed,
    stale,
    error: stale
      ? "This activity changed elsewhere. Discard this draft to see the latest version."
      : error,
    locked: !!active || !!open || loaded !== key,
  };
}
