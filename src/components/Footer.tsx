import { TextLink } from "../lib/router";
import { useTheme, type ThemeChoice } from "../lib/theme";
import { BrandLogo } from "./BrandLogo";
import { ThemeGlyph } from "./Header";

const THEME_LABELS: Record<ThemeChoice, string> = {
  system: "跟随系统",
  light: "浅色纸本",
  dark: "深色夜读",
};

export function Footer({
  savedCount = 0,
  onClearSaved,
  onViewSaved,
}: {
  savedCount?: number;
  onClearSaved?: () => void;
  onViewSaved?: () => void;
}) {
  const { choice, cycleTheme } = useTheme();
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-brand-block">
            <div className="footer-brand-line">
              <span className="brand-mark" aria-hidden="true">
                <BrandLogo />
              </span>
              <div>
                <strong className="footer-brand-title">装机必备软件合集</strong>
                <p className="footer-en">WINDOWS ESSENTIALS · OFFICIAL DIRECTORY</p>
              </div>
            </div>
            <p className="footer-note">
              把重装与新装 Windows 常用的可靠工具整理成一份干净清单。链接优先指向各软件官方网站或官方发布页，告别捆绑安装器与高速下载陷阱。
            </p>
          </div>

          <div className="footer-col">
            <h4>站点导航</h4>
            <ul className="footer-links">
              <li>
                <TextLink href="/">软件名录首页</TextLink>
              </li>
              <li>
                <a href="https://soft.nie.ge/" target="_blank" rel="noreferrer">
                  旧版归档（soft.nie.ge）↗
                </a>
              </li>
              <li>
                <a href="https://nie.su" target="_blank" rel="noreferrer">
                  维护者 · 涅槃博客 ↗
                </a>
              </li>
              <li>
                <TextLink href="/admin">目录管理后台</TextLink>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <div className="footer-col-head">
              <h4>本地装机单</h4>
              {savedCount > 0 && onClearSaved ? (
                <button type="button" className="btn btn-sm btn-outline" onClick={onClearSaved}>
                  清空记录
                </button>
              ) : null}
            </div>
            <p className="footer-note">
              {savedCount > 0
                ? `当前已在浏览器本地标记 ${savedCount} 款待装软件，仅保存在本机浏览器中，不上传服务器。`
                : "点击软件卡片右上角的印记按钮可将常用软件加入本地装机单，方便重装后逐项核对下载。"}
            </p>
            {savedCount > 0 && onViewSaved ? (
              <p className="footer-action-line">
                <button type="button" className="link-arrow" onClick={onViewSaved}>
                  查看已选的 {savedCount} 款软件 →
                </button>
              </p>
            ) : null}
          </div>
        </div>

        <div className="footer-bottom">
          <p>
            © <span>{year}</span> 装机必备 · 涅槃博客维护
          </p>
          <p className="footer-disclaimer">
            收录链接均指向第三方软件官网，安装前请自行核对系统架构、版本号与数字签名。
          </p>
          <button
            type="button"
            className="footer-theme-btn"
            onClick={cycleTheme}
            aria-label={`切换主题，当前：${THEME_LABELS[choice]}`}
            title={`当前：${THEME_LABELS[choice]}，点击切换`}
          >
            <ThemeGlyph choice={choice} />
            <span>{THEME_LABELS[choice]}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
