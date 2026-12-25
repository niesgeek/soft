import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { RECOMMENDATIONS, TAGS, type PublicCategory, type PublicSoftware } from "../../shared/catalog";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { SoftwareCard } from "../components/SoftwareCard";
import { useCatalog } from "../lib/catalogStore";
import { baseLightsFor, classifySource, countSoftware, extractDomain, NON_SOFTWARE_CATEGORY_IDS, type SourceKind } from "../lib/picks";
import { TextLink, useRouter } from "../lib/router";

type SortMode = "grouped" | "diverse" | "rank" | "title";
type SourceFilter = "all" | SourceKind;

export function CatalogPage() {
  const { search, navigate } = useRouter();
  const {
    catalog,
    error,
    pickSet,
    validPickCount,
    lightSet,
    categoryMap,
    togglePick,
    toggleLight,
    inspect,
  } = useCatalog();

  const params = useMemo(() => new URLSearchParams(search), [search]);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [category, setCategory] = useState(params.get("c") ?? "");
  const [selectedTags, setSelectedTags] = useState<string[]>(() => {
    const raw = params.get("tag");
    return raw && TAGS.includes(raw) ? [raw] : [];
  });
  const [recommendation, setRecommendation] = useState<string>(() => {
    const raw = params.get("rec");
    return RECOMMENDATIONS.find((v) => v === raw) ?? "";
  });
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(() => {
    const raw = params.get("source");
    return raw === "direct" || raw === "repo" || raw === "official" ? raw : "all";
  });
  const [onlyLit, setOnlyLit] = useState(params.get("lit") === "1");
  const [onlyPicked, setOnlyPicked] = useState(params.get("picked") === "1");
  const [sortMode, setSortMode] = useState<SortMode>(() => {
    const raw = params.get("sort");
    return raw === "diverse" || raw === "rank" || raw === "title" || raw === "grouped"
      ? raw
      : "grouped";
  });

  const searchRef = useRef<HTMLInputElement>(null);

  // URL 变化（例如从顶栏/页脚链接点击带参跳转）时同步状态
  useEffect(() => {
    const p = new URLSearchParams(search);
    setQuery(p.get("q") ?? "");
    setCategory(p.get("c") ?? "");
    const rawTag = p.get("tag");
    setSelectedTags(rawTag && TAGS.includes(rawTag) ? [rawTag] : []);
    const rawRec = p.get("rec");
    setRecommendation(RECOMMENDATIONS.find((v) => v === rawRec) ?? "");
    const rawSrc = p.get("source");
    setSourceFilter(rawSrc === "direct" || rawSrc === "repo" || rawSrc === "official" ? rawSrc : "all");
    setOnlyLit(p.get("lit") === "1");
    setOnlyPicked(p.get("picked") === "1");
  }, [search]);

  // 键盘 `/` 快速聚焦搜索框
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      const tagName = (event.target as HTMLElement | null)?.tagName;
      if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const categoryById = useMemo(() => {
    const map = new Map<string, PublicCategory>();
    if (!catalog) return map;
    for (const cat of catalog.categories) map.set(cat.id, cat);
    return map;
  }, [catalog]);

  const filteredList = useMemo<PublicSoftware[]>(() => {
    if (!catalog) return [];
    const keyword = query.trim().toLowerCase();
    const targetCat = catalog.categories.find((c) => c.slug === category);

    const matched = catalog.software.filter((item) => {
      if (targetCat && item.categoryId !== targetCat.id) return false;
      if (onlyLit && !lightSet.has(item.id)) return false;
      if (onlyPicked && !pickSet.has(item.id)) return false;
      if (recommendation && item.recommendation !== recommendation) return false;
      if (sourceFilter !== "all" && classifySource(item).kind !== sourceFilter) return false;
      if (selectedTags.length > 0) {
        const itemTags = item.tags ?? [];
        if (!selectedTags.every((t) => itemTags.includes(t))) return false;
      }
      if (keyword) {
        const catName = categoryById.get(item.categoryId)?.name ?? "";
        const domain = extractDomain(item.homepage || item.downloadUrl);
        const hay = `${item.name} ${item.slug} ${item.description} ${catName} ${domain} ${(item.tags ?? []).join(" ")}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });

    if (sortMode === "rank") {
      return matched.toSorted((a, b) => {
        const la = baseLightsFor(a) + (lightSet.has(a.id) ? 1 : 0);
        const lb = baseLightsFor(b) + (lightSet.has(b.id) ? 1 : 0);
        return lb - la || a.sort - b.sort;
      });
    }
    if (sortMode === "title") {
      return matched.toSorted((a, b) => a.name.localeCompare(b.name, "zh-CN"));
    }
    return matched;
  }, [
    catalog,
    query,
    category,
    onlyLit,
    onlyPicked,
    recommendation,
    sourceFilter,
    selectedTags,
    sortMode,
    lightSet,
    pickSet,
    categoryById,
  ]);

  const groupedList = useMemo(() => {
    if (!catalog) return [];
    const byCat = new Map<string, PublicSoftware[]>();
    for (const item of filteredList) {
      const arr = byCat.get(item.categoryId);
      if (arr) arr.push(item);
      else byCat.set(item.categoryId, [item]);
    }
    return catalog.categories
      .map((cat) => ({ category: cat, items: byCat.get(cat.id) ?? [] }))
      .filter((group) => group.items.length > 0);
  }, [catalog, filteredList]);

  const hasFilters =
    Boolean(query.trim()) ||
    Boolean(category) ||
    selectedTags.length > 0 ||
    Boolean(recommendation) ||
    sourceFilter !== "all" ||
    onlyLit ||
    onlyPicked;

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }

  function clearAllFilters() {
    setQuery("");
    setCategory("");
    setSelectedTags([]);
    setRecommendation("");
    setSourceFilter("all");
    setOnlyLit(false);
    setOnlyPicked(false);
    navigate("/catalog", { replace: true });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
  }

  const activeCategoryName = catalog?.categories.find((c) => c.slug === category)?.name;

  return (
    <div className="page-sub">
      <a className="skip" href="#main">
        跳到主要内容
      </a>
      <Header savedCount={validPickCount} />

      <main id="main">
        <div className="wrap">
          <div className="page-head">
            <span className="kicker">软件库 · SOFTBOX DIRECTORY</span>
            <h1>{activeCategoryName ?? "精选常用与开源软件"}</h1>
            <p>
              按场景、标签与来源自由组合筛选，每一条均直达官网或开源发布页 ·{" "}
              <TextLink className="text-link" href="/roam">
                不知道用什么？试试盲选一波 →
              </TextLink>
            </p>
          </div>

          <form className="query-box" role="search" onSubmit={onSubmit}>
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
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索软件名、用途说明、标签或官方域名…（按 / 聚焦）"
                  maxLength={160}
                />
              </label>
              {hasFilters ? (
                <button type="button" className="btn ghost" onClick={clearAllFilters}>
                  重置筛选
                </button>
              ) : null}
            </div>

            <div className="filter-row">
              <div className="checks" role="group" aria-label="标签筛选">
                {TAGS.map((tag) => (
                  <label key={tag}>
                    <input
                      type="checkbox"
                      checked={selectedTags.includes(tag)}
                      onChange={() => toggleTag(tag)}
                    />
                    {tag}
                  </label>
                ))}
              </div>

              <label>
                场景分类
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="">全部分类（{catalog?.categories.length ?? 14}）</option>
                  {catalog?.categories.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                下载来源
                <select
                  value={sourceFilter}
                  onChange={(event) => setSourceFilter(event.target.value as SourceFilter)}
                >
                  <option value="all">全部来源</option>
                  <option value="official">官方页面</option>
                  <option value="direct">安装包直链</option>
                  <option value="repo">开源发布</option>
                </select>
              </label>

              <label>
                推荐栏目
                <select
                  value={recommendation}
                  onChange={(event) => setRecommendation(event.target.value)}
                >
                  <option value="">全部条目</option>
                  {RECOMMENDATIONS.map((rec) => (
                    <option key={rec} value={rec}>
                      {rec}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </form>

          <nav className="sort-tabs" aria-label="排序与视图">
            <button
              type="button"
              aria-pressed={sortMode === "grouped"}
              onClick={() => setSortMode("grouped")}
            >
              按场景分组
            </button>
            <button
              type="button"
              aria-pressed={sortMode === "diverse"}
              onClick={() => setSortMode("diverse")}
            >
              紧凑全览
            </button>
            <button
              type="button"
              aria-pressed={sortMode === "rank"}
              onClick={() => setSortMode("rank")}
            >
              点亮热度
            </button>
            <button
              type="button"
              aria-pressed={sortMode === "title"}
              onClick={() => setSortMode("title")}
            >
              名称排序
            </button>
          </nav>

          <div className="section-line">
            <h2>
              {!catalog
                ? "正在读取软件库…"
                : category === "nav" || (countSoftware(filteredList) === 0 && filteredList.length > 0)
                  ? `${filteredList.length} 项导航与合集`
                  : `${countSoftware(filteredList)} 款软件`}
            </h2>
            <span className="section-line-actions">
              <button
                type="button"
                className={onlyLit ? "chip is-on" : "chip"}
                aria-pressed={onlyLit}
                onClick={() => setOnlyLit((v) => !v)}
              >
                ✦ 已点亮
              </button>
              <button
                type="button"
                className={onlyPicked ? "chip is-on" : "chip"}
                aria-pressed={onlyPicked}
                onClick={() => setOnlyPicked((v) => !v)}
              >
                我的装机单 <b>{validPickCount}</b>
              </button>
              {hasFilters ? (
                <button type="button" className="text-link-btn" onClick={clearAllFilters}>
                  清除筛选
                </button>
              ) : null}
            </span>
          </div>

          {error ? (
            <div className="empty">
              <p>{error}</p>
              <button type="button" className="btn" onClick={() => window.location.reload()}>
                重新加载
              </button>
            </div>
          ) : !catalog ? (
            <ul className="work-grid">
              {Array.from({ length: 9 }, (_, i) => (
                <li key={i} className="work-card skeleton-box" />
              ))}
            </ul>
          ) : filteredList.length === 0 ? (
            <div className="empty">
              <p>没有找到符合当前筛选条件的软件，换个关键词或放宽条件试试。</p>
              <button type="button" className="btn ghost" onClick={clearAllFilters}>
                查看全部软件
              </button>
            </div>
          ) : sortMode === "grouped" ? (
            <div className="catalog-groups">
              {groupedList.map((group) => (
                <section
                  key={group.category.id}
                  className="catalog-group"
                  aria-labelledby={`cat-${group.category.slug}`}
                >
                  <div className="group-head">
                    <div>
                      <h3 id={`cat-${group.category.slug}`}>{group.category.name}</h3>
                      <p>{group.category.description}</p>
                    </div>
                    <span className="group-count">
                      {group.items.length} {NON_SOFTWARE_CATEGORY_IDS.has(group.category.id) ? "项" : "款"}
                    </span>
                  </div>
                  <ul className="work-grid">
                    {group.items.map((item) => (
                      <SoftwareCard
                        key={item.id}
                        item={item}
                        categoryName={group.category.name}
                        variant="grid"
                        picked={pickSet.has(item.id)}
                        lit={lightSet.has(item.id)}
                        onTogglePick={togglePick}
                        onToggleLight={toggleLight}
                        onInspect={inspect}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <ul className="work-grid">
              {filteredList.map((item) => (
                <SoftwareCard
                  key={item.id}
                  item={item}
                  categoryName={categoryMap.get(item.categoryId)}
                  variant="grid"
                  picked={pickSet.has(item.id)}
                  lit={lightSet.has(item.id)}
                  onTogglePick={togglePick}
                  onToggleLight={toggleLight}
                  onInspect={inspect}
                />
              ))}
            </ul>
          )}
        </div>
      </main>

      <Footer
        totalSoftware={countSoftware(catalog?.software)}
        totalCategories={catalog?.categories.length ?? 0}
      />
    </div>
  );
}
