
// import { useEffect, useRef } from "react";
// import type { MutableRefObject } from "react";
// import type { StrainSample } from "../../hooks/useStrainSerial";
// import { buildStrainTraces } from "../../hooks/strainSession";

// interface Props {
//   seriesRef: MutableRefObject<StrainSample[]>;
//   tick: number; // đổi giá trị => vẽ lại
//   live: boolean;
//   windowSec?: number;
//   flipY?: boolean; // true: giá trị lớn nằm dưới, nhỏ nằm trên
//   channelCount?: number;
//   showRaw?: boolean;
//   enabledChannels?: readonly boolean[];
// }

// export default function StrainChart({ seriesRef, tick, live, windowSec = 30, flipY = false, channelCount = 1, showRaw = false, enabledChannels }: Props) {
//   const wrapRef = useRef<HTMLDivElement>(null);
//   const canvasRef = useRef<HTMLCanvasElement>(null);
//   const drawRef = useRef<() => void>(() => {});
//   // vị trí chuột (px, so với góc trên-trái của khung đồ thị); null = chuột ngoài đồ thị
//   const hoverRef = useRef<{ x: number; y: number } | null>(null);
//   const rafRef = useRef<number | null>(null);

//   const draw = () => {
//     const wrap = wrapRef.current;
//     const canvas = canvasRef.current;
//     if (!wrap || !canvas) return;

//     const w = wrap.clientWidth;
//     const h = wrap.clientHeight;
//     if (w === 0 || h === 0) return;

//     const dpr = window.devicePixelRatio || 1;
//     if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
//       canvas.width = w * dpr;
//       canvas.height = h * dpr;
//     }
//     const ctx = canvas.getContext("2d");
//     if (!ctx) return;
//     ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

//     ctx.fillStyle = "#fff";
//     ctx.fillRect(0, 0, w, h);

//     // tiêu đề
//     ctx.fillStyle = "#000";
//     ctx.fillRect(0, 0, w, 24);
//     ctx.fillStyle = "#fff";
//     ctx.font = "bold 13px sans-serif";
//     ctx.textAlign = "center";
//     ctx.textBaseline = "middle";
//     ctx.fillText(`Δ HX711 vs Thời gian • ${live ? "LIVE" : "STOP"}`, w / 2, 12);

//     const L = 70, R = 16, B = 46;
//     const columns = Math.max(1, Math.min(channelCount === 1 ? 2 : 3, Math.floor((w - L - R) / 150)));
//     const traceCount = channelCount === 1 ? 2 : channelCount * (showRaw ? 2 : 1);
//     const T = 44 + Math.ceil(traceCount / columns) * 16;
//     const pw = w - L - R;
//     const ph = h - T - B;
//     if (pw <= 10 || ph <= 10) return;

//     const data = seriesRef.current;
//     const traces = buildStrainTraces(data, channelCount, showRaw, enabledChannels);

//     // Trục X: bắt đầu từ 0 (lúc START), trượt khi quá windowSec
//     let xMin = 0, xMax = windowSec;
//     // Trục Y: luôn chứa mốc 0; nếu dữ liệu dương thì 0 nằm ở đáy
//     let yMin = 0, yMax = 1;
//     if (data.length > 0) {
//       const last = data[data.length - 1].t;
//       xMax = Math.max(last, 1);
//       xMin = Math.max(0, xMax - windowSec);

//       let lo = 0, hi = 0;
//       for (const trace of traces) {
//         for (const point of trace.points) {
//           lo = Math.min(lo, point.value);
//           hi = Math.max(hi, point.value);
//         }
//       }
//       if (hi - lo < 1) hi = lo + 1;
//       const pad = (hi - lo) * 0.08;
//       yMax = hi + pad;
//       yMin = lo < 0 ? lo - pad : 0;
//     }

//     const px = (x: number) => L + ((x - xMin) / (xMax - xMin)) * pw;
//     const py = (y: number) => {
//       const r = (y - yMin) / (yMax - yMin);
//       return flipY ? T + r * ph : T + ph - r * ph;
//     };

//     // lưới + nhãn
//     ctx.strokeStyle = "#ddd";
//     ctx.fillStyle = "#222";
//     ctx.lineWidth = 1;
//     ctx.font = "11px sans-serif";
//     const N = 5;
//     ctx.textAlign = "right";
//     ctx.textBaseline = "middle";
//     for (let i = 0; i <= N; i++) {
//       const v = yMin + ((yMax - yMin) * i) / N;
//       const y = py(v);
//       ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
//       ctx.fillText(v.toFixed(Math.abs(yMax - yMin) < 10 ? 2 : 0), L - 6, y);
//     }
//     ctx.textAlign = "center";
//     ctx.textBaseline = "top";
//     for (let i = 0; i <= N; i++) {
//       const v = xMin + ((xMax - xMin) * i) / N;
//       const x = px(v);
//       ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.stroke();
//       ctx.fillText(v.toFixed(1), x, T + ph + 6);
//     }

//     // khung
//     ctx.strokeStyle = "#000";
//     ctx.lineWidth = 1;
//     ctx.strokeRect(L, T, pw, ph);

//     // đường mốc 0 (vị trí kẹp mẫu lúc START)
//     const y0 = py(0);
//     ctx.strokeStyle = "#d64545";
//     ctx.lineWidth = 1.5;
//     ctx.setLineDash([6, 4]);
//     ctx.beginPath(); ctx.moveTo(L, y0); ctx.lineTo(L + pw, y0); ctx.stroke();
//     ctx.setLineDash([]);
//     ctx.fillStyle = "#d64545";
//     ctx.font = "bold 11px sans-serif";
//     ctx.textAlign = "right";
//     ctx.textBaseline = flipY ? "top" : "bottom";
//     ctx.fillText("mốc 0 (START)", L + pw - 6, flipY ? y0 + 4 : y0 - 4);

//     // nhãn trục
//     ctx.fillStyle = "#000";
//     ctx.font = "bold 12px sans-serif";
//     ctx.textAlign = "center";
//     ctx.textBaseline = "alphabetic";
//     ctx.fillText("Thời gian (s)", L + pw / 2, h - 8);
//     ctx.save();
//     ctx.translate(14, T + ph / 2);
//     ctx.rotate(-Math.PI / 2);
//     ctx.fillText(flipY ? "Biến thiên Δ (count) ↓" : "Biến thiên Δ (count)", 0, 0);
//     ctx.restore();

//     // đường dữ liệu
//     const plot = (trace: typeof traces[number]) => {
//       if (trace.points.length < 2) return;
//       ctx.save();
//       ctx.beginPath();
//       ctx.rect(L, T, pw, ph);
//       ctx.clip();
//       ctx.strokeStyle = trace.color;
//       ctx.lineWidth = trace.raw ? 1.2 : 2;
//       ctx.setLineDash(trace.raw && channelCount > 1 ? [4, 3] : []);
//       ctx.lineJoin = "round";
//       ctx.beginPath();
//       trace.points.forEach((s, i) => {
//         const x = px(s.t), y = py(s.value);
//         if (i === 0) ctx.moveTo(x, y);
//         else ctx.lineTo(x, y);
//       });
//       ctx.stroke();
//       ctx.restore();
//     };
//     traces.forEach(plot);

//     // chú thích
//     ctx.font = "11px sans-serif";
//     ctx.textAlign = "left";
//     ctx.textBaseline = "middle";
//     traces.forEach((trace, i) => {
//       const x = L + 8 + (i % columns) * (pw / columns);
//       const y = 34 + Math.floor(i / columns) * 16;
//       ctx.strokeStyle = trace.color;
//       ctx.lineWidth = trace.raw ? 1.2 : 2;
//       ctx.setLineDash(trace.raw && channelCount > 1 ? [4, 3] : []);
//       ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 16, y); ctx.stroke();
//       ctx.setLineDash([]);
//       ctx.fillStyle = "#222"; ctx.fillText(trace.label, x + 22, y);
//     });

//     // ===== hover: đường ngắm + giá trị tọa độ =====
//     const hv = hoverRef.current;
//     if (hv && hv.x >= L && hv.x <= L + pw && hv.y >= T && hv.y <= T + ph) {
//       const tHover = xMin + ((hv.x - L) / pw) * (xMax - xMin);
//       const r = flipY ? (hv.y - T) / ph : (T + ph - hv.y) / ph;
//       const yHover = yMin + r * (yMax - yMin);

//       // đường ngắm
//       ctx.save();
//       ctx.strokeStyle = "rgba(0,0,0,0.45)";
//       ctx.lineWidth = 1;
//       ctx.setLineDash([4, 3]);
//       ctx.beginPath();
//       ctx.moveTo(hv.x, T); ctx.lineTo(hv.x, T + ph);
//       ctx.moveTo(L, hv.y); ctx.lineTo(L + pw, hv.y);
//       ctx.stroke();
//       ctx.restore();

//       // điểm gần nhất theo trục thời gian (tìm nhị phân)
//       const nearest = (pts: { t: number; value: number }[]) => {
//         let lo = 0, hi = pts.length - 1;
//         while (lo < hi) {
//           const mid = (lo + hi) >> 1;
//           if (pts[mid].t < tHover) lo = mid + 1; else hi = mid;
//         }
//         if (lo > 0 && Math.abs(pts[lo - 1].t - tHover) < Math.abs(pts[lo].t - tHover)) lo--;
//         return pts[lo];
//       };

//       const fmtY = (v: number) => v.toFixed(Math.abs(yMax - yMin) < 10 ? 2 : 0);
//       const lines: { text: string; color: string }[] = [
//         { text: `t = ${tHover.toFixed(2)} s`, color: "#fff" },
//         { text: `Δ = ${fmtY(yHover)} count (con trỏ)`, color: "#bbb" },
//       ];
//       for (const trace of traces) {
//         if (trace.points.length === 0) continue;
//         const p = nearest(trace.points);
//         lines.push({ text: `${trace.label}: ${fmtY(p.value)}  @ ${p.t.toFixed(2)}s`, color: trace.color });
//         // chấm đánh dấu trên đường
//         ctx.fillStyle = trace.color;
//         ctx.beginPath(); ctx.arc(px(p.t), py(p.value), 3.5, 0, Math.PI * 2); ctx.fill();
//         ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
//       }

//       // khung tooltip
//       ctx.font = "12px sans-serif";
//       ctx.textAlign = "left";
//       ctx.textBaseline = "middle";
//       const padX = 8, lh = 17;
//       const bw = Math.max(...lines.map((l) => ctx.measureText(l.text).width)) + padX * 2;
//       const bh = lines.length * lh + 8;
//       let bx = hv.x + 14, by = hv.y + 14;
//       if (bx + bw > L + pw) bx = hv.x - bw - 14; // tràn phải -> sang trái con trỏ
//       if (by + bh > T + ph) by = hv.y - bh - 14; // tràn dưới -> lên trên con trỏ
//       ctx.fillStyle = "rgba(20,20,20,0.88)";
//       ctx.fillRect(bx, by, bw, bh);
//       lines.forEach((l, i) => {
//         // đường màu đen (HX3) -> đổi trắng để đọc được trên nền tối
//         const c = /^(#000|#000000|black|#111|#111111)$/i.test(l.color) ? "#fff" : l.color;
//         ctx.fillStyle = c;
//         ctx.fillText(l.text, bx + padX, by + 4 + lh * (i + 0.5));
//       });
//     }
//   };

//   // vẽ lại mỗi lần render (tick hoặc flipY đổi)
//   useEffect(() => { drawRef.current = draw; draw(); });
//   void tick;

//   // vẽ lại khi đổi kích thước
//   useEffect(() => {
//     const wrap = wrapRef.current;
//     if (!wrap) return;
//     const ro = new ResizeObserver(() => drawRef.current());
//     ro.observe(wrap);
//     return () => {
//       ro.disconnect();
//       if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
//     };
//   }, []);

//   // giới hạn mỗi frame chỉ vẽ lại 1 lần khi rê chuột
//   const scheduleDraw = () => {
//     if (rafRef.current != null) return;
//     rafRef.current = requestAnimationFrame(() => {
//       rafRef.current = null;
//       drawRef.current();
//     });
//   };

//   const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
//     const rect = e.currentTarget.getBoundingClientRect();
//     hoverRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
//     scheduleDraw();
//   };
//   const onLeave = () => {
//     hoverRef.current = null;
//     scheduleDraw();
//   };

//   return (
//     <div
//       ref={wrapRef}
//       onMouseMove={onMove}
//       onMouseLeave={onLeave}
//       style={{ position: "relative", width: "100%", height: "100%", minHeight: 240, cursor: "crosshair" }}
//     >
//       <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
//     </div>
//   );
// }

import { useEffect, useRef } from "react";
import type { MutableRefObject } from "react";
import type { StrainSample } from "../../hooks/useStrainSerial";
import { buildStrainTraces } from "../../hooks/strainSession";

interface Props {
  seriesRef: MutableRefObject<StrainSample[]>;
  tick: number; // đổi giá trị => vẽ lại
  live: boolean;
  windowSec?: number;
  flipY?: boolean; // true: giá trị lớn nằm dưới, nhỏ nằm trên
  channelCount?: number;
  showRaw?: boolean;
  enabledChannels?: readonly boolean[];
}

export default function StrainChart({ seriesRef, tick, live, windowSec = 30, flipY = false, channelCount = 1, showRaw = false, enabledChannels }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<() => void>(() => {});
  // vị trí chuột (px, so với góc trên-trái của khung đồ thị); null = chuột ngoài đồ thị
  const hoverRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  const draw = () => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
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

    // tiêu đề
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`Δ HX711 vs Time • ${live ? "LIVE" : "STOP"}`, w / 2, 12);

    const L = 70, R = 16, B = 46;
    const columns = Math.max(1, Math.min(channelCount === 1 ? 2 : 3, Math.floor((w - L - R) / 150)));
    const traceCount = channelCount === 1 ? 2 : channelCount * (showRaw ? 2 : 1);
    const T = 44 + Math.ceil(traceCount / columns) * 16;
    const pw = w - L - R;
    const ph = h - T - B;
    if (pw <= 10 || ph <= 10) return;

    const data = seriesRef.current;
    const traces = buildStrainTraces(data, channelCount, showRaw, enabledChannels);

    // Trục X: bắt đầu từ 0 (lúc START), trượt khi quá windowSec
    let xMin = 0, xMax = windowSec;
    // Trục Y: luôn chứa mốc 0; nếu dữ liệu dương thì 0 nằm ở đáy
    let yMin = 0, yMax = 1;
    if (data.length > 0) {
      const last = data[data.length - 1].t;
      xMax = Math.max(last, 1);
      xMin = Math.max(0, xMax - windowSec);

      let lo = 0, hi = 0;
      for (const trace of traces) {
        for (const point of trace.points) {
          lo = Math.min(lo, point.value);
          hi = Math.max(hi, point.value);
        }
      }
      if (hi - lo < 1) hi = lo + 1;
      const pad = (hi - lo) * 0.08;
      yMax = hi + pad;
      yMin = lo < 0 ? lo - pad : 0;
    }

    const px = (x: number) => L + ((x - xMin) / (xMax - xMin)) * pw;
    const py = (y: number) => {
      const r = (y - yMin) / (yMax - yMin);
      return flipY ? T + r * ph : T + ph - r * ph;
    };

    // lưới + nhãn
    ctx.strokeStyle = "#ddd";
    ctx.fillStyle = "#222";
    ctx.lineWidth = 1;
    ctx.font = "11px sans-serif";
    const N = 5;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= N; i++) {
      const v = yMin + ((yMax - yMin) * i) / N;
      const y = py(v);
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke();
      ctx.fillText(v.toFixed(Math.abs(yMax - yMin) < 10 ? 2 : 0), L - 6, y);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i <= N; i++) {
      const v = xMin + ((xMax - xMin) * i) / N;
      const x = px(v);
      ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.stroke();
      ctx.fillText(v.toFixed(1), x, T + ph + 6);
    }

    // khung
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1;
    ctx.strokeRect(L, T, pw, ph);

    // đường mốc 0 (vị trí kẹp mẫu lúc START)
    const y0 = py(0);
    ctx.strokeStyle = "#d64545";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(L, y0); ctx.lineTo(L + pw, y0); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#d64545";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = flipY ? "top" : "bottom";
    ctx.fillText("zero (START)", L + pw - 6, flipY ? y0 + 4 : y0 - 4);

    // nhãn trục
    ctx.fillStyle = "#000";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("Time (s)", L + pw / 2, h - 8);
    ctx.save();
    ctx.translate(14, T + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(flipY ? "Δ change (count) ↓" : "Δ change (count)", 0, 0);
    ctx.restore();

    // đường dữ liệu
    const plot = (trace: typeof traces[number]) => {
      if (trace.points.length < 2) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(L, T, pw, ph);
      ctx.clip();
      ctx.strokeStyle = trace.color;
      ctx.lineWidth = trace.raw ? 1.2 : 2;
      ctx.setLineDash(trace.raw && channelCount > 1 ? [4, 3] : []);
      ctx.lineJoin = "round";
      ctx.beginPath();
      trace.points.forEach((s, i) => {
        const x = px(s.t), y = py(s.value);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    };
    traces.forEach(plot);

    // chú thích
    ctx.font = "11px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    traces.forEach((trace, i) => {
      const x = L + 8 + (i % columns) * (pw / columns);
      const y = 34 + Math.floor(i / columns) * 16;
      ctx.strokeStyle = trace.color;
      ctx.lineWidth = trace.raw ? 1.2 : 2;
      ctx.setLineDash(trace.raw && channelCount > 1 ? [4, 3] : []);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 16, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#222"; ctx.fillText(trace.label, x + 22, y);
    });

    // ===== hover: đường ngắm + giá trị tọa độ =====
    const hv = hoverRef.current;
    if (hv && hv.x >= L && hv.x <= L + pw && hv.y >= T && hv.y <= T + ph) {
      const tHover = xMin + ((hv.x - L) / pw) * (xMax - xMin);
      const r = flipY ? (hv.y - T) / ph : (T + ph - hv.y) / ph;
      const yHover = yMin + r * (yMax - yMin);

      // đường ngắm
      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(hv.x, T); ctx.lineTo(hv.x, T + ph);
      ctx.moveTo(L, hv.y); ctx.lineTo(L + pw, hv.y);
      ctx.stroke();
      ctx.restore();

      // điểm gần nhất theo trục thời gian (tìm nhị phân)
      const nearest = (pts: { t: number; value: number }[]) => {
        let lo = 0, hi = pts.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (pts[mid].t < tHover) lo = mid + 1; else hi = mid;
        }
        if (lo > 0 && Math.abs(pts[lo - 1].t - tHover) < Math.abs(pts[lo].t - tHover)) lo--;
        return pts[lo];
      };

      const fmtY = (v: number) => v.toFixed(Math.abs(yMax - yMin) < 10 ? 2 : 0);
      const lines: { text: string; color: string }[] = [
        { text: `t = ${tHover.toFixed(2)} s`, color: "#fff" },
        { text: `Δ = ${fmtY(yHover)} count (cursor)`, color: "#bbb" },
      ];
      for (const trace of traces) {
        if (trace.points.length === 0) continue;
        const p = nearest(trace.points);
        lines.push({ text: `${trace.label}: ${fmtY(p.value)}  @ ${p.t.toFixed(2)}s`, color: trace.color });
        // chấm đánh dấu trên đường
        ctx.fillStyle = trace.color;
        ctx.beginPath(); ctx.arc(px(p.t), py(p.value), 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
      }

      // khung tooltip
      ctx.font = "12px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const padX = 8, lh = 17;
      const bw = Math.max(...lines.map((l) => ctx.measureText(l.text).width)) + padX * 2;
      const bh = lines.length * lh + 8;
      let bx = hv.x + 14, by = hv.y + 14;
      if (bx + bw > L + pw) bx = hv.x - bw - 14; // tràn phải -> sang trái con trỏ
      if (by + bh > T + ph) by = hv.y - bh - 14; // tràn dưới -> lên trên con trỏ
      ctx.fillStyle = "rgba(20,20,20,0.88)";
      ctx.fillRect(bx, by, bw, bh);
      lines.forEach((l, i) => {
        // đường màu đen (HX3) -> đổi trắng để đọc được trên nền tối
        const c = /^(#000|#000000|black|#111|#111111)$/i.test(l.color) ? "#fff" : l.color;
        ctx.fillStyle = c;
        ctx.fillText(l.text, bx + padX, by + 4 + lh * (i + 0.5));
      });
    }
  };

  // vẽ lại mỗi lần render (tick hoặc flipY đổi)
  useEffect(() => { drawRef.current = draw; draw(); });
  void tick;

  // vẽ lại khi đổi kích thước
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

  // giới hạn mỗi frame chỉ vẽ lại 1 lần khi rê chuột
  const scheduleDraw = () => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      drawRef.current();
    });
  };

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    hoverRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    scheduleDraw();
  };
  const onLeave = () => {
    hoverRef.current = null;
    scheduleDraw();
  };

  return (
    <div
      ref={wrapRef}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{ position: "relative", width: "100%", height: "100%", minHeight: 240, cursor: "crosshair" }}
    >
      <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </div>
  );
}