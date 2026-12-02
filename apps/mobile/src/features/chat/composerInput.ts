export type ComposerInput =
  | { readonly kind: "list" }
  | { readonly kind: "search"; readonly query: string }
  | { readonly kind: "message"; readonly text: string };

/** /list and /search stay on device. Any other slash text is an ordinary message. */
export function parseComposerInput(value: string): ComposerInput {
  const text = value.trim();
  if (/^\/list$/i.test(text)) return { kind: "list" };
  const search = /^\/search(?:\s+([\s\S]+))?$/i.exec(text);
  if (search) return { kind: "search", query: (search[1] ?? "").trim() };
  return { kind: "message", text };
}
