/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAutoSignal,
  evaluateAutoSignalBatch,
  analyzeMatchSetup,
  analyzeMatchBasketSetup,
  calculateNextStake,
  checkRiskLimits,
  resolveContractOutcome,
  updateBotStats,
  updateBotStatsForBatch,
  pickNextMarket,
  AutoTraderConfig,
  BotStats,
  ExecutedTrade,
} from './autoTraderLogic.ts';

const baseConfig: AutoTraderConfig = {
  strategy: 'matches_differs',
  autoRotateMarkets: true,
  marketCode: '1HZ100V',
  side: 'differ',
  barrier: 4,
  duration: 1,
  baseStake: 1.0,
  moneyManagement: 'fixed',
  martingaleMultiplier: 2.0,
  maxStake: 50.0,
  minConfidence: 70,
  takeProfit: 10.0,
  stopLoss: 15.0,
  maxConsecutiveLosses: 3,
  cooldownTicks: 2,
  maxTrades: 0,
};

describe('autoTraderLogic - evaluateAutoSignal', () => {
  it('returns null if fewer than 12 digits', () => {
    const signal = evaluateAutoSignal(baseConfig, [1, 2, 3, 4], 724.5);
    assert.equal(signal, null);
  });

  it('generates DIGITDIFF signal on cold digit', () => {
    // 20 digits, digit 4 never appears
    const digits = [1, 1, 2, 2, 3, 3, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 0, 0, 1, 2];
    const signal = evaluateAutoSignal(baseConfig, digits, 725.0);
    assert.ok(signal);
    assert.equal(signal.contractType, 'DIGITDIFF');
    assert.equal(signal.side, 'differ');
    assert.ok(signal.confidence >= 70);
  });

  it('generates DIGITMATCH signal when a hot digit spikes above baseline', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_differs',
      side: 'match',
      minConfidence: 70,
    };
    // Digit 7 hits 6/20 times = 30% (+20% above 10% baseline)
    const digits = [7, 7, 1, 2, 7, 3, 4, 7, 5, 6, 7, 8, 9, 0, 7, 1, 2, 3, 4, 5];
    const signal = evaluateAutoSignal(config, digits, 725.0);
    assert.ok(signal);
    assert.equal(signal.contractType, 'DIGITMATCH');
    assert.equal(signal.barrier, 7);
    assert.ok(signal.confidence >= 70);
  });

  it('alternates between DIGITDIFF and DIGITMATCH in matches_differs auto side', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_differs',
      side: 'auto',
      minConfidence: 70,
    };
    // Digit 7 is 30% (hot), Digit 9 is 0% (cold)
    const digits = [7, 7, 1, 2, 7, 3, 4, 7, 5, 6, 7, 8, 0, 0, 7, 1, 2, 3, 4, 5];
    const first = evaluateAutoSignal(config, digits, 725.0, null, 0);
    const second = evaluateAutoSignal(config, digits, 725.0, first?.contractType, 1);
    assert.ok(first);
    assert.ok(second);
    assert.notEqual(first.contractType, second.contractType);
  });

  it('rotates across Match, Even/Odd, Over/Under, and Differ in all_auto mode', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'all_auto',
      side: 'auto',
      minConfidence: 70,
    };
    // Skewed toward high even digits and digit 8 spiking (8 appears 6 times = 30%, many >4, high even %)
    const digits = [8, 8, 6, 8, 4, 8, 6, 8, 2, 8, 6, 4, 6, 8, 2, 0, 6, 4, 1, 3];
    const s0 = evaluateAutoSignal(config, digits, 725.0, null, 0);
    const s1 = evaluateAutoSignal(config, digits, 725.0, s0?.contractType, 1);
    const s2 = evaluateAutoSignal(config, digits, 725.0, s1?.contractType, 2);
    const s3 = evaluateAutoSignal(config, digits, 725.0, s2?.contractType, 3);
    const types = new Set([s0?.contractType, s1?.contractType, s2?.contractType, s3?.contractType]);
    assert.ok(types.size >= 3, `Expected at least 3 distinct contract types, got ${[...types].join(', ')}`);
  });

  it('generates DIGITEVEN signal when even dominates', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'even_odd',
      side: 'even',
      minConfidence: 60,
    };
    // 16 even digits, 4 odd digits (80% even)
    const digits = [0, 2, 4, 6, 8, 2, 4, 6, 8, 0, 2, 4, 1, 3, 5, 7, 8, 6, 4, 2];
    const signal = evaluateAutoSignal(config, digits, 725.0);
    assert.ok(signal);
    assert.equal(signal.contractType, 'DIGITEVEN');
    assert.equal(signal.side, 'even');
    assert.ok(signal.confidence >= 60);
  });

  it('cycles across all markets via pickNextMarket', () => {
    const markets = ['R_10', '1HZ10V', 'R_25', '1HZ25V'];
    assert.equal(pickNextMarket('R_10', markets, 1), '1HZ10V');
    assert.equal(pickNextMarket('1HZ25V', markets, 4), 'R_10');
  });

  it('matches_only rejects uniform or weak markets without analysis edge', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_only',
      side: 'match',
      minConfidence: 60,
    };
    // Flat uniform distribution: every digit appears exactly twice (10%)
    const uniformDigits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    assert.equal(evaluateAutoSignal(config, uniformDigits, 725.0), null);

    // Small 12-tick sample where hottest digit only has 2 hits (16.7% but < 3 hits)
    const twoHitNoise = [9, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 0];
    const analysis = analyzeMatchSetup(twoHitNoise, 1.0);
    assert.equal(analysis.analysisMet, false);
    assert.equal(evaluateAutoSignal(config, twoHitNoise, 725.0), null);
  });

  it('matches_only rejects stale spikes with zero recent momentum in the last 10 ticks', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_only',
      side: 'match',
      minConfidence: 65,
    };
    // Digit 7 hit 5 times in first 10 ticks, 0 times in last 10 ticks
    const staleSpike = [7, 7, 7, 7, 7, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 6, 8, 9, 0];
    const analysis = analyzeMatchSetup(staleSpike, 1.0);
    assert.equal(analysis.recentHits, 0);
    assert.equal(analysis.analysisMet, false);
    assert.equal(evaluateAutoSignal(config, staleSpike, 725.0), null);
  });

  it('matches_only only emits DIGITMATCH when analysis and minConfidence are both met', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_only',
      side: 'match',
      minConfidence: 75,
    };
    // Digit 3 appears 6/20 times (30%), 3 hits in last 10 ticks, high skew & lead margin >= 3%
    const qualified = [3, 1, 3, 2, 4, 3, 3, 6, 8, 9, 3, 0, 1, 2, 4, 5, 6, 3, 8, 9];
    const signal = evaluateAutoSignal(config, qualified, 725.0);
    assert.ok(signal);
    assert.equal(signal.contractType, 'DIGITMATCH');
    assert.equal(signal.side, 'match');
    assert.equal(signal.barrier, 3);
    assert.ok(signal.confidence >= 75);

    // Raising minConfidence above computed confidence on a moderate spike blocks entry
    // Digit 3 appears 3/20 times (15%), 1 hit in last 10 ticks, leadMargin 5% -> confidence ~66-70%
    const moderate = [3, 1, 2, 4, 5, 6, 7, 8, 9, 0, 3, 1, 2, 4, 5, 6, 7, 8, 9, 3];
    const modAnalysis = analyzeMatchSetup(moderate, 1.0);
    assert.equal(modAnalysis.analysisMet, true);
    assert.ok(modAnalysis.signal.confidence < 85);
    assert.equal(evaluateAutoSignal({ ...config, minConfidence: 85 }, moderate, 725.0), null);
  });

  it('matches_only detects Dual-Window Surge when micro window surges even if another digit dominated early ticks', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_only',
      side: 'match',
      minConfidence: 70,
    };
    // First 20 ticks dominated by digit 1 (6 hits, then stale), last 20 ticks surged by digit 8 (5 hits = 25% micro)
    const earlyPart = [1, 1, 1, 1, 1, 1, 0, 2, 3, 4, 5, 6, 7, 9, 0, 2, 3, 4, 5, 6];
    const lateSurge = [8, 8, 2, 8, 4, 5, 6, 7, 9, 0, 8, 2, 3, 4, 8, 5, 6, 7, 9, 8];
    const combined = [...earlyPart, ...lateSurge];

    const analysis = analyzeMatchSetup(combined, 1.0);
    assert.equal(analysis.analysisMet, true);
    assert.equal(analysis.signal.barrier, 8);
    assert.equal(analysis.pattern, 'Dual-Window Surge');

    const signal = evaluateAutoSignal(config, combined, 116520.98);
    assert.ok(signal);
    assert.equal(signal.contractType, 'DIGITMATCH');
    assert.equal(signal.barrier, 8);
  });

  it('matches_only detects Tight Repeat Cluster when target repeats in last 6 ticks', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_only',
      side: 'match',
      minConfidence: 70,
    };
    // Digit 6 hits twice earlier and repeats tightly in the last 6 ticks
    const cluster = [1, 6, 2, 3, 4, 5, 7, 8, 9, 0, 1, 2, 3, 4, 6, 5, 7, 6, 6, 9];
    const analysis = analyzeMatchSetup(cluster, 1.0);
    assert.equal(analysis.analysisMet, true);
    assert.equal(analysis.signal.barrier, 6);
    assert.ok(analysis.repeatPairs >= 1);

    const signal = evaluateAutoSignal(config, cluster, 1025.0016);
    assert.ok(signal);
    assert.equal(signal.contractType, 'DIGITMATCH');
    assert.equal(signal.barrier, 6);
  });

  it('correctly resolves DIGITMATCH outcomes on 3-decimal and 4-decimal quotes', () => {
    const win4Dec = resolveContractOutcome('DIGITMATCH', 7, 1.0, 1025.0017, 4);
    assert.equal(win4Dec.won, true);
    assert.equal(win4Dec.exitDigit, 7);

    const loss3Dec = resolveContractOutcome('DIGITMATCH', 7, 1.0, 14248.773, 3);
    assert.equal(loss3Dec.won, false);
    assert.equal(loss3Dec.exitDigit, 3);
  });

  it('matches_triple selects 3 distinct highest-confidence digits and pays +6x net when 1 wins and 2 lose', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_triple',
      side: 'match',
      minConfidence: 70,
    };
    // 20 ticks skewed heavily toward digits 7 (6 hits), 3 (5 hits), 8 (4 hits) = 75% top-3 coverage
    const skewedDigits = [7, 3, 8, 7, 3, 7, 7, 8, 3, 3, 7, 4, 8, 5, 7, 3, 8, 9, 0, 7];
    const basket = analyzeMatchBasketSetup(skewedDigits, 1.0, 3);
    assert.equal(basket.analysisMet, true);
    assert.equal(basket.signals.length, 3);
    assert.ok(basket.basketConfidence >= 70);
    assert.ok(basket.combinedMacroPercent >= 55);

    const uniqueBarriers = new Set(basket.signals.map((s) => s.barrier));
    assert.equal(uniqueBarriers.size, 3);
    assert.ok(uniqueBarriers.has(7));
    assert.ok(uniqueBarriers.has(3));
    assert.ok(uniqueBarriers.has(8));

    const batch = evaluateAutoSignalBatch(config, skewedDigits, 725.0);
    assert.equal(batch.length, 3);
    assert.ok(batch.every((s) => s.contractType === 'DIGITMATCH'));

    // Simulate exit tick landing on digit 3 (1 win, 2 losses)
    const outcomes = batch.map((sig) => resolveContractOutcome('DIGITMATCH', sig.barrier, 1.0, 725.13, 2));
    const wins = outcomes.filter((o) => o.won).length;
    const losses = outcomes.filter((o) => !o.won).length;
    const netBasketProfit = Number(outcomes.reduce((sum, o) => sum + o.profit, 0).toFixed(2));
    assert.equal(wins, 1);
    assert.equal(losses, 2);
    assert.equal(netBasketProfit, 6.0);
  });

  it('matches_triple rejects uniform distributions', () => {
    const config: AutoTraderConfig = {
      ...baseConfig,
      strategy: 'matches_triple',
      side: 'match',
      minConfidence: 65,
    };
    const uniform = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const basket = analyzeMatchBasketSetup(uniform, 1.0, 3);
    assert.equal(basket.analysisMet, false);
    assert.deepEqual(evaluateAutoSignalBatch(config, uniform, 725.0), []);
  });
});

describe('autoTraderLogic - calculateNextStake', () => {
  it('resets to base stake on win', () => {
    const stake = calculateNextStake(1.0, 8.0, 'WON', 'martingale', 2.0, 50.0);
    assert.equal(stake, 1.0);
  });

  it('multiplies stake on loss with Martingale', () => {
    const stake = calculateNextStake(1.0, 2.0, 'LOST', 'martingale', 2.0, 50.0);
    assert.equal(stake, 4.0);
  });

  it('caps stake at maxStake', () => {
    const stake = calculateNextStake(1.0, 30.0, 'LOST', 'martingale', 2.0, 50.0);
    assert.equal(stake, 50.0);
  });

  it('keeps base stake on loss if fixed stake is chosen', () => {
    const stake = calculateNextStake(2.5, 2.5, 'LOST', 'fixed', 2.0, 50.0);
    assert.equal(stake, 2.5);
  });
});

describe('autoTraderLogic - checkRiskLimits', () => {
  const emptyStats: BotStats = {
    totalTrades: 5,
    wonTrades: 4,
    lostTrades: 1,
    winRate: 80,
    netProfit: 2.5,
    currentStreak: 2,
    maxWinStreak: 2,
    maxLossStreak: 1,
    consecutiveLosses: 0,
    peakBalance: 1002.5,
    maxDrawdown: 1.0,
  };

  it('does not trigger stop when within limits', () => {
    const risk = checkRiskLimits(emptyStats, baseConfig);
    assert.equal(risk.shouldStop, false);
  });

  it('stops when take profit is achieved', () => {
    const stats: BotStats = { ...emptyStats, netProfit: 10.5 };
    const risk = checkRiskLimits(stats, baseConfig);
    assert.equal(risk.shouldStop, true);
    assert.match(risk.reason || '', /Take profit target/);
  });

  it('stops when stop loss is exceeded', () => {
    const stats: BotStats = { ...emptyStats, netProfit: -16.0 };
    const risk = checkRiskLimits(stats, baseConfig);
    assert.equal(risk.shouldStop, true);
    assert.match(risk.reason || '', /Stop loss limit/);
  });

  it('stops on max consecutive losses', () => {
    const stats: BotStats = { ...emptyStats, consecutiveLosses: 3 };
    const risk = checkRiskLimits(stats, baseConfig);
    assert.equal(risk.shouldStop, true);
    assert.match(risk.reason || '', /consecutive losses/);
  });
});

describe('autoTraderLogic - resolveContractOutcome', () => {
  it('correctly resolves DIGITDIFF win and loss', () => {
    // Barrier 4, exit quote 725.18 -> last digit 8 !== 4 => WON
    const win = resolveContractOutcome('DIGITDIFF', 4, 1.0, 725.18);
    assert.equal(win.won, true);
    assert.equal(win.exitDigit, 8);
    assert.ok(win.profit > 0);

    // Barrier 4, exit quote 725.14 -> last digit 4 === 4 => LOST
    const loss = resolveContractOutcome('DIGITDIFF', 4, 1.0, 725.14);
    assert.equal(loss.won, false);
    assert.equal(loss.exitDigit, 4);
    assert.equal(loss.profit, -1.0);
  });

  it('correctly resolves DIGITEVEN', () => {
    const win = resolveContractOutcome('DIGITEVEN', 0, 1.0, 725.16); // digit 6 is even
    assert.equal(win.won, true);

    const loss = resolveContractOutcome('DIGITEVEN', 0, 1.0, 725.17); // digit 7 is odd
    assert.equal(loss.won, false);
  });
});

describe('autoTraderLogic - updateBotStatsForBatch', () => {
  const initialStats: BotStats = {
    totalTrades: 0,
    wonTrades: 0,
    lostTrades: 0,
    winRate: 0,
    netProfit: 0,
    currentStreak: 0,
    maxWinStreak: 0,
    maxLossStreak: 0,
    consecutiveLosses: 2,
    peakBalance: 10000,
    maxDrawdown: 0,
  };

  const makeTrade = (barrier: number, won: boolean, profit: number): ExecutedTrade => ({
    id: `t_${barrier}`,
    timestamp: Date.now(),
    marketCode: '1HZ100V',
    contractType: 'DIGITMATCH',
    side: 'match',
    barrier,
    duration: 1,
    stake: 1.0,
    payout: won ? 9.0 : 0,
    profit,
    won,
    entryQuote: 725.1,
    exitQuote: 725.13,
    exitDigit: 3,
    balanceAfter: 10006,
    isSimulated: true,
    batchId: 'b1',
    batchSize: 3,
  });

  it('treats 1 win + 2 losses in a 3-digit DIGITMATCH basket as a winning round and resets consecutiveLosses', () => {
    const batch = [makeTrade(7, false, -1.0), makeTrade(3, true, 8.0), makeTrade(8, false, -1.0)];
    const updated = updateBotStatsForBatch(initialStats, batch, 10006);
    assert.equal(updated.totalTrades, 3);
    assert.equal(updated.wonTrades, 1);
    assert.equal(updated.lostTrades, 2);
    assert.equal(updated.netProfit, 6.0);
    assert.equal(updated.consecutiveLosses, 0);
    assert.equal(updated.currentStreak, 1);
  });

  it('increments consecutiveLosses by 1 (not 3) when all 3 basket digits miss', () => {
    const batch = [makeTrade(7, false, -1.0), makeTrade(3, false, -1.0), makeTrade(8, false, -1.0)];
    const updated = updateBotStatsForBatch(
      { ...initialStats, consecutiveLosses: 0 },
      batch,
      9997
    );
    assert.equal(updated.totalTrades, 3);
    assert.equal(updated.netProfit, -3.0);
    assert.equal(updated.consecutiveLosses, 1);
    assert.equal(updated.currentStreak, -1);
  });
});
