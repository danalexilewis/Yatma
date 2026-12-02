import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { createSyncClient } from "./client";

const id = "48eecff0-b69b-48e4-95b1-94238b5132cb";
function client() {
  return createSyncClient({
    url: "wss://yatma.test/rpc",
    getToken: async () => "private-token",
    onStatus: () => {},
  });
}
afterEach(() => vi.unstubAllGlobals());

describe("private image client", () => {
  it("uploads authenticated bytes and stores only a stable URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ id }));
    vi.stubGlobal("fetch", fetchMock);
    const uri = await client().uploadImage(new Uint8Array([1, 2, 3]), "image/png");
    expect(uri).toBe(`https://yatma.test/api/images/${id}`);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://yatma.test/api/images");
    expect(init.redirect).toBe("error");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer private-token");
    expect(new Uint8Array(init.body)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("reads private images as in-memory data and never forwards credentials to other servers", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(
        async () =>
          new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "image/png" } }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const connection = client();
    await expect(connection.readImage(`https://other.test/api/images/${id}`)).rejects.toThrow(
      "different Yatma server",
    );
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(connection.readImage(`https://yatma.test/api/images/${id}`)).resolves.toBe(
      "data:image/png;base64,AQID",
    );
  });

  it("fences an in-flight upload when its connection is stopped", async () => {
    let resolve!: (response: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((done) => {
            resolve = done;
          }),
      ),
    );
    const connection = client();
    const pending = connection.uploadImage(new Uint8Array([1]), "image/png");
    await vi.waitFor(() => expect(resolve).toBeDefined());
    connection.disconnect();
    resolve(Response.json({ id }));
    await expect(pending).rejects.toThrow("session change");
  });
});
