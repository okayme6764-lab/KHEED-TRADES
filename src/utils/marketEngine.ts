import { useState, useEffect, useRef } from 'react';
import { extractLastDigit } from './digitMath.ts';

export interface Market {
  code: string;
  label: string;
  seed: number;
  fast: boolean;
  decimals: number;
  category: 'volatility' | 'volatility_1s' | 'jump' | 'daily_reset';
}

export const MARKETS: Market[] = [
  { code: 'R_10', label: 'Volatility 10 Index', seed: 4951.303, fast: false, decimals: 3, category: 'volatility' },
  { code: '1HZ10V', label: 'Volatility 10 (1s) Index', seed: 9683.04, fast: true, decimals: 2, category: 'volatility_1s' },
  { code: '1HZ15V', label: 'Volatility 15 (1s) Index', seed: 14248.797, fast: true, decimals: 3, category: 'volatility_1s' },
  { code: 'R_25', label: 'Volatility 25 Index', seed: 3107.426, fast: false, decimals: 3, category: 'volatility' },
  { code: '1HZ25V', label: 'Volatility 25 (1s) Index', seed: 1844.62, fast: true, decimals: 2, category: 'volatility_1s' },
  { code: '1HZ30V', label: 'Volatility 30 (1s) Index', seed: 7115.959, fast: true, decimals: 3, category: 'volatility_1s' },
  { code: 'R_50', label: 'Volatility 50 Index', seed: 74.9752, fast: false, decimals: 4, category: 'volatility' },
  { code: '1HZ50V', label: 'Volatility 50 (1s) Index', seed: 335.09, fast: true, decimals: 2, category: 'volatility_1s' },
  { code: 'R_75', label: 'Volatility 75 Index', seed: 41435.8697, fast: false, decimals: 4, category: 'volatility' },
  { code: '1HZ75V', label: 'Volatility 75 (1s) Index', seed: 5127.83, fast: true, decimals: 2, category: 'volatility_1s' },
  { code: '1HZ90V', label: 'Volatility 90 (1s) Index', seed: 24780.293, fast: true, decimals: 3, category: 'volatility_1s' },
  { code: 'R_100', label: 'Volatility 100 Index', seed: 1583.26, fast: false, decimals: 2, category: 'volatility' },
  { code: '1HZ100V', label: 'Volatility 100 (1s) Index', seed: 724.71, fast: true, decimals: 2, category: 'volatility_1s' },
  { code: 'JD10', label: 'Jump 10 Index', seed: 90663.18, fast: true, decimals: 2, category: 'jump' },
  { code: 'JD25', label: 'Jump 25 Index', seed: 116520.92, fast: true, decimals: 2, category: 'jump' },
  { code: 'JD50', label: 'Jump 50 Index', seed: 74819.41, fast: true, decimals: 2, category: 'jump' },
  { code: 'JD75', label: 'Jump 75 Index', seed: 3234.57, fast: true, decimals: 2, category: 'jump' },
  { code: 'RDBULL', label: 'Bull Market Index', seed: 1025.0011, fast: true, decimals: 4, category: 'daily_reset' },
  { code: 'RDBEAR', label: 'Bear Market Index', seed: 910.3424, fast: true, decimals: 4, category: 'daily_reset' },
];

// Fast-ticking synthetic markets prioritized when scanning for Matches setups
export const MATCHES_PRIORITY_MARKETS: string[] = [
  'JD25',
  '1HZ100V',
  '1HZ50V',
  'RDBULL',
  '1HZ15V',
  'JD10',
  '1HZ75V',
  'RDBEAR',
  '1HZ30V',
  'JD50',
  '1HZ25V',
  '1HZ90V',
  'JD75',
  '1HZ10V',
  'R_50',
  'R_75',
  'R_100',
  'R_25',
  'R_10',
];

export const DEFAULT_MARKET: Market = MARKETS.find((m) => m.code === '1HZ100V') ?? MARKETS[0];

export const DURATIONS = ['1 tick', '2 ticks', '3 ticks', '4 ticks', '5 ticks'];

export function durationSeconds(duration: string, fast: boolean): string {
  const ticks = parseInt(duration, 10) || 1;
  return `~${(ticks * (fast ? 1 : 2)).toFixed(0)}s`;
}

export function marketByCode(code: string): Market {
  return MARKETS.find((m) => m.code === code) ?? DEFAULT_MARKET;
}

export interface TickStream {
  quote: number;
  history: number[];
  digits: number[];
  latest: number | null;
  tickCount: number;
  rate: number;
}

function generateInitialTicks(market: Market) {
  let cur = market.seed;
  const formattedInit = Number(cur.toFixed(market.decimals));
  const history: number[] = [formattedInit];
  const digits: number[] = [extractLastDigit(formattedInit, market.decimals)];
  const volatilityStep = 8e-5 * market.seed;

  for (let i = 0; i < 14; i++) {
    cur = Math.max(0.01, cur + (Math.random() - 0.5) * volatilityStep * 12);
    const formatted = Number(cur.toFixed(market.decimals));
    history.push(formatted);
    digits.push(extractLastDigit(formatted, market.decimals));
  }

  return {
    initialQuote: history[history.length - 1],
    initialHistory: history,
    initialDigits: digits,
  };
}

export function useTickStream(market: Market, enabled: boolean = true): TickStream {
  const initial = useRef(generateInitialTicks(market));
  const [quote, setQuote] = useState<number>(initial.current.initialQuote);
  const [history, setHistory] = useState<number[]>(initial.current.initialHistory);
  const [digits, setDigits] = useState<number[]>(initial.current.initialDigits);
  const [tickCount, setTickCount] = useState<number>(initial.current.initialDigits.length);
  const currentQuoteRef = useRef<number>(initial.current.initialQuote);

  useEffect(() => {
    if (!enabled) return;
    const seedData = generateInitialTicks(market);
    currentQuoteRef.current = seedData.initialQuote;
    setQuote(seedData.initialQuote);
    setHistory(seedData.initialHistory);
    setDigits(seedData.initialDigits);
    setTickCount(seedData.initialDigits.length);

    const intervalMs = market.fast ? 1000 : 1600;
    const volatilityStep = 8e-5 * market.seed;

    const timer = setInterval(() => {
      // Geometric random step matching Deriv index volatility
      const nextRaw = Math.max(0.01, currentQuoteRef.current + (Math.random() - 0.5) * volatilityStep * 12);
      currentQuoteRef.current = nextRaw;
      const formattedQuote = Number(nextRaw.toFixed(market.decimals));
      const lastDigit = extractLastDigit(formattedQuote, market.decimals);

      setQuote(formattedQuote);
      setHistory((prev) => {
        const next = [...prev, formattedQuote];
        return next.length > 60 ? next.slice(next.length - 60) : next;
      });
      setTickCount((prev) => prev + 1);
      setDigits((prev) => {
        const next = [...prev, lastDigit];
        return next.length > 250 ? next.slice(next.length - 250) : next;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [market.code, market.seed, market.fast, market.decimals, enabled]);

  return {
    quote,
    history,
    digits,
    latest: digits.length ? digits[digits.length - 1] : null,
    tickCount: Math.min(tickCount, 250),
    rate: market.fast ? 1.03 : 0.62,
  };
}
