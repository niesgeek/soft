import { useState } from "react";
import type { PublicCategory } from "../../shared/catalog";

export const CATEGORY_EMOJIS: Record<string, string> = {
  system: "⚙️",
  security: "🛡️",
  browser: "🌐",
  media: "🎬",
  chat: "💬",
  office: "📝",
  dev: "💻",
  archive: "🗜️",
  tools: "🔧",
  nav: "🧭",
};

export function getCategoryEmoji(slug: string): string {
  return CATEGORY_EMOJIS[slug] ?? "📁";
}

export function SidebarDirectory({
  categories,
  categoryCounts,
  totalCount,
  pickedCount,
  activeSlug,
  isPickedView,
  isFilteredCategory,
  collapsed,
  mobileOpen,
  emojis = CATEGORY_EMOJIS,
  onToggleCollapse,
  onCloseMobile,
  onSelectAll,
  onSelectPicks,
  onSelectCategory,
}: {
  categories: PublicCategory[];
  categoryCounts: Map<string, number>;
  totalCount: number;
  pickedCount: number;
  activeSlug: string;
  isPickedView: boolean;
  isFilteredCategory: boolean;
  collapsed: boolean;
  mobileOpen: boolean;
  emojis?: Record<string, string>;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectAll: () => void;
  onSelectPicks: () => void;
  onSelectCategory: (slug: string) => void;
}) {
  const [hoverTip, setHoverTip] = useState<{ text: string; top: number } | null>(null);

  function showTip(event: React.MouseEvent<HTMLElement>, text: string) {
    if (!collapsed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setHoverTip({ text, top: rect.top + rect.height / 2 });
  }

  function hideTip() {
    if (hoverTip) setHoverTip(null);
  }

  const allActive = !isPickedView && !activeSlug;

  const railClass = [
    "catalog-rail",
    collapsed ? "is-collapsed" : "",
    mobileOpen ? "is-mobile-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {mobileOpen ? (
        <div
          className="rail-backdrop"
          aria-hidden="true"
          onClick={onCloseMobile}
        />
      ) : null}

      <aside className={railClass} aria-label="软件分类侧边目录">
        <div className="rail-head">
          <div className="rail-head-title">
            <span className="rail-kicker">DIRECTORY</span>
            <strong>目录索引</strong>
          </div>

          <button
            type="button"
            className="rail-collapse-btn"
            onClick={() => {
              setHoverTip(null);
              onToggleCollapse();
            }}
            aria-label={collapsed ? "展开侧边目录（快捷键 [）" : "折叠侧边目录（快捷键 [）"}
            aria-expanded={!collapsed}
            title={collapsed ? "展开目录 [" : "折叠目录 ["}
          >
            <SidebarToggleIcon collapsed={collapsed} />
          </button>

          <button
            type="button"
            className="rail-mobile-close"
            onClick={onCloseMobile}
            aria-label="关闭目录抽屉"
          >
            ×
          </button>
        </div>

        <div className="rail-body" onScroll={hideTip}>
          <div className="rail-group">
            <button
              type="button"
              className={allActive ? "rail-item is-active" : "rail-item"}
              onClick={() => {
                onSelectAll();
                onCloseMobile();
              }}
              onMouseEnter={(e) => showTip(e, `📦 全部软件 · ${totalCount} 款`)}
              onMouseLeave={hideTip}
              aria-label={`全部软件（${totalCount} 款）`}
            >
              <span className="rail-emoji" aria-hidden="true">
                📦
              </span>
              <span className="rail-label">全部软件</span>
              <span className="rail-count">{String(totalCount).padStart(2, "0")}</span>
            </button>

            <button
              type="button"
              className={isPickedView ? "rail-item is-active" : "rail-item"}
              onClick={() => {
                onSelectPicks();
                onCloseMobile();
              }}
              onMouseEnter={(e) => showTip(e, `📌 我的装机单 · ${pickedCount} 款`)}
              onMouseLeave={hideTip}
              aria-label={`我的装机单（${pickedCount} 款）`}
            >
              <span className="rail-emoji" aria-hidden="true">
                📌
              </span>
              <span className="rail-label">我的装机单</span>
              <span className={pickedCount > 0 ? "rail-count is-highlighted" : "rail-count"}>
                {String(pickedCount).padStart(2, "0")}
              </span>
            </button>
          </div>

          <div className="rail-divider" role="separator" />

          <p className="rail-section-title">SCENARIOS · 场景分类</p>

          <nav className="rail-group rail-categories" aria-label="按场景跳转">
            {categories.map((cat) => {
              const count = categoryCounts.get(cat.id) ?? 0;
              const active = !isPickedView && activeSlug === cat.slug;
              const emoji = emojis[cat.slug] ?? "📁";
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={active ? "rail-item is-active" : "rail-item"}
                  aria-current={active ? "location" : undefined}
                  onClick={() => {
                    onSelectCategory(cat.slug);
                    onCloseMobile();
                  }}
                  onMouseEnter={(e) => showTip(e, `${emoji} ${cat.name} · ${count} 款`)}
                  onMouseLeave={hideTip}
                  aria-label={`${cat.name}（${count} 款）`}
                >
                  <span className="rail-emoji" aria-hidden="true">
                    {emoji}
                  </span>
                  <span className="rail-label">{cat.name}</span>
                  <span className="rail-count">
                    {active && isFilteredCategory ? "筛选中" : String(count).padStart(2, "0")}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="rail-foot">
          <span className="rail-shortcut">
            <kbd className="keycap">[</kbd>
            <span>折叠目录</span>
          </span>
          <span className="rail-shortcut">
            <kbd className="keycap">/</kbd>
            <span>检索</span>
          </span>
        </div>
      </aside>

      {collapsed && hoverTip ? (
        <div
          className="rail-floating-tip"
          style={{ top: `${hoverTip.top}px` }}
          role="tooltip"
        >
          {hoverTip.text}
        </div>
      ) : null}
    </>
  );
}

function SidebarToggleIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="icon-16">
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="15"
        rx="1.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path d="M9 4.5v15" stroke="currentColor" strokeWidth="1.6" />
      {collapsed ? (
        <path
          d="M13 9.5 16 12l-3 2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M15.5 9.5 12.5 12l3 2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
