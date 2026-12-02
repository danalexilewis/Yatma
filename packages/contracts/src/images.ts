import type { ContractDef } from "@eddy-works/never-rest/contract";
import * as Schema from "effect/Schema";
import * as Rpc from "effect/rpc/Rpc";
import * as RpcGroup from "effect/rpc/RpcGroup";

export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const ImageId = Schema.String.check(Schema.isPattern(/^[0-9a-f-]{36}$/));
export const ImageContentType = Schema.Literals(["image/jpeg", "image/png", "image/webp"]);
export const ImagePayload = Schema.Struct({
  contentType: ImageContentType,
  base64: Schema.String.check(Schema.isMaxLength(Math.ceil(IMAGE_MAX_BYTES / 3) * 4)),
});
export const ImageReceipt = Schema.Struct({ id: ImageId });
export const ImageSettings = Schema.Struct({ maxBytes: Schema.Number, private: Schema.Boolean });

/** Unary configuration; image byte uploads and downloads use authenticated host routes. */
export const imagesContract = {
  getImageSettings: {
    method: "GET",
    path: "/api/images/settings",
    output: Schema.toStandardSchemaV1(ImageSettings),
    errors: { unauthorized: 401, service_unavailable: 503 },
  },
} as const satisfies ContractDef;

/** Internal Worker-to-DO bridge; image bytes never enter core or the event journal. */
export const imageRpcGroup = RpcGroup.make(
  Rpc.make("image.upload", { payload: ImagePayload, success: ImageReceipt, error: Schema.String }),
  Rpc.make("image.read", {
    payload: { id: ImageId },
    success: Schema.NullOr(ImagePayload),
    error: Schema.String,
  }),
);
