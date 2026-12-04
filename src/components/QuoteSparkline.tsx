import { useMemo } from 'react';

interface QuoteSparklineProps {
  values: number[];
  up: boolean;
}

export function QuoteSparkline({ values, up }: QuoteSparklineProps) {
  const lineData = useMemo(() => {
    if (values.length < 2) return null;
    const min = Math.min(...values);
    const range = Math.max(...values) - min || 1;
    const points = values.map((val, idx) => [
      (idx / (values.length - 1)) * 300,
      66 - ((val - min) / range) * 60,
    ]);

    const linePath = points
      .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L300,72 L0,72 Z`;

    return {
      line: linePath,
      area: areaPath,
      last: points[points.length - 1],
    };
  }, [values]);

  const strokeColor = up ? '#059669' : '#DC2626';

  return (
    <div className="relative h-[72px] w-full">
      <svg
        viewBox="0 0 300 72"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        role="img"
        aria-label={`Quote trend over the last ${values.length} ticks, ${up ? 'rising' : 'falling'}`}
      >
        <line x1="0" y1="71.5" x2="300" y2="71.5" stroke="#E2E8F0" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {lineData ? (
          <>
            <path d={lineData.area} fill={up ? 'rgba(5, 150, 105, 0.08)' : 'rgba(220, 38, 38, 0.07)'} />
            <path
              d={lineData.line}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </>
        ) : null}
      </svg>
      {lineData ? (
        <span
          aria-hidden="true"
          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
          style={{
            left: `${(lineData.last[0] / 300) * 100}%`,
            top: `${(lineData.last[1] / 72) * 100}%`,
            background: strokeColor,
          }}
        />
      ) : null}
    </div>
  );
}
