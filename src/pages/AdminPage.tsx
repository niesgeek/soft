import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  RECOMMENDATIONS,
  TAGS,
  slugify,
  type Catalog,
  type Category,
  type Software,
  type SoftwareSubmission,
  type StorageKind,
  type SubmissionStatus,
} from "../../shared/catalog";
import type { SiteDirectory, SiteDonation } from "../../shared/sites";
import { AdminDonationsPanel, AdminSitesManager } from "../components/AdminSitesPanel";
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
  type AdminSitesPayload,
  type ApproveSubmissionPayload,
  type DonationsPayload,
  type SubmissionsPayload,
} from "../lib/api";
import { compressCoverToDataUrl, faviconImUrl } from "../lib/imageUpload";
import { NON_SOFTWARE_CATEGORY_IDS, classifySource, countSoftware } from "../lib/picks";
import { TextLink } from "../lib/router";

type ConsoleTab =
  | "overview"
  | "submissions"
  | "software"
  | "categories"
  | "sites"
  | "donations";
type SubmissionFilter = SubmissionStatus | "all";
type SoftwareStatusFilter = "all" | "enabled" | "disabled" | "no-cover";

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

function readInitialTab(): ConsoleTab {
  try {
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (
      raw === "overview" ||
      raw === "submissions" ||
      raw === "software" ||
      raw === "categories" ||
      raw === "sites" ||
      raw === "donations"
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return "overview";
}

export function AdminPage() {
  const [authed, setAuthed] = useState(() => Boolean(getToken()));
  const [activeTab, setActiveTab] = useState<ConsoleTab>(readInitialTab);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [siteDirectory, setSiteDirectory] = useState<SiteDirectory | null>(null);
  const [donations, setDonations] = useState<SiteDonation[]>([]);
  const [submissions, setSubmissions] = useState<SoftwareSubmission[]>([]);
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionFilter>("pending");
  const [meta, setMeta] = useState<Pick<AdminPayload, "storage" | "persistent" | "warning"> | null>(
    null,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft | null>(null);
  const [softwareDraft, setSoftwareDraft] = useState<SoftwareDraft | null>(null);
  const [filter, setFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<SoftwareStatusFilter>("all");
  const fileRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!authed) return;
    let cancelled = false;
    Promise.all([
      api<AdminPayload>("/api/admin/catalog"),
      api<SubmissionsPayload>("/api/admin/submissions"),
      api<AdminSitesPayload>("/api/admin/sites"),
      api<DonationsPayload>("/api/admin/donations"),
    ])
      .then(([catalogPayload, subPayload, sitesPayload, donationsPayload]) => {
        if (cancelled) return;
        applyPayload(catalogPayload);
        setSubmissions(subPayload.submissions);
        setSiteDirectory(sitesPayload.directory);
        setDonations(donationsPayload.donations);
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
    const timer = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function switchTab(next: ConsoleTab) {
    setActiveTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState({}, "", `${url.pathname}${url.search}`);
    } catch {
      // ignore
    }
  }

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
    const ok = await persist(
      { ...catalog, categories },
      categoryDraft.creating ? "已新增分类" : "已更新分类",
    );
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
    const resolvedIcon =
      softwareDraft.icon.trim() ||
      faviconImUrl(softwareDraft.homepage.trim() || softwareDraft.downloadUrl.trim()) ||
      "/favicon.svg";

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
              icon: resolvedIcon,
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

    const id = softwareDraft.creating
      ? uniqueId(
          slug,
          catalog.software.map((item) => item.id),
        )
      : softwareDraft.id;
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
      icon: resolvedIcon,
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
    const ok = await persist(
      { ...catalog, software },
      softwareDraft.creating ? "已新增软件" : "已更新软件",
    );
    if (ok) setSoftwareDraft(null);
  }

  async function onUploadCoverFile(file: File) {
    if (!softwareDraft) return;
    setUploadingCover(true);
    setError("");
    try {
      const compressed = await compressCoverToDataUrl(file);
      const uploaded = await api<{ url: string; size: number }>("/api/admin/covers", {
        method: "POST",
        body: JSON.stringify({
          slug: softwareDraft.slug || softwareDraft.name || "cover",
          dataUrl: compressed.dataUrl,
        }),
      });
      setSoftwareDraft((prev) => (prev ? { ...prev, cover: uploaded.url } : prev));
      setNotice(`封面已压缩上传（${Math.max(1, Math.round(uploaded.size / 1024))} KB）`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearToken();
        setAuthed(false);
      }
      setError(reason instanceof Error ? reason.message : "封面上传失败");
    } finally {
      setUploadingCover(false);
    }
  }

  function autoFillIcon() {
    if (!softwareDraft) return;
    const url = faviconImUrl(softwareDraft.homepage || softwareDraft.downloadUrl);
    if (!url) {
      setError("请先填写官网地址或下载地址，再自动获取图标。");
      return;
    }
    setError("");
    setSoftwareDraft({ ...softwareDraft, icon: url });
    setNotice("已按域名填充 a.favicon.im 图标地址");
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

  function openNewSoftwareModal(presetCategoryId?: string) {
    if (!catalog) return;
    const targetCat =
      presetCategoryId && presetCategoryId !== "all"
        ? presetCategoryId
        : (catalog.categories[0]?.id ?? "");
    const sameCatSorts = catalog.software
      .filter((item) => item.categoryId === targetCat)
      .map((item) => item.sort);
    setSoftwareDraft({
      creating: true,
      id: "",
      name: "",
      slug: "",
      description: "",
      categoryId: targetCat,
      icon: "",
      cover: "",
      downloadUrl: "",
      homepage: "",
      tags: [],
      recommendation: undefined,
      sort: String(nextSort(sameCatSorts)),
      enabled: true,
    });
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
      icon: item.icon || faviconImUrl(item.homepage || item.downloadUrl),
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
    const reasonText = window.prompt(
      `驳回「${item.name}」？可填写驳回说明（留空则直接驳回）：`,
      "",
    );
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
      setError(`「${category.name}」下面还有 ${used} 个条目，请先移走或删除。`);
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
      setNotice("已导入目录");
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

  async function persistSiteDirectory(next: SiteDirectory, success: string): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      const payload = await api<AdminSitesPayload>("/api/admin/sites", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      setSiteDirectory(payload.directory);
      setNotice(success);
      return true;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        clearToken();
        setAuthed(false);
      }
      setError(reason instanceof Error ? reason.message : "保存网站库失败");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function resetSiteDirectory() {
    if (!window.confirm("恢复网站库为初始种子数据？当前保存的网站库修改会被覆盖。")) return;
    setBusy(true);
    setError("");
    try {
      const payload = await api<AdminSitesPayload>("/api/admin/sites/reset", { method: "POST" });
      setSiteDirectory(payload.directory);
      setNotice("已恢复网站库初始数据");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "重置网站库失败");
    } finally {
      setBusy(false);
    }
  }

  async function refreshDonations() {
    setBusy(true);
    setError("");
    try {
      const payload = await api<DonationsPayload>("/api/admin/donations");
      setDonations(payload.donations);
      setNotice("已刷新捐赠队列");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "刷新捐赠队列失败");
    } finally {
      setBusy(false);
    }
  }

  async function approveDonation(item: SiteDonation) {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ donations: SiteDonation[] }>(
        `/api/admin/donations/${encodeURIComponent(item.id)}/approve`,
        { method: "POST", body: JSON.stringify({}) },
      );
      setDonations(result.donations);
      setNotice(`已公开「${item.siteName}」的捐赠邀请码`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "审核通过失败");
    } finally {
      setBusy(false);
    }
  }

  async function rejectDonation(item: SiteDonation) {
    const note = window.prompt(`驳回「${item.siteName}」的邀请码？可填写备注（留空直接驳回）：`, "");
    if (note === null) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ donations: SiteDonation[] }>(
        `/api/admin/donations/${encodeURIComponent(item.id)}/reject`,
        { method: "POST", body: JSON.stringify({ reviewNote: note.trim() }) },
      );
      setDonations(result.donations);
      setNotice("已驳回该条捐赠邀请");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "驳回失败");
    } finally {
      setBusy(false);
    }
  }

  async function removeDonation(item: SiteDonation) {
    if (!window.confirm(`删除「${item.siteName}」的该条捐赠记录？`)) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ donations: SiteDonation[] }>(
        `/api/admin/donations/${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      setDonations(result.donations);
      setNotice("已删除捐赠记录");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  const pendingDonationsCount = useMemo(
    () => donations.filter((d) => d.status === "pending").length,
    [donations],
  );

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

  const sortedCategories = useMemo(() => {
    if (!catalog) return [];
    return catalog.categories.toSorted(
      (a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "zh-CN"),
    );
  }, [catalog]);

  const stats = useMemo(() => {
    if (!catalog) return null;
    const totalEntries = catalog.software.length;
    const realSoftwareCount = countSoftware(catalog.software);
    const navCount = totalEntries - realSoftwareCount;
    const enabledEntries = catalog.software.filter((s) => s.enabled).length;
    const disabledEntries = totalEntries - enabledEntries;
    const enabledCategories = catalog.categories.filter((c) => c.enabled).length;
    const withCover = catalog.software.filter((s) => Boolean(s.cover?.trim())).length;
    const coverPct = totalEntries > 0 ? Math.round((withCover / totalEntries) * 100) : 0;
    const editorPicks = catalog.software.filter((s) => s.recommendation === "编辑精选").length;
    const hotPicks = catalog.software.filter((s) => s.recommendation === "热门推荐").length;

    const categoryCountsMap = new Map<string, number>();
    for (const item of catalog.software) {
      categoryCountsMap.set(item.categoryId, (categoryCountsMap.get(item.categoryId) ?? 0) + 1);
    }
    const categoryBars = catalog.categories
      .map((cat) => ({
        id: cat.id,
        name: cat.name,
        enabled: cat.enabled,
        isNav: NON_SOFTWARE_CATEGORY_IDS.has(cat.id),
        count: categoryCountsMap.get(cat.id) ?? 0,
      }))
      .toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
    const maxCatCount = Math.max(1, ...categoryBars.map((c) => c.count));

    const tagCounts = TAGS.map((tag) => {
      const count = catalog.software.filter((s) => s.tags?.includes(tag)).length;
      return { tag, count };
    }).toSorted((a, b) => b.count - a.count);
    const maxTagCount = Math.max(1, ...tagCounts.map((t) => t.count));

    let official = 0;
    let repo = 0;
    let direct = 0;
    for (const item of catalog.software) {
      const kind = classifySource(item).kind;
      if (kind === "direct") direct += 1;
      else if (kind === "repo") repo += 1;
      else official += 1;
    }

    return {
      totalEntries,
      realSoftwareCount,
      navCount,
      enabledEntries,
      disabledEntries,
      enabledCategories,
      totalCategories: catalog.categories.length,
      withCover,
      coverPct,
      editorPicks,
      hotPicks,
      categoryBars,
      maxCatCount,
      tagCounts,
      maxTagCount,
      sources: [
        { key: "official", label: "官方页面", count: official, color: "var(--accent)" },
        { key: "repo", label: "开源发布", count: repo, color: "#4e89ae" },
        { key: "direct", label: "安装包直链", count: direct, color: "#d49a42" },
      ],
    };
  }, [catalog]);

  const visibleSoftware = useMemo(() => {
    if (!catalog) return [];
    const keyword = filter.trim().toLowerCase();
    return catalog.software
      .toSorted((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "zh-CN"))
      .filter((item) => {
        if (categoryFilter !== "all" && item.categoryId !== categoryFilter) return false;
        if (statusFilter === "enabled" && !item.enabled) return false;
        if (statusFilter === "disabled" && item.enabled) return false;
        if (statusFilter === "no-cover" && Boolean(item.cover?.trim())) return false;
        if (!keyword) return true;
        return [
          item.name,
          item.slug,
          item.description,
          item.recommendation,
          item.downloadUrl,
          ...(item.tags ?? []),
        ]
          .join(" ")
          .toLowerCase()
          .includes(keyword);
      });
  }, [catalog, filter, categoryFilter, statusFilter]);

  function jumpToCategorySoftware(catId: string) {
    setCategoryFilter(catId);
    setStatusFilter("all");
    setFilter("");
    switchTab("software");
  }

  return (
    <div className="page-sub">
      <Header />
      <main className={authed ? "wrap admin-shell is-console" : "wrap admin-shell is-gate"}>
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
            <p className="state-title">{error || "正在读取控制台数据…"}</p>
          </div>
        ) : null}

        {authed && catalog && meta && stats ? (
          <div className="console-layout">
            {/* 左侧控制导航栏 */}
            <aside className="console-sidebar" aria-label="控制台功能导航">
              <div className="console-brand">
                <span className="console-brand-mark" aria-hidden="true">
                  <BrandLogo />
                </span>
                <div>
                  <strong>软匣控制台</strong>
                  <span
                    className={
                      meta.persistent ? "console-storage-dot is-ok" : "console-storage-dot is-warn"
                    }
                  >
                    {storageShortLabel(meta.storage, meta.persistent)}
                  </span>
                </div>
              </div>

              <nav className="console-nav">
                <button
                  type="button"
                  className={activeTab === "overview" ? "console-nav-item is-active" : "console-nav-item"}
                  onClick={() => switchTab("overview")}
                >
                  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                    <rect x="3" y="3" width="6" height="6" rx="1.6" stroke="currentColor" strokeWidth="1.6" />
                    <rect x="11" y="3" width="6" height="4" rx="1.6" stroke="currentColor" strokeWidth="1.6" />
                    <rect x="11" y="9" width="6" height="8" rx="1.6" stroke="currentColor" strokeWidth="1.6" />
                    <rect x="3" y="11" width="6" height="6" rx="1.6" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                  <span>概览统计</span>
                </button>

                <button
                  type="button"
                  className={activeTab === "submissions" ? "console-nav-item is-active" : "console-nav-item"}
                  onClick={() => switchTab("submissions")}
                >
                  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                    <path
                      d="M3.5 5.5A1.5 1.5 0 0 1 5 4h10a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 15 16H5a1.5 1.5 0 0 1-1.5-1.5v-9Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M3.5 11.5h3.2l1.2 1.8h4.2l1.2-1.8h3.2"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>投稿审核</span>
                  {submissionCounts.pending > 0 ? (
                    <em className="console-nav-badge is-alert">{submissionCounts.pending}</em>
                  ) : (
                    <em className="console-nav-badge">{submissionCounts.all}</em>
                  )}
                </button>

                <button
                  type="button"
                  className={activeTab === "software" ? "console-nav-item is-active" : "console-nav-item"}
                  onClick={() => switchTab("software")}
                >
                  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                    <path
                      d="M4 6.5 10 3l6 3.5v7L10 17l-6-3.5v-7Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                    <path d="M4 6.5 10 10l6-3.5M10 10v7" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                  <span>管理软件</span>
                  <em className="console-nav-badge">{stats.realSoftwareCount}</em>
                </button>

                <button
                  type="button"
                  className={activeTab === "categories" ? "console-nav-item is-active" : "console-nav-item"}
                  onClick={() => switchTab("categories")}
                >
                  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                    <path
                      d="M3.5 6A1.5 1.5 0 0 1 5 4.5h3.2l1.6 1.8H15A1.5 1.5 0 0 1 16.5 7.8v6.7A1.5 1.5 0 0 1 15 16H5a1.5 1.5 0 0 1-1.5-1.5V6Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>管理分类</span>
                  <em className="console-nav-badge">{stats.totalCategories}</em>
                </button>

                <button
                  type="button"
                  className={activeTab === "sites" ? "console-nav-item is-active" : "console-nav-item"}
                  onClick={() => switchTab("sites")}
                >
                  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                    <circle cx="10" cy="10" r="6.8" stroke="currentColor" strokeWidth="1.6" />
                    <path
                      d="M3.5 10h13M10 3.2c1.9 2 2.9 4.3 2.9 6.8S11.9 14.8 10 16.8C8.1 14.8 7.1 12.5 7.1 10S8.1 5.2 10 3.2Z"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                  </svg>
                  <span>管理网站</span>
                  <em className="console-nav-badge">{siteDirectory?.sites.length ?? 0}</em>
                </button>

                <button
                  type="button"
                  className={activeTab === "donations" ? "console-nav-item is-active" : "console-nav-item"}
                  onClick={() => switchTab("donations")}
                >
                  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
                    <path
                      d="M4 8.5h12v7A1.5 1.5 0 0 1 14.5 17h-9A1.5 1.5 0 0 1 4 15.5v-7ZM3 6h14v2.5H3V6Zm7-2.5V17"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>邀请捐赠</span>
                  {pendingDonationsCount > 0 ? (
                    <em className="console-nav-badge is-alert">{pendingDonationsCount}</em>
                  ) : (
                    <em className="console-nav-badge">{donations.length}</em>
                  )}
                </button>
              </nav>

              <div className="console-side-tools">
                <p className="console-side-label">数据维护</p>
                <div className="console-tool-grid">
                  <button
                    type="button"
                    className="console-tool-btn"
                    onClick={() => void onExport()}
                    disabled={busy}
                  >
                    导出 JSON
                  </button>
                  <button
                    type="button"
                    className="console-tool-btn"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy}
                  >
                    导入 JSON
                  </button>
                  <button
                    type="button"
                    className="console-tool-btn"
                    onClick={() => void onReset()}
                    disabled={busy}
                  >
                    恢复初始
                  </button>
                  <button
                    type="button"
                    className="console-tool-btn is-danger"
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
              </div>
            </aside>

            {/* 右侧主工作区 */}
            <div className="console-main">
              {meta.warning ? <p className="warning console-banner">{meta.warning}</p> : null}
              {error ? <p className="form-error console-banner">{error}</p> : null}
              {notice ? <p className="form-ok console-banner">{notice}</p> : null}

              {/* ── 视图 1：概览统计 ── */}
              {activeTab === "overview" ? (
                <section className="console-section" aria-label="控制台概览统计">
                  <div className="console-section-head">
                    <div>
                      <p className="kicker">DASHBOARD · 目录概览</p>
                      <h1 className="section-title">运行状态与收录统计</h1>
                      <p className="status">
                        {storageText(meta.storage, meta.persistent)} · 更新于{" "}
                        {formatSubmissionTime(catalog.updatedAt)}
                      </p>
                    </div>
                    <div className="admin-actions">
                      {submissionCounts.pending > 0 ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => {
                            setSubmissionFilter("pending");
                            switchTab("submissions");
                          }}
                        >
                          处理 {submissionCounts.pending} 条待审 →
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busy || catalog.categories.length === 0}
                        onClick={() => openNewSoftwareModal()}
                      >
                        + 新增软件
                      </button>
                    </div>
                  </div>

                  {/* 6 张 KPI 卡片 */}
                  <div className="kpi-grid">
                    <button
                      type="button"
                      className="kpi-card"
                      onClick={() => {
                        setCategoryFilter("all");
                        setStatusFilter("all");
                        switchTab("software");
                      }}
                    >
                      <span className="kpi-label">精选软件</span>
                      <strong className="kpi-value">{stats.realSoftwareCount}</strong>
                      <span className="kpi-sub">
                        覆盖 {stats.enabledCategories} 个软件场景分类
                      </span>
                    </button>

                    <button
                      type="button"
                      className="kpi-card"
                      onClick={() => switchTab("sites")}
                    >
                      <span className="kpi-label">独立网站库</span>
                      <strong className="kpi-value">{siteDirectory?.sites.length ?? 0}</strong>
                      <span className="kpi-sub">
                        {siteDirectory?.categories.length ?? 0} 个网站分类 · 含 AFF 与论坛
                      </span>
                    </button>

                    <button
                      type="button"
                      className={
                        submissionCounts.pending + pendingDonationsCount > 0
                          ? "kpi-card is-highlight"
                          : "kpi-card"
                      }
                      onClick={() => {
                        if (submissionCounts.pending === 0 && pendingDonationsCount > 0) {
                          switchTab("donations");
                        } else {
                          setSubmissionFilter("pending");
                          switchTab("submissions");
                        }
                      }}
                    >
                      <span className="kpi-label">待审核队列</span>
                      <strong className="kpi-value">
                        {submissionCounts.pending + pendingDonationsCount}
                      </strong>
                      <span className="kpi-sub">
                        软件投稿 {submissionCounts.pending} · 邀请捐赠 {pendingDonationsCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="kpi-card"
                      onClick={() => switchTab("categories")}
                    >
                      <span className="kpi-label">启用分类</span>
                      <strong className="kpi-value">
                        {stats.enabledCategories}
                        <small>/{stats.totalCategories}</small>
                      </strong>
                      <span className="kpi-sub">前台可见场景目录</span>
                    </button>

                    <button
                      type="button"
                      className="kpi-card"
                      onClick={() => {
                        setCategoryFilter("all");
                        setStatusFilter(stats.coverPct < 100 ? "no-cover" : "all");
                        switchTab("software");
                      }}
                    >
                      <span className="kpi-label">实景封面覆盖</span>
                      <strong className="kpi-value">
                        {stats.coverPct}
                        <small>%</small>
                      </strong>
                      <span className="kpi-sub">
                        {stats.withCover} / {stats.totalEntries} 条已有封面
                      </span>
                    </button>

                    <div className="kpi-card is-static">
                      <span className="kpi-label">推荐栏目</span>
                      <strong className="kpi-value">{stats.editorPicks + stats.hotPicks}</strong>
                      <span className="kpi-sub">
                        编辑精选 {stats.editorPicks} · 热门 {stats.hotPicks}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="kpi-card"
                      onClick={() => {
                        setCategoryFilter("all");
                        setStatusFilter(stats.disabledEntries > 0 ? "disabled" : "enabled");
                        switchTab("software");
                      }}
                    >
                      <span className="kpi-label">上架状态</span>
                      <strong className="kpi-value">{stats.enabledEntries}</strong>
                      <span className="kpi-sub">
                        {stats.disabledEntries > 0
                          ? `另有 ${stats.disabledEntries} 条已下架`
                          : "全部条目均为上架状态"}
                      </span>
                    </button>
                  </div>

                  {/* 统计图表区 */}
                  <div className="charts-grid">
                    {/* 图表 1：各场景分类分布横向柱图 */}
                    <article className="chart-card chart-card-wide">
                      <div className="chart-card-head">
                        <div>
                          <h2>场景分类收录分布</h2>
                          <p>点击任意分类条可直达「管理软件」并按该分类筛选</p>
                        </div>
                        <span className="chart-total">{stats.totalEntries} 条总收录</span>
                      </div>
                      <div className="bar-chart">
                        {stats.categoryBars.map((bar) => {
                          const pct = Math.round((bar.count / stats.maxCatCount) * 100);
                          return (
                            <button
                              key={bar.id}
                              type="button"
                              className={bar.enabled ? "bar-row" : "bar-row is-dim"}
                              onClick={() => jumpToCategorySoftware(bar.id)}
                            >
                              <span className="bar-name">
                                {bar.name}
                                {bar.isNav ? <em>不计软件数</em> : null}
                              </span>
                              <span className="bar-track" aria-hidden="true">
                                <span
                                  className={bar.isNav ? "bar-fill is-muted" : "bar-fill"}
                                  style={{ width: `${Math.max(4, pct)}%` }}
                                />
                              </span>
                              <span className="bar-num">{bar.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    </article>

                    {/* 图表 2：下载来源环形图 */}
                    <article className="chart-card">
                      <div className="chart-card-head">
                        <div>
                          <h2>下载源类型占比</h2>
                          <p>官方页面、开源发布与直链分布</p>
                        </div>
                      </div>
                      <SourceDonut total={stats.totalEntries} segments={stats.sources} />
                    </article>

                    {/* 图表 3：属性标签分布 */}
                    <article className="chart-card">
                      <div className="chart-card-head">
                        <div>
                          <h2>属性标签分布</h2>
                          <p>开源、免费、便携与装机必备统计</p>
                        </div>
                      </div>
                      <div className="bar-chart is-compact">
                        {stats.tagCounts.map((item) => {
                          const pct = Math.round((item.count / stats.maxTagCount) * 100);
                          const share =
                            stats.totalEntries > 0
                              ? Math.round((item.count / stats.totalEntries) * 100)
                              : 0;
                          return (
                            <div key={item.tag} className="bar-row is-static">
                              <span className="bar-name">{item.tag}</span>
                              <span className="bar-track" aria-hidden="true">
                                <span
                                  className="bar-fill is-alt"
                                  style={{ width: `${Math.max(4, pct)}%` }}
                                />
                              </span>
                              <span className="bar-num">
                                {item.count} <small>({share}%)</small>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  </div>
                </section>
              ) : null}

              {/* ── 视图 2：投稿审核 ── */}
              {activeTab === "submissions" ? (
                <section className="console-section" aria-label="投稿审核">
                  <div className="console-section-head">
                    <div>
                      <p className="kicker">SUBMISSION REVIEW · 社区推荐</p>
                      <div className="review-head-title">
                        <h1 className="section-title">投稿审核</h1>
                        {submissionCounts.pending > 0 ? (
                          <span className="pending-badge">{submissionCounts.pending} 待审核</span>
                        ) : null}
                      </div>
                      <p className="status">
                        核验官方下载源后可直接通过，或点击「编辑并上架」上传截图与补全信息。
                      </p>
                    </div>
                    <div className="panel-tools">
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

                  <div className="panel">
                    <div className="review-toolbar">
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
                            className={
                              submissionFilter === key ? "review-tab is-active" : "review-tab"
                            }
                            onClick={() => setSubmissionFilter(key)}
                          >
                            {label}
                          </button>
                        ))}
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
                  </div>
                </section>
              ) : null}

              {/* ── 视图 3：管理软件 ── */}
              {activeTab === "software" ? (
                <section className="console-section" aria-label="管理软件">
                  <div className="console-section-head">
                    <div>
                      <p className="kicker">SOFTWARE CATALOG · 条目维护</p>
                      <h1 className="section-title">管理软件</h1>
                      <p className="status">
                        当前匹配 {visibleSoftware.length} 条（精选软件 {stats.realSoftwareCount} 款
                        · 导航与合集 {stats.navCount} 项）
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={busy || catalog.categories.length === 0}
                      onClick={() => openNewSoftwareModal(categoryFilter)}
                    >
                      + 新增软件
                    </button>
                  </div>

                  <div className="panel">
                    <div className="console-filter-bar">
                      <input
                        className="console-search-input"
                        value={filter}
                        onChange={(event) => setFilter(event.target.value)}
                        placeholder="搜索软件名、Slug、简介或域名…"
                        aria-label="筛选软件"
                      />
                      <select
                        value={categoryFilter}
                        onChange={(event) => setCategoryFilter(event.target.value)}
                        aria-label="按分类筛选"
                      >
                        <option value="all">全部分类（{sortedCategories.length}）</option>
                        {sortedCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={statusFilter}
                        onChange={(event) =>
                          setStatusFilter(event.target.value as SoftwareStatusFilter)
                        }
                        aria-label="按状态筛选"
                      >
                        <option value="all">全部状态</option>
                        <option value="enabled">仅已上架</option>
                        <option value="disabled">仅已下架</option>
                        <option value="no-cover">缺少封面截图</option>
                      </select>
                      {filter || categoryFilter !== "all" || statusFilter !== "all" ? (
                        <button
                          type="button"
                          className="text-btn"
                          onClick={() => {
                            setFilter("");
                            setCategoryFilter("all");
                            setStatusFilter("all");
                          }}
                        >
                          重置筛选
                        </button>
                      ) : null}
                    </div>

                    {visibleSoftware.length === 0 ? (
                      <p className="review-empty">没有符合当前筛选条件的软件条目。</p>
                    ) : (
                      <div className="admin-list">
                        {visibleSoftware.map((item) => {
                          const categoryName =
                            catalog.categories.find((category) => category.id === item.categoryId)
                              ?.name ?? "未分类";
                          return (
                            <article
                              key={item.id}
                              className={item.enabled ? "admin-row" : "admin-row off"}
                            >
                              <div className="admin-software">
                                {item.cover ? (
                                  <img
                                    className="admin-cover-thumb"
                                    src={item.cover}
                                    alt=""
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="admin-cover-thumb is-empty" aria-hidden="true">
                                    无图
                                  </div>
                                )}
                                <div className="icon-plate tiny">
                                  <Icon src={item.icon} name={item.name} />
                                </div>
                                <div className="admin-software-copy">
                                  <strong>{item.name}</strong>
                                  <p>
                                    {categoryName} · {item.slug} · 排序 {item.sort}
                                    {[item.recommendation, ...(item.tags ?? [])]
                                      .filter(Boolean)
                                      .map((value) => ` · ${value}`)}
                                  </p>
                                </div>
                              </div>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="text-btn"
                                  onClick={() => void toggleSoftware(item)}
                                >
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
                                <button
                                  type="button"
                                  className="text-btn danger"
                                  onClick={() => void removeSoftware(item)}
                                >
                                  删除
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              ) : null}

              {/* ── 视图 4：管理分类 ── */}
              {activeTab === "categories" ? (
                <section className="console-section" aria-label="管理分类">
                  <div className="console-section-head">
                    <div>
                      <p className="kicker">CATEGORY DIRECTORY · 场景分组</p>
                      <h1 className="section-title">管理分类</h1>
                      <p className="status">
                        共 {stats.totalCategories} 个分类，已启用 {stats.enabledCategories} 个
                      </p>
                    </div>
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

                  <div className="category-manage-grid">
                    {sortedCategories.map((category) => {
                      const count = catalog.software.filter(
                        (s) => s.categoryId === category.id,
                      ).length;
                      const isNav = NON_SOFTWARE_CATEGORY_IDS.has(category.id);
                      return (
                        <article
                          key={category.id}
                          className={
                            category.enabled ? "category-manage-card" : "category-manage-card off"
                          }
                        >
                          <div className="category-manage-top">
                            <div>
                              <strong>{category.name}</strong>
                              <span className="category-slug-meta">
                                {category.slug} · 排序 {category.sort}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="category-count-pill"
                              onClick={() => jumpToCategorySoftware(category.id)}
                              title="查看该分类下条目"
                            >
                              {count} {isNav ? "项" : "款"} →
                            </button>
                          </div>
                          <p className="category-manage-desc">
                            {category.description || "暂无分类简介"}
                          </p>
                          <div className="category-manage-foot">
                            <span
                              className={
                                category.enabled
                                  ? "review-status-pill is-approved"
                                  : "review-status-pill is-rejected"
                              }
                            >
                              {category.enabled ? "前台显示" : "已隐藏"}
                            </span>
                            <div className="row-actions">
                              <button
                                type="button"
                                className="text-btn"
                                onClick={() => void toggleCategory(category)}
                              >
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
                              <button
                                type="button"
                                className="text-btn danger"
                                onClick={() => void removeCategory(category)}
                              >
                                删除
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {/* ── 视图 5：管理网站库 ── */}
              {activeTab === "sites" && siteDirectory ? (
                <AdminSitesManager
                  directory={siteDirectory}
                  busy={busy}
                  onSaveDirectory={persistSiteDirectory}
                  onResetDirectory={resetSiteDirectory}
                  onError={setError}
                />
              ) : null}

              {/* ── 视图 6：邀请捐赠审核 ── */}
              {activeTab === "donations" ? (
                <AdminDonationsPanel
                  donations={donations}
                  busy={busy}
                  onRefresh={refreshDonations}
                  onApprove={approveDonation}
                  onReject={rejectDonation}
                  onDelete={removeDonation}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </main>
      <Footer
        totalSoftware={countSoftware(catalog?.software)}
        totalCategories={catalog?.categories.length ?? 0}
      />

      {categoryDraft ? (
        <Modal
          title={categoryDraft.creating ? "新增分类" : "编辑分类"}
          onClose={() => setCategoryDraft(null)}
        >
          <form className="stack" onSubmit={(event) => void saveCategory(event)}>
            <label>
              名称
              <input
                value={categoryDraft.name}
                onChange={(event) =>
                  setCategoryDraft({ ...categoryDraft, name: event.target.value })
                }
                required
              />
            </label>
            <label>
              Slug
              <input
                value={categoryDraft.slug}
                onChange={(event) =>
                  setCategoryDraft({ ...categoryDraft, slug: event.target.value })
                }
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
                onChange={(event) =>
                  setCategoryDraft({ ...categoryDraft, sort: event.target.value })
                }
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
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setCategoryDraft(null)}
              >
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
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, name: event.target.value })
                }
                required
              />
            </label>
            <label>
              Slug
              <input
                value={softwareDraft.slug}
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, slug: event.target.value })
                }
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
                {sortedCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="admin-tags">
              <legend>软件标签</legend>
              {TAGS.map((tag) => (
                <label className="check" key={tag}>
                  <input
                    type="checkbox"
                    checked={softwareDraft.tags.includes(tag)}
                    onChange={(event) =>
                      setSoftwareDraft({
                        ...softwareDraft,
                        tags: event.target.checked
                          ? [...softwareDraft.tags, tag]
                          : softwareDraft.tags.filter((value) => value !== tag),
                      })
                    }
                  />
                  {tag}
                </label>
              ))}
            </fieldset>
            <label>
              首页推荐
              <select
                value={softwareDraft.recommendation ?? ""}
                onChange={(event) =>
                  setSoftwareDraft({
                    ...softwareDraft,
                    recommendation: RECOMMENDATIONS.find((value) => value === event.target.value),
                  })
                }
              >
                <option value="">不推荐</option>
                {RECOMMENDATIONS.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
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
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, homepage: event.target.value })
                }
              />
            </label>

            {/* 图标地址 + 一键 a.favicon.im 获取 */}
            <div className="media-field-group">
              <div className="media-field-head">
                <span>图标地址（留空默认用 a.favicon.im）</span>
                <button
                  type="button"
                  className="text-btn"
                  onClick={autoFillIcon}
                >
                  自动获取图标
                </button>
              </div>
              <div className="icon-input-row">
                <div className="icon-plate tiny">
                  <Icon
                    src={
                      softwareDraft.icon ||
                      faviconImUrl(softwareDraft.homepage || softwareDraft.downloadUrl)
                    }
                    name={softwareDraft.name || "S"}
                  />
                </div>
                <input
                  value={softwareDraft.icon}
                  onChange={(event) =>
                    setSoftwareDraft({ ...softwareDraft, icon: event.target.value })
                  }
                  placeholder="https://a.favicon.im/example.com 或 /icons/..."
                />
              </div>
            </div>

            {/* 封面截图 + 本地上传压缩 WebP + 实时预览 */}
            <div className="media-field-group">
              <div className="media-field-head">
                <span>封面截图（16:9，可选）</span>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={uploadingCover || busy}
                    onClick={() => coverInputRef.current?.click()}
                  >
                    {uploadingCover ? "压缩上传中…" : "上传本地截图"}
                  </button>
                  {softwareDraft.cover ? (
                    <button
                      type="button"
                      className="text-btn danger"
                      onClick={() => setSoftwareDraft({ ...softwareDraft, cover: "" })}
                    >
                      清空
                    </button>
                  ) : null}
                </div>
              </div>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void onUploadCoverFile(file);
                }}
              />
              <input
                value={softwareDraft.cover}
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, cover: event.target.value })
                }
                placeholder="上传自动填入 /api/covers/... 或手填 https:// 截图链接"
              />
              {softwareDraft.cover ? (
                <div className="modal-cover-preview">
                  <img src={softwareDraft.cover} alt="封面截图预览" />
                </div>
              ) : null}
            </div>

            <label>
              排序
              <input
                inputMode="numeric"
                value={softwareDraft.sort}
                onChange={(event) =>
                  setSoftwareDraft({ ...softwareDraft, sort: event.target.value })
                }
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
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setSoftwareDraft(null)}
              >
                取消
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy || uploadingCover}
              >
                {softwareDraft.reviewSubmissionId ? "通过并上架" : "保存软件"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

function SourceDonut({
  total,
  segments,
}: {
  total: number;
  segments: Array<{ key: string; label: string; count: number; color: string }>;
}) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="donut-wrap">
      <div className="donut-svg-box">
        <svg viewBox="0 0 140 140" width="140" height="140" aria-hidden="true">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="var(--surface)"
            strokeWidth="16"
          />
          {total > 0
            ? segments.map((seg) => {
                const length = (seg.count / total) * circumference;
                const dashArray = `${length} ${Math.max(0, circumference - length)}`;
                const currentOffset = offset;
                offset += length;
                if (seg.count === 0) return null;
                return (
                  <circle
                    key={seg.key}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={dashArray}
                    strokeDashoffset={-currentOffset}
                    transform="rotate(-90 70 70)"
                  />
                );
              })
            : null}
        </svg>
        <div className="donut-center">
          <strong>{total}</strong>
          <span>全部条目</span>
        </div>
      </div>

      <ul className="donut-legend">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <li key={seg.key}>
              <span className="donut-dot" style={{ background: seg.color }} />
              <span className="donut-label">{seg.label}</span>
              <strong>{seg.count}</strong>
              <small>{pct}%</small>
            </li>
          );
        })}
      </ul>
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
  return values.length === 0 ? 10 : Math.max(...values) + 10;
}

function uniqueId(base: string, existing: string[]): string {
  if (!existing.includes(base)) return base;
  let index = 2;
  while (existing.includes(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

function storageShortLabel(storage: StorageKind, persistent: boolean): string {
  if (storage === "kv") return "Cloudflare KV";
  if (storage === "file") return "本地文件存储";
  return persistent ? "等待首次写入" : "只读种子模式";
}

function storageText(storage: StorageKind, persistent: boolean): string {
  if (storage === "kv") return "当前读取 Cloudflare KV，修改与上传截图会持久保存";
  if (storage === "file") return "当前读取本地开发文件 .data/，修改会写入本地目录";
  if (persistent) return "当前展示仓库初始目录，首次保存或审核上架后将写入存储";
  return "当前未绑定持久化存储，展示仓库初始目录，修改无法保存";
}
