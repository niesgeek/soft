import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TAGS, type PublicSoftware } from "../../shared/catalog";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { useCatalog } from "../lib/catalogStore";
import { classifySource, countSoftware, extractDomain } from "../lib/picks";
import { TextLink } from "../lib/router";

type RoamMode = "random" | "tag";
type DieFace = 1 | 2 | 3 | 4 | 5 | 6;

const FACE_ROTATIONS: Record<DieFace, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: -90, y: 0 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  5: { x: 90, y: 0 },
  6: { x: 0, y: 180 },
};

const FACE_PIPS: Record<DieFace, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function RoamPage() {
  const {
    catalog,
    pickSet,
    validPickCount,
    lightSet,
    categoryMap,
    togglePick,
    toggleLight,
    inspect,
  } = useCatalog();

  const [mode, setMode] = useState<RoamMode>("random");
  const [selectedTag, setSelectedTag] = useState<string>("装机必备");
  const [chosen, setChosen] = useState<PublicSoftware | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState<DieFace>(5);
  const [spin, setSpin] = useState<{ x: number; y: number }>({ x: -20, y: 26 });
  const [rollCount, setRollCount] = useState(0);
  const timerRef = useRef<number>(0);

  const pool = useMemo(() => {
    if (!catalog) return [];
    if (mode === "tag") {
      const matched = catalog.software.filter((item) => item.tags?.includes(selectedTag));
      return matched.length > 0 ? matched : catalog.software;
    }
    return catalog.software;
  }, [catalog, mode, selectedTag]);

  useEffect(() => {
    setCoverFailed(false);
  }, [chosen?.cover]);

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current);
    };
  }, []);

  const rollDice = useCallback(() => {
    if (pool.length === 0 || rolling) return;

    const nextFace = (Math.floor(Math.random() * 6) + 1) as DieFace;
    const base = FACE_ROTATIONS[nextFace];
    const motionOff =
      document.documentElement.dataset.motion === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    setRolling(true);
    setRollCount((c) => c + 1);

    if (motionOff) {
      setFace(nextFace);
      setSpin({ x: base.x, y: base.y });
      const candidates =
        pool.length > 1 && chosen ? pool.filter((item) => item.id !== chosen.id) : pool;
      const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0] ?? null;
      setChosen(pick);
      setRolling(false);
      return;
    }

    setSpin((prev) => {
      const curTurnX = Math.round(prev.x / 360) * 360;
      const curTurnY = Math.round(prev.y / 360) * 360;
      const extraX = (2 + Math.floor(Math.random() * 2)) * 360;
      const extraY = (2 + Math.floor(Math.random() * 2)) * 360;
      return {
        x: curTurnX + extraX + base.x,
        y: curTurnY + extraY + base.y,
      };
    });

    timerRef.current = window.setTimeout(() => {
      setFace(nextFace);
      const candidates =
        pool.length > 1 && chosen ? pool.filter((item) => item.id !== chosen.id) : pool;
      const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0] ?? null;
      setChosen(pick);
      setRolling(false);
    }, 860);
  }, [pool, rolling, chosen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.metaKey || event.ctrlKey || event.altKey) return;
      const tagName = (event.target as HTMLElement | null)?.tagName;
      if (
        tagName === "INPUT" ||
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        tagName === "BUTTON" ||
        tagName === "A"
      ) {
        return;
      }
      event.preventDefault();
      rollDice();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rollDice]);

  return (
    <div className="page-sub page-roam">
      <a className="skip" href="#main">
        跳到主要内容
      </a>
      <Header savedCount={validPickCount} />

      <main id="main" className="roam-main">
        <section className="portal-page dice-page" aria-label="软件盲选">
            <header className="portal-heading">
              <span className="kicker">RANDOM PICK · 手气不错</span>
              <h1 className="portal-title">软件盲选</h1>
              <nav className="roam-mode-links" aria-label="盲选模式">
                <button
                  type="button"
                  aria-current={mode === "random" ? "page" : undefined}
                  onClick={() => setMode("random")}
                >
                  全库盲选
                </button>
                <button
                  type="button"
                  aria-current={mode === "tag" ? "page" : undefined}
                  onClick={() => setMode("tag")}
                >
                  按标签盲选
                </button>
              </nav>

              {mode === "tag" ? (
                <fieldset className="portal-moods">
                  <legend>偏好标签</legend>
                  {TAGS.map((tag) => (
                    <label key={tag}>
                      <input
                        type="radio"
                        name="roam-tag"
                        checked={selectedTag === tag}
                        onChange={() => setSelectedTag(tag)}
                      />
                      {tag}
                    </label>
                  ))}
                </fieldset>
              ) : null}
            </header>

            <div className="portal-center dice-center">
              <div className={chosen ? "dice-arena is-compact" : "dice-arena"}>
                <button
                  type="button"
                  className={rolling ? "dice-trigger is-rolling" : "dice-trigger"}
                  onClick={rollDice}
                  disabled={rolling || pool.length === 0}
                  aria-label={rolling ? "正在摇色子" : "点击摇色子，盲选一款软件"}
                >
                  <span className="dice-scene" aria-hidden="true">
                    <span
                      className="dice-cube"
                      style={{
                        transform: `rotateX(${spin.x}deg) rotateY(${spin.y}deg)`,
                      }}
                    >
                      {([1, 2, 3, 4, 5, 6] as DieFace[]).map((n) => (
                        <span key={n} className={`dice-face face-${n}`}>
                          {Array.from({ length: 9 }, (_, cell) => (
                            <span
                              key={cell}
                              className={
                                FACE_PIPS[n].includes(cell)
                                  ? n === 1
                                    ? "pip is-red"
                                    : "pip"
                                  : "pip-empty"
                              }
                            />
                          ))}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="dice-shadow" aria-hidden="true" />
                  {rollCount > 0 ? (
                    <span key={rollCount} className="dice-burst" aria-hidden="true" />
                  ) : null}
                </button>

                {!chosen ? (
                  <button
                    type="button"
                    className="btn dice-cta-btn"
                    onClick={rollDice}
                    disabled={rolling || pool.length === 0}
                  >
                    {rolling ? "色子翻滚中…" : "摇一摇 · 盲选一波"}
                  </button>
                ) : null}
              </div>

              {chosen ? (
                <article
                  className={rolling ? "portal-result-card is-updating" : "portal-result-card"}
                >
                  <div className="dice-result-banner">
                    <span className="dice-pill">🎲 掷出 {face} 点</span>
                    <span className="dice-pill-note">
                      从 {pool.length} 款精选软件中摇中这款
                    </span>
                  </div>

                  {chosen.cover && !coverFailed ? (
                    <button
                      type="button"
                      className="roam-cover-shot"
                      onClick={() => inspect(chosen)}
                      aria-label={`查看 ${chosen.name} 核验详情`}
                    >
                      <img
                        src={chosen.cover}
                        alt={`${chosen.name} 界面或官网截图`}
                        decoding="async"
                        onError={() => setCoverFailed(true)}
                      />
                    </button>
                  ) : null}

                  <div className="portal-result-head">
                    <div className="cover-icon-plate">
                      <Icon src={chosen.icon} name={chosen.name} />
                    </div>
                    <div>
                      <p className="card-topline">
                        <span className="card-kind">
                          {categoryMap.get(chosen.categoryId) ?? "精选软件"}
                        </span>
                        <span className="card-creator">
                          {extractDomain(chosen.homepage || chosen.downloadUrl)}
                        </span>
                      </p>
                      <h2>{chosen.name}</h2>
                    </div>
                  </div>

                  <p className="portal-result-desc">{chosen.description}</p>

                  <div className="access-notes">
                    <span data-state="yes">{classifySource(chosen).label}</span>
                    {(chosen.tags ?? []).map((t) => (
                      <span key={t} data-state={t === "付费" ? "no" : "yes"}>
                        {t}
                      </span>
                    ))}
                  </div>

                  <div className="detail-actions">
                    <a
                      className="btn"
                      href={chosen.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      直达官方下载 ↗
                    </a>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => inspect(chosen)}
                    >
                      核验详情
                    </button>
                    <button
                      type="button"
                      className={pickSet.has(chosen.id) ? "btn lime" : "btn ghost"}
                      onClick={() => togglePick(chosen.id)}
                    >
                      {pickSet.has(chosen.id) ? "✓ 已在装机单" : "+ 加入装机单"}
                    </button>
                    <button
                      type="button"
                      className="mini-btn"
                      aria-pressed={lightSet.has(chosen.id)}
                      onClick={() => toggleLight(chosen.id)}
                    >
                      ✦ 点亮
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={rollDice}
                      disabled={rolling}
                    >
                      {rolling ? "摇色子中…" : "再摇一次 🎲"}
                    </button>
                  </div>
                </article>
              ) : null}
            </div>

            <div className="portal-bottom">
              <p className="portal-status">
                {rolling
                  ? "色子正在翻滚，稍等落定…"
                  : "点击色子或按空格键，从精选常用与开源软件中随机盲选"}
              </p>
              <p className="roam-extension-link">
                <TextLink href="/catalog">或者直接浏览完整软件库 →</TextLink>
              </p>
            </div>
        </section>
      </main>

      <Footer
        totalSoftware={countSoftware(catalog?.software)}
        totalCategories={catalog?.categories.length ?? 0}
      />
    </div>
  );
}
