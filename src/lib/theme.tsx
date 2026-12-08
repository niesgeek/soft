import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type ResolvedTheme = "light" | "dark";
export type ThemeChoice = "system" | "light" | "dark";

type ThemeContextValue = {
  theme: ResolvedTheme;
  choice: ThemeChoice;
  cycleTheme: () => void;
  setThemeChoice: (choice: ThemeChoice) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = "soft-theme";

function systemTheme(): ResolvedTheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    // ignore storage errors
  }
  return "system";
}

function resolveTheme(choice: ThemeChoice): ResolvedTheme {
  return choice === "system" ? systemTheme() : choice;
}

function applyTheme(resolved: ResolvedTheme, choice: ThemeChoice): void {
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themeChoice = choice;
  document.documentElement.style.colorScheme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    "content",
    resolved === "dark" ? "#141413" : "#F5EEE0",
  );
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(() => readChoice());
  const [theme, setTheme] = useState<ResolvedTheme>(() => resolveTheme(readChoice()));

  useEffect(() => {
    const resolved = resolveTheme(choice);
    setTheme(resolved);
    applyTheme(resolved, choice);
  }, [choice]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (choice === "system") {
        const next = systemTheme();
        setTheme(next);
        applyTheme(next, "system");
      }
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [choice]);

  const setThemeChoice = (next: ThemeChoice) => {
    setChoice(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const cycleTheme = () => {
    const order: ThemeChoice[] = ["system", "light", "dark"];
    const next = order[(order.indexOf(choice) + 1) % order.length] ?? "system";
    setThemeChoice(next);
  };

  return (
    <ThemeContext.Provider value={{ theme, choice, cycleTheme, setThemeChoice }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme 需要 ThemeProvider");
  return value;
}
