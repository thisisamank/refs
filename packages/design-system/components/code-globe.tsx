import { useEffect, useRef } from "react";

const CODE = `export async function retry(event: WebhookEvent) { const queue = queues.byCustomer(event.customerId); await queue.push(event, { backoff: "exponential", max: 3600 }); } decision: Keep one ordered queue per customer. reason: Billing reads webhooks in order. git push origin HEAD:retry-webhooks refs_take refs_reply merge #42 into main`
  .replace(/\s+/g, "")
  .split("");

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const TILT = -0.28;
const SPIN = 0.000035;
const WRITERS = 7;

type Point = { x: number; y: number; z: number; ch: string };
type Kind = "agent" | "person" | "needs" | "merged" | "decision";
type Vec = { x: number; y: number; z: number };

const MARKERS: readonly { id: string; kind: Kind; lat: number; lon: number; label: string }[] = [
  { id: "a1", kind: "agent", lat: 30, lon: -40, label: "@agent/7c1e · working" },
  { id: "a2", kind: "agent", lat: 22, lon: 40, label: "@agent/9b3d · working" },
  { id: "a3", kind: "agent", lat: 36, lon: 110, label: "@agent/2f8a · waiting for review" },
  { id: "p1", kind: "person", lat: 24, lon: -88, label: "maya steered a decision" },
  { id: "p2", kind: "person", lat: 33, lon: 160, label: "leo branched from step 3" },
  { id: "n1", kind: "needs", lat: 20, lon: -150, label: "Needs you · allow migration?" },
  { id: "m1", kind: "merged", lat: 27, lon: 2, label: "Merged #42 into main" },
  { id: "d1", kind: "decision", lat: 40, lon: 72, label: "decision: queue per customer" },
];

const ARCS: readonly [string, string][] = [
  ["a1", "m1"],
  ["a2", "m1"],
  ["d1", "a2"],
  ["a3", "d1"],
  ["p1", "a1"],
  ["p2", "a3"],
  ["n1", "p1"],
];

const PALETTE = ["ink", "muted", "porcelain", "accent", "needs", "success", "panel", "line"] as const;

const fromLatLon = (lat: number, lon: number): Vec => {
  const a = (lat * Math.PI) / 180;
  const b = (lon * Math.PI) / 180;
  return { x: Math.cos(a) * Math.cos(b), y: Math.sin(a), z: Math.cos(a) * Math.sin(b) };
};

const arcPoint = (a: Vec, b: Vec, t: number): Vec => {
  const dot = Math.min(1, Math.max(-1, a.x * b.x + a.y * b.y + a.z * b.z));
  const omega = Math.acos(dot);
  const s = Math.sin(omega) || 1;
  const wa = Math.sin((1 - t) * omega) / s;
  const wb = Math.sin(t * omega) / s;
  const lift = 1 + 0.1 * Math.sin(Math.PI * t);
  return { x: (a.x * wa + b.x * wb) * lift, y: (a.y * wa + b.y * wb) * lift, z: (a.z * wa + b.z * wb) * lift };
};

/**
 * A globe of code that turns slowly, with agents, people, a waiting approval and a merge on its surface.
 * `horizon` is where the top of the globe sits, as a share of the height; `scale` grows the globe.
 * `glow` lights the arcs and the markers in dark mode. The code, the grid and the labels stay sharp.
 */
export function CodeGlobe({ className, horizon = 0.5, scale = 1, glow = false }: { className?: string; horizon?: number; scale?: number; glow?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const ctx = context;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let radius = 0;
    let points: Point[] = [];
    let writers: number[][] = [];
    let colors = {} as Record<(typeof PALETTE)[number], string>;
    const markers = new Map(MARKERS.map((marker) => [marker.id, { ...marker, at: fromLatLon(marker.lat, marker.lon) }]));
    let frame = 0;
    let visible = true;
    const begin = performance.now();

    const readColors = () => {
      const style = getComputedStyle(element);
      colors = Object.fromEntries(PALETTE.map((name) => [name, style.getPropertyValue(`--${name}`).trim()])) as typeof colors;
    };

    const layout = () => {
      const box = element.getBoundingClientRect();
      width = box.width;
      height = box.height;
      const ratio = devicePixelRatio || 1;
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      radius = scale * Math.max(Math.min(width * 0.46, height * 0.62), width * 0.7 * (width < 640 ? 1 : 0));
      const count = Math.round(Math.min(5200, Math.max(900, radius * radius * 0.009)));
      points = Array.from({ length: count }, (_, index) => {
        const y = 1 - (2 * index + 1) / count;
        const r = Math.sqrt(1 - y * y);
        return { x: Math.cos(index * GOLDEN) * r, y, z: Math.sin(index * GOLDEN) * r, ch: CODE[index % CODE.length] };
      });
      writers = Array.from({ length: WRITERS }, (_, writer) => {
        const anchor = Math.floor(((writer * 0.6180339887) % 1) * count);
        return Array.from({ length: 14 }, (_, step) => (anchor + step * 21) % count);
      });
    };

    const draw = (time: number) => {
      const cx = width / 2;
      const cy = height * horizon + radius * 0.98;
      const angle = time * SPIN * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const tiltCos = Math.cos(TILT);
      const tiltSin = Math.sin(TILT);
      const active = new Map<number, number>();
      writers.forEach((cluster, writer) => {
        const phase = (time / 1000 + writer * 1.7) % 6;
        const typed = Math.floor(phase * 5);
        cluster.forEach((index, order) => {
          if (order <= typed && phase < 4.5) active.set(index, order === typed ? 1 : 0.6);
        });
      });

      ctx.clearRect(0, 0, width, height);
      ctx.font = `500 12px "Geist Mono Variable", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let index = 0; index < points.length; index++) {
        const point = points[index];
        const x = point.x * cos + point.z * sin;
        const z0 = -point.x * sin + point.z * cos;
        const y = point.y * tiltCos - z0 * tiltSin;
        const z = point.y * tiltSin + z0 * tiltCos;
        if (z < 0.05) continue;
        const sy = cy - y * radius;
        if (sy < -12 || sy > height + 12) continue;
        const sx = cx + x * radius;
        const heat = active.get(index);
        if (heat) {
          if (!still && heat === 1 && Math.random() < 0.5) point.ch = CODE[Math.floor(Math.random() * CODE.length)];
          ctx.globalAlpha = 0.35 + 0.55 * heat * z;
          ctx.fillStyle = colors.ink;
        } else {
          ctx.globalAlpha = 0.05 + 0.22 * z * z;
          ctx.fillStyle = colors.muted;
        }
        ctx.fillText(point.ch, sx, sy);
      }

      const project = (p: Vec) => {
        const x = p.x * cos + p.z * sin;
        const z0 = -p.x * sin + p.z * cos;
        return { sx: cx + x * radius, sy: cy - (p.y * tiltCos - z0 * tiltSin) * radius, z: p.y * tiltSin + z0 * tiltCos };
      };
      const fade = (z: number) => Math.max(0, Math.min(1, (z - 0.05) * 3));

      ctx.lineCap = "round";
      ctx.lineWidth = 1;
      ctx.strokeStyle = colors.porcelain;
      const trace = (at: (step: number) => Vec, steps: number, strength: number) => {
        let previous = project(at(0));
        for (let step = 1; step <= steps; step++) {
          const next = project(at(step / steps));
          const alpha = fade(Math.min(previous.z, next.z)) * strength;
          if (alpha > 0) {
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.moveTo(previous.sx, previous.sy);
            ctx.lineTo(next.sx, next.sy);
            ctx.stroke();
          }
          previous = next;
        }
      };
      for (let lon = 0; lon < 180; lon += 20) {
        trace((t) => fromLatLon(-90 + t * 360, lon), 96, 0.09);
      }
      for (let lat = -60; lat <= 75; lat += 15) {
        trace((t) => fromLatLon(lat, t * 360), 120, lat === 0 ? 0.14 : 0.08);
      }

      const lit = glow && document.documentElement.dataset.mode !== "light";
      if (lit) {
        ctx.shadowColor = colors.porcelain;
        ctx.shadowBlur = 8;
      }
      ctx.lineWidth = 1.5;
      for (const [from, to] of ARCS) {
        const a = markers.get(from)!.at;
        const b = markers.get(to)!.at;
        let previous = project(arcPoint(a, b, 0));
        for (let step = 1; step <= 36; step++) {
          const next = project(arcPoint(a, b, step / 36));
          const alpha = fade(Math.min(previous.z, next.z)) * 0.45;
          if (alpha > 0) {
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = colors.porcelain;
            ctx.beginPath();
            ctx.moveTo(previous.sx, previous.sy);
            ctx.lineTo(next.sx, next.sy);
            ctx.stroke();
          }
          previous = next;
        }
        if (!still) {
          const pulse = project(arcPoint(a, b, (time / 3200 + from.charCodeAt(1) * 0.21) % 1));
          ctx.globalAlpha = fade(pulse.z);
          ctx.fillStyle = colors.porcelain;
          ctx.beginPath();
          ctx.arc(pulse.sx, pulse.sy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const placed = [...markers.values()].map((marker) => ({ marker, ...project(marker.at) })).filter((item) => item.z > 0.05).sort((a, b) => a.z - b.z);
      ctx.font = `500 12px "Inter Variable", ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      for (const { marker, sx, sy, z } of placed) {
        const alpha = fade(z);
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (marker.kind === "person" || marker.kind === "merged" || marker.kind === "decision") {
          ctx.arc(sx, sy, marker.kind === "merged" ? 6.5 : marker.kind === "decision" ? 3.5 : 5, 0, Math.PI * 2);
          ctx.fillStyle = marker.kind === "person" ? colors.accent : marker.kind === "merged" ? colors.success : colors.porcelain;
          ctx.fill();
        } else {
          ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = colors.panel;
          ctx.fill();
          ctx.strokeStyle = marker.kind === "needs" ? colors.needs : colors.porcelain;
          ctx.stroke();
          if (marker.kind === "needs" && !still) {
            const ring = (time % 1800) / 1800;
            ctx.globalAlpha = alpha * (1 - ring);
            ctx.beginPath();
            ctx.arc(sx, sy, 5.5 + ring * 10, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        if (lit) ctx.shadowBlur = 8;
        if (width < 640 || z < 0.3 || sy < height * 0.52) continue;
        ctx.shadowBlur = 0;
        ctx.globalAlpha = Math.min(1, (z - 0.3) * 3);
        ctx.textAlign = "left";
        const label = ctx.measureText(marker.label).width;
        const right = sx + 14;
        const leftward = sx - 14 - label - 16;
        const fitsRight = right + label + 16 <= width - 8;
        const fitsLeft = leftward >= 8;
        const left = Math.min(width - label - 24, Math.max(8, (sx > cx ? fitsLeft || !fitsRight : !fitsRight && fitsLeft) ? leftward : right));
        ctx.beginPath();
        ctx.roundRect(left, sy - 12, label + 16, 24, 6);
        ctx.fillStyle = colors.panel;
        ctx.fill();
        ctx.strokeStyle = colors.line;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = marker.kind === "needs" ? colors.needs : colors.ink;
        ctx.fillText(marker.label, left + 8, sy + 0.5);
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      draw(now - begin + 20000);
      frame = visible ? requestAnimationFrame(tick) : 0;
    };
    const start = () => {
      if (still) return draw(20000);
      if (!frame && visible) frame = requestAnimationFrame(tick);
    };

    readColors();
    layout();
    start();

    const resize = new ResizeObserver(() => {
      layout();
      if (still) draw(20000);
    });
    resize.observe(element);
    const theme = new MutationObserver(() => {
      readColors();
      if (still) draw(20000);
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
    const view = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible) start();
    });
    view.observe(element);
    document.fonts?.ready.then(() => still && draw(20000));

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      theme.disconnect();
      view.disconnect();
    };
  }, [horizon, scale, glow]);

  return <canvas ref={canvas} aria-hidden="true" className={className} />;
}
