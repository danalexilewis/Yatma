import type { MorningReviewAction } from "../../application/morningReview";

type ReviewTask = { readonly id: string; readonly title: string };

function normalize(text: string) {
  return text.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

/** Interpret explicit day edits using only the tasks visible in this review. */
export function interpretReview(
  text: string,
  planned: readonly ReviewTask[],
  suggested: readonly ReviewTask[],
): MorningReviewAction[] {
  const actions: MorningReviewAction[] = [];
  function find(name: string, tasks: readonly ReviewTask[]) {
    const title = normalize(name).replace(/^the /, "");
    const matches = tasks.filter((task) => normalize(task.title).replace(/^the /, "") === title);
    if (matches.length !== 1) {
      throw new Error(matches.length ? `Several tasks match “${name}”. Choose the row directly.` : `I couldn't find “${name}” in this list. Use its full title.`);
    }
    return matches[0]!.id;
  }

  const clauses = text.trim().replace(/[.!?]+$/, "")
    .split(/(?:[,;.!?\n]+\s*(?:and\s+)?|\s+and\s+)(?=(?:add|approve|remove|leave|put|move)\s)/i)
    .map((value) => value.trim()).filter(Boolean);
  if (clauses.length === 0 || clauses.length > 12) throw new Error("Enter between one and twelve changes.");
  for (const clause of clauses) {
    const wholeTitle = [...planned, ...suggested].find((task) => normalize(task.title) === normalize(clause));
    if (wholeTitle) throw new Error(`Say what to change for “${wholeTitle.title}”.`);
    const add = /^(?:add|approve) (.+?)(?: to today)?$/i.exec(clause);
    const remove = /^(?:remove (.+?)(?: from today)?|leave (.+?) for later)$/i.exec(clause);
    const move = /^(?:put|move) (.+?) (first|up|down|before (.+))$/i.exec(clause);
    if (add) actions.push({ kind: "add", taskId: find(add[1]!, suggested) });
    else if (remove) actions.push({ kind: "remove", taskId: find((remove[1] ?? remove[2])!, planned) });
    else if (move) {
      const reorderable = [...planned, ...suggested.filter((task) => actions.some((action) => action.kind === "add" && action.taskId === task.id))];
      const taskId = find(move[1]!, reorderable);
      const kind = move[2]!.toLowerCase();
      if (move[3]) actions.push({ kind: "before", taskId, beforeTaskId: find(move[3], reorderable) });
      else if (kind === "first" || kind === "up" || kind === "down") actions.push({ kind, taskId });
    } else {
      throw new Error(`I couldn't interpret “${clause}”. Try “Add [task]” or “Move [task] first”.`);
    }
  }
  return actions;
}
