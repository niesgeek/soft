import { handleApi, type CatalogStore } from "../../server/handle";

export const onRequest: PagesFunction<Env> = async (context) => {
  const kv = context.env.SOFTWARE_KV;
  const store: CatalogStore = {
    backend: "kv",
    available: typeof kv?.get === "function" && typeof kv?.put === "function",
    async get() {
      if (!kv) return null;
      return (await kv.get("catalog")) ?? null;
    },
    async put(value) {
      if (!kv) throw new Error("SOFTWARE_KV binding is missing");
      await kv.put("catalog", value);
    },
    async getSubmissions() {
      if (!kv) return null;
      return (await kv.get("submissions")) ?? null;
    },
    async putSubmissions(value) {
      if (!kv) throw new Error("SOFTWARE_KV binding is missing");
      await kv.put("submissions", value);
    },
    async getCover(name) {
      if (!kv) return null;
      return (await kv.get(`cover:${name}`)) ?? null;
    },
    async putCover(name, value) {
      if (!kv) throw new Error("SOFTWARE_KV binding is missing");
      await kv.put(`cover:${name}`, value);
    },
    async getSites() {
      if (!kv) return null;
      return (await kv.get("sites")) ?? null;
    },
    async putSites(value) {
      if (!kv) throw new Error("SOFTWARE_KV binding is missing");
      await kv.put("sites", value);
    },
    async getDonations() {
      if (!kv) return null;
      return (await kv.get("donations")) ?? null;
    },
    async putDonations(value) {
      if (!kv) throw new Error("SOFTWARE_KV binding is missing");
      await kv.put("donations", value);
    },
  };
  return handleApi(context.request, {
    store,
    adminPassword: context.env.ADMIN_PASSWORD,
  });
};
