import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Palette = "meadow" | "terracotta" | "ochre" | "sky";
export type ThemeChoice = "auto" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";
export type MotionChoice = "on" | "off";

type StoredAppearance = {
  palette?: Palette;
  theme?: ThemeChoice;
  motion?: MotionChoice;
};

type ThemeContextValue = {
  palette: Palette;
  choice: ThemeChoice;
  theme: ResolvedTheme;
  motion: MotionChoice;
  systemReducedMotion: boolean;
  setPalette: (palette: Palette) => void;
  setThemeChoice: (choice: ThemeChoice) => void;
  toggleMotion: () => void;
};

const STORAGE_KEY = "soft-v2-appearance";
const ThemeContext = createContext<ThemeContextValue | null>(null);

function systemDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function systemReduced(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readStored(): { palette: Palette; choice: ThemeChoice; motion: MotionChoice } {
  let raw: StoredAppearance = {};
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text) raw = JSON.parse(text) as StoredAppearance;
  } catch {
    // ignore storage parse error
  }
  const palette: Palette =
    raw.palette === "terracotta" ||
    raw.palette === "ochre" ||
    raw.palette === "sky" ||
    raw.palette === "meadow"
      ? raw.palette
      : "meadow";
  const choice: ThemeChoice =
    raw.theme === "light" || raw.theme === "dark" || raw.theme === "auto" ? raw.theme : "auto";
  const motion: MotionChoice =
    raw.motion === "on" || raw.motion === "off"
      ? raw.motion
      : systemReduced()
        ? "off"
        : "on";
  return { palette, choice, motion };
}

function writeStored(next: { palette: Palette; choice: ThemeChoice; motion: MotionChoice }): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ palette: next.palette, theme: next.choice, motion: next.motion }),
    );
  } catch {
    // ignore storage write error
  }
}

function applyAppearance(palette: Palette, choice: ThemeChoice, resolved: ResolvedTheme, motion: MotionChoice): void {
  const root = document.documentElement;
  root.dataset.palette = palette;
  root.dataset.theme = resolved;
  root.dataset.themeChoice = choice;
  root.dataset.motion = motion;
  root.style.colorScheme = resolved;
  const color =
    resolved === "dark"
      ? palette === "sky"
        ? "#0e1724"
        : palette === "ochre"
          ? "#17130f"
          : palette === "terracotta"
            ? "#1b1412"
            : "#111c19"
      : palette === "terracotta"
        ? "#faf6ee"
        : palette === "ochre"
          ? "#fff6e5"
          : palette === "sky"
            ? "#f1f7fd"
            : "#f6f5ef";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const initial = readStored();
  const [palette, setPaletteState] = useState<Palette>(initial.palette);
  const [choice, setChoiceState] = useState<ThemeChoice>(initial.choice);
  const [motion, setMotionState] = useState<MotionChoice>(initial.motion);
  const [isDark, setIsDark] = useState<boolean>(() =>
    initial.choice === "auto" ? systemDark() : initial.choice === "dark",
  );
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() => systemReduced());

  const theme: ResolvedTheme = choice === "auto" ? (isDark ? "dark" : "light") : choice;

  useEffect(() => {
    applyAppearance(palette, choice, theme, motion);
  }, [palette, choice, theme, motion]);

  useEffect(() => {
    const colorMedia = window.matchMedia("(prefers-color-scheme: dark)");
    const onColorChange = () => setIsDark(colorMedia.matches);
    colorMedia.addEventListener("change", onColorChange);

    const motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => setSystemReducedMotion(motionMedia.matches);
    motionMedia.addEventListener("change", onMotionChange);

    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === STORAGE_KEY) {
        const next = readStored();
        setPaletteState(next.palette);
        setChoiceState(next.choice);
        setMotionState(next.motion);
      }
    };
    window.addEventListener("storage", onStorage);

    return () => {
      colorMedia.removeEventListener("change", onColorChange);
      motionMedia.removeEventListener("change", onMotionChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setPalette = (nextPalette: Palette) => {
    setPaletteState(nextPalette);
    writeStored({ palette: nextPalette, choice, motion });
  };

  const setThemeChoice = (nextChoice: ThemeChoice) => {
    setChoiceState(nextChoice);
    writeStored({ palette, choice: nextChoice, motion });
  };

  const toggleMotion = () => {
    const nextMotion: MotionChoice = motion === "on" ? "off" : "on";
    setMotionState(nextMotion);
    writeStored({ palette, choice, motion: nextMotion });
  };

  return (
    <ThemeContext.Provider
      value={{
        palette,
        choice,
        theme,
        motion,
        systemReducedMotion,
        setPalette,
        setThemeChoice,
        toggleMotion,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme 需要 ThemeProvider");
  return value;
}
