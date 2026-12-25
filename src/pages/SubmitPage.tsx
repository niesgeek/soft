import { useMemo, useState, type FormEvent } from "react";
import { slugify, TAGS, type SoftwareSubmission } from "../../shared/catalog";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { api } from "../lib/api";
import { useCatalog } from "../lib/catalogStore";
import { countSoftware, extractDomain } from "../lib/picks";
import { TextLink } from "../lib/router";

const SUBMISSIONS_KEY = "soft-submissions";

type LocalSubmission = {
  code: string;
  name: string;
  slug: string;
  downloadUrl: string;
  homepage: string;
  categoryId: string;
  categoryName: string;
  tags: string[];
  description: string;
  icon: string;
  cover?: string;
  note: string;
  createdAt: string;
};

function readSubmissions(): LocalSubmission[] {
  try {
    const raw = localStorage.getItem(SUBMISSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LocalSubmission[]) : [];
  } catch {
    return [];
  }
}

function writeSubmissions(items: LocalSubmission[]): void {
  try {
    localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function isValidHttps(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function toCatalogJson(item: LocalSubmission): string {
  const host = extractDomain(item.homepage || item.downloadUrl);
  const icon =
    item.icon || (host ? `https://www.google.com/s2/favicons?domain=${host}&sz=128` : "");
  return JSON.stringify(
    {
      id: item.slug,
      name: item.name,
      slug: item.slug,
      description: item.description,
      categoryId: item.categoryId,
      icon,
      ...(item.cover ? { cover: item.cover } : {}),
      downloadUrl: item.downloadUrl,
      homepage: item.homepage || item.downloadUrl,
      ...(item.tags.length > 0 ? { tags: item.tags } : {}),
      sort: 999,
      enabled: true,
    },
    null,
    2,
  );
}

export function SubmitPage() {
  const { catalog, validPickCount, notify } = useCatalog();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [homepage, setHomepage] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [tags, setTags] = useState<string[]>(["免费"]);
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("");
  const [cover, setCover] = useState("");
  const [note, setNote] = useState("");
  const [agree, setAgree] = useState(false);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<LocalSubmission | null>(null);
  const [submissions, setSubmissions] = useState<LocalSubmission[]>(() => readSubmissions());

  const duplicate = useMemo(() => {
    if (!catalog) return null;
    const trimmedName = name.trim().toLowerCase();
    const trimmedUrl = downloadUrl.trim().toLowerCase();
    if (!trimmedName && !trimmedUrl) return null;
    return (
      catalog.software.find(
        (item) =>
          (trimmedName && item.name.toLowerCase() === trimmedName) ||
          (trimmedUrl &&
            (item.downloadUrl.toLowerCase() === trimmedUrl ||
              (item.homepage && item.homepage.toLowerCase() === trimmedUrl))),
      ) ?? null
    );
  }, [catalog, name, downloadUrl]);

  const selectedCategoryName =
    catalog?.categories.find((c) => c.id === categoryId)?.name ?? "未选择";

  function toggleTag(tag: string) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }

  function nextFromStep1() {
    setFormError("");
    if (!name.trim()) {
      setFormError("请填写软件名称。");
      return;
    }
    if (!isValidHttps(downloadUrl)) {
      setFormError("请填写有效的 https:// 官方下载地址或开源发布页。");
      return;
    }
    if (homepage.trim() && !isValidHttps(homepage)) {
      setFormError("官网地址需为有效的 https:// 链接，或留空。");
      return;
    }
    if (!categoryId) {
      setFormError("请为这款软件选择一个最贴切的场景分类。");
      return;
    }
    setStep(2);
  }

  function nextFromStep2() {
    setFormError("");
    const len = description.trim().length;
    if (len < 12) {
      setFormError("软件简介至少写 12 个字，帮助大家一眼看懂它的用途。");
      return;
    }
    if (len > 120) {
      setFormError("软件简介请控制在 120 字以内。");
      return;
    }
    if (icon.trim() && !isValidHttps(icon) && !icon.trim().startsWith("/")) {
      setFormError("图标地址需为 https:// 链接或站内路径，也可留空自动获取。");
      return;
    }
    if (cover.trim() && !isValidHttps(cover) && !cover.trim().startsWith("/")) {
      setFormError("封面截图地址需为 https:// 链接或站内路径，也可留空。");
      return;
    }
    setStep(3);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setFormError("");
    if (!agree) {
      setFormError("请先勾选确认链接为官方来源且同意收录原则。");
      return;
    }
    const cleanName = name.trim();
    const generatedSlug =
      slugify(cleanName) ||
      slugify(extractDomain(downloadUrl).split(".")[0] ?? "") ||
      `soft-${Date.now().toString(36)}`;

    setSubmitting(true);
    try {
      const result = await api<{ submission: SoftwareSubmission }>("/api/submissions", {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          name: cleanName,
          slug: generatedSlug,
          downloadUrl: downloadUrl.trim(),
          homepage: homepage.trim(),
          categoryId,
          tags,
          description: description.trim(),
          icon: icon.trim(),
          cover: cover.trim(),
          note: note.trim(),
        }),
      });
      const saved = result.submission;
      const entry: LocalSubmission = {
        code: saved.code,
        name: saved.name,
        slug: saved.slug,
        downloadUrl: saved.downloadUrl,
        homepage: saved.homepage,
        categoryId: saved.categoryId,
        categoryName: selectedCategoryName,
        tags: saved.tags ?? [],
        description: saved.description,
        icon: saved.icon,
        ...(saved.cover ? { cover: saved.cover } : {}),
        note: saved.note,
        createdAt: saved.createdAt,
      };

      const next = [entry, ...submissions].slice(0, 30);
      setSubmissions(next);
      writeSubmissions(next);
      setReceipt(entry);
      notify(`已提交审核 · 回执码 ${entry.code}`);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "提交失败，请稍后重试。");
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setStep(1);
    setName("");
    setDownloadUrl("");
    setHomepage("");
    setCategoryId("");
    setTags(["免费"]);
    setDescription("");
    setIcon("");
    setCover("");
    setNote("");
    setAgree(false);
    setFormError("");
    setReceipt(null);
  }

  async function copyEntryJson(item: LocalSubmission) {
    try {
      await navigator.clipboard.writeText(toCatalogJson(item));
      notify("已复制标准 JSON 条目");
    } catch {
      notify("复制失败，请手动复制");
    }
  }

  function removeSubmission(code: string) {
    const next = submissions.filter((item) => item.code !== code);
    setSubmissions(next);
    writeSubmissions(next);
    notify("已撤回该条本地提交记录");
  }

  return (
    <div className="page-sub">
      <a className="skip" href="#main">
        跳到主要内容
      </a>
      <Header savedCount={validPickCount} />

      <main id="main">
        <div className="wrap">
          <div className="page-head">
            <span className="kicker">软件推荐 · SUBMIT SOFTWARE</span>
            <h1>提交一款好软件</h1>
            <p>
              无论是日常离不开的效率工具，还是冷门惊艳的开源佳作，都欢迎推荐进软匣。我们只收官方源头，不收捆绑壳与商业软文。
            </p>
          </div>

          <div className="form-grid">
            <div className="form-card">
              {receipt ? (
                <div className="submit-success">
                  <div className="notice">
                    <span className="kicker">提交回执 · {receipt.code}</span>
                    <h2>已提交至管理员审核：{receipt.name}</h2>
                    <p>
                      你的推荐已进入后台待审核队列，管理员核验官方源头并通过后将自动上架至软匣。你也可以复制下方标准 JSON 留存备份。
                    </p>
                  </div>

                  <pre className="json-preview">
                    <code>{toCatalogJson(receipt)}</code>
                  </pre>

                  <div className="detail-actions">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => void copyEntryJson(receipt)}
                    >
                      复制标准 JSON
                    </button>
                    <button type="button" className="btn ghost" onClick={resetForm}>
                      继续推荐下一款
                    </button>
                    <TextLink href="/catalog" className="btn ghost">
                      返回软件库
                    </TextLink>
                  </div>
                </div>
              ) : (
                <form onSubmit={onSubmit} noValidate>
                  <div className="stepper" aria-label="提交步骤">
                    <span className={step === 1 ? "on" : undefined}>1 填写入口</span>
                    <span className={step === 2 ? "on" : undefined}>2 写点介绍</span>
                    <span className={step === 3 ? "on" : undefined}>3 核对提交</span>
                  </div>

                  {formError ? <div className="notice error">{formError}</div> : null}

                  {step === 1 ? (
                    <div>
                      <div className="field-row">
                        <label htmlFor="sub-name">软件名称 *</label>
                        <input
                          id="sub-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="例如：Everything、LocalSend、OBS Studio"
                          maxLength={48}
                          required
                        />
                      </div>

                      <div className="field-row">
                        <label htmlFor="sub-dl">官方下载地址 / 开源发布页 *</label>
                        <input
                          id="sub-dl"
                          type="url"
                          value={downloadUrl}
                          onChange={(e) => setDownloadUrl(e.target.value)}
                          placeholder="https://github.com/... 或官网下载页"
                          maxLength={500}
                          required
                        />
                        <small>仅接受 https:// 官方下载页、GitHub Releases 或安装包直链。</small>
                      </div>

                      {duplicate ? (
                        <div className="notice">
                          提示：软件库中已收录「<b>{duplicate.name}</b>」，如果链接有更新，可在第 2 步备注中说明。
                        </div>
                      ) : null}

                      <div className="field-row">
                        <label htmlFor="sub-home">官方网站（可选）</label>
                        <input
                          id="sub-home"
                          type="url"
                          value={homepage}
                          onChange={(e) => setHomepage(e.target.value)}
                          placeholder="https://…（若与下载地址相同可留空）"
                          maxLength={500}
                        />
                      </div>

                      <div className="field-row">
                        <label htmlFor="sub-cat">所属场景分类 *</label>
                        <select
                          id="sub-cat"
                          value={categoryId}
                          onChange={(e) => setCategoryId(e.target.value)}
                          required
                        >
                          <option value="">请选择分类</option>
                          {catalog?.categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field-row">
                        <label>属性标签（可多选）</label>
                        <div className="checks">
                          {TAGS.map((tag) => (
                            <label key={tag}>
                              <input
                                type="checkbox"
                                checked={tags.includes(tag)}
                                onChange={() => toggleTag(tag)}
                              />
                              {tag}
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="step-actions">
                        <button type="button" className="btn" onClick={nextFromStep1}>
                          下一步：写点介绍 →
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {step === 2 ? (
                    <div>
                      <div className="field-row">
                        <label htmlFor="sub-desc">
                          为什么值得收进软匣？用简洁的话介绍它 *（{description.trim().length}/120 字）
                        </label>
                        <textarea
                          id="sub-desc"
                          rows={4}
                          maxLength={120}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="例如：轻量极速的本地文件搜索工具，瞬时建立 NTFS 索引，几乎不占内存。"
                          required
                        />
                        <small>12–120 字，直白说清核心用途与亮点即可。</small>
                      </div>

                      <div className="field-row">
                        <label htmlFor="sub-icon">图标地址（可选）</label>
                        <input
                          id="sub-icon"
                          type="url"
                          value={icon}
                          onChange={(e) => setIcon(e.target.value)}
                          placeholder="留空将自动按官方域名匹配站点图标"
                          maxLength={500}
                        />
                      </div>

                      <div className="field-row">
                        <label htmlFor="sub-cover">封面截图地址（可选）</label>
                        <input
                          id="sub-cover"
                          type="url"
                          value={cover}
                          onChange={(e) => setCover(e.target.value)}
                          placeholder="https://…（可选，留空由管理员审核时补充）"
                          maxLength={500}
                        />
                      </div>

                      <div className="field-row">
                        <label htmlFor="sub-note">补充说明（可选）</label>
                        <textarea
                          id="sub-note"
                          rows={3}
                          maxLength={300}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="如开源协议、便携版说明、替代哪款同类软件等"
                        />
                      </div>

                      <div className="step-actions">
                        <button type="button" className="btn ghost" onClick={() => setStep(1)}>
                          ← 上一步
                        </button>
                        <button type="button" className="btn" onClick={nextFromStep2}>
                          下一步：核对信息 →
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {step === 3 ? (
                    <div>
                      <div className="notice submit-summary">
                        <p>
                          <b>{name.trim()}</b> · {selectedCategoryName}
                        </p>
                        <p className="break-url">{downloadUrl.trim()}</p>
                        <p>{description.trim()}</p>
                        {tags.length > 0 ? (
                          <div className="access-notes">
                            {tags.map((t) => (
                              <span key={t} data-state={t === "付费" ? "no" : "yes"}>
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <label className="agree-row">
                        <input
                          type="checkbox"
                          checked={agree}
                          onChange={(e) => setAgree(e.target.checked)}
                        />
                        <span>
                          我确认链接指向软件官网或开源发布页，无第三方捆绑安装器，且描述真实客观。
                        </span>
                      </label>

                      <div className="step-actions">
                        <button type="button" className="btn ghost" onClick={() => setStep(2)} disabled={submitting}>
                          ← 返回修改
                        </button>
                        <button type="submit" className="btn" disabled={submitting}>
                          {submitting ? "正在提交审核…" : "确认提交审核"}
                        </button>
                      </div>
                      <p className="submit-footnote">
                        <small>
                          提交后将进入后台待审核队列，管理员核验通过后即可正式上架。
                        </small>
                      </p>
                    </div>
                  ) : null}
                </form>
              )}
            </div>

            <aside className="reading-col" aria-label="收录原则与提交记录">
              <div className="side-card">
                <span className="kicker">收录原则</span>
                <h3>趁手、干净，直达源头</h3>
                <p className="side-note">
                  我们重点收集日常高频好用的常用软件，以及免费透明的开源软件。拒绝推广包装站、高速下载器与诱导付费壳。
                </p>
              </div>

              <div className="side-card">
                <h3>我们偏爱这些特质</h3>
                <ul className="topic-list">
                  <li>
                    <b>官方或开源源头</b>
                    <p>优先官网直链、微软官方页或 GitHub / SourceForge 发布页。</p>
                  </li>
                  <li>
                    <b>克制与专注</b>
                    <p>做好一件事的小工具，比臃肿的全家桶更受欢迎。</p>
                  </li>
                  <li>
                    <b>持续维护</b>
                    <p>在当前主流 Windows 环境下稳定可用，无恶意广告弹窗。</p>
                  </li>
                </ul>
              </div>

              <div className="side-card">
                <span className="kicker">本机记录 · {submissions.length} 条</span>
                {submissions.length === 0 ? (
                  <p className="side-note" style={{ marginTop: 8, marginBottom: 0 }}>
                    提交后的软件回执会显示在这里，方便随时复制标准 JSON 或撤回。
                  </p>
                ) : (
                  <ul className="topic-list">
                    {submissions.map((item) => (
                      <li key={item.code}>
                        <div className="topic-row">
                          <b>{item.name}</b>
                          <span className="topic-row-count">{item.code}</span>
                        </div>
                        <p>
                          {item.categoryName} · {item.createdAt.slice(0, 10)}
                        </p>
                        <div className="sub-item-actions">
                          <button
                            type="button"
                            className="text-link-btn"
                            onClick={() => void copyEntryJson(item)}
                          >
                            复制 JSON
                          </button>
                          <button
                            type="button"
                            className="text-link-btn danger-link"
                            onClick={() => removeSubmission(item.code)}
                          >
                            撤回
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        </div>
      </main>

      <Footer
        totalSoftware={countSoftware(catalog?.software)}
        totalCategories={catalog?.categories.length ?? 0}
      />
    </div>
  );
}
