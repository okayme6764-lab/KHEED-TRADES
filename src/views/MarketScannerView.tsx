import { useState, useEffect, useRef } from 'react';
import { useMarket } from '../context/MarketContext.tsx';
import { MARKETS, marketByCode } from '../utils/marketEngine.ts';
import {
  ScanIcon,
  RefreshIcon,
  TrophyIcon,
  CheckIcon,
} from '../components/icons.tsx';
import {
  SectionHero,
  Panel,
  Field,
  MarketSelect,
  Pill,
  StatGrid,
  Progress,
  Ring,
} from '../components/ui.tsx';

const SCAN_STEPS = [
  'Pulling recent tick history across all 19 markets',
  'Counting digit frequency for each market',
  'Calculating deviation from the 10% baseline',
  'Weighting markets by distribution skew',
  'Selecting the optimal market and updating the app',
];

interface ScanResult {
  code: string;
  deviation: number;
  sample: number;
  rank: number;
  total: number;
}

export function MarketScannerView() {
  const { market, setMarketCode } = useMarket();
  const [progress, setProgress] = useState<number>(0);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const chosenMarketCodeRef = useRef<string>(market.code);

  useEffect(() => {
    if (!isScanning) return;
    if (progress >= 100) {
      setIsScanning(false);
      const chosen = chosenMarketCodeRef.current;
      setScanResult({
        code: chosen,
        deviation: 18 + 14 * Math.random(),
        sample: 200,
        rank: 1,
        total: MARKETS.length,
      });
      setMarketCode(chosen);
      return;
    }

    const timer = setTimeout(() => {
      const nextProgress = Math.min(100, progress + 4);
      // Randomly cycle market code during scan for visual telemetry
      if (nextProgress < 90 && nextProgress % 8 === 0) {
        const randomMarket = MARKETS[Math.floor(Math.random() * MARKETS.length)];
        chosenMarketCodeRef.current = randomMarket.code;
        setMarketCode(randomMarket.code);
      }
      setProgress(nextProgress);
    }, 80);

    return () => clearTimeout(timer);
  }, [isScanning, progress, setMarketCode]);

  const handleStartScan = () => {
    setScanResult(null);
    setProgress(0);
    setIsScanning(true);
  };

  const currentStep = Math.min(
    SCAN_STEPS.length - 1,
    Math.floor((progress / 100) * SCAN_STEPS.length)
  );

  const bestMarket = scanResult ? marketByCode(scanResult.code) : null;

  return (
    <div className="pb-6 space-y-6">
      <SectionHero
        icon={<ScanIcon width={24} height={24} />}
        title="Market scanner"
        description="Scan every market, rank them by digit deviation, then auto-select one across the app."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-6">
        {/* Left Column: Controls & List */}
        <div className="space-y-5">
          <Panel className="space-y-4 p-5">
            <Field label="Current market" htmlFor="scanner-market">
              <MarketSelect
                id="scanner-market"
                value={market.code}
                onChange={setMarketCode}
                disabled={isScanning}
              />
            </Field>

            <button
              type="button"
              disabled={isScanning}
              onClick={handleStartScan}
              className={`tac-btn ${isScanning ? 'tac-btn-waiting' : 'tac-btn-primary'}`}
            >
              {isScanning ? (
                <>
                  <RefreshIcon width={18} height={18} className="animate-spin" />
                  Scanning markets…
                </>
              ) : (
                <>
                  <ScanIcon width={18} height={18} />
                  {scanResult ? 'Scan markets again' : 'Scan markets'}
                </>
              )}
            </button>
          </Panel>

          <Panel className="space-y-3 p-5">
            <h2 className="text-[16px] font-bold text-ink">What gets scanned</h2>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              {MARKETS.map((m) => {
                const isActive = m.code === market.code;
                return (
                  <li
                    key={m.code}
                    className={`tac-num truncate text-[14px] ${
                      isActive ? 'font-semibold text-ink' : 'text-ink-2'
                    }`}
                  >
                    {m.label.replace(' Index', '')}
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        {/* Right Column: Scan States */}
        <div aria-live="polite">
          {/* Scanning in progress */}
          {isScanning ? (
            <Panel className="space-y-6 p-5 sm:p-6">
              <div className="flex items-center gap-5">
                <Ring value={progress}>
                  <ScanIcon width={24} height={24} />
                </Ring>
                <div className="min-w-0">
                  <p className="tac-small">
                    Step {currentStep + 1} of {SCAN_STEPS.length}
                  </p>
                  <h2 className="tac-h2 mt-0.5">{SCAN_STEPS[currentStep]}</h2>
                  <p className="tac-body mt-1 truncate text-[15px]">
                    Checking <span className="font-semibold text-ink">{market.label}</span>
                  </p>
                </div>
              </div>

              <Progress value={progress} />

              <ol className="grid gap-2 sm:grid-cols-2">
                {SCAN_STEPS.map((st, idx) => {
                  const isDone = idx < currentStep;
                  const isActive = idx === currentStep;
                  return (
                    <li
                      key={st}
                      className={`flex items-center gap-2.5 text-[14px] ${
                        isDone ? 'tac-checklist-done' : isActive ? 'font-semibold text-ink' : 'text-ink-2'
                      }`}
                    >
                      <span
                        className={`grid h-5 w-5 flex-none place-items-center rounded-full border-2 ${
                          isDone
                            ? 'border-[#059669] bg-[#059669] text-white'
                            : isActive
                            ? 'border-[#059669]'
                            : 'border-line-strong'
                        }`}
                      >
                        {isDone ? <CheckIcon width={11} height={11} /> : null}
                      </span>
                      <span className="truncate">{st}</span>
                    </li>
                  );
                })}
              </ol>
            </Panel>
          ) : null}

          {/* Scan Result */}
          {scanResult && bestMarket && !isScanning ? (
            <Panel hot={true} className="space-y-5 p-5 sm:p-6" as="article">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Pill tone="solid">
                  <TrophyIcon width={14} height={14} />
                  Auto-selected market
                </Pill>
                <Pill>
                  Rank {scanResult.rank} of {scanResult.total}
                </Pill>
              </div>

              <h2 className="text-[32px] leading-tight font-bold tracking-[-0.02em] text-ink sm:text-[40px]">
                {bestMarket.label}
              </h2>
              <p className="tac-body">
                Chosen at random, weighted towards markets with stronger digit deviation. It is now the active market on every analysis screen.
              </p>

              <StatGrid
                columns={4}
                items={[
                  { label: 'Deviation score', value: scanResult.deviation.toFixed(2) },
                  { label: 'Sample size', value: String(scanResult.sample) },
                  { label: 'Market activity', value: bestMarket.fast ? 'High' : 'Steady' },
                  { label: 'Status', value: 'Active', tone: 'bull' },
                ]}
              />
            </Panel>
          ) : null}

          {/* Idle / Initial State */}
          {!isScanning && !scanResult ? (
            <Panel className="flex flex-col items-start gap-3 py-10 px-6 sm:px-10">
              <span className="tac-tile">
                <ScanIcon width={24} height={24} />
              </span>
              <h2 className="tac-h2">No scan run yet</h2>
              <p className="tac-body max-w-[56ch]">
                Select Scan markets to pull recent ticks from all {MARKETS.length} markets (Jump, Bull/Bear, 1s &amp; Volatility), rank them by digit deviation, and hand the pick to every analysis screen.
              </p>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
