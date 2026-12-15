import { activeMailRules } from "@yatma/core";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { gmailConfigured, needsGmailSignIn } from "../../application/gmailAuth";
import { scheduleGmail } from "../../application/gmailBackground";
import {
  checkGmail,
  connectGmail,
  disconnectGmail,
  morningDue,
  readMailbox,
  type Mailbox,
} from "../../application/gmailCheck";
import { useMorningReviewPreference } from "../../application/morningReviewPreference";
import { workspacePreference } from "../../db/database";
import { subscribeDatabaseChanges } from "../../db/webCoordination";
import { useAppStore } from "../../state/atoms";
import { GmailContext } from "./context";

/** Lives inside the account-keyed player. Only explicit sign-in may open a Google prompt. */
export function GmailProvider({ children }: { children: ReactNode }) {
  const { state } = useAppStore();
  const { accountId, ready } = state;
  const { value } = useMorningReviewPreference();
  const time = value?.time ?? "08:00";
  const [mailbox, setMailbox] = useState<Mailbox | null>(null);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [wake, setWake] = useState(0);
  const request = useRef<AbortController | null>(null);
  const version = useRef(0);
  const retry = useRef({ signature: "", at: 0 });
  const rules = activeMailRules(state.folded.projects.values(), state.folded.contacts.values());
  const signature = JSON.stringify(rules);
  useEffect(() => {
    if (!ready) return;
    async function load() {
      if (request.current) return;
      const current = ++version.current;
      try {
        const box = readMailbox(await workspacePreference(accountId, "gmail.projectMail"));
        if (version.current !== current) return;
        setMailbox(box);
        if (!box) setError("");
        setLoaded(true);
      } catch {
        if (version.current === current)
          setError("Could not read the Gmail connection. Reopen the workspace.");
      }
    }
    void load();
    const unsubscribe = subscribeDatabaseChanges(() => void load());
    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active") {
        void load();
        setWake((n) => n + 1);
      }
    });
    const timer = setInterval(() => setWake((n) => n + 1), 60000);
    return () => {
      version.current++;
      request.current?.abort();
      request.current = null;
      listener.remove();
      unsubscribe();
      clearInterval(timer);
    };
  }, [accountId, ready]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    setWarning("");
    void scheduleGmail(mailbox && rules.length ? { accountId, id: mailbox.id } : null).catch(() => {
      if (active && mailbox)
        setWarning("Background checks are unavailable. Open Yatma in the morning to check mail.");
    });
    return () => {
      active = false;
    };
  }, [accountId, loaded, mailbox?.id, !!rules.length]);

  async function run(action: "connect" | "disconnect" | "refresh" | "auto") {
    if (!loaded || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    version.current++;
    retry.current = { signature, at: 0 };
    setBusy(true);
    setError("");
    try {
      let box = mailbox;
      if (action === "connect") {
        box = await connectGmail(accountId, box, controller.signal);
        if (!controller.signal.aborted) setMailbox(box);
      }
      if (!box || controller.signal.aborted) return;
      const target = { accountId, id: box.id };
      if (action === "disconnect") {
        await disconnectGmail(target);
        if (!controller.signal.aborted) setMailbox(null);
      } else if (rules.length || box.rules.length) {
        const next = await checkGmail(target, {
          manual: action !== "auto",
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setMailbox(next);
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        const message = cause instanceof Error ? cause.message : "";
        retry.current = { signature, at: Date.now() + 15 * 60_000 };
        setError(
          /^(Sign in to Gmail|Gmail |Google account|Reconnect the same|Allow read access|Email rules|Narrow your)/.test(
            message,
          )
            ? message
            : "Gmail check failed. Check your connection or sign in again.",
        );
        const box = await workspacePreference(accountId, "gmail.projectMail")
          .then(readMailbox)
          .catch(() => undefined);
        if (!controller.signal.aborted && box !== undefined) setMailbox(box);
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    if (!loaded || !mailbox || busy || !value || AppState.currentState === "background") return;
    if (retry.current.signature === signature && Date.now() < retry.current.at) return;
    if (
      JSON.stringify(mailbox.rules) !== signature ||
      (rules.length && morningDue(time, mailbox.checkedAt, new Date()))
    )
      void run("auto");
  }, [loaded, mailbox?.id, signature, time, !!value, wake, busy]);

  return (
    <GmailContext.Provider
      value={{
        mailbox,
        busy: busy || !loaded,
        error,
        warning,
        configured: gmailConfigured,
        needsSignIn: !mailbox || needsGmailSignIn(mailbox.id),
        rules: rules.length,
        time,
        run,
      }}
    >
      {children}
    </GmailContext.Provider>
  );
}
