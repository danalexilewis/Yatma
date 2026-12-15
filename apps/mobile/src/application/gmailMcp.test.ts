import { maxProjectMessages } from "@yatma/core";
import { describe, expect, it } from "vite-plus/test";
import { fetchProjectMail } from "./gmailMcp";

const date = "2026-12-14T22:00:00.000Z";
const input = {
  token: "fake-token",
  email: "me@example.com",
  since: Date.parse(date),
  rules: [
    { kind: "address", value: "sam@example.org" },
    { kind: "domain", value: "garden.co.nz" },
    { kind: "subject", value: "order 401" },
  ] as const,
  known: new Set(["known"]),
};
const match = { id: "one", sender: "Sam <SAM@example.org>", subject: "Seeds", date };

function server(reply: (name: string, args: Record<string, string>) => object): typeof fetch {
  return async (url, options) => {
    expect(url).toBe("https://gmailmcp.googleapis.com/mcp/v1self");
    expect(options?.method).toBe("POST");
    expect(new Headers(options?.headers).get("Authorization")).toBe("Bearer fake-token");
    const { id, method, params } = JSON.parse(String(options?.body));
    expect(method).toBe("tools/call");
    const data = reply(params.name, params.arguments);
    const result =
      id % 2
        ? { structuredContent: data }
        : { content: [{ type: "text", text: JSON.stringify(data) }] };
    const json = JSON.stringify({ jsonrpc: "2.0", id, result });
    return new Response(id % 2 ? json : "event: message\ndata: " + json + "\n\n");
  };
}

describe("Gmail MCP", () => {
  it("follows empty pages and reads only qualifying incoming messages even in a long thread", async () => {
    const fetched: string[] = [];
    const headers = [
      match,
      { ...match, id: "known" },
      { ...match, id: "old", date: new Date(input.since - 1).toISOString() },
      { ...match, id: "wrong", sender: "newsletter@othergarden.co.nz" },
      { ...match, id: "domain", sender: "billing@garden.co.nz" },
      { ...match, id: "subject", sender: "billing@example.com", subject: "Re: ORDER 401" },
      ...["SENT", "DRAFT", "TRASH", "SPAM"].map((label) => ({
        ...match,
        id: label,
        labelIds: [label],
      })),
    ];
    const result = await fetchProjectMail(
      input,
      server((name, args) => {
        if (name === "search_threads") {
          expect(args.view).toBe("THREAD_VIEW_MINIMAL");
          expect(args.query).toBe(
            'after:2026/12/13 -in:sent (from:"sam@example.org" OR from:"@garden.co.nz" OR subject:"order 401")',
          );
          if (!args.pageToken) return { nextPageToken: "second", omittedContent: { count: 1 } };
          expect(args.pageToken).toBe("second");
          return {
            threads: [
              { id: "t", messageCount: headers.length, messages: [match] },
              { id: "dupe", messages: [match] },
            ],
          };
        }
        if (name === "get_thread") {
          expect(args).toEqual({ threadId: "t", messageFormat: "MINIMAL" });
          return { id: "t", messages: headers };
        }
        expect(name).toBe("get_message");
        expect(args.messageFormat).toBe("PLAIN_TEXT");
        fetched.push(args.messageId!);
        return {
          ...headers.find((m) => m.id === args.messageId),
          plaintextBody: "X".repeat(600),
          htmlBody: "private html",
          attachments: [{ filename: "private file" }],
        };
      }),
    );
    expect(fetched).toEqual(["one", "domain", "subject"]);
    expect(result.omitted).toBe(true);
    expect(result.messages).toHaveLength(3);
    expect(result.messages[0]).toEqual({
      id: "one",
      title: "Seeds",
      sender: "sam@example.org",
      date,
      excerpt: "X".repeat(500),
      url: "https://mail.google.com/mail/u/?authuser=me%40example.com#all/one",
    });
    expect(JSON.stringify(result)).not.toMatch(/private|fake-token/);
  });

  it("deduplicates across rule batches and rechecks sender and date after fetching", async () => {
    const rules = [
      ...input.rules,
      ...Array.from({ length: 8 }, (_, n) => ({ kind: "subject" as const, value: "term " + n })),
    ];
    const calls: string[] = [];
    const result = await fetchProjectMail(
      { ...input, rules },
      server((name) => {
        calls.push(name);
        return name === "search_threads"
          ? { threads: [{ id: "t", messages: [match] }] }
          : { ...match, sender: "other@example.com" };
      }),
    );
    expect(calls).toEqual(["search_threads", "search_threads", "get_message"]);
    expect(result.messages).toEqual([]);
  });
  it("limits body fetches to the newest 200 messages", async () => {
    const messages = Array.from({ length: maxProjectMessages + 1 }, (_, i) => ({
      ...match,
      id: String(i),
      date: new Date(input.since + i).toISOString(),
    }));
    const result = await fetchProjectMail(
      input,
      server((name, args) =>
        name === "search_threads"
          ? { threads: [{ id: "t", messages }] }
          : messages[Number(args.messageId)]!,
      ),
    );
    expect(result.messages).toHaveLength(maxProjectMessages);
    expect(result.omitted).toBe(true);
    expect(result.messages.some((m) => m.id === "0")).toBe(false);
  });
  it("handles an empty inbox and refuses unexpected, repeated or misdirected responses", async () => {
    expect(
      await fetchProjectMail(
        input,
        server(() => ({})),
      ),
    ).toEqual({ messages: [], omitted: false });
    await expect(
      fetchProjectMail(
        input,
        server(() => ({ nextPageToken: "loop" })),
      ),
    ).rejects.toThrow("Narrow");
    await expect(
      fetchProjectMail(
        input,
        server(() => ({ unsupported: "private" })),
      ),
    ).rejects.toThrow("Gmail could not finish");
    await expect(
      fetchProjectMail(
        input,
        server((name) =>
          name === "search_threads"
            ? { threads: [{ id: "t", messages: [match] }] }
            : { ...match, id: "other" },
        ),
      ),
    ).rejects.toThrow("Gmail could not finish");
    await expect(
      fetchProjectMail(input, async () =>
        Response.json({ id: 1, result: { isError: true, content: [{ text: "private" }] } }),
      ),
    ).rejects.toThrow("Gmail could not finish");
    await expect(
      fetchProjectMail(input, async () => new Response(null, { status: 401 })),
    ).rejects.toThrow("Sign in");
    await expect(
      fetchProjectMail(
        { ...input, signal: AbortSignal.abort() },
        server(() => {
          throw Error("should not fetch");
        }),
      ),
    ).rejects.toThrow("Gmail could not finish");
  });
});
