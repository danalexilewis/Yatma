import type { ContractDef } from "@eddy-works/never-rest/contract";
import * as Schema from "effect/Schema";

const turn = Schema.Struct({ threadId: Schema.String, messageId: Schema.String, turnId: Schema.String });
const receipt = Schema.toStandardSchemaV1(turn);
const errors = { storage_unavailable: 503 } as const;

/** Local conversation control. Progress is delivered by the app's turn stream. */
export const conversationContract = {
  start: {
    method: "POST", path: "/conversation/attempts", body: receipt, output: receipt, errors,
  },
  recover: {
    method: "GET", path: "/conversation/interrupted",
    query: Schema.toStandardSchemaV1(Schema.Struct({ threadId: Schema.String })),
    output: Schema.toStandardSchemaV1(Schema.NullOr(turn)), errors,
  },
  settle: {
    method: "POST", path: "/conversation/attempts/outcome",
    body: Schema.toStandardSchemaV1(Schema.Struct({
      ...turn.fields, outcome: Schema.Literals(["completed", "failed", "stopped"]),
    })),
    output: receipt, errors,
  },
} as const satisfies ContractDef;
