import React from 'react';
import { ChevronDownIcon } from './icons.tsx';
import { MARKETS } from '../utils/marketEngine.ts';

export function Dot({ live = true, tone = 'bull' }: { live?: boolean; tone?: 'bull' | 'bear' | 'warn' }) {
  const colorClass = tone === 'bear' ? 'bg-bear' : tone === 'warn' ? 'bg-warn' : 'bg-bull';
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2 w-2 flex-none rounded-full ${live ? `${colorClass} tac-live` : 'bg-[#94a3b8]'}`}
    />
  );
}

export function Pill({
  children,
  tone,
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'bull' | 'bear' | 'warn' | 'solid';
  className?: string;
}) {
  return (
    <span className={`tac-pill ${className}`} data-tone={tone}>
      {children}
    </span>
  );
}

export function Panel({
  children,
  hot = false,
  flat = false,
  className = '',
  as: Component = 'div',
}: {
  children: React.ReactNode;
  hot?: boolean;
  flat?: boolean;
  className?: string;
  as?: React.ElementType;
}) {
  const variantClass = hot ? 'tac-panel tac-panel-hot' : flat ? 'tac-panel-flat' : 'tac-panel';
  return <Component className={`${variantClass} ${className}`}>{children}</Component>;
}

export function Label({
  children,
  className = '',
  htmlFor,
}: {
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return htmlFor ? (
    <label htmlFor={htmlFor} className={`tac-label block ${className}`}>
      {children}
    </label>
  ) : (
    <p className={`tac-label ${className}`}>{children}</p>
  );
}

export function Field({
  label,
  children,
  hint,
  htmlFor,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  hint?: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="tac-small">{hint}</p> : null}
    </div>
  );
}

export function Note({
  children,
  tone = 'warn',
  icon,
}: {
  children: React.ReactNode;
  tone?: 'warn' | 'bull' | 'bear';
  icon?: React.ReactNode;
}) {
  const toneClasses =
    tone === 'bull'
      ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#065f46]'
      : tone === 'bear'
      ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
      : 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]';

  return (
    <div className={`flex gap-3 rounded-[12px] border px-4 py-3.5 text-[14px] leading-relaxed ${toneClasses}`} role={tone === 'bear' ? 'alert' : undefined}>
      {icon ? <span className="flex-none pt-0.5">{icon}</span> : null}
      <div className="flex-1">{children}</div>
    </div>
  );
}

export function MarketSelect({
  id,
  value,
  onChange,
  disabled = false,
}: {
  id?: string;
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="tac-field cursor-pointer pr-11"
      >
        {MARKETS.map((m) => (
          <option key={m.code} value={m.code}>
            {m.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        width={18}
        height={18}
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-ink-2"
      />
    </div>
  );
}

export function StatusCell({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 p-4 sm:p-5">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-[10px] bg-surface-sunk text-ink-2">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="tac-small">{label}</p>
        <div className="text-[15px] font-semibold text-ink truncate mt-0.5">{value}</div>
      </div>
    </div>
  );
}

export function StatGrid({
  columns = 4,
  items,
}: {
  columns?: 2 | 3 | 4;
  items: Array<{ label: string; value: React.ReactNode; tone?: 'bull' | 'bear' | 'warn' }>;
}) {
  const colClass =
    columns === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : columns === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2';

  return (
    <div className={`grid gap-3 ${colClass}`}>
      {items.map((it, idx) => (
        <div key={idx} className="tac-panel-flat p-4">
          <p className="tac-small">{it.label}</p>
          <p
            className={`tac-num mt-1 text-[22px] font-bold leading-tight ${
              it.tone === 'bull'
                ? 'text-bull-text'
                : it.tone === 'bear'
                ? 'text-bear-text'
                : it.tone === 'warn'
                ? 'text-warn-text'
                : 'text-ink'
            }`}
          >
            {it.value}
          </p>
        </div>
      ))}
    </div>
  );
}

export function Progress({ value = 0 }: { value: number }) {
  return (
    <div className="tac-track" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="tac-track-fill" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function Ring({ value, children }: { value: number; children: React.ReactNode }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (value / 100) * circumference;

  return (
    <div className="relative grid h-14 w-14 flex-none place-items-center">
      <svg className="absolute inset-0 -rotate-90" width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={radius} stroke="#e2e8f0" strokeWidth="3" fill="none" />
        <circle
          cx="28"
          cy="28"
          r={radius}
          stroke="#059669"
          strokeWidth="3"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="none"
          className="transition-all duration-300"
        />
      </svg>
      <div className="text-brand-deep">{children}</div>
    </div>
  );
}

export function SectionHero({
  icon,
  title,
  description,
  aside,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-4">
        <span className="tac-tile">{icon}</span>
        <div className="min-w-0">
          <h1 className="tac-title">{title}</h1>
          <p className="tac-sub mt-1">{description}</p>
        </div>
      </div>
      {aside ? <div className="flex-none pt-1">{aside}</div> : null}
    </div>
  );
}
