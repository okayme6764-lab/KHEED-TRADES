import { useMarket } from '../context/MarketContext.tsx';
import { useTickStream } from '../utils/marketEngine.ts';
import { computeDigitStats } from '../utils/digitMath.ts';
import { BarsIcon } from '../components/icons.tsx';
import { SectionHero, Panel, Field, MarketSelect, StatGrid, Pill } from '../components/ui.tsx';
import { DigitFrequencyChart } from '../components/DigitFrequencyChart.tsx';

export function FrequencyGraphView() {
  const { market, setMarketCode } = useMarket();
  const stream = useTickStream(market);
  const { stats: overallStats, highest, lowest, deviation, evenPercent } = computeDigitStats(stream.digits);

  // Recent 50 ticks
  const recentDigits = stream.digits.slice(-50);
  const { stats: recentStats } = computeDigitStats(recentDigits);

  return (
    <div className="space-y-6 pb-6">
      <SectionHero
        icon={<BarsIcon width={24} height={24} />}
        title="Frequency graph"
        description="How often each digit appears across the running sample, measured against a flat 10% baseline."
        aside={
          <div className="w-full sm:w-[300px]">
            <Field label="Market" htmlFor="freq-market">
              <MarketSelect id="freq-market" value={market.code} onChange={setMarketCode} />
            </Field>
          </div>
        }
      />

      <StatGrid
        columns={4}
        items={[
          { label: 'Ticks collected', value: String(stream.digits.length) },
          {
            label: 'Deviation score',
            value: deviation.toFixed(2),
            tone: deviation > 20 ? 'warn' : undefined,
          },
          { label: 'Even share', value: `${evenPercent.toFixed(1)}%` },
          { label: 'Odd share', value: `${(100 - evenPercent).toFixed(1)}%` },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Left: Interactive Frequency Chart */}
        <Panel className="p-5 sm:p-6">
          <DigitFrequencyChart
            stats={overallStats}
            highest={highest}
            lowest={lowest}
            latest={stream.latest}
            sample={stream.digits.length}
          />
        </Panel>

        {/* Right: Overall vs Recent Comparison Table */}
        <section className="tac-panel overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
            <div>
              <h2 className="tac-h2">Overall vs recent</h2>
              <p className="tac-small mt-0.5">Drift is the recent share minus the overall share, in points.</p>
            </div>
            <Pill>Last 50 ticks</Pill>
          </div>

          <div className="tac-scroll-x border-t border-line">
            <table className="tac-table min-w-[340px]">
              <thead>
                <tr>
                  <th scope="col">Digit</th>
                  <th scope="col">Overall</th>
                  <th scope="col">Recent</th>
                  <th scope="col">Drift</th>
                </tr>
              </thead>
              <tbody>
                {overallStats.map((item) => {
                  const recent = recentStats[item.digit] || { percent: 0 };
                  const drift = recent.percent - item.percent;
                  const driftSign = drift > 0 ? '+' : '';
                  return (
                    <tr key={item.digit}>
                      <td className="font-bold text-ink">{item.digit}</td>
                      <td>{item.percent.toFixed(1)}%</td>
                      <td>{recent.percent.toFixed(1)}%</td>
                      <td
                        className={
                          Math.abs(drift) < 0.05
                            ? 'text-ink-3'
                            : drift > 0
                            ? 'font-semibold text-bull-ink'
                            : 'font-semibold text-bear-ink'
                        }
                      >
                        {driftSign}
                        {drift.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
