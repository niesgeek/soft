import { useCallback, useEffect, useState } from "react";
import { useRouter } from "../lib/router";

export function ScrollControls() {
  const { path } = useRouter();
  const [state, setState] = useState({
    scrollable: false,
    canTop: false,
    canBottom: false,
  });

  const sync = useCallback(() => {
    const doc = document.documentElement;
    const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
    const y = window.scrollY || doc.scrollTop || 0;
    const next = {
      scrollable: maxScroll > 200,
      canTop: y > 120,
      canBottom: maxScroll - y > 120,
    };
    setState((prev) =>
      prev.scrollable === next.scrollable &&
      prev.canTop === next.canTop &&
      prev.canBottom === next.canBottom
        ? prev
        : next,
    );
  }, []);

  useEffect(() => {
    sync();
    const raf = window.requestAnimationFrame(sync);
    const timer = window.setTimeout(sync, 280);

    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(sync);
      observer.observe(document.documentElement);
      if (document.body) observer.observe(document.body);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      observer?.disconnect();
    };
  }, [path, sync]);

  const getBehavior = (): ScrollBehavior => {
    const reduced =
      document.documentElement.dataset.motion === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return reduced ? "auto" : "smooth";
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: getBehavior() });
  };

  const scrollToBottom = () => {
    const target = Math.max(
      document.documentElement.scrollHeight,
      document.body?.scrollHeight ?? 0,
    );
    window.scrollTo({ top: target, behavior: getBehavior() });
  };

  if (!state.scrollable) return null;

  return (
    <aside className="scroll-controls" aria-label="页面快捷滚动">
      <button
        type="button"
        className="scroll-ctrl-btn"
        onClick={scrollToTop}
        disabled={!state.canTop}
        aria-label="返回顶部"
        title="返回顶部"
      >
        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
          <path
            d="M4.5 5.5h11M10 15.5V8M6.25 11.25 10 7.5l3.75 3.75"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <span className="scroll-ctrl-divider" aria-hidden="true" />
      <button
        type="button"
        className="scroll-ctrl-btn"
        onClick={scrollToBottom}
        disabled={!state.canBottom}
        aria-label="直达底部"
        title="直达底部"
      >
        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
          <path
            d="M4.5 14.5h11M10 4.5V12M6.25 8.75 10 12.5l3.75-3.75"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </aside>
  );
}
