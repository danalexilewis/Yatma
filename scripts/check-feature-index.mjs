import { readFileSync, readdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const index = readFileSync(resolve(root, "docs/feature-index.md"), "utf8");

function table(markdown, heading) {
  const section = markdown.split("\n## " + heading + "\n")[1]?.split("\n## ")[0];
  if (!section) throw Error("Missing section " + heading);
  return section
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) =>
      line
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim()),
    );
}

function checkLinks(markdown) {
  const files = new Map([["", markdown]]);
  const evidenceStart = markdown.indexOf("\n## Evidence\n");
  for (const match of markdown.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
    const [, label, target] = match;
    if (/^https?:/.test(target)) continue;
    const [path, anchor] = target.split("#");
    const file = resolve(root, "docs", decodeURIComponent(path));
    if (relative(root, file).startsWith("..")) throw Error("External path " + target);
    if (!files.has(path)) files.set(path, readFileSync(file, "utf8"));
    const text = files.get(path);
    if (
      anchor &&
      !Array.from(text.matchAll(/^#+ (.+)$/gm), (m) =>
        m[1]
          .toLowerCase()
          .replace(/[^\w -]/g, "")
          .replaceAll(" ", "-"),
      ).includes(anchor)
    ) {
      throw Error("Missing heading " + target);
    }
    if (match.index > evidenceStart && /\.(test|spec)\.tsx?$/.test(path) && !text.includes(label))
      throw Error("Missing test " + label + " in " + path);
  }
}

function checkScenarios(markdown, ids) {
  const expected = new Set();
  const specs = resolve(root, "docs/specs");
  for (const file of readdirSync(specs).filter((f) => f.endsWith(".spec.md"))) {
    for (const [, id] of readFileSync(resolve(specs, file), "utf8").matchAll(
      /^Scenario: (\S+) /gm,
    )) {
      const key = file + "#" + id;
      if (expected.has(key)) throw Error("Duplicate spec key " + key);
      expected.add(key);
    }
  }
  const mappings = table(markdown, "Scenario ledger");
  for (const [key, title, target] of mappings) {
    const qualified = key.match(/^`(.+\.spec\.md#[^\s`]+)`$/)?.[1];
    if (!qualified || !expected.delete(qualified))
      throw Error("Invalid or ambiguous scenario " + key);
    if (!title || !target || !target.split(", ").every((id) => ids.has(id)))
      throw Error("Unmapped scenario " + key);
  }
  if (expected.size) throw Error("Missing scenario " + [...expected][0]);
  return mappings.length;
}

function checkEntryPoints(markdown, ids) {
  const expected = new Set();
  for (const [directory, extension] of [
    ["apps/mobile/app", ".tsx"],
    ["packages/contracts/src", ".ts"],
  ]) {
    for (const path of readdirSync(resolve(root, directory), { recursive: true })) {
      if (path.endsWith(extension) && !path.endsWith(".test" + extension))
        expected.add(directory + "/" + path.replaceAll("\\", "/"));
    }
  }
  const mapped = new Set();
  for (const [link, targets] of table(markdown, "Entry points")) {
    const source = link.match(/\(\.\.\/(.+)\)$/)?.[1];
    if (!source || !expected.delete(decodeURIComponent(source)))
      throw Error("Unknown or duplicate entry point " + link);
    for (const id of targets.split(", ")) {
      if (!ids.has(id)) throw Error("Invalid entry point target " + id);
      mapped.add(id);
    }
  }
  if (expected.size) throw Error("Unmapped entry point " + [...expected][0]);
  for (const id of ids) if (!mapped.has(id)) throw Error("No entry point for " + id);
}

/** Validate each surface against its own detail block and referenced run. */
export function checkIndex(markdown) {
  const ids = new Set(),
    surfaces = new Set(),
    details = new Map(),
    runs = new Map();
  for (const [key, surface, status, command, result] of table(markdown, "Run records")) {
    if (
      runs.has(key) ||
      !surface ||
      !command ||
      !result ||
      !["passed", "failed", "blocked", "unrun", "skipped"].includes(status)
    )
      throw Error("Invalid run " + key);
    runs.set(key, { surface, status });
  }
  for (const block of markdown
    .split("\n## Evidence\n")[1]
    ?.split("\n## ")[0]
    .split("\n### ")
    .slice(1) ?? []) {
    const [id] = block.split("\n");
    if (details.has(id)) throw Error("Duplicate evidence " + id);
    details.set(id, block);
  }
  const rows = table(markdown, "Outcomes");
  if (!rows.length) throw Error("Missing outcomes");
  const counts = Array(14).fill(0);
  const tiers = [
    [0, 15, 30, 50],
    [0, 5, 10, 15],
    [0, 5, 15, 25],
    [0, 5, 10],
  ];
  for (const row of rows) {
    const [ref, title, surface, ...fields] = row;
    const id = ref.match(/^\[([A-Z]+-\d{3})\]/)?.[1];
    if (
      !id ||
      ref !== "[" + id + "](#" + id.toLowerCase() + ")" ||
      !title ||
      !["Web", "Native", "Shared", "Connected", "Worker", "iOS", "Android"].includes(surface) ||
      row.length !== 11
    )
      throw Error("Malformed outcome " + ref);
    const key = id + " " + surface;
    if (surfaces.has(key)) throw Error("Duplicate surface " + key);
    surfaces.add(key);
    ids.add(id);
    const [i, f, e, d, total] = fields.slice(0, 5).map(Number);
    const [, , , , , state, run, gap] = fields;
    if (
      fields.slice(0, 5).some((v) => !/^\d+$/.test(v)) ||
      !tiers.every((options, n) => options.includes(Number(fields[n]))) ||
      total !== i + f + e + d
    )
      throw Error("Invalid tiers or total " + key);
    if (!gap || !["Partial", "Failed", "Blocked", "Unknown", "Verified"].includes(state))
      throw Error("Missing status or gap " + key);
    const detail = details.get(id);
    if (
      !detail ||
      !detail.includes(title) ||
      (i && !/\(\.\.\/(apps|packages)\/[^)]+\.tsx?\)/.test(detail.split("\n\n")[1]))
    )
      throw Error("Missing implementation " + key);
    if (d && !/\[Guide\]\([^)]+\.md#[^)]+\)/.test(detail))
      throw Error("Missing documentation " + key);
    if (
      f &&
      (!/^F1 · .*\.test\.tsx?\)/m.test(detail) || (f > 5 && runs.get("F1")?.status !== "passed"))
    )
      throw Error("Missing focused evidence " + key);
    const evidence = runs.get(run);
    if (
      e
        ? !evidence ||
          evidence.surface !== surface ||
          !detail
            .split("\n")
            .some((line) => line.startsWith(run + " · ") && line.includes("(../e2e/")) ||
          (e > 5 && evidence.status !== "passed")
        : run !== "—"
    )
      throw Error("Missing journey evidence " + key);
    if (
      (total === 100 &&
        (state !== "Verified" ||
          gap !== "Closed" ||
          !detail.includes("Acceptance passed · " + surface + " · [" + run + "]("))) ||
      (state === "Verified" && total !== 100)
    )
      throw Error("Missing full-score proof " + key);
    counts[2 + tiers[0].indexOf(i)]++;
    for (const [n, value] of [
      !e,
      !f,
      !e && !f,
      !d,
      state === "Unknown",
      state === "Failed",
      state === "Blocked",
      e >= 15,
    ].entries())
      counts[6 + n] += Number(value);
  }
  if (ids.size !== details.size) throw Error("Orphaned evidence heading");
  counts[0] = ids.size;
  counts[1] = rows.length;
  const summary = table(markdown, "Summary");
  if (summary.length !== 1 || counts.join() !== summary[0].join())
    throw Error("Summary mismatch. Expected " + counts.join(" | "));
  const scenarios = checkScenarios(markdown, ids);
  checkEntryPoints(markdown, ids);
  checkLinks(markdown);
  return { features: ids.size, rows: rows.length, scenarios };
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log("Feature index OK", checkIndex(index));
