import { useEffect, useMemo, useRef } from "react";
import type { MutableRefObject } from "react";
import type { StrainSample } from "../../hooks/useStrainSerial";
import { CHANNEL_COLORS } from "../../hooks/strainSession";
import type { PortDims } from "../../hooks/projectApi";

// Biểu đồ σ–ε "live": cùng công thức với biểu đồ trong PDF (electron/database.cjs → saveRun + svgChart)
//   σ (MPa) = Lực(kN) × 1000 / S0,  S0 = t × b
//   ε (%)   = sgn × (L − L_đầu) / L0 × 100, L_đầu = độ dài hợp lệ đầu tiên sau START,
//             sgn = −1 nếu ΔL lớn nhất là âm (độ dài giảm khi kéo)
// Trục bắt đầu từ 0, chia vạch "đẹp" (niceStep), đường nét liền 1.8px, nhãn số cổng ở cuối đường.

interface Props {
  seriesRef: MutableRefObject<StrainSample[]>;
  tick: number; // đổi giá trị => vẽ lại
  live: boolean;
  ports: PortDims[] | undefined; // kích thước mẫu (t, b, l0) theo cổng của mẫu đang chọn
  channelCount?: number;
  enabledChannels?: readonly boolean[];
}

interface Pt { x: number; y: number }
interface Curve { port: number; label: string; color: string; pts: Pt[] }

function niceStep(range: number, ticks = 6): number {
  const raw = range / ticks;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  const f = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return f * mag;
}
const fmtTick = (v: number) => Number(v.toFixed(6)).toString();

/** Tính các đường σ–ε từ dữ liệu phiên đo, giống saveRun() khi lưu SQLite. */
export function buildStressStrainCurves(
  series: StrainSample[], ports: PortDims[] | undefined, channelCount: number, enabled?: readonly boolean[],
): Curve[] {
  if (!ports?.length) return [];
  const curves: Curve[] = [];
  for (let ch = 1; ch <= channelCount; ch++) {
    if (enabled && enabled[ch - 1] === false) continue;
    const d = ports.find((p) => p.port === ch);
    if (!d) continue;
    const s0 = d.t * d.b;
    if (!(s0 > 0) || !(d.l0 > 0)) continue;

    // mốc độ dài + chiều dương (đúng như saveRun)
    let base: number | null = null;
    let peak = 0;
    for (const r of series) {
      if (r.channel !== ch || !r.enabled || r.lengthMm == null) continue;
      if (base == null) base = r.lengthMm;
      const dl = r.lengthMm - base;
      if (Math.abs(dl) > Math.abs(peak)) peak = dl;
    }
    if (base == null) continue;
    const sgn = peak < 0 ? -1 : 1;

    const pts: Pt[] = [];
    for (const r of series) {
      if (r.channel !== ch || !r.enabled || r.lengthMm == null) continue;
      const sigma = (r.forceKn * 1000) / s0;
      const eps = (sgn * (r.lengthMm - base)) / d.l0;
      pts.push({ x: eps * 100, y: sigma });
    }
    if (pts.length >= 2) curves.push({ port: ch, label: `NO.${ch} (HX${ch})`, color: CHANNEL_COLORS[ch - 1], pts });
  }
  return curves;
}

export default function StressStrainChart({ seriesRef, tick, live, ports, channelCount = 3, enabledChannels }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<() => void>(() => {});
  const hoverRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const portsKey = useMemo(() => JSON.stringify(ports ?? []), [ports]);

  const draw = () => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (w === 0 || h === 0) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);

    const curves = buildStressStrainCurves(seriesRef.current, ports, channelCount, enabledChannels);
    const title = curves.length === 1 ? curves[0].label : "Biểu đồ chung các cổng";

    // tiêu đề
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${title} • ${live ? "LIVE" : "STOP"}`, w / 2, 12);

    const L = 66, R = 24, B = 50;
    const T = 44;
    const pw = w - L - R, ph = h - T - B;
    if (pw <= 10 || ph <= 10) return;

    // phạm vi trục: từ 0 đến bội số "đẹp" ≥ giá trị lớn nhất (giống PDF)
    let xMax = 0, yMax = 0;
    for (const c of curves) for (const p of c.pts) { if (p.x > xMax) xMax = p.x; if (p.y > yMax) yMax = p.y; }
    if (!(xMax > 0)) xMax = 1;
    if (!(yMax > 0)) yMax = 1;
    const xs = niceStep(xMax), ys = niceStep(yMax);
    xMax = Math.ceil(xMax / xs - 1e-9) * xs;
    yMax = Math.ceil(yMax / ys - 1e-9) * ys;
    const px = (x: number) => L + (x / xMax) * pw;
    const py = (y: number) => T + ph - (y / yMax) * ph;

    // lưới + nhãn
    ctx.strokeStyle = "#ddd";
    ctx.fillStyle = "#222";
    ctx.lineWidth = 1;
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let v = 0; v <= xMax + xs * 1e-6; v += xs) {
      const x = px(v);
      ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.stroke();
      ctx.fillText(fmtTick(v), x, T + ph + 6);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let v = 0; v <= yMax + ys * 1e-6; v += ys) {
      const y = py(v);
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
      ctx.fillText(fmtTick(v), L - 6, y);
    }
    ctx.strokeStyle = "#000";
    ctx.strokeRect(L, T, pw, ph);

    // nhãn trục
    ctx.fillStyle = "#000";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("Biến dạng ε = ΔL/Lo (%)", L + pw / 2, h - 8);
    ctx.save();
    ctx.translate(14, T + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Ứng suất σ (MPa)", 0, 0);
    ctx.restore();

    if (!curves.length) {
      ctx.fillStyle = "#777";
      ctx.font = "13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        !ports?.length ? "Chọn mẫu và nhập kích thước (t, b, Lo) để vẽ biểu đồ σ–ε"
          : live ? "Đang chờ dữ liệu độ dài (cần hiệu chuẩn mm) và lực..." : "Chưa có dữ liệu σ–ε — bấm START",
        L + pw / 2, T + ph / 2,
      );
      return;
    }

    // đường dữ liệu (giảm mẫu tối đa ~600 điểm/đường như PDF)
    ctx.save();
    ctx.beginPath(); ctx.rect(L, T, pw, ph); ctx.clip();
    for (const c of curves) {
      const step = Math.max(1, Math.ceil(c.pts.length / 600));
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = "round";
      ctx.beginPath();
      let first = true;
      c.pts.forEach((p, i) => {
        if (i % step !== 0 && i !== c.pts.length - 1) return;
        if (first) { ctx.moveTo(px(p.x), py(p.y)); first = false; } else ctx.lineTo(px(p.x), py(p.y));
      });
      ctx.stroke();
    }
    ctx.restore();

    // nhãn số cổng ở cuối đường
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    for (const c of curves) {
      const last = c.pts[c.pts.length - 1];
      ctx.fillStyle = c.color;
      ctx.fillText(String(c.port), Math.min(px(last.x) + 4, w - 14), Math.max(py(last.y) - 4, T + 10));
    }

    // chú thích (khi có > 1 đường)
    if (curves.length > 1) {
      ctx.font = "11px sans-serif";
      ctx.textBaseline = "middle";
      curves.forEach((c, i) => {
        const x = L + i * 150, y = 34;
        ctx.strokeStyle = c.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18, y); ctx.stroke();
        ctx.fillStyle = "#222"; ctx.fillText(c.label, x + 24, y);
      });
    }

    // hover: đường ngắm + giá trị (ε, σ) của điểm gần nhất theo trục ε
    const hv = hoverRef.current;
    if (hv && hv.x >= L && hv.x <= L + pw && hv.y >= T && hv.y <= T + ph) {
      const xHover = ((hv.x - L) / pw) * xMax;
      const yHover = ((T + ph - hv.y) / ph) * yMax;
      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(hv.x, T); ctx.lineTo(hv.x, T + ph);
      ctx.moveTo(L, hv.y); ctx.lineTo(L + pw, hv.y);
      ctx.stroke();
      ctx.restore();

      const lines: { text: string; color: string }[] = [
        { text: `ε = ${xHover.toFixed(3)} %`, color: "#fff" },
        { text: `σ = ${yHover.toFixed(2)} MPa (cursor)`, color: "#bbb" },
      ];
      for (const c of curves) {
        let best = c.pts[0];
        for (const p of c.pts) if (Math.abs(p.x - xHover) < Math.abs(best.x - xHover)) best = p;
        lines.push({ text: `${c.label}: ε ${best.x.toFixed(3)}% · σ ${best.y.toFixed(2)}`, color: c.color });
        ctx.fillStyle = c.color;
        ctx.beginPath(); ctx.arc(px(best.x), py(best.y), 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.font = "12px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const padX = 8, lh = 17;
      const bw = Math.max(...lines.map((l) => ctx.measureText(l.text).width)) + padX * 2;
      const bh = lines.length * lh + 8;
      let bx = hv.x + 14, by = hv.y + 14;
      if (bx + bw > L + pw) bx = hv.x - bw - 14;
      if (by + bh > T + ph) by = hv.y - bh - 14;
      ctx.fillStyle = "rgba(20,20,20,0.88)";
      ctx.fillRect(bx, by, bw, bh);
      lines.forEach((l, i) => {
        ctx.fillStyle = /^(#000|#000000)$/i.test(l.color) ? "#fff" : l.color;
        ctx.fillText(l.text, bx + padX, by + 4 + lh * (i + 0.5));
      });
    }
  };

  // vẽ lại mỗi lần render (tick / đổi mẫu / đổi kênh bật)
  useEffect(() => { drawRef.current = draw; draw(); });
  void tick; void portsKey;

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => drawRef.current());
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const scheduleDraw = () => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => { rafRef.current = null; drawRef.current(); });
  };
  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    hoverRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    scheduleDraw();
  };
  const onLeave = () => { hoverRef.current = null; scheduleDraw(); };

  return (
    <div ref={wrapRef} onMouseMove={onMove} onMouseLeave={onLeave}
      style={{ position: "relative", width: "100%", height: "100%", minHeight: 240, cursor: "crosshair" }}>
      <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </div>
  );
}