import { useMemo } from "react";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { SoftwareCard } from "../components/SoftwareCard";
import { useCatalog } from "../lib/catalogStore";
import { countSoftware } from "../lib/picks";
import { TextLink } from "../lib/router";

export function SavedPage() {
  const {
    catalog,
    pickSet,
    validPickCount,
    lightSet,
    categoryMap,
    togglePick,
    clearPicks,
    toggleLight,
    inspect,
    copyPickManifest,
  } = useCatalog();

  const pickedItems = useMemo(() => {
    if (!catalog) return [];
    return catalog.software.filter((item) => pickSet.has(item.id));
  }, [catalog, pickSet]);

  const litItems = useMemo(() => {
    if (!catalog) return [];
    return catalog.software.filter((item) => lightSet.has(item.id));
  }, [catalog, lightSet]);

  return (
    <div className="page-sub">
      <a className="skip" href="#main">
        跳到主要内容
      </a>
      <Header savedCount={validPickCount} />

      <main id="main">
        <div className="wrap">
          <div className="page-head">
            <span className="kicker">本地清单 · MY CHECKLIST</span>
            <h1>我的装机单</h1>
            <p>
              勾选的待装软件与点亮记录仅保存在当前浏览器本地，重装系统前可一键复制整份官方下载链接备份。
            </p>
          </div>

          <section className="block">
            <div className="section-line">
              <h2>已选软件（{pickedItems.length} 款）</h2>
              <span className="section-line-actions">
                {pickedItems.length > 0 ? (
                  <>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => void copyPickManifest()}
                    >
                      复制全部官方链接
                    </button>
                    <button type="button" className="btn ghost" onClick={clearPicks}>
                      清空装机单
                    </button>
                  </>
                ) : (
                  <TextLink className="btn" href="/catalog">
                    去软件库挑选 →
                  </TextLink>
                )}
              </span>
            </div>

            {pickedItems.length === 0 ? (
              <div className="empty">
                <p>你的装机单还是空的。在发现页或软件库点击任意卡片上的「装机单」按钮即可收集。</p>
                <div className="empty-actions">
                  <TextLink className="btn" href="/catalog?tag=%E8%A3%85%E6%9C%BA%E5%BF%85%E5%A4%87">
                    先看装机必备榜
                  </TextLink>
                  <TextLink className="btn ghost" href="/roam">
                    盲选一波
                  </TextLink>
                </div>
              </div>
            ) : (
              <ul className="work-grid">
                {pickedItems.map((item) => (
                  <SoftwareCard
                    key={item.id}
                    item={item}
                    categoryName={categoryMap.get(item.categoryId)}
                    variant="grid"
                    picked={true}
                    lit={lightSet.has(item.id)}
                    onTogglePick={togglePick}
                    onToggleLight={toggleLight}
                    onInspect={inspect}
                  />
                ))}
              </ul>
            )}
          </section>

          {litItems.length > 0 ? (
            <section className="block">
              <div className="section-line">
                <h2>✦ 我点亮过的软件（{litItems.length} 款）</h2>
                <TextLink className="text-link" href="/catalog?lit=1">
                  在软件库中查看 →
                </TextLink>
              </div>
              <ul className="work-grid">
                {litItems.map((item) => (
                  <SoftwareCard
                    key={item.id}
                    item={item}
                    categoryName={categoryMap.get(item.categoryId)}
                    variant="grid"
                    picked={pickSet.has(item.id)}
                    lit={true}
                    onTogglePick={togglePick}
                    onToggleLight={toggleLight}
                    onInspect={inspect}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </main>

      <Footer
        totalSoftware={countSoftware(catalog?.software)}
        totalCategories={catalog?.categories.length ?? 0}
      />
    </div>
  );
}
