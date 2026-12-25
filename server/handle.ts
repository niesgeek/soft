import { getSeedCatalog, upgradeLegacyCatalog } from "../shared/seed";
import {
  getSeedSiteDirectory,
  toPublicSiteDirectory,
  validateDonationInput,
  validateDonationList,
  validateSiteDirectory,
  type SiteDirectory,
  type SiteDonation,
} from "../shared/sites";
import {
  RECOMMENDATIONS,
  TAGS,
  slugify,
  toPublicCatalog,
  validateCatalog,
  validateSubmissionInput,
  validateSubmissionList,
  type Catalog,
  type Software,
  type SoftwareSubmission,
  type StorageKind,
} from "../shared/catalog";

export type CatalogStore = {
  backend: "kv" | "file";
  available: boolean;
  get(): Promise<string | null>;
  put(value: string): Promise<void>;
  getSubmissions(): Promise<string | null>;
  putSubmissions(value: string): Promise<void>;
  getCover?(name: string): Promise<string | null>;
  putCover?(name: string, value: string): Promise<void>;
  getSites?(): Promise<string | null>;
  putSites?(value: string): Promise<void>;
  getDonations?(): Promise<string | null>;
  putDonations?(value: string): Promise<void>;
};

export type ApiDeps = {
  store: CatalogStore;
  adminPassword: string | undefined;
};

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const BODY_LIMIT = 1024 * 1024;
const MAX_SUBMISSIONS = 200;
const encoder = new TextEncoder();

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const submitAttempts = new Map<string, { count: number; resetAt: number }>();

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type LoadedCatalog = {
  catalog: Catalog;
  storage: StorageKind;
  persistent: boolean;
  warning?: string;
};

export async function handleApi(request: Request, deps: ApiDeps): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const started = Date.now();
  try {
    const response = await route(path, request, deps);
    logRequest(request, path, response.status, started);
    return response;
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    const message = error instanceof HttpError ? error.message : "服务器内部错误";
    if (!(error instanceof HttpError)) {
      console.error(
        JSON.stringify({
          level: "error",
          msg: "api.unhandled",
          path,
          error: error instanceof Error ? error.message : "unknown",
        }),
      );
    }
    const response = json({ error: message }, status);
    logRequest(request, path, status, started);
    return response;
  }
}

async function route(path: string, request: Request, deps: ApiDeps): Promise<Response> {
  if (path === "/api/catalog" && request.method === "GET") {
    const loaded = await loadCatalog(deps.store);
    return json(toPublicCatalog(loaded.catalog), 200, {
      "cache-control": "no-store",
    });
  }
  if (path === "/api/sites" && request.method === "GET") {
    const [loadedSites, donations] = await Promise.all([
      loadSiteDirectory(deps.store),
      loadDonations(deps.store),
    ]);
    return json(toPublicSiteDirectory(loadedSites.directory, donations), 200, {
      "cache-control": "no-store",
    });
  }
  if (path === "/api/donations" && request.method === "POST") {
    return createDonation(request, deps);
  }
  if (path === "/api/submissions" && request.method === "POST") {
    return createSubmission(request, deps);
  }
  if (path === "/api/admin/session" && request.method === "POST") {
    return createSession(request, deps);
  }
  if (path === "/api/admin/catalog" && request.method === "GET") {
    await assertAdmin(request, deps);
    return json(await loadCatalog(deps.store), 200, { "cache-control": "no-store" });
  }
  if (path === "/api/admin/sites" && request.method === "GET") {
    await assertAdmin(request, deps);
    return json(await loadSiteDirectory(deps.store), 200, { "cache-control": "no-store" });
  }
  if (path === "/api/admin/sites" && request.method === "PUT") {
    await assertAdmin(request, deps);
    return writeSiteDirectory(request, deps);
  }
  if (path === "/api/admin/sites/reset" && request.method === "POST") {
    await assertAdmin(request, deps);
    assertPersistent(deps.store);
    if (!deps.store.putSites) {
      throw new HttpError(503, "当前存储后端不支持写入网站库。");
    }
    const directory = getSeedSiteDirectory();
    await deps.store.putSites(JSON.stringify(directory));
    return json(
      { directory, storage: deps.store.backend, persistent: true },
      200,
      { "cache-control": "no-store" },
    );
  }
  if (path === "/api/admin/donations" && request.method === "GET") {
    await assertAdmin(request, deps);
    const donations = await loadDonations(deps.store);
    const pendingCount = donations.filter((item) => item.status === "pending").length;
    return json({ donations, pendingCount }, 200, { "cache-control": "no-store" });
  }
  const approveDonationMatch = /^\/api\/admin\/donations\/([^/]+)\/approve$/.exec(path);
  if (approveDonationMatch && request.method === "POST") {
    await assertAdmin(request, deps);
    return reviewDonation(decodeURIComponent(approveDonationMatch[1]), "approved", request, deps);
  }
  const rejectDonationMatch = /^\/api\/admin\/donations\/([^/]+)\/reject$/.exec(path);
  if (rejectDonationMatch && request.method === "POST") {
    await assertAdmin(request, deps);
    return reviewDonation(decodeURIComponent(rejectDonationMatch[1]), "rejected", request, deps);
  }
  const deleteDonationMatch = /^\/api\/admin\/donations\/([^/]+)$/.exec(path);
  if (deleteDonationMatch && request.method === "DELETE") {
    await assertAdmin(request, deps);
    return deleteDonation(decodeURIComponent(deleteDonationMatch[1]), deps);
  }
  if (path === "/api/admin/submissions" && request.method === "GET") {
    await assertAdmin(request, deps);
    const submissions = await loadSubmissions(deps.store);
    const pendingCount = submissions.filter((item) => item.status === "pending").length;
    return json({ submissions, pendingCount }, 200, { "cache-control": "no-store" });
  }
  const approveMatch = /^\/api\/admin\/submissions\/([^/]+)\/approve$/.exec(path);
  if (approveMatch && request.method === "POST") {
    await assertAdmin(request, deps);
    return approveSubmission(decodeURIComponent(approveMatch[1]), request, deps);
  }
  const rejectMatch = /^\/api\/admin\/submissions\/([^/]+)\/reject$/.exec(path);
  if (rejectMatch && request.method === "POST") {
    await assertAdmin(request, deps);
    return rejectSubmission(decodeURIComponent(rejectMatch[1]), request, deps);
  }
  const deleteSubmissionMatch = /^\/api\/admin\/submissions\/([^/]+)$/.exec(path);
  if (deleteSubmissionMatch && request.method === "DELETE") {
    await assertAdmin(request, deps);
    return deleteSubmission(decodeURIComponent(deleteSubmissionMatch[1]), deps);
  }
  if (path === "/api/admin/covers" && request.method === "POST") {
    await assertAdmin(request, deps);
    return uploadCover(request, deps);
  }
  const coverMatch = /^\/api\/covers\/([A-Za-z0-9._-]+)$/.exec(path);
  if (coverMatch && request.method === "GET") {
    return serveCover(coverMatch[1], deps);
  }
  if (path === "/api/admin/catalog" && request.method === "PUT") {
    await assertAdmin(request, deps);
    return writeCatalog(request, deps);
  }
  if (path === "/api/admin/import" && request.method === "POST") {
    await assertAdmin(request, deps);
    return writeCatalog(request, deps);
  }
  if (path === "/api/admin/export" && request.method === "GET") {
    await assertAdmin(request, deps);
    const loaded = await loadCatalog(deps.store);
    return new Response(JSON.stringify(loaded.catalog, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": 'attachment; filename="software.json"',
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  }
  if (path === "/api/admin/reset" && request.method === "POST") {
    await assertAdmin(request, deps);
    assertPersistent(deps.store);
    const catalog = getSeedCatalog();
    await deps.store.put(JSON.stringify(catalog));
    return json(
      {
        catalog,
        storage: deps.store.backend,
        persistent: true,
      },
      200,
      { "cache-control": "no-store" },
    );
  }
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });
  return json({ error: "未找到接口" }, 404);
}

async function createSession(request: Request, deps: ApiDeps): Promise<Response> {
  const password = deps.adminPassword?.trim();
  if (!password) {
    throw new HttpError(503, "尚未配置 ADMIN_PASSWORD，管理后台暂时无法登录。");
  }
  const ip = clientIp(request);
  if (isRateLimited(ip)) {
    throw new HttpError(429, "尝试过于频繁，请稍后再试。");
  }
  const body = await readJson(request);
  const provided = isRecord(body) && typeof body.password === "string" ? body.password : "";
  if (provided.length < 1 || provided.length > 256) {
    noteFailure(ip);
    throw new HttpError(401, "密码不正确");
  }
  const matches = await passwordsEqual(provided, password);
  if (!matches) {
    noteFailure(ip);
    throw new HttpError(401, "密码不正确");
  }
  loginAttempts.delete(ip);
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const token = await createToken(password, expiresAt);
  return json({ token, expiresAt }, 200, { "cache-control": "no-store" });
}

async function writeCatalog(request: Request, deps: ApiDeps): Promise<Response> {
  assertPersistent(deps.store);
  const body = await readJson(request);
  const result = validateCatalog(body);
  if (!result.ok) {
    throw new HttpError(400, result.errors.slice(0, 8).join("；"));
  }
  const catalog: Catalog = {
    ...result.catalog,
    updatedAt: new Date().toISOString(),
  };
  await deps.store.put(JSON.stringify(catalog));
  return json(
    { catalog, storage: deps.store.backend, persistent: true },
    200,
    { "cache-control": "no-store" },
  );
}

async function loadSubmissions(store: CatalogStore): Promise<SoftwareSubmission[]> {
  if (!store.available) return [];
  try {
    const raw = await store.getSubmissions();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return validateSubmissionList(parsed);
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        msg: "submissions.read_failed",
        error: error instanceof Error ? error.message : "unknown",
      }),
    );
    return [];
  }
}

async function saveSubmissions(
  store: CatalogStore,
  list: SoftwareSubmission[],
): Promise<SoftwareSubmission[]> {
  const trimmed = list.slice(0, MAX_SUBMISSIONS);
  await store.putSubmissions(JSON.stringify(trimmed));
  return trimmed;
}

function defaultFaviconFor(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "");
    return host ? `https://a.favicon.im/${host}` : "/favicon.svg";
  } catch {
    return "/favicon.svg";
  }
}

function isSubmitRateLimited(ip: string): boolean {
  const entry = submitAttempts.get(ip);
  if (!entry) return false;
  if (entry.resetAt < Date.now()) {
    submitAttempts.delete(ip);
    return false;
  }
  return entry.count >= 10;
}

function noteSubmitAttempt(ip: string): void {
  const now = Date.now();
  const current = submitAttempts.get(ip);
  if (!current || current.resetAt < now) {
    submitAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    current.count += 1;
  }
  if (submitAttempts.size > 1000) {
    for (const [key, value] of submitAttempts) {
      if (value.resetAt < now) submitAttempts.delete(key);
    }
  }
}

async function createSubmission(request: Request, deps: ApiDeps): Promise<Response> {
  assertPersistent(deps.store);
  const ip = clientIp(request);
  if (isSubmitRateLimited(ip)) {
    throw new HttpError(429, "提交过于频繁，请 10 分钟后再试。");
  }
  const body = await readJson(request);
  const loaded = await loadCatalog(deps.store);
  const validCategoryIds = new Set(loaded.catalog.categories.map((item) => item.id));
  const validated = validateSubmissionInput(body, validCategoryIds);
  if (!validated.ok) {
    throw new HttpError(400, validated.errors.slice(0, 6).join("；"));
  }

  const existing = await loadSubmissions(deps.store);
  const targetUrl = validated.submission.downloadUrl.toLowerCase();
  const dupPending = existing.find(
    (item) => item.status === "pending" && item.downloadUrl.toLowerCase() === targetUrl,
  );
  if (dupPending) {
    throw new HttpError(409, `该下载地址已在待审核队列中（回执码 ${dupPending.code}），请勿重复提交。`);
  }

  noteSubmitAttempt(ip);
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  const submission: SoftwareSubmission = {
    id: `sub_${Date.now().toString(36)}_${rand.toLowerCase()}`,
    code: `SB-${rand}`,
    name: validated.submission.name,
    slug: validated.submission.slug,
    description: validated.submission.description,
    categoryId: validated.submission.categoryId,
    icon:
      validated.submission.icon ||
      defaultFaviconFor(validated.submission.homepage || validated.submission.downloadUrl),
    ...(validated.submission.cover ? { cover: validated.submission.cover } : {}),
    downloadUrl: validated.submission.downloadUrl,
    homepage: validated.submission.homepage || validated.submission.downloadUrl,
    ...(validated.submission.tags?.length ? { tags: validated.submission.tags } : {}),
    note: validated.submission.note,
    status: "pending",
    createdAt: new Date().toISOString(),
  };

  await saveSubmissions(deps.store, [submission, ...existing]);
  return json({ submission }, 201, { "cache-control": "no-store" });
}

function nextUniqueValue(base: string, taken: Set<string>): string {
  const clean = slugify(base) || `soft-${Date.now().toString(36)}`;
  if (!taken.has(clean)) return clean;
  let n = 2;
  while (taken.has(`${clean}-${n}`)) n += 1;
  return `${clean}-${n}`;
}

async function approveSubmission(
  submissionId: string,
  request: Request,
  deps: ApiDeps,
): Promise<Response> {
  assertPersistent(deps.store);
  const submissions = await loadSubmissions(deps.store);
  const target = submissions.find((item) => item.id === submissionId);
  if (!target) {
    throw new HttpError(404, "未找到该投稿记录");
  }
  if (target.status === "approved") {
    throw new HttpError(409, "该投稿已经审核通过并上架");
  }

  let body: Record<string, unknown> = {};
  const rawBody = await readLimitedText(request, BODY_LIMIT);
  if (rawBody.trim()) {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      if (isRecord(parsed)) body = parsed;
    } catch {
      throw new HttpError(400, "请求体 JSON 无法解析");
    }
  }

  const loaded = await loadCatalog(deps.store);
  const catalog = loaded.catalog;
  const takenIds = new Set(catalog.software.map((item) => item.id));
  const takenSlugs = new Set(catalog.software.map((item) => item.slug));

  const customSlug = typeof body.slug === "string" && body.slug.trim() ? slugify(body.slug) : "";
  if (customSlug && takenSlugs.has(customSlug)) {
    throw new HttpError(400, `软件 slug「${customSlug}」已存在，请修改后再通过。`);
  }
  const slug = customSlug || nextUniqueValue(target.slug || target.name, takenSlugs);
  const id = nextUniqueValue(slug, takenIds);

  const categoryId =
    typeof body.categoryId === "string" && body.categoryId.trim()
      ? body.categoryId.trim()
      : target.categoryId;
  const sameCategorySorts = catalog.software
    .filter((item) => item.categoryId === categoryId)
    .map((item) => item.sort);
  const defaultSort =
    sameCategorySorts.length > 0 ? Math.max(...sameCategorySorts) + 10 : 10;
  const sort =
    typeof body.sort === "number" && Number.isInteger(body.sort)
      ? body.sort
      : typeof body.sort === "string" && body.sort.trim() && Number.isInteger(Number(body.sort))
        ? Number(body.sort)
        : defaultSort;

  const tags = Array.isArray(body.tags)
    ? body.tags.filter((t): t is string => typeof t === "string" && TAGS.includes(t))
    : (target.tags ?? []);
  const recommendation = RECOMMENDATIONS.find((v) => v === body.recommendation);
  const downloadUrl =
    typeof body.downloadUrl === "string" && body.downloadUrl.trim()
      ? body.downloadUrl.trim()
      : target.downloadUrl;
  const homepage =
    typeof body.homepage === "string"
      ? body.homepage.trim()
      : target.homepage;
  const icon =
    typeof body.icon === "string" && body.icon.trim()
      ? body.icon.trim()
      : target.icon || defaultFaviconFor(homepage || downloadUrl);
  const cover =
    typeof body.cover === "string"
      ? body.cover.trim()
      : (target.cover ?? "");

  const nextSoftware: Software = {
    id,
    slug,
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : target.name,
    description:
      typeof body.description === "string" ? body.description.trim() : target.description,
    categoryId,
    icon,
    ...(cover ? { cover } : {}),
    downloadUrl,
    homepage,
    ...(tags.length > 0 ? { tags } : {}),
    ...(recommendation ? { recommendation } : {}),
    sort,
    enabled: typeof body.enabled === "boolean" ? body.enabled : true,
  };

  const validated = validateCatalog({
    ...catalog,
    software: [...catalog.software, nextSoftware],
    updatedAt: new Date().toISOString(),
  });
  if (!validated.ok) {
    throw new HttpError(400, validated.errors.slice(0, 6).join("；"));
  }

  const nextCatalog: Catalog = {
    ...validated.catalog,
    updatedAt: new Date().toISOString(),
  };
  await deps.store.put(JSON.stringify(nextCatalog));

  const reviewNote =
    typeof body.reviewNote === "string" ? body.reviewNote.trim().slice(0, 200) : "";
  const now = new Date().toISOString();
  const nextSubmissions = await saveSubmissions(
    deps.store,
    submissions.map((item) =>
      item.id === submissionId
        ? {
            ...item,
            status: "approved",
            reviewedAt: now,
            softwareId: nextSoftware.id,
            ...(reviewNote ? { reviewNote } : {}),
          }
        : item,
    ),
  );

  return json(
    {
      catalog: nextCatalog,
      submissions: nextSubmissions,
      software: nextSoftware,
      storage: deps.store.backend,
      persistent: true,
    },
    200,
    { "cache-control": "no-store" },
  );
}

async function rejectSubmission(
  submissionId: string,
  request: Request,
  deps: ApiDeps,
): Promise<Response> {
  assertPersistent(deps.store);
  const submissions = await loadSubmissions(deps.store);
  const target = submissions.find((item) => item.id === submissionId);
  if (!target) {
    throw new HttpError(404, "未找到该投稿记录");
  }
  let reviewNote = "";
  const rawBody = await readLimitedText(request, BODY_LIMIT);
  if (rawBody.trim()) {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      if (isRecord(parsed) && typeof parsed.reviewNote === "string") {
        reviewNote = parsed.reviewNote.trim().slice(0, 200);
      }
    } catch {
      throw new HttpError(400, "请求体 JSON 无法解析");
    }
  }
  const now = new Date().toISOString();
  const nextSubmissions = await saveSubmissions(
    deps.store,
    submissions.map((item) =>
      item.id === submissionId
        ? {
            ...item,
            status: "rejected",
            reviewedAt: now,
            ...(reviewNote ? { reviewNote } : {}),
          }
        : item,
    ),
  );
  return json({ submissions: nextSubmissions }, 200, { "cache-control": "no-store" });
}

async function deleteSubmission(submissionId: string, deps: ApiDeps): Promise<Response> {
  assertPersistent(deps.store);
  const submissions = await loadSubmissions(deps.store);
  if (!submissions.some((item) => item.id === submissionId)) {
    throw new HttpError(404, "未找到该投稿记录");
  }
  const nextSubmissions = await saveSubmissions(
    deps.store,
    submissions.filter((item) => item.id !== submissionId),
  );
  return json({ submissions: nextSubmissions }, 200, { "cache-control": "no-store" });
}

const ALLOWED_COVER_MIMES: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};
const MAX_COVER_BYTES = 450 * 1024;

async function uploadCover(request: Request, deps: ApiDeps): Promise<Response> {
  assertPersistent(deps.store);
  if (!deps.store.putCover || !deps.store.getCover) {
    throw new HttpError(503, "当前存储后端不支持上传封面图片。");
  }
  const body = await readJson(request);
  if (!isRecord(body) || typeof body.dataUrl !== "string") {
    throw new HttpError(400, "缺少图片数据 dataUrl");
  }
  const match = /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(
    body.dataUrl.trim(),
  );
  if (!match) {
    throw new HttpError(400, "仅支持上传 WebP、PNG 或 JPEG 格式的截图");
  }
  const mime = match[1];
  const base64 = match[2];
  const ext = ALLOWED_COVER_MIMES[mime];
  const estimatedBytes = Math.floor((base64.length * 3) / 4);
  if (estimatedBytes < 100 || estimatedBytes > MAX_COVER_BYTES) {
    throw new HttpError(413, "压缩后的截图体积超出 450 KB 上限，请换一张图片重试");
  }

  const rawSlug = typeof body.slug === "string" ? slugify(body.slug) : "";
  const prefix = (rawSlug || "cover").slice(0, 40);
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const fileName = `${prefix}-${rand}.${ext}`;

  await deps.store.putCover(fileName, JSON.stringify({ mime, base64 }));
  return json(
    { url: `/api/covers/${fileName}`, size: estimatedBytes, mime },
    201,
    { "cache-control": "no-store" },
  );
}

async function serveCover(fileName: string, deps: ApiDeps): Promise<Response> {
  if (!deps.store.available || !deps.store.getCover || fileName.includes("..")) {
    return json({ error: "未找到封面截图" }, 404);
  }
  const raw = await deps.store.getCover(fileName);
  if (!raw) return json({ error: "未找到封面截图" }, 404);
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      !isRecord(parsed) ||
      typeof parsed.mime !== "string" ||
      typeof parsed.base64 !== "string" ||
      !ALLOWED_COVER_MIMES[parsed.mime]
    ) {
      return json({ error: "封面数据无效" }, 404);
    }
    const bytes = base64ToBytes(parsed.base64);
    return new Response(bytes.buffer as ArrayBuffer, {
      status: 200,
      headers: {
        "content-type": parsed.mime,
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return json({ error: "封面数据无法读取" }, 404);
  }
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

type LoadedSiteDirectory = {
  directory: SiteDirectory;
  storage: StorageKind;
  persistent: boolean;
  warning?: string;
};

async function loadSiteDirectory(store: CatalogStore): Promise<LoadedSiteDirectory> {
  if (!store.available || !store.getSites) {
    return {
      directory: getSeedSiteDirectory(),
      storage: "seed",
      persistent: false,
      warning: "未绑定持久化存储，当前展示内置网站库种子。",
    };
  }
  try {
    const raw = await store.getSites();
    if (!raw) {
      return {
        directory: getSeedSiteDirectory(),
        storage: "seed",
        persistent: true,
      };
    }
    const parsed = JSON.parse(raw) as unknown;
    const validated = validateSiteDirectory(parsed);
    if (!validated.ok) {
      return {
        directory: getSeedSiteDirectory(),
        storage: "seed",
        persistent: true,
        warning: "存储中的网站库数据无法解析，当前展示初始种子。保存将覆盖存储。",
      };
    }
    return {
      directory: validated.directory,
      storage: store.backend,
      persistent: true,
    };
  } catch {
    return {
      directory: getSeedSiteDirectory(),
      storage: "seed",
      persistent: store.available,
      warning: "读取网站库存储失败，当前展示初始种子。",
    };
  }
}

async function writeSiteDirectory(request: Request, deps: ApiDeps): Promise<Response> {
  assertPersistent(deps.store);
  if (!deps.store.putSites) {
    throw new HttpError(503, "当前存储后端不支持保存网站库。");
  }
  const body = await readJson(request);
  const validated = validateSiteDirectory(body);
  if (!validated.ok) {
    throw new HttpError(400, validated.errors.slice(0, 8).join("；"));
  }
  const directory: SiteDirectory = {
    ...validated.directory,
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  await deps.store.putSites(JSON.stringify(directory));
  return json(
    { directory, storage: deps.store.backend, persistent: true },
    200,
    { "cache-control": "no-store" },
  );
}

async function loadDonations(store: CatalogStore): Promise<SiteDonation[]> {
  if (!store.available || !store.getDonations) return [];
  try {
    const raw = await store.getDonations();
    if (!raw) return [];
    return validateDonationList(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

async function saveDonations(store: CatalogStore, list: SiteDonation[]): Promise<SiteDonation[]> {
  if (!store.putDonations) {
    throw new HttpError(503, "当前存储后端不支持保存捐赠邀请记录。");
  }
  const trimmed = list.slice(0, MAX_SUBMISSIONS);
  await store.putDonations(JSON.stringify(trimmed));
  return trimmed;
}

async function createDonation(request: Request, deps: ApiDeps): Promise<Response> {
  assertPersistent(deps.store);
  if (!deps.store.putDonations) {
    throw new HttpError(503, "当前环境暂未开启捐赠邀请持久化。");
  }
  const ip = clientIp(request);
  if (isSubmitRateLimited(ip)) {
    throw new HttpError(429, "提交过于频繁，请 10 分钟后再试。");
  }
  const body = await readJson(request);
  const loadedSites = await loadSiteDirectory(deps.store);
  const allowedSites = new Map(
    loadedSites.directory.sites
      .filter((s) => s.visible && s.allowDonation)
      .map((s) => [s.id, s]),
  );
  const validated = validateDonationInput(body, new Set(allowedSites.keys()));
  if (!validated.ok) {
    throw new HttpError(400, validated.errors.slice(0, 4).join("；"));
  }

  const existing = await loadDonations(deps.store);
  const dup = existing.find(
    (d) =>
      d.siteId === validated.donation.siteId &&
      d.inviteCode.toLowerCase() === validated.donation.inviteCode.toLowerCase() &&
      d.status !== "rejected",
  );
  if (dup) {
    throw new HttpError(409, "该邀请码已提交过，感谢你的分享！");
  }

  noteSubmitAttempt(ip);
  const targetSite = allowedSites.get(validated.donation.siteId);
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 6);
  const donation: SiteDonation = {
    id: `don_${Date.now().toString(36)}_${rand}`,
    siteId: validated.donation.siteId,
    siteName: targetSite?.name ?? validated.donation.siteId,
    inviteCode: validated.donation.inviteCode,
    donorName: validated.donation.donorName,
    note: validated.donation.note,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  await saveDonations(deps.store, [donation, ...existing]);
  return json({ donation }, 201, { "cache-control": "no-store" });
}

async function reviewDonation(
  donationId: string,
  status: "approved" | "rejected",
  request: Request,
  deps: ApiDeps,
): Promise<Response> {
  assertPersistent(deps.store);
  const donations = await loadDonations(deps.store);
  if (!donations.some((item) => item.id === donationId)) {
    throw new HttpError(404, "未找到该捐赠邀请记录");
  }
  let reviewNote = "";
  const rawBody = await readLimitedText(request, BODY_LIMIT);
  if (rawBody.trim()) {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      if (isRecord(parsed) && typeof parsed.reviewNote === "string") {
        reviewNote = parsed.reviewNote.trim().slice(0, 200);
      }
    } catch {
      throw new HttpError(400, "请求体 JSON 无法解析");
    }
  }
  const now = new Date().toISOString();
  const next = await saveDonations(
    deps.store,
    donations.map((item) =>
      item.id === donationId
        ? {
            ...item,
            status,
            reviewedAt: now,
            ...(reviewNote ? { reviewNote } : {}),
          }
        : item,
    ),
  );
  return json({ donations: next }, 200, { "cache-control": "no-store" });
}

async function deleteDonation(donationId: string, deps: ApiDeps): Promise<Response> {
  assertPersistent(deps.store);
  const donations = await loadDonations(deps.store);
  if (!donations.some((item) => item.id === donationId)) {
    throw new HttpError(404, "未找到该捐赠邀请记录");
  }
  const next = await saveDonations(
    deps.store,
    donations.filter((item) => item.id !== donationId),
  );
  return json({ donations: next }, 200, { "cache-control": "no-store" });
}

async function loadCatalog(store: CatalogStore): Promise<LoadedCatalog> {
  if (!store.available) {
    return {
      catalog: getSeedCatalog(),
      storage: "seed",
      persistent: false,
      warning: "未绑定 SOFTWARE_KV，当前展示种子数据，修改无法保存。",
    };
  }
  try {
    const raw = await store.get();
    if (!raw) {
      return {
        catalog: getSeedCatalog(),
        storage: "seed",
        persistent: true,
        warning: "存储里还没有目录。保存后会写入，并从此以存储为准。",
      };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    const result = validateCatalog(parsed);
    if (!result.ok) {
      console.error(
        JSON.stringify({ level: "error", msg: "catalog.invalid", errors: result.errors }),
      );
      return {
        catalog: getSeedCatalog(),
        storage: "seed",
        persistent: true,
        warning: "存储中的数据无法解析，当前展示种子数据。保存将覆盖存储。",
      };
    }
    const catalog = upgradeLegacyCatalog(result.catalog);
    return {
      catalog, storage: store.backend, persistent: true,
      ...(catalog !== result.catalog ? { warning: "已合并新版软件目录，尚未写入存储。确认后保存任一条目即可持久化。" } : {}),
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        msg: "catalog.read_failed",
        error: error instanceof Error ? error.message : "unknown",
      }),
    );
    return {
      catalog: getSeedCatalog(),
      storage: "seed",
      persistent: store.available,
      warning: "读取存储失败，当前展示种子数据。",
    };
  }
}

function assertPersistent(store: CatalogStore): void {
  if (!store.available) {
    throw new HttpError(503, "未绑定 SOFTWARE_KV，当前只能读取种子数据，无法保存。");
  }
}

async function assertAdmin(request: Request, deps: ApiDeps): Promise<void> {
  const password = deps.adminPassword?.trim();
  if (!password) {
    throw new HttpError(503, "尚未配置 ADMIN_PASSWORD，管理后台暂时无法使用。");
  }
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  const token = match?.[1] ?? "";
  if (token.length < 16 || token.length > 512 || !(await verifyToken(token, password))) {
    throw new HttpError(401, "登录已失效，请重新输入密码。");
  }
}

async function createToken(secret: string, expiresAt: number): Promise<string> {
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({ exp: expiresAt })));
  const signature = await sign(payload, secret);
  return `${payload}.${signature}`;
}

async function verifyToken(token: string, secret: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  const expected = await sign(payload, secret);
  if (!(await fixedEqual(signature, expected))) return false;
  try {
    const json = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as {
      exp?: unknown;
    };
    return typeof json.exp === "number" && json.exp > Date.now();
  } catch {
    return false;
  }
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return bytesToBase64Url(new Uint8Array(signature));
}

async function passwordsEqual(provided: string, expected: string): Promise<boolean> {
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return timingSafeEqualBytes(new Uint8Array(left), new Uint8Array(right));
}

async function fixedEqual(provided: string, expected: string): Promise<boolean> {
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return timingSafeEqualBytes(new Uint8Array(left), new Uint8Array(right));
}

function timingSafeEqualBytes(left: Uint8Array, right: Uint8Array): boolean {
  const subtle = crypto.subtle as unknown as {
    timingSafeEqual?: (a: Uint8Array, b: Uint8Array) => boolean;
  };
  if (typeof subtle.timingSafeEqual === "function") {
    return subtle.timingSafeEqual(left, right);
  }
  if (left.byteLength !== right.byteLength) return false;
  let diff = 0;
  for (let index = 0; index < left.byteLength; index += 1) {
    diff |= left[index] ^ right[index];
  }
  return diff === 0;
}

async function readJson(request: Request): Promise<unknown> {
  const text = await readLimitedText(request, BODY_LIMIT);
  if (!text) throw new HttpError(400, "请求体为空");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, "JSON 无法解析");
  }
}

async function readLimitedText(request: Request, limit: number): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new HttpError(413, "请求体过大");
    }
    chunks.push(value);
  }
  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(buffer);
}

function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

function isRateLimited(ip: string): boolean {
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (entry.resetAt < Date.now()) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= 8;
}

function noteFailure(ip: string): void {
  const now = Date.now();
  const current = loginAttempts.get(ip);
  if (!current || current.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    current.count += 1;
  }
  if (loginAttempts.size > 1000) {
    for (const [key, value] of loginAttempts) {
      if (value.resetAt < now) loginAttempts.delete(key);
    }
  }
}

function json(data: unknown, status = 200, extra?: Record<string, string>): Response {
  const headers = new Headers(extra);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  return new Response(JSON.stringify(data), { status, headers });
}

function logRequest(request: Request, path: string, status: number, started: number): void {
  console.log(
    JSON.stringify({
      level: status >= 500 ? "error" : "info",
      msg: "api.request",
      method: request.method,
      path,
      status,
      ms: Date.now() - started,
    }),
  );
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
