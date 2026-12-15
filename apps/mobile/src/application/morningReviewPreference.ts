import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { workspacePreference } from "../db/database";
import { subscribeDatabaseChanges } from "../db/webCoordination";
import { useAppStore } from "../state/atoms";

const key = "preference.morningReview";
const listeners = new Set<() => void>();
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const datePattern = /^\d{4}-\d\d-\d\d$/;

type Schedule = { readonly enabled: boolean; readonly time: string };
type Preference = Schedule & { readonly completedDates: readonly string[] };
const defaults: Preference = { enabled: true, time: "08:00", completedDates: [] };

function readPreference(raw: string | null): Preference {
  if (raw === null) return defaults;
  const value: Partial<Preference> = JSON.parse(raw);
  if (typeof value?.enabled !== "boolean" || typeof value.time !== "string" ||
      !timePattern.test(value.time) || !Array.isArray(value.completedDates) ||
      !value.completedDates.every((date) => typeof date === "string" && datePattern.test(date)))
    throw Error("Invalid morning review preference");
  return { enabled: value.enabled, time: value.time, completedDates: value.completedDates };
}

/** Read and save device-local review settings through the selected workspace transaction. */
export function useMorningReviewPreference() {
  const { state } = useAppStore();
  const { accountId, ready } = state;
  const [snapshot, setSnapshot] = useState<{
    accountId: string | null;
    value: Preference | null;
    error: string | null;
  }>();
  const [refresh, setRefresh] = useState(0);
  const lifetime = useRef(0);
  useEffect(() => {
    if (!ready) {
      setSnapshot(undefined);
      return;
    }
    const id = ++lifetime.current;
    let request = 0;
    function load() {
      const current = ++request;
      void workspacePreference(accountId, key)
        .then(readPreference)
        .then((value) => {
          if (lifetime.current === id && request === current)
            setSnapshot({ accountId, value, error: null });
        })
        .catch(() => {
          if (lifetime.current === id && request === current)
            setSnapshot({ accountId, value: null, error: "Could not load Morning review settings." });
        });
    }
    function onVisible() {
      if (document.visibilityState === "visible") load();
    }
    load();
    const unsubscribe = subscribeDatabaseChanges(load);
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") load();
    });
    listeners.add(load);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
    return () => {
      lifetime.current++;
      unsubscribe();
      subscription.remove();
      listeners.delete(load);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
    };
  }, [accountId, ready, refresh]);

  async function mutate(apply: (current: Preference) => Preference) {
    const id = lifetime.current;
    const raw = await workspacePreference(accountId, key, (current) =>
      JSON.stringify(apply(readPreference(current))),
    );
    if (lifetime.current === id)
      setSnapshot({ accountId, value: readPreference(raw), error: null });
    for (const listener of listeners) listener();
  }

  async function save(schedule: Schedule) {
    if (!timePattern.test(schedule.time)) throw Error("Enter a time in 24-hour HH:MM format.");
    await mutate((current) => ({ ...current, ...schedule }));
  }

  async function markComplete(date: string) {
    await mutate((current) => ({
      ...current,
      completedDates: [...new Set([date, ...current.completedDates])].slice(0, 32),
    }));
  }

  const active = ready && snapshot?.accountId === accountId ? snapshot : undefined;
  return {
    value: active?.value ?? null,
    error: active?.error ?? null,
    retry: () => setRefresh((counter) => counter + 1),
    save,
    markComplete,
  };
}
