import { describe, expect, it } from "vite-plus/test";

import {
  coverInitials,
  firstEmail,
  firstHttpsUrl,
  parseOpenGraphImage,
  resolveTaskCover,
  siteCoverUrl,
} from "./taskCover.ts";

describe("task covers", () => {
  it("extracts a https URL and email from title or notes", () => {
    expect(firstHttpsUrl("See https://example.com/path?x=1.", "")).toBe(
      "https://example.com/path?x=1",
    );
    expect(firstEmail("Ask Alex <alex@example.com>")).toBe("alex@example.com");
    expect(coverInitials("Buy Sofia a present")).toBe("BS");
  });

  it("prefers an uploaded image, then a link, then email, then the project", () => {
    const task = {
      id: "t_AAAAAAA1",
      title: "Email dan@example.com about https://news.ycombinator.com",
      notes: "",
      imageUrl: null as string | null,
    };
    expect(resolveTaskCover({ task }).kind).toBe("openGraph");
    expect(resolveTaskCover({ task: { ...task, title: "Email dan@example.com" } })).toEqual({
      kind: "gravatar",
      email: "dan@example.com",
    });
    expect(
      resolveTaskCover({
        task: { ...task, title: "No link", imageUrl: "https://cdn.example/a.png" },
      }).kind,
    ).toBe("upload");
    expect(
      resolveTaskCover({
        task: { id: "t_AAAAAAA1", title: "Plain" },
        project: { imageUrl: "https://cdn.example/p.png" },
      }),
    ).toEqual({ kind: "project", uri: "https://cdn.example/p.png" });
    expect(resolveTaskCover({ task: { id: "t_AAAAAAA1", title: "Plain" } }).kind).toBe(
      "placeholder",
    );
  });

  it("reads og:image from either attribute order", () => {
    expect(
      parseOpenGraphImage(`<meta property="og:image" content="https://cdn.example/og.jpg">`),
    ).toBe("https://cdn.example/og.jpg");
    expect(
      parseOpenGraphImage(`<meta content="https://cdn.example/og.jpg" property="og:image">`),
    ).toBe("https://cdn.example/og.jpg");
    expect(
      parseOpenGraphImage(
        '<meta property="og:image" content="/cover.png?a=1&amp;b=2">',
        "https://example.com/article",
      ),
    ).toBe("https://example.com/cover.png?a=1&b=2");
    expect(
      parseOpenGraphImage('<meta property="og:image" content="http://example.com/cover.png">'),
    ).toBeNull();
    expect(siteCoverUrl("https://news.ycombinator.com/item?id=1")).toContain(
      "news.ycombinator.com",
    );
  });
});
