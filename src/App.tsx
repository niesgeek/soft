import { lazy, Suspense, useEffect } from "react";
import { ScrollControls } from "./components/ScrollControls";
import { CatalogProvider } from "./lib/catalogStore";
import { RouterProvider, useRouter } from "./lib/router";
import { ThemeProvider } from "./lib/theme";
import { CatalogPage } from "./pages/CatalogPage";
import { HomePage } from "./pages/HomePage";
import { RoamPage } from "./pages/RoamPage";
import { SavedPage } from "./pages/SavedPage";
import { SitesPage } from "./pages/SitesPage";
import { SubmitPage } from "./pages/SubmitPage";

const AdminPage = lazy(() =>
  import("./pages/AdminPage").then((m) => ({ default: m.AdminPage })),
);

function Routes() {
  const { path } = useRouter();

  useEffect(() => {
    const titles: Record<string, string> = {
      "/": "软匣 · Softbox — 精选常用与开源软件",
      "/catalog": "软件库 · 软匣 Softbox",
      "/sites": "网站库 · 软匣 Softbox",
      "/roam": "盲选 · 软匣 Softbox",
      "/saved": "我的清单 · 软匣 Softbox",
      "/submit": "提交软件 · 软匣 Softbox",
      "/admin": "目录管理 · 软匣 Softbox",
    };
    document.title = titles[path] ?? "软匣 · Softbox";
    document.body.dataset.page =
      path === "/"
        ? "home"
        : path === "/catalog"
          ? "catalog"
          : path === "/sites"
            ? "sites"
            : path === "/roam"
              ? "roam"
              : path === "/saved"
                ? "saved"
                : path === "/submit"
                  ? "submit"
                  : path === "/admin"
                    ? "admin"
                    : "home";
  }, [path]);

  if (path === "/admin") {
    return (
      <Suspense
        fallback={
          <main className="wrap admin-shell" role="status">
            正在加载目录管理…
          </main>
        }
      >
        <AdminPage />
      </Suspense>
    );
  }
  if (path === "/catalog") return <CatalogPage />;
  if (path === "/sites") return <SitesPage />;
  if (path === "/roam") return <RoamPage />;
  if (path === "/saved") return <SavedPage />;
  if (path === "/submit") return <SubmitPage />;
  return <HomePage />;
}

export function App() {
  return (
    <ThemeProvider>
      <RouterProvider>
        <CatalogProvider>
          <Routes />
          <ScrollControls />
        </CatalogProvider>
      </RouterProvider>
    </ThemeProvider>
  );
}
