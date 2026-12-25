import raw from "../data/software.json";
import { validateCatalog, type Catalog } from "./catalog";

let cached: Catalog | null = null;

export function getSeedCatalog(): Catalog {
  if (!cached) {
    const result = validateCatalog(raw);
    if (!result.ok) {
      throw new Error(`种子数据无效：${result.errors.join("；")}`);
    }
    cached = result.catalog;
  }
  return structuredClone(cached);
}

// 仅升级已核对的旧快照。后台保存会更新时间，之后删除或取消推荐不会被重新补回。
export function upgradeLegacyCatalog(stored: Catalog): Catalog {
  if (stored.updatedAt !== "2026-12-08T10:02:08.000Z" ||
      stored.categories.length !== 10 || stored.software.length !== 76) return stored;

  const seed = getSeedCatalog();
  const categories = new Map(stored.categories.map(item => [item.id, item]));
  const software = new Map(stored.software.map(item => [item.id, item]));
  const newCategories = seed.categories.filter(item => !categories.has(item.id));
  const additions = seed.software.filter(item => !software.has(item.id));
  if (newCategories.length !== 4 || additions.length !== 19) return stored;

  const defaults = new Map(seed.software.map(item => [item.id, item]));
  const result = validateCatalog({
    updatedAt: seed.updatedAt,
    categories: [...stored.categories, ...newCategories],
    software: [
      ...stored.software.map(item => {
        const base = defaults.get(item.id);
        return { tags: base?.tags, recommendation: base?.recommendation, cover: base?.cover, ...item };
      }),
      ...additions,
    ],
  });
  return result.ok ? result.catalog : stored;
}
