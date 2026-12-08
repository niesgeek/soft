import { useEffect, useMemo, useRef, useState } from "react";
import { isDirectDownload, type PublicCatalog, type PublicCategory, type PublicSoftware } from "../../shared/catalog";
import { Footer } from "../components/Footer";
import { Header, type HeaderNavItem } from "../components/Header";
import { Icon } from "../components/Icon";
import { getCategoryEmoji, SidebarDirectory } from "../components/SidebarDirectory";
import { SoftwareCard } from "../components/SoftwareCard";
import { loadPublicCatalog } from "../lib/api";
import { classifySource, extractDomain, readPicks, writePicks, type SourceKind } from "../lib/picks";

type SourceFilter = "all" | SourceKind;

const SOURCE_OPTIONS: Array<{ value: SourceFilter; label: string }> = [
  { value: "all", label: "全部来源" },
  { value: "official", label: "官方页面" },
  { value: "direct", label: "安装包直链" },
  { value: "repo", label: "开源发布" },
];

const PICK_OPTIONS: Array<{ value: "all" | "picked"; label: string }> = [
  { value: "all", label: "全部软件" },
  { value: "picked", label: "我的装机单" },
];

export function HomePage() {
  const initial = new URLSearchParams(window.location.search);
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState(initial.get("q") ?? "");
  const [category, setCategory] = useState(initial.get("c") ?? "");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [pickFilter, setPickFilter] = useState<"all" | "picked">(
    initial.get("list") === "picked" ? "picked" : "all",
  );
  const [picks, setPicks] = useState<string[]>(() => readPicks());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("soft-sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [scrollSlug, setScrollSlug] = useState("");
  const [inspecting, setInspecting] = useState<PublicSoftware | null>(null);
  const [toast, setToast] = useState("");
  const [showBackToTop, setShowBackToTop] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  function toggleSidebar() {
    setSidebarCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem("soft-sidebar-collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 520);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadPublicCatalog()
      .then((data) => {
        if (!cancelled) setCatalog(data);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "目录暂时没有加载出来");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (category) params.set("c", category);
    if (query) params.set("q", query);
    if (pickFilter === "picked") params.set("list", "picked");
    const search = params.toString();
    const next = search ? `/?${search}` : "/";
    const current = `${window.location.pathname}${window.location.search}`;
    if (window.location.pathname === "/" && current !== next) {
      window.history.replaceState({}, "", next);
    }
  }, [category, query, pickFilter]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (inspecting) {
          setInspecting(null);
          return;
        }
        if (mobileRailOpen) {
          setMobileRailOpen(false);
          return;
        }
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "/") {
        event.preventDefault();
        focusSearch();
      } else if (event.key === "[") {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspecting, mobileRailOpen]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const pickSet = useMemo(() => new Set(picks), [picks]);

  const validPickCount = useMemo(() => {
    if (!catalog) return picks.length;
    const ids = new Set(catalog.software.map((item) => item.id));
    return picks.filter((id) => ids.has(id)).length;
  }, [catalog, picks]);

  function togglePick(id: string) {
    const item = catalog?.software.find((entry) => entry.id === id);
    setPicks((current) => {
      const exists = current.includes(id);
      const next = exists ? current.filter((entry) => entry !== id) : [...current, id];
      writePicks(next);
      if (item) {
        setToast(exists ? `已从装机单移除「${item.name}」` : `已加入装机单 · ${item.name}`);
      }
      return next;
    });
  }

  function clearAllPicks() {
    setPicks([]);
    writePicks([]);
    if (pickFilter === "picked") setPickFilter("all");
    setToast("已清空本地装机单记录");
  }

  function focusSearch() {
    const input = searchRef.current;
    if (!input) return;
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => input.focus(), 120);
  }

  function scrollToId(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function selectCategoryAndScroll(slug: string) {
    setCategory(slug);
    scrollToId("catalog");
  }

  function openRandomSoftware() {
    if (!catalog || catalog.software.length === 0) return;
    const pool = catalog.software;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) setInspecting(chosen);
  }

  async function copyPickManifest() {
    if (!catalog) return;
    const selected = catalog.software.filter((item) => pickSet.has(item.id));
    if (selected.length === 0) return;
    const lines = selected.map((item, idx) => `${idx + 1}. ${item.name} — ${item.downloadUrl}`);
    const content = `Windows 装机清单（共 ${selected.length} 款）\n${lines.join("\n")}`;
    try {
      await navigator.clipboard.writeText(content);
      setToast(`已复制 ${selected.length} 款软件的官方下载清单`);
    } catch {
      setToast("复制失败，请手动查看链接");
    }
  }

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (!catalog) return map;
    for (const item of catalog.software) {
      map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1);
    }
    return map;
  }, [catalog]);

  const filteredGroups = useMemo(() => {
    if (!catalog) return [];
    const keyword = query.trim().toLowerCase();
    const selected = catalog.categories.find((item) => item.slug === category);
    const categories = selected ? [selected] : catalog.categories;
    const hasFilter = Boolean(keyword) || sourceFilter !== "all" || pickFilter === "picked";

    return categories
      .map((cat) => ({
        category: cat,
        software: catalog.software.filter((entry) => {
          if (entry.categoryId !== cat.id) return false;
          if (pickFilter === "picked" && !pickSet.has(entry.id)) return false;
          if (sourceFilter !== "all" && classifySource(entry).kind !== sourceFilter) return false;
          return matchesKeyword(entry, cat, keyword);
        }),
      }))
      .filter((group) => (hasFilter ? group.software.length > 0 : true));
  }, [catalog, query, category, sourceFilter, pickFilter, pickSet]);

  const totalVisible = filteredGroups.reduce((sum, group) => sum + group.software.length, 0);
  const activeCategory = catalog?.categories.find((item) => item.slug === category);
  const hasAnyFilter =
    Boolean(query.trim()) || Boolean(category) || sourceFilter !== "all" || pickFilter !== "all";

  useEffect(() => {
    if (category || pickFilter === "picked") {
      setScrollSlug("");
      return;
    }
    const sections = Array.from(
      document.querySelectorAll<HTMLElement>(".catalog-group[data-category-slug]"),
    );
    if (sections.length === 0) {
      setScrollSlug("");
      return;
    }

    const updateActiveOnScroll = () => {
      const catalogEl = document.getElementById("catalog");
      if (!catalogEl || catalogEl.getBoundingClientRect().top > 220) {
        setScrollSlug("");
        return;
      }
      let current = "";
      for (const section of sections) {
        const rect = section.getBoundingClientRect();
        if (rect.top <= 160) {
          current = section.dataset.categorySlug ?? "";
        } else {
          break;
        }
      }
      if (!current && sections[0]) {
        current = sections[0].dataset.categorySlug ?? "";
      }
      setScrollSlug(current);
    };

    updateActiveOnScroll();
    window.addEventListener("scroll", updateActiveOnScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateActiveOnScroll);
  }, [filteredGroups, category, pickFilter]);

  function handleSidebarCategory(slug: string) {
    if (!category && pickFilter === "all") {
      const target = document.getElementById(`group-${slug}`);
      if (target) {
        setScrollSlug(slug);
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    if (pickFilter === "picked") {
      setPickFilter("all");
      setCategory("");
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const target = document.getElementById(`group-${slug}`);
          if (target) {
            setScrollSlug(slug);
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          } else {
            scrollToId("catalog");
          }
        });
      });
      return;
    }
    if (category === slug) {
      setCategory("");
      return;
    }
    setCategory(slug);
    scrollToId("catalog");
  }

  const navItems: HeaderNavItem[] = [
    {
      id: "overview",
      label: "首页",
      href: "#top",
      active: pickFilter === "all" && !category,
      onClick: () => {
        setPickFilter("all");
        window.scrollTo({ top: 0, behavior: "smooth" });
      },
    },
    {
      id: "topics",
      label: "分类导览",
      href: "#topics",
      onClick: () => scrollToId("topics"),
    },
    {
      id: "catalog",
      label: "软件名录",
      href: "#catalog",
      onClick: () => {
        setPickFilter("all");
        scrollToId("catalog");
      },
    },
    {
      id: "picks",
      label: "装机单",
      href: "#catalog",
      badge: validPickCount,
      active: pickFilter === "picked",
      onClick: () => {
        setPickFilter((cur) => (cur === "picked" ? "all" : "picked"));
        setCategory("");
        scrollToId("catalog");
      },
    },
    {
      id: "admin",
      label: "管理",
      href: "/admin",
    },
  ];

  const updatedDate = useMemo(() => {
    if (!catalog?.updatedAt) return "持续维护";
    const parsed = new Date(catalog.updatedAt);
    if (Number.isNaN(parsed.getTime()) || parsed.getFullYear() < 2020) return "官方源校验";
    return `${parsed.getFullYear()}.${String(parsed.getMonth() + 1).padStart(2, "0")}`;
  }, [catalog]);

  const inspectingCategory = inspecting
    ? catalog?.categories.find((cat) => cat.id === inspecting.categoryId)?.name
    : undefined;

  return (
    <div
      id="top"
      className={
        sidebarCollapsed ? "workspace-shell is-rail-collapsed" : "workspace-shell"
      }
    >
      <a className="skip" href="#content">
        跳到主要内容
      </a>

      <SidebarDirectory
        categories={catalog?.categories ?? []}
        categoryCounts={categoryCounts}
        totalCount={catalog?.software.length ?? 0}
        pickedCount={validPickCount}
        activeSlug={category || scrollSlug}
        isPickedView={pickFilter === "picked"}
        isFilteredCategory={Boolean(category)}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileRailOpen}
        onToggleCollapse={toggleSidebar}
        onCloseMobile={() => setMobileRailOpen(false)}
        onSelectAll={() => {
          setCategory("");
          setPickFilter("all");
          setScrollSlug("");
          scrollToId("catalog");
        }}
        onSelectPicks={() => {
          setPickFilter((cur) => (cur === "picked" ? "all" : "picked"));
          setCategory("");
          scrollToId("catalog");
        }}
        onSelectCategory={handleSidebarCategory}
      />

      <div className="page-shell workspace-main">
        <Header
          navItems={navItems}
          onQuickSearch={focusSearch}
          onOpenDirectory={() => setMobileRailOpen(true)}
        />

        <main id="content">
        {/* 首屏主视觉：左栏编辑部排版 + 右栏建构主义纸墨印章装置 */}
        <section className="hero-section" aria-label="站点导览">
          <div className="container hero-grid">
            <div className="hero-copy-col">
              <p className="kicker">WINDOWS ESSENTIALS · 新机开荒与纯净重装名录</p>
              <h1 className="hero-display">
                <span>新装系统，</span>
                <span className="hero-accent">先装这些。</span>
              </h1>
              <p className="hero-en">OFFICIAL SOURCES × ZERO BUNDLED INSTALLERS</p>
              <p className="hero-lead">
                为刚装好的 Windows 准备一份干净、克制的常用软件目录。按真实使用场景归类，每一枚按钮都优先直达软件官网或开源发布页，避开搜索广告与捆绑下载器。
              </p>
              <div className="hero-actions">
                <a
                  href="#catalog"
                  className="btn btn-primary"
                  onClick={(event) => {
                    event.preventDefault();
                    scrollToId("catalog");
                  }}
                >
                  <span>浏览软件名录</span>
                  <span aria-hidden="true">→</span>
                </a>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={openRandomSoftware}
                  disabled={!catalog || catalog.software.length === 0}
                >
                  <span>随机抽选一款</span>
                  <span aria-hidden="true">↗</span>
                </button>
              </div>
            </div>

            <div className="hero-art" aria-hidden="true">
              <div className="art-grid" />
              <div className="art-orbit art-orbit-outer" />
              <div className="art-orbit art-orbit-inner" />
              <div className="art-disc" />
              <div className="art-word art-word-a">W</div>
              <div className="art-word art-word-b">S</div>
              <div className="art-glyph">装</div>
              <span className="art-tag art-tag-tl">
                Nº 001 — {catalog ? String(catalog.software.length).padStart(3, "0") : "060"}
              </span>
              <span className="art-tag art-tag-br">WIN 10 / 11 · X64</span>
              <div className="hero-stamp-card">
                <span className="stamp-dot" />
                <div>
                  <strong>
                    {catalog ? `${catalog.software.length} 款精选 · ${catalog.categories.length} 大场景` : "正在载入目录…"}
                  </strong>
                  <span>{updatedDate} · 100% HTTPS 官方链接</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 瑞士 1px 细线准则栅格（致敬 nm.fs.kg hairline-grid） */}
        <section className="principles-band" aria-label="收录准则">
          <div className="container">
            <div className="hairline-grid grid-3">
              <div className="hairline-cell">
                <span className="cell-index">01 · OFFICIAL ONLY</span>
                <h3>只指官方与开源源头</h3>
                <p>
                  拒绝第三方下载站包装壳与推广渠道包。所有条目均标注真实官方域名与安装包性质，点开前心中有数。
                </p>
              </div>
              <div className="hairline-cell">
                <span className="cell-index">02 · SCENARIO FIRST</span>
                <h3>按装机先后顺序编排</h3>
                <p>
                  从系统运行库、安全卸载、浏览器扩展，到影音、输入法、办公与开发工具，顺着装机动线一次配齐。
                </p>
              </div>
              <div className="hairline-cell">
                <span className="cell-index">03 · LOCAL CHECKLIST</span>
                <h3>勾选属于你的装机单</h3>
                <p>
                  点击软件右上角「+」即可暂存到本机浏览器装机单，支持一键筛选查看或复制整份官方下载链接清单。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 场景分类导览（致敬 bu.fs.kg 大字浮水印卡片矩阵） */}
        <section id="topics" className="section section-tinted" aria-labelledby="topics-heading">
          <div className="container">
            <div className="section-header">
              <div>
                <p className="kicker">CATEGORY MATRIX · 场景导览</p>
                <h2 id="topics-heading" className="section-title">
                  按用途挑选工具箱
                </h2>
              </div>
              <p className="section-lead">
                点击任意场景直接定位至对应分类名录；再次点击同一分类即可恢复全览。
              </p>
            </div>

            <div className="topic-grid">
              {catalog?.categories.map((cat, idx) => {
                const count = categoryCounts.get(cat.id) ?? 0;
                const active = category === cat.slug;
                const emoji = getCategoryEmoji(cat.slug);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={active ? "topic-card is-active" : "topic-card"}
                    data-watermark={emoji}
                    aria-pressed={active}
                    onClick={() => selectCategoryAndScroll(active ? "" : cat.slug)}
                  >
                    <div className="topic-card-top">
                      <span className="topic-badge">
                        <span className="topic-emoji" aria-hidden="true">
                          {emoji}
                        </span>
                        <span className="topic-serial">{String(idx + 1).padStart(2, "0")}</span>
                      </span>
                      <span className="topic-count">{count} 款</span>
                    </div>
                    <h3 className="topic-name">{cat.name}</h3>
                    <p className="topic-desc">{cat.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 软件名录与专业筛选工具栏（致敬 nm.fs.kg /interpretations/ 目录页） */}
        <section id="catalog" className="section catalog-section" aria-labelledby="catalog-heading">
          <div className="container">
            <div className="section-header">
              <div>
                <p className="kicker">SOFTWARE DIRECTORY · 完整名录</p>
                <h2 id="catalog-heading" className="section-title">
                  {pickFilter === "picked"
                    ? "我的本地装机单"
                    : activeCategory
                      ? activeCategory.name
                      : "全部必备软件"}
                </h2>
              </div>
              <div className="section-meta-actions">
                {validPickCount > 0 ? (
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => void copyPickManifest()}>
                    复制装机单链接（{validPickCount}）
                  </button>
                ) : null}
              </div>
            </div>

            <div className="catalog-toolbar">
              <div className="toolbar-row-main">
                <form
                  className="catalog-search"
                  role="search"
                  onSubmit={(event) => event.preventDefault()}
                >
                  <label className="sr-only" htmlFor="site-search">
                    搜索软件名称、用途或域名
                  </label>
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="catalog-search-icon">
                    <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
                    <path
                      d="M16 16.2 20 20.2"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="square"
                    />
                  </svg>
                  <input
                    ref={searchRef}
                    id="site-search"
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="搜索软件名称、用途说明或官方域名…（按 / 聚焦）"
                    autoComplete="off"
                  />
                  {query ? (
                    <button
                      type="button"
                      className="search-clear"
                      aria-label="清空搜索词"
                      onClick={() => setQuery("")}
                    >
                      ×
                    </button>
                  ) : null}
                </form>

                <div className="toolbar-selects">
                  <CustomSelect
                    label="来源类型"
                    value={sourceFilter}
                    options={SOURCE_OPTIONS}
                    onChange={setSourceFilter}
                  />
                  <CustomSelect
                    label="清单范围"
                    value={pickFilter}
                    options={PICK_OPTIONS.map((opt) =>
                      opt.value === "picked"
                        ? { ...opt, label: `我的装机单 (${validPickCount})` }
                        : opt,
                    )}
                    onChange={setPickFilter}
                  />
                </div>
              </div>

              <div className="toolbar-row-chips">
                <div className="chip-scroll" role="tablist" aria-label="按分类筛选">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!category}
                    className={!category ? "chip is-active" : "chip"}
                    onClick={() => setCategory("")}
                  >
                    <span className="chip-emoji" aria-hidden="true">
                      📦
                    </span>
                    <span>全部</span>
                  </button>
                  {catalog?.categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={category === cat.slug}
                      className={category === cat.slug ? "chip is-active" : "chip"}
                      onClick={() => setCategory(category === cat.slug ? "" : cat.slug)}
                    >
                      <span className="chip-emoji" aria-hidden="true">
                        {getCategoryEmoji(cat.slug)}
                      </span>
                      <span>{cat.name}</span>
                    </button>
                  ))}
                </div>

                <div className="result-summary">
                  <span className="result-count">
                    {catalog ? `共 ${totalVisible} 款软件` : "正在读取…"}
                  </span>
                  {hasAnyFilter ? (
                    <button
                      type="button"
                      className="reset-filter-btn"
                      onClick={() => {
                        setQuery("");
                        setCategory("");
                        setSourceFilter("all");
                        setPickFilter("all");
                      }}
                    >
                      重置筛选
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {!catalog && !error ? <SkeletonGrid /> : null}

            {error ? (
              <div className="state-box">
                <p className="state-title">名录读取未完成</p>
                <p className="state-desc">{error}</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => window.location.reload()}
                >
                  重新加载
                </button>
              </div>
            ) : null}

            {catalog && totalVisible === 0 ? (
              <div className="state-box">
                <p className="state-title">
                  {pickFilter === "picked" && validPickCount === 0
                    ? "你的本地装机单还是空的"
                    : `没有找到匹配「${query.trim() || activeCategory?.name || "当前筛选"}」的软件`}
                </p>
                <p className="state-desc">
                  {pickFilter === "picked" && validPickCount === 0
                    ? "浏览全部名录时点击软件卡片右上角的「+」按钮，即可将常用工具收入装机单。"
                    : "可以尝试缩短关键词、切换分类，或重置当前的来源与清单筛选条件。"}
                </p>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setQuery("");
                    setCategory("");
                    setSourceFilter("all");
                    setPickFilter("all");
                  }}
                >
                  查看全部软件
                </button>
              </div>
            ) : null}

            {catalog && totalVisible > 0 ? (
              <div className="catalog-groups">
                {filteredGroups.map((group) => (
                  <section
                    key={group.category.id}
                    id={`group-${group.category.slug}`}
                    data-category-slug={group.category.slug}
                    className="catalog-group"
                    aria-labelledby={`cat-${group.category.slug}`}
                  >
                    <div className="group-header">
                      <div className="group-header-main">
                        <span className="group-seal" aria-hidden="true">
                          {getCategoryEmoji(group.category.slug)}
                        </span>
                        <div>
                          <h3 id={`cat-${group.category.slug}`}>{group.category.name}</h3>
                          <p>{group.category.description}</p>
                        </div>
                      </div>
                      <span className="group-count">{group.software.length} 款</span>
                    </div>

                    {group.software.length === 0 ? (
                      <p className="group-empty">该分类下暂无启用的软件条目。</p>
                    ) : (
                      <div className="cards-grid">
                        {group.software.map((item, idx) => (
                          <SoftwareCard
                            key={item.id}
                            item={item}
                            index={idx}
                            categoryName={
                              (query.trim() || pickFilter === "picked" || sourceFilter !== "all") &&
                              !activeCategory
                                ? group.category.name
                                : undefined
                            }
                            picked={pickSet.has(item.id)}
                            onTogglePick={togglePick}
                            onInspect={setInspecting}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      </main>

        <Footer
          savedCount={validPickCount}
          onClearSaved={clearAllPicks}
          onViewSaved={() => {
            setPickFilter("picked");
            setCategory("");
            scrollToId("catalog");
          }}
        />
      </div>

      {inspecting ? (
        <SoftwareDetailModal
          item={inspecting}
          categoryName={inspectingCategory}
          picked={pickSet.has(inspecting.id)}
          onTogglePick={() => togglePick(inspecting.id)}
          onClose={() => setInspecting(null)}
          onCopyUrl={async (url) => {
            try {
              await navigator.clipboard.writeText(url);
              setToast("已复制官方链接");
            } catch {
              setToast("复制失败，请右键链接复制");
            }
          }}
        />
      ) : null}

      <div className={toast ? "toast is-visible" : "toast"} role="status" aria-live="polite">
        {toast}
      </div>

      {showBackToTop ? (
        <button
          type="button"
          className="back-to-top"
          aria-label="回到页面顶部"
          title="回到顶部"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "auto"
                : "smooth",
            })
          }
        >
          ↑
        </button>
      ) : null}
    </div>
  );
}

function CustomSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (next: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const activeLabel = options.find((opt) => opt.value === value)?.label ?? options[0]?.label ?? "";

  return (
    <div ref={wrapRef} className={open ? "fs-select is-open" : "fs-select"}>
      <button
        type="button"
        className="fs-select-btn"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((cur) => !cur)}
      >
        <span>{activeLabel}</span>
        <span className="fs-select-caret" aria-hidden="true" />
      </button>
      {open ? (
        <ul className="fs-select-menu" role="listbox" aria-label={label}>
          {options.map((opt) => (
            <li key={opt.value} role="option" aria-selected={opt.value === value}>
              <button
                type="button"
                className={opt.value === value ? "fs-select-opt is-selected" : "fs-select-opt"}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                {opt.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SoftwareDetailModal({
  item,
  categoryName,
  picked,
  onTogglePick,
  onClose,
  onCopyUrl,
}: {
  item: PublicSoftware;
  categoryName?: string;
  picked: boolean;
  onTogglePick: () => void;
  onClose: () => void;
  onCopyUrl: (url: string) => void;
}) {
  const source = classifySource(item);
  const downloadDomain = extractDomain(item.downloadUrl);
  const homeDomain = item.homepage ? extractDomain(item.homepage) : "";
  const same = !item.homepage || item.homepage === item.downloadUrl;
  const primaryLabel = same && !isDirectDownload(item.downloadUrl) ? "前往官方页面" : "前往官方下载";

  return (
    <div
      className="entry-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="entry-modal-panel">
        <div className="entry-modal-top">
          <p className="kicker">SOFTWARE ENTRY · 条目核验</p>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="关闭弹窗">
            ×
          </button>
        </div>

        <div className="entry-modal-hero">
          <div className="icon-plate large">
            <Icon src={item.icon} name={item.name} />
          </div>
          <div className="entry-modal-heading">
            <div className="entry-modal-badges">
              {categoryName ? <span className="meta-tag">{categoryName}</span> : null}
              <span className={`source-badge source-${source.kind}`}>{source.label}</span>
            </div>
            <h2 id="detail-modal-title">{item.name}</h2>
            <p className="entry-slug">标识：{item.slug}</p>
          </div>
        </div>

        <p className="entry-modal-desc">{item.description}</p>

        <div className="entry-verify-box">
          <div className="verify-row">
            <span className="verify-label">下载源域名</span>
            <code className="verify-value">{downloadDomain || item.downloadUrl}</code>
          </div>
          <div className="verify-row">
            <span className="verify-label">目标地址</span>
            <span className="verify-url">{item.downloadUrl}</span>
          </div>
          {!same && item.homepage ? (
            <div className="verify-row">
              <span className="verify-label">官方网站</span>
              <span className="verify-url">{homeDomain || item.homepage}</span>
            </div>
          ) : null}
        </div>

        <div className="entry-modal-actions">
          <a
            className="btn btn-primary"
            href={item.downloadUrl}
            target="_blank"
            rel="noreferrer"
          >
            <span>{primaryLabel}</span>
            <span aria-hidden="true">↗</span>
          </a>
          {!same && item.homepage ? (
            <a
              className="btn btn-outline"
              href={item.homepage}
              target="_blank"
              rel="noreferrer"
            >
              打开官网 ↗
            </a>
          ) : null}
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => onCopyUrl(item.downloadUrl)}
          >
            复制链接
          </button>
          <button
            type="button"
            className={picked ? "btn btn-gold" : "btn btn-ghost"}
            onClick={onTogglePick}
          >
            {picked ? "✓ 已在装机单" : "+ 加入装机单"}
          </button>
        </div>
      </div>
    </div>
  );
}

function matchesKeyword(item: PublicSoftware, category: PublicCategory, keyword: string): boolean {
  if (!keyword) return true;
  const domain = extractDomain(item.homepage || item.downloadUrl);
  return `${item.name} ${item.slug} ${item.description} ${category.name} ${domain}`
    .toLowerCase()
    .includes(keyword);
}

function SkeletonGrid() {
  return (
    <div className="cards-grid" aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="soft-card skeleton-card" />
      ))}
    </div>
  );
}
