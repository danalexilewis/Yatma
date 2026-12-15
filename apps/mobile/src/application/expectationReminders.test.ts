import { ContactId, generateEventId, ProjectId, type Contact, type Expectation } from "@yatma/core";
import { describe, expect, it, vi } from "vite-plus/test";
import { expectationTimes } from "./expectationReminders";
import { calendarReminders, replaceCalendarReminders } from "./calendarReminders";
import { requestAlerts } from "./notificationAccess";

const native = vi.hoisted(() => ({
  pending: new Map<string, string>(),
  permission: vi.fn(async () => ({ granted: true, canAskAgain: true })),
  request: vi.fn(async () => ({ granted: true, canAskAgain: true })),
  schedule: vi.fn(async (input: { identifier: string; content: { body: string } }) => {
    native.pending.set(input.identifier, input.content.body);
  }),
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("expo-notifications", () => ({
  SchedulableTriggerInputTypes: { DATE: "date" },
  getPermissionsAsync: native.permission,
  requestPermissionsAsync: native.request,
  scheduleNotificationAsync: native.schedule,
  getAllScheduledNotificationsAsync: async () =>
    Array.from(native.pending.keys(), (identifier) => ({ identifier })),
  cancelScheduledNotificationAsync: async (identifier: string) => native.pending.delete(identifier),
}));

describe("expectation reminders", () => {
  it("uses local due dates, groups simultaneous alerts and skips past, undated, archived and received entries", () => {
    const id = ContactId.make("ct_00000001");
    const projectId = ProjectId.make("p_00000001");
    const at = "2026-12-14T00:00:00.000Z";
    function entry(overrides: Partial<Expectation>): Expectation {
      return {
        kind: "expectation",
        id: generateEventId(),
        text: "Quote",
        projectId: null,
        dueDate: "2026-12-16",
        createdAt: at,
        fulfilledAt: null,
        ...overrides,
      };
    }
    const person: Contact = {
      id,
      name: "Sam",
      emails: [],
      projectIds: [projectId],
      entries: [
        entry({}),
        entry({}),
        entry({ reminderTime: "14:30" }),
        entry({ dueDate: null }),
        entry({ dueDate: "2026-12-15" }),
        entry({ reminderTime: "15:00", fulfilledAt: at }),
        entry({ reminderTime: "16:00", projectId }),
      ],
    };
    const times = expectationTimes(
      {
        contacts: new Map([[id, person]]),
        projects: new Map([
          [
            projectId,
            {
              id: projectId,
              title: "Old",
              archivedAt: at,
              createdAt: at,
              updatedAt: at,
              color: null,
            },
          ],
        ]),
      },
      "09:15",
      +new Date(2026, 11, 15, 12),
    );
    expect(times).toEqual([+new Date(2026, 11, 16, 9, 15), +new Date(2026, 11, 16, 14, 30)]);
    const config = {
      expectationAlerts: true,
      reviewAlerts: true,
      time: "09:15",
      completedDates: ["2026-12-15"],
    };
    const folded = { contacts: new Map([[id, person]]), projects: new Map() };
    const now = +new Date(2026, 11, 15, 8);
    const pending = calendarReminders(folded, config, now);
    // An early review suppresses only today's planning reminder. Tomorrow's
    // un-timed contact reminder coincides with review, the afternoon one stays separate.
    expect(pending.slice(0, 3)).toEqual([
      { kind: "expectation", at: +new Date(2026, 11, 15, 9, 15) },
      { kind: "digest", at: +new Date(2026, 11, 16, 9, 15) },
      { kind: "expectation", at: +new Date(2026, 11, 16, 14, 30) },
    ]);
    expect(pending.filter((r) => r.kind === "review")).toHaveLength(12);
    expect(
      calendarReminders(folded, { ...config, reviewAlerts: false, expectationAlerts: false }, now),
    ).toEqual([]);
  });

  it("replaces, cancels and deduplicates only its own reminders without asking for permission", async () => {
    native.pending.set("yatma-work-allowance", "Other feature");
    const at = Date.now() + 600000;
    await replaceCalendarReminders([{ at, kind: "expectation" }]);
    await replaceCalendarReminders([{ at, kind: "expectation" }]);
    expect(native.schedule).toHaveBeenCalledTimes(1);
    await Promise.all([
      replaceCalendarReminders([{ at: at + 300000, kind: "review" }]),
      replaceCalendarReminders([]),
    ]);
    expect([...native.pending.keys()]).toEqual(["yatma-work-allowance"]);
    native.permission.mockResolvedValueOnce({ granted: false, canAskAgain: true });
    await replaceCalendarReminders([{ at, kind: "expectation" }]);
    expect(native.pending.size).toBe(1);
    expect(native.request).not.toHaveBeenCalled();
    native.permission.mockResolvedValueOnce({ granted: false, canAskAgain: true });
    expect(await requestAlerts("expectationAlerts")).toBe(true);
    expect(native.request).toHaveBeenCalledOnce();
  });
});
