import { serve } from "@eddy-works/never-rest/server";
import { IMAGE_MAX_BYTES, ImageId, imagesContract } from "@yatma/contracts/images";
import * as Schema from "effect/Schema";
import { ok } from "neverthrow";

import { decodeImage, encodeImage } from "../images.ts";

type ImageData = {
  readonly base64: string;
  readonly contentType: "image/jpeg" | "image/png" | "image/webp";
};
export type ImageHost = {
  readonly upload: (image: ImageData) => Promise<{ readonly id: string }>;
  readonly read: (id: string) => Promise<ImageData | null>;
};

/** Host byte routes authenticate before reading input and never redirect to a public bucket. */
export async function handleImages(
  request: Request,
  principal: { userId: string } | null,
  host: ImageHost,
): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!principal) return new Response("Unauthorized", { status: 401, headers });
  const path = new URL(request.url).pathname;
  if (path === "/api/images/settings") {
    const api = serve(imagesContract, {
      getImageSettings: () => ok({ maxBytes: IMAGE_MAX_BYTES, private: true }),
    });
    return api(request, undefined);
  }
  try {
    if (path === "/api/images" && request.method === "POST") {
      const contentType = request.headers.get("Content-Type") ?? "";
      if (
        contentType !== "image/png" &&
        contentType !== "image/jpeg" &&
        contentType !== "image/webp"
      ) {
        return new Response("Choose a JPEG, PNG, or WebP image.", { status: 415, headers });
      }
      if (Number(request.headers.get("Content-Length")) > IMAGE_MAX_BYTES) {
        return new Response("Image exceeds 2 MB.", { status: 413, headers });
      }
      const reader = request.body?.getReader();
      if (!reader) return new Response("Missing image", { status: 400, headers });
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          size += next.value.length;
          if (size > IMAGE_MAX_BYTES) {
            await reader.cancel();
            return new Response("Image exceeds 2 MB.", { status: 413, headers });
          }
          chunks.push(next.value);
        }
      } finally {
        reader.releaseLock();
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
      }
      const base64 = encodeImage(bytes);
      try {
        decodeImage(base64, contentType);
      } catch {
        return new Response("Invalid image", { status: 415, headers });
      }
      const receipt = await host.upload({ base64, contentType });
      return Response.json(receipt, { status: 201, headers });
    }
    const match = /^\/api\/images\/([^/]+)$/.exec(path);
    if (match && request.method === "GET") {
      const id = Schema.decodeUnknownOption(ImageId)(match[1]);
      if (id._tag === "None") return new Response("Not found", { status: 404, headers });
      const image = await host.read(id.value);
      if (!image) return new Response("Not found", { status: 404, headers });
      return new Response(new Uint8Array(decodeImage(image.base64, image.contentType)).buffer, {
        headers: { ...headers, "Content-Type": image.contentType },
      });
    }
    return new Response("Not found", { status: 404, headers });
  } catch {
    return Response.json(
      {
        code: "service_unavailable",
        message: "Image storage is unavailable. Reconnect and retry.",
      },
      { status: 503, headers },
    );
  }
}
