import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  RobotIcon,
  TargetIcon,
  SplitIcon,
  TrendIcon,
  ScanIcon,
  BarsIcon,
  MessageIcon,
  ShieldIcon,
} from '../components/icons.tsx';
import { Dot, Label, Note } from '../components/ui.tsx';

interface FeatureItem {
  icon: React.ReactNode;
  name: string;
  text: string;
}

const FEATURES: FeatureItem[] = [
  {
    icon: <TargetIcon width={20} height={20} />,
    name: 'Matches / Differs',
    text: 'Which digit leads and which trails.',
  },
  {
    icon: <SplitIcon width={20} height={20} />,
    name: 'Even / Odd',
    text: 'The running split against 50/50.',
  },
  {
    icon: <TrendIcon width={20} height={20} />,
    name: 'Over / Under',
    text: 'Distribution around any barrier.',
  },
  {
    icon: <ScanIcon width={20} height={20} />,
    name: 'Market scanner',
    text: 'All ten markets ranked by deviation.',
  },
  {
    icon: <BarsIcon width={20} height={20} />,
    name: 'Frequency graph',
    text: 'Overall versus the last 50 ticks.',
  },
];

export function LandingView() {
  const { login } = useAuth();
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!username.trim() || !password.trim()) {
      setErrorMessage('Enter both a username and a password to continue.');
      return;
    }

    if (!acceptedTerms) {
      setErrorMessage('Accept the terms and conditions to continue.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const ok = login(username, password);
      if (!ok) {
        setErrorMessage('Those credentials were not recognised. Check them and try again.');
        setIsSubmitting(false);
      }
    }, 600);
  };

  const handleWhatsAppRequest = () => {
    const url = `https://wa.me/254787124454?text=${encodeURIComponent(
      'I want to purchase the tactics tool for 120$'
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="tac-shell flex flex-col min-h-screen">
      {/* Top bar */}
      <header className="tac-topbar">
        <div className="tac-content flex h-[64px] items-center justify-between gap-3">
          <span className="flex items-center gap-2.5">
            <span className="tac-mark">
              <RobotIcon className="h-full w-full" />
            </span>
            <span className="tac-wordmark">tacticstool</span>
          </span>
          <span className="tac-pill" data-tone="bull">
            <Dot />
            Engine online
          </span>
        </div>
      </header>

      {/* Main hero & sign-in section */}
      <main className="tac-content flex-1 py-8 md:py-14">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-16">
          {/* Left Column: Headline and Features */}
          <div className="order-2 lg:order-1 lg:pt-4">
            <h1 className="max-w-[18ch] text-[34px] leading-[1.1] font-bold tracking-[-0.025em] text-ink md:text-[48px]">
              Read the digit market before you trade it.
            </h1>
            <p className="tac-sub mt-4 text-[17px]">
              Statistical analysis for Deriv synthetic indices, calculated live from real tick history. Access is issued per operator.
            </p>
            <ul className="mt-8 divide-y divide-line border-y border-line">
              {FEATURES.map((item) => (
                <li key={item.name} className="flex items-center gap-4 py-3.5">
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-[10px] bg-[#ecfdf5] text-brand-deep">
                    {item.icon}
                  </span>
                  <span>
                    <span className="block text-[16px] font-semibold text-ink">{item.name}</span>
                    <span className="block text-[15px] text-ink-2">{item.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Column: Sign In Card */}
          <div className="order-1 lg:order-2">
            <form
              onSubmit={handleSubmit}
              className="tac-panel space-y-5 p-6 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.18)] sm:p-8"
              noValidate
            >
              <div>
                <h2 className="text-[26px] leading-tight font-bold tracking-[-0.015em] text-ink">Sign in</h2>
                <p className="tac-body mt-1">Use the operator ID and access key you were issued.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="login-username">Username</Label>
                <input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Your operator ID"
                  autoComplete="username"
                  className="tac-field"
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="login-password">Password</Label>
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your access key"
                  autoComplete="current-password"
                  className="tac-field"
                  disabled={isSubmitting}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-[3px] h-5 w-5 flex-none accent-[#047857]"
                  disabled={isSubmitting}
                />
                <span className="text-[15px] leading-relaxed text-ink-2">
                  I accept the terms and conditions, and I understand analysis output is statistical rather than a guarantee.
                </span>
              </label>

              {errorMessage ? <Note tone="bear">{errorMessage}</Note> : null}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`tac-btn ${isSubmitting ? 'tac-btn-waiting' : 'tac-btn-primary'}`}
              >
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </button>

              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-line" />
                <span className="tac-small">No access yet?</span>
                <span className="h-px flex-1 bg-line" />
              </div>

              <button
                type="button"
                onClick={handleWhatsAppRequest}
                disabled={isSubmitting}
                className="tac-btn tac-btn-ghost"
              >
                <MessageIcon width={18} height={18} />
                Request access on WhatsApp
              </button>
            </form>

            <div className="mt-5">
              <Note tone="warn" icon={<ShieldIcon width={18} height={18} />}>
                Digit markets are random by design. Size every position so a losing run cannot take the account out.
              </Note>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-line bg-white py-6">
        <div className="tac-content flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[14px] font-semibold text-ink">Tactical Analysis Tool</p>
          <p className="tac-small">© 2026 All rights reserved</p>
        </div>
      </footer>
    </div>
  );
}
