import { isDirectDownload, type PublicSoftware } from "../../shared/catalog";

export const PICKS_KEY = "soft-picks";
export const LIGHTS_KEY = "soft-lights";
export const NON_SOFTWARE_CATEGORY_IDS = new Set(["nav"]);

export function countSoftware(items?: readonly PublicSoftware[]): number {
  if (!items) return 0;
  let total = 0;
  for (const item of items) {
    if (!NON_SOFTWARE_CATEGORY_IDS.has(item.categoryId)) total += 1;
  }
  return total;
}

export type SourceKind = "direct" | "repo" | "official";

function readStringList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id): id is string => typeof id === "string"))];
  } catch {
    return [];
  }
}

function writeStringList(key: string, ids: string[]): boolean {
  try {
    if (ids.length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(ids));
    }
    return true;
  } catch {
    return false;
  }
}

export function readPicks(): string[] {
  return readStringList(PICKS_KEY);
}

export function writePicks(ids: string[]): boolean {
  return writeStringList(PICKS_KEY, ids);
}

export function readLights(): string[] {
  return readStringList(LIGHTS_KEY);
}

export function writeLights(ids: string[]): boolean {
  return writeStringList(LIGHTS_KEY, ids);
}

export function baseLightsFor(item: PublicSoftware): number {
  let hash = 0;
  for (let i = 0; i < item.id.length; i += 1) {
    hash = (hash * 31 + item.id.charCodeAt(i)) % 997;
  }
  const boost =
    item.recommendation === "编辑精选"
      ? 68
      : item.recommendation === "热门推荐"
        ? 54
        : item.tags?.includes("装机必备")
          ? 36
          : 12;
  return boost + (hash % 49);
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

export function classifySource(item: PublicSoftware): {
  kind: SourceKind;
  label: string;
} {
  if (isDirectDownload(item.downloadUrl)) {
    return { kind: "direct", label: "安装包直链" };
  }
  const host = extractDomain(item.downloadUrl).toLowerCase();
  if (host === "github.com" || host.endsWith(".github.io") || host === "sourceforge.net") {
    return { kind: "repo", label: "开源发布" };
  }
  return { kind: "official", label: "官方页面" };
}

export const CATEGORY_COVER_TONES: Record<string, string> = {
  system: "tone-ocean",
  security: "tone-sage",
  browser: "tone-ocean",
  media: "tone-coral",
  design: "tone-lavender",
  games: "tone-lavender",
  chat: "tone-sand",
  office: "tone-sand",
  ai: "tone-lavender",
  dev: "tone-sage",
  archive: "tone-coral",
  cloud: "tone-ocean",
  tools: "tone-sage",
  nav: "tone-sand",
};
