import { useEffect, useRef, useState } from "react";
import { isDirectDownload, type PublicSoftware } from "../../shared/catalog";
import { baseLightsFor, CATEGORY_COVER_TONES, classifySource, extractDomain } from "../lib/picks";
import { Icon } from "./Icon";

export function SoftwareDetailModal({
  item,
  categoryName,
  picked,
  lit,
  onTogglePick,
  onToggleLight,
  onClose,
  onCopyUrl,
}: {
  item: PublicSoftware;
  categoryName?: string;
  picked: boolean;
  lit: boolean;
  onTogglePick: () => void;
  onToggleLight: () => void;
  onClose: () => void;
  onCopyUrl: (url: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const source = classifySource(item);
  const downloadDomain = extractDomain(item.downloadUrl);
  const homeDomain = item.homepage ? extractDomain(item.homepage) : "";
  const same = !item.homepage || item.homepage === item.downloadUrl;
  const primaryLabel = same && !isDirectDownload(item.downloadUrl) ? "前往官方页面" : "前往官方下载";
  const tone = CATEGORY_COVER_TONES[item.categoryId] ?? "tone-sage";
  const lightCount = baseLightsFor(item) + (lit ? 1 : 0);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [item.cover]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const onBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) dialog.close();
      };
      dialog.addEventListener("click", onBackdropClick);
      return () => dialog.removeEventListener("click", onBackdropClick);
    }
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="entry-modal"
      aria-labelledby="detail-modal-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="entry-modal-panel">
        <div className={`detail-banner ${tone}`}>
          <div className="detail-banner-top">
            <span className="kicker">
              {categoryName ? `${categoryName} · 官方源核验` : "官方源核验"}
            </span>
            <button
              type="button"
              className="modal-close-btn"
              onClick={() => dialogRef.current?.close()}
              aria-label="关闭弹窗"
            >
              ×
            </button>
          </div>
          <div className="detail-banner-body">
            <div className="cover-icon-plate large">
              <Icon src={item.icon} name={item.name} />
            </div>
            <div>
              <h2 id="detail-modal-title">{item.name}</h2>
              <p className="detail-banner-sub">
                {item.recommendation ? `${item.recommendation} · ` : ""}
                {downloadDomain || item.slug}
              </p>
            </div>
          </div>
        </div>

        <div className="entry-modal-content">
          {item.cover && !coverFailed ? (
            <div className="detail-cover-shot">
              <img
                src={item.cover}
                alt={`${item.name} 界面或官网截图`}
                decoding="async"
                onError={() => setCoverFailed(true)}
              />
            </div>
          ) : null}

          <p className="detail-desc">{item.description}</p>

          <div className="access-notes">
            <span data-state="yes">{source.label}</span>
            <span data-state="yes">HTTPS 安全链接</span>
            {(item.tags ?? []).map((tag) => (
              <span key={tag} data-state={tag === "付费" ? "no" : "yes"}>
                {tag}
              </span>
            ))}
          </div>

          <table className="meta-table">
            <tbody>
              <tr>
                <th>下载源域名</th>
                <td>
                  <code>{downloadDomain || item.downloadUrl}</code>
                </td>
              </tr>
              <tr>
                <th>目标地址</th>
                <td className="break-url">{item.downloadUrl}</td>
              </tr>
              {!same && item.homepage ? (
                <tr>
                  <th>官方网站</th>
                  <td>
                    <a
                      className="text-link"
                      href={item.homepage}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {homeDomain || item.homepage} ↗
                    </a>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>

          <div className="detail-actions">
            <a
              className="btn"
              href={item.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {primaryLabel} ↗
            </a>
            {!same && item.homepage ? (
              <a
                className="btn ghost"
                href={item.homepage}
                target="_blank"
                rel="noopener noreferrer"
              >
                打开官网 ↗
              </a>
            ) : null}
            <button
              type="button"
              className="btn ghost"
              onClick={() => onCopyUrl(item.downloadUrl)}
            >
              复制链接
            </button>
            <button
              type="button"
              className="mini-btn"
              aria-pressed={lit}
              onClick={onToggleLight}
            >
              ✦ <span>{lightCount}</span>
            </button>
            <button
              type="button"
              className={picked ? "btn lime" : "btn ghost"}
              onClick={onTogglePick}
            >
              {picked ? "✓ 已在装机单" : "+ 加入装机单"}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
