import assert from "node:assert/strict";
import { checkIndex, index } from "./check-feature-index.mjs";

function reject(original, replacement, reason) {
  const changed = index.replace(original, replacement);
  assert.notEqual(changed, index);
  assert.throws(() => checkIndex(changed), reason);
}
const row = index.match(/^\| \[[A-Z]+-\d{3}\].*?\| Web \|.*?\| B1 \|.*$/m)[0];
const cells = row.split("|");
reject(/^\| \d+ \| \d+ \|/m, "| 23 | 24 |", /Summary mismatch/);
reject("chat-prioritisation.spec.md#CP-01", "CP-01", /ambiguous scenario/);
reject(row, row + "\n" + row, /Duplicate surface/);
reject(
  row,
  [...cells.slice(0, 4), 50, 15, 25, 10, 100, "Verified", "B1", "Closed", ""].join("|"),
  /full-score proof/,
);
reject(row, row.replace(/\| \d+ \| Partial/, "| 1 | Partial"), /tiers or total/);
reject(row, row.replace(" B1 ", " M0 "), /journey evidence/);
reject("product.md#tasks-inside-chat", "product.md#missing-section", /Missing heading/);
reject("F1 · [", "Absent · [", /focused evidence/);
reject(
  "CHAT-003 |\n| `chat-deliverables",
  "ABSENT-001 |\n| `chat-deliverables",
  /Unmapped scenario/,
);
reject(/^\| \[focus\.tsx\].*$/m, "", /Unmapped entry point/);
reject("| B1 | Web | passed |", "| B1 | Web | blocked |", /journey evidence/);
reject(
  "recovers every edit and distinct reason from only the current thread",
  "nonexistent assertion",
  /Missing test/,
);
console.log("Feature index negative cases passed");
