import { useState } from 'react';

// Single-series bar chart: one hue, rounded data-ends on the baseline, 2px gaps,
// recessive axis, a tooltip on hover/focus. data: [{ label, value, tip? }]
export default function MiniBarChart({ data, format = (v) => v, color = '#2563eb', height = 176, emptyText = 'No data yet.' }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(0, ...data.map(d => Number(d.value) || 0));
  if (!data.length || max === 0) {
    return <div className="flex items-center justify-center text-xs font-semibold text-slate-400" style={{ height }}>{emptyText}</div>;
  }
  const h = hover !== null ? data[hover] : null;
  const step = Math.max(1, Math.ceil(data.length / 6)); // at most ~6 axis labels
  return (
    <div className="relative" style={{ height: height + 22 }} onMouseLeave={() => setHover(null)}>
      <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-200" />
      <span className="absolute right-0 -top-4 text-[9px] font-bold text-slate-400">{format(max)}</span>
      <div className="absolute inset-x-0 top-0 flex items-end gap-[2px] border-b border-slate-300" style={{ height }}>
        {data.map((d, i) => {
          const v = Number(d.value) || 0;
          return (
            <button key={d.label} type="button" tabIndex={0} aria-label={`${d.label}: ${format(v)}`}
              onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              className="relative flex-1 h-full flex items-end cursor-default focus:outline-none">
              <span className="w-full rounded-t-[4px] transition-opacity"
                style={{ height: v > 0 ? `${Math.max(2, (v / max) * 100)}%` : 0, background: color, opacity: hover === null || hover === i ? 1 : 0.45 }} />
            </button>
          );
        })}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-3">
        {data.map((d, i) => ((i % step === 0 && data.length - 1 - i >= step / 2) || i === data.length - 1) && (
          <span key={d.label} className="absolute -translate-x-1/2 text-[9px] font-bold text-slate-400 whitespace-nowrap"
            style={{ left: `${((i + 0.5) / data.length) * 100}%` }}>{d.short || d.label}</span>
        ))}
      </div>
      {h && (
        <div className="absolute z-10 pointer-events-none -translate-x-1/2 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold shadow-lg whitespace-nowrap"
          style={{ left: `${((hover + 0.5) / data.length) * 100}%`, top: 4 }}>
          <div className="text-slate-300 text-[10px]">{h.label}</div>
          <div className="font-black">{format(Number(h.value) || 0)}</div>
          {h.tip && <div className="text-slate-300 text-[10px]">{h.tip}</div>}
        </div>
      )}
    </div>
  );
}
