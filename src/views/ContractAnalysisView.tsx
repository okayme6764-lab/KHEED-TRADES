import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useMarket } from '../context/MarketContext.tsx';
import { useTickStream, DURATIONS, durationSeconds } from '../utils/marketEngine.ts';
import {
  computeDigitStats,
  evaluateMatchesDiffers,
  evaluateEvenOdd,
  evaluateOverUnder,
  AnalysisVerdict,
} from '../utils/digitMath.ts';
import {
  RobotIcon,
  TargetIcon,
  BoltIcon,
  SunIcon,
  LockIcon,
  ClockIcon,
  CheckIcon,
} from '../components/icons.tsx';
import {
  SectionHero,
  Panel,
  Field,
  MarketSelect,
  Pill,
  Progress,
  StatGrid,
} from '../components/ui.tsx';
import { LiveTickFeed } from '../components/LiveTickFeed.tsx';
import { DigitFrequencyChart } from '../components/DigitFrequencyChart.tsx';

import { useAutoTrader } from '../context/AutoTraderContext.tsx';

export interface AnalysisConfig {
  variant: 'matches' | 'evenodd' | 'overunder';
  icon: React.ReactNode;
  title: string;
  description: string;
  sides: Array<{ value: string; label: string; tone?: 'bull' | 'bear' }>;
  caption: string;
  steps: string[];
  rangeLabel: string;
  range: number[];
  onNavigate?: (view: string) => void;
}

export function ContractAnalysisView(props: AnalysisConfig) {
  const { variant, icon, title, description, sides, caption, steps, rangeLabel, range, onNavigate } = props;
  const { market, setMarketCode } = useMarket();
  const { updateConfig } = useAutoTrader();
  const stream = useTickStream(market);
  const { stats, highest, lowest, deviation } = computeDigitStats(stream.digits);

  // Settings
  const [duration, setDuration] = useState<string>('1 tick');
  const [mode, setMode] = useState<'standard' | 'pro'>('standard');
  const [botActive, setBotActive] = useState<boolean>(false);

  // Selection
  const [selectedSide, setSelectedSide] = useState<string | null>(null);
  const [rangeValue, setRangeValue] = useState<number>(range[0]);

  // Execution & verdict
  const [verdict, setVerdict] = useState<AnalysisVerdict | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const isMinSampleReady = stream.digits.length >= 12;
  const canRun = isMinSampleReady && (variant !== 'matches' || selectedSide !== null);

  // Progress animation runner
  const verdictCallbackRef = useRef<() => void>(() => {});
  const computeVerdict = useCallback(() => {
    let result: AnalysisVerdict;
    if (variant === 'matches') {
      result = evaluateMatchesDiffers(stream.digits, (selectedSide as 'differ' | 'match') || 'differ', mode === 'pro', botActive);
    } else if (variant === 'evenodd') {
      result = evaluateEvenOdd(stream.digits, (selectedSide as 'even' | 'odd') || 'even', mode === 'pro', botActive);
    } else {
      result = evaluateOverUnder(stream.digits, rangeValue, (selectedSide as 'over' | 'under') || 'over', mode === 'pro', botActive);
    }
    setVerdict(result);
  }, [variant, stream.digits, selectedSide, rangeValue, mode, botActive]);

  verdictCallbackRef.current = computeVerdict;

  useEffect(() => {
    if (!isRunning) return;
    if (progress >= 100) {
      setIsRunning(false);
      verdictCallbackRef.current();
      return;
    }
    const timer = setTimeout(() => {
      setProgress((p) => Math.min(100, p + 5));
    }, 70);
    return () => clearTimeout(timer);
  }, [isRunning, progress]);

  const handleStartAnalysis = () => {
    setVerdict(null);
    setProgress(0);
    setIsRunning(true);
  };

  const currentStepIndex = Math.min(steps.length - 1, Math.floor((progress / 100) * steps.length));
  const recentChips = stream.digits.slice(-5);

  return (
    <div className="pb-6 space-y-6">
      <SectionHero
        icon={icon}
        title={title}
        description={description}
        aside={
          botActive ? (
            <Pill tone="bull">
              <RobotIcon className="h-4 w-4" />
              Robot on
            </Pill>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px] lg:items-start">
        {/* Left Column: Interactive picker, Trigger button, Progress, Verdict, and Frequency Chart */}
        <div className="space-y-6">
          {/* Main interactive panel */}
          <section className="tac-panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <LiveTickFeed market={market} stream={stream} bare={true} />
            </div>

            <div className="border-t border-line bg-[#f8fafc] p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[16px] font-bold text-ink">Pick a side</h3>
                <p className="tac-small">{caption}</p>
              </div>

              {/* Side pick buttons with centered last digit dial */}
              <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
                {/* Side A */}
                <button
                  type="button"
                  data-side={sides[0].value}
                  onClick={() => {
                    setSelectedSide(sides[0].value);
                    setVerdict(null);
                  }}
                  className={`min-h-[58px] rounded-[12px] border-2 px-4 py-3 text-center font-bold transition-all sm:text-[18px] ${
                    selectedSide === sides[0].value
                      ? 'border-[#059669] bg-[#ecfdf5] text-brand-deep shadow-sm'
                      : 'border-line-strong bg-surface text-ink hover:border-[#94a3b8]'
                  }`}
                >
                  {sides[0].label}
                </button>

                {/* Center Dial */}
                <div className="flex flex-col items-center gap-1.5">
                  <div className="tac-dial" aria-live="polite" aria-label={`Last digit ${stream.latest ?? 'pending'}`}>
                    {stream.latest ?? '–'}
                  </div>
                  <span className="tac-small font-medium">Last digit</span>
                </div>

                {/* Side B */}
                <button
                  type="button"
                  data-side={sides[1].value}
                  onClick={() => {
                    setSelectedSide(sides[1].value);
                    setVerdict(null);
                  }}
                  className={`min-h-[58px] rounded-[12px] border-2 px-4 py-3 text-center font-bold transition-all sm:text-[18px] ${
                    selectedSide === sides[1].value
                      ? sides[1].tone === 'bear'
                        ? 'border-bear bg-bear-tint text-bear-text shadow-sm'
                        : 'border-[#059669] bg-[#ecfdf5] text-brand-deep shadow-sm'
                      : 'border-line-strong bg-surface text-ink hover:border-[#94a3b8]'
                  }`}
                >
                  {sides[1].label}
                </button>
              </div>

              {/* Range / Barrier Buttons */}
              {range.length > 0 ? (
                <div className="mt-5">
                  <p className="tac-label mb-2">{rangeLabel}</p>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={rangeLabel}>
                    {range.map((val) => {
                      const isSelected = rangeValue === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => {
                            setRangeValue(val);
                            setVerdict(null);
                          }}
                          className={`tac-chip h-10 w-10 text-[16px] cursor-pointer transition-all ${
                            isSelected ? 'bg-ink border-ink text-white shadow-sm' : 'hover:border-ink-2'
                          }`}
                        >
                          {val}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          {/* Action Trigger Button */}
          <div>
            <button
              type="button"
              data-testid="run-analysis-btn"
              disabled={!canRun || isRunning}
              onClick={handleStartAnalysis}
              className={`tac-btn ${canRun && !isRunning ? 'tac-btn-primary' : 'tac-btn-waiting'}`}
            >
              <TargetIcon width={18} height={18} />
              {isRunning
                ? 'Analysing…'
                : !isMinSampleReady
                ? `Collecting ticks (${stream.digits.length}/12)`
                : canRun
                ? `Run ${title} analysis`
                : `Pick ${sides[0].label} or ${sides[1].label} to continue`}
            </button>
          </div>

          {/* Progress / Step checklist during analysis */}
          {isRunning ? (
            <section className="tac-panel space-y-5 p-5 sm:p-6" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="tac-h2">Analysing pattern</h2>
                {recentChips.length ? (
                  <div className="flex gap-1.5" aria-label="Digits being analysed">
                    {recentChips.map((dig, idx) => (
                      <span key={idx} className="tac-chip h-8 w-8 text-[15px]">
                        {dig}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <ol className="space-y-2.5">
                {steps.map((st, idx) => {
                  const isDone = idx < currentStepIndex;
                  const isActive = idx === currentStepIndex;
                  return (
                    <li
                      key={st}
                      className={`flex items-center gap-3 text-[15px] ${
                        isDone ? 'tac-checklist-done' : isActive ? 'tac-checklist-active' : 'tac-checklist-idle'
                      }`}
                    >
                      <span
                        className={`grid h-6 w-6 flex-none place-items-center rounded-full border-2 ${
                          isDone
                            ? 'border-[#059669] bg-[#059669] text-white'
                            : isActive
                            ? 'border-[#059669] bg-white'
                            : 'border-line-strong bg-white'
                        }`}
                      >
                        {isDone ? (
                          <CheckIcon width={13} height={13} />
                        ) : isActive ? (
                          <span className="tac-live h-2 w-2 rounded-full bg-[#059669]" />
                        ) : null}
                      </span>
                      <span>{st}</span>
                    </li>
                  );
                })}
              </ol>

              <Progress value={progress} />
            </section>
          ) : null}

          {/* Result Card */}
          {verdict && !isRunning ? (
            <Panel hot={true} className="space-y-5 p-5 sm:p-6" as="article">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Pill tone="solid">
                  <TargetIcon width={14} height={14} />
                  Analysis result
                </Pill>
                <div className="flex gap-2">
                  <Pill>
                    <LockIcon width={13} height={13} />
                    Locked
                  </Pill>
                  <Pill>
                    <ClockIcon width={13} height={13} />
                    {duration}
                  </Pill>
                </div>
              </div>

              <div>
                <p className="tac-small">Suggested contract</p>
                <p
                  className={`mt-1 text-[40px] leading-none font-bold tracking-[-0.02em] sm:text-[48px] ${
                    verdict.tone === 'bull'
                      ? 'text-bull-text'
                      : verdict.tone === 'bear'
                      ? 'text-bear-text'
                      : 'text-ink'
                  }`}
                >
                  {verdict.headline}
                </p>
              </div>

              <StatGrid
                columns={4}
                items={[
                  { label: 'Estimated win rate', value: `${verdict.winRate.toFixed(1)}%` },
                  {
                    label: 'Confidence',
                    value: `${verdict.confidence.toFixed(0)}%`,
                    tone: verdict.confidence < 60 ? 'warn' : undefined,
                  },
                  { label: 'Sample size', value: `${verdict.sample} ticks` },
                  { label: 'Analysis mode', value: mode === 'pro' ? 'Pro' : 'Standard' },
                ]}
              />

              <p className="tac-body">{verdict.reason}</p>

              {mode === 'pro' ? (
                <div className="rounded-[10px] bg-surface-sunk p-3 text-[13.5px] text-ink-2">
                  Pro mode: 60% recent weighting applied.
                </div>
              ) : null}
            </Panel>
          ) : null}

          {/* Digit Frequency */}
          <Panel className="p-5 sm:p-6">
            <DigitFrequencyChart
              stats={stats}
              highest={highest}
              lowest={lowest}
              latest={stream.latest}
              sample={stream.digits.length}
            />
          </Panel>
        </div>

        {/* Right Column: Market Selector & Analysis Settings */}
        <div className="space-y-5">
          {/* Market selector card */}
          <Panel className="p-5">
            <Field label="Market" htmlFor={`${variant}-market`}>
              <MarketSelect
                id={`${variant}-market`}
                value={market.code}
                onChange={setMarketCode}
                disabled={isRunning}
              />
            </Field>
          </Panel>

          {/* Analysis Settings Card */}
          <Panel className="space-y-5 p-5">
            <h2 className="text-[17px] font-bold text-ink">Analysis settings</h2>

            {/* Activate Robot Switch */}
            <div className="rounded-[12px] border border-line p-3.5 bg-surface space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-[10px] bg-surface-sunk text-ink-2">
                    <RobotIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[15px] font-bold text-ink">Activate robot</p>
                    <p className="tac-small mt-0.5">Turn on for deeper statistical filtering on every run.</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="tac-small font-semibold text-ink-2">{botActive ? 'On' : 'Off'}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={botActive}
                    disabled={isRunning}
                    onClick={() => setBotActive(!botActive)}
                    className="tac-switch"
                  />
                </div>
              </div>

              {botActive && onNavigate && (
                <div className="pt-2 border-t border-line/60">
                  <button
                    type="button"
                    onClick={() => {
                      updateConfig({
                        strategy:
                          variant === 'matches'
                            ? selectedSide === 'match'
                              ? 'matches_only'
                              : 'matches_differs'
                            : variant === 'evenodd'
                            ? 'even_odd'
                            : 'over_under',
                        side: (selectedSide as any) || 'auto',
                        duration: parseInt(duration, 10) || 1,
                      });
                      onNavigate('autotrader');
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand/20 py-2.5 text-[13px] font-bold text-ink hover:bg-brand transition border border-brand/30"
                  >
                    <BoltIcon width={16} height={16} />
                    <span>Launch Auto-Trader with this Strategy</span>
                  </button>
                </div>
              )}
            </div>

            {/* Contract duration */}
            <Field label="Contract duration" htmlFor={`${variant}-duration`}>
              <select
                id={`${variant}-duration`}
                value={duration}
                disabled={isRunning}
                onChange={(e) => setDuration(e.target.value)}
                className="tac-field cursor-pointer"
              >
                {DURATIONS.map((dur) => (
                  <option key={dur} value={dur}>
                    {dur}
                  </option>
                ))}
              </select>
            </Field>

            {/* Analysis mode */}
            <Field label="Analysis mode">
              <div className="tac-segwrap" role="radiogroup" aria-label="Analysis mode">
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'standard'}
                  data-active={mode === 'standard' ? 'true' : 'false'}
                  onClick={() => setMode('standard')}
                  className="tac-seg"
                >
                  <BoltIcon width={16} height={16} />
                  <span>Standard</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'pro'}
                  data-active={mode === 'pro' ? 'true' : 'false'}
                  onClick={() => setMode('pro')}
                  className="tac-seg"
                >
                  <SunIcon width={16} height={16} />
                  <span>Pro</span>
                </button>
              </div>
            </Field>

            {/* Analysis Window Info */}
            <div className="space-y-2">
              <p className="tac-label">Analysis window</p>
              <div className="tac-field tac-field-readonly font-mono font-bold">
                {durationSeconds(duration, market.fast)}
              </div>
              <p className="tac-small leading-relaxed">
                The contract runs for {duration}. The model reads a much wider window of real ticks to produce win rate and confidence, because a 1–5 tick sample is too small to measure anything.
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
