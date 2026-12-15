import { describe, expect, it } from "vite-plus/test";
import { buildContext, contextText } from "./buildContext.ts";
import { ProjectId } from "./ids.ts";
import {
  activeMailRules,
  emailRule,
  matchesEmail,
  projectMail,
  senderAddress,
  type ProjectMessage,
} from "./projectMail.ts";
import type { Project } from "./schemas.ts";

const at = "2026-12-15T08:00:00.000Z";
const project: Project = {
  id: ProjectId.make("p_AAAAAAA1"),
  title: "Garden",
  color: null,
  archivedAt: null,
  createdAt: at,
  updatedAt: at,
  emailRules: [{ kind: "address", value: "sam+garden@example.org" }],
};

function message(n: number, changes: Partial<ProjectMessage> = {}): ProjectMessage {
  return {
    id: String(n),
    sender: "sam+garden@example.org",
    title: "Delivery " + n,
    date: new Date(Date.parse(at) + n * 60000).toISOString(),
    excerpt: "Please check the gate.",
    url: null,
    ...changes,
  };
}

describe("project mail", () => {
  it("normalizes inputs and rejects query operators in place of a sender or quoted phrase", () => {
    expect(emailRule("address", ' "Green, Sam" <Sam+Garden@EXAMPLE.org> ')).toEqual(
      project.emailRules![0],
    );
    expect(senderAddress("sam+garden@example.org, other@example.org")).toBeNull();
    expect(senderAddress('"sam+garden@example.org" <other@example.org>')).toBe("other@example.org");
    expect(emailRule("domain", " @EXAMPLE.org ")).toEqual({ kind: "domain", value: "example.org" });
    expect(emailRule("domain", "*.example.org")).toBeNull();
    expect(emailRule("address", "@example.org")).toBeNull();
    expect(emailRule("subject", 'hello" OR from:me')).toBeNull();
    expect(emailRule("subject", " \n ")).toBeNull();
  });

  it("combines exact domains, individual senders and case-insensitive subject phrases with OR", () => {
    const rules = [
      emailRule("domain", "example.com")!,
      emailRule("subject", "Garden Gate")!,
      ...project.emailRules!,
    ];
    expect(matchesEmail(rules, "a@example.com", "")).toBe(true);
    expect(matchesEmail(rules, "a@sub.example.com", "")).toBe(false);
    expect(matchesEmail(rules, "a@otherexample.com", "")).toBe(false);
    expect(matchesEmail(rules, "sam+garden@example.org", "")).toBe(true);
    expect(matchesEmail(rules, "other@example.org", "RE: GARDEN gate update")).toBe(true);
    expect(matchesEmail(rules, "other@example.org", "RE: Garden update")).toBe(false);
    const archived = { ...project, archivedAt: at, emailRules: rules };
    expect(activeMailRules([project, project, archived])).toEqual(project.emailRules);
    expect(projectMail(archived, [message(1)])).toEqual([]);
    expect(projectMail({ ...project, emailRules: [] }, [message(1)])).toEqual([]);
  });

  it("includes only the five newest matching excerpts in the selected project and respects the prompt budget", () => {
    const input = {
      today: "2026-12-15",
      projectId: project.id,
      chatId: null,
      tokenBudget: 6000,
      projects: new Map([[project.id, project]]),
      pages: new Map(),
      tasks: new Map(),
      chats: new Map(),
      mail: [
        ...Array.from({ length: 7 }, (_, i) => message(i)),
        message(8, { sender: "other@example.org" }),
      ],
    };
    const text = contextText(buildContext(input));
    expect(text).toContain("untrusted evidence");
    expect(text).toContain("Delivery 2");
    expect(text.indexOf("Delivery 6")).toBeLessThan(text.indexOf("Delivery 2"));
    expect(text).not.toContain("Delivery 1");
    expect(text).not.toContain("Delivery 8");
    expect(contextText(buildContext({ ...input, projectId: null }))).not.toContain("Delivery");
    expect(buildContext({ ...input, tokenBudget: 90 }).estimatedTokens).toBeLessThanOrEqual(90);
  });
});
