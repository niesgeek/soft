import { TextLink } from "../lib/router";
import { BrandLogo } from "./BrandLogo";

export function Footer({
  totalSoftware = 0,
  totalCategories = 0,
}: {
  totalSoftware?: number;
  totalCategories?: number;
}) {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div className="footer-brand">
          <TextLink href="/" className="footer-brand-link">
            <span className="footer-brand-mark" aria-hidden="true">
              <BrandLogo />
            </span>
            <strong>软匣·Softbox</strong>
          </TextLink>
          <p>把值得长留的常用软件与开源工具，收进一方干净克制的软匣。</p>
          <div className="footer-contacts">
            <div className="footer-contact">
              <span>维护者</span>
              <a href="https://niepan.org/" target="_blank" rel="noopener noreferrer">
                涅槃博客
              </a>
            </div>
            <div className="footer-contact">
              <span>旧版归档</span>
              <a href="https://soft.nie.ge/" target="_blank" rel="noopener noreferrer">
                soft.nie.ge
              </a>
            </div>
          </div>
        </div>

        <div className="footer-links">
          <div>
            <b>从这里出发</b>
            <TextLink href="/catalog">浏览软件库</TextLink>
            <TextLink href="/sites">浏览网站库</TextLink>
            <TextLink href="/roam">盲选一波</TextLink>
            <TextLink href="/saved">我的装机单</TextLink>
            <TextLink href="/catalog?rec=%E7%BC%96%E8%BE%91%E7%B2%BE%E9%80%89">编辑精选</TextLink>
            <TextLink href="/catalog?rec=%E7%83%AD%E9%97%A8%E6%8E%A8%E8%8D%90">热门推荐</TextLink>
          </div>

          <div>
            <b>按标签探索</b>
            <TextLink href="/catalog?tag=%E8%A3%85%E6%9C%BA%E5%BF%85%E5%A4%87">装机必备</TextLink>
            <TextLink href="/catalog?tag=%E5%85%8D%E8%B4%B9">免费软件</TextLink>
            <TextLink href="/catalog?tag=%E5%BC%80%E6%BA%90">开源纯净</TextLink>
            <TextLink href="/catalog?tag=%E4%BE%BF%E6%90%BA%E7%89%88">便携免安装</TextLink>
          </div>

          <div>
            <b>一起维护软匣</b>
            <TextLink href="/submit">提交 / 推荐软件</TextLink>
            <TextLink href="/catalog?source=direct">安装包直链</TextLink>
            <TextLink href="/catalog?source=repo">开源发布页</TextLink>
            <TextLink href="/admin">目录管理后台</TextLink>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {year} 软匣·Softbox · 为常用与开源软件留一方干净之地。</span>
        <span>
          {totalSoftware > 0
            ? `${totalSoftware} 款精选收录 · ${totalCategories} 大场景`
            : "精选常用与开源软件"}
        </span>
        <span className="footer-safe-note">链接均优先指向官方源，下载前请核对版本与签名</span>
      </div>
    </footer>
  );
}
