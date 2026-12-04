import { Market, TickStream } from '../utils/marketEngine.ts';
import { Pill, Dot } from './ui.tsx';
import { QuoteSparkline } from './QuoteSparkline.tsx';

interface LiveTickFeedProps {
  market: Market;
  stream: TickStream;
  bare?: boolean;
}

export function LiveTickFeed({ market, stream, bare = false }: LiveTickFeedProps) {
  const lastDigits = stream.digits.slice(-8);
  const history = stream.history;
  const previous = history.length > 1 ? history[history.length - 2] : null;
  const delta = previous === null ? 0 : stream.quote - previous;
  const totalChange = history.length > 1 ? stream.quote - history[0] : 0;
  const percentChange = history.length > 1 && history[0] ? (totalChange / history[0]) * 100 : 0;
  const isUp = delta >= 0;
  const isTotalUp = totalChange >= 0;

  const content = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="tac-h2">Live tick feed</h2>
          <p className="tac-small mt-0.5 truncate">{market.label}</p>
        </div>
        <div className="flex items-center gap-2">
          <Pill className="tac-num">{market.code}</Pill>
          <Pill tone="bull">
            <Dot />
            Streaming
          </Pill>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-1">
        <p className="tac-num text-[40px] leading-none font-bold tracking-[-0.02em] text-ink sm:text-[44px]">
          {stream.quote.toFixed(market.decimals ?? 2)}
        </p>
        <div className="pb-1">
          <p className={`tac-num flex items-center gap-1 text-[17px] font-bold ${previous === null ? 'text-ink-2' : isUp ? 'text-bull-ink' : 'text-bear-ink'}`}>
            {previous !== null ? (
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                aria-hidden="true"
                className={isUp ? '' : 'rotate-180'}
              >
                <path d="M6 1.5 11 9.5H1Z" fill="currentColor" />
              </svg>
            ) : null}
            {delta >= 0 ? '+' : ''}
            {delta.toFixed(market.decimals ?? 2)}
            <span className="sr-only">{isUp ? 'up' : 'down'} on the last tick</span>
          </p>
        </div>
        <p className={`tac-num ml-auto pb-1 text-[14px] font-semibold ${isTotalUp ? 'text-bull-ink' : 'text-bear-ink'}`}>
          {percentChange >= 0 ? '+' : ''}
          {percentChange.toFixed(3)}% over {Math.max(0, history.length - 1)} ticks
        </p>
      </div>

      <div className="mt-4">
        <QuoteSparkline values={history} up={isTotalUp} />
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="tac-small mb-2">Last digits, newest on the right</p>
          <div className="flex flex-wrap gap-1.5" aria-label="Recent tick digits">
            {lastDigits.length === 0 ? (
              <span className="tac-small">Collecting ticks…</span>
            ) : (
              lastDigits.map((digit, idx) => {
                const isLatest = idx === lastDigits.length - 1;
                return (
                  <span
                    key={idx}
                    className="tac-chip"
                    data-hot={isLatest ? 'true' : 'false'}
                  >
                    {digit}
                  </span>
                );
              })
            )}
          </div>
        </div>

        <div className="flex items-center gap-6 text-right">
          <div>
            <p className="tac-small">Ticks</p>
            <p className="tac-num text-[17px] font-bold text-ink">{stream.tickCount}</p>
          </div>
          <div>
            <p className="tac-small">Rate</p>
            <p className="tac-num text-[17px] font-bold text-ink">{stream.rate.toFixed(2)}/s</p>
          </div>
        </div>
      </div>
    </>
  );

  if (bare) {
    return <div>{content}</div>;
  }

  return <div className="tac-panel p-5 sm:p-6">{content}</div>;
}
