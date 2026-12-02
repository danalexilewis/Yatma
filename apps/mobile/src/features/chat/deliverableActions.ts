import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

export type ClipboardWriter = (text: string) => Promise<void>;

export type ShareDeliverableIo = {
  readonly writeFile: (path: string, body: string) => Promise<void>;
  readonly shareFile: (path: string, mimeType: string) => Promise<void>;
  readonly cacheDirectory: () => string | null;
  readonly canShare: () => Promise<boolean>;
};

/** Copy the exact card text. Web uses the system clipboard when it is available. */
export async function copyDeliverableBody(
  body: string,
  write: ClipboardWriter = writeClipboard,
): Promise<void> {
  await write(body);
}

function mimeTypeForFilename(filename: string): string {
  return filename.toLowerCase().endsWith(".txt") ? "text/plain" : "text/markdown";
}

/** Write a temp text file and open the system share sheet. */
export async function shareDeliverableFile(
  input: { readonly filename: string; readonly body: string },
  io: ShareDeliverableIo = defaultShareIo,
): Promise<void> {
  const directory = io.cacheDirectory();
  if (!directory) throw new Error("Cache directory unavailable");
  const path = `${directory}${input.filename}`;
  await io.writeFile(path, input.body);
  if (!(await io.canShare())) {
    throw new Error("Sharing is not available on this device");
  }
  await io.shareFile(path, mimeTypeForFilename(input.filename));
}

async function writeClipboard(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const Clipboard = await import("expo-clipboard");
  await Clipboard.setStringAsync(text);
}

const defaultShareIo: ShareDeliverableIo = {
  writeFile: (path, body) => FileSystem.writeAsStringAsync(path, body),
  shareFile: (path, mimeType) =>
    Sharing.shareAsync(path, { mimeType, dialogTitle: "Share file" }),
  cacheDirectory: () => FileSystem.cacheDirectory,
  canShare: () => Sharing.isAvailableAsync(),
};
