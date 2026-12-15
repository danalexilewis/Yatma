/** Keep generated names within a single file and preserve the chosen extension. */
export function safeFilename(filename: string): string {
  const safe = filename
    .normalize("NFKC")
    .trim()
    .replace(/[\\/:*?"<>|\0-\x1f\x7f]/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return safe || "download.txt";
}
