import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  slugify,
  RECOMMENDATIONS,
  TAGS,
  type Catalog,
  type Category,
  type Software,
  type SoftwareSubmission,
  type StorageKind,
  type SubmissionStatus,
} from "../../shared/catalog";
import { BrandLogo } from "../components/BrandLogo";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import {
  ApiError,
  api,
  clearToken,
  getToken,
  setToken,
  type AdminPayload,
  type ApproveSubmissionPayload,
  type SubmissionsPayload,
} from "../lib/api";
import { TextLink } from "../lib/router";

type CategoryDraft = {
  creating: boolean;
  id: string;
  name: string;
  slug: string;
  description: string;
  sort: string;
  enabled: boolean;
};

type SoftwareDraft = {
  tags: string[];
  recommendation: Software["recommendation"];
  creating: boolean;
  reviewSubmissionId?: string;
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  icon: string;
  cover: string;
  downloadUrl: string;
  homepage: string;
  sort: string;
  enabled: boolean;
};

type SubmissionFilter = SubmissionStatus | "all";

export function AdminPage() {
  const [authed, setAuthed] = useState(() => Boolean(getToken()));
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [submissions, setSubmissions] = useState<SoftwareSubmission[]>([]);
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionFilter>("pending");
  const [meta, setMeta] = useState<Pick<AdminPayload, "storage" | "persistent" | "warning"> | null>(
    null,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft | null>(null);
  const [softwareDraft, setSoftwareDraft] = useState<SoftwareDraft | null>(null);
  const [filter, setFilter] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!authed) return;
    let cancelled = false;
    Promise.all([
      api<AdminPayload>("/api/admin/catalog"),
      api<SubmissionsPayload>("/api/admin/submissions"),
    ])
      .then(([catalogPayload, subPayload]) => {
        if (cancelled) return;
        applyPayload(catalogPayload);
        setSubmissions(subPayload.submissions);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        if (reason instanceof ApiError && reason.status === 401) {
          clearToken();
          setAuthed(false);
          return;
        }
        setError(reason instanceof Error ? reason.message : "目录加载失败");
      });
    return () => {
      cancelled = true;
    };
  }, [authed]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function applyPayload(payload: AdminPayload) {
    setCatalog(payload.catalog);
    setMeta({ storage: payload.storage, persistent: payload.persistent, warning: payload.warning });
  }

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ token: string }>("/api/admin/session", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ password }),
      });
      setToken(result.token);
      setPassword("");
      setAuthed(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "登录失败");
    } finally {
      setBusy(false);
    }
  }

  async function persist(next: Catalog, success: string) {
    setBusy(true);
    setError("");
    try {
      const payload = await api<AdminPayload>("/api/admin/catalog", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      applyPayload(payload);
      setNotice(success);
      return true;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearToken();
        setAuthed(false);
      }
      setError(reason instanceof Error ? reason.message : "保存失败");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveCategory(event: FormEvent) {
    event.preventDefault();
    if (!catalog || !categoryDraft) return;
    const name = categoryDraft.name.trim();
    const slug = slugify(categoryDraft.slug || categoryDraft.name);
    const description = categoryDraft.description.trim();
    const sort = Number(categoryDraft.sort);
    if (!name || !slug || !Number.isInteger(sort)) {
      setError("请填写名称、合法的 slug 和整数排序。");
      return;
    }
    const id = categoryDraft.creating ? slug : categoryDraft.id;
    if (
      catalog.categories.some(
        (item) => item.id !== categoryDraft.id && (item.id === id || item.slug === slug),
      )
    ) {
      setError("分类 slug 已存在。");
      return;
    }
    const nextCategory: Category = {
      id,
      name,
      slug,
      description,
      sort,
      enabled: categoryDraft.enabled,
    };
    const categories = categoryDraft.creating
      ? [...catalog.categories, nextCategory]
      : catalog.categories.map((item) => (item.id === id ? nextCategory : item));
    const ok = await persist({ ...catalog, categories }, categoryDraft.creating ? "已新增分类" : "已更新分类");
    if (ok) setCategoryDraft(null);
  }

  async function saveSoftware(event: FormEvent) {
    event.preventDefault();
    if (!catalog || !softwareDraft) return;
    const name = softwareDraft.name.trim();
    const slug = slugify(softwareDraft.slug || softwareDraft.name);
    const description = softwareDraft.description.trim();
    const sort = Number(softwareDraft.sort);
    if (!name || !slug || !softwareDraft.downloadUrl.trim() || !Number.isInteger(sort)) {
      setError("请填写名称、slug、下载地址和整数排序。");
      return;
    }

    if (softwareDraft.reviewSubmissionId) {
      setBusy(true);
      setError("");
      try {
        const result = await api<ApproveSubmissionPayload>(
          `/api/admin/submissions/${encodeURIComponent(softwareDraft.reviewSubmissionId)}/approve`,
          {
            method: "POST",
            body: JSON.stringify({
              name,
              slug,
              description,
              categoryId: softwareDraft.categoryId,
              icon: softwareDraft.icon.trim(),
              cover: softwareDraft.cover.trim(),
              downloadUrl: softwareDraft.downloadUrl.trim(),
              homepage: softwareDraft.homepage.trim(),
              tags: softwareDraft.tags,
              recommendation: softwareDraft.recommendation,
              sort,
              enabled: softwareDraft.enabled,
            }),
          },
        );
        applyPayload(result);
        setSubmissions(result.submissions);
        setSoftwareDraft(null);
        setNotice(`已审核通过并上架「${result.software.name}」`);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 401) {
          clearToken();
          setAuthed(false);
        }
        setError(reason instanceof Error ? reason.message : "审核通过失败");
      } finally {
        setBusy(false);
      }
      return;
    }

    const id = softwareDraft.creating ? uniqueId(slug, catalog.software.map((item) => item.id)) : softwareDraft.id;
    if (catalog.software.some((item) => item.id !== id && item.slug === slug)) {
      setError("软件 slug 已存在。");
      return;
    }
    const nextItem: Software = {
      id,
      name,
      slug,
      description,
      categoryId: softwareDraft.categoryId,
      icon: softwareDraft.icon.trim(),
      cover: softwareDraft.cover.trim(),
      downloadUrl: softwareDraft.downloadUrl.trim(),
      homepage: softwareDraft.homepage.trim(),
      tags: softwareDraft.tags,
      recommendation: softwareDraft.recommendation,
      sort,
      enabled: softwareDraft.enabled,
    };
    const software = softwareDraft.creating
      ? [...catalog.software, nextItem]
      : catalog.software.map((item) => (item.id === id ? nextItem : item));
    const ok = await persist({ ...catalog, software }, softwareDraft.creating ? "已新增软件" : "已更新软件");
    if (ok) setSoftwareDraft(null);
  }

  async function refreshSubmissions() {
    setBusy(true);
    setError("");
    try {
      const payload = await api<SubmissionsPayload>("/api/admin/submissions");
      setSubmissions(payload.submissions);
      setNotice("已刷新投稿队列");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearToken();
        setAuthed(false);
      }
      setError(reason instanceof Error ? reason.message : "刷新投稿失败");
    } finally {
      setBusy(false);
    }
  }

  function openReviewEditor(item: SoftwareSubmission) {
    if (!catalog) return;
    const sameCatSorts = catalog.software
      .filter((entry) => entry.categoryId === item.categoryId)
      .map((entry) => entry.sort);
    const defaultSort = sameCatSorts.length > 0 ? Math.max(...sameCatSorts) + 10 : 10;
    const takenSlugs = new Set(catalog.software.map((entry) => entry.slug));
    const safeSlug = uniqueId(slugify(item.slug || item.name) || "software", [...takenSlugs]);
    setSoftwareDraft({
      creating: true,
      reviewSubmissionId: item.id,
      id: "",
      name: item.name,
      slug: safeSlug,
      description: item.description,
      categoryId: catalog.categories.some((c) => c.id === item.categoryId)
        ? item.categoryId
        : (catalog.categories[0]?.id ?? ""),
      icon: item.icon,
      cover: item.cover ?? "",
      downloadUrl: item.downloadUrl,
      homepage: item.homepage,
      tags: item.tags ?? [],
      recommendation: undefined,
      sort: String(defaultSort),
      enabled: true,
    });
  }

  async function quickApproveSubmission(item: SoftwareSubmission) {
    if (!window.confirm(`确认直接审核通过并上架「${item.name}」？`)) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<ApproveSubmissionPayload>(
        `/api/admin/submissions/${encodeURIComponent(item.id)}/approve`,
        { method: "POST", body: JSON.stringify({}) },
      );
      applyPayload(result);
      setSubmissions(result.submissions);
      setNotice(`已审核通过并上架「${result.software.name}」`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearToken();
        setAuthed(false);
      }
      setError(reason instanceof Error ? reason.message : "审核通过失败");
    } finally {
      setBusy(false);
    }
  }

  async function onRejectSubmission(item: SoftwareSubmission) {
    const reasonText = window.prompt(`驳回「${item.name}」？可填写驳回说明（留空则直接驳回）：`, "");
    if (reasonText === null) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ submissions: SoftwareSubmission[] }>(
        `/api/admin/submissions/${encodeURIComponent(item.id)}/reject`,
        { method: "POST", body: JSON.stringify({ reviewNote: reasonText.trim() }) },
      );
      setSubmissions(result.submissions);
      setNotice(`已驳回「${item.name}」`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearToken();
        setAuthed(false);
      }
      setError(reason instanceof Error ? reason.message : "驳回失败");
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteSubmission(item: SoftwareSubmission) {
    if (!window.confirm(`删除「${item.name}」（${item.code}）的投稿记录？不会影响已上架软件。`)) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api<{ submissions: SoftwareSubmission[] }>(
        `/api/admin/submissions/${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      setSubmissions(result.submissions);
      setNotice("已删除投稿记录");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearToken();
        setAuthed(false);
      }
      setError(reason instanceof Error ? reason.message : "删除记录失败");
    } finally {
      setBusy(false);
    }
  }

  async function removeCategory(category: Category) {
    if (!catalog) return;
    const used = catalog.software.filter((item) => item.categoryId === category.id).length;
    if (used > 0) {
      setError(`「${category.name}」下面还有 ${used} 个软件，请先移走或删除。`);
      return;
    }
    if (!window.confirm(`删除分类「${category.name}」？`)) return;
    await persist(
      { ...catalog, categories: catalog.categories.filter((item) => item.id !== category.id) },
      "已删除分类",
    );
  }

  async function removeSoftware(item: Software) {
    if (!catalog) return;
    if (!window.confirm(`删除「${item.name}」？`)) return;
    await persist(
      { ...catalog, software: catalog.software.filter((entry) => entry.id !== item.id) },
      "已删除软件",
    );
  }

  async function toggleCategory(category: Category) {
    if (!catalog) return;
    await persist(
      {
        ...catalog,
        categories: catalog.categories.map((item) =>
          item.id === category.id ? { ...item, enabled: !item.enabled } : item,
        ),
      },
      category.enabled ? "已隐藏分类" : "已显示分类",
    );
  }

  async function toggleSoftware(item: Software) {
    if (!catalog) return;
    await persist(
      {
        ...catalog,
        software: catalog.software.map((entry) =>
          entry.id === item.id ? { ...entry, enabled: !entry.enabled } : entry,
        ),
      },
      item.enabled ? "已下架" : "已上架",
    );
  }

  async function onExport() {
    setError("");
    try {
      const response = await fetch("/api/admin/export", {
        headers: { authorization: `Bearer ${getToken() ?? ""}` },
      });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new ApiError(payload.error || "导出失败", response.status);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "software.json";
      link.click();
      URL.revokeObjectURL(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "导出失败");
    }
  }

  async function onImport(file: File) {
    setError("");
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text()) as unknown;
    } catch {
      setError("文件不是有效的 JSON。");
      return;
    }
    if (!window.confirm("用这个文件覆盖全部分类和软件？")) return;
    setBusy(true);
    try {
      const payload = await api<AdminPayload>("/api/admin/import", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      applyPayload(payload);
      setNotice("已导入");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearToken();
        setAuthed(false);
      }
      setError(reason instanceof Error ? reason.message : "导入失败");
    } finally {
      setBusy(false);
    }
  }

  async function onReset() {
    if (!window.confirm("恢复为仓库里的初始目录？当前保存的修改会被覆盖。")) return;
    setBusy(true);
    setError("");
    try {
      const payload = await api<AdminPayload>("/api/admin/reset", { method: "POST" });
      applyPayload(payload);
      setNotice("已恢复初始数据");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "恢复失败");
    } finally {
      setBusy(false);
    }
  }

  const submissionCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const item of submissions) {
      if (item.status === "pending") pending += 1;
      else if (item.status === "approved") approved += 1;
      else rejected += 1;
    }
    return { pending, approved, rejected, all: submissions.length };
  }, [submissions]);

  const visibleSubmissions = useMemo(() => {
    if (submissionFilter === "all") return submissions;
    return submissions.filter((item) => item.status === submissionFilter);
  }, [submissions, submissionFilter]);

  const visibleSoftware = useMemo(() => {
    if (!catalog) return [];
    const keyword = filter.trim().toLowerCase();
    return catalog.software
      .toSorted((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "zh-CN"))
      .filter((item) => {
        if (!keyword) return true;
        return [item.name, item.slug, item.description, item.recommendation, ...(item.tags ?? [])].join(" ").toLowerCase().includes(keyword);
      });
  }, [catalog, filter]);

  return (
    <div className="page-sub">
      <Header />
      <main className={authed ? "wrap admin-shell" : "wrap admin-shell is-gate"}>
        {!authed ? (
          <form className="gate" onSubmit={onLogin}>
            <div className="gate-banner">
              <div className="gate-mark" aria-hidden="true">
                <BrandLogo />
              </div>
              <div className="gate-head-copy">
                <p className="kicker">ADMINISTRATION · 目录维护</p>
                <h1 className="gate-title">登录目录控制台</h1>
              </div>
            </div>

            <div className="gate-body">
              <label className="gate-field" htmlFor="admin-password-input">
                <span className="gate-field-label">管理密码</span>
                <div className="gate-input-wrap">
                  <svg
                    className="gate-input-icon"
                    viewBox="0 0 20 20"
                    width="17"
                    height="17"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="3.75"
                      y="8.75"
                      width="12.5"
                      height="8.25"
                      rx="2.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M6.75 8.75V6.25a3.25 3.25 0 0 1 6.5 0v2.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                  <input
                    id="admin-password-input"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    autoComplete="current-password"
                    autoFocus
                    placeholder="输入管理密码…"
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="gate-eye-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
                    title={showPassword ? "隐藏密码" : "显示密码"}
                  >
                    {showPassword ? (
                      <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                        <path
                          d="M3 3l14 14M8.5 8.6a2.3 2.3 0 0 0 2.9 2.9M5.2 6.7C3.7 7.7 2.6 9.1 2 10c1.4 2.4 4.3 4.8 8 4.8 1.4 0 2.7-.3 3.8-.9M8.3 5.4c.5-.1 1.1-.2 1.7-.2 3.7 0 6.6 2.4 8 4.8-.6 1-1.5 2-2.6 2.9"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                        <path
                          d="M2 10c1.4-2.4 4.3-4.8 8-4.8s6.6 2.4 8 4.8c-1.4 2.4-4.3 4.8-8 4.8S3.4 12.4 2 10Z"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                        />
                        <circle cx="10" cy="10" r="2.4" stroke="currentColor" strokeWidth="1.6" />
                      </svg>
                    )}
                  </button>
                </div>
              </label>

              {error ? (
                <p className="gate-error" role="alert">
                  {error}
                </p>
              ) : null}

              <button className="btn gate-submit" type="submit" disabled={busy}>
                <span>{busy ? "正在核对口令…" : "进入管理后台"}</span>
                <span aria-hidden="true">→</span>
              </button>

              <div className="gate-foot">
                <p className="gate-lead">
                  口令仅校验服务端 <code>ADMIN_PASSWORD</code>，会话令牌仅保存在当前浏览器标签页中。
                </p>
                <TextLink className="gate-back-link" href="/">
                  ← 返回软匣首页
                </TextLink>
              </div>
            </div>
          </form>
        ) : null}

        {authed && !catalog ? (
          <div className="state-box">
            <p className="state-title">{error || "正在读取目录…"}</p>
          </div>
        ) : null}

        {authed && catalog && meta ? (
          <>
            <div className="admin-top">
              <div>
                <p className="kicker">CATALOG CONSOLE · 后台管理</p>
                <h1 className="section-title">分类与软件条目</h1>
                <p className="status">{storageText(meta.storage, meta.persistent)}</p>
                {meta.warning ? <p className="warning">{meta.warning}</p> : null}
              </div>
              <div className="admin-actions">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => void onExport()} disabled={busy}>
                  导出 JSON
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                >
                  导入 JSON
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void onImport(file);
                  }}
                />
                <button type="button" className="btn btn-sm btn-outline" onClick={() => void onReset()} disabled={busy}>
                  恢复初始数据
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    clearToken();
                    setAuthed(false);
                    setCatalog(null);
                    setSubmissions([]);
                  }}
                >
                  退出登录
                </button>
              </div>
            </div>
            {error ? <p className="form-error">{error}</p> : null}
            {notice ? <p className="form-ok">{notice}</p> : null}

            <section className="panel review-panel">
              <div className="panel-head">
                <div className="review-head-title">
                  <h2>投稿审核</h2>
                  {submissionCounts.pending > 0 ? (
                    <span className="pending-badge">{submissionCounts.pending} 待审核</span>
                  ) : null}
                </div>
                <div className="panel-tools">
                  <div className="review-tabs" role="tablist" aria-label="投稿状态筛选">
                    {(
                      [
                        ["pending", `待审核 (${submissionCounts.pending})`],
                        ["approved", `已通过 (${submissionCounts.approved})`],
                        ["rejected", `已驳回 (${submissionCounts.rejected})`],
                        ["all", `全部 (${submissionCounts.all})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={submissionFilter === key}
                        className={submissionFilter === key ? "review-tab is-active" : "review-tab"}
                        onClick={() => setSubmissionFilter(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={busy}
                    onClick={() => void refreshSubmissions()}
                  >
                    刷新队列
                  </button>
                </div>
              </div>

              {visibleSubmissions.length === 0 ? (
                <p className="review-empty">
                  {submissionFilter === "pending"
                    ? "当前没有待审核的软件投稿。"
                    : "该状态下暂无投稿记录。"}
                </p>
              ) : (
                <div className="review-list">
                  {visibleSubmissions.map((item) => {
                    const categoryName =
                      catalog.categories.find((cat) => cat.id === item.categoryId)?.name ??
                      item.categoryId;
                    const statusLabel =
                      item.status === "pending"
                        ? "待审核"
                        : item.status === "approved"
                          ? "已通过"
                          : "已驳回";
                    return (
                      <article key={item.id} className={`review-card status-${item.status}`}>
                        <div className="review-card-main">
                          <div className="review-card-head">
                            <div className="icon-plate tiny">
                              <Icon src={item.icon} name={item.name} />
                            </div>
                            <div className="review-card-title">
                              <div className="review-title-line">
                                <strong>{item.name}</strong>
                                <span className={`review-status-pill is-${item.status}`}>
                                  {statusLabel}
                                </span>
                                <code className="review-code">{item.code}</code>
                              </div>
                              <p className="review-meta">
                                {categoryName} · 提交于 {formatSubmissionTime(item.createdAt)}
                                {(item.tags ?? []).map((t) => ` · ${t}`).join("")}
                              </p>
                            </div>
                          </div>

                          <p className="review-desc">{item.description}</p>

                          <div className="review-links">
                            <a
                              href={item.downloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-link"
                            >
                              下载源：{item.downloadUrl} ↗
                            </a>
                            {item.homepage && item.homepage !== item.downloadUrl ? (
                              <a
                                href={item.homepage}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-link"
                              >
                                官网：{item.homepage} ↗
                              </a>
                            ) : null}
                            {item.cover ? (
                              <a
                                href={item.cover}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-link"
                              >
                                封面图：{item.cover} ↗
                              </a>
                            ) : null}
                          </div>

                          {item.note ? (
                            <p className="review-note-box">
                              <b>投稿说明：</b>
                              {item.note}
                            </p>
                          ) : null}
                          {item.reviewNote ? (
                            <p className="review-note-box is-admin">
                              <b>审核备注：</b>
                              {item.reviewNote}
                            </p>
                          ) : null}
                        </div>

                        <div className="review-card-actions">
                          {item.status !== "approved" ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                disabled={busy}
                                onClick={() => openReviewEditor(item)}
                              >
                                编辑并上架
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                disabled={busy}
                                onClick={() => void quickApproveSubmission(item)}
                              >
                                直接通过
                              </button>
                            </>
                          ) : null}
                          {item.status === "pending" ? (
                            <button
                              type="button"
                              className="text-btn danger"
                              disabled={busy}
                              onClick={() => void onRejectSubmission(item)}
                            >
                              驳回
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="text-btn danger"
                            disabled={busy}
                            onClick={() => void onDeleteSubmission(item)}
                          >
                            删除
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2>分类</h2>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={busy}
                  onClick={() =>
                    setCategoryDraft({
                      creating: true,
                      id: "",
                      name: "",
                      slug: "",
                      description: "",
                      sort: String(nextSort(catalog.categories.map((item) => item.sort))),
                      enabled: true,
                    })
                  }
                >
                  + 新增分类
                </button>
              </div>
              <div className="admin-list">
                {catalog.categories
                  .toSorted((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "zh-CN"))
                  .map((category) => (
                    <article key={category.id} className={category.enabled ? "admin-row" : "admin-row off"}>
                      <div>
                        <strong>{category.name}</strong>
                        <p>
                          {category.slug} · 排序 {category.sort}
                          {category.description ? ` · ${category.description}` : ""}
                        </p>
                      </div>
                      <div className="row-actions">
                        <button type="button" className="text-btn" onClick={() => void toggleCategory(category)}>
                          {category.enabled ? "隐藏" : "显示"}
                        </button>
                        <button
                          type="button"
                          className="text-btn"
                          onClick={() =>
                            setCategoryDraft({
                              creating: false,
                              id: category.id,
                              name: category.name,
                              slug: category.slug,
                              description: category.description,
                              sort: String(category.sort),
                              enabled: category.enabled,
                            })
                          }
                        >
                          编辑
                        </button>
                        <button type="button" className="text-btn danger" onClick={() => void removeCategory(category)}>
                          删除
                        </button>
                      </div>
                    </article>
                  ))}
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2>软件</h2>
                <div className="panel-tools">
                  <input
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                    placeholder="筛选名称"
                    aria-label="筛选软件"
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={busy || catalog.categories.length === 0}
                    onClick={() =>
                      setSoftwareDraft({
                        creating: true,
                        id: "",
                        name: "",
                        slug: "",
                        description: "",
                        categoryId: catalog.categories[0]?.id ?? "",
                        icon: "",
                        cover: "",
                        downloadUrl: "",
                        homepage: "",
                        tags: [],
                        recommendation: undefined,
                        sort: String(nextSort(catalog.software.map((item) => item.sort))),
                        enabled: true,
                      })
                    }
                  >
                    + 新增软件
                  </button>
                </div>
              </div>
              <div className="admin-list">
                {visibleSoftware.map((item) => {
                  const categoryName =
                    catalog.categories.find((category) => category.id === item.categoryId)?.name ??
                    "未分类";
                  return (
                    <article key={item.id} className={item.enabled ? "admin-row" : "admin-row off"}>
                      <div className="admin-software">
                        <div className="icon-plate tiny">
                          <Icon src={item.icon} name={item.name} />
                        </div>
                        <div>
                          <strong>{item.name}</strong>
                          <p>
                            {categoryName} · {item.slug} · 排序 {item.sort}
                            {[item.recommendation, ...(item.tags ?? [])].filter(Boolean).map(value => ` · ${value}`)}
                          </p>
                        </div>
                      </div>
                      <div className="row-actions">
                        <button type="button" className="text-btn" onClick={() => void toggleSoftware(item)}>
                          {item.enabled ? "下架" : "上架"}
                        </button>
                        <button
                          type="button"
                          className="text-btn"
                          onClick={() =>
                            setSoftwareDraft({
                              creating: false,
                              id: item.id,
                              name: item.name,
                              slug: item.slug,
                              description: item.description,
                              categoryId: item.categoryId,
                              icon: item.icon,
                              cover: item.cover ?? "",
                              downloadUrl: item.downloadUrl,
                              homepage: item.homepage,
                              tags: item.tags ?? [],
                              recommendation: item.recommendation,
                              sort: String(item.sort),
                              enabled: item.enabled,
                            })
                          }
                        >
                          编辑
                        </button>
                        <button type="button" className="text-btn danger" onClick={() => void removeSoftware(item)}>
                          删除
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        ) : null}
      </main>
      <Footer />

      {categoryDraft ? (
        <Modal title={categoryDraft.creating ? "新增分类" : "编辑分类"} onClose={() => setCategoryDraft(null)}>
          <form className="stack" onSubmit={(event) => void saveCategory(event)}>
            <label>
              名称
              <input
                value={categoryDraft.name}
                onChange={(event) => setCategoryDraft({ ...categoryDraft, name: event.target.value })}
                required
              />
            </label>
            <label>
              Slug
              <input
                value={categoryDraft.slug}
                onChange={(event) => setCategoryDraft({ ...categoryDraft, slug: event.target.value })}
                placeholder="system"
                required
              />
            </label>
            <label>
              简介
              <textarea
                value={categoryDraft.description}
                onChange={(event) =>
                  setCategoryDraft({ ...categoryDraft, description: event.target.value })
                }
                rows={2}
              />
            </label>
            <label>
              排序
              <input
                inputMode="numeric"
                value={categoryDraft.sort}
                onChange={(event) => setCategoryDraft({ ...categoryDraft, sort: event.target.value })}
                required
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={categoryDraft.enabled}
                onChange={(event) =>
                  setCategoryDraft({ ...categoryDraft, enabled: event.target.checked })
                }
              />
              在前台显示
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setCategoryDraft(null)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                保存分类
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {softwareDraft && catalog ? (
        <Modal
          title={
            softwareDraft.reviewSubmissionId
              ? "审核并上架软件"
              : softwareDraft.creating
                ? "新增软件"
                : "编辑软件"
          }
          onClose={() => setSoftwareDraft(null)}
        >
          <form className="stack" onSubmit={(event) => void saveSoftware(event)}>
            <label>
              名称
              <input
                value={softwareDraft.name}
                onChange={(event) => setSoftwareDraft({ ...softwareDraft, name: event.target.value })}
                required
              />
            </label>
            <label>
              Slug
              <input
                value={softwareDraft.slug}
                onChange={(event) => setSoftwareDraft({ ...softwareDraft, slug: event.target.value })}
                required
              />
            </label>
            <label>
              简介
              <textarea
                value={softwareDraft.description}
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, description: event.target.value })
                }
                rows={2}
              />
            </label>
            <label>
              分类
              <select
                value={softwareDraft.categoryId}
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, categoryId: event.target.value })
                }
              >
                {catalog.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="admin-tags">
              <legend>软件标签</legend>
              {TAGS.map(tag => (
                <label className="check" key={tag}>
                  <input type="checkbox" checked={softwareDraft.tags.includes(tag)}
                    onChange={event => setSoftwareDraft({ ...softwareDraft, tags: event.target.checked
                      ? [...softwareDraft.tags, tag] : softwareDraft.tags.filter(value => value !== tag) })} />
                  {tag}
                </label>
              ))}
            </fieldset>
            <label>
              首页推荐
              <select value={softwareDraft.recommendation ?? ""} onChange={event => setSoftwareDraft({
                ...softwareDraft, recommendation: RECOMMENDATIONS.find(value => value === event.target.value),
              })}>
                <option value="">不推荐</option>
                {RECOMMENDATIONS.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>
              图标地址
              <input
                value={softwareDraft.icon}
                onChange={(event) => setSoftwareDraft({ ...softwareDraft, icon: event.target.value })}
                placeholder="https:// 或 /icons/..."
              />
            </label>
            <label>
              封面截图（可选）
              <input
                value={softwareDraft.cover}
                onChange={(event) => setSoftwareDraft({ ...softwareDraft, cover: event.target.value })}
                placeholder="https:// 或 /covers/..."
              />
            </label>
            <label>
              下载地址
              <input
                value={softwareDraft.downloadUrl}
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, downloadUrl: event.target.value })
                }
                required
              />
            </label>
            <label>
              官网（可选）
              <input
                value={softwareDraft.homepage}
                onChange={(event) => setSoftwareDraft({ ...softwareDraft, homepage: event.target.value })}
              />
            </label>
            <label>
              排序
              <input
                inputMode="numeric"
                value={softwareDraft.sort}
                onChange={(event) => setSoftwareDraft({ ...softwareDraft, sort: event.target.value })}
                required
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={softwareDraft.enabled}
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, enabled: event.target.checked })
                }
              />
              在前台显示
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setSoftwareDraft(null)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {softwareDraft.reviewSubmissionId ? "通过并上架" : "保存软件"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const onBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) dialog.close();
      };
      dialog.addEventListener("click", onBackdropClick);
      return () => dialog.removeEventListener("click", onBackdropClick);
    }
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="modal-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button
            type="button"
            className="icon-close-btn"
            onClick={() => ref.current?.close()}
            aria-label="关闭"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function storageText(storage: StorageKind, persistent: boolean): string {
  if (!persistent) return "只读种子数据，保存需要绑定 SOFTWARE_KV。";
  if (storage === "kv") return "更改会写入 Cloudflare KV。";
  if (storage === "file") return "本地开发：更改写入 .data/catalog.json。";
  return "当前展示种子数据。下一次保存会写入存储。";
}

function formatSubmissionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function nextSort(values: number[]): number {
  return values.reduce((max, value) => Math.max(max, value), 0) + 10;
}

function uniqueId(slug: string, ids: string[]): string {
  if (!ids.includes(slug)) return slug;
  let index = 2;
  while (ids.includes(`${slug}-${index}`)) index += 1;
  return `${slug}-${index}`;
}
