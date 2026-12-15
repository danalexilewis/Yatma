import type { IncomingMessage, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const require = createRequire(import.meta.url);
const { withOpenRouterProxy, PROXY_PATH } = require("../../development/openrouterProxy.js") as {
  PROXY_PATH: string;
  withOpenRouterProxy: (
    next: () => void,
  ) => (request: IncomingMessage, response: ServerResponse) => void;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function send(body: unknown) {
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    url: PROXY_PATH,
    method: "POST",
    socket: { encrypted: true, remoteAddress: "127.0.0.1" },
    headers: { host: "localhost:8081", origin: "https://localhost:8081" },
  });
  return new Promise<number>((resolve) => {
    let status = 0;
    const res = {
      writeHead: (code: number) => {
        status = code;
      },
      end: () => resolve(status),
    };
    withOpenRouterProxy(vi.fn())(
      req as unknown as IncomingMessage,
      res as unknown as ServerResponse,
    );
  });
}

describe("Metro OpenRouter policy", () => {
  it("protects the environment key even if a client bypasses the picker", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "fake-dev-key");
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(null));
    vi.stubGlobal("fetch", fetch);
    const model = "upstage/solar-mini-4-5";
    expect(await send({ model: "google/gemini-4-neon" })).toBe(400);
    expect(await send({ models: ["openrouter/auto"] })).toBe(400);
    expect(await send({ model, tools: [{ type: "web_search" }] })).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
    const messages = [{ role: "user", content: "Hello" }];
    const tools = [{ type: "function", function: { name: "list_tasks" } }];
    expect(
      await send({
        model,
        messages,
        tools,
        models: ["openrouter/auto"],
        plugins: [{ id: "web" }],
        provider: {},
      }),
    ).toBe(200);
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toEqual({
      model,
      messages,
      tools,
      stream: false,
      provider: { max_price: { prompt: 0.01, completion: 0.04 } },
    });
  });
});
