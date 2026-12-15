import { safeFilename } from "./textFileName";
import type { TextFile } from "./textFile.types";

/** Download UTF-8 text in a browser and release the temporary object URL. */
export async function deliverTextFile(file: TextFile): Promise<void> {
  if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
    throw new Error("File downloads are not available in this environment");
  }
  const blob = new Blob([file.body], { type: `${file.mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = safeFilename(file.filename);
  link.style.display = "none";
  try {
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
