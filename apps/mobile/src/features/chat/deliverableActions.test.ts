import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///tmp/",
  writeAsStringAsync: vi.fn(),
}));
vi.mock("expo-sharing", () => ({
  isAvailableAsync: async () => false,
  shareAsync: vi.fn(),
}));
vi.mock("expo-clipboard", () => ({
  setStringAsync: vi.fn(),
}));

import { copyDeliverableBody, shareDeliverableFile } from "./deliverableActions";

describe("deliverable actions", () => {
  it("copies the exact card text", async () => {
    const write = vi.fn(async () => {});
    await copyDeliverableBody("Hi Alex, can we meet tomorrow?", write);
    expect(write).toHaveBeenCalledExactlyOnceWith("Hi Alex, can we meet tomorrow?");
  });

  it("writes a markdown temp file and opens the share sheet", async () => {
    const writeFile = vi.fn(async () => {});
    const shareFile = vi.fn(async () => {});
    await shareDeliverableFile(
      { filename: "weekly-report.md", body: "# Weekly report\n" },
      {
        writeFile,
        shareFile,
        cacheDirectory: () => "file:///tmp/",
        canShare: async () => true,
      },
    );
    expect(writeFile).toHaveBeenCalledExactlyOnceWith(
      "file:///tmp/weekly-report.md",
      "# Weekly report\n",
    );
    expect(shareFile).toHaveBeenCalledExactlyOnceWith(
      "file:///tmp/weekly-report.md",
      "text/markdown",
    );
  });

  it("keeps copy available when sharing is missing", async () => {
    await expect(
      shareDeliverableFile(
        { filename: "note.txt", body: "Hello" },
        {
          writeFile: async () => {},
          shareFile: async () => {},
          cacheDirectory: () => "file:///tmp/",
          canShare: async () => false,
        },
      ),
    ).rejects.toThrow("Sharing is not available on this device");
  });
});
