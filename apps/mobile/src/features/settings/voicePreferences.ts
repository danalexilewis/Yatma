import { getSyncMeta, setSyncMeta } from "../../db/database";

const CONNECTED_TRANSCRIPTION = "preference.connectedTranscription";
const CONNECTED_FIELD_HELP = "preference.connectedFieldHelp";

/** Connected transcription is off until the person turns it on. */
export async function getConnectedTranscription(): Promise<boolean> {
  return (await getSyncMeta(CONNECTED_TRANSCRIPTION)) === "true";
}

/** Persist whether audio may be sent to the Worker when local speech is unavailable. */
export async function setConnectedTranscription(enabled: boolean): Promise<void> {
  await setSyncMeta(CONNECTED_TRANSCRIPTION, String(enabled));
}

/** Connected field help stays off. The read-only Worker call is not built yet. */
export async function getConnectedFieldHelp(): Promise<boolean> {
  return (await getSyncMeta(CONNECTED_FIELD_HELP)) === "true";
}

/** Persist the connected field-help choice. The settings row stays disabled. */
export async function setConnectedFieldHelp(enabled: boolean): Promise<void> {
  await setSyncMeta(CONNECTED_FIELD_HELP, String(enabled));
}
