import { randomUUID } from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { safeFilename } from "./textFileName";
import type { TextFile } from "./textFile.types";

/** Write to cache, share the file, and remove the temporary copy afterward. */
export async function deliverTextFile(file: TextFile): Promise<void> {
  const directory = FileSystem.cacheDirectory;
  if (!directory) throw new Error("Cache directory unavailable");
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Sharing is not available on this device");
  const folder = `${directory}yatma-share-${randomUUID()}/`;
  await FileSystem.makeDirectoryAsync(folder);
  try {
    const path = folder + safeFilename(file.filename);
    await FileSystem.writeAsStringAsync(path, file.body, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    await Sharing.shareAsync(path, { mimeType: file.mimeType, dialogTitle: file.dialogTitle });
  } finally {
    await FileSystem.deleteAsync(folder, { idempotent: true });
  }
}
