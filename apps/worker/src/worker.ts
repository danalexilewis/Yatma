import { legacyWorkspaceRequest } from "./http/legacyWorkspace.ts";
// Copyright (c) T3 Tools / MIT — adapted for Yatma
import { DEFAULT_CHAT_MODEL } from "@yatma/core";
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { HttpServerRequest } from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import { optionalRedacted } from "./auth.ts";
import { createHealthApi } from "./http/health.ts";
import { corsHeaders } from "./http/cors.ts";
import { UserSpace, UserSpaceLive } from "./UserSpace.ts";

/**
 * Personal deployments authenticate a paired device. Legacy test deployments
 * use Clerk or an isolated development stub.
 */
export class Api extends Cloudflare.Worker<Api, {}, UserSpace>()("Api") {}

export const ApiLive = Api.make(
  Effect.gen(function* () {
    const { stage } = yield* Alchemy.Stack;
    const clerkSecretKey = optionalRedacted(
      yield* Config.option(Config.Redacted("CLERK_SECRET_KEY")),
    );
    const clerkPublishableKey = Option.getOrNull(
      yield* Config.option(Config.String("CLERK_PUBLISHABLE_KEY")),
    );
    const clerkJwtAudience = Option.getOrNull(
      yield* Config.option(Config.String("CLERK_JWT_AUDIENCE")),
    );
    const openRouterApiKey = optionalRedacted(
      yield* Config.option(Config.Redacted("OPENROUTER_API_KEY")),
    );
    const openRouterModel = yield* Config.String("OPENROUTER_MODEL").pipe(
      Config.withDefault(DEFAULT_CHAT_MODEL),
    );
    const encryptionKey = optionalRedacted(
      yield* Config.option(Config.Redacted("AI_SETTINGS_ENCRYPTION_KEY")),
    );
    const corsAllowedOrigins = yield* Config.String("CORS_ALLOWED_ORIGINS").pipe(
      Config.withDefault(""),
    );
    const usageCap = yield* Config.Number("USAGE_DAILY_TOKEN_CAP").pipe(
      Config.withDefault(500_000),
    );

    const matchThreads =
      Option.getOrNull(yield* Config.option(Config.String("GMAIL_MATCH_THREADS"))) === "true";
    const gmailClientId = Option.getOrNull(yield* Config.option(Config.String("GMAIL_CLIENT_ID")));
    const gmailClientSecret = optionalRedacted(
      yield* Config.option(Config.Redacted("GMAIL_CLIENT_SECRET")),
    );
    const gmailRedirectUri = Option.getOrNull(
      yield* Config.option(Config.String("GMAIL_REDIRECT_URI")),
    );
    return {
      main: import.meta.filename,
      compatibility: {
        date: "2026-05-22",
        flags: ["nodejs_compat"],
      },
      env: {
        STAGE: stage,
        GMAIL_MATCH_THREADS: String(matchThreads),
        GMAIL_CLIENT_ID: gmailClientId ?? "",
        GMAIL_CLIENT_SECRET: gmailClientSecret ?? "",
        GMAIL_REDIRECT_URI: gmailRedirectUri ?? "",
        CLERK_SECRET_KEY: clerkSecretKey ?? "",
        CLERK_PUBLISHABLE_KEY: clerkPublishableKey ?? "",
        CLERK_JWT_AUDIENCE: clerkJwtAudience ?? "yatma",
        OPENROUTER_API_KEY: openRouterApiKey ?? "",
        OPENROUTER_MODEL: openRouterModel,
        AI_SETTINGS_ENCRYPTION_KEY: encryptionKey ?? "",
        CORS_ALLOWED_ORIGINS: corsAllowedOrigins,
        USAGE_DAILY_TOKEN_CAP: String(usageCap),
      },
    };
  }).pipe(Effect.orDie),
  Effect.gen(function* () {
    const { stage } = yield* Alchemy.Stack;
    const healthApi = createHealthApi(stage);
    const allowedOrigins = yield* Config.String("CORS_ALLOWED_ORIGINS").pipe(
      Config.withDefault(""),
    );

    return {
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest;
        const raw = request.source as Request;
        const url = new URL(raw.url);
        if (url.protocol !== "https:")
          return HttpServerResponse.text("HTTPS required", { status: 400 });
        const headers = corsHeaders(raw, stage, allowedOrigins);
        if (!headers) return HttpServerResponse.text("Origin not allowed", { status: 403 });
        if (raw.method === "OPTIONS") return HttpServerResponse.empty({ status: 204, headers });
        if (legacyWorkspaceRequest(raw)) {
          return HttpServerResponse.text("Hosted workspace storage is retired", {
            status: 410,
            headers,
          });
        }
        const response =
          url.pathname === "/health" || url.pathname === "/"
            ? HttpServerResponse.fromWeb(yield* Effect.promise(() => healthApi(raw, undefined)))
            : HttpServerResponse.text("Not found", { status: 404 });
        return HttpServerResponse.setHeaders(response, {
          ...headers,
          "Strict-Transport-Security": "max-age=31536000",
        });
      }),
    };
  }).pipe(Effect.provide(UserSpaceLive.pipe(Layer.provide(Cloudflare.R2.ReadWriteBucketBinding)))),
);

export default ApiLive;
