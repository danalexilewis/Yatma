import {
  placementForInsert,
  type BatchCommand,
  type OpenPrioritisationSession,
  type Task,
} from "@yatma/core";

/** Turns a staged activity result into one net task command per changed value. */
export function planActivityTaskCommands(
  session: OpenPrioritisationSession | null,
  baseline: readonly Task[],
  tasks: readonly Task[],
): BatchCommand[] {
  const before = new Map(baseline.map((task) => [task.id, task]));
  const desired = new Map(tasks.map((task) => [task.id, task]));
  if (!session) {
    return tasks.flatMap((task) => {
      const oldTask = before.get(task.id);
      if (!oldTask) return [];
      const set = {
        ...(oldTask.title !== task.title ? { title: task.title } : {}),
        ...(oldTask.status !== task.status ? { status: task.status } : {}),
      };
      return Object.keys(set).length
        ? [{ type: "task.update" as const, input: { taskId: task.id, ...set } }]
        : [];
    });
  }
  if (session.method === "rank" || session.method === "cards") {
    const memberIds = session.tasks.map(({ id }) => id);
    const simulated = baseline.filter((task) => memberIds.includes(task.id)).map((task) => task.id);
    const ordered = tasks.filter((task) => memberIds.includes(task.id));
    const nextOrder = ordered.map((task) => task.id);
    const commands: BatchCommand[] = [];
    for (let index = 0; index < nextOrder.length; index += 1) {
      const id = nextOrder[index]!;
      if (simulated[index] === id) continue;
      const without = simulated.filter((entry) => entry !== id);
      const placement = placementForInsert(without, index);
      commands.push({ type: "task.update", input: { taskId: id, placement } });
      simulated.splice(simulated.indexOf(id), 1);
      simulated.splice(index, 0, id);
    }
    return commands;
  }
  const field = session.method === "eisenhower" ? "quadrant" : "priority";
  return session.tasks.flatMap(({ id }) => {
    const oldTask = before.get(id);
    const nextTask = desired.get(id);
    if (!oldTask || !nextTask || oldTask[field] === nextTask[field]) return [];
    return [{ type: "task.update" as const, input: { taskId: id, [field]: nextTask[field] } }];
  });
}

/** Returns a recovery message when a staged write would overwrite a newer task edit. */
export function activityBaselineConflict(
  session: OpenPrioritisationSession | null,
  baseline: readonly Task[],
  tasks: readonly Task[],
  current: ReadonlyMap<Task["id"], Task>,
): string | null {
  const originals = new Map(baseline.map((task) => [task.id, task]));
  const desired = new Map(tasks.map((task) => [task.id, task]));
  const memberIds = session ? session.tasks.map(({ id }) => id) : tasks.map((task) => task.id);
  const orderedSession = session?.method === "rank" || session?.method === "cards";
  const baselineOrder = baseline
    .filter((task) => memberIds.includes(task.id))
    .map((task) => task.id);
  const desiredOrder = tasks.filter((task) => memberIds.includes(task.id)).map((task) => task.id);
  const orderChanged =
    !!orderedSession &&
    (baselineOrder.length !== desiredOrder.length ||
      baselineOrder.some((id, index) => desiredOrder[index] !== id));
  for (const id of memberIds) {
    const original = originals.get(id);
    const live = current.get(id);
    const staged = desired.get(id);
    if (!original || !live || live.deletedAt || !staged)
      return "A task in this activity is no longer available.";
    if (session && orderedSession && orderChanged) {
      if (live.position !== original.position)
        return "Task order changed elsewhere. Review the current decision before saving.";
      continue;
    }
    const fields = session
      ? ([
          session.method === "eisenhower"
            ? "quadrant"
            : session.method === "importance"
              ? "priority"
              : "position",
        ] as const)
      : (["title", "status"] as const);
    for (const field of fields) {
      if (original[field] !== staged[field] && live[field] !== original[field])
        return "A task changed elsewhere. Review the current decision before saving.";
    }
  }
  return null;
}
