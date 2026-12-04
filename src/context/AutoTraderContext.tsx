/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  AutoTraderConfig,
  BotStats,
  DerivContractType,
  ExecutedTrade,
  MatchAnalysisResult,
  MatchBasketAnalysisResult,
  TradeSignal,
  analyzeMatchSetup,
  analyzeMatchBasketSetup,
  evaluateAutoSignalBatch,
  calculateNextStake,
  checkRiskLimits,
  resolveContractOutcome,
  updateBotStatsForBatch,
  pickNextMarket,
} from '../utils/autoTraderLogic.ts';
import {
  derivApi,
  DerivAccount,
  DerivApiMode,
  DerivConnectionStatus,
  DerivEndpointPreference,
  DerivOpenContract,
  DerivOptionsAccount,
} from '../services/derivApi.ts';
import { useMarket } from './MarketContext.tsx';
import { MARKETS, MATCHES_PRIORITY_MARKETS, TickStream, marketByCode } from '../utils/marketEngine.ts';
import { extractLastDigit } from '../utils/digitMath.ts';

export type BotExecutionState =
  | 'IDLE'
  | 'SCANNING'
  | 'ANALYZING'
  | 'PLACING_TRADE'
  | 'WAITING_RESULT'
  | 'COOLDOWN'
  | 'HALTED';

export interface AutoTraderContextValue {
  // Mode & Connection
  executionMode: 'simulation' | 'deriv_live';
  setExecutionMode: (mode: 'simulation' | 'deriv_live') => void;
  derivStatus: DerivConnectionStatus;
  derivAccount: DerivAccount | null;
  derivOptionsAccounts: DerivOptionsAccount[];
  derivApiMode: DerivApiMode;
  derivError: string | null;
  derivEndpoint: string | null;
  derivEndpointPref: DerivEndpointPreference;
  derivToken: string;
  derivAppId: string;
  derivLiveStream: TickStream | null;
  setDerivToken: (token: string) => void;
  setDerivAppId: (appId: string) => void;
  setDerivEndpointPref: (pref: DerivEndpointPreference) => void;
  clearDerivError: () => void;
  connectDeriv: (
    tokenOverride?: string,
    appIdOverride?: string,
    endpointOverride?: DerivEndpointPreference
  ) => void;
  switchDerivAccount: (accountId: string) => void;
  disconnectDeriv: () => void;

  // Bot State
  isRunning: boolean;
  botState: BotExecutionState;
  statusMessage: string;
  haltReason: string | null;
  startBot: () => void;
  pauseBot: () => void;
  resetStats: () => void;
  clearHistory: () => void;

  // Config
  config: AutoTraderConfig;
  updateConfig: (patch: Partial<AutoTraderConfig>) => void;

  // Performance & Balances
  simulatedBalance: number;
  activeBalance: number;
  stats: BotStats;
  history: ExecutedTrade[];
  activeSignal: TradeSignal | null;
  activeSignals: TradeSignal[];
  matchDiagnostics: MatchAnalysisResult | null;
  matchBasketDiagnostics: MatchBasketAnalysisResult | null;
  lastExecutedTrade: ExecutedTrade | null;
  lastExecutedBatch: ExecutedTrade[];
}

const DEFAULT_CONFIG: AutoTraderConfig = {
  strategy: 'all_auto',
  autoRotateMarkets: true,
  marketCode: '1HZ100V',
  side: 'auto',
  barrier: 4,
  duration: 1,
  baseStake: 1.0,
  moneyManagement: 'fixed',
  martingaleMultiplier: 2.0,
  maxStake: 50.0,
  minConfidence: 70,
  takeProfit: 10.0,
  stopLoss: 20.0,
  maxConsecutiveLosses: 3,
  cooldownTicks: 1,
  maxTrades: 0,
};

const INITIAL_STATS: BotStats = {
  totalTrades: 0,
  wonTrades: 0,
  lostTrades: 0,
  winRate: 0,
  netProfit: 0,
  currentStreak: 0,
  maxWinStreak: 0,
  maxLossStreak: 0,
  consecutiveLosses: 0,
  peakBalance: 10000,
  maxDrawdown: 0,
};

function generateSimSeed(seed: number, decimals: number = 2) {
  let cur = Number(seed.toFixed(decimals));
  const quotes: number[] = [cur];
  const digits: number[] = [extractLastDigit(cur, decimals)];
  const step = 8e-5 * seed;
  for (let i = 0; i < 14; i++) {
    cur = Math.max(0.01, cur + (Math.random() - 0.5) * step * 12);
    const formatted = Number(cur.toFixed(decimals));
    quotes.push(formatted);
    digits.push(extractLastDigit(formatted, decimals));
  }
  return { quote: quotes[quotes.length - 1], quotes, digits };
}

const AutoTraderContext = createContext<AutoTraderContextValue | null>(null);

export function AutoTraderProvider({ children }: { children: React.ReactNode }) {
  const { market, setMarketCode } = useMarket();

  // Deriv connection & token state
  const [derivToken, setDerivTokenState] = useState<string>(() => {
    return localStorage.getItem('tac_deriv_api_token') || '';
  });
  const [derivAppId, setDerivAppIdState] = useState<string>(() => {
    return localStorage.getItem('tac_deriv_app_id') || '1089';
  });
  const [derivEndpointPref, setDerivEndpointPrefState] = useState<DerivEndpointPreference>(() => {
    return (localStorage.getItem('tac_deriv_endpoint_pref') as DerivEndpointPreference) || 'auto';
  });
  const [derivStatus, setDerivStatus] = useState<DerivConnectionStatus>('disconnected');
  const [derivAccount, setDerivAccount] = useState<DerivAccount | null>(null);
  const [derivOptionsAccounts, setDerivOptionsAccounts] = useState<DerivOptionsAccount[]>([]);
  const [derivApiMode, setDerivApiMode] = useState<DerivApiMode>('options_pat');
  const [derivError, setDerivError] = useState<string | null>(null);
  const [derivEndpoint, setDerivEndpoint] = useState<string | null>(null);
  const [derivTickCount, setDerivTickCount] = useState<number>(0);
  const [derivLiveStream, setDerivLiveStream] = useState<TickStream | null>(null);

  // Simulation tick state (only runs when simulation && isRunning so idle app never churns)
  const [simTickCount, setSimTickCount] = useState<number>(0);

  // Execution mode
  const [executionMode, setExecutionMode] = useState<'simulation' | 'deriv_live'>('simulation');
  const [simulatedBalance, setSimulatedBalance] = useState<number>(() => {
    const saved = localStorage.getItem('tac_sim_balance');
    return saved ? Number(saved) : 10000;
  });

  // Bot configuration
  const [config, setConfig] = useState<AutoTraderConfig>(() => {
    const saved = localStorage.getItem('tac_bot_config_v2');
    if (saved) {
      try {
        return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
      } catch {
        // fallback
      }
    }
    return DEFAULT_CONFIG;
  });

  // Bot execution state
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [botState, setBotState] = useState<BotExecutionState>('IDLE');
  const [statusMessage, setStatusMessage] = useState<string>(
    'Auto-Trader ready. Press Start to begin automated analysis.'
  );
  const [haltReason, setHaltReason] = useState<string | null>(null);
  const [activeSignal, setActiveSignal] = useState<TradeSignal | null>(null);
  const [activeSignals, setActiveSignals] = useState<TradeSignal[]>([]);
  const [matchDiagnostics, setMatchDiagnostics] = useState<MatchAnalysisResult | null>(null);
  const [matchBasketDiagnostics, setMatchBasketDiagnostics] =
    useState<MatchBasketAnalysisResult | null>(null);
  const [lastExecutedTrade, setLastExecutedTrade] = useState<ExecutedTrade | null>(null);
  const [lastExecutedBatch, setLastExecutedBatch] = useState<ExecutedTrade[]>([]);

  // Stats & History
  const [stats, setStats] = useState<BotStats>(() => {
    const saved = localStorage.getItem('tac_bot_stats');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // fallback
      }
    }
    return INITIAL_STATS;
  });

  const [history, setHistory] = useState<ExecutedTrade[]>(() => {
    const saved = localStorage.getItem('tac_bot_history');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // fallback
      }
    }
    return [];
  });

  // Refs for clean, non-cascading execution
  const cooldownCounterRef = useRef<number>(0);
  const isRunningRef = useRef<boolean>(isRunning);
  isRunningRef.current = isRunning;
  const configRef = useRef<AutoTraderConfig>(config);
  configRef.current = config;
  const statsRef = useRef<BotStats>(stats);
  statsRef.current = stats;
  const historyRef = useRef<ExecutedTrade[]>(history);
  historyRef.current = history;
  const simBalanceRef = useRef<number>(simulatedBalance);
  simBalanceRef.current = simulatedBalance;
  const derivAccountRef = useRef<DerivAccount | null>(derivAccount);
  derivAccountRef.current = derivAccount;
  const marketCodeRef = useRef<string>(market.code);
  marketCodeRef.current = market.code;

  const activeBatchRef = useRef<{
    batchId: string;
    entryQuote: number;
    targetTickCount: number;
    ticksElapsed: number;
    signals: TradeSignal[];
    stakePerTrade: number;
  } | null>(null);

  const pendingDerivBatchRef = useRef<{
    batchId: string;
    marketCode: string;
    expectedCount: number;
    allSubmitted: boolean;
    stakePerTrade: number;
    entryQuote: number;
    ordersByContractId: Map<string | number, { signal: TradeSignal; stake: number }>;
    settledByContractId: Map<string | number, ExecutedTrade>;
    earlySettledCache: Map<string | number, DerivOpenContract>;
    pollTimer?: ReturnType<typeof setTimeout>;
    releaseTimer?: ReturnType<typeof setTimeout>;
  } | null>(null);

  const lastContractTypeRef = useRef<DerivContractType | null>(null);
  const idleTicksOnMarketRef = useRef<number>(0);
  const currentStakeRef = useRef<number>(config.baseStake);

  // Live Deriv digits + per-symbol cache so market switches are instant
  const derivDigitsRef = useRef<number[]>([]);
  const derivQuotesRef = useRef<number[]>([]);
  const derivQuoteRef = useRef<number>(0);
  const derivPipSizeRef = useRef<number>(market.decimals);
  const derivCacheRef = useRef<Map<string, { digits: number[]; quotes: number[] }>>(new Map());

  // Lightweight sim buffer
  const simDigitsRef = useRef<number[]>([]);
  const simQuoteRef = useRef<number>(market.seed);

  const setDerivToken = useCallback((tok: string) => {
    setDerivTokenState(tok);
    localStorage.setItem('tac_deriv_api_token', tok);
  }, []);

  const setDerivAppId = useCallback((id: string) => {
    setDerivAppIdState(id);
    localStorage.setItem('tac_deriv_app_id', id);
  }, []);

  const setDerivEndpointPref = useCallback((pref: DerivEndpointPreference) => {
    setDerivEndpointPrefState(pref);
    localStorage.setItem('tac_deriv_endpoint_pref', pref);
  }, []);

  const clearDerivError = useCallback(() => {
    setDerivError(null);
  }, []);

  const updateConfig = useCallback((patch: Partial<AutoTraderConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem('tac_bot_config_v2', JSON.stringify(next));
      return next;
    });
  }, []);

  const commitStats = useCallback((newStats: BotStats) => {
    statsRef.current = newStats;
    setStats(newStats);
    localStorage.setItem('tac_bot_stats', JSON.stringify(newStats));
  }, []);

  const commitHistory = useCallback((newHistory: ExecutedTrade[]) => {
    const trimmed = newHistory.slice(0, 100);
    historyRef.current = trimmed;
    setHistory(trimmed);
    localStorage.setItem('tac_bot_history', JSON.stringify(trimmed));
  }, []);

  const clearPendingOrderTimers = useCallback(() => {
    if (pendingDerivBatchRef.current?.pollTimer) {
      clearTimeout(pendingDerivBatchRef.current.pollTimer);
    }
    if (pendingDerivBatchRef.current?.releaseTimer) {
      clearTimeout(pendingDerivBatchRef.current.releaseTimer);
    }
  }, []);

  // Wire Deriv API callbacks once
  useEffect(() => {
    const unsubStatus = derivApi.subscribeStatus(setDerivStatus);
    const unsubAccount = derivApi.subscribeAccount(setDerivAccount);
    const unsubOptionsAccounts = derivApi.subscribeOptionsAccounts(setDerivOptionsAccounts);
    const unsubMode = derivApi.subscribeMode(setDerivApiMode);
    const unsubError = derivApi.subscribeError(setDerivError);
    const unsubEndpoint = derivApi.subscribeEndpoint(setDerivEndpoint);

    return () => {
      unsubStatus();
      unsubAccount();
      unsubOptionsAccounts();
      unsubMode();
      unsubError();
      unsubEndpoint();
    };
  }, []);

  const connectDeriv = useCallback(
    (
      tokenOverride?: string,
      appIdOverride?: string,
      endpointOverride?: DerivEndpointPreference
    ) => {
      const targetToken = (tokenOverride !== undefined ? tokenOverride : derivToken).trim();
      const targetAppId = (appIdOverride !== undefined ? appIdOverride : derivAppId).trim() || '1089';
      const targetEndpoint = endpointOverride !== undefined ? endpointOverride : derivEndpointPref;

      setDerivToken(targetToken);
      setDerivAppId(targetAppId);
      setDerivEndpointPref(targetEndpoint);
      setDerivError(null);
      derivApi.connect(targetToken, targetAppId, targetEndpoint);
    },
    [derivToken, derivAppId, derivEndpointPref, setDerivToken, setDerivAppId, setDerivEndpointPref]
  );

  const switchDerivAccount = useCallback((accountId: string) => {
    setDerivError(null);
    derivApi.switchOptionsAccount(accountId);
  }, []);

  const disconnectDeriv = useCallback(() => {
    clearPendingOrderTimers();
    pendingDerivBatchRef.current = null;
    derivApi.disconnect();
  }, [clearPendingOrderTimers]);

  const startBot = useCallback(() => {
    if (executionMode === 'deriv_live' && derivStatus !== 'authorized') {
      setStatusMessage('Cannot start: Deriv API is not connected or authorized.');
      return;
    }

    setIsRunning(true);
    setHaltReason(null);
    setBotState('ANALYZING');
    setStatusMessage('Bot running: Scanning market ticks for high-confidence pattern entries…');
    cooldownCounterRef.current = 0;
  }, [executionMode, derivStatus]);

  const pauseBot = useCallback(() => {
    setIsRunning(false);
    clearPendingOrderTimers();
    pendingDerivBatchRef.current = null;
    activeBatchRef.current = null;
    setBotState('IDLE');
    setStatusMessage('Auto-Trader paused.');
  }, [clearPendingOrderTimers]);

  const resetStats = useCallback(() => {
    commitStats(INITIAL_STATS);
    currentStakeRef.current = config.baseStake;
  }, [commitStats, config.baseStake]);

  const clearHistory = useCallback(() => {
    commitHistory([]);
    setLastExecutedTrade(null);
    setLastExecutedBatch([]);
  }, [commitHistory]);

  const rotateToNextMarket = useCallback(() => {
    if (!configRef.current.autoRotateMarkets) return;
    const allCodes =
      configRef.current.strategy === 'matches_only' ||
      configRef.current.strategy === 'matches_triple'
        ? MATCHES_PRIORITY_MARKETS
        : MARKETS.map((m) => m.code);
    const nextCode = pickNextMarket(marketCodeRef.current, allCodes, statsRef.current.totalTrades);
    if (nextCode !== marketCodeRef.current) {
      idleTicksOnMarketRef.current = 0;
      setMarketCode(nextCode);
    }
  }, [setMarketCode]);

  // Lightweight simulation tick loop — ONLY active when simulation && isRunning
  useEffect(() => {
    if (executionMode !== 'simulation' || !isRunning) return;

    const seeded = generateSimSeed(market.seed, market.decimals);
    simDigitsRef.current = seeded.digits;
    simQuoteRef.current = seeded.quote;
    setSimTickCount((c) => c + 1);

    const intervalMs = market.fast ? 950 : 1400;
    const step = 8e-5 * market.seed;

    const timer = setInterval(() => {
      const nextRaw = Math.max(0.01, simQuoteRef.current + (Math.random() - 0.5) * step * 12);
      const formatted = Number(nextRaw.toFixed(market.decimals));
      simQuoteRef.current = formatted;
      simDigitsRef.current = [...simDigitsRef.current, extractLastDigit(formatted, market.decimals)].slice(-250);
      setSimTickCount((c) => c + 1);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [executionMode, isRunning, market.code, market.seed, market.fast, market.decimals]);

  // Subscribe to real Deriv ticks + history when live & authorized, with cache + watchdog
  useEffect(() => {
    if (executionMode !== 'deriv_live' || derivStatus !== 'authorized') {
      derivDigitsRef.current = [];
      derivQuotesRef.current = [];
      derivQuoteRef.current = 0;
      setDerivLiveStream(null);
      return;
    }

    const activeCode = market.code;
    derivPipSizeRef.current = market.decimals;
    const cached = derivCacheRef.current.get(activeCode);
    if (cached && cached.digits.length > 0) {
      derivDigitsRef.current = cached.digits;
      derivQuotesRef.current = cached.quotes;
      derivQuoteRef.current = cached.quotes[cached.quotes.length - 1] || 0;
      setDerivLiveStream({
        quote: derivQuoteRef.current,
        history: cached.quotes.slice(-60),
        digits: cached.digits,
        latest: cached.digits[cached.digits.length - 1] ?? null,
        tickCount: cached.digits.length,
        rate: market.fast ? 1.0 : 0.5,
      });
      setDerivTickCount((c) => c + 1);
    } else {
      derivDigitsRef.current = [];
      derivQuotesRef.current = [];
      derivQuoteRef.current = 0;
      setDerivLiveStream(null);
    }

    derivApi.subscribeTicks(activeCode);

    const updateLiveSnapshot = (quotes: number[], digits: number[]) => {
      derivCacheRef.current.set(activeCode, { digits, quotes });
      setDerivLiveStream({
        quote: quotes[quotes.length - 1] || 0,
        history: quotes.slice(-60),
        digits,
        latest: digits.length ? digits[digits.length - 1] : null,
        tickCount: digits.length,
        rate: market.fast ? 1.0 : 0.5,
      });
    };

    const unsubHistory = derivApi.subscribeHistory((hist) => {
      if (!hist.symbol || hist.symbol === activeCode) {
        if (typeof hist.pipSize === 'number') {
          derivPipSizeRef.current = hist.pipSize;
        }
        const dec = typeof hist.pipSize === 'number' ? hist.pipSize : derivPipSizeRef.current;
        const prices = hist.prices.slice(-250);
        const digits = prices.map((p) => extractLastDigit(p, dec));
        derivDigitsRef.current = digits;
        derivQuotesRef.current = prices;
        if (prices.length > 0) {
          derivQuoteRef.current = prices[prices.length - 1];
        }
        updateLiveSnapshot(prices, digits);
        setDerivTickCount((c) => c + 1);
      }
    });

    const unsubTick = derivApi.subscribeTick((tick) => {
      if (tick.symbol === activeCode) {
        if (typeof tick.pipSize === 'number') {
          derivPipSizeRef.current = tick.pipSize;
        }
        const dec = typeof tick.pipSize === 'number' ? tick.pipSize : derivPipSizeRef.current;
        derivQuoteRef.current = tick.quote;
        const digit = extractLastDigit(tick.quote, dec);
        const nextDigits = [...derivDigitsRef.current, digit].slice(-250);
        const nextQuotes = [...derivQuotesRef.current, tick.quote].slice(-250);
        derivDigitsRef.current = nextDigits;
        derivQuotesRef.current = nextQuotes;
        updateLiveSnapshot(nextQuotes, nextDigits);
        setDerivTickCount((c) => c + 1);
      }
    });

    // Watchdog: retry subscription if ticks_history is slow, or rotate so bot never stalls at 0/12
    const retryTimer = setTimeout(() => {
      if (marketCodeRef.current === activeCode && derivDigitsRef.current.length < 12) {
        derivApi.subscribeTicks(activeCode);
      }
    }, 2500);

    const rotateTimer = setTimeout(() => {
      if (
        marketCodeRef.current === activeCode &&
        derivDigitsRef.current.length < 12 &&
        isRunningRef.current &&
        configRef.current.autoRotateMarkets
      ) {
        setStatusMessage(`Tick feed slow on ${activeCode}. Switching to next market…`);
        rotateToNextMarket();
      }
    }, 6500);

    return () => {
      clearTimeout(retryTimer);
      clearTimeout(rotateTimer);
      unsubHistory();
      unsubTick();
    };
  }, [executionMode, derivStatus, market.code, market.fast, rotateToNextMarket]);

  const finalizeDerivBatch = useCallback(
    (
      batch: NonNullable<typeof pendingDerivBatchRef.current>,
      partialTimeout: boolean = false
    ) => {
      if (pendingDerivBatchRef.current !== batch) return;
      clearPendingOrderTimers();
      pendingDerivBatchRef.current = null;

      const batchTrades = Array.from(batch.settledByContractId.values());
      if (batchTrades.length === 0) {
        setStatusMessage(
          `Contract settlement delayed on ${batch.marketCode}; resuming scan…`
        );
        setBotState('ANALYZING');
        rotateToNextMarket();
        return;
      }

      const currentBal = derivAccountRef.current?.balance || 0;
      const lastSigType = batchTrades[0].contractType;
      lastContractTypeRef.current = lastSigType;

      const leadTrade = batchTrades.find((t) => t.won) || batchTrades[0];
      setLastExecutedTrade(leadTrade);
      setLastExecutedBatch(batchTrades);
      commitHistory([...batchTrades, ...historyRef.current]);
      const nextStats = updateBotStatsForBatch(statsRef.current, batchTrades, currentBal);
      commitStats(nextStats);

      const batchProfit = Number(batchTrades.reduce((s, t) => s + t.profit, 0).toFixed(2));
      const batchWon = batchProfit > 0;
      const wins = batchTrades.filter((t) => t.won).length;
      const losses = batchTrades.length - wins;

      currentStakeRef.current = calculateNextStake(
        configRef.current.baseStake,
        batch.stakePerTrade,
        batchWon ? 'WON' : 'LOST',
        configRef.current.moneyManagement,
        configRef.current.martingaleMultiplier,
        configRef.current.maxStake
      );

      const postRisk = checkRiskLimits(nextStats, configRef.current);
      if (postRisk.shouldStop) {
        setIsRunning(false);
        setBotState('HALTED');
        setHaltReason(postRisk.reason || 'Risk threshold reached.');
        setStatusMessage(postRisk.reason || 'Risk limit reached.');
        return;
      }

      cooldownCounterRef.current = configRef.current.cooldownTicks;
      setBotState(cooldownCounterRef.current > 0 ? 'COOLDOWN' : 'ANALYZING');

      if (batchTrades.length > 1) {
        const hitTrade = batchTrades.find((t) => t.won);
        const prefix = partialTimeout ? `(${batchTrades.length}/${batch.expectedCount} settled) ` : '';
        setStatusMessage(
          `[${batch.marketCode}] ${prefix}3-Digit Match Basket: ${
            hitTrade
              ? `HIT Digit ${hitTrade.barrier}! (${wins}W / ${losses}L) • Net +$${batchProfit.toFixed(2)}`
              : `Missed (${wins}W / ${losses}L, exit ${leadTrade.exitDigit}) • Net -$${Math.abs(batchProfit).toFixed(2)}`
          }. Next stake: $${currentStakeRef.current.toFixed(2)}/digit.`
        );
      } else {
        setStatusMessage(
          `[${leadTrade.marketCode}] Deriv ${leadTrade.contractType} settled: ${
            leadTrade.won
              ? 'WON (+$' + leadTrade.profit.toFixed(2) + ')'
              : 'LOST (-$' + leadTrade.stake.toFixed(2) + ')'
          }. Next stake: $${currentStakeRef.current.toFixed(2)}.`
        );
      }

      rotateToNextMarket();
    },
    [clearPendingOrderTimers, commitHistory, commitStats, rotateToNextMarket]
  );

  // Autonomous Trading Loop reacting to active stream ticks
  useEffect(() => {
    if (!isRunningRef.current) return;

    // Check risk limits first
    const risk = checkRiskLimits(statsRef.current, configRef.current);
    if (risk.shouldStop) {
      setIsRunning(false);
      setBotState('HALTED');
      setHaltReason(risk.reason || 'Risk threshold reached.');
      setStatusMessage(risk.reason || 'Risk limit reached.');
      return;
    }

    // If waiting for a live Deriv API contract/basket to settle, don't place another order
    if (executionMode === 'deriv_live' && pendingDerivBatchRef.current) {
      setBotState('WAITING_RESULT');
      return;
    }

    // If an active trade or 3-digit basket is in progress in simulation mode
    if (activeBatchRef.current) {
      activeBatchRef.current.ticksElapsed += 1;
      const { batchId, ticksElapsed, targetTickCount, entryQuote, signals, stakePerTrade } =
        activeBatchRef.current;

      if (ticksElapsed >= targetTickCount) {
        const currentQuote = simQuoteRef.current;
        const exitDigit = extractLastDigit(currentQuote, market.decimals);
        const outcomes = signals.map((sig) =>
          resolveContractOutcome(sig.contractType, sig.barrier, stakePerTrade, currentQuote, market.decimals)
        );
        const totalBatchProfit = Number(outcomes.reduce((sum, r) => sum + r.profit, 0).toFixed(2));
        const newBal = Number((simBalanceRef.current + totalBatchProfit).toFixed(2));
        simBalanceRef.current = newBal;
        setSimulatedBalance(newBal);
        localStorage.setItem('tac_sim_balance', String(newBal));

        const now = Date.now();
        const batchRecords: ExecutedTrade[] = signals.map((sig, idx) => {
          const result = outcomes[idx];
          return {
            id: `sim_${now}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
            timestamp: now,
            marketCode: market.code,
            contractType: sig.contractType,
            side: sig.side,
            barrier: sig.barrier,
            duration: targetTickCount,
            stake: stakePerTrade,
            payout: result.payout,
            profit: result.profit,
            won: result.won,
            entryQuote,
            exitQuote: currentQuote,
            exitDigit,
            balanceAfter: newBal,
            isSimulated: true,
            batchId: signals.length > 1 ? batchId : undefined,
            batchSize: signals.length > 1 ? signals.length : undefined,
          };
        });

        const leadRecord = batchRecords.find((t) => t.won) || batchRecords[0];
        setLastExecutedTrade(leadRecord);
        setLastExecutedBatch(batchRecords);
        commitHistory([...batchRecords, ...historyRef.current]);
        const nextStats = updateBotStatsForBatch(statsRef.current, batchRecords, newBal);
        commitStats(nextStats);

        const batchWon = totalBatchProfit > 0;
        currentStakeRef.current = calculateNextStake(
          configRef.current.baseStake,
          stakePerTrade,
          batchWon ? 'WON' : 'LOST',
          configRef.current.moneyManagement,
          configRef.current.martingaleMultiplier,
          configRef.current.maxStake
        );

        lastContractTypeRef.current = signals[0].contractType;
        activeBatchRef.current = null;

        const postRisk = checkRiskLimits(nextStats, configRef.current);
        if (postRisk.shouldStop) {
          setIsRunning(false);
          setBotState('HALTED');
          setHaltReason(postRisk.reason || 'Risk threshold reached.');
          setStatusMessage(postRisk.reason || 'Risk limit reached.');
          return;
        }

        cooldownCounterRef.current = configRef.current.cooldownTicks;
        setBotState(cooldownCounterRef.current > 0 ? 'COOLDOWN' : 'ANALYZING');

        if (batchRecords.length > 1) {
          const wins = batchRecords.filter((t) => t.won).length;
          const losses = batchRecords.length - wins;
          const hitTrade = batchRecords.find((t) => t.won);
          setStatusMessage(
            `[${market.code}] 3-Digit Match Basket: ${
              hitTrade
                ? `HIT Digit ${hitTrade.barrier}! (${wins}W / ${losses}L) • Net +$${totalBatchProfit.toFixed(2)}`
                : `Missed (${wins}W / ${losses}L, exit ${exitDigit}) • Net -$${Math.abs(totalBatchProfit).toFixed(2)}`
            }. Next stake: $${currentStakeRef.current.toFixed(2)}/digit.`
          );
        } else {
          setStatusMessage(
            `[${market.code}] ${leadRecord.contractType} finished: ${
              leadRecord.won
                ? 'WON (+$' + leadRecord.profit.toFixed(2) + ')'
                : 'LOST (-$' + stakePerTrade.toFixed(2) + ')'
            }. Next stake: $${currentStakeRef.current.toFixed(2)}.`
          );
        }

        rotateToNextMarket();
      } else {
        const label =
          signals.length > 1
            ? `3-Digit Match [${signals.map((s) => s.barrier).join(', ')}]`
            : signals[0].contractType;
        setStatusMessage(
          `Awaiting ${label} outcome on ${market.code}… Tick ${ticksElapsed} of ${targetTickCount}`
        );
      }
      return;
    }

    // Cooldown decrement
    if (cooldownCounterRef.current > 0) {
      cooldownCounterRef.current -= 1;
      setBotState('COOLDOWN');
      setStatusMessage(
        `Cooldown delay active: scanning ${market.code} (${cooldownCounterRef.current + 1} ticks)…`
      );
      return;
    }

    if (executionMode === 'deriv_live' && derivDigitsRef.current.length < 12) {
      setBotState('ANALYZING');
      setStatusMessage(
        `Loading live Deriv ticks for ${market.code} (${derivDigitsRef.current.length}/12)…`
      );
      return;
    }

    const evalDigits = executionMode === 'deriv_live' ? derivDigitsRef.current : simDigitsRef.current;
    const evalQuote = executionMode === 'deriv_live' ? derivQuoteRef.current : simQuoteRef.current;

    setBotState('ANALYZING');
    if (evalDigits.length >= 12) {
      setMatchDiagnostics(analyzeMatchSetup(evalDigits, configRef.current.baseStake));
      setMatchBasketDiagnostics(analyzeMatchBasketSetup(evalDigits, configRef.current.baseStake, 3));
    } else {
      setMatchDiagnostics(null);
      setMatchBasketDiagnostics(null);
    }

    const signals = evaluateAutoSignalBatch(
      configRef.current,
      evalDigits,
      evalQuote,
      lastContractTypeRef.current,
      statsRef.current.totalTrades
    );
    setActiveSignals(signals);
    setActiveSignal(signals[0] ?? null);

    if (signals.length > 0 && isRunningRef.current) {
      idleTicksOnMarketRef.current = 0;
      const stakeToUse = currentStakeRef.current;
      const totalRequiredStake = Number((stakeToUse * signals.length).toFixed(2));
      const availableBal =
        executionMode === 'simulation'
          ? simBalanceRef.current
          : (derivAccountRef.current?.balance ?? 0);

      if (availableBal < totalRequiredStake) {
        setIsRunning(false);
        setBotState('HALTED');
        const reason = `Insufficient balance ($${availableBal.toFixed(2)}) for ${signals.length}x $${stakeToUse.toFixed(2)} ($${totalRequiredStake.toFixed(2)} total).`;
        setHaltReason(reason);
        setStatusMessage(reason);
        return;
      }

      const batchId = `b_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      setBotState('PLACING_TRADE');
      if (signals.length > 1) {
        const digitsLabel = signals.map((s) => s.barrier).join(', ');
        setStatusMessage(
          `[${market.code}] Top-3 Match Signal [${digitsLabel}]! Placing 3 instant DIGITMATCH trades @ $${stakeToUse.toFixed(2)} each ($${totalRequiredStake.toFixed(2)} total)…`
        );
      } else {
        setStatusMessage(
          `[${market.code}] Signal found (${signals[0].contractType}): ${signals[0].reason} Submitting $${stakeToUse.toFixed(2)}…`
        );
      }

      if (executionMode === 'simulation') {
        activeBatchRef.current = {
          batchId,
          entryQuote: evalQuote,
          targetTickCount: configRef.current.duration,
          ticksElapsed: 0,
          signals,
          stakePerTrade: stakeToUse,
        };
        setBotState('WAITING_RESULT');
      } else if (executionMode === 'deriv_live' && derivStatus === 'authorized') {
        const orderMarket = market.code;
        const batch: NonNullable<typeof pendingDerivBatchRef.current> = {
          batchId,
          marketCode: orderMarket,
          expectedCount: signals.length,
          allSubmitted: false,
          stakePerTrade: stakeToUse,
          entryQuote: evalQuote,
          ordersByContractId: new Map<string | number, { signal: TradeSignal; stake: number }>(),
          settledByContractId: new Map<string | number, ExecutedTrade>(),
          earlySettledCache: new Map<string | number, DerivOpenContract>(),
        };
        pendingDerivBatchRef.current = batch;

        const exitDec = marketByCode(orderMarket).decimals;

        const orderPromises = signals.map((sig) => {
          const barrierParam =
            sig.contractType === 'DIGITEVEN' || sig.contractType === 'DIGITODD'
              ? undefined
              : sig.barrier;
          return derivApi
            .buyContract({
              contractType: sig.contractType,
              symbol: orderMarket,
              amount: stakeToUse,
              duration: configRef.current.duration,
              barrier: barrierParam,
            })
            .then((contract) => {
              if (pendingDerivBatchRef.current !== batch) return contract;
              batch.ordersByContractId.set(contract.contractId, {
                signal: sig,
                stake: stakeToUse,
              });

              const early = batch.earlySettledCache.get(contract.contractId);
              if (early) {
                batch.earlySettledCache.delete(contract.contractId);
                const won = early.status === 'won';
                batch.settledByContractId.set(contract.contractId, {
                  id: `deriv_${early.contractId}`,
                  timestamp: Date.now(),
                  marketCode: orderMarket,
                  contractType: sig.contractType,
                  side: sig.side,
                  barrier: sig.barrier,
                  duration: configRef.current.duration,
                  stake: early.buyPrice || stakeToUse,
                  payout: early.payout,
                  profit: early.profit,
                  won,
                  entryQuote: evalQuote,
                  exitQuote: early.exitTick || 0,
                  exitDigit: extractLastDigit(early.exitTick || 0, exitDec),
                  balanceAfter: derivAccountRef.current?.balance || 0,
                  derivContractId: early.contractId,
                  isSimulated: false,
                  batchId: signals.length > 1 ? batchId : undefined,
                  batchSize: signals.length > 1 ? signals.length : undefined,
                });
              }

              return contract;
            });
        });

        Promise.allSettled(orderPromises).then((results) => {
          if (pendingDerivBatchRef.current !== batch) return;

          const fulfilled = results.filter(
            (r): r is PromiseFulfilledResult<DerivOpenContract> => r.status === 'fulfilled'
          );
          const firstRejected = results.find(
            (r): r is PromiseRejectedResult => r.status === 'rejected'
          );

          if (fulfilled.length === 0) {
            clearPendingOrderTimers();
            pendingDerivBatchRef.current = null;
            const errMsg = firstRejected?.reason?.message || 'Unknown Deriv API rejection';
            setStatusMessage(`Order rejected by Deriv: ${errMsg}`);
            cooldownCounterRef.current = 1;
            setBotState('COOLDOWN');
            rotateToNextMarket();
            return;
          }

          batch.expectedCount = fulfilled.length;
          batch.allSubmitted = true;

          // Update batchSize on any early-settled trades if partial fill occurred
          if (batch.settledByContractId.size >= batch.expectedCount) {
            finalizeDerivBatch(batch);
            return;
          }

          setBotState('WAITING_RESULT');
          const activeBarriers = fulfilled
            .map((r) => batch.ordersByContractId.get(r.value.contractId)?.signal.barrier)
            .filter((b) => b !== undefined)
            .join(', ');
          setStatusMessage(
            fulfilled.length > 1
              ? `[${orderMarket}] ${fulfilled.length}x instant DIGITMATCH contracts live (Digits ${activeBarriers}). Monitoring…`
              : `[${orderMarket}] Deriv ${signals[0].contractType} #${fulfilled[0].value.contractId} active. Monitoring…`
          );

          const expectedSettleMs = (configRef.current.duration * 2 + 6) * 1000;
          batch.pollTimer = setTimeout(() => {
            if (pendingDerivBatchRef.current !== batch) return;
            batch.ordersByContractId.forEach((_meta, cid) => {
              if (!batch.settledByContractId.has(cid)) {
                derivApi.pollOpenContract(cid);
              }
            });
          }, expectedSettleMs);

          batch.releaseTimer = setTimeout(() => {
            if (pendingDerivBatchRef.current === batch) {
              finalizeDerivBatch(batch, true);
            }
          }, expectedSettleMs + 10000);
        });
      }
    } else if (configRef.current.autoRotateMarkets) {
      idleTicksOnMarketRef.current += 1;
      const idleThreshold =
        configRef.current.strategy === 'matches_only' ||
        configRef.current.strategy === 'matches_triple'
          ? 2
          : 3;
      if (idleTicksOnMarketRef.current >= idleThreshold) {
        setStatusMessage(
          `No edge >= ${configRef.current.minConfidence}% on ${market.code}. Rotating market…`
        );
        rotateToNextMarket();
      }
    }
  }, [
    simTickCount,
    derivTickCount,
    market.code,
    market.decimals,
    executionMode,
    derivStatus,
    rotateToNextMarket,
    commitHistory,
    commitStats,
    clearPendingOrderTimers,
    finalizeDerivBatch,
  ]);

  // Listen for Deriv live contract settlement cleanly without tearing down on market/balance changes
  useEffect(() => {
    if (executionMode !== 'deriv_live') return;

    const unsubContract = derivApi.subscribeContract((contract: DerivOpenContract) => {
      if (contract.isSold && (contract.status === 'won' || contract.status === 'lost')) {
        const batch = pendingDerivBatchRef.current;
        if (!batch) return;

        const orderMeta = batch.ordersByContractId.get(contract.contractId);
        if (!orderMeta) {
          batch.earlySettledCache.set(contract.contractId, contract);
          return;
        }

        if (batch.settledByContractId.has(contract.contractId)) {
          return;
        }

        const won = contract.status === 'won';
        const exitDec = marketByCode(batch.marketCode).decimals;
        const currentBal = derivAccountRef.current?.balance || 0;

        const tradeRecord: ExecutedTrade = {
          id: `deriv_${contract.contractId}`,
          timestamp: Date.now(),
          marketCode: batch.marketCode,
          contractType: orderMeta.signal.contractType,
          side: orderMeta.signal.side,
          barrier: orderMeta.signal.barrier,
          duration: configRef.current.duration,
          stake: contract.buyPrice || orderMeta.stake,
          payout: contract.payout,
          profit: contract.profit,
          won,
          entryQuote: batch.entryQuote,
          exitQuote: contract.exitTick || 0,
          exitDigit: extractLastDigit(contract.exitTick || 0, exitDec),
          balanceAfter: currentBal,
          derivContractId: contract.contractId,
          isSimulated: false,
          batchId: batch.expectedCount > 1 ? batch.batchId : undefined,
          batchSize: batch.expectedCount > 1 ? batch.expectedCount : undefined,
        };

        batch.settledByContractId.set(contract.contractId, tradeRecord);

        if (batch.allSubmitted && batch.settledByContractId.size >= batch.expectedCount) {
          finalizeDerivBatch(batch);
        }
      }
    });

    return () => unsubContract();
  }, [executionMode, finalizeDerivBatch]);

  const activeBalance = executionMode === 'simulation' ? simulatedBalance : (derivAccount?.balance ?? 0);

  const contextValue = useMemo<AutoTraderContextValue>(
    () => ({
      executionMode,
      setExecutionMode,
      derivStatus,
      derivAccount,
      derivOptionsAccounts,
      derivApiMode,
      derivError,
      derivEndpoint,
      derivEndpointPref,
      derivToken,
      derivAppId,
      derivLiveStream,
      setDerivToken,
      setDerivAppId,
      setDerivEndpointPref,
      clearDerivError,
      connectDeriv,
      switchDerivAccount,
      disconnectDeriv,
      isRunning,
      botState,
      statusMessage,
      haltReason,
      startBot,
      pauseBot,
      resetStats,
      clearHistory,
      config,
      updateConfig,
      simulatedBalance,
      activeBalance,
      stats,
      history,
      activeSignal,
      activeSignals,
      matchDiagnostics,
      matchBasketDiagnostics,
      lastExecutedTrade,
      lastExecutedBatch,
    }),
    [
      executionMode,
      derivStatus,
      derivAccount,
      derivOptionsAccounts,
      derivApiMode,
      derivError,
      derivEndpoint,
      derivEndpointPref,
      derivToken,
      derivAppId,
      derivLiveStream,
      setDerivToken,
      setDerivAppId,
      setDerivEndpointPref,
      clearDerivError,
      connectDeriv,
      switchDerivAccount,
      disconnectDeriv,
      isRunning,
      botState,
      statusMessage,
      haltReason,
      startBot,
      pauseBot,
      resetStats,
      clearHistory,
      config,
      updateConfig,
      simulatedBalance,
      activeBalance,
      stats,
      history,
      activeSignal,
      activeSignals,
      matchDiagnostics,
      matchBasketDiagnostics,
      lastExecutedTrade,
      lastExecutedBatch,
    ]
  );

  return <AutoTraderContext.Provider value={contextValue}>{children}</AutoTraderContext.Provider>;
}

export function useAutoTrader(): AutoTraderContextValue {
  const ctx = useContext(AutoTraderContext);
  if (!ctx) {
    throw new Error('useAutoTrader must be used within an AutoTraderProvider');
  }
  return ctx;
}
