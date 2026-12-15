import { deliverTextFile } from "../../export/textFile";

export type ClipboardWriter = (text: string) => Promise<void>;

/** Copy the exact card text through the platform clipboard. */
export async function copyDeliverableBody(
  body: string,
  write: ClipboardWriter = writeClipboard,
): Promise<void> {
  await write(body);
}

/** Deliver a file card using the current platform's share or download flow. */
export async function shareDeliverableFile(input: {
  readonly filename: string;
  readonly body: string;
}): Promise<void> {
  await deliverTextFile({
    ...input,
    mimeType: input.filename.toLowerCase().endsWith(".txt") ? "text/plain" : "text/markdown",
    dialogTitle: "Share file",
  });
}

async function writeClipboard(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const Clipboard = await import("expo-clipboard");
  await Clipboard.setStringAsync(text);
}
