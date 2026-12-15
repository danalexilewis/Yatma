import { methodByCommand, type PrioritisationMethod } from "@yatma/core";

export type ComposerInput =
  | { readonly kind: "list" }
  | { readonly kind: "search"; readonly query: string }
  | { readonly kind: "prioritise"; readonly method: PrioritisationMethod }
  | { readonly kind: "message"; readonly text: string };

/** /list, /search, and approved method commands stay on device. Any other slash text is an ordinary message. */
export function parseComposerInput(value: string): ComposerInput {
  const text = value.trim();
  if (/^\/list(?:\s+today)?$/i.test(text)) return { kind: "list" };
  const search = /^\/search(?:\s+([\s\S]+))?$/i.exec(text);
  if (search) return { kind: "search", query: (search[1] ?? "").trim() };
  const method = methodByCommand(text);
  if (method) return { kind: "prioritise", method: method.id };
  return { kind: "message", text };
}
