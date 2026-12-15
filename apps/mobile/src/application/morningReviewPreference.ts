import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { workspacePreference } from "../db/database";
import { subscribeDatabaseChanges } from "../db/webCoordination";
import { useAppStore } from "../state/atoms";

const key = "preference.morningReview";
const listeners = new Set<() => void>();
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const datePattern = /^\d{4}-\d\d-\d\d$/;

export type FutureSide = "left" | "right";
export type MorningSchedule = {
  readonly enabled: boolean;
  readonly time: string;
  readonly futureSide: FutureSide;
};
export type AlertKey = "reviewAlerts" | "expectationAlerts" | "timeAlerts";
export type Preference = MorningSchedule &
  Readonly<Record<AlertKey, boolean>> & {
    readonly completedDates: readonly string[];
    readonly budget?: { readonly date: string; readonly minutes: number };
  };
const defaults: Preference = {
  enabled: true,
  time: "08:00",
  futureSide: "right",
  reviewAlerts: false,
  expectationAlerts: false,
  timeAlerts: false,
  completedDates: [],
};

function readPreference(raw: string | null): Preference {
  if (raw === null) return defaults;
  const value: Partial<Preference> = JSON.parse(raw);
  if (
    typeof value?.enabled !== "boolean" ||
    typeof value.time !== "string" ||
    !timePattern.test(value.time) ||
    !Array.isArray(value.completedDates) ||
    !value.completedDates.every((date) => typeof date === "string" && datePattern.test(date))
  )
    throw Error("Invalid morning review preference");
  const budget = value.budget;
  if (
    budget &&
    (!datePattern.test(budget.date) ||
      !Number.isFinite(budget.minutes) ||
      budget.minutes <= 0 ||
      budget.minutes > 1440)
  )
    throw Error("Invalid task budget");
  return {
    enabled: value.enabled,
    time: value.time,
    completedDates: value.completedDates,
    reviewAlerts: value.reviewAlerts === true,
    expectationAlerts: value.expectationAlerts === true,
    timeAlerts: value.timeAlerts === true,
    futureSide: value.futureSide === "left" ? "left" : "right",
    ...(budget ? { budget } : {}),
  };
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
            setSnapshot({
              accountId,
              value: null,
              error: "Could not load Morning review settings.",
            });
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
      if (typeof document !== "undefined")
        document.removeEventListener("visibilitychange", onVisible);
    };
  }, [accountId, ready, refresh]);

  async function mutate(apply: (current: Preference) => Preference) {
    const id = lifetime.current;
    const raw = await workspacePreference(accountId, key, (current) => {
      const next = apply(readPreference(current));
      return JSON.stringify({
        ...next,
        reviewAlerts: next.reviewAlerts || undefined,
        expectationAlerts: next.expectationAlerts || undefined,
        timeAlerts: next.timeAlerts || undefined,
      });
    });
    if (lifetime.current === id)
      setSnapshot({ accountId, value: readPreference(raw), error: null });
    for (const listener of listeners) listener();
  }

  async function save(schedule: MorningSchedule) {
    if (!timePattern.test(schedule.time)) throw Error("Enter a time in 24-hour HH:MM format.");
    await mutate((current) => ({
      ...current,
      enabled: schedule.enabled,
      time: schedule.time,
      futureSide: schedule.futureSide,
    }));
  }

  async function saveBudget(date: string, minutes: number) {
    if (!(minutes > 0 && minutes <= 1440)) throw Error("Enter up to 1440 available minutes.");
    await mutate((current) => ({ ...current, budget: { date, minutes } }));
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
    setAlert: (name: AlertKey, enabled: boolean) =>
      mutate((current) => ({ ...current, [name]: enabled })),
    saveBudget,
    markComplete,
  };
}
