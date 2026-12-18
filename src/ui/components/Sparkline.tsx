import type { PriceSnapshot } from '../../core/index.ts';

interface SparklineProps {
  readonly history: readonly PriceSnapshot[];
  readonly width?: number;
  readonly height?: number;
}

export function Sparkline({ history, width = 76, height = 24 }: SparklineProps) {
  if (history.length < 2) {
    return (
      <svg width={width} height={height} className="overflow-visible opacity-45">
        <line
          x1={2}
          y1={height / 2}
          x2={width - 2}
          y2={height / 2}
          stroke="#6b5638"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      </svg>
    );
  }

  const prices = history.map((h) => h.buyPrice);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = Math.max(1, max - min);
  const pad = 3;
  const stepX = (width - pad * 2) / (prices.length - 1);

  const pts = prices
    .map((p, idx) => {
      const x = pad + idx * stepX;
      const y = height - pad - ((p - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const first = prices[0] ?? 0;
  const last = prices[prices.length - 1] ?? 0;
  const stroke = last > first ? '#9b2c2c' : last < first ? '#246b42' : '#6b5638';
  const lastY = height - pad - ((last - min) / span) * (height - pad * 2);

  return (
    <svg width={width} height={height} className="overflow-visible">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts}
      />
      <circle cx={width - pad} cy={lastY} r="2.2" fill={stroke} />
    </svg>
  );
}
