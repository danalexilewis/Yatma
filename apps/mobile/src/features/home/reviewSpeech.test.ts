import { expect, it } from "vite-plus/test";

import { interpretReview } from "./reviewSpeech";

const planned = [{ id: "quote", title: "Supplier quote" }, { id: "payroll", title: "Payroll" }];
const suggestions = [{ id: "budget", title: "Budget check" }];

it("previews an approval, removal and reorder from a spoken pass", () => {
  expect(interpretReview("Leave the supplier quote for later, add the budget check, and put payroll first.", planned, suggestions)).toEqual([
    { kind: "remove", taskId: "quote" },
    { kind: "add", taskId: "budget" },
    { kind: "first", taskId: "payroll" },
  ]);
});

it("requires clarification for duplicate names or unsupported changes", () => {
  expect(() => interpretReview("Remove payroll", [...planned, { id: "other", title: "Payroll" }], suggestions)).toThrow("Several tasks");
  expect(() => interpretReview("Delete payroll", planned, suggestions)).toThrow("couldn't interpret");
});
