import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { PublicSoftware } from "../../shared/catalog";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { HeroCanvas } from "../components/HeroCanvas";
import { SoftwareCard } from "../components/SoftwareCard";
import { FeaturedTypeIcon } from "../components/TypeIllustrations";
import { useCatalog } from "../lib/catalogStore";
import { countSoftware } from "../lib/picks";
import { TextLink, useRouter } from "../lib/router";

const HERO_FEATURED_SLUGS = ["system", "security", "browser", "office", "dev", "tools"];

export function HomePage() {
  const { navigate, search } = useRouter();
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
  const heroRef = useRef<HTMLElement>(null);
  const [heroQuery, setHeroQuery] = useState("");
  const [shuffleSeed, setShuffleSeed] = useState(0);

  // 兼容旧版 /?q=... /?c=... /?list=picked 链接无缝跳转到对应 V2 页面
  useEffect(() => {
    if (!search) return;
    const params = new URLSearchParams(search);
    if (params.get("list") === "picked") {
      navigate("/saved", { replace: true });
      return;
    }
    if (
      params.has("q") ||
      params.has("c") ||
      params.has("tag") ||
      params.has("rec") ||
      params.has("source")
    ) {
      navigate(`/catalog${search}`, { replace: true });
    }
  }, [search, navigate]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (!catalog) return map;
    for (const item of catalog.software) {
      map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1);
    }
    return map;
  }, [catalog]);

  const heroCategories = useMemo(() => {
    if (!catalog) return [];
    const bySlug = new Map(catalog.categories.map((cat) => [cat.slug, cat]));
    const picked = HERO_FEATURED_SLUGS.map((slug) => bySlug.get(slug)).filter(
      (cat): cat is NonNullable<typeof cat> => Boolean(cat),
    );
    return picked.length >= 6 ? picked.slice(0, 6) : catalog.categories.slice(0, 6);
  }, [catalog]);

  // 编辑精选 3 张旗舰卡片（支持点击“换一组”洗牌）
  const featuredItems = useMemo<PublicSoftware[]>(() => {
    if (!catalog || catalog.software.length === 0) return [];
    const pool = catalog.software.filter(
      (item) => item.recommendation === "编辑精选" || item.tags?.includes("装机必备"),
    );
    const source = pool.length >= 3 ? pool : catalog.software;
    if (shuffleSeed === 0) {
      const editors = catalog.software.filter((item) => item.recommendation === "编辑精选");
      if (editors.length >= 3) return editors.slice(0, 3);
      return source.slice(0, 3);
    }
    const copy = [...source];
    // 使用轻量确定性洗牌，确保每次点“换一组”都会换出新鲜组合
    let s = shuffleSeed * 2654435761;
    for (let i = copy.length - 1; i > 0; i -= 1) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    }
    return copy.slice(0, 3);
  }, [catalog, shuffleSeed]);

  // 更多推荐 6 张网格卡片（优先热门推荐 + 多分类覆盖，避开顶部已展示的 3 款）
  const moreItems = useMemo<PublicSoftware[]>(() => {
    if (!catalog) return [];
    const shown = new Set(featuredItems.map((item) => item.id));
    const hot = catalog.software.filter(
      (item) => !shown.has(item.id) && item.recommendation === "热门推荐",
    );
    const rest: PublicSoftware[] = [];
    const seenCats = new Set(hot.map((item) => item.categoryId));
    for (const item of catalog.software) {
      if (shown.has(item.id) || hot.some((h) => h.id === item.id)) continue;
      if (!seenCats.has(item.categoryId)) {
        rest.push(item);
        seenCats.add(item.categoryId);
      }
      if (hot.length + rest.length >= 6) break;
    }
    return [...hot, ...rest].slice(0, 6);
  }, [catalog, featuredItems]);

  const totalSoftware = countSoftware(catalog?.software);
  const totalCategories = catalog?.categories.length ?? 0;
  const progressPct =
    totalSoftware > 0 ? Math.min(100, Math.round((validPickCount / Math.min(totalSoftware, 20)) * 100)) : 0;

  function onHeroSearch(event: FormEvent) {
    event.preventDefault();
    const trimmed = heroQuery.trim();
    navigate(trimmed ? `/catalog?q=${encodeURIComponent(trimmed)}` : "/catalog");
  }

  return (
    <div className="page-home">
      <a className="skip" href="#main">
        跳到主要内容
      </a>
      <Header savedCount={validPickCount} />

      <main id="main">
        {/* 全宽头图 Hero（用户昼/夜双头图 + siteclub Canvas 风筝与起风动效 + 波浪分界） */}
        <section ref={heroRef} className="hero" aria-label="站点发现入口">
          <HeroCanvas heroRef={heroRef} />

          <svg
            className="hero-bank"
            viewBox="0 0 1440 50"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M0 8Q180 37 372 22T740 29C960 63 1108 -3 1278 17Q1370 33 1440 12V50H0Z"
            />
          </svg>

          <div className="wrap">
            <h1>
              <span>把趁手的好软件</span>
              收进一方
              <span className="field-hand-word">软匣</span>
            </h1>
            <p className="hero-sub">
              收录 {totalSoftware || 91} 款精选常用软件与开源工具，按场景整理，拒绝捆绑下载器，每一款都直达官方源头。
            </p>

            <div className="field-discover">
              <form className="searchbar" role="search" onSubmit={onHeroSearch}>
                <label className="field">
                  <svg
                    width="20"
                    height="20"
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
                    type="search"
                    value={heroQuery}
                    onChange={(event) => setHeroQuery(event.target.value)}
                    placeholder="搜索软件名称、用途、标签或官方域名"
                    maxLength={120}
                  />
                </label>
                <button className="search-submit" type="submit">
                  搜索
                </button>
              </form>

              <TextLink className="roam-entry" href="/roam">
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.85"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <g transform="rotate(-13 12 12)">
                    <rect x="3" y="3" width="18" height="18" rx="4" />
                    <path d="M8 8h.1M12 12h.1M16 16h.1M16 8h.1M8 16h.1" strokeWidth="2.8" />
                  </g>
                </svg>
                盲选一波
              </TextLink>
            </div>
          </div>
        </section>

        {/* 虚线弧形轨迹 6 大核心装机场景入口（致敬 siteclub .type-chips） */}
        <section className="types-band" aria-label="按常用场景浏览">
          <div className="wrap">
            <nav className="type-chips" aria-label="按场景快速进入软件库">
              <svg
                className="field-trail"
                viewBox="0 0 1200 60"
                preserveAspectRatio="none"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M100 40 Q195 -3 300 22 T500 40 T700 21 T900 40 Q1008 63 1100 20"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeDasharray="2 7"
                  strokeLinecap="round"
                />
              </svg>
              {heroCategories.map((cat) => (
                <TextLink
                  key={cat.id}
                  className="type-entry"
                  href={`/catalog?c=${encodeURIComponent(cat.slug)}`}
                  aria-label={`${cat.name}（${categoryCounts.get(cat.id) ?? 0} 款）`}
                >
                  <FeaturedTypeIcon slug={cat.slug} />
                  <span>{cat.name}</span>
                </TextLink>
              ))}
            </nav>
          </div>
        </section>

        {/* 编辑精选（1.5fr + 1fr + 1fr 旗舰三卡 + 换一组） */}
        <section className="block">
          <div className="wrap">
            <div className="section-line">
              <h2>编辑精选</h2>
              <span className="section-line-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShuffleSeed((s) => s + 1)}
                  disabled={!catalog}
                >
                  换一组
                </button>
                <TextLink className="text-link" href="/catalog">
                  浏览全部 {totalSoftware || ""} 款软件 →
                </TextLink>
              </span>
            </div>

            {error ? (
              <div className="empty">
                <p>{error}</p>
                <button
                  type="button"
                  className="btn"
                  onClick={() => window.location.reload()}
                >
                  重新加载
                </button>
              </div>
            ) : !catalog ? (
              <div className="showcase">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className={i === 0 ? "feature-card feature-lead skeleton-box" : "feature-card skeleton-box"}
                  />
                ))}
              </div>
            ) : (
              <div className="showcase">
                {featuredItems.map((item, idx) => (
                  <SoftwareCard
                    key={item.id}
                    item={item}
                    categoryName={categoryMap.get(item.categoryId)}
                    variant="feature"
                    lead={idx === 0}
                    picked={pickSet.has(item.id)}
                    lit={lightSet.has(item.id)}
                    onTogglePick={togglePick}
                    onToggleLight={toggleLight}
                    onInspect={inspect}
                  />
                ))}
              </div>
            )}

            {/* 装机清单进度横幅（复刻 siteclub .tracks-banner） */}
            <div className="tracks-banner">
              <div>
                <span className="kicker" style={{ color: "inherit" }}>
                  软匣装机单
                </span>
                <h2>收进你的常用清单</h2>
                <p>把心仪的常用软件与开源工具顺手收藏，一键复制整份官方下载链接</p>
              </div>
              <div className="spacer" />
              <div>
                <p>
                  已挑选 <b>{validPickCount}</b> 款 · 全库 {totalSoftware || 91} 款
                </p>
                <div className="meter" aria-hidden="true">
                  <i style={{ width: `${Math.max(validPickCount > 0 ? 12 : 4, progressPct)}%` }} />
                </div>
              </div>
              <TextLink className="btn lime" href="/saved">
                {validPickCount > 0 ? "查看我的装机单" : "去挑装机单"}
              </TextLink>
            </div>
          </div>
        </section>

        {/* 更多推荐 + 右侧场景导览栏（复刻 siteclub .home-grid） */}
        <section className="block">
          <div className="wrap">
            <div className="home-grid">
              <div>
                <div className="section-line">
                  <h2>热门与场景推荐</h2>
                  <TextLink className="text-link" href="/catalog?tag=%E5%85%8D%E8%B4%B9">
                    更多免费纯净软件 →
                  </TextLink>
                </div>

                {!catalog ? (
                  <ul className="work-grid">
                    {Array.from({ length: 6 }, (_, i) => (
                      <li key={i} className="work-card skeleton-box" />
                    ))}
                  </ul>
                ) : (
                  <ul className="work-grid">
                    {moreItems.map((item) => (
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

              <aside className="reading-col" aria-label="软匣索引与快捷榜单">
                <div className="side-card">
                  <span className="kicker">收录原则 · 纯净直达</span>
                  <h3>只收真正趁手的常用与开源软件</h3>
                  <p className="side-note">
                    每一条收录都优先指向软件官网或 GitHub Releases 开源发布页，安装前可点开核验真实域名，远离推广壳与捆绑下载器。
                  </p>
                  <TextLink className="text-link" href="/catalog?source=repo">
                    浏览开源发布页汇总 →
                  </TextLink>
                </div>

                <div className="rank-links">
                  <TextLink href="/catalog?tag=%E8%A3%85%E6%9C%BA%E5%BF%85%E5%A4%87">
                    精选必备榜
                    <small>日常装机首选</small>
                  </TextLink>
                  <TextLink href="/catalog?tag=%E5%BC%80%E6%BA%90">
                    开源纯净榜
                    <small>免费透明可审计</small>
                  </TextLink>
                </div>

                <div className="side-card">
                  <span className="kicker">全部 {totalCategories || 14} 大场景</span>
                  <p className="side-note">按日常使用场景归类，点选直接进入软件库筛选。</p>
                  <ul className="topic-list">
                    {catalog?.categories.map((cat) => (
                      <li key={cat.id}>
                        <TextLink href={`/catalog?c=${encodeURIComponent(cat.slug)}`}>
                          <div className="topic-row">
                            <b>{cat.name}</b>
                            <span className="topic-row-count">
                              {categoryCounts.get(cat.id) ?? 0} 款
                            </span>
                          </div>
                          <p>{cat.description}</p>
                        </TextLink>
                      </li>
                    ))}
                  </ul>
                  <TextLink className="text-link" href="/catalog">
                    打开完整软件库 →
                  </TextLink>
                </div>
              </aside>
            </div>
          </div>
        </section>
      </main>

      <Footer totalSoftware={totalSoftware} totalCategories={totalCategories} />
    </div>
  );
}
