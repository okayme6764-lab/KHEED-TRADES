/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { extractLastDigit, computeDigitStats } from './digitMath.ts';

export type DerivContractType =
  | 'DIGITDIFF'
  | 'DIGITMATCH'
  | 'DIGITEVEN'
  | 'DIGITODD'
  | 'DIGITOVER'
  | 'DIGITUNDER';

export type AutoStrategy =
  | 'all_auto'
  | 'matches_only'
  | 'matches_triple'
  | 'matches_differs'
  | 'even_odd'
  | 'over_under'
  | 'scanner';

export type MoneyManagementType = 'fixed' | 'martingale' | 'dalembert';

export interface AutoTraderConfig {
  strategy: AutoStrategy;
  autoRotateMarkets: boolean;
  marketCode: string;
  side: 'differ' | 'match' | 'even' | 'odd' | 'over' | 'under' | 'auto';
  barrier: number; // 0-9
  duration: number; // ticks (1-5)
  baseStake: number; // e.g. 0.35, 1.0, 5.0
  moneyManagement: MoneyManagementType;
  martingaleMultiplier: number; // e.g. 2.0 or 10.5
  maxStake: number;
  minConfidence: number; // e.g. 60 - 95%
  takeProfit: number; // target USD gain e.g. 10.0
  stopLoss: number; // max USD loss e.g. 20.0
  maxConsecutiveLosses: number; // e.g. 3
  cooldownTicks: number; // ticks to wait after a trade before evaluating next
  maxTrades: number; // 0 for unlimited
}

export interface BotStats {
  totalTrades: number;
  wonTrades: number;
  lostTrades: number;
  winRate: number;
  netProfit: number;
  currentStreak: number; // positive for win streak, negative for loss streak
  maxWinStreak: number;
  maxLossStreak: number;
  consecutiveLosses: number;
  peakBalance: number;
  maxDrawdown: number;
}

export interface TradeSignal {
  contractType: DerivContractType;
  side: string;
  barrier: number;
  confidence: number;
  reason: string;
  recommendedStake: number;
}

export interface ExecutedTrade {
  id: string;
  timestamp: number;
  marketCode: string;
  contractType: DerivContractType;
  side: string;
  barrier: number;
  duration: number;
  stake: number;
  payout: number;
  profit: number;
  won: boolean;
  entryQuote: number;
  exitQuote: number;
  exitDigit: number;
  balanceAfter: number;
  derivContractId?: string | number;
  isSimulated: boolean;
  batchId?: string;
  batchSize?: number;
}

/**
 * Calculates multiplier for simulated outcomes matching Deriv market standards
 */
export function getStandardPayoutMultiplier(contractType: DerivContractType, barrier: number = 0): number {
  switch (contractType) {
    case 'DIGITDIFF':
      // Deriv standard diff payout ~9.8% - 10.2% profit (1.098x return)
      return 1.098;
    case 'DIGITMATCH':
      // Deriv standard match payout ~800% profit (9.0x return)
      return 9.0;
    case 'DIGITEVEN':
    case 'DIGITODD':
      // Deriv standard even/odd payout ~95.5% - 96% profit (1.956x return)
      return 1.956;
    case 'DIGITOVER': {
      // Numbers > barrier. E.g. barrier 5 -> 6,7,8,9 (4 digits = 40% chance) -> ~2.35x return
      const count = 9 - barrier;
      if (count <= 0) return 1.0;
      return Number(((10 / count) * 0.94).toFixed(3));
    }
    case 'DIGITUNDER': {
      // Numbers < barrier. E.g. barrier 5 -> 0,1,2,3,4 (5 digits = 50% chance) -> ~1.88x return
      const count = barrier;
      if (count <= 0) return 1.0;
      return Number(((10 / count) * 0.94).toFixed(3));
    }
  }
}

function buildDifferSignal(digits: number[], baseStake: number): TradeSignal {
  const summary = computeDigitStats(digits);
  const coldestDigit = summary.lowest ?? 0;
  const statObj = summary.stats[coldestDigit] || { count: 0, percent: 0 };
  const digitCount = statObj.count;
  const digitPct = statObj.percent;
  const winProbability = Math.max(70, Math.min(98, Math.round(100 - digitPct + (10 - digitPct) * 0.8)));

  return {
    contractType: 'DIGITDIFF',
    side: 'differ',
    barrier: coldestDigit,
    confidence: winProbability,
    reason: `Digit ${coldestDigit} appeared only ${digitCount} times (${digitPct.toFixed(1)}%). Differing has a wide safety margin.`,
    recommendedStake: baseStake,
  };
}

export type MatchPatternType =
  | 'Dual-Window Surge'
  | 'Tight Repeat Cluster'
  | 'Interval Timing Hit'
  | 'Hot Digit Dominance';

export interface MatchAnalysisResult {
  signal: TradeSignal;
  analysisMet: boolean;
  digitCount: number;
  digitPercent: number;
  microPercent: number;
  macroPercent: number;
  recentHits: number;
  currentGap: number;
  avgInterval: number;
  repeatPairs: number;
  deviation: number;
  leadMargin: number;
  pattern: MatchPatternType;
}

export interface MatchBasketAnalysisResult {
  signals: TradeSignal[];
  candidates: MatchAnalysisResult[];
  analysisMet: boolean;
  basketConfidence: number;
  combinedMacroPercent: number;
  combinedMicroPercent: number;
  deviation: number;
  reason: string;
}

function rankAllMatchDigits(
  digits: number[],
  baseStake: number
): Array<MatchAnalysisResult & { score: number }> {
  const summary = computeDigitStats(digits);
  const n = digits.length;
  const microWindow = digits.slice(-Math.min(20, n));
  const recent10 = digits.slice(-Math.min(10, n));
  const recent6 = digits.slice(-Math.min(6, n));
  const recent12 = digits.slice(-Math.min(12, n));

  const ranked: Array<MatchAnalysisResult & { score: number }> = [];

  for (let d = 0; d <= 9; d++) {
    const statObj = summary.stats[d] || { count: 0, percent: 0 };
    const digitCount = statObj.count;
    const macroPct = statObj.percent;

    const runnerUpPct = summary.stats.reduce(
      (max, item) => (item.digit !== d && item.percent > max ? item.percent : max),
      0
    );
    const leadMargin = Number((macroPct - runnerUpPct).toFixed(1));

    const microHits = microWindow.filter((x) => x === d).length;
    const microPct = microWindow.length ? (microHits / microWindow.length) * 100 : 0;
    const recent10Hits = recent10.filter((x) => x === d).length;
    const recent6Hits = recent6.filter((x) => x === d).length;

    let repeatPairs = 0;
    for (let i = 1; i < recent12.length; i++) {
      if (recent12[i] === d && recent12[i - 1] === d) {
        repeatPairs += 1;
      }
    }

    const positions: number[] = [];
    for (let i = 0; i < n; i++) {
      if (digits[i] === d) positions.push(i);
    }
    const lastIdx = positions.length ? positions[positions.length - 1] : -1;
    const currentGap = lastIdx >= 0 ? n - 1 - lastIdx : n;

    const intervals: number[] = [];
    for (let i = 1; i < positions.length; i++) {
      intervals.push(positions[i] - positions[i - 1]);
    }
    const avgInterval = intervals.length
      ? Number((intervals.reduce((a, b) => a + b, 0) / intervals.length).toFixed(1))
      : n;

    const intervalAligned =
      intervals.length >= 2 &&
      currentGap >= Math.max(1, Math.floor(avgInterval) - 1) &&
      currentGap <= Math.ceil(avgInterval) + 2 &&
      macroPct >= 12;

    const hasHotSpike = macroPct >= 14 && (summary.deviation >= 18 || leadMargin >= 4);
    const hasDualWindowSurge = microHits >= 3 && microPct >= 20 && microPct > macroPct;
    const hasRepeatCluster =
      (recent6Hits >= 2 || repeatPairs >= 1) &&
      currentGap <= 4 &&
      (macroPct >= 12 || microPct >= 15);
    const hasIntervalHit = intervalAligned && macroPct >= 13 && summary.deviation >= 15;

    const analysisMet =
      n >= 12 &&
      digitCount >= 3 &&
      recent10Hits >= 1 &&
      (hasHotSpike || hasDualWindowSurge || hasRepeatCluster || hasIntervalHit);

    const pattern: MatchPatternType = hasDualWindowSurge
      ? 'Dual-Window Surge'
      : hasRepeatCluster
      ? 'Tight Repeat Cluster'
      : hasIntervalHit
      ? 'Interval Timing Hit'
      : 'Hot Digit Dominance';

    const effectivePct = Math.max(macroPct, microPct * 0.85);
    const edgeOverBaseline = Math.max(0, effectivePct - 10);
    const recentBonus =
      recent10Hits >= 3 ? 8 : recent10Hits === 2 ? 6 : recent10Hits === 1 ? 2 : -8;
    const clusterBonus = (recent6Hits >= 2 ? 4 : 0) + (repeatPairs >= 1 ? 3 : 0);
    const intervalBonus = intervalAligned ? 4 : 0;
    const skewBonus = Math.min(8, Math.max(0, (summary.deviation - 15) * 0.4));

    const confidence = Math.max(
      35,
      Math.min(
        96,
        Math.round(
          50 + edgeOverBaseline * 2.2 + recentBonus + clusterBonus + intervalBonus + skewBonus
        )
      )
    );

    const reason =
      pattern === 'Dual-Window Surge'
        ? `Digit ${d} surged to ${microPct.toFixed(0)}% in last ${microWindow.length}t (${macroPct.toFixed(1)}% macro, gap ${currentGap}t) — ${pattern}.`
        : pattern === 'Tight Repeat Cluster'
        ? `Digit ${d} clustering (${recent6Hits}x in last 6t, gap ${currentGap}t, avg ${avgInterval}t) — ${pattern}.`
        : pattern === 'Interval Timing Hit'
        ? `Digit ${d} aligned at ${currentGap}t gap vs ${avgInterval}t avg interval (${macroPct.toFixed(1)}%) — ${pattern}.`
        : `Digit ${d} leads at ${macroPct.toFixed(1)}% (${digitCount} hits, ${recent10Hits} recent, dev ${summary.deviation.toFixed(1)}) — Match 9.0x edge.`;

    const score = (analysisMet ? 10000 : 0) + confidence * 10 + microHits * 2 + macroPct;

    ranked.push({
      signal: {
        contractType: 'DIGITMATCH',
        side: 'match',
        barrier: d,
        confidence,
        reason,
        recommendedStake: baseStake,
      },
      analysisMet,
      digitCount,
      digitPercent: Number(macroPct.toFixed(1)),
      microPercent: Number(microPct.toFixed(1)),
      macroPercent: Number(macroPct.toFixed(1)),
      recentHits: recent10Hits,
      currentGap,
      avgInterval,
      repeatPairs,
      deviation: Number(summary.deviation.toFixed(1)),
      leadMargin,
      pattern,
      score,
    });
  }

  ranked.sort((a, b) => b.score - a.score);
  return ranked;
}

export function analyzeMatchSetup(digits: number[], baseStake: number): MatchAnalysisResult {
  const ranked = rankAllMatchDigits(digits, baseStake);
  const { score: _ignored, ...result } = ranked[0];
  return result;
}

/**
 * Ranks all 10 digits and picks the top N (default 3) distinct highest-confidence DIGITMATCH entries
 * for simultaneous basket execution (e.g. 1 win + 2 losses at 9.0x payout = +6x stake net profit).
 */
export function analyzeMatchBasketSetup(
  digits: number[],
  baseStake: number,
  count: number = 3
): MatchBasketAnalysisResult {
  const n = digits.length;
  const ranked = rankAllMatchDigits(digits, baseStake);
  const top = ranked.slice(0, Math.max(1, Math.min(5, count))).map(({ score: _ignored, ...item }) => item);

  const combinedMacroPercent = Number(
    top.reduce((sum, item) => sum + item.macroPercent, 0).toFixed(1)
  );
  const combinedMicroPercent = Number(
    top.reduce((sum, item) => sum + item.microPercent, 0).toFixed(1)
  );
  const lead = top[0];
  const deviation = lead?.deviation ?? 0;

  const avgConf =
    top.length >= 3
      ? top[0].signal.confidence * 0.45 +
        top[1].signal.confidence * 0.3 +
        top[2].signal.confidence * 0.25
      : top.reduce((s, c) => s + c.signal.confidence, 0) / Math.max(1, top.length);

  const baselinePct = count * 10;
  const coverageEdge = Math.max(0, Math.max(combinedMacroPercent, combinedMicroPercent) - baselinePct);
  const skewBoost = Math.min(6, Math.max(0, (deviation - 14) * 0.3));

  const basketConfidence = Math.max(
    40,
    Math.min(96, Math.round(avgConf + coverageEdge * 0.65 + skewBoost))
  );

  const minHitsRequired = n >= 15 ? 3 : 2;
  const allDigitsActive = top.every((c) => c.digitCount >= minHitsRequired && c.recentHits >= 1);
  const recentPresenceCount = top.filter((c) => c.recentHits >= 2).length;

  const analysisMet =
    n >= 15 &&
    Boolean(lead) &&
    lead.digitCount >= 4 &&
    lead.recentHits >= 2 &&
    allDigitsActive &&
    recentPresenceCount >= 2 &&
    combinedMacroPercent >= 42 &&
    combinedMicroPercent >= 45 &&
    deviation >= 16 &&
    lead.leadMargin >= 4.0;

  const digitList = top.map((c) => c.signal.barrier).join(', ');
  const reason = `Top-3 hot digits [${digitList}] hold ${combinedMacroPercent.toFixed(1)}% macro / ${combinedMicroPercent.toFixed(0)}% micro coverage (vs 30% baseline, dev ${deviation.toFixed(1)}). Any 1 hit pays 9.0x (+6x basket net).`;

  return {
    signals: top.map((c) => c.signal),
    candidates: top,
    analysisMet,
    basketConfidence,
    combinedMacroPercent,
    combinedMicroPercent,
    deviation,
    reason,
  };
}

function buildMatchSignal(digits: number[], baseStake: number): TradeSignal {
  return analyzeMatchSetup(digits, baseStake).signal;
}

function buildEvenOddSignal(
  digits: number[],
  preferredSide: 'even' | 'odd' | 'auto',
  baseStake: number
): TradeSignal {
  const summary = computeDigitStats(digits);
  const evenPct = summary.evenPercent;
  const oddPct = 100 - evenPct;

  const chosenSide = preferredSide === 'auto' ? (evenPct >= oddPct ? 'even' : 'odd') : preferredSide;
  const favoredPct = chosenSide === 'even' ? evenPct : oddPct;
  const confidence = Math.max(50, Math.min(94, Math.round(favoredPct + Math.abs(favoredPct - 50) * 0.8 + 8)));

  return {
    contractType: chosenSide === 'even' ? 'DIGITEVEN' : 'DIGITODD',
    side: chosenSide,
    barrier: 0,
    confidence,
    reason: `${chosenSide === 'even' ? 'Even' : 'Odd'} digits leading at ${favoredPct.toFixed(1)}% vs ${(100 - favoredPct).toFixed(1)}%.`,
    recommendedStake: baseStake,
  };
}

function buildOverUnderSignal(
  digits: number[],
  preferredSide: 'over' | 'under' | 'auto',
  configuredBarrier: number,
  baseStake: number
): TradeSignal {
  const sampleSize = digits.length;
  // In auto mode, test standard tactical barriers (3, 4, 5, 6) to find strongest split, or use configuredBarrier
  const candidateBarriers =
    preferredSide === 'auto'
      ? [configuredBarrier >= 0 && configuredBarrier <= 9 ? configuredBarrier : 4, 3, 4, 5, 6]
      : [configuredBarrier >= 0 && configuredBarrier <= 9 ? configuredBarrier : 4];

  let bestSignal: TradeSignal | null = null;

  for (const barrier of candidateBarriers) {
    const overCount = digits.filter((d) => d > barrier).length;
    const underCount = digits.filter((d) => d < barrier).length;
    const overPct = (overCount / sampleSize) * 100;
    const underPct = (underCount / sampleSize) * 100;

    const chosenSide = preferredSide === 'auto' ? (overPct >= underPct ? 'over' : 'under') : preferredSide;
    const favoredPct = chosenSide === 'over' ? overPct : underPct;
    // Expected baseline probability for Over B is (9 - B)*10%, for Under B is B*10%
    const expectedPct = chosenSide === 'over' ? (9 - barrier) * 10 : barrier * 10;
    const edgeBonus = Math.max(0, favoredPct - expectedPct);
    const confidence = Math.max(50, Math.min(95, Math.round(favoredPct * 0.85 + edgeBonus * 1.1 + 12)));

    if (!bestSignal || confidence > bestSignal.confidence) {
      bestSignal = {
        contractType: chosenSide === 'over' ? 'DIGITOVER' : 'DIGITUNDER',
        side: chosenSide,
        barrier,
        confidence,
        reason: `${favoredPct.toFixed(1)}% of ticks landed ${chosenSide} barrier ${barrier} (${edgeBonus >= 0 ? '+' : ''}${edgeBonus.toFixed(1)}% vs baseline).`,
        recommendedStake: baseStake,
      };
    }
  }

  return bestSignal!;
}

/**
 * Evaluates market tick history to produce an auto-trade signal according to strategy
 */
export function evaluateAutoSignal(
  config: AutoTraderConfig,
  digits: number[],
  currentQuote: number,
  lastContractType?: DerivContractType | null,
  tradeIndex: number = 0
): TradeSignal | null {
  if (digits.length < 12) {
    return null;
  }

  const summary = computeDigitStats(digits);

  // ALL-IN-ONE AUTONOMOUS MODE: rotates/picks across Match, Differ, Even/Odd, and Over/Under
  if (config.strategy === 'all_auto') {
    const differSig = buildDifferSignal(digits, config.baseStake);
    const matchAnalysis = analyzeMatchSetup(digits, config.baseStake);
    const evenOddSig = buildEvenOddSignal(digits, 'auto', config.baseStake);
    const overUnderSig = buildOverUnderSignal(digits, 'auto', config.barrier, config.baseStake);

    const rawCandidates: TradeSignal[] = [evenOddSig, overUnderSig, differSig];
    if (matchAnalysis.analysisMet) {
      rawCandidates.unshift(matchAnalysis.signal);
    }
    const candidates = rawCandidates.filter((s) => s.confidence >= config.minConfidence);

    if (candidates.length === 0) {
      return null;
    }

    // Rotate through contract families so all strategies (Match, Differ, Even/Odd, Over/Under) get traded automatically
    const rotationOrder: DerivContractType[][] = [
      ['DIGITMATCH'],
      ['DIGITEVEN', 'DIGITODD'],
      ['DIGITOVER', 'DIGITUNDER'],
      ['DIGITDIFF'],
    ];

    for (let offset = 0; offset < rotationOrder.length; offset++) {
      const slot = rotationOrder[(tradeIndex + offset) % rotationOrder.length];
      const matchInSlot = candidates.find(
        (c) => slot.includes(c.contractType) && c.contractType !== lastContractType
      );
      if (matchInSlot) {
        return matchInSlot;
      }
    }

    // Fallback to highest confidence candidate if only one type qualified
    return candidates.sort((a, b) => b.confidence - a.confidence)[0];
  }

  // MATCHES ONLY MODE: strictly executes DIGITMATCH when full statistical analysis & confidence threshold are met
  if (config.strategy === 'matches_only') {
    const matchAnalysis = analyzeMatchSetup(digits, config.baseStake);
    if (!matchAnalysis.analysisMet || matchAnalysis.signal.confidence < config.minConfidence) {
      return null;
    }
    return matchAnalysis.signal;
  }

  // MATCHES 3-DIGIT INSTANT BASKET: returns lead signal when basket analysis & confidence are met
  if (config.strategy === 'matches_triple') {
    const basket = analyzeMatchBasketSetup(digits, config.baseStake, 3);
    if (!basket.analysisMet || basket.basketConfidence < config.minConfidence || !basket.signals.length) {
      return null;
    }
    return {
      ...basket.signals[0],
      confidence: basket.basketConfidence,
      reason: basket.reason,
    };
  }

  if (config.strategy === 'matches_differs') {
    const differSig = buildDifferSignal(digits, config.baseStake);
    const matchAnalysis = analyzeMatchSetup(digits, config.baseStake);
    const matchSig = matchAnalysis.signal;
    const matchQualified = matchAnalysis.analysisMet && matchSig.confidence >= config.minConfidence;

    if (config.side === 'differ') {
      return differSig.confidence >= config.minConfidence ? differSig : null;
    }
    if (config.side === 'match') {
      return matchQualified ? matchSig : null;
    }

    // In 'auto' mode for matches_differs: alternate / choose match when hot digit spikes cleanly
    const differQualified = differSig.confidence >= config.minConfidence;

    if (matchQualified && (lastContractType === 'DIGITDIFF' || tradeIndex % 2 === 1 || !differQualified)) {
      return matchSig;
    }
    if (differQualified) {
      return differSig;
    }
    if (matchQualified) {
      return matchSig;
    }
    return null;
  }

  if (config.strategy === 'even_odd') {
    const pref = config.side === 'even' || config.side === 'odd' ? config.side : 'auto';
    const sig = buildEvenOddSignal(digits, pref, config.baseStake);
    return sig.confidence >= config.minConfidence ? sig : null;
  }

  if (config.strategy === 'over_under') {
    const pref = config.side === 'over' || config.side === 'under' ? config.side : 'auto';
    const sig = buildOverUnderSignal(digits, pref, config.barrier, config.baseStake);
    return sig.confidence >= config.minConfidence ? sig : null;
  }

  if (config.strategy === 'scanner') {
    if (summary.deviation >= 20) {
      const matchAnalysis = analyzeMatchSetup(digits, config.baseStake);
      const matchSig = buildMatchSignal(digits, config.baseStake);
      const differSig = buildDifferSignal(digits, config.baseStake);
      if (lastContractType === 'DIGITDIFF' && matchAnalysis.analysisMet && matchSig.confidence >= config.minConfidence) {
        return {
          ...matchSig,
          reason: `Market deviation ${summary.deviation.toFixed(1)} — ${matchSig.reason}`,
        };
      }
      return {
        ...differSig,
        reason: `Market deviation ${summary.deviation.toFixed(1)} indicates heavy skew. ${differSig.reason}`,
      };
    }
  }

  return null;
}

/**
 * Evaluates market tick history and returns 1 signal for single-entry strategies,
 * or 3 simultaneous DIGITMATCH signals for matches_triple when basket analysis & confidence qualify.
 */
export function evaluateAutoSignalBatch(
  config: AutoTraderConfig,
  digits: number[],
  currentQuote: number,
  lastContractType?: DerivContractType | null,
  tradeIndex: number = 0
): TradeSignal[] {
  if (digits.length < 12) {
    return [];
  }

  if (config.strategy === 'matches_triple') {
    const basket = analyzeMatchBasketSetup(digits, config.baseStake, 3);
    if (!basket.analysisMet || basket.basketConfidence < config.minConfidence) {
      return [];
    }
    return basket.signals;
  }

  const single = evaluateAutoSignal(config, digits, currentQuote, lastContractType, tradeIndex);
  return single ? [single] : [];
}

/**
 * Selects the next Deriv market code for automated rotation across all synthetic indices
 */
export function pickNextMarket(
  currentMarketCode: string,
  marketCodes: string[],
  tradeCount: number
): string {
  if (!marketCodes.length) return currentMarketCode;
  const currentIndex = marketCodes.indexOf(currentMarketCode);
  const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % marketCodes.length : tradeCount % marketCodes.length;
  return marketCodes[nextIndex];
}

/**
 * Calculates the next trade stake based on money management rule and previous result
 */
export function calculateNextStake(
  baseStake: number,
  previousStake: number,
  lastResult: 'WON' | 'LOST' | null,
  moneyManagement: MoneyManagementType,
  martingaleMultiplier: number,
  maxStake: number
): number {
  if (!lastResult || lastResult === 'WON') {
    return Number(baseStake.toFixed(2));
  }

  // On LOST:
  let nextStake = previousStake;
  if (moneyManagement === 'martingale') {
    nextStake = previousStake * (martingaleMultiplier > 1 ? martingaleMultiplier : 2);
  } else if (moneyManagement === 'dalembert') {
    nextStake = previousStake + baseStake;
  } else {
    // 'fixed'
    nextStake = baseStake;
  }

  const capped = Math.min(maxStake, Math.max(baseStake, nextStake));
  return Number(capped.toFixed(2));
}

/**
 * Checks risk management rules (take profit, stop loss, max consecutive losses, trade cap)
 */
export function checkRiskLimits(
  stats: BotStats,
  config: AutoTraderConfig
): { shouldStop: boolean; reason?: string } {
  // Take profit
  if (config.takeProfit > 0 && stats.netProfit >= config.takeProfit) {
    return {
      shouldStop: true,
      reason: `Take profit target of +$${config.takeProfit.toFixed(2)} achieved! Net profit: +$${stats.netProfit.toFixed(2)}.`,
    };
  }

  // Stop loss
  if (config.stopLoss > 0 && stats.netProfit <= -config.stopLoss) {
    return {
      shouldStop: true,
      reason: `Stop loss limit of -$${config.stopLoss.toFixed(2)} triggered. Bot halted to protect capital.`,
    };
  }

  // Consecutive losses
  if (
    config.maxConsecutiveLosses > 0 &&
    stats.consecutiveLosses >= config.maxConsecutiveLosses
  ) {
    return {
      shouldStop: true,
      reason: `Reached maximum limit of ${config.maxConsecutiveLosses} consecutive losses. Paused for safety.`,
    };
  }

  // Max trades limit
  if (config.maxTrades > 0 && stats.totalTrades >= config.maxTrades) {
    return {
      shouldStop: true,
      reason: `Maximum session trade quota (${config.maxTrades} trades) fulfilled.`,
    };
  }

  return { shouldStop: false };
}

/**
 * Resolves contract outcome for simulated paper trading or local verification
 */
export function resolveContractOutcome(
  contractType: DerivContractType,
  barrier: number,
  stake: number,
  exitQuote: number,
  decimals: number = 2
): { won: boolean; exitDigit: number; payout: number; profit: number } {
  const exitDigit = extractLastDigit(exitQuote, decimals);
  let won = false;

  switch (contractType) {
    case 'DIGITDIFF':
      won = exitDigit !== barrier;
      break;
    case 'DIGITMATCH':
      won = exitDigit === barrier;
      break;
    case 'DIGITEVEN':
      won = exitDigit % 2 === 0;
      break;
    case 'DIGITODD':
      won = exitDigit % 2 !== 0;
      break;
    case 'DIGITOVER':
      won = exitDigit > barrier;
      break;
    case 'DIGITUNDER':
      won = exitDigit < barrier;
      break;
  }

  const multiplier = getStandardPayoutMultiplier(contractType, barrier);
  const payout = won ? Number((stake * multiplier).toFixed(2)) : 0;
  const profit = won ? Number((payout - stake).toFixed(2)) : -Number(stake.toFixed(2));

  return { won, exitDigit, payout, profit };
}

/**
 * Updates bot statistics with the latest completed trade
 */
export function updateBotStats(prev: BotStats, trade: ExecutedTrade, currentBalance: number): BotStats {
  const totalTrades = prev.totalTrades + 1;
  const wonTrades = prev.wonTrades + (trade.won ? 1 : 0);
  const lostTrades = prev.lostTrades + (trade.won ? 0 : 1);
  const winRate = Number(((wonTrades / totalTrades) * 100).toFixed(1));
  const netProfit = Number((prev.netProfit + trade.profit).toFixed(2));

  let currentStreak = trade.won ? (prev.currentStreak > 0 ? prev.currentStreak + 1 : 1) : (prev.currentStreak < 0 ? prev.currentStreak - 1 : -1);
  let maxWinStreak = Math.max(prev.maxWinStreak, currentStreak > 0 ? currentStreak : 0);
  let maxLossStreak = Math.max(prev.maxLossStreak, currentStreak < 0 ? Math.abs(currentStreak) : 0);
  let consecutiveLosses = trade.won ? 0 : prev.consecutiveLosses + 1;

  const peakBalance = Math.max(prev.peakBalance, currentBalance);
  const drawdown = peakBalance > 0 ? Math.max(0, peakBalance - currentBalance) : 0;
  const maxDrawdown = Math.max(prev.maxDrawdown, Number(drawdown.toFixed(2)));

  return {
    totalTrades,
    wonTrades,
    lostTrades,
    winRate,
    netProfit,
    currentStreak,
    maxWinStreak,
    maxLossStreak,
    consecutiveLosses,
    peakBalance,
    maxDrawdown,
  };
}

/**
 * Aggregates a simultaneous basket of trades (e.g. 3 instant DIGITMATCH entries on the same tick)
 * so that if 1 wins and 2 lose (+6x stake net profit), the basket counts as a net winning round
 * rather than incrementing consecutive losses.
 */
export function updateBotStatsForBatch(
  prev: BotStats,
  trades: ExecutedTrade[],
  currentBalance: number
): BotStats {
  if (trades.length === 0) return prev;
  if (trades.length === 1) return updateBotStats(prev, trades[0], currentBalance);

  const totalTrades = prev.totalTrades + trades.length;
  const wonTrades = prev.wonTrades + trades.filter((t) => t.won).length;
  const lostTrades = prev.lostTrades + trades.filter((t) => !t.won).length;
  const winRate = Number(((wonTrades / totalTrades) * 100).toFixed(1));
  const batchProfit = trades.reduce((sum, t) => sum + t.profit, 0);
  const netProfit = Number((prev.netProfit + batchProfit).toFixed(2));
  const batchWon = batchProfit > 0;

  const currentStreak = batchWon
    ? prev.currentStreak > 0
      ? prev.currentStreak + 1
      : 1
    : prev.currentStreak < 0
    ? prev.currentStreak - 1
    : -1;
  const maxWinStreak = Math.max(prev.maxWinStreak, currentStreak > 0 ? currentStreak : 0);
  const maxLossStreak = Math.max(
    prev.maxLossStreak,
    currentStreak < 0 ? Math.abs(currentStreak) : 0
  );
  const consecutiveLosses = batchWon ? 0 : prev.consecutiveLosses + 1;

  const peakBalance = Math.max(prev.peakBalance, currentBalance);
  const drawdown = peakBalance > 0 ? Math.max(0, peakBalance - currentBalance) : 0;
  const maxDrawdown = Math.max(prev.maxDrawdown, Number(drawdown.toFixed(2)));

  return {
    totalTrades,
    wonTrades,
    lostTrades,
    winRate,
    netProfit,
    currentStreak,
    maxWinStreak,
    maxLossStreak,
    consecutiveLosses,
    peakBalance,
    maxDrawdown,
  };
}
