/** Platform adapter payload for sharing or downloading UTF-8 text files. */
export type TextFile = {
  readonly filename: string;
  readonly body: string;
  readonly mimeType: string;
  readonly dialogTitle: string;
};
