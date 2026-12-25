import rawSites from "../data/sites.json";
import { slugify } from "./catalog";

export type SitePricingType = "free" | "freemium" | "paid";
export type SiteStatus = "active" | "testing" | "offline";
export type DonationStatus = "pending" | "approved" | "rejected";

export type SiteCategory = {
  id: string;
  name: string;
  slug: string;
  icon: string;
  description: string;
  sortOrder: number;
  visible: boolean;
};

export type SiteEntry = {
  id: string;
  categoryId: string;
  name: string;
  domain: string;
  avatar: string;
  icon?: string;
  pricingType: SitePricingType;
  badge: string;
  featured: boolean;
  sortOrder: number;
  status: SiteStatus;
  visible: boolean;
  allowDonation: boolean;
  summary: string;
  url: string;
  ctaText: string;
  welfare: string;
  quotaSummary: string;
  quotaNote: string;
  promoCode: string;
  requireKyc: boolean;
  registrationMode: string;
  models: string[];
  tags: string[];
  rulesTitle: string;
  rules: string[];
  createdAt: string;
};

export type SiteFaq = {
  id: string;
  question: string;
  answer: string;
};

export type SiteSettings = {
  siteName: string;
  siteSubtitle: string;
  announcement: string;
  showAnnouncement: boolean;
  showCompareTable: boolean;
  showFaq: boolean;
  footerDisclaimer: string;
};

export type SiteDirectory = {
  version: number;
  updatedAt: string;
  settings: SiteSettings;
  categories: SiteCategory[];
  sites: SiteEntry[];
  faqs: SiteFaq[];
};

export type SiteDonation = {
  id: string;
  siteId: string;
  siteName: string;
  inviteCode: string;
  donorName: string;
  note: string;
  status: DonationStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewNote?: string;
};

export type PublicSiteDonation = Pick<
  SiteDonation,
  "id" | "siteId" | "inviteCode" | "donorName" | "note" | "createdAt"
>;

export type PublicSiteDirectory = {
  updatedAt: string;
  settings: SiteSettings;
  categories: Omit<SiteCategory, "visible">[];
  sites: Omit<SiteEntry, "visible">[];
  faqs: SiteFaq[];
  donations: PublicSiteDonation[];
};

export type ValidateSiteDirectoryResult =
  | { ok: true; directory: SiteDirectory }
  | { ok: false; errors: string[] };

export type ValidateDonationResult =
  | {
      ok: true;
      donation: {
        siteId: string;
        inviteCode: string;
        donorName: string;
        note: string;
      };
    }
  | { ok: false; errors: string[] };

let cachedSites: SiteDirectory | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function extractSiteDomain(url: string, explicitDomain = ""): string {
  const cleanExplicit = explicitDomain
    .trim()
    .replace(/^https?:\/\//i, "")
    .split("/")[0];
  if (cleanExplicit) return cleanExplicit.replace(/^www\./i, "");
  try {
    return new URL(url.trim()).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

export function siteIconUrl(site: Pick<SiteEntry, "icon" | "domain" | "url">): string {
  if (site.icon?.trim()) return site.icon.trim();
  const host = extractSiteDomain(site.url, site.domain);
  return host ? `https://a.favicon.im/${host}` : "";
}

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return [...new Set(value.map((item) => String(item).trim()).filter(Boolean))].slice(0, 20);
  }
  if (typeof value === "string") {
    return [
      ...new Set(
        value
          .split(/[\n,]+/)
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ].slice(0, 20);
  }
  return [];
}

export function validateSiteDirectory(input: unknown): ValidateSiteDirectoryResult {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["网站库必须是 JSON 对象"] };
  }
  if (!Array.isArray(input.categories) || input.categories.length === 0) {
    errors.push("网站分类不能为空");
  }
  if (!Array.isArray(input.sites)) {
    errors.push("sites 必须是数组");
  }
  if (errors.length > 0) return { ok: false, errors };

  const rawCategories = input.categories as unknown[];
  const rawSites = input.sites as unknown[];
  const categories: SiteCategory[] = [];
  const catIds = new Set<string>();

  rawCategories.forEach((rawCat, index) => {
    if (!isRecord(rawCat)) {
      errors.push(`网站分类 #${index + 1} 无效`);
      return;
    }
    const name = typeof rawCat.name === "string" ? rawCat.name.trim() : "";
    const id =
      typeof rawCat.id === "string" && rawCat.id.trim()
        ? slugify(rawCat.id)
        : slugify(name) || `cat-${index + 1}`;
    const slug =
      typeof rawCat.slug === "string" && rawCat.slug.trim() ? slugify(rawCat.slug) : id;
    if (!name || !id) {
      errors.push(`网站分类 #${index + 1} 缺少名称`);
      return;
    }
    if (catIds.has(id)) {
      errors.push(`网站分类 id 重复：${id}`);
      return;
    }
    catIds.add(id);
    categories.push({
      id,
      name: name.slice(0, 40),
      slug,
      icon: typeof rawCat.icon === "string" ? rawCat.icon.trim().slice(0, 8) : "🌐",
      description:
        typeof rawCat.description === "string" ? rawCat.description.trim().slice(0, 140) : "",
      sortOrder: Number.isFinite(Number(rawCat.sortOrder)) ? Number(rawCat.sortOrder) : index + 1,
      visible: rawCat.visible !== false,
    });
  });

  const sites: SiteEntry[] = [];
  const siteIds = new Set<string>();
  rawSites.forEach((rawSite, index) => {
    if (!isRecord(rawSite)) {
      errors.push(`网站 #${index + 1} 无效`);
      return;
    }
    const name = typeof rawSite.name === "string" ? rawSite.name.trim() : "";
    const url = typeof rawSite.url === "string" ? rawSite.url.trim() : "";
    const id =
      typeof rawSite.id === "string" && rawSite.id.trim()
        ? slugify(rawSite.id)
        : slugify(name) || `site-${index + 1}`;
    const categoryId =
      typeof rawSite.categoryId === "string" && catIds.has(rawSite.categoryId)
        ? rawSite.categoryId
        : (categories[0]?.id ?? "other");

    if (!name) {
      errors.push(`网站 #${index + 1} 缺少名称`);
      return;
    }
    if (!isSafeHttpUrl(url)) {
      errors.push(`网站「${name}」链接无效`);
      return;
    }
    if (siteIds.has(id)) {
      errors.push(`网站 id 重复：${id}`);
      return;
    }
    siteIds.add(id);

    const pricingType: SitePricingType =
      rawSite.pricingType === "paid" || rawSite.pricingType === "freemium"
        ? rawSite.pricingType
        : "free";
    const status: SiteStatus =
      rawSite.status === "testing" || rawSite.status === "offline" ? rawSite.status : "active";
    const domain = extractSiteDomain(
      url,
      typeof rawSite.domain === "string" ? rawSite.domain : "",
    );
    const icon =
      typeof rawSite.icon === "string" && rawSite.icon.trim()
        ? rawSite.icon.trim().slice(0, 500)
        : domain
          ? `https://a.favicon.im/${domain}`
          : "";

    sites.push({
      id,
      categoryId,
      name: name.slice(0, 60),
      domain,
      avatar:
        typeof rawSite.avatar === "string" && rawSite.avatar.trim()
          ? rawSite.avatar.trim().slice(0, 2)
          : name.slice(0, 1).toUpperCase(),
      ...(icon ? { icon } : {}),
      pricingType,
      badge:
        typeof rawSite.badge === "string" && rawSite.badge.trim()
          ? rawSite.badge.trim().slice(0, 24)
          : pricingType === "free"
            ? "免费公益"
            : pricingType === "freemium"
              ? "混合"
              : "付费",
      featured: Boolean(rawSite.featured),
      sortOrder: Number.isFinite(Number(rawSite.sortOrder))
        ? Number(rawSite.sortOrder)
        : index + 1,
      status,
      visible: rawSite.visible !== false,
      allowDonation: Boolean(rawSite.allowDonation),
      summary: typeof rawSite.summary === "string" ? rawSite.summary.trim().slice(0, 260) : "",
      url,
      ctaText:
        typeof rawSite.ctaText === "string" && rawSite.ctaText.trim()
          ? rawSite.ctaText.trim().slice(0, 24)
          : "访问站点",
      welfare: typeof rawSite.welfare === "string" ? rawSite.welfare.trim().slice(0, 320) : "",
      quotaSummary:
        typeof rawSite.quotaSummary === "string" ? rawSite.quotaSummary.trim().slice(0, 200) : "",
      quotaNote:
        typeof rawSite.quotaNote === "string" ? rawSite.quotaNote.trim().slice(0, 260) : "",
      promoCode:
        typeof rawSite.promoCode === "string" ? rawSite.promoCode.trim().slice(0, 80) : "",
      requireKyc: Boolean(rawSite.requireKyc),
      registrationMode:
        typeof rawSite.registrationMode === "string"
          ? rawSite.registrationMode.trim().slice(0, 80)
          : "",
      models: normalizeStringArray(rawSite.models),
      tags: normalizeStringArray(rawSite.tags),
      rulesTitle:
        typeof rawSite.rulesTitle === "string" && rawSite.rulesTitle.trim()
          ? rawSite.rulesTitle.trim().slice(0, 40)
          : "使用说明",
      rules: normalizeStringArray(rawSite.rules),
      createdAt:
        typeof rawSite.createdAt === "string" && rawSite.createdAt.trim()
          ? rawSite.createdAt.trim()
          : new Date().toISOString().slice(0, 10),
    });
  });

  const rawSettings = isRecord(input.settings) ? input.settings : {};
  const settings: SiteSettings = {
    siteName:
      typeof rawSettings.siteName === "string" && rawSettings.siteName.trim()
        ? rawSettings.siteName.trim()
        : "软匣网站库",
    siteSubtitle:
      typeof rawSettings.siteSubtitle === "string"
        ? rawSettings.siteSubtitle.trim()
        : "AI 中转站、技术论坛、免费域名、VPS 与实用导航索引",
    announcement:
      typeof rawSettings.announcement === "string" ? rawSettings.announcement.trim() : "",
    showAnnouncement: rawSettings.showAnnouncement !== false,
    showCompareTable: rawSettings.showCompareTable !== false,
    showFaq: rawSettings.showFaq !== false,
    footerDisclaimer:
      typeof rawSettings.footerDisclaimer === "string"
        ? rawSettings.footerDisclaimer.trim()
        : "",
  };

  const faqs: SiteFaq[] = Array.isArray(input.faqs)
    ? input.faqs
        .map((faq, idx) => {
          if (!isRecord(faq)) return null;
          const question = typeof faq.question === "string" ? faq.question.trim() : "";
          const answer = typeof faq.answer === "string" ? faq.answer.trim() : "";
          if (!question || !answer) return null;
          return {
            id: typeof faq.id === "string" && faq.id.trim() ? faq.id.trim() : `faq-${idx + 1}`,
            question,
            answer,
          };
        })
        .filter((item): item is SiteFaq => Boolean(item))
    : [];

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    directory: {
      version: Number(input.version) || 1,
      updatedAt:
        typeof input.updatedAt === "string" && input.updatedAt.trim()
          ? input.updatedAt.trim()
          : new Date().toISOString(),
      settings,
      categories,
      sites,
      faqs,
    },
  };
}

export function getSeedSiteDirectory(): SiteDirectory {
  if (!cachedSites) {
    const result = validateSiteDirectory(rawSites);
    if (!result.ok) {
      throw new Error(`网站库种子无效：${result.errors.join("；")}`);
    }
    cachedSites = result.directory;
  }
  return structuredClone(cachedSites);
}

export function toPublicSiteDirectory(
  directory: SiteDirectory,
  donations: SiteDonation[] = [],
): PublicSiteDirectory {
  const categories = directory.categories
    .filter((cat) => cat.visible)
    .toSorted((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN"))
    .map(({ visible: _visible, ...cat }) => cat);
  const visibleCats = new Set(categories.map((c) => c.id));
  const sites = directory.sites
    .filter((site) => site.visible && visibleCats.has(site.categoryId))
    .toSorted(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        a.sortOrder - b.sortOrder ||
        a.name.localeCompare(b.name, "zh-CN"),
    )
    .map(({ visible: _visible, ...site }) => site);
  const visibleSiteIds = new Set(sites.map((s) => s.id));
  const publicDonations: PublicSiteDonation[] = donations
    .filter((d) => d.status === "approved" && visibleSiteIds.has(d.siteId))
    .map(({ id, siteId, inviteCode, donorName, note, createdAt }) => ({
      id,
      siteId,
      inviteCode,
      donorName,
      note,
      createdAt,
    }));

  return {
    updatedAt: directory.updatedAt,
    settings: directory.settings,
    categories,
    sites,
    faqs: directory.faqs,
    donations: publicDonations,
  };
}

export function validateDonationInput(
  input: unknown,
  allowedSiteIds: Set<string>,
): ValidateDonationResult {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: ["请求体必须是 JSON 对象"] };
  }
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : "";
  const inviteCode = typeof input.inviteCode === "string" ? input.inviteCode.trim() : "";
  const donorName = typeof input.donorName === "string" ? input.donorName.trim() : "";
  const note = typeof input.note === "string" ? input.note.trim() : "";

  if (!siteId || !allowedSiteIds.has(siteId)) {
    errors.push("所选站点当前未开放邀请码捐赠");
  }
  if (inviteCode.length < 4 || inviteCode.length > 260) {
    errors.push("邀请码或邀请链接长度需在 4 到 260 个字符之间");
  }
  if (donorName.length > 40) {
    errors.push("捐赠者昵称不能超过 40 字");
  }
  if (note.length > 200) {
    errors.push("备注不能超过 200 字");
  }
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    donation: {
      siteId,
      inviteCode,
      donorName: donorName || "热心社区用户",
      note,
    },
  };
}

export function validateDonationList(input: unknown): SiteDonation[] {
  if (!Array.isArray(input)) return [];
  const list: SiteDonation[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const siteId = typeof item.siteId === "string" ? item.siteId.trim() : "";
    const siteName = typeof item.siteName === "string" ? item.siteName.trim() : "";
    const inviteCode = typeof item.inviteCode === "string" ? item.inviteCode.trim() : "";
    if (!id || seen.has(id) || !siteId || !inviteCode) continue;
    seen.add(id);
    const status: DonationStatus =
      item.status === "approved" || item.status === "rejected" ? item.status : "pending";
    list.push({
      id,
      siteId,
      siteName: siteName || siteId,
      inviteCode,
      donorName:
        typeof item.donorName === "string" && item.donorName.trim()
          ? item.donorName.trim()
          : "热心社区用户",
      note: typeof item.note === "string" ? item.note.trim() : "",
      status,
      createdAt:
        typeof item.createdAt === "string" && item.createdAt.trim()
          ? item.createdAt.trim()
          : new Date(0).toISOString(),
      ...(typeof item.reviewedAt === "string" && item.reviewedAt
        ? { reviewedAt: item.reviewedAt }
        : {}),
      ...(typeof item.reviewNote === "string" && item.reviewNote
        ? { reviewNote: item.reviewNote }
        : {}),
    });
  }
  return list;
}
