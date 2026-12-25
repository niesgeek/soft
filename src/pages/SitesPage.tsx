import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  siteIconUrl,
  type PublicSiteDirectory,
  type PublicSiteDonation,
  type SiteEntry,
  type SitePricingType,
} from "../../shared/sites";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { api, loadPublicSites } from "../lib/api";
import { useCatalog } from "../lib/catalogStore";
import { countSoftware } from "../lib/picks";
import { useRouter } from "../lib/router";

const FAVORITE_SITES_KEY = "soft-site-favorites";

type PricingFilter = "all" | SitePricingType;
type SiteSortMode = "featured" | "newest" | "title";

function readFavoriteSites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITE_SITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? [...new Set(parsed.filter((v): v is string => typeof v === "string"))]
      : [];
  } catch {
    return [];
  }
}

function writeFavoriteSites(ids: string[]): void {
  try {
    localStorage.setItem(FAVORITE_SITES_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function SitesPage() {
  const { search } = useRouter();
  const { catalog, validPickCount, notify } = useCatalog();

  const [directory, setDirectory] = useState<PublicSiteDirectory | null>(null);
  const [error, setError] = useState("");
  const [announcementHidden, setAnnouncementHidden] = useState(false);

  const initialCat = useMemo(() => new URLSearchParams(search).get("c") ?? "all", [search]);
  const [activeCategory, setActiveCategory] = useState(initialCat);
  const [query, setQuery] = useState("");
  const [pricing, setPricing] = useState<PricingFilter>("all");
  const [noKycOnly, setNoKycOnly] = useState(false);
  const [onlyFav, setOnlyFav] = useState(false);
  const [sortMode, setSortMode] = useState<SiteSortMode>("featured");
  const [favorites, setFavorites] = useState<string[]>(() => readFavoriteSites());

  // 捐赠邀请码弹窗
  const [donateSiteId, setDonateSiteId] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [donorName, setDonorName] = useState("");
  const [donateNote, setDonateNote] = useState("");
  const [donateError, setDonateError] = useState("");
  const [donating, setDonating] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const donateDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setActiveCategory(new URLSearchParams(search).get("c") ?? "all");
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    loadPublicSites()
      .then((data) => {
        if (!cancelled) setDirectory(data);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : "网站库加载失败");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.isComposing)
        return;
      const tagName = (event.target as HTMLElement | null)?.tagName;
      if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const dialog = donateDialogRef.current;
    if (!dialog) return;
    if (donateSiteId !== null) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [donateSiteId]);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const donatableSites = useMemo(
    () => (directory?.sites ?? []).filter((s) => s.allowDonation),
    [directory],
  );

  const donationsBySite = useMemo(() => {
    const map = new Map<string, PublicSiteDonation[]>();
    for (const item of directory?.donations ?? []) {
      const list = map.get(item.siteId);
      if (list) list.push(item);
      else map.set(item.siteId, [item]);
    }
    return map;
  }, [directory]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const site of directory?.sites ?? []) {
      map.set(site.categoryId, (map.get(site.categoryId) ?? 0) + 1);
    }
    return map;
  }, [directory]);

  const filteredSites = useMemo(() => {
    if (!directory) return [];
    const kw = query.trim().toLowerCase();
    const matched = directory.sites.filter((site) => {
      if (activeCategory !== "all" && site.categoryId !== activeCategory) return false;
      if (pricing !== "all" && site.pricingType !== pricing) return false;
      if (noKycOnly && site.requireKyc) return false;
      if (onlyFav && !favSet.has(site.id)) return false;
      if (kw) {
        const hay = [
          site.name,
          site.domain,
          site.summary,
          site.welfare,
          site.quotaSummary,
          site.promoCode,
          site.registrationMode,
          ...site.models,
          ...site.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    if (sortMode === "newest") {
      return matched.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    if (sortMode === "title") {
      return matched.toSorted((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    }
    return matched.toSorted(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        a.sortOrder - b.sortOrder ||
        a.name.localeCompare(b.name, "zh-CN"),
    );
  }, [directory, activeCategory, pricing, noKycOnly, onlyFav, favSet, query, sortMode]);

  const aiRelaySites = useMemo(
    () => (directory?.sites ?? []).filter((s) => s.categoryId === "ai-relay"),
    [directory],
  );

  function toggleFav(id: string) {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev];
      writeFavoriteSites(next);
      return next;
    });
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify(`已复制${label}：${value}`);
    } catch {
      notify("复制失败，请手动选中复制");
    }
  }

  function openDonateModal(siteId?: string) {
    setDonateError("");
    setInviteCode("");
    setDonateNote("");
    const defaultId = siteId || donatableSites[0]?.id || "";
    setDonateSiteId(defaultId);
  }

  async function submitDonation(event: FormEvent) {
    event.preventDefault();
    if (!donateSiteId || donating) return;
    setDonateError("");
    if (inviteCode.trim().length < 4) {
      setDonateError("请填写有效的邀请码或邀请链接（至少 4 个字符）。");
      return;
    }
    setDonating(true);
    try {
      await api("/api/donations", {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          siteId: donateSiteId,
          inviteCode: inviteCode.trim(),
          donorName: donorName.trim(),
          note: donateNote.trim(),
        }),
      });
      setDonateSiteId(null);
      setInviteCode("");
      setDonateNote("");
      notify("感谢捐赠！邀请码已提交管理员审核，通过后将公开展示。");
    } catch (reason) {
      setDonateError(reason instanceof Error ? reason.message : "提交失败，请稍后重试");
    } finally {
      setDonating(false);
    }
  }

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of directory?.categories ?? []) map.set(c.id, c.name);
    return map;
  }, [directory]);

  return (
    <div className="page-sub">
      <a className="skip" href="#main">
        跳到主要内容
      </a>
      <Header savedCount={validPickCount} />

      <main id="main">
        <div className="wrap">
          <div className="page-head sites-page-head">
            <div>
              <span className="kicker">网站库 · SOFTBOX SITES & AFF INDEX</span>
              <h1>{directory?.settings.siteName ?? "软匣网站库"}</h1>
              <p>
                {directory?.settings.siteSubtitle ??
                  "精选 AI 中转站、技术论坛、免费域名、VPS 与实用导航索引"}
                {directory ? ` · 共收录 ${directory.sites.length} 个站点` : ""}
              </p>
            </div>
            {donatableSites.length > 0 ? (
              <div className="sites-head-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => openDonateModal()}
                >
                  🎁 捐赠邀请码
                </button>
              </div>
            ) : null}
          </div>

          {directory?.settings.showAnnouncement &&
          directory.settings.announcement &&
          !announcementHidden ? (
            <div className="sites-announcement" role="status">
              <span>{directory.settings.announcement}</span>
              <button
                type="button"
                className="text-link-btn"
                onClick={() => setAnnouncementHidden(true)}
                aria-label="关闭公告"
              >
                关闭
              </button>
            </div>
          ) : null}

          {/* 分类胶囊栏 */}
          {directory ? (
            <nav className="sites-cat-bar" aria-label="网站分类">
              <button
                type="button"
                className={activeCategory === "all" ? "site-cat-pill is-active" : "site-cat-pill"}
                onClick={() => setActiveCategory("all")}
              >
                <span>全部站点</span>
                <em>{directory.sites.length}</em>
              </button>
              {directory.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={
                    activeCategory === cat.id ? "site-cat-pill is-active" : "site-cat-pill"
                  }
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <span aria-hidden="true">{cat.icon}</span>
                  <span>{cat.name}</span>
                  <em>{categoryCounts.get(cat.id) ?? 0}</em>
                </button>
              ))}
            </nav>
          ) : null}

          {/* 搜索与多维筛选 */}
          <div className="query-box sites-query-box">
            <div className="query-row">
              <label className="field">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="m16 16 4 4" />
                </svg>
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索站点名、模型、注册要求、域名或推广码…（按 / 聚焦）"
                  maxLength={120}
                />
              </label>
              {query || pricing !== "all" || noKycOnly || onlyFav || activeCategory !== "all" ? (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    setQuery("");
                    setPricing("all");
                    setNoKycOnly(false);
                    setOnlyFav(false);
                    setActiveCategory("all");
                  }}
                >
                  重置筛选
                </button>
              ) : null}
            </div>

            <div className="sites-filter-row">
              <div className="sites-pricing-pills" role="group" aria-label="收费类型">
                {(
                  [
                    ["all", "全部"],
                    ["free", "免费公益"],
                    ["freemium", "混合"],
                    ["paid", "付费"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={pricing === key ? "chip is-on" : "chip"}
                    aria-pressed={pricing === key}
                    onClick={() => setPricing(key)}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className={noKycOnly ? "chip is-on" : "chip"}
                  aria-pressed={noKycOnly}
                  onClick={() => setNoKycOnly((v) => !v)}
                >
                  免 KYC
                </button>
                <button
                  type="button"
                  className={onlyFav ? "chip is-on" : "chip"}
                  aria-pressed={onlyFav}
                  onClick={() => setOnlyFav((v) => !v)}
                >
                  ★ 我的收藏 ({favorites.length})
                </button>
              </div>

              <label className="sites-sort-select">
                <span>排序</span>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SiteSortMode)}
                >
                  <option value="featured">推荐优先</option>
                  <option value="newest">最新收录</option>
                  <option value="title">名称排序</option>
                </select>
              </label>
            </div>
          </div>

          <div className="section-line">
            <h2>
              {!directory
                ? "正在读取网站库…"
                : `${filteredSites.length} 个站点${
                    activeCategory !== "all"
                      ? ` · ${categoryNameMap.get(activeCategory) ?? ""}`
                      : ""
                  }`}
            </h2>
            {directory ? (
              <span className="sites-updated-note">数据更新于 {directory.updatedAt}</span>
            ) : null}
          </div>

          {error ? (
            <div className="empty">
              <p>{error}</p>
              <button type="button" className="btn" onClick={() => window.location.reload()}>
                重新加载
              </button>
            </div>
          ) : !directory ? (
            <div className="sites-grid">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="site-card skeleton-box" />
              ))}
            </div>
          ) : filteredSites.length === 0 ? (
            <div className="empty">
              <p>该分类或筛选条件下暂无站点，欢迎通过后台添加或切换其他分类浏览。</p>
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  setActiveCategory("all");
                  setQuery("");
                  setPricing("all");
                  setNoKycOnly(false);
                  setOnlyFav(false);
                }}
              >
                查看全部站点
              </button>
            </div>
          ) : (
            <div className="sites-grid">
              {filteredSites.map((site) => (
                <SiteCard
                  key={site.id}
                  site={site}
                  categoryName={categoryNameMap.get(site.categoryId) ?? ""}
                  favorited={favSet.has(site.id)}
                  donations={donationsBySite.get(site.id) ?? []}
                  onToggleFav={() => toggleFav(site.id)}
                  onCopy={(val, label) => void copyText(val, label)}
                  onDonate={() => openDonateModal(site.id)}
                />
              ))}
            </div>
          )}

          {/* AI 中转站专属额度与注册条件对比表 */}
          {directory?.settings.showCompareTable &&
          activeCategory === "ai-relay" &&
          aiRelaySites.length > 0 ? (
            <section className="sites-compare-section" aria-labelledby="compare-heading">
              <div className="section-line">
                <h2 id="compare-heading">AI 中转站额度与注册条件对比</h2>
                <span className="sites-updated-note">共 {aiRelaySites.length} 个中转站</span>
              </div>
              <div className="compare-table-wrap">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th>站点</th>
                      <th>类型</th>
                      <th>注册要求</th>
                      <th>额度 / 福利摘要</th>
                      <th>支持模型</th>
                      <th>KYC</th>
                      <th>推广码</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aiRelaySites.map((site) => (
                      <tr key={site.id}>
                        <th scope="row">
                          <a
                            href={site.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="compare-site-link"
                          >
                            <Icon src={siteIconUrl(site)} name={site.name} />
                            <span>{site.name}</span>
                          </a>
                        </th>
                        <td>{site.badge}</td>
                        <td>{site.registrationMode || "—"}</td>
                        <td>{site.quotaSummary || "—"}</td>
                        <td>{site.models.length > 0 ? site.models.join(" / ") : "以站内为准"}</td>
                        <td>{site.requireKyc ? "需要" : "免 KYC"}</td>
                        <td>
                          {site.promoCode ? (
                            <button
                              type="button"
                              className="promo-copy-chip"
                              onClick={() => void copyText(site.promoCode, "推广码")}
                            >
                              {site.promoCode}
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {/* 常见问题 FAQ */}
          {directory?.settings.showFaq && directory.faqs.length > 0 ? (
            <section className="sites-faq-section" aria-labelledby="sites-faq-heading">
              <h2 id="sites-faq-heading">常见问题与说明</h2>
              <div className="sites-faq-list">
                {directory.faqs.map((faq) => (
                  <details key={faq.id} className="sites-faq-item">
                    <summary>{faq.question}</summary>
                    <p>{faq.answer}</p>
                  </details>
                ))}
              </div>
              {directory.settings.footerDisclaimer ? (
                <p className="sites-disclaimer">{directory.settings.footerDisclaimer}</p>
              ) : null}
            </section>
          ) : null}
        </div>
      </main>

      <Footer
        totalSoftware={countSoftware(catalog?.software)}
        totalCategories={catalog?.categories.length ?? 0}
      />

      {/* 捐赠邀请码弹窗 */}
      <dialog
        ref={donateDialogRef}
        className="modal"
        aria-labelledby="donate-modal-title"
        onClose={() => setDonateSiteId(null)}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="modal-card">
          <div className="modal-head">
            <h2 id="donate-modal-title">捐赠社区邀请码</h2>
            <button
              type="button"
              className="icon-close-btn"
              onClick={() => donateDialogRef.current?.close()}
              aria-label="关闭弹窗"
            >
              ×
            </button>
          </div>
          <form className="stack" onSubmit={(e) => void submitDonation(e)}>
            <label>
              选择论坛站点
              <select
                value={donateSiteId ?? ""}
                onChange={(e) => setDonateSiteId(e.target.value)}
                required
              >
                {donatableSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}（{s.domain}）
                  </option>
                ))}
              </select>
            </label>
            <label>
              邀请码或邀请链接 *
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="填写可用邀请码或完整 https:// 邀请链接"
                maxLength={260}
                required
              />
            </label>
            <label>
              你的昵称（可选）
              <input
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="留空显示「热心社区用户」"
                maxLength={40}
              />
            </label>
            <label>
              补充说明（可选）
              <textarea
                rows={2}
                value={donateNote}
                onChange={(e) => setDonateNote(e.target.value)}
                placeholder="例如：有效期、使用门槛提醒等"
                maxLength={200}
              />
            </label>
            {donateError ? <p className="form-error">{donateError}</p> : null}
            <p className="gate-lead">
              提交后将进入后台管理员审核队列，核验有效后会在对应站点卡片上公开展示供社区成员取用。
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => donateDialogRef.current?.close()}
              >
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={donating}>
                {donating ? "正在提交…" : "提交捐赠"}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  );
}

function SiteCard({
  site,
  categoryName,
  favorited,
  donations,
  onToggleFav,
  onCopy,
  onDonate,
}: {
  site: Omit<SiteEntry, "visible">;
  categoryName: string;
  favorited: boolean;
  donations: PublicSiteDonation[];
  onToggleFav: () => void;
  onCopy: (val: string, label: string) => void;
  onDonate: () => void;
}) {
  const iconSrc = siteIconUrl(site);

  return (
    <article className={site.featured ? "site-card is-featured" : "site-card"}>
      <div className="site-card-top">
        <div className="site-card-ident">
          <span className="site-card-favicon" aria-hidden="true">
            <Icon src={iconSrc} name={site.avatar || site.name} />
          </span>
          <div className="site-card-titles">
            <div className="site-card-name-row">
              <h3>{site.name}</h3>
              {site.featured ? <span className="site-pin-tag">置顶</span> : null}
            </div>
            <p className="site-card-meta">
              <span>{categoryName}</span>
              <span>·</span>
              <span className="site-card-domain">{site.domain}</span>
              {site.status === "testing" ? (
                <span className="site-status-tag is-testing">待实测</span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="site-card-right-badges">
          <span className={`site-badge is-${site.pricingType}`}>{site.badge}</span>
          <button
            type="button"
            className={favorited ? "site-fav-btn is-on" : "site-fav-btn"}
            aria-pressed={favorited}
            title={favorited ? "取消收藏" : "收藏站点"}
            onClick={onToggleFav}
          >
            {favorited ? "★" : "☆"}
          </button>
        </div>
      </div>

      <p className="site-card-summary">{site.summary}</p>

      {site.quotaSummary || site.welfare || site.registrationMode ? (
        <div className="site-quota-box">
          {site.quotaSummary ? <p className="site-quota-main">{site.quotaSummary}</p> : null}
          {site.welfare && site.welfare !== site.quotaSummary ? (
            <p className="site-quota-sub">{site.welfare}</p>
          ) : null}
          {site.quotaNote ? <p className="site-quota-note">{site.quotaNote}</p> : null}
        </div>
      ) : null}

      {site.models.length > 0 || site.tags.length > 0 ? (
        <div className="site-chip-group">
          {site.models.map((m) => (
            <span key={`m-${m}`} className="site-model-chip">
              {m}
            </span>
          ))}
          {site.tags.map((t) => (
            <span key={`t-${t}`} className="site-tag-chip">
              {t}
            </span>
          ))}
          {site.requireKyc ? <span className="site-tag-chip is-warn">需 KYC</span> : null}
        </div>
      ) : null}

      {site.promoCode ? (
        <div className="site-promo-bar">
          <span>
            推广/邀请码 <code>{site.promoCode}</code>
          </span>
          <button
            type="button"
            className="text-link-btn"
            onClick={() => onCopy(site.promoCode, "推广码")}
          >
            复制
          </button>
        </div>
      ) : null}

      {donations.length > 0 ? (
        <div className="site-donations-box">
          <p className="site-donations-title">🎁 社区已审核捐赠邀请（{donations.length}）</p>
          <ul>
            {donations.slice(0, 3).map((d) => (
              <li key={d.id}>
                <code>{d.inviteCode}</code>
                <span>by {d.donorName}</span>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => onCopy(d.inviteCode, "捐赠邀请码")}
                >
                  复制
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {site.rules.length > 0 ? (
        <details className="site-rules-details">
          <summary>{site.rulesTitle || "规则与说明"}</summary>
          <ul>
            {site.rules.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="site-card-actions">
        <a
          className="btn btn-sm site-cta-btn"
          href={site.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {site.ctaText || "访问站点"} ↗
        </a>
        {site.allowDonation ? (
          <button type="button" className="btn btn-sm ghost" onClick={onDonate}>
            捐赠邀请码
          </button>
        ) : null}
      </div>
    </article>
  );
}
