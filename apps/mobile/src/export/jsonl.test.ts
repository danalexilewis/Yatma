import { describe, expect, it, vi } from "vite-plus/test";

const harness = vi.hoisted(() => ({ body: '{"id":1}\n{"id":2}\n', deliver: vi.fn() }));
vi.mock("../db/database", () => ({ exportEventsJsonl: async () => harness.body }));
vi.mock("./textFile", () => ({ deliverTextFile: harness.deliver }));

import { shareEventsJsonl } from "./jsonl";

describe("JSONL export", () => {
  it("routes the complete JSONL event body through the platform adapter", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(123);
    harness.deliver.mockResolvedValue(undefined);
    try {
      await shareEventsJsonl();
    } finally {
      now.mockRestore();
    }
    expect(harness.deliver).toHaveBeenCalledExactlyOnceWith({
      filename: "yatma-events-123.jsonl",
      body: harness.body,
      mimeType: "application/x-ndjson",
      dialogTitle: "Export Yatma events",
    });
  });
});
