import { useEffect, useState, type ReactNode } from "react";
import { TextLink, useRouter } from "../lib/router";
import { useTheme, type ThemeChoice } from "../lib/theme";
import { BrandLogo } from "./BrandLogo";

const THEME_LABELS: Record<ThemeChoice, string> = {
  system: "跟随系统",
  light: "浅色纸本",
  dark: "深色夜读",
};

export type HeaderNavItem = {
  id: string;
  label: string;
  href: string;
  badge?: number;
  active?: boolean;
  onClick?: () => void;
};

export function Header({
  navItems,
  onQuickSearch,
  onOpenDirectory,
  extra,
}: {
  navItems?: HeaderNavItem[];
  onQuickSearch?: () => void;
  onOpenDirectory?: () => void;
  extra?: ReactNode;
}) {
  const { path } = useRouter();
  const { choice, cycleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const defaultItems: HeaderNavItem[] =
    navItems ?? [
      { id: "home", label: "首页名录", href: "/", active: path === "/" },
      { id: "admin", label: "管理后台", href: "/admin", active: path === "/admin" },
    ];

  const themeTitle = `当前主题：${THEME_LABELS[choice]}（点击切换）`;

  return (
    <header className="site-header">
      <div className="container header-inner">
        <div className="header-brand-group">
          {onOpenDirectory ? (
            <button
              type="button"
              className="rail-drawer-trigger"
              onClick={onOpenDirectory}
              aria-label="打开分类目录"
              title="分类目录"
            >
              <DirectoryDrawerIcon />
              <span>目录</span>
            </button>
          ) : null}
          <TextLink href="/" className="brand" aria-label="装机必备 · 首页">
            <span className="brand-mark" aria-hidden="true">
              <BrandLogo />
            </span>
            <span className="brand-text">
              <span className="brand-name">装机必备</span>
              <span className="brand-en">WIN × SOFT</span>
            </span>
          </TextLink>
        </div>

        <nav className="header-nav" aria-label="主导航">
          {defaultItems.map((item) => {
            if (item.href.startsWith("#")) {
              return (
                <a
                  key={item.id}
                  href={item.href}
                  className={item.active ? "nav-link is-active" : "nav-link"}
                  onClick={(event) => {
                    if (item.onClick) {
                      event.preventDefault();
                      item.onClick();
                    }
                  }}
                >
                  <span>{item.label}</span>
                  {typeof item.badge === "number" && item.badge > 0 ? (
                    <span className="nav-badge">{item.badge}</span>
                  ) : null}
                </a>
              );
            }
            return (
              <TextLink
                key={item.id}
                href={item.href}
                className={item.active ? "nav-link is-active" : "nav-link"}
                onClick={() => item.onClick?.()}
              >
                <span>{item.label}</span>
                {typeof item.badge === "number" && item.badge > 0 ? (
                  <span className="nav-badge">{item.badge}</span>
                ) : null}
              </TextLink>
            );
          })}
        </nav>

        <div className="header-tools">
          {onQuickSearch ? (
            <button
              type="button"
              className="search-trigger"
              onClick={onQuickSearch}
              aria-label="定位到搜索框（快捷键 /）"
            >
              <SearchIcon />
              <span className="search-trigger-text">检索名录</span>
              <kbd className="keycap">/</kbd>
            </button>
          ) : null}
          {extra ? <div className="header-extra">{extra}</div> : null}
          <button
            type="button"
            className="theme-btn"
            onClick={cycleTheme}
            aria-label={themeTitle}
            title={themeTitle}
          >
            <ThemeGlyph choice={choice} />
          </button>
          <button
            type="button"
            className={menuOpen ? "menu-btn is-open" : "menu-btn"}
            aria-label={menuOpen ? "收起菜单" : "展开菜单"}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
          </button>
        </div>
      </div>

      <div id="mobile-nav" className={menuOpen ? "mobile-nav is-open" : "mobile-nav"}>
        <div className="container mobile-nav-inner">
          {defaultItems.map((item) => {
            if (item.href.startsWith("#")) {
              return (
                <a
                  key={item.id}
                  href={item.href}
                  className={item.active ? "mobile-nav-link is-active" : "mobile-nav-link"}
                  onClick={(event) => {
                    if (item.onClick) {
                      event.preventDefault();
                      item.onClick();
                    }
                    setMenuOpen(false);
                  }}
                >
                  <span>{item.label}</span>
                  {typeof item.badge === "number" && item.badge > 0 ? (
                    <span className="nav-badge">{item.badge}</span>
                  ) : null}
                </a>
              );
            }
            return (
              <TextLink
                key={item.id}
                href={item.href}
                className={item.active ? "mobile-nav-link is-active" : "mobile-nav-link"}
                onClick={() => {
                  item.onClick?.();
                  setMenuOpen(false);
                }}
              >
                <span>{item.label}</span>
                {typeof item.badge === "number" && item.badge > 0 ? (
                  <span className="nav-badge">{item.badge}</span>
                ) : null}
              </TextLink>
            );
          })}
          {onQuickSearch ? (
            <button
              type="button"
              className="mobile-nav-link"
              onClick={() => {
                setMenuOpen(false);
                onQuickSearch();
              }}
            >
              <span>搜索软件</span>
              <kbd className="keycap">/</kbd>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="icon-15">
      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M16 16.2 20 20.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" />
    </svg>
  );
}

function DirectoryDrawerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="icon-15">
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="15"
        rx="1.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path d="M9 4.5v15M12.5 9.5h5M12.5 14h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function ThemeGlyph({ choice }: { choice: ThemeChoice }) {
  if (choice === "light") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="icon-16">
        <circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (choice === "dark") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="icon-16">
        <path
          d="M15.6 3.8A7.8 7.8 0 1 0 20.2 14.2 6.2 6.2 0 0 1 15.6 3.8Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="icon-16">
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="12"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path d="M8.5 19.5h7M12 16.5v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
