import { useEffect, useRef, useState } from "react";
import { TextLink, useRouter } from "../lib/router";
import { useTheme, type Palette, type ThemeChoice } from "../lib/theme";
import { BrandLogo } from "./BrandLogo";

const PALETTE_ITEMS: Array<{ value: Palette; label: string; swatch: string }> = [
  { value: "meadow", label: "田野绿", swatch: "sw-meadow" },
  { value: "terracotta", label: "陶土红", swatch: "sw-paper" },
  { value: "ochre", label: "暖纸黄", swatch: "sw-ochre" },
  { value: "sky", label: "天际蓝", swatch: "sw-sky" },
];

const THEME_ITEMS: Array<{ value: ThemeChoice; label: string }> = [
  { value: "auto", label: "跟随系统" },
  { value: "light", label: "浅色" },
  { value: "dark", label: "深色" },
];

export function Header({ savedCount = 0 }: { savedCount?: number }) {
  const { path } = useRouter();
  const { palette, choice, motion, systemReducedMotion, setPalette, setThemeChoice, toggleMotion } =
    useTheme();
  const [panelOpen, setPanelOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPanelOpen(false);
  }, [path]);

  useEffect(() => {
    if (!panelOpen) return;
    const onDocClick = (event: MouseEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) {
        setPanelOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanelOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [panelOpen]);

  return (
    <>
      <header className="masthead">
        <div className="masthead-inner">
          <TextLink href="/" className="wordmark" aria-label="软匣 · Softbox 首页">
            <span className="wordmark-logo" aria-hidden="true">
              <BrandLogo />
            </span>
            <strong>软匣</strong>
            <span lang="en">Softbox</span>
          </TextLink>

          <nav className="main-nav" aria-label="主导航">
            <TextLink href="/" aria-current={path === "/" ? "page" : undefined}>
              发现
            </TextLink>
            <TextLink href="/catalog" aria-current={path === "/catalog" ? "page" : undefined}>
              软件库
            </TextLink>
            <TextLink href="/sites" aria-current={path === "/sites" ? "page" : undefined}>
              网站库
            </TextLink>
            <TextLink href="/roam" aria-current={path === "/roam" ? "page" : undefined}>
              盲选
            </TextLink>
            <TextLink href="/submit" aria-current={path === "/submit" ? "page" : undefined}>
              提交软件
            </TextLink>
          </nav>

          <div className="masthead-right">
            <TextLink href="/catalog?tag=%E5%BC%80%E6%BA%90" className="tutorial">
              开源精选
            </TextLink>

            <TextLink href="/saved" className="icon-btn saved-link" aria-label="查看装机单">
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 4h12v17l-6-4-6 4z" />
              </svg>
              <span>装机单</span>
              {savedCount > 0 ? <em className="saved-pill">{savedCount}</em> : null}
            </TextLink>

            <div ref={panelRef} className={panelOpen ? "appearance open" : "appearance"}>
              <button
                type="button"
                className="icon-btn appearance-toggle"
                aria-haspopup="true"
                aria-expanded={panelOpen}
                aria-label="外观设置"
                title="外观设置"
                onClick={() => setPanelOpen((open) => !open)}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
                </svg>
              </button>

              <div className="appearance-panel" role="dialog" aria-label="外观与主题设置">
                <h3>配色</h3>
                <div className="palette-options">
                  {PALETTE_ITEMS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className="palette-option"
                      aria-pressed={palette === item.value}
                      onClick={() => setPalette(item.value)}
                    >
                      <span className={`palette-swatch ${item.swatch}`} aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>

                <h3>明暗</h3>
                <div className="theme-options">
                  {THEME_ITEMS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={choice === item.value}
                      onClick={() => setThemeChoice(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="field-motion">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={motion === "on"}
                    aria-label="页面动效"
                    onClick={toggleMotion}
                  >
                    <span>页面动效</span>
                    <i aria-hidden="true" />
                  </button>
                  {systemReducedMotion && motion === "off" ? (
                    <small>已跟随系统减少动态效果</small>
                  ) : null}
                </div>
              </div>
            </div>

            {path === "/admin" ? (
              <TextLink href="/" className="login-pill">
                返回发现
              </TextLink>
            ) : (
              <TextLink href="/admin" className="login-pill">
                目录管理
              </TextLink>
            )}
          </div>
        </div>
      </header>

      <nav className="mobile-nav" aria-label="移动导航">
        <TextLink href="/" aria-current={path === "/" ? "page" : undefined}>
          发现
        </TextLink>
        <TextLink href="/catalog" aria-current={path === "/catalog" ? "page" : undefined}>
          软件库
        </TextLink>
        <TextLink href="/sites" aria-current={path === "/sites" ? "page" : undefined}>
          网站库
        </TextLink>
        <TextLink href="/roam" aria-current={path === "/roam" ? "page" : undefined}>
          盲选
        </TextLink>
        <TextLink href="/saved" aria-current={path === "/saved" ? "page" : undefined}>
          装机单{savedCount > 0 ? `(${savedCount})` : ""}
        </TextLink>
      </nav>
    </>
  );
}
