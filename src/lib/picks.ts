import { isDirectDownload, type PublicSoftware } from "../../shared/catalog";

const PICKS_KEY = ["soft", "picks"].join("-");

export type SourceKind = "direct" | "repo" | "official";

export function readPicks(): string[] {
  try {
    const raw = localStorage.getItem(PICKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export function writePicks(ids: string[]): void {
  try {
    if (ids.length === 0) {
      localStorage.removeItem(PICKS_KEY);
    } else {
      localStorage.setItem(PICKS_KEY, JSON.stringify(ids));
    }
  } catch {
    // ignore storage quota errors
  }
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
