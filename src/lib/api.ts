import type {
  Catalog,
  PublicCatalog,
  Software,
  SoftwareSubmission,
  StorageKind,
} from "../../shared/catalog";
import type {
  PublicSiteDirectory,
  SiteDirectory,
  SiteDonation,
} from "../../shared/sites";

const TOKEN_KEY = "soft-admin-token";

export type AdminPayload = {
  catalog: Catalog;
  storage: StorageKind;
  persistent: boolean;
  warning?: string;
};

export type AdminSitesPayload = {
  directory: SiteDirectory;
  storage: StorageKind;
  persistent: boolean;
  warning?: string;
};

export type DonationsPayload = {
  donations: SiteDonation[];
  pendingCount: number;
};

export type SubmissionsPayload = {
  submissions: SoftwareSubmission[];
  pendingCount: number;
};

export type ApproveSubmissionPayload = AdminPayload & {
  submissions: SoftwareSubmission[];
  software: Software;
};

export function getToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    throw new Error("浏览器不允许保存登录状态，请允许本站使用会话存储后重试");
  }
}

export function clearToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // 浏览器禁用会话存储时仍允许退出管理页面。
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit & { auth?: boolean }): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (init?.auth !== false) {
    const token = getToken();
    if (token) headers.set("authorization", `Bearer ${token}`);
  }
  const response = await fetch(path, { ...init, headers, cache: "no-store" });
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      throw new ApiError("响应无法解析", response.status);
    }
  }
  if (!response.ok) {
    const message =
      isRecord(data) && typeof data.error === "string"
        ? data.error
        : `请求失败（${response.status}）`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}

export async function loadPublicCatalog(): Promise<PublicCatalog> {
  try {
    return await api<PublicCatalog>("/api/catalog", { auth: false });
  } catch {
    const response = await fetch("/software.json");
    if (!response.ok) throw new ApiError("目录暂时没有加载出来", response.status);
    return (await response.json()) as PublicCatalog;
  }
}

export async function loadPublicSites(): Promise<PublicSiteDirectory> {
  try {
    return await api<PublicSiteDirectory>("/api/sites", { auth: false });
  } catch {
    const response = await fetch("/sites.json");
    if (!response.ok) throw new ApiError("网站库暂时没有加载出来", response.status);
    return (await response.json()) as PublicSiteDirectory;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
