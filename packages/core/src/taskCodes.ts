import type { ProjectId, TaskId } from "./ids.ts";
import type { Project } from "./schemas.ts";

export const UNASSIGNED_PREFIX = "TSK";

/** Resolve defaults and simultaneous offline claims in event order, reserving TSK. */
export function availablePrefix(
  title: string,
  projects: Iterable<Project>,
  except?: ProjectId,
): string {
  const taken = new Set([UNASSIGNED_PREFIX]);
  for (const project of projects) {
    if (project.id !== except && project.taskPrefix) taken.add(project.taskPrefix);
  }
  const letters = title
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  const base = (letters || "PRJ").slice(0, 3).padEnd(3, "X");
  if (!taken.has(base)) return base;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const start =
    alphabet.indexOf(base[0]!) * 676 + alphabet.indexOf(base[1]!) * 26 + alphabet.indexOf(base[2]!);
  for (let step = 1; step < 26 ** 3; step++) {
    const i = (start + step) % 26 ** 3;
    const prefix =
      alphabet[Math.floor(i / 676)]! + alphabet[Math.floor(i / 26) % 26]! + alphabet[i % 26]!;
    if (!taken.has(prefix)) return prefix;
  }
  return base;
}

/** Reserve each task's first number in every project it visits, including after deletion. */
export function taskNumberAllocator() {
  const assignments = new Map<ProjectId | null, Map<TaskId, number>>();
  return function numberFor(projectId: ProjectId | null, taskId: TaskId) {
    let numbers = assignments.get(projectId);
    if (!numbers) {
      numbers = new Map();
      assignments.set(projectId, numbers);
    }
    const number = numbers.get(taskId) ?? numbers.size + 1;
    numbers.set(taskId, number);
    return number;
  };
}
