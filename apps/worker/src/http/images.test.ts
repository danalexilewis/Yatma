import { describe, expect, it, vi } from "vite-plus/test";
import { IMAGE_MAX_BYTES } from "@yatma/contracts/images";

import { handleImages } from "./images.ts";
import { decodeImage, encodeImage, imagePrefix } from "../images.ts";

const id = "48eecff0-b69b-48e4-95b1-94238b5132cb";
const principal = { userId: "account-one" };
const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
function host() {
  return {
    upload: vi.fn(async () => ({ id })),
    read: vi.fn(async () => ({ contentType: "image/png" as const, base64: encodeImage(png) })),
  };
}
function upload(bytes = png, type = "image/png") {
  return new Request("https://yatma.test/api/images", {
    method: "POST",
    headers: { "Content-Type": type },
    body: bytes,
  });
}

describe("private image host", () => {
  it("rejects unauthenticated uploads and reads before accessing storage", async () => {
    const storage = host();
    expect((await handleImages(upload(), null, storage)).status).toBe(401);
    expect(
      (await handleImages(new Request(`https://yatma.test/api/images/${id}`), null, storage))
        .status,
    ).toBe(401);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.read).not.toHaveBeenCalled();
  });

  it("validates bytes before uploading and never puts bytes in the receipt", async () => {
    const storage = host();
    const response = await handleImages(upload(), principal, storage);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id });
    expect(storage.upload).toHaveBeenCalledWith({
      contentType: "image/png",
      base64: encodeImage(png),
    });
    expect(
      (await handleImages(upload(new TextEncoder().encode("<svg/>")), principal, storage)).status,
    ).toBe(415);
    expect((await handleImages(upload(png, "image/svg+xml"), principal, storage)).status).toBe(415);
    expect(storage.upload).toHaveBeenCalledOnce();
  });

  it("bounds streamed bytes even without a Content-Length header", async () => {
    const storage = host();
    const response = await handleImages(
      upload(new Uint8Array(IMAGE_MAX_BYTES + 1)),
      principal,
      storage,
    );
    expect(response.status).toBe(413);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("serves private bytes without caching and handles missing objects", async () => {
    const storage = host();
    const request = new Request(`https://yatma.test/api/images/${id}`);
    const response = await handleImages(request, principal, storage);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
    expect(
      (await handleImages(request, principal, { ...storage, read: async () => null })).status,
    ).toBe(404);
    expect(
      (
        await handleImages(request, principal, {
          ...storage,
          read: async () => {
            throw new Error("private detail");
          },
        })
      ).status,
    ).toBe(503);
  });

  it("isolates account prefixes and rejects mismatched byte types", () => {
    expect(imagePrefix("a/b")).not.toBe(imagePrefix("a"));
    expect(imagePrefix("a/b")).toBe("accounts/a%2Fb/images/");
    expect(() => decodeImage(encodeImage(png), "image/jpeg")).toThrow("unsupported_image");
  });
});
