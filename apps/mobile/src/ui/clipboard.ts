export async function writeClipboard(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const Clipboard = await import("expo-clipboard");
  await Clipboard.setStringAsync(text);
}
