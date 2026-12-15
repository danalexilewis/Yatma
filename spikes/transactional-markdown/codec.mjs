import { isDeepStrictEqual } from "node:util";
import { isMap, parseDocument, stringify } from "yaml";
import { decodeTaskDocument } from "../../packages/core/src/taskDocument.ts";

/** Split only the first pair of delimiters. The body includes all original line endings. */
export function parseTask(text, expectedId) {
  if (!text.isWellFormed()) throw new Error("Invalid Unicode in task document");
  const block = /^---\r?\n([\s\S]*?\n)---(?:\r?\n|$)/.exec(text);
  if (!block) throw new Error("Expected YAML header between standalone --- lines");
  const document = parseDocument(block[1], { stringKeys: true, uniqueKeys: true });
  const problem = document.errors[0] ?? document.warnings[0];
  if (problem) throw problem;
  if (!isMap(document.contents)) throw new Error("Expected task header mapping");
  if (document.has("notes")) throw new Error("Put notes in the Markdown body");
  const header = document.toJS({ maxAliasCount: 0 });
  const task = decodeTaskDocument({ ...header, notes: text.slice(block[0].length) });
  if (expectedId !== undefined && task.id !== expectedId) {
    throw new Error(`Task ID mismatch: expected ${expectedId}, found ${task.id}`);
  }
  return task;
}

/** Canonicalize changed headers only. Reject any conversion that loses task data. */
export function printTask(record) {
  const { notes, ...header } = decodeTaskDocument(record);
  const yaml = stringify(header, {
    defaultKeyType: "PLAIN",
    defaultStringType: "QUOTE_DOUBLE",
    lineWidth: 0,
  });
  const text = `---\n${yaml}---\n${notes}`;
  if (!isDeepStrictEqual(parseTask(text), record)) throw new Error("Lossy task conversion");
  return text;
}
