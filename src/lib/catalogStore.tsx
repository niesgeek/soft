import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PublicCatalog, PublicSoftware } from "../../shared/catalog";
import { SoftwareDetailModal } from "../components/SoftwareDetailModal";
import { loadPublicCatalog } from "./api";
import {
  LIGHTS_KEY,
  PICKS_KEY,
  readLights,
  readPicks,
  writeLights,
  writePicks,
} from "./picks";

type CatalogContextValue = {
  catalog: PublicCatalog | null;
  error: string;
  picks: string[];
  pickSet: Set<string>;
  validPickCount: number;
  lights: string[];
  lightSet: Set<string>;
  categoryMap: Map<string, string>;
  togglePick: (id: string) => void;
  clearPicks: () => void;
  toggleLight: (id: string) => void;
  inspect: (item: PublicSoftware) => void;
  notify: (message: string) => void;
  copyPickManifest: () => Promise<void>;
  copyUrl: (url: string) => Promise<void>;
};

const CatalogContext = createContext<CatalogContextValue | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [error, setError] = useState("");
  const [picks, setPicks] = useState<string[]>(() => readPicks());
  const [lights, setLights] = useState<string[]>(() => readLights());
  const [inspecting, setInspecting] = useState<PublicSoftware | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    let cancelled = false;
    loadPublicCatalog()
      .then((data) => {
        if (!cancelled) setCatalog(data);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : "目录暂时没有加载出来");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key === PICKS_KEY) setPicks(readPicks());
      if (!event.key || event.key === LIGHTS_KEY) setLights(readLights());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  const pickSet = useMemo(() => new Set(picks), [picks]);
  const lightSet = useMemo(() => new Set(lights), [lights]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!catalog) return map;
    for (const cat of catalog.categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [catalog]);

  const validPickCount = useMemo(() => {
    if (!catalog) return picks.length;
    const ids = new Set(catalog.software.map((item) => item.id));
    return picks.filter((id) => ids.has(id)).length;
  }, [catalog, picks]);

  const togglePick = useCallback(
    (id: string) => {
      const exists = picks.includes(id);
      const next = exists ? picks.filter((entry) => entry !== id) : [...picks, id];
      setPicks(next);
      const name = catalog?.software.find((entry) => entry.id === id)?.name ?? "该软件";
      if (!writePicks(next)) {
        setToast("无法写入浏览器存储，仅在当前页面生效");
      } else {
        setToast(exists ? `已移出装机单 · ${name}` : `已加入装机单 · ${name}`);
      }
    },
    [catalog, picks],
  );

  const clearPicks = useCallback(() => {
    if (!window.confirm("清空本机装机单里的全部软件？")) return;
    setPicks([]);
    setToast(writePicks([]) ? "已清空本地装机单" : "清除失败");
  }, []);

  const toggleLight = useCallback(
    (id: string) => {
      const exists = lights.includes(id);
      const next = exists ? lights.filter((entry) => entry !== id) : [...lights, id];
      setLights(next);
      writeLights(next);
      setToast(exists ? "已取消点亮" : "已点亮推荐 ✦");
    },
    [lights],
  );

  const inspect = useCallback((item: PublicSoftware) => {
    setInspecting(item);
  }, []);

  const copyUrl = useCallback(async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setToast("官方链接已复制");
    } catch {
      setToast("复制失败，请手动复制链接");
    }
  }, []);

  const copyPickManifest = useCallback(async () => {
    if (!catalog) return;
    const selected = catalog.software.filter((item) => pickSet.has(item.id));
    if (selected.length === 0) {
      setToast("装机单还是空的");
      return;
    }
    const lines = selected.map((item, idx) => `${idx + 1}. ${item.name} — ${item.downloadUrl}`);
    const content = `软匣 · Softbox 软件清单（共 ${selected.length} 款）\n${lines.join("\n")}`;
    try {
      await navigator.clipboard.writeText(content);
      setToast(`已复制 ${selected.length} 款软件的官方下载清单`);
    } catch {
      setToast("复制失败，请手动查看链接");
    }
  }, [catalog, pickSet]);

  return (
    <CatalogContext.Provider
      value={{
        catalog,
        error,
        picks,
        pickSet,
        validPickCount,
        lights,
        lightSet,
        categoryMap,
        togglePick,
        clearPicks,
        toggleLight,
        inspect,
        notify,
        copyPickManifest,
        copyUrl,
      }}
    >
      {children}

      {inspecting ? (
        <SoftwareDetailModal
          item={inspecting}
          categoryName={categoryMap.get(inspecting.categoryId)}
          picked={pickSet.has(inspecting.id)}
          lit={lightSet.has(inspecting.id)}
          onTogglePick={() => togglePick(inspecting.id)}
          onToggleLight={() => toggleLight(inspecting.id)}
          onClose={() => setInspecting(null)}
          onCopyUrl={(url) => void copyUrl(url)}
        />
      ) : null}

      <div className={toast ? "toast show" : "toast"} role="status" aria-live="polite">
        {toast}
      </div>
    </CatalogContext.Provider>
  );
}

export function useCatalog(): CatalogContextValue {
  const value = useContext(CatalogContext);
  if (!value) throw new Error("useCatalog 需要 CatalogProvider");
  return value;
}
