/** HTTPS image URL stored on a task or project. */
export const IMAGE_URL_MAX = 2048;

const HTTPS_URL = /https:\/\/[^\s<>"'`]+/gi;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export type CoverSubject = {
  readonly id: string;
  readonly title: string;
  readonly notes?: string;
  readonly imageUrl?: string | null;
};

export type CoverProject = {
  readonly imageUrl?: string | null;
};

export type TaskCoverSource =
  | { readonly kind: "upload"; readonly uri: string }
  | { readonly kind: "openGraph"; readonly pageUrl: string; readonly uri: string }
  | { readonly kind: "gravatar"; readonly email: string }
  | { readonly kind: "project"; readonly uri: string }
  | { readonly kind: "placeholder"; readonly seed: string; readonly initials: string };

/** First https URL in title or notes, used as an Open Graph candidate. */
export function firstHttpsUrl(...parts: Array<string | null | undefined>): string | null {
  for (const part of parts) {
    if (!part) continue;
    HTTPS_URL.lastIndex = 0;
    const match = HTTPS_URL.exec(part);
    const url = match?.[0]?.replace(/[),.;]+$/, "");
    if (url && url.length <= IMAGE_URL_MAX) return url;
  }
  return null;
}

/** First email in title or notes, used for Gravatar. */
export function firstEmail(...parts: Array<string | null | undefined>): string | null {
  for (const part of parts) {
    if (!part) continue;
    EMAIL.lastIndex = 0;
    const match = EMAIL.exec(part);
    if (match?.[0]) return match[0].toLowerCase();
  }
  return null;
}

/** Two-letter label for a generated cover. */
export function coverInitials(title: string): string {
  const words = title
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

/** Palette index from a stable seed (task id). */
export function coverPaletteIndex(seed: string): number {
  let hash = 0;
  for (const char of seed) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return hash % COVER_PALETTE.length;
}

export const COVER_PALETTE = [
  "#2F4F45",
  "#3D4A6B",
  "#5A4638",
  "#4A3D55",
  "#35524A",
  "#5A3D3D",
  "#3D4F5A",
  "#4F4A32",
] as const;

/** Site icon used until a fetched Open Graph image is stored on the task. */
export function siteCoverUrl(pageUrl: string): string | null {
  try {
    const host = new URL(pageUrl).hostname;
    if (!host) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
  } catch {
    return null;
  }
}

/** Pull og:image from HTML when a host later fetches the page. */
export function parseOpenGraphImage(html: string, pageUrl?: string): string | null {
  const propertyFirst =
    /<meta\b[^>]*\b(?:property|name)\s*=\s*["']og:image["'][^>]*\bcontent\s*=\s*["']([^"']+)["'][^>]*>/i.exec(
      html,
    );
  const contentFirst =
    /<meta\b[^>]*\bcontent\s*=\s*["']([^"']+)["'][^>]*\b(?:property|name)\s*=\s*["']og:image["'][^>]*>/i.exec(
      html,
    );
  const raw = (propertyFirst?.[1] ?? contentFirst?.[1])?.trim();
  if (!raw || raw.length > IMAGE_URL_MAX) return null;
  try {
    const url = new URL(raw.replaceAll("&amp;", "&"), pageUrl);
    return url.protocol === "https:" && url.href.length <= IMAGE_URL_MAX ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Cover for a task: uploaded image, Open Graph/site icon from a URL, Gravatar
 * from an email, the project's image, then a generated placeholder.
 */
export function resolveTaskCover(input: {
  readonly task: CoverSubject;
  readonly project?: CoverProject | null;
}): TaskCoverSource {
  const uploaded = input.task.imageUrl?.trim();
  if (uploaded) return { kind: "upload", uri: uploaded };
  const pageUrl = firstHttpsUrl(input.task.title, input.task.notes);
  if (pageUrl) {
    const uri = siteCoverUrl(pageUrl);
    if (uri) return { kind: "openGraph", pageUrl, uri };
  }
  const email = firstEmail(input.task.title, input.task.notes);
  if (email) return { kind: "gravatar", email };
  const projectImage = input.project?.imageUrl?.trim();
  if (projectImage) return { kind: "project", uri: projectImage };
  return {
    kind: "placeholder",
    seed: input.task.id,
    initials: coverInitials(input.task.title),
  };
}
