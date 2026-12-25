import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { slugify } from "../../shared/catalog";
import {
  extractSiteDomain,
  siteIconUrl,
  type DonationStatus,
  type SiteCategory,
  type SiteDirectory,
  type SiteDonation,
  type SiteEntry,
  type SitePricingType,
  type SiteStatus,
} from "../../shared/sites";
import { faviconImUrl } from "../lib/imageUpload";
import { Icon } from "./Icon";

type SiteDraft = {
  creating: boolean;
  id: string;
  categoryId: string;
  name: string;
  url: string;
  domain: string;
  icon: string;
  pricingType: SitePricingType;
  badge: string;
  featured: boolean;
  sortOrder: string;
  status: SiteStatus;
  visible: boolean;
  allowDonation: boolean;
  summary: string;
  ctaText: string;
  welfare: string;
  quotaSummary: string;
  quotaNote: string;
  promoCode: string;
  requireKyc: boolean;
  registrationMode: string;
  modelsText: string;
  tagsText: string;
  rulesTitle: string;
  rulesText: string;
};

type SiteCatDraft = {
  creating: boolean;
  id: string;
  name: string;
  slug: string;
  icon: string;
  description: string;
  sortOrder: string;
  visible: boolean;
};

export function AdminSitesManager({
  directory,
  busy,
  onSaveDirectory,
  onResetDirectory,
  onError,
}: {
  directory: SiteDirectory;
  busy: boolean;
  onSaveDirectory: (next: SiteDirectory, successMsg: string) => Promise<boolean>;
  onResetDirectory: () => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [siteDraft, setSiteDraft] = useState<SiteDraft | null>(null);
  const [catDraft, setCatDraft] = useState<SiteCatDraft | null>(null);

  const sortedCategories = useMemo(
    () =>
      directory.categories.toSorted(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN"),
      ),
    [directory.categories],
  );

  const visibleSites = useMemo(() => {
    const kw = query.trim().toLowerCase();
    return directory.sites
      .toSorted(
        (a, b) =>
          Number(b.featured) - Number(a.featured) ||
          a.sortOrder - b.sortOrder ||
          a.name.localeCompare(b.name, "zh-CN"),
      )
      .filter((site) => {
        if (catFilter !== "all" && site.categoryId !== catFilter) return false;
        if (!kw) return true;
        return [site.name, site.domain, site.summary, site.promoCode, ...site.tags, ...site.models]
          .join(" ")
          .toLowerCase()
          .includes(kw);
      });
  }, [directory.sites, query, catFilter]);

  function openNewSite() {
    const targetCat = catFilter !== "all" ? catFilter : (sortedCategories[0]?.id ?? "other");
    const sorts = directory.sites
      .filter((s) => s.categoryId === targetCat)
      .map((s) => s.sortOrder);
    const nextOrder = sorts.length > 0 ? Math.max(...sorts) + 1 : 1;
    setSiteDraft({
      creating: true,
      id: "",
      categoryId: targetCat,
      name: "",
      url: "",
      domain: "",
      icon: "",
      pricingType: "free",
      badge: "免费公益",
      featured: false,
      sortOrder: String(nextOrder),
      status: "active",
      visible: true,
      allowDonation: false,
      summary: "",
      ctaText: "访问站点",
      welfare: "",
      quotaSummary: "",
      quotaNote: "",
      promoCode: "",
      requireKyc: false,
      registrationMode: "",
      modelsText: "",
      tagsText: "",
      rulesTitle: "使用说明",
      rulesText: "",
    });
  }

  function openEditSite(site: SiteEntry) {
    setSiteDraft({
      creating: false,
      id: site.id,
      categoryId: site.categoryId,
      name: site.name,
      url: site.url,
      domain: site.domain,
      icon: site.icon ?? "",
      pricingType: site.pricingType,
      badge: site.badge,
      featured: site.featured,
      sortOrder: String(site.sortOrder),
      status: site.status,
      visible: site.visible,
      allowDonation: site.allowDonation,
      summary: site.summary,
      ctaText: site.ctaText,
      welfare: site.welfare,
      quotaSummary: site.quotaSummary,
      quotaNote: site.quotaNote,
      promoCode: site.promoCode,
      requireKyc: site.requireKyc,
      registrationMode: site.registrationMode,
      modelsText: site.models.join(", "),
      tagsText: site.tags.join(", "),
      rulesTitle: site.rulesTitle,
      rulesText: site.rules.join("\n"),
    });
  }

  async function saveSite(event: FormEvent) {
    event.preventDefault();
    if (!siteDraft) return;
    const name = siteDraft.name.trim();
    const url = siteDraft.url.trim();
    const sortOrder = Number(siteDraft.sortOrder);
    if (!name || !url || !Number.isFinite(sortOrder)) {
      onError("请填写站点名称、有效链接和排序数字。");
      return;
    }
    const domain = extractSiteDomain(url, siteDraft.domain);
    const id = siteDraft.creating
      ? uniqueSiteId(
          slugify(name) || slugify(domain.split(".")[0] ?? "") || "site",
          directory.sites.map((s) => s.id),
        )
      : siteDraft.id;
    const icon = siteDraft.icon.trim() || faviconImUrl(url);
    const nextEntry: SiteEntry = {
      id,
      categoryId: siteDraft.categoryId,
      name,
      domain,
      avatar: name.slice(0, 1).toUpperCase(),
      ...(icon ? { icon } : {}),
      pricingType: siteDraft.pricingType,
      badge: siteDraft.badge.trim() || "免费公益",
      featured: siteDraft.featured,
      sortOrder,
      status: siteDraft.status,
      visible: siteDraft.visible,
      allowDonation: siteDraft.allowDonation,
      summary: siteDraft.summary.trim(),
      url,
      ctaText: siteDraft.ctaText.trim() || "访问站点",
      welfare: siteDraft.welfare.trim(),
      quotaSummary: siteDraft.quotaSummary.trim(),
      quotaNote: siteDraft.quotaNote.trim(),
      promoCode: siteDraft.promoCode.trim(),
      requireKyc: siteDraft.requireKyc,
      registrationMode: siteDraft.registrationMode.trim(),
      models: splitList(siteDraft.modelsText),
      tags: splitList(siteDraft.tagsText),
      rulesTitle: siteDraft.rulesTitle.trim() || "使用说明",
      rules: siteDraft.rulesText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      createdAt: siteDraft.creating
        ? new Date().toISOString().slice(0, 10)
        : (directory.sites.find((s) => s.id === id)?.createdAt ??
          new Date().toISOString().slice(0, 10)),
    };

    const nextSites = siteDraft.creating
      ? [...directory.sites, nextEntry]
      : directory.sites.map((s) => (s.id === id ? nextEntry : s));
    const ok = await onSaveDirectory(
      { ...directory, sites: nextSites },
      siteDraft.creating ? `已新增网站「${name}」` : `已更新网站「${name}」`,
    );
    if (ok) setSiteDraft(null);
  }

  async function saveCategory(event: FormEvent) {
    event.preventDefault();
    if (!catDraft) return;
    const name = catDraft.name.trim();
    const slug = slugify(catDraft.slug || name);
    const sortOrder = Number(catDraft.sortOrder);
    if (!name || !slug || !Number.isFinite(sortOrder)) {
      onError("请填写分类名称、合法 Slug 和排序数字。");
      return;
    }
    const id = catDraft.creating ? slug : catDraft.id;
    if (directory.categories.some((c) => c.id !== catDraft.id && (c.id === id || c.slug === slug))) {
      onError("网站分类 Slug 已存在。");
      return;
    }
    const nextCat: SiteCategory = {
      id,
      name,
      slug,
      icon: catDraft.icon.trim() || "🌐",
      description: catDraft.description.trim(),
      sortOrder,
      visible: catDraft.visible,
    };
    const nextCats = catDraft.creating
      ? [...directory.categories, nextCat]
      : directory.categories.map((c) => (c.id === id ? nextCat : c));
    const ok = await onSaveDirectory(
      { ...directory, categories: nextCats },
      catDraft.creating ? "已新增网站分类" : "已更新网站分类",
    );
    if (ok) setCatDraft(null);
  }

  async function removeSite(site: SiteEntry) {
    if (!window.confirm(`删除网站「${site.name}」？`)) return;
    await onSaveDirectory(
      { ...directory, sites: directory.sites.filter((s) => s.id !== site.id) },
      `已删除「${site.name}」`,
    );
  }

  async function toggleSiteField(site: SiteEntry, field: "visible" | "featured") {
    await onSaveDirectory(
      {
        ...directory,
        sites: directory.sites.map((s) =>
          s.id === site.id ? { ...s, [field]: !s[field] } : s,
        ),
      },
      field === "featured"
        ? site.featured
          ? "已取消置顶"
          : "已置顶"
        : site.visible
          ? "已隐藏站点"
          : "已显示站点",
    );
  }

  return (
    <section className="console-section" aria-label="管理网站库">
      <div className="console-section-head">
        <div>
          <p className="kicker">SITES DIRECTORY · 独立网站库</p>
          <h1 className="section-title">管理网站库</h1>
          <p className="status">
            共 {directory.categories.length} 个网站分类、{directory.sites.length} 个收录站点
          </p>
        </div>
        <div className="admin-actions">
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={busy}
            onClick={() => void onResetDirectory()}
          >
            重置网站初始数据
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={busy}
            onClick={() =>
              setCatDraft({
                creating: true,
                id: "",
                name: "",
                slug: "",
                icon: "🌐",
                description: "",
                sortOrder: String(sortedCategories.length + 1),
                visible: true,
              })
            }
          >
            + 网站分类
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={busy}
            onClick={openNewSite}
          >
            + 新增网站
          </button>
        </div>
      </div>

      {/* 网站分类快捷条 */}
      <div className="panel">
        <div className="site-admin-cats">
          <button
            type="button"
            className={catFilter === "all" ? "site-cat-pill is-active" : "site-cat-pill"}
            onClick={() => setCatFilter("all")}
          >
            全部 <em>{directory.sites.length}</em>
          </button>
          {sortedCategories.map((cat) => {
            const count = directory.sites.filter((s) => s.categoryId === cat.id).length;
            return (
              <div key={cat.id} className="site-admin-cat-chip">
                <button
                  type="button"
                  className={catFilter === cat.id ? "site-cat-pill is-active" : "site-cat-pill"}
                  onClick={() => setCatFilter(cat.id)}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.name}</span>
                  <em>{count}</em>
                </button>
                <button
                  type="button"
                  className="text-btn"
                  title="编辑该分类"
                  onClick={() =>
                    setCatDraft({
                      creating: false,
                      id: cat.id,
                      name: cat.name,
                      slug: cat.slug,
                      icon: cat.icon,
                      description: cat.description,
                      sortOrder: String(cat.sortOrder),
                      visible: cat.visible,
                    })
                  }
                >
                  改
                </button>
              </div>
            );
          })}
        </div>

        <div className="console-filter-bar">
          <input
            className="console-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索网站名、域名、推广码、模型或标签…"
            aria-label="搜索网站"
          />
          {query || catFilter !== "all" ? (
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                setQuery("");
                setCatFilter("all");
              }}
            >
              重置筛选
            </button>
          ) : null}
        </div>

        {visibleSites.length === 0 ? (
          <p className="review-empty">该分类或搜索条件下暂无网站。</p>
        ) : (
          <div className="admin-list">
            {visibleSites.map((site) => {
              const catName =
                directory.categories.find((c) => c.id === site.categoryId)?.name ?? site.categoryId;
              return (
                <article key={site.id} className={site.visible ? "admin-row" : "admin-row off"}>
                  <div className="admin-software">
                    <div className="icon-plate tiny">
                      <Icon src={siteIconUrl(site)} name={site.avatar || site.name} />
                    </div>
                    <div className="admin-software-copy">
                      <div className="review-title-line">
                        <strong>{site.name}</strong>
                        {site.featured ? <span className="site-pin-tag">置顶</span> : null}
                        <span className={`site-badge is-${site.pricingType}`}>{site.badge}</span>
                        {site.allowDonation ? (
                          <span className="review-status-pill is-pending">开放捐赠</span>
                        ) : null}
                      </div>
                      <p>
                        {catName} · {site.domain} · 排序 {site.sortOrder}
                        {site.promoCode ? ` · 推广码 ${site.promoCode}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => void toggleSiteField(site, "featured")}
                    >
                      {site.featured ? "取消置顶" : "置顶"}
                    </button>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => void toggleSiteField(site, "visible")}
                    >
                      {site.visible ? "隐藏" : "显示"}
                    </button>
                    <button type="button" className="text-btn" onClick={() => openEditSite(site)}>
                      编辑
                    </button>
                    <button
                      type="button"
                      className="text-btn danger"
                      onClick={() => void removeSite(site)}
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

      {/* 网站编辑弹窗 */}
      {siteDraft ? (
        <DialogBox
          title={siteDraft.creating ? "新增网站" : "编辑网站"}
          onClose={() => setSiteDraft(null)}
        >
          <form className="stack" onSubmit={(e) => void saveSite(e)}>
            <label>
              站点名称 *
              <input
                value={siteDraft.name}
                onChange={(e) => setSiteDraft({ ...siteDraft, name: e.target.value })}
                required
              />
            </label>
            <label>
              跳转链接（含 AFF 参数）*
              <input
                value={siteDraft.url}
                onChange={(e) => setSiteDraft({ ...siteDraft, url: e.target.value })}
                placeholder="https://..."
                required
              />
            </label>
            <label>
              所属分类
              <select
                value={siteDraft.categoryId}
                onChange={(e) => setSiteDraft({ ...siteDraft, categoryId: e.target.value })}
              >
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="two-col-fields">
              <label>
                收费类型
                <select
                  value={siteDraft.pricingType}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, pricingType: e.target.value as SitePricingType })
                  }
                >
                  <option value="free">免费公益</option>
                  <option value="freemium">混合 / 积分</option>
                  <option value="paid">付费</option>
                </select>
              </label>
              <label>
                徽章文字
                <input
                  value={siteDraft.badge}
                  onChange={(e) => setSiteDraft({ ...siteDraft, badge: e.target.value })}
                  placeholder="免费公益 / 技术社区"
                />
              </label>
            </div>
            <label>
              站点简介
              <textarea
                rows={2}
                value={siteDraft.summary}
                onChange={(e) => setSiteDraft({ ...siteDraft, summary: e.target.value })}
              />
            </label>
            <label>
              额度 / 福利摘要
              <input
                value={siteDraft.quotaSummary}
                onChange={(e) => setSiteDraft({ ...siteDraft, quotaSummary: e.target.value })}
                placeholder="例如：每日签到 $25 · 仅限 LinuxDo"
              />
            </label>
            <div className="two-col-fields">
              <label>
                注册要求
                <input
                  value={siteDraft.registrationMode}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, registrationMode: e.target.value })
                  }
                  placeholder="例如：GitHub / LinuxDo 登录"
                />
              </label>
              <label>
                推广码 / 邀请码
                <input
                  value={siteDraft.promoCode}
                  onChange={(e) => setSiteDraft({ ...siteDraft, promoCode: e.target.value })}
                />
              </label>
            </div>
            <div className="two-col-fields">
              <label>
                支持模型（逗号分隔）
                <input
                  value={siteDraft.modelsText}
                  onChange={(e) => setSiteDraft({ ...siteDraft, modelsText: e.target.value })}
                  placeholder="Claude, GPT, Gemini"
                />
              </label>
              <label>
                属性标签（逗号分隔）
                <input
                  value={siteDraft.tagsText}
                  onChange={(e) => setSiteDraft({ ...siteDraft, tagsText: e.target.value })}
                  placeholder="每日签到, Sub2API"
                />
              </label>
            </div>
            <label>
              规则与说明（每行一条）
              <textarea
                rows={3}
                value={siteDraft.rulesText}
                onChange={(e) => setSiteDraft({ ...siteDraft, rulesText: e.target.value })}
              />
            </label>
            <div className="media-field-group">
              <div className="media-field-head">
                <span>图标地址（默认走 a.favicon.im）</span>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    const icon = faviconImUrl(siteDraft.url);
                    if (icon) setSiteDraft({ ...siteDraft, icon });
                  }}
                >
                  自动获取
                </button>
              </div>
              <input
                value={siteDraft.icon}
                onChange={(e) => setSiteDraft({ ...siteDraft, icon: e.target.value })}
                placeholder="https://a.favicon.im/example.com"
              />
            </div>
            <div className="two-col-fields">
              <label>
                排序（越小越前）
                <input
                  inputMode="numeric"
                  value={siteDraft.sortOrder}
                  onChange={(e) => setSiteDraft({ ...siteDraft, sortOrder: e.target.value })}
                />
              </label>
              <label>
                按钮文案
                <input
                  value={siteDraft.ctaText}
                  onChange={(e) => setSiteDraft({ ...siteDraft, ctaText: e.target.value })}
                />
              </label>
            </div>
            <div className="admin-tags">
              <label className="check">
                <input
                  type="checkbox"
                  checked={siteDraft.featured}
                  onChange={(e) => setSiteDraft({ ...siteDraft, featured: e.target.checked })}
                />
                置顶推荐
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={siteDraft.requireKyc}
                  onChange={(e) => setSiteDraft({ ...siteDraft, requireKyc: e.target.checked })}
                />
                需要 KYC
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={siteDraft.allowDonation}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, allowDonation: e.target.checked })
                  }
                />
                开放捐赠邀请码
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={siteDraft.visible}
                  onChange={(e) => setSiteDraft({ ...siteDraft, visible: e.target.checked })}
                />
                前台显示
              </label>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setSiteDraft(null)}
              >
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                保存网站
              </button>
            </div>
          </form>
        </DialogBox>
      ) : null}

      {/* 网站分类编辑弹窗 */}
      {catDraft ? (
        <DialogBox
          title={catDraft.creating ? "新增网站分类" : "编辑网站分类"}
          onClose={() => setCatDraft(null)}
        >
          <form className="stack" onSubmit={(e) => void saveCategory(e)}>
            <label>
              分类名称
              <input
                value={catDraft.name}
                onChange={(e) => setCatDraft({ ...catDraft, name: e.target.value })}
                required
              />
            </label>
            <div className="two-col-fields">
              <label>
                Slug
                <input
                  value={catDraft.slug}
                  onChange={(e) => setCatDraft({ ...catDraft, slug: e.target.value })}
                  required
                />
              </label>
              <label>
                Emoji 图标
                <input
                  value={catDraft.icon}
                  onChange={(e) => setCatDraft({ ...catDraft, icon: e.target.value })}
                />
              </label>
            </div>
            <label>
              简介
              <textarea
                rows={2}
                value={catDraft.description}
                onChange={(e) => setCatDraft({ ...catDraft, description: e.target.value })}
              />
            </label>
            <label>
              排序
              <input
                inputMode="numeric"
                value={catDraft.sortOrder}
                onChange={(e) => setCatDraft({ ...catDraft, sortOrder: e.target.value })}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={catDraft.visible}
                onChange={(e) => setCatDraft({ ...catDraft, visible: e.target.checked })}
              />
              前台显示
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setCatDraft(null)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                保存分类
              </button>
            </div>
          </form>
        </DialogBox>
      ) : null}
    </section>
  );
}

export function AdminDonationsPanel({
  donations,
  busy,
  onRefresh,
  onApprove,
  onReject,
  onDelete,
}: {
  donations: SiteDonation[];
  busy: boolean;
  onRefresh: () => Promise<void>;
  onApprove: (item: SiteDonation) => Promise<void>;
  onReject: (item: SiteDonation) => Promise<void>;
  onDelete: (item: SiteDonation) => Promise<void>;
}) {
  const [filter, setFilter] = useState<DonationStatus | "all">("pending");
  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const d of donations) {
      if (d.status === "pending") pending += 1;
      else if (d.status === "approved") approved += 1;
      else rejected += 1;
    }
    return { pending, approved, rejected, all: donations.length };
  }, [donations]);

  const visible = useMemo(
    () => (filter === "all" ? donations : donations.filter((d) => d.status === filter)),
    [donations, filter],
  );

  return (
    <section className="console-section" aria-label="社区邀请码捐赠审核">
      <div className="console-section-head">
        <div>
          <p className="kicker">INVITE DONATIONS · 社区捐赠</p>
          <div className="review-head-title">
            <h1 className="section-title">邀请捐赠审核</h1>
            {counts.pending > 0 ? (
              <span className="pending-badge">{counts.pending} 待审核</span>
            ) : null}
          </div>
          <p className="status">审核通过的论坛邀请码将公开展示在对应网站库卡片上供社区成员取用。</p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          disabled={busy}
          onClick={() => void onRefresh()}
        >
          刷新队列
        </button>
      </div>

      <div className="panel">
        <div className="review-toolbar">
          <div className="review-tabs" role="tablist">
            {(
              [
                ["pending", `待审核 (${counts.pending})`],
                ["approved", `已通过 (${counts.approved})`],
                ["rejected", `已驳回 (${counts.rejected})`],
                ["all", `全部 (${counts.all})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={filter === key ? "review-tab is-active" : "review-tab"}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="review-empty">当前筛选状态下暂无邀请码捐赠记录。</p>
        ) : (
          <div className="review-list">
            {visible.map((item) => (
              <article key={item.id} className={`review-card status-${item.status}`}>
                <div className="review-card-main">
                  <div className="review-title-line">
                    <strong>{item.siteName}</strong>
                    <span className={`review-status-pill is-${item.status}`}>
                      {item.status === "pending"
                        ? "待审核"
                        : item.status === "approved"
                          ? "已公开"
                          : "已驳回"}
                    </span>
                    <span className="review-meta">捐赠者：{item.donorName}</span>
                  </div>
                  <p className="review-desc">
                    邀请码：<code>{item.inviteCode}</code>
                  </p>
                  {item.note ? (
                    <p className="review-note-box">
                      <b>说明：</b>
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
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={busy}
                      onClick={() => void onApprove(item)}
                    >
                      通过并公开
                    </button>
                  ) : null}
                  {item.status === "pending" ? (
                    <button
                      type="button"
                      className="text-btn danger"
                      disabled={busy}
                      onClick={() => void onReject(item)}
                    >
                      驳回
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="text-btn danger"
                    disabled={busy}
                    onClick={() => void onDelete(item)}
                  >
                    删除
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function DialogBox({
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
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h2>{title}</h2>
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

function splitList(raw: string): string[] {
  return raw
    .split(/[\n,，]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

function uniqueSiteId(base: string, existing: string[]): string {
  if (!existing.includes(base)) return base;
  let n = 2;
  while (existing.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}
