import { DigitStat } from '../utils/digitMath.ts';

interface DigitFrequencyChartProps {
  stats: DigitStat[];
  highest: number | null;
  lowest: number | null;
  latest: number | null;
  sample: number;
  compact?: boolean;
}

const COLOR_MOST = '#059669';
const COLOR_LEAST = '#DC2626';
const COLOR_OTHER = '#94A3B8';

function LegendItem({ color, text }: { color: string; text: string }) {
  return (
    <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {text}
    </span>
  );
}

export function DigitFrequencyChart({
  stats,
  highest,
  lowest,
  latest,
  sample,
  compact = false,
}: DigitFrequencyChartProps) {
  const maxPercent = Math.max(...stats.map((s) => s.percent), 14);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="tac-h2">Digit frequency</h2>
          <p className="tac-small tac-num mt-0.5">{sample} ticks in sample</p>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          <LegendItem color={COLOR_MOST} text="Most frequent" />
          <LegendItem color={COLOR_LEAST} text="Least frequent" />
          <LegendItem color={COLOR_OTHER} text="Other digits" />
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
            <span className="w-4 border-t-2 border-dashed border-[#0F172A]/60" />
            10% baseline
          </span>
        </div>
      </div>

      <figure aria-label="Digit frequency distribution graph">
        <div className={`relative ${compact ? 'h-[150px]' : 'h-[200px]'}`}>
          {/* 10% Baseline */}
          <div
            className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-[#0F172A]/45"
            style={{ bottom: `${(10 / maxPercent) * 82}%` }}
          />

          {/* Vertical Bars */}
          <div className="absolute inset-0 flex items-end gap-1 border-b border-line-strong sm:gap-2.5">
            {stats.map((item) => {
              const barHeight = sample === 0 ? 2 : Math.max(2, (item.percent / maxPercent) * 82);
              const isHighest = item.digit === highest && sample > 0;
              const isLowest = item.digit === lowest && sample > 0;
              const barColor = isHighest ? COLOR_MOST : isLowest ? COLOR_LEAST : COLOR_OTHER;
              const isKeyDigit = isHighest || isLowest;

              return (
                <div key={item.digit} className="relative flex h-full flex-1 items-end justify-center">
                  <span
                    className={`tac-num absolute text-[10.5px] font-semibold tracking-[-0.02em] sm:text-[12.5px] sm:tracking-normal ${
                      isKeyDigit ? 'text-ink' : 'text-ink-2'
                    }`}
                    style={{ bottom: `calc(${barHeight}% + 4px)` }}
                  >
                    {sample === 0 ? '' : item.percent.toFixed(1)}
                  </span>
                  <div
                    className="w-full max-w-[44px] rounded-t-[5px] transition-[height] duration-500"
                    style={{
                      height: `${barHeight}%`,
                      background: barColor,
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* X-Axis digit labels with filled circle for latest tick */}
        <div className="mt-2 flex gap-1 sm:gap-2.5">
          {stats.map((item) => {
            const isLatestTick = item.digit === latest;
            return (
              <div key={item.digit} className="flex flex-1 justify-center">
                <span
                  className={`grid h-7 w-7 place-items-center text-[14px] font-bold ${
                    isLatestTick ? 'rounded-full bg-[#0f172a] text-white shadow-sm' : 'text-ink'
                  }`}
                >
                  {item.digit}
                </span>
              </div>
            );
          })}
        </div>

        <figcaption className="tac-small mt-3">
          Bars show each digit's share of the sample in percent. The filled circle marks the last tick.
        </figcaption>
      </figure>
    </div>
  );
}
