import { ContactId, generateEventId, ProjectId, type Contact, type Expectation } from "@yatma/core";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  expectationTimes,
  replaceExpectationAlerts,
  requestExpectationAlerts,
} from "./expectationReminders";

const native = vi.hoisted(() => ({
  pending: new Map<string, string>(),
  permission: vi.fn(async () => ({ granted: true })),
  request: vi.fn(async () => ({ granted: true })),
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
  });

  it("replaces, cancels and deduplicates only its own reminders without asking for permission", async () => {
    native.pending.set("yatma-work-allowance", "Other feature");
    const at = Date.now() + 600000;
    await replaceExpectationAlerts([at]);
    await replaceExpectationAlerts([at]);
    expect(native.schedule).toHaveBeenCalledTimes(1);
    await Promise.all([replaceExpectationAlerts([at + 300000]), replaceExpectationAlerts([])]);
    expect([...native.pending.keys()]).toEqual(["yatma-work-allowance"]);
    native.permission.mockResolvedValueOnce({ granted: false });
    await replaceExpectationAlerts([at]);
    expect(native.pending.size).toBe(1);
    expect(native.request).not.toHaveBeenCalled();
    expect(await requestExpectationAlerts()).toBe(true);
    expect(native.request).toHaveBeenCalledOnce();
  });
});
