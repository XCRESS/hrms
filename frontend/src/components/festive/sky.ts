import { useEffect, type RefObject } from 'react';

export type SkyKind = 'embers' | 'snow';

const EMBER_COLORS = ['#FCD34D', '#FCD34D', '#F97316', '#FBBF24', '#FB7185'];
const SNOW_COLOR = '#FFFFFF';
const GLINT_COLOR = '#FDE047';

interface Ember {
  x: number;
  y: number;
  size: number;
  speedY: number;
  sway: number;
  opacity: number;
  color: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface Flake {
  x: number;
  y: number;
  size: number;
  sway: number;
  opacity: number;
}

type Dot = (x: number, y: number, size: number, color: string, alpha: number) => void;

interface Scene {
  frame(time: number): void;
  still(): void;
}

/** Rising diya embers plus an occasional small firework burst. */
function embersScene(canvas: HTMLCanvasElement, dot: Dot): Scene {
  let lastBurst = 0;
  const sparks: Spark[] = [];
  const pick = () => EMBER_COLORS[Math.floor(Math.random() * EMBER_COLORS.length)];
  const createEmber = (y = Math.random() * canvas.height): Ember => ({
    x: Math.random() * canvas.width,
    y,
    size: Math.random() < 0.2 ? Math.random() * 1.8 + 1.2 : Math.random() * 1.3 + 0.4,
    speedY: Math.random() * 0.35 + 0.15,
    sway: Math.random() * Math.PI * 2,
    opacity: Math.random() * 0.5 + 0.3,
    color: pick(),
  });
  const embers = Array.from({ length: 45 }, () => createEmber());

  const burst = () => {
    const x = canvas.width * (0.15 + Math.random() * 0.7);
    const y = canvas.height * (0.15 + Math.random() * 0.35);
    const color = pick();
    for (let i = 0; i < 26; i++) {
      const angle = (i / 26) * Math.PI * 2;
      const speed = 0.8 + Math.random() * 1.1;
      sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
    }
  };

  return {
    still: () => embers.forEach((e) => dot(e.x, e.y, e.size, e.color, e.opacity)),
    frame: (time) => {
      embers.forEach((e, i) => {
        e.sway += 0.02;
        e.y -= e.speedY;
        e.x += Math.sin(e.sway) * 0.2;
        if (e.y < -5) embers[i] = createEmber(canvas.height + 5);
        dot(e.x, e.y, e.size, e.color, e.opacity + Math.sin(time * 0.002 + i) * 0.15);
      });

      if (time - lastBurst > 2600) {
        burst();
        lastBurst = time;
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.025;
        s.vx *= 0.985;
        s.life -= 0.016;
        if (s.life <= 0) sparks.splice(i, 1);
        else dot(s.x, s.y, 1.4, s.color, s.life);
      }
    },
  };
}

/** Drifting snow with a few twinkling gold glints. */
function snowScene(canvas: HTMLCanvasElement, dot: Dot): Scene {
  const createFlake = (y = Math.random() * canvas.height): Flake => ({
    x: Math.random() * canvas.width,
    y,
    size: Math.random() < 0.15 ? Math.random() * 1.6 + 1.6 : Math.random() * 1.2 + 0.5,
    sway: Math.random() * Math.PI * 2,
    opacity: Math.random() * 0.5 + 0.35,
  });
  const flakes = Array.from({ length: 70 }, () => createFlake());
  const glints = Array.from({ length: 10 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height * 0.6,
  }));

  return {
    still: () => {
      flakes.forEach((f) => dot(f.x, f.y, f.size, SNOW_COLOR, f.opacity));
      glints.forEach((g) => dot(g.x, g.y, 1.2, GLINT_COLOR, 0.6));
    },
    frame: (time) => {
      glints.forEach((g, i) => dot(g.x, g.y, 1.2, GLINT_COLOR, 0.2 + 0.6 * Math.abs(Math.sin(time * 0.0015 + i))));
      flakes.forEach((f, i) => {
        f.sway += 0.01;
        f.y += 0.2 + f.size * 0.25;
        f.x += Math.sin(f.sway) * 0.3;
        if (f.y > canvas.height + 5) flakes[i] = createFlake(-5);
        dot(f.x, f.y, f.size, SNOW_COLOR, f.opacity);
      });
    },
  };
}

const SCENES: Record<SkyKind, (canvas: HTMLCanvasElement, dot: Dot) => Scene> = {
  embers: embersScene,
  snow: snowScene,
};

/** Animated particle sky sized to the canvas's parent. One static frame under reduced motion. */
export function useFestiveSky(canvasRef: RefObject<HTMLCanvasElement | null>, kind: SkyKind) {
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationId = 0;

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (rect) {
        canvas.width = rect.width;
        canvas.height = rect.height;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const dot: Dot = (x, y, size, color, alpha) => {
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.shadowBlur = size > 1.5 ? 8 : 0;
      ctx.shadowColor = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    };

    const scene = SCENES[kind](canvas, dot);
    const frame = (time: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      scene.frame(time);
      animationId = requestAnimationFrame(frame);
    };

    if (reduceMotion) scene.still();
    else animationId = requestAnimationFrame(frame);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationId);
    };
  }, [canvasRef, kind]);
}
