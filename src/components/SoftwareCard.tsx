import { isDirectDownload, type PublicSoftware } from "../../shared/catalog";
import { classifySource, extractDomain } from "../lib/picks";
import { Icon } from "./Icon";

export function SoftwareCard({
  item,
  index,
  categoryName,
  picked = false,
  onTogglePick,
  onInspect,
}: {
  item: PublicSoftware;
  index: number;
  categoryName?: string;
  picked?: boolean;
  onTogglePick?: (id: string) => void;
  onInspect?: (item: PublicSoftware) => void;
}) {
  const same = !item.homepage || item.homepage === item.downloadUrl;
  const primaryLabel = same && !isDirectDownload(item.downloadUrl) ? "前往获取" : "官方下载";
  const source = classifySource(item);
  const domain = extractDomain(item.homepage || item.downloadUrl);
  const serial = String(index + 1).padStart(2, "0");

  return (
    <article className={picked ? "soft-card is-picked" : "soft-card"}>
      <div className="soft-card-head">
        <div className="soft-card-identity">
          <div className="icon-plate">
            <Icon src={item.icon} name={item.name} />
          </div>
          <div className="soft-card-title-wrap">
            <h3>
              {onInspect ? (
                <button
                  type="button"
                  className="card-title-btn"
                  onClick={() => onInspect(item)}
                  title={`查看 ${item.name} 详情`}
                >
                  {item.name}
                </button>
              ) : (
                item.name
              )}
            </h3>
            <p className="soft-card-domain">{domain || item.slug}</p>
          </div>
        </div>

        <div className="soft-card-badges">
          <span className={`source-badge source-${source.kind}`}>{source.label}</span>
          {onTogglePick ? (
            <button
              type="button"
              className={picked ? "pick-btn is-active" : "pick-btn"}
              aria-pressed={picked}
              aria-label={picked ? `从装机单移除 ${item.name}` : `将 ${item.name} 加入装机单`}
              title={picked ? "已加入装机单（点击移除）" : "加入装机单"}
              onClick={() => onTogglePick(item.id)}
            >
              {picked ? "✓" : "+"}
            </button>
          ) : null}
        </div>
      </div>

      <p className="soft-card-desc">{item.description}</p>

      <div className="soft-card-foot">
        <div className="soft-card-meta">
          {categoryName ? <span className="meta-tag">{categoryName}</span> : null}
          <span className="card-serial" aria-hidden="true">
            Nº {serial}
          </span>
        </div>

        <div className="soft-card-actions">
          {onInspect ? (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onInspect(item)}
            >
              详情
            </button>
          ) : null}
          {!same && item.homepage ? (
            <a
              className="btn btn-sm btn-outline"
              href={item.homepage}
              target="_blank"
              rel="noreferrer"
            >
              官网
            </a>
          ) : null}
          <a
            className="btn btn-sm btn-primary"
            href={item.downloadUrl}
            target="_blank"
            rel="noreferrer"
          >
            <span>{primaryLabel}</span>
            <span className="btn-arrow" aria-hidden="true">
              ↗
            </span>
          </a>
        </div>
      </div>
    </article>
  );
}
