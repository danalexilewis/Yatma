import { createContext, useContext } from "react";
import type { Mailbox } from "../../application/gmailCheck";

export type GmailConnection = {
  readonly mailbox: Mailbox | null;
  readonly busy: boolean;
  readonly error: string;
  readonly warning: string;
  readonly configured: boolean;
  readonly needsSignIn: boolean;
  readonly rules: number;
  readonly time: string;
  readonly run: (action: "connect" | "refresh" | "disconnect") => void;
};
export const GmailContext = createContext<GmailConnection | null>(null);
export function useGmail() {
  return useContext(GmailContext);
}
