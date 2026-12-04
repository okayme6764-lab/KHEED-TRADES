import { useMarket } from '../context/MarketContext.tsx';
import { useAutoTrader } from '../context/AutoTraderContext.tsx';
import { useTickStream } from '../utils/marketEngine.ts';
import { computeDigitStats } from '../utils/digitMath.ts';
import {
  GridIcon,
  BarsIcon,
  PulseIcon,
  RadioIcon,
  TargetIcon,
  SplitIcon,
  TrendIcon,
  ScanIcon,
  ChevronRightIcon,
  RobotIcon,
  BoltIcon,
} from '../components/icons.tsx';
import { SectionHero, StatusCell, Dot, Panel, Pill } from '../components/ui.tsx';
import { LiveTickFeed } from '../components/LiveTickFeed.tsx';
import { DigitFrequencyChart } from '../components/DigitFrequencyChart.tsx';

interface DashboardViewProps {
  onNavigate: (viewKey: string) => void;
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const { market } = useMarket();
  const { isRunning, botState, stats, activeBalance, executionMode, derivAccount } = useAutoTrader();
  const stream = useTickStream(market);
  const { stats: digitStats, highest, lowest, deviation, evenPercent } = computeDigitStats(stream.digits);

  const isConnecting = stream.digits.length === 0;
  const isSkewed = deviation > 20;

  const modules = [
    {
      key: 'autotrader',
      label: 'Auto-Trader Bot',
      icon: <RobotIcon className="w-6 h-6" animated={isRunning} />,
      note: isRunning ? `Active (${botState}) • ${stats.totalTrades} trades` : 'Autonomous Deriv API bot',
    },
    {
      key: 'matches',
      label: 'Matches / Differs',
      icon: <TargetIcon width={22} height={22} />,
      note: highest === null ? 'Waiting for ticks' : `Digit ${highest} leads the sample`,
    },
    {
      key: 'evenodd',
      label: 'Even / Odd',
      icon: <SplitIcon width={22} height={22} />,
      note: isConnecting ? 'Waiting for ticks' : `Even digits at ${evenPercent.toFixed(0)}%`,
    },
    {
      key: 'overunder',
      label: 'Over / Under',
      icon: <TrendIcon width={22} height={22} />,
      note: lowest === null ? 'Waiting for ticks' : `Digit ${lowest} trails the sample`,
    },
    {
      key: 'scanner',
      label: 'Market scanner',
      icon: <ScanIcon width={22} height={22} />,
      note: 'Rank all ten markets',
    },
  ];

  return (
    <div className="space-y-6 pb-6">
      <SectionHero
        icon={<GridIcon width={24} height={24} />}
        title="Dashboard"
        description="Live market data and every analysis module in one place."
      />

      {/* System status row */}
      <section
        aria-label="System status"
        className="tac-panel grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <StatusCell
          icon={<BarsIcon width={20} height={20} />}
          label="System"
          value={
            <span className="flex items-center gap-2 text-bull-ink">
              <Dot />
              Online
            </span>
          }
        />
        <StatusCell
          icon={<PulseIcon width={20} height={20} />}
          label="Tick feed"
          value={
            isConnecting ? (
              <span className="flex items-center gap-2 text-warn-ink">
                <Dot tone="warn" />
                Connecting
              </span>
            ) : (
              <span className="flex items-center gap-2 text-bull-ink">
                <Dot />
                Connected
              </span>
            )
          }
        />
        <StatusCell
          icon={<RadioIcon width={20} height={20} />}
          label="Market"
          value={market.label}
        />
      </section>

      {/* Auto-Trader Quick Launch Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-brand/30 bg-gradient-to-r from-brand/10 via-brand/5 to-transparent p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-brand text-ink shadow-xs">
            <RobotIcon className="h-6 w-6" animated={isRunning} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[16px] font-bold text-ink">Autonomous Deriv Auto-Trader</h3>
              {isRunning ? (
                <Pill tone="bull" className="animate-pulse">
                  <Dot /> {botState}
                </Pill>
              ) : (
                <Pill tone="solid">Ready to Launch</Pill>
              )}
            </div>
            <p className="tac-sub mt-0.5">
              Execute digit trades on Deriv API automatically without manual intervention. Features Martingale compounding, stop-loss protection, and paper sandbox testing.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('autotrader')}
          className="flex-none rounded-xl bg-brand px-5 py-2.5 text-[13px] font-bold text-ink shadow-xs hover:bg-brand-deep transition flex items-center gap-2 justify-center"
        >
          <BoltIcon width={16} height={16} />
          <span>{isRunning ? 'Open Bot Dashboard' : 'Configure & Auto-Trade'}</span>
        </button>
      </div>

      {/* Primary widgets: Live Tick Feed & Digit Frequency */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <LiveTickFeed market={market} stream={stream} />
        <Panel className="p-5 sm:p-6">
          <DigitFrequencyChart
            stats={digitStats}
            highest={highest}
            lowest={lowest}
            latest={stream.latest}
            sample={stream.digits.length}
            compact={true}
          />
        </Panel>
      </div>

      {/* Analysis Modules Quick Launch */}
      <section aria-labelledby="modules-heading" className="space-y-3">
        <h2 id="modules-heading" className="tac-h2">
          Analysis modules
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {modules.map((mod) => (
            <button
              key={mod.key}
              type="button"
              onClick={() => onNavigate(mod.key)}
              className="group tac-panel flex items-center gap-4 p-4 text-left transition-colors hover:border-[#6ee7b7] hover:bg-[#fcfffd]"
            >
              <span className="tac-tile transition-transform group-hover:scale-105">{mod.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-ink">{mod.label}</p>
                <p className="tac-small mt-0.5 truncate">{mod.note}</p>
              </div>
              <ChevronRightIcon
                width={16}
                height={16}
                className="text-ink-3 transition-transform group-hover:translate-x-0.5"
              />
            </button>
          ))}
        </div>
      </section>

      {/* Distribution Deviation metric panel */}
      <Panel className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="max-w-[62ch]">
          <p className="tac-label">Distribution deviation</p>
          <p className="tac-num mt-1 text-[36px] font-bold leading-none tracking-[-0.02em] text-ink sm:text-[40px]">
            {deviation.toFixed(2)}
          </p>
          <p className="tac-small mt-2">
            Sum of each digit's distance from the 10% baseline. Above 20 means the sample is skewed enough to be worth a closer look.
          </p>
        </div>
        <div className="flex-none">
          <Pill tone={isSkewed ? 'warn' : 'bull'}>
            {isSkewed ? 'Skewed' : 'Balanced'}
          </Pill>
        </div>
      </Panel>
    </div>
  );
}
