import { PALETTE, fmt, nf, type Cur } from '../lib/daftarEngine';

interface DonutItem {
  label: string;
  value: number;
  color?: string;
}

interface DonutChartProps {
  title?: string;
  items: DonutItem[];
  unit?: Cur | string;
  centerTop?: string;
  centerValue?: string;
  size?: number;
  layout?: 'side' | 'stack';
}

export function DonutChart({
  title,
  items,
  unit = 'UZS',
  centerTop,
  centerValue,
  size = 136,
  layout = 'side',
}: DonutChartProps) {
  const positive = items.filter((x) => x.value > 0);
  const sorted = [...positive].sort((a, b) => b.value - a.value);
  const sliced =
    sorted.length > 6
      ? [
          ...sorted.slice(0, 5),
          {
            label: 'Boshqalar',
            value: sorted.slice(5).reduce((s, x) => s + x.value, 0),
            color: '#8a84a8',
          },
        ]
      : sorted;

  const total = sliced.reduce((s, x) => s + x.value, 0);
  let at = 0;

  return (
    <div className="card2">
      {title && <b className="block mb-2 text-[13.5px]">{title}</b>}
      {total <= 0 ? (
        <small>Hozircha ma’lumot yo‘q</small>
      ) : (
        <div className={layout === 'stack' ? 'flex flex-col items-center gap-3' : 'pie'}>
          <svg
            viewBox="0 0 42 42"
            width={size}
            height={size}
            className="shrink-0"
            role="img"
            aria-label={title || 'Ulush diagrammasi'}
          >
            <circle
              r="15.915"
              cx="21"
              cy="21"
              fill="none"
              stroke="var(--line)"
              strokeWidth="6.5"
            />
            {sliced.map((item, i) => {
              const p = (item.value / total) * 100;
              const stroke = item.color || PALETTE[i % PALETTE.length];
              const offset = 25 - at;
              at += p;
              return (
                <circle
                  key={`${item.label}-${i}`}
                  r="15.915"
                  cx="21"
                  cy="21"
                  fill="none"
                  stroke={stroke}
                  strokeWidth="6.5"
                  strokeDasharray={`${p} ${100 - p}`}
                  strokeDashoffset={offset}
                />
              );
            })}
            <text
              x="21"
              y={centerValue ? '19.5' : '19.5'}
              textAnchor="middle"
              fontSize="2.8"
              fill="var(--mute)"
            >
              {centerTop || 'Jami'}
            </text>
            <text
              x="21"
              y="25"
              textAnchor="middle"
              fontSize={centerValue ? '5.2' : '3.6'}
              fontWeight="700"
              fill="var(--ink)"
            >
              {centerValue ?? (total >= 1_000_000 ? `${(total / 1_000_000).toFixed(1)}M` : nf(Math.round(total)))}
            </text>
          </svg>
          <div className={layout === 'stack' ? 'w-full space-y-1.5' : 'min-w-0 flex-1 space-y-1'}>
            {sliced.map((item, i) => {
              const stroke = item.color || PALETTE[i % PALETTE.length];
              const pct = Math.round((item.value / total) * 100);
              return (
                <div
                  key={`${item.label}-l-${i}`}
                  className="flex items-center justify-between gap-2 text-[12px]"
                >
                  <span className="flex items-center min-w-0 truncate">
                    <em className="dot shrink-0" style={{ background: stroke }} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="text-[var(--mute)] tabular-nums shrink-0">
                    {pct}%{layout === 'stack' ? ` · ${fmt(item.value, unit)}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface BarListProps {
  title: string;
  items: Array<{ label: string; value: number; display?: string; color?: string }>;
  unit?: Cur | string;
  onItemClick?: (label: string) => void;
}

export function BarListCard({ title, items, unit = 'UZS', onItemClick }: BarListProps) {
  const max = Math.max(1, ...items.map((x) => Math.abs(x.value)));
  return (
    <div className="card2">
      <b className="block mb-2 text-[13.5px]">{title}</b>
      {items.length === 0 ? (
        <small>Hozircha ma’lumot yo‘q</small>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, i) => {
            const pct = Math.max(2, (Math.abs(item.value) / max) * 100);
            const barColor = item.color || (item.value < 0 ? '#e0354b' : '#6a35e8');
            return (
              <button
                key={`${item.label}-${i}`}
                type="button"
                onClick={onItemClick ? () => onItemClick(item.label) : undefined}
                className={`block w-full text-left border-0 bg-transparent p-0 ${onItemClick ? 'cursor-pointer' : 'cursor-default'}`}
                style={{ padding: 0, border: 'none', background: 'transparent' }}
              >
                <div className="flex items-center justify-between gap-2 text-[12px] mb-1">
                  <span className="truncate">{item.label}</span>
                  <span className="font-semibold tabular-nums shrink-0">
                    {item.display ?? fmt(item.value, unit)}
                  </span>
                </div>
                <div className="h-[9px] rounded-full bg-[var(--line)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: barColor }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
