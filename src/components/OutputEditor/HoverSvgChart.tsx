import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

interface Props {
  svg: string; // raw SVG markup (the same string you pass to chartSrc)
  src: string; // fallback: chartSrc(svg), used if the SVG cannot be inlined
  label: string; // accessible name of the chart
  xLabel?: string;
  yLabel?: string;
}

interface Tick { el: Element; value: number }
interface Item { value: number; cx: number; cy: number; right: number }
interface Fit { a: number; b: number } // value = a + b * pixel
interface Calibration {
  fx: Fit; fy: Fit;
  x0: number; x1: number; y0: number; y1: number; // plot area in client px (from tick positions)
  xDec: number; yDec: number;
}
interface Hover {
  left: number; top: number;
  x: number; y: number;
  plot: { l: number; t: number; w: number; h: number };
  tip: CSSProperties;
  xDec: number; yDec: number;
}

/** Parse the SVG, make it scale to its container, strip scripts. Returns "" if invalid. */
function toMarkup(svg: string): string {
  const text = svg.trim();
  let raw = text;
  if (!text.startsWith("<")) {
    try { raw = atob(text); } catch { return ""; }
  }
  const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
  const el = doc.documentElement;
  if (doc.querySelector("parsererror") || el.nodeName.toLowerCase() !== "svg") return "";
  if (!el.getAttribute("viewBox")) {
    const w = parseFloat(el.getAttribute("width") ?? "");
    const h = parseFloat(el.getAttribute("height") ?? "");
    if (w > 0 && h > 0) el.setAttribute("viewBox", `0 0 ${w} ${h}`);
  }
  el.setAttribute("width", "100%");
  el.setAttribute("height", "100%");
  doc.querySelectorAll("script").forEach((n) => n.remove());
  return new XMLSerializer().serializeToString(el);
}

function collectTicks(root: Element): Tick[] {
  const out: Tick[] = [];
  root.querySelectorAll("text").forEach((t) => {
    const s = (t.textContent ?? "").trim().replace("\u2212", "-").replace(",", ".");
    if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) out.push({ el: t, value: Number(s) });
  });
  return out;
}

function cluster(items: Item[], key: (i: Item) => number, tol = 3): Item[][] {
  const sorted = [...items].sort((p, q) => key(p) - key(q));
  const out: Item[][] = [];
  for (const it of sorted) {
    const g = out[out.length - 1];
    if (g && key(it) - key(g[g.length - 1]) <= tol) g.push(it);
    else out.push([it]);
  }
  return out;
}

const spread = (g: Item[], key: (i: Item) => number) => {
  const v = g.map(key);
  return Math.max(...v) - Math.min(...v);
};
const distinct = (g: Item[]) => new Set(g.map((i) => i.value)).size;
const largest = (gs: Item[][]) => gs.reduce((m, g) => (g.length > m.length ? g : m));

function fit(pts: [number, number][]): Fit | null {
  const n = pts.length;
  const mp = pts.reduce((s, [p]) => s + p, 0) / n;
  const mv = pts.reduce((s, [, v]) => s + v, 0) / n;
  let sxx = 0, sxy = 0;
  for (const [p, v] of pts) { sxx += (p - mp) ** 2; sxy += (p - mp) * (v - mv); }
  if (sxx === 0) return null;
  const b = sxy / sxx;
  return { a: mv - b * mp, b };
}

function decimals(values: number[]): number {
  const span = Math.max(...values) - Math.min(...values);
  return span > 0 ? Math.min(6, Math.max(0, 2 - Math.floor(Math.log10(span)))) : 2;
}

/** Work out pixel -> value mapping from the numeric tick labels printed in the SVG. */
function calibrate(ticks: Tick[]): Calibration | null {
  const items: Item[] = ticks.map(({ el, value }) => {
    const r = el.getBoundingClientRect();
    return { value, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, right: r.right };
  });
  const rows = cluster(items, (i) => i.cy)
    .filter((g) => g.length >= 2 && distinct(g) >= 2 && spread(g, (i) => i.cx) > 5);
  const cols = [...cluster(items, (i) => i.right), ...cluster(items, (i) => i.cx)]
    .filter((g) => g.length >= 2 && distinct(g) >= 2 && spread(g, (i) => i.cy) > 5);
  if (!rows.length || !cols.length) return null;

  const row = largest(rows);
  const col = largest(cols);
  const fx = fit(row.map((i): [number, number] => [i.cx, i.value]));
  const fy = fit(col.map((i): [number, number] => [i.cy, i.value]));
  if (!fx || !fy) return null;

  const xs = row.map((i) => i.cx);
  const ys = col.map((i) => i.cy);
  return {
    fx, fy,
    x0: Math.min(...xs), x1: Math.max(...xs),
    y0: Math.min(...ys), y1: Math.max(...ys),
    xDec: decimals(row.map((i) => i.value)),
    yDec: decimals(col.map((i) => i.value)),
  };
}

const lineStyle: CSSProperties = { position: "absolute", pointerEvents: "none" };

export default function HoverSvgChart({ svg, src, label, xLabel = "X", yLabel = "Y" }: Props) {
  const markup = useMemo(() => { try { return toMarkup(svg); } catch { return ""; } }, [svg]);
  const hostRef = useRef<HTMLDivElement>(null);
  const ticksRef = useRef<Tick[] | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);

  // new SVG => cached tick elements are stale
  useEffect(() => { ticksRef.current = null; setHover(null); }, [markup]);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const host = hostRef.current;
    const root = host?.querySelector("svg");
    if (!host || !root) return;
    if (!ticksRef.current) ticksRef.current = collectTicks(root);
    const cal = calibrate(ticksRef.current);
    const cx = e.clientX, cy = e.clientY;
    if (!cal || cx < cal.x0 || cx > cal.x1 || cy < cal.y0 || cy > cal.y1) {
      setHover(null);
      return;
    }
    const hr = host.getBoundingClientRect();
    const left = cx - hr.left, top = cy - hr.top;
    const tip: CSSProperties = {
      top: top > hr.height - 60 ? top - 50 : top + 14,
      ...(left > hr.width * 0.6 ? { right: hr.width - left + 14 } : { left: left + 14 }),
    };
    setHover({
      left, top, tip,
      x: cal.fx.a + cal.fx.b * cx,
      y: cal.fy.a + cal.fy.b * cy,
      plot: { l: cal.x0 - hr.left, t: cal.y0 - hr.top, w: cal.x1 - cal.x0, h: cal.y1 - cal.y0 },
      xDec: cal.xDec, yDec: cal.yDec,
    });
  };

  if (!markup) {
    return <img src={src} alt={label} style={{ width: "100%", height: "100%", objectFit: "contain" }} />;
  }

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={label}
      onMouseMove={onMove}
      onMouseLeave={() => setHover(null)}
      style={{ position: "relative", width: "100%", height: "100%", cursor: "crosshair" }}
    >
      <div style={{ width: "100%", height: "100%" }} dangerouslySetInnerHTML={{ __html: markup }} />
      {hover && (
        <>
          <div style={{ ...lineStyle, left: hover.left, top: hover.plot.t, height: hover.plot.h, borderLeft: "1px dashed rgba(0,0,0,0.5)" }} />
          <div style={{ ...lineStyle, top: hover.top, left: hover.plot.l, width: hover.plot.w, borderTop: "1px dashed rgba(0,0,0,0.5)" }} />
          <div
            style={{
              ...lineStyle, ...hover.tip,
              background: "rgba(20,20,20,0.88)", color: "#fff", font: "12px sans-serif",
              padding: "4px 8px", borderRadius: 4, whiteSpace: "nowrap",
            }}
          >
            {xLabel} = {hover.x.toFixed(hover.xDec)}
            <br />
            {yLabel} = {hover.y.toFixed(hover.yDec)}
          </div>
        </>
      )}
    </div>
  );
}