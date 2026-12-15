import { useRouter } from "expo-router";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";

import { calendarReminders, replaceCalendarReminders } from "../../application/calendarReminders";
import { useMorningReviewPreference } from "../../application/morningReviewPreference";
import { listenForReminders } from "../../application/notificationAccess";
import { useAppStore } from "../../state/atoms";

type Notifications = {
  preference: ReturnType<typeof useMorningReviewPreference>;
  blocked: boolean;
  failed: boolean;
  refresh: () => void;
};
const Context = createContext<Notifications | null>(null);

export function useNotifications() {
  return useContext(Context);
}

/** Mounted only for a hydrated native workspace. Foregrounding rechecks permissions and local dates. */
export function NotificationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { state } = useAppStore();
  const preference = useMorningReviewPreference();
  const { value, error } = preference;
  const [resume, setResume] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const [scheduleFailed, setScheduleFailed] = useState(false);
  const [listenerFailed, setListenerFailed] = useState(false);
  const [listenerRetry, setListenerRetry] = useState(0);
  function refresh() {
    if (listenerFailed) setListenerRetry((n) => n + 1);
    setResume((n) => n + 1);
  }

  useEffect(() => {
    let current = true;
    let stop: (() => void) | undefined;
    void import("expo-notifications")
      .then((notifications) => {
        if (!current) return;
        stop = listenForReminders(notifications, (route) => router.navigate(route));
        setListenerFailed(false);
      })
      .catch(() => {
        if (current) setListenerFailed(true);
      });
    return () => {
      current = false;
      stop?.();
    };
  }, [router, listenerRetry]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") setResume((n) => n + 1);
    });
    return () => {
      subscription.remove();
      void replaceCalendarReminders([]).catch(() => {});
    };
  }, [state.accountId]);

  const reminders = value ? calendarReminders(state.folded, value, Date.now()) : [];
  const schedule = JSON.stringify(reminders);
  const enabled = value?.reviewAlerts || value?.expectationAlerts || value?.timeAlerts;
  useEffect(() => {
    if (!value && !error) return;
    let current = true;
    async function reconcile() {
      const permission = await replaceCalendarReminders(reminders);
      if (!current || !permission) return;
      setBlocked(!permission.granted && (permission.status === "denied" || !!enabled));
      setScheduleFailed(false);
    }
    void reconcile().catch(() => {
      if (current) setScheduleFailed(true);
    });
    return () => {
      current = false;
    };
  }, [schedule, enabled, error, resume, state.accountId]);

  return (
    <Context.Provider
      value={{ preference, blocked, failed: listenerFailed || scheduleFailed, refresh }}
    >
      {children}
    </Context.Provider>
  );
}
