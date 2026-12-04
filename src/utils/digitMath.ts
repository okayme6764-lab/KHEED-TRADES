/**
 * Core mathematical and statistical routines for Deriv digit market analysis.
 */

export interface DigitStat {
  digit: number;
  count: number;
  percent: number;
}

export interface DigitSummary {
  stats: DigitStat[];
  highest: number | null;
  lowest: number | null;
  deviation: number;
  evenPercent: number;
}

export interface AnalysisVerdict {
  headline: string;
  tone: 'neutral' | 'bull' | 'bear';
  winRate: number;
  confidence: number;
  sample: number;
  reason: string;
}

export function extractLastDigit(quote: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.floor(Math.round(quote * factor)) % 10;
}

export function clampConfidence(score: number): number {
  return Math.min(96, Math.max(50, Math.round(score)));
}

export function computeDigitStats(digits: number[]): DigitSummary {
  const counts = Array.from({ length: 10 }, () => 0);
  for (const d of digits) {
    if (d >= 0 && d <= 9) {
      counts[d] += 1;
    }
  }

  const total = digits.length || 1;
  const stats: DigitStat[] = counts.map((count, digit) => ({
    digit,
    count,
    percent: (count / total) * 100,
  }));

  let highest: number | null = null;
  let lowest: number | null = null;

  if (digits.length > 0) {
    highest = stats.reduce((acc, curr) => (curr.count > acc.count ? curr : acc)).digit;
    lowest = stats.reduce((acc, curr) => (curr.count < acc.count ? curr : acc)).digit;
  }

  const deviation = stats.reduce((acc, curr) => acc + Math.abs(curr.percent - 10), 0);
  const evenCount = digits.filter((d) => d % 2 === 0).length;
  const evenPercent = (evenCount / total) * 100;

  return {
    stats,
    highest,
    lowest,
    deviation,
    evenPercent,
  };
}

export function evaluateMatchesDiffers(
  digits: number[],
  side: 'differ' | 'match',
  proMode: boolean,
  botActive: boolean
): AnalysisVerdict {
  const sample = digits.length;
  const { stats, highest, lowest, deviation } = computeDigitStats(digits);
  const proBonus = proMode ? 6 : 0;
  const botBonus = botActive ? 4 : 0;

  const targetDigit = side === 'differ' ? (lowest ?? 0) : (highest ?? 0);
  const stat = stats[targetDigit] || { count: 0, percent: 10 };
  const winRate = side === 'differ' ? 100 - stat.percent : stat.percent;
  const confidence = clampConfidence(52 + 1.4 * deviation + proBonus + botBonus);

  const reason =
    side === 'differ'
      ? `Digit ${targetDigit} is the least frequent in the sample, so a differs contract has the wider margin.`
      : `Digit ${targetDigit} leads the sample at ${stat.percent.toFixed(1)}% against a 10% baseline.`;

  return {
    headline: `${side === 'differ' ? 'Differ' : 'Match'} ${targetDigit}`,
    tone: 'neutral',
    winRate,
    confidence,
    sample,
    reason,
  };
}

export function evaluateEvenOdd(
  digits: number[],
  side: 'even' | 'odd',
  proMode: boolean,
  botActive: boolean
): AnalysisVerdict {
  const sample = digits.length;
  const { evenPercent } = computeDigitStats(digits);
  const proBonus = proMode ? 6 : 0;
  const botBonus = botActive ? 4 : 0;

  const evenFavoured = evenPercent >= 50;
  const chosenSide = side === 'even' ? true : side === 'odd' ? false : evenFavoured;
  const winRate = chosenSide ? evenPercent : 100 - evenPercent;
  const confidence = clampConfidence(50 + 2.2 * Math.abs(evenPercent - 50) + proBonus + botBonus);

  const reason = `Even digits took ${evenPercent.toFixed(1)}% of the last ${sample} ticks.`;

  return {
    headline: chosenSide ? 'Even' : 'Odd',
    tone: 'neutral',
    winRate,
    confidence,
    sample,
    reason,
  };
}

export function evaluateOverUnder(
  digits: number[],
  barrier: number,
  side: 'over' | 'under',
  proMode: boolean,
  botActive: boolean
): AnalysisVerdict {
  const sample = digits.length;
  const proBonus = proMode ? 6 : 0;
  const botBonus = botActive ? 4 : 0;

  const overCount = digits.filter((d) => d > barrier).length;
  const overPercent = sample ? (overCount / sample) * 100 : 50;
  const isOver = side === 'over' ? true : side === 'under' ? false : overPercent >= 50;
  const winRate = isOver ? overPercent : 100 - overPercent;
  const confidence = clampConfidence(50 + 2 * Math.abs(overPercent - 50) + proBonus + botBonus);

  const reason = `${overCount} of the last ${sample} ticks landed above barrier ${barrier}.`;

  return {
    headline: `${isOver ? 'Over' : 'Under'} ${barrier}`,
    tone: isOver ? 'bull' : 'bear',
    winRate,
    confidence,
    sample,
    reason,
  };
}
