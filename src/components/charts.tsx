import { useEffect, useMemo, useRef, useState } from "react";

export interface Pt {
  label: string; // shown in tooltip / x axis
  value: number;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((es) => setW(es[0].contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, w };
}

function niceTicks(min: number, max: number): number[] {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const step = Math.pow(10, Math.floor(Math.log10(span / 3)));
  const err = span / 3 / step;
  const mult = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
  const s = step * mult;
  const lo = Math.floor(min / s) * s;
  const out: number[] = [];
  for (let v = lo; v <= max + s * 0.01; v += s) if (v >= min - s * 0.01) out.push(Math.round(v * 100) / 100);
  return out;
}

const fmt = (n: number) => (Math.abs(n) >= 1000 ? `${Math.round(n / 100) / 10}k` : `${Math.round(n * 10) / 10}`);

/** Single-series line chart with crosshair + tooltip. */
export function LineChart({
  data,
  height = 180,
  unit = "",
  color = "var(--chart-line)",
  area = true,
}: {
  data: Pt[];
  height?: number;
  unit?: string;
  color?: string;
  area?: boolean;
}) {
  const { ref, w } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { t: 14, b: 24, l: 8, r: 34 };

  const geom = useMemo(() => {
    if (!w || data.length === 0) return null;
    const vals = data.map((d) => d.value);
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    const span = max - min || 1;
    min -= span * 0.12;
    max += span * 0.12;
    const iw = w - pad.l - pad.r;
    const ih = height - pad.t - pad.b;
    const x = (i: number) => pad.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw);
    const y = (v: number) => pad.t + ih - ((v - min) / (max - min)) * ih;
    return { x, y, min, max, iw, ih };
  }, [w, data, height]);

  if (data.length === 0) return null;

  const g = geom;
  const path = g ? data.map((d, i) => `${i ? "L" : "M"}${g.x(i).toFixed(1)},${g.y(d.value).toFixed(1)}`).join(" ") : "";
  const areaPath =
    g && area
      ? `${path} L${g.x(data.length - 1).toFixed(1)},${(height - pad.b).toFixed(1)} L${g.x(0).toFixed(1)},${(height - pad.b).toFixed(1)} Z`
      : "";
  const ticks = g ? niceTicks(g.min, g.max) : [];

  const onMove = (clientX: number, rect: DOMRect) => {
    if (!g || data.length === 0) return;
    const px = clientX - rect.left;
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < data.length; i++) {
      const d = Math.abs(g.x(i) - px);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    setHover(best);
  };

  return (
    <div className="chart-wrap" ref={ref}>
      {g && (
        <svg
          width="100%"
          height={height}
          style={{ display: "block", touchAction: "pan-y", direction: "ltr" }}
          onMouseMove={(e) => onMove(e.clientX, e.currentTarget.getBoundingClientRect())}
          onTouchMove={(e) => onMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())}
          onTouchStart={(e) => onMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => setHover(null)}
          onTouchEnd={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={w - pad.r} y1={g.y(t)} y2={g.y(t)} stroke="var(--line)" strokeWidth="1" />
              <text x={w - pad.r + 6} y={g.y(t) + 3.5} fontSize="10" fill="var(--ink-3)">
                {fmt(t)}
              </text>
            </g>
          ))}
          {area && (
            <>
              <defs>
                <linearGradient id="lc-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity="0.16" />
                  <stop offset="100%" stopColor={color} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#lc-fill)" />
            </>
          )}
          <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {/* first/last labels */}
          {data.length > 1 && (
            <>
              <text x={g.x(0)} y={height - 7} fontSize="10" fill="var(--ink-3)" textAnchor="start">
                {data[0].label}
              </text>
              <text x={g.x(data.length - 1)} y={height - 7} fontSize="10" fill="var(--ink-3)" textAnchor="end">
                {data[data.length - 1].label}
              </text>
            </>
          )}
          {hover !== null && (
            <>
              <line x1={g.x(hover)} x2={g.x(hover)} y1={pad.t} y2={height - pad.b} stroke="var(--ink-3)" strokeWidth="1" strokeDasharray="3 3" />
              <circle cx={g.x(hover)} cy={g.y(data[hover].value)} r="5" fill={color} stroke="var(--surface)" strokeWidth="2" />
            </>
          )}
          {hover === null && data.length > 0 && (
            <circle cx={g.x(data.length - 1)} cy={g.y(data[data.length - 1].value)} r="4" fill={color} stroke="var(--surface)" strokeWidth="2" />
          )}
        </svg>
      )}
      {g && hover !== null && (
        <div className="chart-tip" style={{ left: g.x(hover), top: g.y(data[hover].value) - 6 }}>
          {data[hover].label} · {Math.round(data[hover].value * 10) / 10}
          {unit && ` ${unit}`}
        </div>
      )}
    </div>
  );
}

/** Single-series bar chart with rounded data-ends and per-bar tooltip. */
export function BarChart({
  data,
  height = 160,
  unit = "",
  color = "var(--chart-line)",
  maxValue,
}: {
  data: Pt[];
  height?: number;
  unit?: string;
  color?: string;
  maxValue?: number;
}) {
  const { ref, w } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { t: 12, b: 22 };
  if (data.length === 0) return null;
  const max = maxValue ?? Math.max(...data.map((d) => d.value), 1);
  const ih = height - pad.t - pad.b;
  const slot = w / data.length;
  const bw = Math.min(26, Math.max(8, slot - 8));

  return (
    <div className="chart-wrap" ref={ref}>
      {w > 0 && (
        <svg width="100%" height={height} style={{ display: "block", direction: "ltr" }} onMouseLeave={() => setHover(null)}>
          <line x1={0} x2={w} y1={height - pad.b} y2={height - pad.b} stroke="var(--line)" strokeWidth="1" />
          {data.map((d, i) => {
            const h = max > 0 ? (d.value / max) * ih : 0;
            const x = slot * i + (slot - bw) / 2;
            const y = height - pad.b - h;
            return (
              <g key={i} onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)}>
                {/* invisible hit target wider than the mark */}
                <rect x={slot * i} y={0} width={slot} height={height} fill="transparent" />
                <rect
                  x={x}
                  y={y}
                  width={bw}
                  height={Math.max(h, d.value > 0 ? 3 : 0)}
                  fill={color}
                  opacity={hover === null || hover === i ? 1 : 0.45}
                  rx={Math.min(4, bw / 2)}
                  style={{ transition: "opacity .15s ease" }}
                />
                {data.length <= 10 && (
                  <text x={slot * i + slot / 2} y={height - 6} fontSize="10" fill="var(--ink-3)" textAnchor="middle">
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && w > 0 && (
        <div
          className="chart-tip"
          style={{
            left: slot * hover + slot / 2,
            top: height - pad.b - (max > 0 ? (data[hover].value / max) * ih : 0) - 6,
          }}
        >
          {data[hover].label} · {Math.round(data[hover].value * 10) / 10}
          {unit && ` ${unit}`}
        </div>
      )}
    </div>
  );
}

/** Small ring for daily progress. */
export function Ring({
  value,
  max,
  size = 84,
  stroke = 9,
  color = "var(--accent)",
  children,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: "stroke-dashoffset .6s cubic-bezier(.32,.72,0,1)" }}
        />
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {children}
      </div>
    </div>
  );
}
