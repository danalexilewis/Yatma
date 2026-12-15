import { exportEventsJsonl } from "../db/database";
import { deliverTextFile } from "./textFile";

/** Export the complete local journal as UTF-8 JSON Lines. */
export async function shareEventsJsonl(): Promise<void> {
  const body = await exportEventsJsonl();
  await deliverTextFile({
    filename: `yatma-events-${Date.now()}.jsonl`,
    body,
    mimeType: "application/x-ndjson",
    dialogTitle: "Export Yatma events",
  });
}
