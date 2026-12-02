import { describe, expect, it } from "vite-plus/test";
import * as Effect from "effect/Effect";

import { verifyClerkRequest } from "./auth.ts";

const unsignedDev = {
  stage: "dev",
  clerkSecretKey: null,
  clerkPublishableKey: null,
  clerkJwtAudience: null,
} as const;

function bearer(token: string) {
  return new Request("https://yatma.test/rpc", {
    headers: { authorization: `Bearer ${token}` },
  });
}

describe("Worker auth stub", () => {
  it("accepts test-token in STAGE=dev when no Clerk secret is configured", async () => {
    const principal = await Effect.runPromise(verifyClerkRequest(unsignedDev, bearer("test-token")));
    expect(principal).toEqual({ userId: "user_test", mode: "dev_stub" });
  });

  it("rejects test-token outside STAGE=dev", async () => {
    const result = await Effect.runPromise(
      verifyClerkRequest({ ...unsignedDev, stage: "testers" }, bearer("test-token")).pipe(
        Effect.flip,
      ),
    );
    expect(result._tag).toBe("AuthFailed");
    expect(result.reason).toBe("clerk_secret_missing");
  });
});
