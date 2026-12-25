import { useEffect, useRef } from "react";
import { useTheme } from "../lib/theme";

type Particle = {
  x: number;
  y: number;
  phase: number;
  r: number;
  speed: number;
  vx: number;
  vy: number;
  kind: number;
  color: string;
};

type Burst = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  span: number;
  angle: number;
  r: number;
  tone: string;
};

export function HeroCanvas({ heroRef }: { heroRef: React.RefObject<HTMLElement | null> }) {
  const { motion } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const scene = canvasRef.current;
    const hero = heroRef.current;
    if (!scene || !hero) return;

    const ctx = scene.getContext("2d");
    if (!ctx) return;

    let W = 0;
    let H = 0;
    let small = false;
    let q = 0;
    let gustAt = -9;
    let last = performance.now();
    let rafId = 0;
    let timeoutId = 0;
    let disposed = false;

    const pointer = { x: -1000, y: -1000, vx: 0, vy: 0 };
    let parts: Particle[] = [];
    let burst: Burst[] = [];
    let rings: Array<{ x: number; y: number; birth: number }> = [];
    let stars: Array<{ x: number; y: number; phase: number; r: number }> = [];
    let grass: Array<{ u: number; len: number; phase: number; flower: number }> = [];
    const tones = ["#fffbe1", "#f9bf33", "#f8d752", "#fffef0", "#ff9056", "#96be38"];

    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

    function resize() {
      if (!hero || !scene || !ctx) return;
      W = hero.clientWidth;
      H = hero.clientHeight;
      small = W <= 620;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      scene.width = W * dpr;
      scene.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      parts = [];
      stars = [];
      grass = [];
      // 飘浮花瓣与光尘限定在天空与中景区域
      const partCount = clamp(Math.floor(W * 0.036), 18, 56);
      for (let i = 0; i < partCount; i += 1) {
        parts.push({
          x: Math.random() * W,
          y: rand(36, H * 0.72),
          phase: Math.random() * Math.PI * 2,
          r: rand(0.35, 1.1),
          speed: rand(11, 34) * (small ? 0.68 : 1),
          vx: 0,
          vy: 0,
          kind: i % 11,
          color: tones[i % tones.length] ?? "#fffbe1",
        });
      }
      const starCount = small ? 32 : 84;
      for (let k = 0; k < starCount; k += 1) {
        stars.push({
          x: W * rand(0.18, 0.98),
          y: rand(12, H * 0.42),
          phase: Math.random() * Math.PI * 2,
          r: rand(0.6, 2.4),
        });
      }
      if (!small) {
        for (let g = 0; g < 88; g += 1) {
          const u = Math.pow(Math.random(), 2) * 0.25;
          grass.push({
            u,
            len: rand(72, 126) * (1 - u * 1.45),
            phase: Math.random() * Math.PI * 2,
            flower: Math.random() > 0.78 ? 1 + (g % 2) : 0,
          });
        }
      }
    }

    function glow(x: number, y: number, r: number, color: string) {
      if (!ctx) return;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, color);
      gr.addColorStop(1, "rgba(255,240,180,0)");
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    function petal(x: number, y: number, r: number, ang: number, color: string) {
      if (!ctx) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 2.1, r * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function bird(x: number, y: number, s: number, t: number, flip: number) {
      if (!ctx) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flip * s, s);
      ctx.strokeStyle = "rgba(32,62,56,.52)";
      ctx.lineWidth = 2 / s;
      const flap = Math.sin(t * 7) * 5;
      ctx.beginPath();
      ctx.moveTo(-12, flap);
      ctx.quadraticCurveTo(-5, -6, 0, 0);
      ctx.quadraticCurveTo(5, -6, 12, flap);
      ctx.stroke();
      ctx.restore();
    }

    function spawnBurst(x: number, y: number, n: number, power: number) {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const v = rand(0.2, 1.05) * power;
        burst.push({
          x,
          y,
          vx: v * Math.cos(a) - power * 0.36,
          vy: v * Math.sin(a) - power * 0.52,
          life: 0,
          span: rand(0.55, 1.7),
          angle: a,
          r: rand(0.6, 1.35),
          tone: tones[i % tones.length] ?? "#fffbe1",
        });
      }
      if (burst.length > 100) burst.splice(0, burst.length - 100);
    }

    function gust(x?: number, y?: number) {
      gustAt = q;
      const gx = x ?? W * 0.68;
      const gy = y ?? H * 0.34;
      spawnBurst(gx, gy, small ? 14 : 26, small ? 88 : 138);
      rings.push({ x: gx, y: gy, birth: q });
      if (rings.length > 3) rings.shift();
    }

    function windStreak(
      p: number,
      x: number,
      y: number,
      len: number,
      rise: number,
      alpha: number,
      dark: boolean,
    ) {
      if (!ctx) return;
      let prevX = 0;
      let prevY = 0;
      for (let i = 0; i <= 24; i += 1) {
        const t = i / 24;
        const jt = (t - 0.43) * 15;
        const yi = Math.exp(-jt * jt * 0.084);
        const px = x - len * (t - 0.14 * Math.sin(jt) * yi);
        const py = y + rise * (0.48 * Math.sin(7 * t) - 0.82 * yi * Math.cos(jt) - 0.27 * t);
        if (i > 0) {
          ctx.globalAlpha = alpha * Math.sin(p * Math.PI) * Math.sin(t * Math.PI);
          ctx.strokeStyle = dark ? "#ffedac" : "#fffeef";
          ctx.lineWidth = (small ? 1.3 : 1.9) * Math.sin(t * Math.PI);
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
        prevX = px;
        prevY = py;
      }
      ctx.globalAlpha = 1;
    }

    function frame(now: number) {
      if (disposed || !ctx) return;
      const dt = Math.min(0.058, (now - last) / 1000 || 0.016);
      last = now;
      q += dt;
      const dark = document.documentElement.dataset.theme === "dark";
      const motionOff = document.documentElement.dataset.motion === "off";

      ctx.clearRect(0, 0, W, H);
      if (motionOff) {
        timeoutId = window.setTimeout(() => {
          last = performance.now();
          rafId = requestAnimationFrame(frame);
        }, 420);
        return;
      }

      const wind = clamp((q - gustAt) * 6, 0, 1) * Math.exp(-1.45 * (q - gustAt));

      if (dark) {
        for (const s of stars) {
          const e = 0.5 + 0.5 * Math.cos(s.phase * 2 + q * (0.8 + s.r * 0.53));
          ctx.globalAlpha = e * (s.y < H * 0.28 ? 0.82 : 0.42);
          if (s.r > 2.15) glow(s.x, s.y, s.r + 2 * e + 5, "rgba(255,244,190,.48)");
          ctx.fillStyle = "#e0ffff";
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        const mt = (q + 4.1) % 6.8;
        if (mt < 1.65) {
          const p = mt / 1.65;
          const mx = W * (0.86 - 0.34 * p);
          const my = H * (0.05 + 0.28 * p);
          const ml = Math.min(W * 0.15, 128);
          const gr = ctx.createLinearGradient(mx, my, mx + ml, my - ml * 0.34);
          gr.addColorStop(0, "#fffad7");
          gr.addColorStop(1, "rgba(182,233,255,0)");
          ctx.globalAlpha = Math.sin(p * Math.PI);
          ctx.strokeStyle = gr;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx + ml, my - ml * 0.34);
          ctx.stroke();
          glow(mx, my, 10, "rgba(255,250,215,.72)");
          ctx.globalAlpha = 1;
        }
      } else {
        for (let b = 0; b < 3; b += 1) {
          const bp = (q * 0.044 + b * 0.046 + 0.2) % 1;
          const bx = W * (1.06 - bp * 1.2);
          const by =
            H * (0.18 + 0.07 * Math.sin(bp * 6.3 + 0.4) + 0.024 * b + 0.012 * Math.sin(q * 1.5 + b * 4));
          if (bx < 0 || bx > W) continue;
          ctx.globalAlpha = clamp(Math.min(bp, 0.52 - bp) * 12, 0, 0.72);
          if (ctx.globalAlpha > 0.02) {
            bird(bx, by, (small ? 0.48 : 0.85) * (1 - b * 0.12), q + b * 1.31, -1);
          }
        }
        ctx.globalAlpha = 1;
      }

      const maxY = H * 0.78;
      for (const pt of parts) {
        const dx = pt.x - pointer.x;
        const dy = pt.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 126) {
          const f = dt * 3.6 * (1 - dist / 126);
          pt.vx += (pointer.vx * 0.62 + dx - dy) * f;
          pt.vy += (pointer.vy * 0.62 + dy + dx) * f;
        }
        pt.vx *= Math.exp(-2.3 * dt);
        pt.vy *= Math.exp(-2.3 * dt);
        const ph = pt.phase + q * (0.75 + pt.r * 0.5);
        pt.x += dt * (pt.vx - pt.speed * (dark ? 0.48 : 1) * (1 + wind * 5) + Math.cos(ph) * 9);
        pt.y += dt * (pt.vy + pt.speed * (Math.sin(ph) * 0.34 + 0.045 - wind * 1.35));
        if (pt.x < -18) {
          pt.x = W + 14;
          pt.y = rand(36, maxY);
        }
        if (pt.x > W + 18) pt.x = -12;
        if (pt.y < 24) pt.y = maxY;
        if (pt.y > maxY) pt.y = 32;
        ctx.globalAlpha =
          clamp((pt.x / W - (small ? 0.36 : 0.28)) * 3, 0.06, 0.92) * clamp((pt.y - 34) / 44, 0.06, 1);
        if (dark) {
          const cr = pt.r * (1.38 + 0.62 * Math.sin(ph * 2));
          ctx.globalAlpha *= 0.52 + 0.45 * Math.cos(ph);
          glow(pt.x, pt.y, 9 * cr, pt.kind % 3 ? "rgba(255,207,72,.42)" : "rgba(142,246,239,.42)");
          ctx.fillStyle = pt.kind % 3 ? "#fff5a8" : "#c5ffff";
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cr, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.kind < 2) {
          petal(pt.x, pt.y, pt.r * 1.12, -0.42 + Math.sin(ph) * 0.48, "#fffce8");
        } else if (pt.kind < 7) {
          petal(pt.x, pt.y, pt.r * 1.22, ph * 1.65, pt.color);
        } else {
          ctx.fillStyle = "#fffce8";
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      pointer.vx *= Math.exp(-12 * dt);
      pointer.vy *= Math.exp(-12 * dt);

      // 右下前景随风摇曳的手绘草叶与小花（草根埋入波浪边缘以下，上半截自然探出摇曳）
      for (const g of grass) {
        const gx = g.u * W + W * 0.72;
        const gy = H - 2;
        const bend = Math.sin(q * 2.2 + g.phase + gx / 90) * (3.2 + wind * 16);
        ctx.strokeStyle = dark ? "rgba(120,180,140,.52)" : "rgba(46,107,69,.56)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + bend * 0.4, gy - g.len * 0.6, gx + bend, gy - g.len);
        ctx.stroke();
        if (g.flower) {
          ctx.fillStyle = g.flower === 1 ? "#ffbd26" : "#f2a7bb";
          for (let i = 0; i < 5; i += 1) {
            const a = (i / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(gx + bend + Math.cos(a) * 3.4, gy - g.len + Math.sin(a) * 3.4, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = "#d4691d";
          ctx.beginPath();
          ctx.arc(gx + bend, gy - g.len, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 微风风线（定位在中上天空，掠过城堡与云层）
      const wt = (q + 1.2) % 8.4;
      if (wt < 4.5) {
        windStreak(wt / 4.5, W * 0.92, H * 0.36, W * 0.5, H * 0.07, 0.66, dark);
      }
      if (wind > 0.005) {
        for (let wi = 0; wi < 3; wi += 1) {
          const wp = (q - gustAt - 0.16 * wi) / 2.05;
          if (wp > 0 && wp < 1) {
            windStreak(
              wp,
              W * 0.94,
              H * 0.42 - wi * 26,
              W * 0.72,
              H * (0.11 - wi * 0.02),
              0.84 - wi * 0.22,
              dark,
            );
          }
        }
      }

      rings = rings.filter((r) => (q - r.birth) / 1.36 < 1);
      for (const r of rings) {
        const p = (q - r.birth) / 1.36;
        ctx.globalAlpha = Math.pow(1 - p, 2) * 0.68;
        ctx.lineWidth = 1.35;
        ctx.strokeStyle = dark ? "#ffe993" : "#fff";
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, 6 + p * 96, 4 + p * 24, -0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      burst = burst.filter((pt) => pt.life < pt.span);
      for (const pt of burst) {
        pt.life += dt;
        const p = pt.life / pt.span;
        pt.vx += (Math.sin(pt.angle + p * 6) * 30 - 32 * wind) * dt;
        pt.vy += 64 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        ctx.globalAlpha = Math.min(1, 2 - 2 * p);
        const r = pt.r * (1 - p * 0.68);
        glow(pt.x, pt.y, 9 * r, "rgba(255,207,72,.45)");
        ctx.fillStyle = dark ? "#fffac1" : "#fffde9";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!document.hidden) {
        rafId = requestAnimationFrame(frame);
      } else {
        timeoutId = window.setTimeout(() => {
          last = performance.now();
          rafId = requestAnimationFrame(frame);
        }, 420);
      }
    }

    resize();
    window.addEventListener("resize", resize);
    rafId = requestAnimationFrame(frame);

    let lastBurst = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      const r = hero.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      if (pointer.x >= 0 && Math.hypot(dx, dy) < 180) {
        pointer.vx = clamp(dx * 24, -420, 420);
        pointer.vy = clamp(dy * 24, -360, 360);
        if (q - lastBurst > 0.05 && Math.abs(dx) + Math.abs(dy) > 3 && e.pointerType !== "touch") {
          spawnBurst(x, y, 2, 30);
          lastBurst = q;
        }
      }
      pointer.x = x;
      pointer.y = y;
    };

    const onPointerLeave = () => {
      pointer.x = -1000;
    };

    const onHeroClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-gust]")) {
        gust();
      } else if (target === hero || target === scene) {
        const r = hero.getBoundingClientRect();
        gust(e.clientX - r.left, e.clientY - r.top);
      }
    };

    hero.addEventListener("pointermove", onPointerMove, { passive: true });
    hero.addEventListener("pointerleave", onPointerLeave);
    hero.addEventListener("click", onHeroClick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      window.removeEventListener("resize", resize);
      hero.removeEventListener("pointermove", onPointerMove);
      hero.removeEventListener("pointerleave", onPointerLeave);
      hero.removeEventListener("click", onHeroClick);
    };
  }, [heroRef, motion]);

  return (
    <>
      <canvas ref={canvasRef} className="hero-scene" aria-hidden="true" />
      <button className="field-gust" type="button" data-gust aria-label="吹来一阵风">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 8h7a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M5 16h8a3 3 0 1 1-3 3" />
        </svg>
        <span>起风</span>
      </button>
    </>
  );
}
