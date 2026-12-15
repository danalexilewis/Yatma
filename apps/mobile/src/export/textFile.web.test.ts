// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { deliverTextFile } from "./textFile.web";

describe("web text file adapter", () => {
  afterEach(() => vi.restoreAllMocks());

  it("downloads complete UTF-8 content with a safe filename and releases its URL", async () => {
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const clicked: HTMLAnchorElement[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
    const body = `${"line\n".repeat(200)}last full line`;
    await deliverTextFile({
      filename: "../unsafe:name.jsonl",
      body,
      mimeType: "application/x-ndjson",
      dialogTitle: "Export",
    });
    expect(create).toHaveBeenCalledOnce();
    const blob = create.mock.calls[0]?.[0] as Blob;
    expect(await blob.text()).toBe(body);
    expect(blob.type).toBe("application/x-ndjson;charset=utf-8");
    expect(clicked[0]?.download).toBe("_unsafe_name.jsonl");
    expect(click).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledExactlyOnceWith("blob:test");
  });
});
