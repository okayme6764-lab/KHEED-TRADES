import React, { useState } from 'react';
import { useMarket } from '../context/MarketContext.tsx';
import {
  RobotIcon,
  GridIcon,
  TargetIcon,
  SplitIcon,
  TrendIcon,
  ScanIcon,
  BarsIcon,
  LifebuoyIcon,
  MenuIcon,
  CloseIcon,
} from './icons.tsx';
import { Dot, Pill } from './ui.tsx';

interface AppLayoutProps {
  currentView: string;
  onNavigate: (viewKey: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  group: 'overview' | 'analysis' | 'tools' | 'help';
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <GridIcon width={19} height={19} />, group: 'overview' },
  { key: 'matches', label: 'Matches / Differs', icon: <TargetIcon width={19} height={19} />, group: 'analysis' },
  { key: 'evenodd', label: 'Even / Odd', icon: <SplitIcon width={19} height={19} />, group: 'analysis' },
  { key: 'overunder', label: 'Over / Under', icon: <TrendIcon width={19} height={19} />, group: 'analysis' },
  { key: 'autotrader', label: 'Auto Trader', icon: <RobotIcon className="w-[19px] h-[19px]" />, group: 'tools' },
  { key: 'scanner', label: 'Market scanner', icon: <ScanIcon width={19} height={19} />, group: 'tools' },
  { key: 'frequency', label: 'Frequency graph', icon: <BarsIcon width={19} height={19} />, group: 'tools' },
  { key: 'support', label: 'Support', icon: <LifebuoyIcon width={19} height={19} />, group: 'help' },
];

export function AppLayout({ currentView, onNavigate, children }: AppLayoutProps) {
  const { market } = useMarket();
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const activeNavItem = NAV_ITEMS.find((n) => n.key === currentView) ?? NAV_ITEMS[0];

  const handleNavClick = (key: string) => {
    onNavigate(key);
    setMobileMenuOpen(false);
  };

  const renderNavGroup = (groupName: string, items: NavItem[]) => (
    <div className="space-y-1">
      {groupName ? (
        <p className="px-3 pt-3 pb-1 text-[13px] font-semibold text-ink-3 tracking-wide">
          {groupName}
        </p>
      ) : null}
      {items.map((item) => {
        const isActive = currentView === item.key;
        return (
          <button
            key={item.key}
            type="button"
            data-active={isActive ? 'true' : 'false'}
            onClick={() => handleNavClick(item.key)}
            className="tac-navitem"
          >
            <span className={isActive ? 'text-brand-deep' : 'text-ink-2'}>{item.icon}</span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="tac-app bg-canvas">
      {/* Desktop Sidebar */}
      <aside aria-label="Main navigation" className="tac-sidebar">
        <div className="flex h-16 items-center gap-2.5 px-6 border-b border-line">
          <span className="tac-mark">
            <RobotIcon className="h-full w-full" />
          </span>
          <span className="tac-wordmark">tacticstool</span>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {renderNavGroup('', NAV_ITEMS.filter((i) => i.group === 'overview'))}
          {renderNavGroup('Contract analysis', NAV_ITEMS.filter((i) => i.group === 'analysis'))}
          {renderNavGroup('Market tools', NAV_ITEMS.filter((i) => i.group === 'tools'))}

          <div className="pt-2 border-t border-line space-y-1">
            {NAV_ITEMS.filter((i) => i.group === 'help').map((item) => (
              <button
                key={item.key}
                type="button"
                data-active={currentView === item.key ? 'true' : 'false'}
                onClick={() => handleNavClick(item.key)}
                className="tac-navitem"
              >
                <span className={currentView === item.key ? 'text-brand-deep' : 'text-ink-2'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </nav>

        {/* Bottom Active Market indicator */}
        <div className="border-t border-line p-4">
          <p className="tac-small">Active market</p>
          <p className="text-[14px] font-bold text-ink truncate mt-0.5">{market.label}</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-col min-h-screen min-w-0">
        {/* Top Header */}
        <header className="tac-topbar">
          <div className="tac-content flex h-[64px] items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {/* Mobile Menu Toggle Button */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="grid h-10 w-10 place-items-center rounded-lg border border-line text-ink lg:hidden"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <CloseIcon width={20} height={20} /> : <MenuIcon width={20} height={20} />}
              </button>

              <p className="text-[14px] font-semibold text-ink-2 truncate">
                <span className="text-ink">{activeNavItem.label}</span>
                <span className="mx-2 text-ink-3">/</span>
                <span className="font-normal">{market.label}</span>
              </p>
            </div>

            <div className="flex items-center gap-2 flex-none">
              <Pill tone="bull">
                <Dot />
                Feed live
              </Pill>
              <Pill className="tac-num font-mono">{market.code}</Pill>
            </div>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 flex w-72 flex-col bg-surface p-5 shadow-2xl">
              <div className="flex items-center justify-between pb-4 border-b border-line">
                <span className="flex items-center gap-2.5">
                  <span className="tac-mark">
                    <RobotIcon className="h-full w-full" />
                  </span>
                  <span className="tac-wordmark">tacticstool</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-md p-1.5 text-ink-2 hover:bg-surface-sunk"
                >
                  <CloseIcon width={20} height={20} />
                </button>
              </div>

              <nav className="flex-1 space-y-4 overflow-y-auto py-4">
                {renderNavGroup('', NAV_ITEMS.filter((i) => i.group === 'overview'))}
                {renderNavGroup('Contract analysis', NAV_ITEMS.filter((i) => i.group === 'analysis'))}
                {renderNavGroup('Market tools', NAV_ITEMS.filter((i) => i.group === 'tools'))}

                <div className="pt-2 border-t border-line space-y-1">
                  {NAV_ITEMS.filter((i) => i.group === 'help').map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      data-active={currentView === item.key ? 'true' : 'false'}
                      onClick={() => handleNavClick(item.key)}
                      className="tac-navitem"
                    >
                      <span className={currentView === item.key ? 'text-brand-deep' : 'text-ink-2'}>
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </nav>

              <div className="border-t border-line pt-4">
                <p className="tac-small">Active market</p>
                <p className="text-[14px] font-bold text-ink truncate mt-0.5">{market.label}</p>
              </div>
            </div>
          </div>
        ) : null}

        {/* Main Content Body */}
        <main className="tac-content flex-1 py-6 sm:py-8">{children}</main>

        {/* Footer */}
        <footer className="border-t border-line bg-white py-6">
          <div className="tac-content flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[14px] font-semibold text-ink">Tactical Analysis Tool</p>
            <p className="tac-small">© 2026 Statistical analysis for Deriv digit markets</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
