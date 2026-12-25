import { useEffect, useState } from "react";
import { isDirectDownload, type PublicSoftware } from "../../shared/catalog";
import { baseLightsFor, CATEGORY_COVER_TONES, classifySource, extractDomain } from "../lib/picks";
import { Icon } from "./Icon";

export function SoftwareCard({
  item,
  categoryName,
  variant = "grid",
  lead = false,
  picked = false,
  lit = false,
  onTogglePick,
  onToggleLight,
  onInspect,
}: {
  item: PublicSoftware;
  categoryName?: string;
  variant?: "feature" | "grid";
  lead?: boolean;
  picked?: boolean;
  lit?: boolean;
  onTogglePick: (id: string) => void;
  onToggleLight: (id: string) => void;
  onInspect: (item: PublicSoftware) => void;
}) {
  const source = classifySource(item);
  const domain = extractDomain(item.homepage || item.downloadUrl);
  const same = !item.homepage || item.homepage === item.downloadUrl;
  const primaryLabel = same && !isDirectDownload(item.downloadUrl) ? "前往获取" : "官方下载";
  const lightCount = baseLightsFor(item) + (lit ? 1 : 0);
  const tone = CATEGORY_COVER_TONES[item.categoryId] ?? "tone-sage";
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [item.cover]);

  const hasCover = Boolean(item.cover && !coverFailed);

  const tags = (item.tags ?? []).slice(0, 3);
  const isFeature = variant === "feature";
  const cardClass = isFeature
    ? lead
      ? "feature-card feature-lead"
      : "feature-card"
    : "work-card";

  const content = (
    <>
      <button
        type="button"
        className={`cover soft-cover ${tone}${hasCover ? " has-photo" : ""}`}
        onClick={() => onInspect(item)}
        aria-label={`查看 ${item.name} 详情`}
      >
        {hasCover ? (
          <img
            className="soft-cover-img"
            src={item.cover}
            alt={`${item.name} 界面或官网截图`}
            loading="lazy"
            decoding="async"
            onError={() => setCoverFailed(true)}
          />
        ) : (
          <>
            <span className="soft-cover-orb" aria-hidden="true" />
            <span className="cover-icon-plate">
              <Icon src={item.icon} name={item.name} />
            </span>
          </>
        )}
        {item.recommendation ? (
          <span className="cover-badge">{item.recommendation}</span>
        ) : null}
        <span className="cover-domain">{domain || item.slug}</span>
      </button>

      <div className={isFeature ? "feature-copy" : "card-body"}>
        <p className="card-topline">
          <span className="card-kind">{categoryName ?? "装机软件"}</span>
          <span className="card-creator" title={domain || item.slug}>
            {domain || item.slug}
          </span>
        </p>

        <h3>
          <button
            type="button"
            className="card-title-link"
            onClick={() => onInspect(item)}
          >
            <span className="card-title-icon" aria-hidden="true">
              <Icon src={item.icon} name={item.name} />
            </span>
            <span className="card-title-text">{item.name}</span>
          </button>
        </h3>

        <p className="card-intro">{item.description}</p>

        <div className="access-notes">
          <span data-state="yes">{source.label}</span>
          {tags.map((tag) => (
            <span
              key={tag}
              data-state={tag === "付费" ? "no" : "yes"}
            >
              {tag}
            </span>
          ))}
        </div>

        <div className="card-actions">
          <a
            className="outbound"
            href={item.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {primaryLabel} ↗
          </a>
          <button
            type="button"
            className="mini-btn"
            aria-pressed={lit}
            title={lit ? "取消点亮" : "点亮推荐"}
            onClick={() => onToggleLight(item.id)}
          >
            ✦ <span>{lightCount}</span>
          </button>
          <button
            type="button"
            className="mini-btn"
            aria-pressed={picked}
            title={picked ? "移出装机单" : "加入装机单"}
            onClick={() => onTogglePick(item.id)}
          >
            <span>{picked ? "已加入" : "装机单"}</span>
          </button>
        </div>
      </div>
    </>
  );

  if (isFeature) {
    return <article className={cardClass}>{content}</article>;
  }
  return <li className={cardClass}>{content}</li>;
}
