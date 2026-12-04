/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { useAutoTrader } from '../context/AutoTraderContext.tsx';
import { useMarket } from '../context/MarketContext.tsx';
import {
  RobotIcon,
  PlayIcon,
  PauseIcon,
  TrashIcon,
  ExternalLinkIcon,
  ShieldIcon,
  TrophyIcon,
  BoltIcon,
  RefreshIcon,
  ClockIcon,
  CheckIcon,
} from '../components/icons.tsx';
import { Panel, Pill, Dot, Field, MarketSelect } from '../components/ui.tsx';
import { LiveTickFeed } from '../components/LiveTickFeed.tsx';
import { DURATIONS, useTickStream } from '../utils/marketEngine.ts';
import { analyzeMatchSetup, analyzeMatchBasketSetup } from '../utils/autoTraderLogic.ts';
import { DERIV_WS_HOSTS, DerivEndpointPreference } from '../services/derivApi.ts';

export function AutoTraderView() {
  const { market, setMarketCode } = useMarket();
  const {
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
    activeBalance,
    stats,
    history,
    activeSignal,
    activeSignals,
    matchDiagnostics,
    matchBasketDiagnostics,
    lastExecutedTrade,
    lastExecutedBatch,
  } = useAutoTrader();

  const isLiveAuthorized = executionMode === 'deriv_live' && derivStatus === 'authorized';
  const stream = useTickStream(market, !isLiveAuthorized);
  const displayedStream = isLiveAuthorized && derivLiveStream ? derivLiveStream : stream;

  const [tokenInput, setTokenInput] = useState<string>(derivToken);
  const [appIdInput, setAppIdInput] = useState<string>(derivAppId);
  const [endpointPrefInput, setEndpointPrefInput] = useState<DerivEndpointPreference>(derivEndpointPref);
  const [showToken, setShowToken] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'controls' | 'history' | 'settings'>('controls');

  const handleSaveAndConnect = () => {
    connectDeriv(tokenInput, appIdInput, endpointPrefInput);
  };

  const exportHistoryCSV = () => {
    if (!history.length) return;
    const headers = ['Time', 'Market', 'Type', 'Side', 'Barrier', 'Stake', 'Payout', 'Profit', 'Result', 'Balance'];
    const rows = history.map((t) => [
      new Date(t.timestamp).toLocaleTimeString(),
      t.marketCode,
      t.contractType,
      t.side,
      t.barrier,
      t.stake.toFixed(2),
      t.payout.toFixed(2),
      t.profit.toFixed(2),
      t.won ? 'WON' : 'LOST',
      t.balanceAfter.toFixed(2),
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `deriv_autotrades_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-brand/10 text-brand">
            <RobotIcon className="h-7 w-7" animated={isRunning} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="tac-title">Deriv Auto-Trader</h1>
              {isRunning ? (
                <Pill tone="bull" className="animate-pulse">
                  <Dot />
                  BOT {botState}
                </Pill>
              ) : (
                <Pill tone="solid">BOT IDLE</Pill>
              )}
              {executionMode === 'simulation' ? (
                <Pill tone="solid">Paper Trading Sandbox</Pill>
              ) : (
                <Pill
                  tone={
                    derivStatus === 'authorized'
                      ? 'bull'
                      : derivStatus === 'connecting' || derivStatus === 'connected'
                      ? 'warn'
                      : 'bear'
                  }
                >
                  {derivStatus === 'authorized'
                    ? `${derivAccount?.isVirtual ? 'Demo' : 'Real'} Account: ${derivAccount?.loginid}`
                    : derivStatus === 'connecting'
                    ? 'Connecting to Deriv…'
                    : derivStatus === 'connected'
                    ? 'Authorizing Deriv…'
                    : derivStatus === 'error'
                    ? 'Deriv Connection Error'
                    : 'Deriv Disconnected'}
                </Pill>
              )}
            </div>
            <p className="tac-sub mt-1">
              Automated execution engine powered by real-time statistical skew analysis & Deriv WebSocket API.
            </p>
          </div>
        </div>

        {/* Master Start / Pause Controls */}
        <div className="flex items-center gap-3">
          {isRunning ? (
            <button
              type="button"
              data-testid="bot-toggle-btn"
              onClick={pauseBot}
              className="flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-3 text-[14px] font-bold text-white shadow-md hover:bg-amber-700 transition"
            >
              <PauseIcon width={18} height={18} />
              <span>Pause Auto-Trader</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="bot-toggle-btn"
              onClick={startBot}
              className="flex items-center gap-2 rounded-xl bg-brand px-6 py-3 text-[14px] font-bold text-ink shadow-md hover:bg-brand-deep transition"
            >
              <PlayIcon width={18} height={18} />
              <span>Start Auto-Trader</span>
            </button>
          )}

          <div className="rounded-xl border border-line bg-surface px-4 py-2 text-right">
            <p className="tac-small text-[11px]">Bankroll</p>
            <p className="font-mono text-[16px] font-bold text-ink">
              ${activeBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
              <span className="text-[12px] font-normal text-ink-3">
                {executionMode === 'simulation' ? 'USD (Sim)' : derivAccount?.currency || 'USD'}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Live System Status Banner */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 ${
          haltReason
            ? 'border-red-300 bg-red-50 text-red-900'
            : isRunning
            ? 'border-brand/30 bg-brand/5 text-ink'
            : 'border-line bg-surface-sunk text-ink-2'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`h-2.5 w-2.5 rounded-full flex-none ${
              haltReason ? 'bg-red-500' : isRunning ? 'bg-emerald-500 animate-ping' : 'bg-ink-3'
            }`}
          />
          <p className="text-[13.5px] font-medium">
            <span className="font-semibold text-ink">Status:</span> {haltReason ? haltReason : statusMessage}
          </p>
        </div>

        {haltReason && (
          <button
            type="button"
            onClick={startBot}
            className="flex-none rounded-lg bg-red-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-red-700"
          >
            Acknowledge & Resume
          </button>
        )}
      </div>

      {/* KPI Metric Summary Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <Panel className="p-3.5">
          <p className="tac-small">Total Trades</p>
          <p className="mt-1 font-mono text-[20px] font-bold text-ink">{stats.totalTrades}</p>
          <p className="text-[11px] text-ink-3 mt-0.5">
            {stats.wonTrades}W / {stats.lostTrades}L
          </p>
        </Panel>

        <Panel className="p-3.5">
          <p className="tac-small">Win Rate</p>
          <div className="mt-1 flex items-baseline gap-1.5">
            <p className="font-mono text-[20px] font-bold text-ink">{stats.winRate}%</p>
          </div>
          <div className="w-full bg-surface-sunk rounded-full h-1.5 mt-2">
            <div
              className={`h-1.5 rounded-full ${stats.winRate >= 70 ? 'bg-emerald-500' : 'bg-brand'}`}
              style={{ width: `${Math.min(100, stats.winRate)}%` }}
            />
          </div>
        </Panel>

        <Panel className="p-3.5">
          <p className="tac-small">Net Profit / Loss</p>
          <p
            className={`mt-1 font-mono text-[20px] font-bold ${
              stats.netProfit > 0 ? 'text-emerald-600' : stats.netProfit < 0 ? 'text-red-600' : 'text-ink'
            }`}
          >
            {stats.netProfit >= 0 ? `+$${stats.netProfit.toFixed(2)}` : `-$${Math.abs(stats.netProfit).toFixed(2)}`}
          </p>
          <p className="text-[11px] text-ink-3 mt-0.5">ROI on Session</p>
        </Panel>

        <Panel className="p-3.5">
          <p className="tac-small">Current Streak</p>
          <p className="mt-1 font-mono text-[20px] font-bold text-ink">
            {stats.currentStreak > 0
              ? `🔥 ${stats.currentStreak}W`
              : stats.currentStreak < 0
              ? `❄️ ${Math.abs(stats.currentStreak)}L`
              : '0'}
          </p>
          <p className="text-[11px] text-ink-3 mt-0.5">Best: {stats.maxWinStreak}W streak</p>
        </Panel>

        <Panel className="p-3.5">
          <p className="tac-small">Consecutive Losses</p>
          <p
            className={`mt-1 font-mono text-[20px] font-bold ${
              stats.consecutiveLosses >= config.maxConsecutiveLosses ? 'text-red-600' : 'text-ink'
            }`}
          >
            {stats.consecutiveLosses} / {config.maxConsecutiveLosses}
          </p>
          <p className="text-[11px] text-ink-3 mt-0.5">Stop threshold</p>
        </Panel>

        <Panel className="p-3.5">
          <p className="tac-small">Max Drawdown</p>
          <p className="mt-1 font-mono text-[20px] font-bold text-ink">${stats.maxDrawdown.toFixed(2)}</p>
          <p className="text-[11px] text-ink-3 mt-0.5">Peak: ${stats.peakBalance.toFixed(2)}</p>
        </Panel>
      </div>

      {/* Mode & Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        {/* Navigation Tabs */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('controls')}
            className={`rounded-lg px-4 py-2 text-[13px] font-semibold transition ${
              activeTab === 'controls' ? 'bg-ink text-white' : 'bg-surface text-ink-2 hover:bg-surface-sunk'
            }`}
          >
            Bot Strategy & Controls
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`rounded-lg px-4 py-2 text-[13px] font-semibold transition ${
              activeTab === 'history' ? 'bg-ink text-white' : 'bg-surface text-ink-2 hover:bg-surface-sunk'
            }`}
          >
            Trade History ({history.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`rounded-lg px-4 py-2 text-[13px] font-semibold transition ${
              activeTab === 'settings' ? 'bg-ink text-white' : 'bg-surface text-ink-2 hover:bg-surface-sunk'
            }`}
          >
            Deriv API Credentials
          </button>
        </div>

        {/* Live Deriv Mode vs Paper Sandbox toggle */}
        <div className="flex items-center gap-2 rounded-xl border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setExecutionMode('simulation')}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${
              executionMode === 'simulation' ? 'bg-brand text-ink shadow-xs' : 'text-ink-2 hover:text-ink'
            }`}
          >
            Paper Sandbox (Demo)
          </button>
          <button
            type="button"
            onClick={() => {
              setExecutionMode('deriv_live');
              if (derivStatus !== 'authorized') {
                setActiveTab('settings');
              }
            }}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition ${
              executionMode === 'deriv_live' ? 'bg-brand text-ink shadow-xs' : 'text-ink-2 hover:text-ink'
            }`}
          >
            Deriv API Live / Demo
          </button>
        </div>
      </div>

      {/* Prompt banner if in Deriv Live mode without active authorization */}
      {executionMode === 'deriv_live' && derivStatus !== 'authorized' && activeTab !== 'settings' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[13px] text-amber-950">
          <div>
            <p className="font-bold">Deriv API Not Authorized Yet</p>
            <p className="text-amber-900 mt-0.5">
              {derivError
                ? derivError
                : 'Paste your Deriv App ID and API Token in the credentials tab to authorize live/demo automated trading.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="flex-none rounded-lg bg-amber-600 px-4 py-2 text-[12px] font-bold text-white hover:bg-amber-700"
          >
            Enter App ID & Token →
          </button>
        </div>
      )}

      {/* TAB 1: BOT CONTROLS & LIVE RADAR */}
      {activeTab === 'controls' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left 2 Cols: Live Radar & Strategy Setup */}
          <div className="space-y-6 lg:col-span-2">
            {executionMode === 'deriv_live' && derivError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-3.5 text-[13px] text-red-900"
              >
                <div>
                  <span className="font-bold">Deriv API Notice:</span> {derivError}
                </div>
                <button
                  type="button"
                  onClick={clearDerivError}
                  className="flex-none rounded-md border border-red-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-red-800 hover:bg-red-100"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Live Market Quote & Ticks */}
            <LiveTickFeed market={market} stream={displayedStream} />

            {/* Live Autonomous Signal Radar */}
            <Panel className="p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <BoltIcon width={18} height={18} className="text-brand-deep" />
                  <h3 className="text-[15px] font-bold text-ink">Real-time Signal Radar</h3>
                </div>
                {activeSignals.length > 1 ? (
                  <Pill tone="bull">
                    <Dot /> 3-Digit Basket Active ({matchBasketDiagnostics?.basketConfidence ?? activeSignals[0].confidence}% Conf)
                  </Pill>
                ) : activeSignal ? (
                  <Pill tone="bull">
                    <Dot /> Signal Active ({activeSignal.confidence}% Conf)
                  </Pill>
                ) : (
                  <Pill tone="solid">Analyzing Ticks…</Pill>
                )}
              </div>

              {activeSignals.length > 1 ? (
                <div
                  data-testid="triple-match-signal-card"
                  className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-bold text-emerald-950">
                        3-Digit Instant DIGITMATCH Basket
                      </p>
                      <p className="text-[12px] text-emerald-800">
                        Places 3 simultaneous trades @ ${config.baseStake.toFixed(2)}/digit ($
                        {(config.baseStake * 3).toFixed(2)} total). Any 1 hit pays ~$
                        {(config.baseStake * 9).toFixed(2)} (+${(config.baseStake * 6).toFixed(2)} net).
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-emerald-700">Basket Confidence</p>
                      <p className="font-mono text-[18px] font-bold text-emerald-950">
                        {matchBasketDiagnostics?.basketConfidence ?? activeSignals[0].confidence}%
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {activeSignals.map((sig, idx) => (
                      <div
                        key={sig.barrier}
                        className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-white px-3 py-2"
                      >
                        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-emerald-600 font-mono text-[15px] font-bold text-white">
                          {sig.barrier}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-ink">Pick #{idx + 1}</p>
                          <p className="font-mono text-[12px] text-emerald-700 font-semibold">
                            {sig.confidence}% conf
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : activeSignal ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 font-mono text-[16px] font-bold text-white">
                        {activeSignal.barrier}
                      </span>
                      <div>
                        <p className="text-[14px] font-bold text-emerald-950">
                          {activeSignal.contractType} ({activeSignal.side.toUpperCase()})
                        </p>
                        <p className="text-[12px] text-emerald-800">{activeSignal.reason}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[12px] text-emerald-700">Estimated Win Edge</p>
                      <p className="font-mono text-[18px] font-bold text-emerald-950">{activeSignal.confidence}%</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-line bg-surface-sunk p-4 text-center">
                  <p className="text-[13px] text-ink-2">
                    {config.strategy === 'matches_triple'
                      ? `3-Digit Matches Basket Filter: Scanning top 3 highest-confidence digits across 19 markets (min ${config.minConfidence}% basket confidence)…`
                      : config.strategy === 'matches_only'
                      ? `Matches-Only Filter Active: Scanning dual-window surges, repeat clusters & interval timing across 19 markets (min ${config.minConfidence}% confidence)…`
                      : `Collecting tick sample and waiting for statistical skew to exceed ${config.minConfidence}% confidence threshold…`}
                  </p>
                </div>
              )}

              {/* Online LDP Multi-Analyzer Diagnostics strip in Matches-Only / Matches-Triple mode */}
              {config.strategy === 'matches_triple' &&
                (() => {
                  const basketDiag =
                    matchBasketDiagnostics ??
                    (displayedStream.digits.length >= 12
                      ? analyzeMatchBasketSetup(displayedStream.digits, config.baseStake, 3)
                      : null);
                  if (!basketDiag) return null;
                  const ready =
                    basketDiag.analysisMet && basketDiag.basketConfidence >= config.minConfidence;
                  return (
                    <div
                      data-testid="ldp-triple-match-diagnostics"
                      className="mt-3 rounded-xl border border-line bg-surface-sunk/60 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] font-bold text-ink">
                          Online LDP Top-3 Match Analyzer • {market.code}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            ready
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-surface text-ink-2 border border-line'
                          }`}
                        >
                          Basket {basketDiag.basketConfidence}% • {ready ? 'Qualified' : 'Filtering'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[12px]">
                        {basketDiag.candidates.map((cand, idx) => (
                          <div
                            key={cand.signal.barrier}
                            className="rounded-lg border border-line bg-surface px-2.5 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2">
                              <span className="grid h-7 w-7 place-items-center rounded-md bg-brand/15 font-mono font-bold text-ink">
                                {cand.signal.barrier}
                              </span>
                              <div>
                                <p className="text-[10.5px] text-ink-3">Rank #{idx + 1}</p>
                                <p className="font-mono font-bold text-ink">
                                  {cand.signal.confidence}% conf
                                </p>
                              </div>
                            </div>
                            <div className="text-right font-mono text-[11px] text-ink-2">
                              <p>{cand.microPercent.toFixed(0)}% / {cand.macroPercent.toFixed(0)}%</p>
                              <p className="text-[10px] text-ink-3">gap {cand.currentGap}t</p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-2 pt-1">
                        <span>
                          Top-3 Coverage:{' '}
                          <strong className="font-mono text-ink">
                            {basketDiag.combinedMacroPercent.toFixed(1)}%
                          </strong>{' '}
                          macro /{' '}
                          <strong className="font-mono text-ink">
                            {basketDiag.combinedMicroPercent.toFixed(0)}%
                          </strong>{' '}
                          micro (vs 30% baseline)
                        </span>
                        <span>
                          Skew Dev: <strong className="font-mono text-ink">{basketDiag.deviation}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })()}

              {config.strategy === 'matches_only' &&
                (() => {
                  const diag =
                    matchDiagnostics ??
                    (displayedStream.digits.length >= 12
                      ? analyzeMatchSetup(displayedStream.digits, config.baseStake)
                      : null);
                  if (!diag) return null;
                  const ready = diag.analysisMet && diag.signal.confidence >= config.minConfidence;
                  return (
                    <div
                      data-testid="ldp-match-diagnostics"
                      className="mt-3 rounded-xl border border-line bg-surface-sunk/60 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] font-bold text-ink">
                          Online LDP Match Analyzer • {market.code}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            ready
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-surface text-ink-2 border border-line'
                          }`}
                        >
                          {diag.pattern} {ready ? '• Qualified' : '• Filtering'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[12px]">
                        <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
                          <p className="text-[10.5px] text-ink-3">Best Digit</p>
                          <p className="font-mono font-bold text-ink">
                            Digit {diag.signal.barrier} ({diag.signal.confidence}%)
                          </p>
                        </div>
                        <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
                          <p className="text-[10.5px] text-ink-3">Micro (20T) / Macro</p>
                          <p className="font-mono font-bold text-ink">
                            {diag.microPercent.toFixed(0)}% / {diag.macroPercent.toFixed(1)}%
                          </p>
                        </div>
                        <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
                          <p className="text-[10.5px] text-ink-3">Gap / Avg Interval</p>
                          <p className="font-mono font-bold text-ink">
                            {diag.currentGap}t / {diag.avgInterval}t
                          </p>
                        </div>
                        <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
                          <p className="text-[10.5px] text-ink-3">Hits / Skew Dev</p>
                          <p className="font-mono font-bold text-ink">
                            {diag.digitCount} hits • {diag.deviation}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* Latest Executed Trade or 3-Digit Basket Outcome Card */}
              {lastExecutedBatch.length > 1 ? (
                (() => {
                  const netProfit = Number(
                    lastExecutedBatch.reduce((s, t) => s + t.profit, 0).toFixed(2)
                  );
                  const totalStake = Number(
                    lastExecutedBatch.reduce((s, t) => s + t.stake, 0).toFixed(2)
                  );
                  const totalPayout = Number(
                    lastExecutedBatch.reduce((s, t) => s + t.payout, 0).toFixed(2)
                  );
                  const wins = lastExecutedBatch.filter((t) => t.won).length;
                  const losses = lastExecutedBatch.length - wins;
                  const basketWon = netProfit > 0;
                  const lead = lastExecutedBatch[0];
                  return (
                    <div className="mt-4 pt-4 border-t border-line">
                      <p className="tac-small mb-2">Last Executed 3-Digit Basket Result</p>
                      <div
                        data-testid="last-basket-result"
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                          basketWon ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-9 w-9 items-center justify-center rounded-lg font-bold text-white text-[14px] ${
                              basketWon ? 'bg-emerald-600' : 'bg-red-600'
                            }`}
                          >
                            {basketWon ? '✓' : '✕'}
                          </span>
                          <div>
                            <p className="text-[13px] font-bold text-ink">
                              Digits [{lastExecutedBatch.map((t) => t.barrier).join(', ')}] • Exit Digit:{' '}
                              <span className="font-mono underline">{lead.exitDigit}</span> ({wins}W / {losses}L)
                            </p>
                            <p className="text-[11.5px] text-ink-3">
                              Total Stake: ${totalStake.toFixed(2)} | Total Payout: ${totalPayout.toFixed(2)} |{' '}
                              {lead.marketCode}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p
                            className={`font-mono text-[16px] font-bold ${
                              basketWon ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {netProfit >= 0 ? `+$${netProfit.toFixed(2)}` : `-$${Math.abs(netProfit).toFixed(2)}`}
                          </p>
                          <p className="text-[10px] text-ink-3">
                            {new Date(lead.timestamp).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                lastExecutedTrade && (
                  <div className="mt-4 pt-4 border-t border-line">
                    <p className="tac-small mb-2">Last Executed Trade Result</p>
                    <div
                      className={`flex items-center justify-between rounded-xl border p-3 ${
                        lastExecutedTrade.won ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-lg font-bold text-white text-[13px] ${
                            lastExecutedTrade.won ? 'bg-emerald-600' : 'bg-red-600'
                          }`}
                        >
                          {lastExecutedTrade.won ? '✓' : '✕'}
                        </span>
                        <div>
                          <p className="text-[13px] font-bold text-ink">
                            {lastExecutedTrade.contractType} (Barrier {lastExecutedTrade.barrier}) • Exit Digit:{' '}
                            <span className="font-mono underline">{lastExecutedTrade.exitDigit}</span>
                          </p>
                          <p className="text-[11px] text-ink-3">
                            Stake: ${lastExecutedTrade.stake.toFixed(2)} | Duration: {lastExecutedTrade.duration} tick
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p
                          className={`font-mono text-[16px] font-bold ${
                            lastExecutedTrade.won ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {lastExecutedTrade.won
                            ? `+$${lastExecutedTrade.profit.toFixed(2)}`
                            : `-$${Math.abs(lastExecutedTrade.profit).toFixed(2)}`}
                        </p>
                        <p className="text-[10px] text-ink-3">{new Date(lastExecutedTrade.timestamp).toLocaleTimeString()}</p>
                      </div>
                    </div>
                  </div>
                )
              )}
            </Panel>

            {/* Strategy Configuration */}
            <Panel className="p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h3 className="text-[15px] font-bold text-ink">Autonomous Strategy Selection</h3>
                <span className="text-[12px] text-ink-3">Executes automatically on qualifying ticks</span>
              </div>

              {/* Auto-Alternate All 19 Markets Switch */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-sunk/60 p-3.5">
                <div>
                  <p className="text-[14px] font-bold text-ink">Auto-Alternate Across All 19 Markets</p>
                  <p className="text-[12px] text-ink-3 mt-0.5">
                    Rotates across Jump 10/25/50/75, Bull/Bear, Volatility 15/30/90 (1s), and Volatility 10–100 indices (Matches Only prioritizes fast Jump, Bull/Bear & 1s feeds first).
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-none">
                  <span className="text-[12px] font-semibold text-ink-2">
                    {config.autoRotateMarkets ? 'On' : 'Off'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    data-testid="auto-rotate-markets-switch"
                    aria-checked={config.autoRotateMarkets}
                    disabled={isRunning}
                    onClick={() => updateConfig({ autoRotateMarkets: !config.autoRotateMarkets })}
                    className="tac-switch"
                  />
                </div>
              </div>

              {!config.autoRotateMarkets && (
                <Field label="Fixed Target Market" hint="Select a single Deriv synthetic index when auto-rotation is off">
                  <MarketSelect
                    id="autotrader-market"
                    value={market.code}
                    onChange={setMarketCode}
                    disabled={isRunning}
                  />
                </Field>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Strategy Model" hint="Select which contract types the bot executes automatically">
                  <select
                    disabled={isRunning}
                    data-testid="strategy-model-select"
                    value={config.strategy}
                    onChange={(e) => {
                      const nextStrategy = e.target.value as any;
                      if (nextStrategy === 'matches_only' || nextStrategy === 'matches_triple') {
                        updateConfig({ strategy: nextStrategy, side: 'match' });
                      } else if (nextStrategy === 'all_auto') {
                        updateConfig({ strategy: nextStrategy, side: 'auto' });
                      } else {
                        updateConfig({ strategy: nextStrategy });
                      }
                    }}
                    className="tac-select"
                  >
                    <option value="all_auto">Full Auto (Rotate Match, Differ, Even/Odd & Over/Under)</option>
                    <option value="matches_triple">Matches 3-Digit Instant (Top 3 Digits • 1 Win = +200% Net)</option>
                    <option value="matches_only">Matches Only (Single Top Digit on Analysis & Confidence)</option>
                    <option value="matches_differs">Matches / Differs (Auto Alternate Match & Differ)</option>
                    <option value="even_odd">Even / Odd (Parity Imbalance Drift)</option>
                    <option value="over_under">Over / Under (Distribution Barrier)</option>
                    <option value="scanner">Skew Scanner (Match & Differ on Skewed Ticks)</option>
                  </select>
                </Field>

                <Field label="Contract Target Side" hint="Auto lets the bot alternate or pick highest edge">
                  <select
                    disabled={
                      isRunning ||
                      config.strategy === 'all_auto' ||
                      config.strategy === 'matches_only' ||
                      config.strategy === 'matches_triple'
                    }
                    value={
                      config.strategy === 'all_auto'
                        ? 'auto'
                        : config.strategy === 'matches_only' || config.strategy === 'matches_triple'
                        ? 'match'
                        : config.side
                    }
                    onChange={(e) => updateConfig({ side: e.target.value as any })}
                    className="tac-select"
                  >
                    <option value="auto">Auto-Alternate / Highest Statistical Edge</option>
                    <option value="differ">Always Differ (High Win Rate ~90%)</option>
                    <option value="match">Always Match (High Payout ~800%)</option>
                    <option value="even">Even Parity</option>
                    <option value="odd">Odd Parity</option>
                    <option value="over">Over Barrier</option>
                    <option value="under">Under Barrier</option>
                  </select>
                </Field>

                {(config.strategy === 'matches_only' || config.strategy === 'matches_triple') && (
                  <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand/5 p-3.5">
                    <div>
                      <p className="text-[13px] font-bold text-ink">
                        Matches Entry Mode: {config.strategy === 'matches_triple' ? '3-Digit Instant Basket' : 'Single Top Digit'}
                      </p>
                      <p className="text-[11.5px] text-ink-2 mt-0.5">
                        {config.strategy === 'matches_triple'
                          ? `Places 3 instant DIGITMATCH trades @ $${config.baseStake.toFixed(2)}/digit ($${(config.baseStake * 3).toFixed(2)} total). If 1 wins and 2 lose, you still net +$${(config.baseStake * 6).toFixed(2)} (+200%).`
                          : 'Places 1 DIGITMATCH trade on the single strongest digit when analysis & confidence qualify.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg border border-line bg-surface p-1 flex-none">
                      <button
                        type="button"
                        disabled={isRunning}
                        data-testid="match-mode-single-btn"
                        onClick={() => updateConfig({ strategy: 'matches_only', side: 'match' })}
                        className={`rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition ${
                          config.strategy === 'matches_only'
                            ? 'bg-ink text-white'
                            : 'text-ink-2 hover:text-ink'
                        }`}
                      >
                        1 Digit
                      </button>
                      <button
                        type="button"
                        disabled={isRunning}
                        data-testid="match-mode-triple-btn"
                        onClick={() => updateConfig({ strategy: 'matches_triple', side: 'match' })}
                        className={`rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition ${
                          config.strategy === 'matches_triple'
                            ? 'bg-brand text-ink shadow-xs'
                            : 'text-ink-2 hover:text-ink'
                        }`}
                      >
                        3 Digits Instant
                      </button>
                    </div>
                  </div>
                )}

                {(config.strategy === 'over_under' || config.strategy === 'all_auto') && (
                  <Field label="Over/Under Barrier Digit (0–9)" hint="Threshold digit for Over/Under contracts">
                    <input
                      type="number"
                      min={0}
                      max={9}
                      disabled={isRunning}
                      value={config.barrier}
                      onChange={(e) => updateConfig({ barrier: parseInt(e.target.value, 10) || 4 })}
                      className="tac-input font-mono"
                    />
                  </Field>
                )}

                <Field label="Contract Duration" hint="1–5 ticks per contract">
                  <select
                    disabled={isRunning}
                    value={`${config.duration} tick${config.duration > 1 ? 's' : ''}`}
                    onChange={(e) => updateConfig({ duration: parseInt(e.target.value, 10) || 1 })}
                    className="tac-select"
                  >
                    {DURATIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field
                  label={`Minimum Entry Confidence (${config.minConfidence}%)`}
                  hint="Bot only places trade when statistical confidence reaches this level"
                >
                  <input
                    type="range"
                    min={60}
                    max={95}
                    step={1}
                    disabled={isRunning}
                    value={config.minConfidence}
                    onChange={(e) => updateConfig({ minConfidence: parseInt(e.target.value, 10) })}
                    className="w-full accent-brand-deep cursor-pointer"
                  />
                </Field>
              </div>
            </Panel>
          </div>

          {/* Right Col: Risk & Capital Management */}
          <div className="space-y-6">
            <Panel className="p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <ShieldIcon width={18} height={18} className="text-brand-deep" />
                <h3 className="text-[15px] font-bold text-ink">Money & Risk Management</h3>
              </div>

              <Field label="Base Stake ($)" hint="Initial bet amount per trade">
                <input
                  type="number"
                  step="0.05"
                  min="0.35"
                  disabled={isRunning}
                  value={config.baseStake}
                  onChange={(e) => updateConfig({ baseStake: Math.max(0.35, parseFloat(e.target.value) || 0.35) })}
                  className="tac-input font-mono"
                />
              </Field>

              <Field label="Compounding System" hint="Stake adjustment after a loss">
                <select
                  disabled={isRunning}
                  value={config.moneyManagement}
                  onChange={(e) => updateConfig({ moneyManagement: e.target.value as any })}
                  className="tac-select"
                >
                  <option value="fixed">Fixed Stake (Conservative - No Compounding)</option>
                  <option value="martingale">Martingale (Multiply Stake on Loss)</option>
                  <option value="dalembert">D'Alembert (+1 Unit on Loss)</option>
                </select>
              </Field>

              {config.moneyManagement === 'martingale' && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Multiplier" hint="e.g. 2.0x or 10.5x">
                    <input
                      type="number"
                      step="0.1"
                      min="1.1"
                      disabled={isRunning}
                      value={config.martingaleMultiplier}
                      onChange={(e) =>
                        updateConfig({ martingaleMultiplier: parseFloat(e.target.value) || 2.0 })
                      }
                      className="tac-input font-mono"
                    />
                  </Field>
                  <Field label="Max Stake Cap ($)" hint="Hard stake limit">
                    <input
                      type="number"
                      min="1"
                      disabled={isRunning}
                      value={config.maxStake}
                      onChange={(e) => updateConfig({ maxStake: parseFloat(e.target.value) || 50 })}
                      className="tac-input font-mono"
                    />
                  </Field>
                </div>
              )}

              <div className="border-t border-line pt-3 space-y-3">
                <Field
                  label="Take Profit Target ($)"
                  hint="Automatically stops bot when session net profit reaches this target"
                >
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-emerald-600 font-bold">$</span>
                    <input
                      type="number"
                      min="1"
                      disabled={isRunning}
                      value={config.takeProfit}
                      onChange={(e) => updateConfig({ takeProfit: parseFloat(e.target.value) || 10 })}
                      className="tac-input font-mono pl-7"
                    />
                  </div>
                </Field>

                <Field
                  label="Stop Loss Limit ($)"
                  hint="Automatically halts bot to prevent drawdown exceeding this loss"
                >
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-red-600 font-bold">$</span>
                    <input
                      type="number"
                      min="1"
                      disabled={isRunning}
                      value={config.stopLoss}
                      onChange={(e) => updateConfig({ stopLoss: parseFloat(e.target.value) || 20 })}
                      className="tac-input font-mono pl-7"
                    />
                  </div>
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Max Consecutive Losses" hint="Pause after N losses">
                    <input
                      type="number"
                      min="1"
                      max="10"
                      disabled={isRunning}
                      value={config.maxConsecutiveLosses}
                      onChange={(e) =>
                        updateConfig({ maxConsecutiveLosses: parseInt(e.target.value, 10) || 3 })
                      }
                      className="tac-input font-mono"
                    />
                  </Field>

                  <Field label="Cooldown Delay (Ticks)" hint="Wait ticks after trade">
                    <input
                      type="number"
                      min="0"
                      max="10"
                      disabled={isRunning}
                      value={config.cooldownTicks}
                      onChange={(e) => updateConfig({ cooldownTicks: parseInt(e.target.value, 10) || 1 })}
                      className="tac-input font-mono"
                    />
                  </Field>
                </div>
              </div>

              {/* Reset stats button */}
              <div className="pt-2">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={resetStats}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-line py-2 text-[13px] font-semibold text-ink-2 hover:bg-surface-sunk transition"
                >
                  <RefreshIcon width={15} height={15} />
                  <span>Reset Session Stats</span>
                </button>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* TAB 2: TRADE HISTORY */}
      {activeTab === 'history' && (
        <Panel className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4 mb-4">
            <div>
              <h3 className="text-[16px] font-bold text-ink">Execution Trade Ledger</h3>
              <p className="tac-small">Audit log of all trades executed automatically by the bot.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportHistoryCSV}
                disabled={!history.length}
                className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-surface-sunk disabled:opacity-40"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={clearHistory}
                disabled={!history.length || isRunning}
                className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[12px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40"
              >
                <TrashIcon width={14} height={14} />
                Clear Ledger
              </button>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="py-12 text-center text-ink-3">
              <ClockIcon width={32} height={32} className="mx-auto mb-2 opacity-50" />
              <p className="text-[14px]">No trades executed yet.</p>
              <p className="text-[12px] text-ink-3 mt-1">
                Start the Auto-Trader to begin automated execution.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line text-[11px] font-bold uppercase text-ink-3">
                    <th className="pb-2.5">Time</th>
                    <th className="pb-2.5">Market</th>
                    <th className="pb-2.5">Contract</th>
                    <th className="pb-2.5">Target</th>
                    <th className="pb-2.5">Stake</th>
                    <th className="pb-2.5">Exit Digit</th>
                    <th className="pb-2.5">Payout</th>
                    <th className="pb-2.5">Profit</th>
                    <th className="pb-2.5 text-right">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-sunk/50">
                      <td className="py-2.5 font-mono text-ink-3">{new Date(item.timestamp).toLocaleTimeString()}</td>
                      <td className="py-2.5 font-semibold text-ink">{item.marketCode}</td>
                      <td className="py-2.5 font-medium text-ink-2">
                        {item.contractType}
                        {item.batchSize && item.batchSize > 1 && (
                          <span className="ml-1.5 rounded bg-brand/15 px-1.5 py-0.5 text-[10px] font-bold text-ink">
                            {item.batchSize}x Basket
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 font-mono">{item.barrier}</td>
                      <td className="py-2.5 font-mono">${item.stake.toFixed(2)}</td>
                      <td className="py-2.5 font-mono font-bold">{item.exitDigit}</td>
                      <td className="py-2.5 font-mono">${item.payout.toFixed(2)}</td>
                      <td
                        className={`py-2.5 font-mono font-bold ${
                          item.won ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {item.won ? `+$${item.profit.toFixed(2)}` : `-$${Math.abs(item.profit).toFixed(2)}`}
                      </td>
                      <td className="py-2.5 text-right">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            item.won ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {item.won ? 'WON' : 'LOST'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {/* TAB 3: DERIV API CREDENTIALS & CONNECTION */}
      {activeTab === 'settings' && (
        <div className="max-w-2xl space-y-6">
          <Panel className="p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <div>
                <h3 className="text-[16px] font-bold text-ink">Deriv API Credentials</h3>
                <p className="tac-sub mt-0.5">
                  Supports both <span className="font-mono">developers.deriv.com</span> App IDs + Personal Access Tokens (<span className="font-mono">pat_…</span>) and legacy numeric App IDs.
                </p>
              </div>
              <Pill
                tone={
                  derivStatus === 'authorized'
                    ? 'bull'
                    : derivStatus === 'error'
                    ? 'bear'
                    : derivStatus === 'connecting' || derivStatus === 'connected'
                    ? 'warn'
                    : 'solid'
                }
              >
                {derivStatus === 'authorized'
                  ? 'Authorized'
                  : derivStatus === 'connecting'
                  ? 'Connecting…'
                  : derivStatus === 'connected'
                  ? 'Authorizing…'
                  : derivStatus === 'error'
                  ? 'Connection Error'
                  : 'Not Connected'}
              </Pill>
            </div>

            {derivError && (
              <div
                role="alert"
                data-testid="deriv-error-banner"
                className="rounded-xl border border-red-300 bg-red-50 p-4 text-[13px] text-red-900 space-y-2"
              >
                <p className="font-bold">Deriv Connection Error:</p>
                <p>{derivError}</p>
                <ul className="list-disc pl-5 text-[12px] text-red-800 space-y-0.5">
                  <li>
                    <strong>App ID:</strong> Paste your App ID from{' '}
                    <span className="font-mono">developers.deriv.com</span> (alphanumeric, e.g.{' '}
                    <span className="font-mono">356bNqa5WsAKE0afDGsde</span>) or a legacy numeric App ID (e.g.{' '}
                    <span className="font-mono">1089</span>).
                  </li>
                  <li>
                    <strong>API Token / PAT:</strong> Paste a Personal Access Token (<span className="font-mono">pat_…</span>) or legacy API token with{' '}
                    <strong>Read</strong> and <strong>Trade</strong> scopes enabled.
                  </li>
                  <li>
                    <strong>Order of fields:</strong> App ID goes in box 1, and your <span className="font-mono">pat_…</span> token goes in box 2.
                  </li>
                </ul>
              </div>
            )}

            {(derivStatus === 'connecting' || derivStatus === 'connected') && derivEndpoint && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-[12.5px] text-amber-950 flex items-center justify-between gap-2">
                <span>
                  {derivStatus === 'connecting' ? 'Connecting to ' : 'Authorizing on '}
                  <span className="font-mono font-semibold">{derivEndpoint}</span>…
                </span>
                <button
                  type="button"
                  onClick={disconnectDeriv}
                  className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Cancel
                </button>
              </div>
            )}

            {derivStatus === 'authorized' && derivAccount && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-emerald-600 text-white font-bold">
                      ✓
                    </div>
                    <div>
                      <p className="text-[14px] font-bold text-emerald-950">
                        {derivAccount.isVirtual ? 'Virtual / Demo Account Connected' : 'Real Deriv Trading Account Connected'}
                      </p>
                      <p className="font-mono text-[12px] text-emerald-800">
                        ID: {derivAccount.loginid} • App ID: {appIdInput.trim() || derivAppId}
                        {derivAccount.email ? ` • ${derivAccount.email}` : ''}
                      </p>
                      <p className="font-mono text-[11px] text-emerald-700 mt-0.5">
                        Mode: {derivApiMode === 'options_pat' ? 'Deriv Options API (PAT + OTP)' : 'Deriv WebSocket v3'}
                        {derivEndpoint ? ` • ${derivEndpoint}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right flex-none">
                    <p className="text-[11px] text-emerald-700">Live Balance</p>
                    <p className="font-mono text-[18px] font-bold text-emerald-950">
                      ${derivAccount.balance.toFixed(2)} {derivAccount.currency}
                    </p>
                  </div>
                </div>

                {derivOptionsAccounts.length > 1 && (
                  <div className="pt-2 border-t border-emerald-200/70 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-emerald-900">Switch Options Account:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {derivOptionsAccounts.map((acc) => {
                        const isActive = acc.account_id === derivAccount.loginid;
                        return (
                          <button
                            key={acc.account_id}
                            type="button"
                            onClick={() => !isActive && switchDerivAccount(acc.account_id)}
                            className={`rounded-lg px-2.5 py-1 text-[11.5px] font-mono font-semibold transition ${
                              isActive
                                ? 'bg-emerald-700 text-white'
                                : 'border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100'
                            }`}
                          >
                            {acc.account_type.toUpperCase()} • {acc.account_id} (${Number(acc.balance || 0).toFixed(2)})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-emerald-200/70">
                  <button
                    type="button"
                    onClick={() => {
                      setExecutionMode('deriv_live');
                      setActiveTab('controls');
                    }}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-[12px] font-bold text-white hover:bg-emerald-700 transition"
                  >
                    Go to Bot Controls (Deriv Live Mode) →
                  </button>
                </div>
              </div>
            )}

            <Field
              label={
                <span className="flex items-center justify-between">
                  <span>1. Deriv Application ID</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppIdInput('');
                      clearDerivError();
                    }}
                    className="text-[11px] font-semibold text-ink-3 hover:text-ink underline"
                  >
                    Clear App ID
                  </button>
                </span>
              }
              htmlFor="deriv-app-id-input"
              hint="Paste your App ID from developers.deriv.com (alphanumeric or numeric, e.g. 356bNqa5WsAKE0afDGsde or 1089)"
            >
              <input
                id="deriv-app-id-input"
                data-testid="deriv-app-id-input"
                type="text"
                inputMode="text"
                autoComplete="off"
                placeholder="Paste your Deriv App ID (alphanumeric or numeric)…"
                value={appIdInput}
                onChange={(e) => {
                  setAppIdInput(e.target.value);
                  if (derivError) clearDerivError();
                }}
                className="tac-input font-mono"
              />
            </Field>

            <Field
              label={
                <span className="flex items-center justify-between">
                  <span>2. Deriv API Token (PAT)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setTokenInput('');
                      clearDerivError();
                    }}
                    className="text-[11px] font-semibold text-ink-3 hover:text-ink underline"
                  >
                    Clear Token
                  </button>
                </span>
              }
              htmlFor="deriv-token-input"
              hint="Paste your Personal Access Token (pat_...) or legacy API token with Read & Trade scopes"
            >
              <div className="relative">
                <input
                  id="deriv-token-input"
                  data-testid="deriv-token-input"
                  type={showToken ? 'text' : 'password'}
                  autoComplete="off"
                  placeholder="Paste your pat_... or Deriv API token here…"
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value);
                    if (derivError) clearDerivError();
                  }}
                  className="tac-input font-mono pr-20"
                />
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="absolute right-3 top-2.5 text-[12px] font-semibold text-ink-3 hover:text-ink"
                >
                  {showToken ? 'Hide' : 'Show'}
                </button>
              </div>
            </Field>

            <Field
              label="3. Legacy WebSocket Host (Numeric App IDs Only)"
              htmlFor="deriv-endpoint-select"
              hint="Only used for numeric App IDs + legacy tokens. PAT (pat_...) + alphanumeric App IDs connect automatically via api.derivws.com."
            >
              <select
                id="deriv-endpoint-select"
                data-testid="deriv-endpoint-select"
                value={endpointPrefInput}
                onChange={(e) => {
                  const val = e.target.value as DerivEndpointPreference;
                  setEndpointPrefInput(val);
                  setDerivEndpointPref(val);
                }}
                className="tac-select font-mono text-[13px]"
              >
                <option value="auto">Auto Fallback (ws.derivws.com → green → blue → ws.binaryws.com)</option>
                {DERIV_WS_HOSTS.map((host) => (
                  <option key={host} value={host}>
                    wss://{host}/websockets/v3
                  </option>
                ))}
              </select>
            </Field>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-4">
                <a
                  href="https://app.deriv.com/account/api-token"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-[13px] font-semibold text-brand-deep hover:underline"
                >
                  <span>Get API Token</span>
                  <ExternalLinkIcon width={14} height={14} />
                </a>
                <a
                  href="https://api.deriv.com/app-registration"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink hover:underline"
                >
                  <span>App ID Registration</span>
                  <ExternalLinkIcon width={14} height={14} />
                </a>
              </div>

              <div className="flex items-center gap-2">
                {derivStatus === 'authorized' ? (
                  <>
                    <button
                      type="button"
                      data-testid="connect-deriv-btn"
                      onClick={handleSaveAndConnect}
                      className="rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink hover:bg-surface-sunk"
                    >
                      Reconnect
                    </button>
                    <button
                      type="button"
                      onClick={disconnectDeriv}
                      className="rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-red-600 hover:bg-surface-sunk"
                    >
                      Disconnect
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    data-testid="connect-deriv-btn"
                    disabled={derivStatus === 'connecting' || derivStatus === 'connected'}
                    onClick={handleSaveAndConnect}
                    className="rounded-xl bg-brand px-5 py-2.5 text-[13px] font-bold text-ink hover:bg-brand-deep transition shadow-sm disabled:opacity-60"
                  >
                    {derivStatus === 'connecting'
                      ? 'Connecting…'
                      : derivStatus === 'connected'
                      ? 'Authorizing…'
                      : 'Save & Connect Deriv API'}
                  </button>
                )}
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
