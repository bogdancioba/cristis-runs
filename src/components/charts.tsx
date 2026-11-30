import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { cx } from './ui';

/**
 * Lightweight SVG charts (no charting dependency → small, fast, fully offline).
 * Specs: single series, bars ≤ 24px with 4px rounded data-end and square baseline,
 * 2px lines with ringed markers, hairline grid, tap/hover shows the value, and every
 * chart has a "see values" table.
 */

export interface ChartDatum {
  key: string;
  /** Short x-axis label. */
  label: string;
  /** Full label for tooltip / table. */
  longLabel: string;
  value: number | null;
}

function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setW(Math.max(200, Math.round(el.getBoundingClientRect().width)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const TIME_STEPS = [1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200];
/** Steps that read naturally on a clock (seconds): 10 s, 15 s, 30 s, 1 min, 5 min… */
function timeStep(range: number, ticks = 3): number {
  return TIME_STEPS.find((s) => range / s <= ticks) ?? 7200;
}

function niceStep(max: number, ticks = 4): number {
  if (max <= 0) return 1;
  const raw = max / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

const PAD_L = 40;
const PAD_R = 8;
const PAD_T = 30;
const PAD_B = 26;

function ValuesTable({ data, format, valueHeader }: { data: ChartDatum[]; format: (v: number) => string; valueHeader: string }) {
  return (
    <details className="mt-2 text-[0.92rem]">
      <summary className="inline-flex min-h-10 cursor-pointer items-center text-ink-2">Vezi valorile</summary>
      <table className="tnum mt-1 w-full">
        <thead>
          <tr className="text-left text-ink-3">
            <th className="py-1 font-medium">Perioadă</th>
            <th className="py-1 text-right font-medium">{valueHeader}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key} className="border-t border-line">
              <td className="py-1.5">{d.longLabel}</td>
              <td className="py-1.5 text-right">{d.value == null ? '–' : format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function BarChart({
  data,
  format,
  axisFormat,
  selectedKey,
  onSelect,
  height = 190,
  valueHeader,
  ariaLabel,
}: {
  data: ChartDatum[];
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  selectedKey?: string;
  onSelect?: (key: string) => void;
  height?: number;
  valueHeader: string;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const values = data.map((d) => d.value ?? 0);
  const max = Math.max(...values, 0);
  const step = niceStep(max || 1);
  const top = Math.max(step, Math.ceil((max || 1) / step) * step);
  const innerW = width - PAD_L - PAD_R;
  const innerH = height - PAD_T - PAD_B;
  const slot = innerW / data.length;
  const barW = Math.min(24, Math.max(6, slot - 6));
  const y = (v: number) => PAD_T + innerH - (v / top) * innerH;
  const ticks: number[] = [];
  for (let t = 0; t <= top + 1e-9; t += step) ticks.push(t);
  const active = hover ?? selectedKey ?? null;
  const activeIdx = data.findIndex((d) => d.key === active);

  return (
    <div ref={ref} className="w-full select-none">
      <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block overflow-visible">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD_L} x2={width - PAD_R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD_L - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={12} fill="var(--ink-3)" className="tnum">
              {(axisFormat ?? format)(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const v = d.value ?? 0;
          const cx0 = PAD_L + slot * i + slot / 2;
          const x = cx0 - barW / 2;
          const yTop = y(v);
          const h = PAD_T + innerH - yTop;
          const r = Math.min(4, h, barW / 2);
          const isActive = d.key === active;
          const fill = active == null || isActive ? 'var(--bar)' : 'var(--bar-muted)';
          const path =
            h > 0.5
              ? `M${x},${PAD_T + innerH} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + barW - r} Q${x + barW},${yTop} ${x + barW},${yTop + r} V${PAD_T + innerH} Z`
              : '';
          return (
            <g key={d.key}>
              {path ? <path d={path} fill={fill} /> : null}
              <text
                x={cx0}
                y={height - 7}
                textAnchor="middle"
                fontSize={12}
                fill={isActive ? 'var(--ink)' : 'var(--ink-3)'}
                fontWeight={isActive ? 700 : 400}
              >
                {d.label}
              </text>
              {/* Hit target bigger than the mark */}
              <rect
                x={PAD_L + slot * i}
                y={PAD_T - 10}
                width={slot}
                height={innerH + PAD_B + 10}
                fill="transparent"
                style={{ cursor: onSelect ? 'pointer' : 'default' }}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(d.key)}
                onPointerLeave={() => setHover(null)}
                onClick={() => (onSelect ? onSelect(d.key) : setHover(hover === d.key ? null : d.key))}
              >
                <title>{`${d.longLabel}: ${d.value == null ? '–' : format(d.value)}`}</title>
              </rect>
            </g>
          );
        })}
        {activeIdx >= 0 ? (
          <ValueTag x={PAD_L + slot * activeIdx + slot / 2} y={y(values[activeIdx]) - 8} width={width} text={format(values[activeIdx])} />
        ) : null}
      </svg>
      <ValuesTable data={data} format={format} valueHeader={valueHeader} />
    </div>
  );
}

function ValueTag({ x, y, text, width }: { x: number; y: number; text: string; width: number }) {
  const w = Math.max(36, text.length * 8.4 + 16);
  const left = Math.min(Math.max(x - w / 2, 2), width - w - 2);
  const top = Math.max(0, y - 24);
  return (
    <g pointerEvents="none">
      <rect x={left} y={top} width={w} height={24} rx={8} fill="var(--ink)" />
      <text x={left + w / 2} y={top + 12} dy="0.35em" textAnchor="middle" fontSize={14} fontWeight={700} fill="var(--bg)" className="tnum">
        {text}
      </text>
    </g>
  );
}

/** Line chart, used for pace. `invert` puts lower values (faster) higher. */
export function LineChart({
  data,
  format,
  selectedKey,
  onSelect,
  height = 190,
  invert = false,
  timeAxis = false,
  color = 'var(--pace)',
  valueHeader,
  ariaLabel,
  footnote,
}: {
  data: ChartDatum[];
  format: (v: number) => string;
  selectedKey?: string;
  onSelect?: (key: string) => void;
  height?: number;
  invert?: boolean;
  /** Values are seconds (pace / finish time): use clock-friendly tick steps. */
  timeAxis?: boolean;
  color?: string;
  valueHeader: string;
  ariaLabel: string;
  footnote?: ReactNode;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const vals = data.map((d) => d.value).filter((v): v is number => v != null && Number.isFinite(v));
  const innerW = width - PAD_L - PAD_R;
  const innerH = height - PAD_T - PAD_B;
  const slot = innerW / Math.max(1, data.length);
  let lo = vals.length ? Math.min(...vals) : 0;
  let hi = vals.length ? Math.max(...vals) : 1;
  if (hi - lo < 20) {
    const mid = (hi + lo) / 2;
    lo = mid - 15;
    hi = mid + 15;
  }
  const step = timeAxis ? timeStep(hi - lo) : niceStep(hi - lo, 3);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const y = (v: number) => {
    const t = (v - lo) / (hi - lo || 1);
    return invert ? PAD_T + t * innerH : PAD_T + innerH - t * innerH;
  };
  const xAt = (i: number) => PAD_L + slot * i + slot / 2;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(t);

  // Break the line where data is missing.
  const segments: string[] = [];
  let cur = '';
  data.forEach((d, i) => {
    if (d.value == null) {
      if (cur) segments.push(cur);
      cur = '';
      return;
    }
    cur += `${cur ? 'L' : 'M'}${xAt(i)},${y(d.value)} `;
  });
  if (cur) segments.push(cur);
  const active = hover ?? selectedKey ?? null;
  const activeIdx = data.findIndex((d) => d.key === active);

  return (
    <div ref={ref} className="w-full select-none">
      <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block overflow-visible">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD_L} x2={width - PAD_R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD_L - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={12} fill="var(--ink-3)" className="tnum">
              {format(t)}
            </text>
          </g>
        ))}
        {segments.map((p, i) => (
          <path key={i} d={p} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {data.map((d, i) =>
          d.value == null ? null : (
            <circle
              key={d.key}
              cx={xAt(i)}
              cy={y(d.value)}
              r={d.key === active ? 6 : 4}
              fill={color}
              stroke="var(--surface)"
              strokeWidth={2}
            />
          ),
        )}
        {data.map((d, i) => (
          <g key={`x-${d.key}`}>
            {data.length <= 14 || i % Math.ceil(data.length / 12) === 0 ? (
              <text
                x={xAt(i)}
                y={height - 7}
                textAnchor="middle"
                fontSize={12}
                fill={d.key === active ? 'var(--ink)' : 'var(--ink-3)'}
                fontWeight={d.key === active ? 700 : 400}
              >
                {d.label}
              </text>
            ) : null}
            <rect
              x={PAD_L + slot * i}
              y={PAD_T - 10}
              width={slot}
              height={innerH + PAD_B + 10}
              fill="transparent"
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(d.key)}
              onPointerLeave={() => setHover(null)}
              onClick={() => (onSelect ? onSelect(d.key) : setHover(hover === d.key ? null : d.key))}
            >
              <title>{`${d.longLabel}: ${d.value == null ? '–' : format(d.value)}`}</title>
            </rect>
          </g>
        ))}
        {activeIdx >= 0 && data[activeIdx].value != null ? (
          <ValueTag x={xAt(activeIdx)} y={y(data[activeIdx].value as number) - 10} width={width} text={format(data[activeIdx].value as number)} />
        ) : null}
      </svg>
      {footnote ? <p className="mt-1 text-[0.86rem] text-ink-3">{footnote}</p> : null}
      <ValuesTable data={data} format={format} valueHeader={valueHeader} />
    </div>
  );
}

/** Small horizontal progress bar (meter). */
export function Meter({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-amber-soft', className)} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="h-full rounded-full bg-amber" style={{ width: `${pct}%` }} />
    </div>
  );
}
