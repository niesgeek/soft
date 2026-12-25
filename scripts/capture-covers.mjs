import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const DATA_PATH = path.join(ROOT, "data", "software.json");
const COVERS_DIR = path.join(ROOT, "public", "covers");
const FORCE = process.argv.includes("--force");
const ONLY_ARG = process.argv.find((arg) => arg.startsWith("--only="));
const ONLY_SLUGS = ONLY_ARG ? new Set(ONLY_ARG.slice("--only=".length).split(",")) : null;
const CONCURRENCY_ARG = process.argv.find((arg) => arg.startsWith("--concurrency="));
const CONCURRENCY = Math.max(1, Number(CONCURRENCY_ARG?.slice("--concurrency=".length) || 5));
const MIN_BYTES_ARG = process.argv.find((arg) => arg.startsWith("--min-bytes="));
const MIN_BYTES = Math.max(1500, Number(MIN_BYTES_ARG?.slice("--min-bytes=".length) || 2200));
const WAIT_MS_ARG = process.argv.find((arg) => arg.startsWith("--wait="));
const SETTLE_MS = Math.max(1200, Number(WAIT_MS_ARG?.slice("--wait=".length) || 2200));
const PROXY_ARG = process.argv.find((arg) => arg.startsWith("--proxy="));
const PROXY_SERVER = PROXY_ARG ? PROXY_ARG.slice("--proxy=".length).trim() : "";
const HEADED = process.argv.includes("--headed");

const BROWSER_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

const BROWSER_BIN = BROWSER_CANDIDATES.find((p) => fs.existsSync(p));
if (!BROWSER_BIN) {
  console.error("未找到本地 Chrome / Edge 浏览器。");
  process.exit(1);
}

const BLOCK_SIGNATURES = [
  "just a moment",
  "attention required",
  "verify you are human",
  "checking your browser",
  "cf-browser-verification",
  "access denied",
  "403 forbidden",
  "404 not found",
  "page not found",
  "sorry, you have been blocked",
  "enable javascript and cookies to continue",
  "pardon our interruption",
  "are you a robot",
  "bot protection",
  "无法访问此网站",
  "this site can't be reached",
  "err_connection_",
  "err_name_not_resolved",
  "err_timed_out",
  "err_ssl_",
  "err_cert_",
  "err_empty_response",
  "人机验证",
  "安全验证",
];

// 针对首页带登录弹窗或重视频动画的官方站点，优先截取更干净的官方下载/介绍页
const PREFERRED_CAPTURE_URLS = {
  bilibili: "https://app.bilibili.com/",
  feishu: "https://www.feishu.cn/download",
  "netease-music": "https://music.163.com/#/download",
  "cherry-studio": "https://cherry-ai.com/",
  rustdesk: "https://rustdesk.com/zh-cn/",
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pngBufferToWebp(pngBuf, webpPath) {
  const tmpPng = `${webpPath}.tmp.png`;
  fs.writeFileSync(tmpPng, pngBuf);
  try {
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-i",
        tmpPng,
        "-vf",
        "scale=960:540:force_original_aspect_ratio=increase,crop=960:540",
        "-c:v",
        "libwebp",
        "-quality",
        "82",
        webpPath,
      ],
      { stdio: "pipe" },
    );
  } finally {
    if (fs.existsSync(tmpPng)) fs.unlinkSync(tmpPng);
  }
}

function imageFileToWebp(srcPath, webpPath) {
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-i",
      srcPath,
      "-vf",
      "scale=960:540:force_original_aspect_ratio=increase,crop=960:540",
      "-c:v",
      "libwebp",
      "-quality",
      "82",
      webpPath,
    ],
    { stdio: "pipe" },
  );
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const onOpen = () => {
        cleanup();
        resolve();
      };
      const onErr = (err) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        this.ws.removeEventListener("open", onOpen);
        this.ws.removeEventListener("error", onErr);
      };
      this.ws.addEventListener("open", onOpen);
      this.ws.addEventListener("error", onErr);
    });

    this.ws.addEventListener("message", (event) => {
      let msg;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || "CDP error"));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params || {});
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method)?.delete(fn);
  }

  send(method, params = {}, timeoutMs = 15000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (res) => {
          clearTimeout(timer);
          resolve(res);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

async function waitForDevTools(port) {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await sleep(250);
  }
  throw new Error("Chrome DevTools 启动超时");
}

function isBlockedPage(title, text, finalUrl) {
  const urlStr = String(finalUrl || "").toLowerCase();
  if (!urlStr || urlStr.startsWith("chrome-error://") || urlStr === "about:blank") {
    return "chrome-error";
  }
  const titleLower = String(title || "").toLowerCase();
  const fullText = String(text || "");
  const hay = `${titleLower} ${fullText.slice(0, 800)}`.toLowerCase();
  if (hay.trim().length < 12) return "blank";
  for (const sig of BLOCK_SIGNATURES) {
    // 若页面正文很丰富且标题不含拦截词，避免误伤导航站正文中的词汇
    if (titleLower.includes(sig)) return sig;
    if (fullText.length < 700 && hay.includes(sig)) return sig;
  }
  return null;
}

async function tryGithubOpenGraph(url, webpPath) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "github.com") return false;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return false;
    const ogUrl = `https://opengraph.githubassets.com/softbox/${parts[0]}/${parts[1]}`;
    const res = await fetch(ogUrl, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4000) return false;
    const tmpFile = `${webpPath}.tmp.og.png`;
    fs.writeFileSync(tmpFile, buf);
    try {
      imageFileToWebp(tmpFile, webpPath);
      return fs.existsSync(webpPath) && fs.statSync(webpPath).size > 2000;
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  } catch {
    return false;
  }
}

async function captureUrl(port, url, webpPath) {
  const createRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
    method: "PUT",
  });
  const target = await createRes.json();
  const cdp = new CDPClient(target.webSocketDebuggerUrl);

  try {
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Network.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Network.setExtraHTTPHeaders", {
      headers: {
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      },
    });

    let loaded = false;
    let domReady = false;
    const offLoad = cdp.on("Page.loadEventFired", () => {
      loaded = true;
    });
    const offDom = cdp.on("Page.domContentEventFired", () => {
      domReady = true;
    });

    try {
      await cdp.send("Page.navigate", { url }, 26000);
    } catch (navErr) {
      // 若仅是 navigate 响应稍慢但 DOM 已开始加载，再给一点缓冲；否则直接抛出
      if (!domReady) throw navErr;
    }

    // 最多等待 14 秒；若 DOM 已就绪超过 4 秒仍未 load（常见于第三方统计脚本慢），直接进入稳定期
    const start = Date.now();
    let domReadyAt = 0;
    while (!loaded && Date.now() - start < 14000) {
      if (domReady && !domReadyAt) domReadyAt = Date.now();
      if (domReadyAt && Date.now() - domReadyAt >= 4500) break;
      await sleep(250);
    }
    offLoad();
    offDom();

    // 额外缓冲让首屏字体/图片/动画稳定
    await sleep(SETTLE_MS);

    const meta = await cdp.send(
      "Runtime.evaluate",
      {
        expression: `(() => {
          const title = document.title || '';
          const text = (document.body && document.body.innerText) ? document.body.innerText.trim() : '';
          const og = document.querySelector('meta[property="og:image"], meta[name="twitter:image"]')?.getAttribute('content') || '';
          const h = document.documentElement.scrollHeight || 0;
          return { title, text: text.slice(0, 800), og, h, url: location.href };
        })()`,
        returnByValue: true,
      },
      12000,
    );

    const info = meta?.result?.value || {};
    const reason = isBlockedPage(info.title, info.text, info.url);
    if (reason) {
      return { ok: false, reason: `blocked:${reason}` };
    }

    const shot = await cdp.send(
      "Page.captureScreenshot",
      {
        format: "png",
        fromSurface: true,
        clip: { x: 0, y: 0, width: 1280, height: 720, scale: 1 },
      },
      24000,
    );

    const pngBuf = Buffer.from(shot.data, "base64");
    pngBufferToWebp(pngBuf, webpPath);
    const size = fs.existsSync(webpPath) ? fs.statSync(webpPath).size : 0;
    // 小于阈值且页面文案极少时视为白屏/未渲染完成
    if (size < MIN_BYTES || (size < 3600 && (info.text || "").length < 30)) {
      if (fs.existsSync(webpPath)) fs.unlinkSync(webpPath);
      return { ok: false, reason: `too-small:${size}`, og: info.og, finalUrl: info.url };
    }
    return { ok: true, size };
  } finally {
    cdp.close();
    try {
      await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);
    } catch {
      // ignore
    }
  }
}

async function main() {
  fs.mkdirSync(COVERS_DIR, { recursive: true });
  const catalog = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const items = catalog.software.filter((item) => !ONLY_SLUGS || ONLY_SLUGS.has(item.slug));

  const port = 9337;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "softbox-chrome-"));
  const chromeArgs = [
    ...(HEADED ? [] : ["--headless=new"]),
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-extensions",
    "--mute-audio",
    "--window-size=1280,760",
  ];
  if (!HEADED) {
    chromeArgs.push("--disable-gpu");
  }
  if (PROXY_SERVER) {
    chromeArgs.push(`--proxy-server=${PROXY_SERVER}`);
  }
  chromeArgs.push("about:blank");
  const chrome = spawn(BROWSER_BIN, chromeArgs, { stdio: "ignore" });

  const summary = { captured: 0, skipped: 0, failed: [] };

  try {
    await waitForDevTools(port);
    console.log(`已连接 headless 浏览器，准备处理 ${items.length} 款软件…`);

    const concurrency = CONCURRENCY;
    let cursor = 0;

    async function worker() {
      while (cursor < items.length) {
        const idx = cursor++;
        const item = items[idx];
        const webpPath = path.join(COVERS_DIR, `${item.slug}.webp`);

        if (!FORCE && fs.existsSync(webpPath) && fs.statSync(webpPath).size >= MIN_BYTES) {
          summary.skipped += 1;
          continue;
        }

        const primaryUrl = PREFERRED_CAPTURE_URLS[item.slug] || item.homepage || item.downloadUrl;
        let result = { ok: false, reason: "init" };

        try {
          result = await captureUrl(port, primaryUrl, webpPath);
        } catch (err) {
          result = { ok: false, reason: err instanceof Error ? err.message : String(err) };
        }

        // 若子路径未截到且未受反爬拦截，尝试主域名首页
        if (!result.ok && !String(result.reason).startsWith("blocked:")) {
          try {
            const parsed = new URL(primaryUrl);
            if (parsed.pathname && parsed.pathname !== "/" && parsed.hostname !== "github.com") {
              result = await captureUrl(port, `${parsed.origin}/`, webpPath);
            }
          } catch {
            // ignore
          }
        }

        // 若官网未截到且下载页不同（且非安装包直链、非受拦截），再尝试下载页一次
        if (
          !result.ok &&
          !String(result.reason).startsWith("blocked:") &&
          item.downloadUrl &&
          item.downloadUrl !== primaryUrl &&
          !/\.(exe|msi|zip|7z|msix|appx)$/i.test(item.downloadUrl)
        ) {
          try {
            result = await captureUrl(port, item.downloadUrl, webpPath);
          } catch (err) {
            result = { ok: false, reason: err instanceof Error ? err.message : String(err) };
          }
        }

        // 若为 GitHub 开源仓库且直接页面受限，拉取官方 GitHub OpenGraph 预览图
        if (!result.ok) {
          const ghTarget = primaryUrl.includes("github.com")
            ? primaryUrl
            : item.downloadUrl.includes("github.com")
              ? item.downloadUrl
              : "";
          if (ghTarget) {
            const ogOk = await tryGithubOpenGraph(ghTarget, webpPath);
            if (ogOk) {
              result = { ok: true, size: fs.statSync(webpPath).size, source: "github-og" };
            }
          }
        }

        if (result.ok) {
          summary.captured += 1;
          console.log(
            `[OK ${summary.captured + summary.skipped}/${items.length}] ${item.slug} (${Math.round(result.size / 1024)} KB)`,
          );
        } else {
          summary.failed.push({ slug: item.slug, name: item.name, url: primaryUrl, reason: result.reason });
          console.log(`[SKIP] ${item.slug} — ${result.reason}`);
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    // 回写已生成的封面路径到 data/software.json
    let linkedCount = 0;
    for (const item of catalog.software) {
      const webpPath = path.join(COVERS_DIR, `${item.slug}.webp`);
      if (fs.existsSync(webpPath) && fs.statSync(webpPath).size >= 2000) {
        item.cover = `/covers/${item.slug}.webp`;
        linkedCount += 1;
      } else if (item.cover && item.cover.startsWith("/covers/")) {
        delete item.cover;
      }
    }
    fs.writeFileSync(DATA_PATH, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");

    console.log(
      `\n完成！本次新截: ${summary.captured}，已有跳过: ${summary.skipped}，当前总计绑定封面: ${linkedCount}/${catalog.software.length}，未截到: ${summary.failed.length}`,
    );
    if (summary.failed.length > 0) {
      console.log("未截到列表:");
      for (const f of summary.failed) {
        console.log(`  - ${f.slug} (${f.name}): ${f.reason} [${f.url}]`);
      }
    }
  } finally {
    try {
      chrome.kill("SIGKILL");
    } catch {
      // ignore
    }
    await sleep(300);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
