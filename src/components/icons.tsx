import React from 'react';

export function RobotIcon({ className = '', animated = false }: { className?: string; animated?: boolean }) {
  return (
    <svg viewBox="0 0 100 120" className={`${className} ${animated ? 'animate-bounce' : ''}`} fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="30" y="20" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2" rx="4" />
      <circle cx="38" cy="32" r="4" fill="currentColor" className={animated ? 'animate-pulse' : ''} />
      <circle cx="62" cy="32" r="4" fill="currentColor" className={animated ? 'animate-pulse' : ''} />
      <line x1="38" y1="50" x2="62" y2="50" stroke="currentColor" strokeWidth="2" />
      <rect x="25" y="65" width="50" height="35" fill="none" stroke="currentColor" strokeWidth="2" rx="4" />
      <rect x="35" y="75" width="30" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <line x1="25" y1="80" x2="10" y2="80" stroke="currentColor" strokeWidth="2" />
      <line x1="75" y1="80" x2="90" y2="80" stroke="currentColor" strokeWidth="2" />
      <circle cx="10" cy="80" r="3" fill="currentColor" />
      <circle cx="90" cy="80" r="3" fill="currentColor" />
      <line x1="40" y1="100" x2="40" y2="115" stroke="currentColor" strokeWidth="2" />
      <line x1="60" y1="100" x2="60" y2="115" stroke="currentColor" strokeWidth="2" />
      <circle cx="40" cy="115" r="2.5" fill="currentColor" />
      <circle cx="60" cy="115" r="2.5" fill="currentColor" />
    </svg>
  );
}

interface SvgProps extends React.SVGProps<SVGSVGElement> {
  width?: number;
  height?: number;
}

function BaseSvg({ children, width = 18, height = 18, ...props }: SvgProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={width}
      height={height}
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const GridIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <rect width="7" height="7" x="3" y="3" rx="1" />
    <rect width="7" height="7" x="14" y="3" rx="1" />
    <rect width="7" height="7" x="14" y="14" rx="1" />
    <rect width="7" height="7" x="3" y="14" rx="1" />
  </BaseSvg>
);

export const TargetIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" />
  </BaseSvg>
);

export const SplitIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M16 3h5v5" />
    <path d="M8 3H3v5" />
    <path d="M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3" />
    <path d="m15 9 6-6" />
  </BaseSvg>
);

export const TrendIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </BaseSvg>
);

export const ScanIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
  </BaseSvg>
);

export const BarsIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M4 20V13" />
    <path d="M9 20V6" />
    <path d="M14 20v-9" />
    <path d="M19 20V9" />
  </BaseSvg>
);

export const LifebuoyIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="4" />
    <line x1="4.93" y1="4.93" x2="9.17" y2="9.17" />
    <line x1="14.83" y1="14.83" x2="19.07" y2="19.07" />
    <line x1="14.83" y1="9.17" x2="19.07" y2="4.93" />
    <line x1="4.93" y1="19.07" x2="9.17" y2="14.83" />
  </BaseSvg>
);

export const LogOutIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </BaseSvg>
);

export const PulseIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </BaseSvg>
);

export const RadioIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
    <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
    <circle cx="12" cy="12" r="2" />
    <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
    <path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1" />
  </BaseSvg>
);

export const MessageIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </BaseSvg>
);

export const ShieldIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
    <path d="m9 12 2 2 4-4" />
  </BaseSvg>
);

export const CheckIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="m4 12.5 5 5L20 6.5" />
  </BaseSvg>
);

export const ChevronDownIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="m6 9 6 6 6-6" />
  </BaseSvg>
);

export const ChevronRightIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="m9 18 6-6-6-6" />
  </BaseSvg>
);

export const CloseIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </BaseSvg>
);

export const MenuIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <line x1="4" x2="20" y1="12" y2="12" />
    <line x1="4" x2="20" y1="6" y2="6" />
    <line x1="4" x2="20" y1="18" y2="18" />
  </BaseSvg>
);

export const LockIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </BaseSvg>
);

export const ClockIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </BaseSvg>
);

export const TrophyIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M4 22h16" />
    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </BaseSvg>
);

export const RefreshIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </BaseSvg>
);

export const BoltIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
  </BaseSvg>
);

export const SunIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2" />
    <path d="M12 20v2" />
    <path d="m4.93 4.93 1.41 1.41" />
    <path d="m17.66 17.66 1.41 1.41" />
    <path d="M2 12h2" />
    <path d="M20 12h2" />
    <path d="m6.34 17.66-1.41 1.41" />
    <path d="m19.07 4.93-1.41 1.41" />
  </BaseSvg>
);

export const PlayIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <polygon points="6 3 20 12 6 21 6 3" />
  </BaseSvg>
);

export const PauseIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <rect x="6" y="4" width="4" height="16" />
    <rect x="14" y="4" width="4" height="16" />
  </BaseSvg>
);

export const TrashIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
  </BaseSvg>
);

export const ExternalLinkIcon = (props: SvgProps) => (
  <BaseSvg {...props}>
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </BaseSvg>
);

