import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const files = vi.hoisted(() => ({ write: vi.fn(), share: vi.fn(), delete: vi.fn() }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "sample" }));
vi.mock("expo-file-system/legacy", () => ({
  makeDirectoryAsync: vi.fn(),
  cacheDirectory: "file:///tmp/",
  EncodingType: { UTF8: "utf8" },
  writeAsStringAsync: files.write,
  deleteAsync: files.delete,
}));
vi.mock("expo-sharing", () => ({
  isAvailableAsync: vi.fn(async () => true),
  shareAsync: files.share,
}));

import { copyDeliverableBody, shareDeliverableFile } from "./deliverableActions";

describe("deliverable actions on native", () => {
  beforeEach(() => vi.clearAllMocks());

  it("copies the exact card text", async () => {
    const write = vi.fn(async (_text: string) => {});
    await copyDeliverableBody("Hi Alex, can we meet tomorrow?", write);
    expect(write).toHaveBeenCalledExactlyOnceWith("Hi Alex, can we meet tomorrow?");
  });

  it("shares the complete markdown with a safe filename and cleans up", async () => {
    const body = `# Weekly report\n\n${"Shipped a feature. ".repeat(80)}Full report ending.`;
    files.write.mockResolvedValue(undefined);
    files.share.mockResolvedValue(undefined);
    files.delete.mockResolvedValue(undefined);
    await shareDeliverableFile({ filename: "../weekly:report.md", body });
    expect(files.write).toHaveBeenCalledExactlyOnceWith(
      "file:///tmp/yatma-share-sample/_weekly_report.md",
      body,
      { encoding: "utf8" },
    );
    expect(files.share).toHaveBeenCalledExactlyOnceWith(
      "file:///tmp/yatma-share-sample/_weekly_report.md",
      {
        mimeType: "text/markdown",
        dialogTitle: "Share file",
      },
    );
    expect(files.delete).toHaveBeenCalledExactlyOnceWith("file:///tmp/yatma-share-sample/", {
      idempotent: true,
    });
  });

  it("cleans up when native sharing fails", async () => {
    files.write.mockResolvedValue(undefined);
    files.share.mockRejectedValue(new Error("dismissed"));
    files.delete.mockResolvedValue(undefined);
    await expect(shareDeliverableFile({ filename: "note.txt", body: "Hello" })).rejects.toThrow(
      "dismissed",
    );
    expect(files.share).toHaveBeenCalledWith(
      expect.stringMatching(/note\.txt$/),
      expect.objectContaining({ mimeType: "text/plain" }),
    );
    expect(files.delete).toHaveBeenCalledWith("file:///tmp/yatma-share-sample/", {
      idempotent: true,
    });
  });

  it("isolates Unicode text and removes an incomplete file on write failure", async () => {
    files.write.mockRejectedValueOnce(new Error("full"));
    await expect(
      shareDeliverableFile({ filename: "kōrero.txt", body: "Kia ora 🌿" }),
    ).rejects.toThrow("full");
    expect(files.write).toHaveBeenCalledWith(expect.stringMatching(/kōrero\.txt$/), "Kia ora 🌿", {
      encoding: "utf8",
    });
    expect(files.share).not.toHaveBeenCalled();
    expect(files.delete).toHaveBeenCalledOnce();
  });

  it("reports unavailable sharing before creating a file", async () => {
    const sharing = await import("expo-sharing");
    vi.mocked(sharing.isAvailableAsync).mockResolvedValue(false);
    await expect(shareDeliverableFile({ filename: "note.txt", body: "Hello" })).rejects.toThrow(
      "Sharing is not available on this device",
    );
    expect(files.write).not.toHaveBeenCalled();
  });
});
