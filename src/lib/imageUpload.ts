import { extractDomain } from "./picks";

export function faviconImUrl(url: string): string {
  const host = extractDomain(url);
  return host ? `https://a.favicon.im/${host}` : "";
}

function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return 0;
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("图片读取失败，请确认文件未损坏"));
    };
    img.src = objectUrl;
  });
}

/**
 * 将本地上传的软件/官网截图在浏览器端压缩并顶部对齐裁切为 16:9（960x540）WebP（不支持时回退 JPEG）
 */
export async function compressCoverToDataUrl(file: File): Promise<{
  dataUrl: string;
  bytes: number;
  width: number;
  height: number;
}> {
  if (!file.type.startsWith("image/")) {
    throw new Error("请选择图片文件（PNG / JPG / WebP）");
  }
  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW < 16 || srcH < 16) {
    throw new Error("图片尺寸过小，无法作为封面截图");
  }

  const targetW = 960;
  const targetH = 540;
  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > targetRatio) {
    // 过宽：居中裁切左右
    sw = Math.round(srcH * targetRatio);
    sx = Math.round((srcW - sw) / 2);
  } else if (srcRatio < targetRatio) {
    // 过高：顶部对齐裁切，保留窗口标题栏与首屏内容
    sh = Math.round(srcW / targetRatio);
    sy = 0;
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("浏览器不支持画布压缩，请换用现代浏览器");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL("image/webp", 0.82);
  if (!dataUrl.startsWith("data:image/webp")) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.84);
  }
  let bytes = estimateDataUrlBytes(dataUrl);
  if (bytes > 360 * 1024) {
    const fallbackMime = dataUrl.startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
    dataUrl = canvas.toDataURL(fallbackMime, 0.68);
    bytes = estimateDataUrlBytes(dataUrl);
  }
  if (bytes > 440 * 1024) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.62);
    bytes = estimateDataUrlBytes(dataUrl);
  }
  return { dataUrl, bytes, width: targetW, height: targetH };
}
